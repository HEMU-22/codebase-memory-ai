import difflib
import hashlib
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger
from backend.app.models.entities.assist_proposal import AssistProposal
from backend.app.models.entities.relationship import CodeRelationship
from backend.app.models.entities.symbol import CodeSymbol
from backend.app.rag.llm.gateway import ai_gateway
from backend.app.rag.prompts import PromptSanitizer
from backend.app.services.verification_engine import verification_engine

# In-memory Live Assist settings, rate limiter, daily budget, and dedup cache
_DEFAULT_SETTINGS: Dict[str, Any] = {
    "enabled": True,
    "idle_seconds": 7,  # Configurable 5..10s
    "daily_budget": 100,
    "min_interval_seconds": 30,
}

_settings_by_scope: Dict[str, Dict[str, Any]] = {}
_snoozed_files: Dict[str, set] = {}
_last_request_ts: Dict[Tuple[str, str], float] = {}
_last_context_hash: Dict[Tuple[str, str], str] = {}
_daily_usage: Dict[Tuple[str, str], int] = {}


def _scope_key(user_id: Optional[str]) -> str:
    return user_id or "__local_guest__"


def _today_key() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def compute_sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def extract_context_window(content: str, cursor_line: int, radius: int = 120) -> Tuple[str, int, int]:
    lines = content.splitlines()
    if not lines:
        return "", 1, 1
    clamped_line = max(1, min(cursor_line, len(lines)))
    start = max(1, clamped_line - radius)
    end = min(len(lines), clamped_line + radius)
    window = "\n".join(lines[start - 1 : end])
    return window, start, end


def build_unified_diff(original: str, proposed: str, file_path: str) -> str:
    orig_lines = original.splitlines(keepends=True)
    prop_lines = proposed.splitlines(keepends=True)
    diff = difflib.unified_diff(
        orig_lines,
        prop_lines,
        fromfile=f"a/{os.path.basename(file_path)}",
        tofile=f"b/{os.path.basename(file_path)}",
        lineterm="",
    )
    return "\n".join(line.rstrip("\n") for line in diff)


def classify_intent(
    content: str,
    cursor_line: int,
    lint_messages: Optional[List[str]] = None,
    recent_edits: Optional[List[str]] = None,
) -> str:
    """Deterministic stuck-detection intent classifier.

    Returns one of:
      incomplete_function | unfinished_block | syntax_error | todo_marker | logic_stuck | unknown
    """
    lints = lint_messages or []
    if any(re.search(r"(?i)(syntax|unexpected|parse|indentation|expected)", m) for m in lints):
        return "syntax_error"

    lines = content.splitlines()
    idx = max(0, min(cursor_line - 1, len(lines) - 1)) if lines else 0
    near_start = max(0, idx - 6)
    near_end = min(len(lines), idx + 4)
    nearby_lines = lines[near_start:near_end]
    nearby_text = "\n".join(nearby_lines)

    # Check explicit TODO/FIXME/HACK markers near cursor
    if re.search(r"(?i)\b(TODO|FIXME|HACK|XXX|TBD)\b", nearby_text):
        return "todo_marker"

    # Check Python / JS syntax errors directly
    cur_line = lines[idx].strip() if lines else ""
    if re.search(r"^(def|async\s+def)\s+\w+\s*\([^)]*\)?\s*:?\s*$", cur_line):
        if idx == len(lines) - 1 or not lines[idx + 1].strip() or lines[idx + 1].strip() in ("pass", "..."):
            return "incomplete_function"

    # Python function header followed only by pass / docstring / EOF
    for i in range(idx, max(-1, idx - 5), -1):
        line_s = lines[i].strip()
        if re.match(r"^(async\s+)?def\s+\w+\s*\(.*\)\s*(->.*)?:\s*$", line_s):
            body = [l.strip() for l in lines[i + 1 : min(len(lines), i + 4)] if l.strip()]
            if not body or body[0] in ("pass", "..."):
                return "incomplete_function"
        if re.match(r"^(export\s+)?(async\s+)?function\s+\w+\s*\(.*\)\s*\{\s*$", line_s):
            body = [l.strip() for l in lines[i + 1 : min(len(lines), i + 3)] if l.strip()]
            if not body or body[0] == "}":
                return "incomplete_function"

    # Unfinished block (if/for/while/try/class ending with `:` or `{` or open paren)
    if cur_line.endswith((":", "{", "(", "[", "=>", ",")):
        return "unfinished_block"

    # Check unbalanced brackets in whole snippet
    if content.count("{") != content.count("}") or content.count("(") != content.count(")"):
        return "syntax_error"

    # Repeated edits / deletions signal logic_stuck
    edits = recent_edits or []
    if len(edits) >= 3:
        return "logic_stuck"

    return "unknown"


class LiveAssistService:
    """Phase 2 Live Assist service with Phase 3 Trust & Verification integration."""

    def get_settings(self, user_id: Optional[str] = None) -> Dict[str, Any]:
        scope = _scope_key(user_id)
        cfg = dict(_DEFAULT_SETTINGS)
        cfg.update(_settings_by_scope.get(scope, {}))
        cfg["snoozed_files"] = sorted(_snoozed_files.get(scope, set()))
        cfg["used_today"] = _daily_usage.get((scope, _today_key()), 0)
        return cfg

    def update_settings(
        self,
        user_id: Optional[str] = None,
        enabled: Optional[bool] = None,
        idle_seconds: Optional[int] = None,
        daily_budget: Optional[int] = None,
    ) -> Dict[str, Any]:
        scope = _scope_key(user_id)
        cfg = _settings_by_scope.setdefault(scope, dict(_DEFAULT_SETTINGS))
        if enabled is not None:
            cfg["enabled"] = bool(enabled)
        if idle_seconds is not None:
            cfg["idle_seconds"] = max(5, min(10, int(idle_seconds)))
        if daily_budget is not None:
            cfg["daily_budget"] = max(1, min(1000, int(daily_budget)))
        return self.get_settings(user_id)

    def snooze_file(self, file_path: str, snoozed: bool = True, user_id: Optional[str] = None) -> List[str]:
        scope = _scope_key(user_id)
        bucket = _snoozed_files.setdefault(scope, set())
        if snoozed:
            bucket.add(file_path)
        else:
            bucket.discard(file_path)
        return sorted(bucket)

    def reset_rate_limits_for_tests(self) -> None:
        _last_request_ts.clear()
        _last_context_hash.clear()
        _daily_usage.clear()
        _snoozed_files.clear()
        _settings_by_scope.clear()

    def _gather_ast_symbols(
        self,
        db: Session,
        project_id: Optional[str],
        cursor_line: int,
    ) -> Dict[str, List[str]]:
        if not project_id:
            return {"symbols": [], "relationships": []}
        try:
            syms = (
                db.query(CodeSymbol)
                .filter(
                    CodeSymbol.project_id == project_id,
                    CodeSymbol.start_line <= cursor_line + 120,
                    CodeSymbol.end_line >= max(1, cursor_line - 120),
                )
                .limit(12)
                .all()
            )
            rels = (
                db.query(CodeRelationship)
                .filter(CodeRelationship.project_id == project_id)
                .limit(12)
                .all()
            )
            return {
                "symbols": [f"{s.kind} {s.name} (L{s.start_line}-{s.end_line})" for s in syms],
                "relationships": [f"{r.relationship_type} -> {r.target_name} (L{r.line_number})" for r in rels],
            }
        except Exception:
            return {"symbols": [], "relationships": []}

    def _build_deterministic_candidates(
        self,
        file_path: str,
        content: str,
        cursor_line: int,
        intent: str,
        question: Optional[str] = None,
    ) -> List[Dict[str, str]]:
        """Generates safe, valid fallback suggestions when running in offline/mock mode."""
        is_python = file_path.lower().endswith(".py")
        lines = content.splitlines()
        idx = max(0, min(cursor_line - 1, max(0, len(lines) - 1)))

        if question:
            return [
                {
                    "action_type": "ask",
                    "title": f"Answer for: {question[:56]}",
                    "reason": f"Context-aware guidance for '{file_path}' around line {cursor_line} (intent: {intent}).",
                    "explanation": (
                        f"Analyzed ±120 lines around line {cursor_line} in `{os.path.basename(file_path)}` "
                        f"(detected `{intent}`). Note: offline deterministic engine is active; connect a cloud LLM "
                        f"or local Ollama model in Settings for custom code synthesis."
                    ),
                    "proposed_content": content,
                }
            ]

        candidates: List[Dict[str, str]] = [
            {
                "action_type": "explain",
                "title": f"Explain pause ({intent.replace('_', ' ')})",
                "reason": f"Detected `{intent}` near line {cursor_line} in {os.path.basename(file_path)}.",
                "explanation": (
                    f"The cursor paused inside or next to an `{intent.replace('_', ' ')}` section. "
                    f"Review the surrounding parameters, return contract, and error handling before continuing."
                ),
                "proposed_content": content,
            }
        ]

        # Build syntactically valid completion candidate for Python stubs
        if is_python and intent in ("incomplete_function", "unfinished_block", "todo_marker"):
            new_lines = list(lines)
            if new_lines and new_lines[idx].strip().endswith(":"):
                indent = len(new_lines[idx]) - len(new_lines[idx].lstrip()) + 4
                new_lines.insert(idx + 1, " " * indent + "raise NotImplementedError('TODO: implement logic')")
                completed = "\n".join(new_lines) + ("\n" if content.endswith("\n") else "")
            else:
                completed = content.replace("pass", "raise NotImplementedError('TODO: implement logic')", 1) if "pass" in content else content

            candidates.append(
                {
                    "action_type": "complete",
                    "title": "Add explicit stub guard",
                    "reason": "Replaces silent incomplete block with an explicit NotImplementedError guard.",
                    "explanation": "Prevents silently returning None from an unfinished function until implementation is ready.",
                    "proposed_content": completed,
                }
            )

            alt_lines = list(lines)
            if alt_lines and alt_lines[idx].strip().endswith(":"):
                indent = len(alt_lines[idx]) - len(alt_lines[idx].lstrip()) + 4
                alt_lines.insert(idx + 1, " " * indent + "return None  # TODO: return validated result")
                alt_code = "\n".join(alt_lines) + ("\n" if content.endswith("\n") else "")
            else:
                alt_code = content
            candidates.append(
                {
                    "action_type": "alternative",
                    "title": "Alternative: explicit early return",
                    "reason": "Provides a non-raising early return placeholder for incremental testing.",
                    "explanation": "Useful when wiring callers before implementing the core algorithm.",
                    "proposed_content": alt_code,
                }
            )
        else:
            candidates.append(
                {
                    "action_type": "complete",
                    "title": "Complete surrounding block",
                    "reason": f"Suggested completion scaffold for `{intent}` (offline mode).",
                    "explanation": "Connect a live provider (Groq, Gemini, OpenAI, Anthropic, Mistral, or Ollama) to generate tailored implementation diffs.",
                    "proposed_content": content,
                }
            )
            candidates.append(
                {
                    "action_type": "alternative",
                    "title": "Alternative approach outline",
                    "reason": "Consider decomposing logic into smaller pure helper functions for easier testing.",
                    "explanation": "Extracting pure helpers isolates side effects and enables unit test coverage.",
                    "proposed_content": content,
                }
            )

        return candidates[:3]

    async def analyze_pause(
        self,
        db: Session,
        file_path: str,
        content: str,
        cursor_line: int,
        project_id: Optional[str] = None,
        user_id: Optional[str] = None,
        screen_name: Optional[str] = None,
        recent_edits: Optional[List[str]] = None,
        lint_messages: Optional[List[str]] = None,
        question: Optional[str] = None,
        force: bool = False,
        llm_provider: Optional[str] = None,
    ) -> Dict[str, Any]:
        scope = _scope_key(user_id)
        cfg = self.get_settings(user_id)

        if not cfg["enabled"] and not force:
            return {"triggered": False, "reason": "Live Assist is turned off.", "proposals": []}

        if file_path in _snoozed_files.get(scope, set()) and not force:
            return {"triggered": False, "reason": f"File '{file_path}' is snoozed.", "proposals": []}

        window, win_start, win_end = extract_context_window(content, cursor_line, radius=120)
        ctx_hash = compute_sha256(f"{file_path}:{cursor_line}:{window}:{question or ''}")
        rate_key = (scope, file_path)
        now = time.time()

        if not force and not question:
            if _last_context_hash.get(rate_key) == ctx_hash:
                return {"triggered": False, "reason": "Context unchanged since last analysis.", "proposals": []}
            last_ts = _last_request_ts.get(rate_key, 0.0)
            if now - last_ts < cfg["min_interval_seconds"]:
                wait_s = int(cfg["min_interval_seconds"] - (now - last_ts))
                return {"triggered": False, "reason": f"Rate limited ({wait_s}s remaining for this file).", "proposals": []}

        today = _today_key()
        used_today = _daily_usage.get((scope, today), 0)
        if used_today >= cfg["daily_budget"] and not force:
            return {"triggered": False, "reason": f"Daily budget reached ({used_today}/{cfg['daily_budget']}).", "proposals": []}

        # Gather AST context & redact secrets via PromptSanitizer
        ast_ctx = self._gather_ast_symbols(db, project_id, cursor_line)
        sanitized_window = PromptSanitizer.sanitize_text(window)
        intent = classify_intent(content, cursor_line, lint_messages=lint_messages, recent_edits=recent_edits)

        # Call AIGateway for real suggestions (falls back cleanly to deterministic mock)
        prompt_parts = [
            f"File: {file_path} (lines {win_start}-{win_end}), cursor line {cursor_line}",
            f"Detected pause intent: {intent}",
        ]
        if screen_name:
            prompt_parts.append(f"Active screen: {screen_name}")
        if lint_messages:
            prompt_parts.append("Visible lint/errors:\n" + "\n".join(lint_messages[:5]))
        if ast_ctx["symbols"]:
            prompt_parts.append("Nearby AST symbols:\n" + "\n".join(ast_ctx["symbols"]))
        if question:
            prompt_parts.append(f"Developer question: {PromptSanitizer.sanitize_text(question)}")
        prompt_parts.append(f"Code window (redacted):\n```\n{sanitized_window}\n```")

        llm_resp = await ai_gateway.generate(
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are Codebase Memory Live Assist. Return STRICT JSON object with key 'suggestions' "
                        "(list of up to 3 objects, each having keys: action_type ('explain'|'complete'|'alternative'|'ask'), "
                        "title, reason, explanation, proposed_content). Never invent secrets."
                    ),
                },
                {"role": "user", "content": "\n\n".join(prompt_parts)},
            ],
            db=db,
            user_id=user_id,
            preferred=llm_provider,
            temperature=0.2,
            max_tokens=1536,
            allow_auto_fallback=True,
        )

        # Parse JSON suggestions if a live provider returned structured JSON; else deterministic cards
        raw_candidates: List[Dict[str, str]] = []
        if not llm_resp.offline_mode:
            try:
                match = re.search(r"\{.*\}", llm_resp.content, re.DOTALL)
                if match:
                    parsed = json.loads(match.group(0))
                    if isinstance(parsed.get("suggestions"), list):
                        for item in parsed["suggestions"][:3]:
                            if isinstance(item, dict) and item.get("title"):
                                raw_candidates.append(
                                    {
                                        "action_type": str(item.get("action_type") or ("ask" if question else "complete")),
                                        "title": str(item["title"])[:240],
                                        "reason": str(item.get("reason") or f"Intent: {intent}"),
                                        "explanation": str(item.get("explanation") or ""),
                                        "proposed_content": str(item.get("proposed_content") or content),
                                    }
                                )
            except Exception:
                raw_candidates = []

        if not raw_candidates:
            raw_candidates = self._build_deterministic_candidates(
                file_path=file_path,
                content=content,
                cursor_line=cursor_line,
                intent=intent,
                question=question,
            )

        base_hash = compute_sha256(content)
        saved_proposals: List[Dict[str, Any]] = []

        for cand in raw_candidates[:3]:
            proposed = cand["proposed_content"]
            diff = build_unified_diff(content, proposed, file_path) if proposed != content else ""
            ver = verification_engine.verify_change(
                file_path=file_path,
                proposed_content=proposed,
                run_external_tools=False,
            )

            prop = AssistProposal(
                project_id=project_id,
                user_id=user_id,
                file_path=file_path,
                intent=intent,
                action_type=cand["action_type"],
                title=cand["title"],
                reason=cand["reason"],
                explanation=cand["explanation"],
                context_hash=ctx_hash,
                base_sha256=base_hash,
                original_content=content,
                proposed_content=proposed,
                diff_text=diff,
                files_touched_count=1,
                verification_status=ver.status,
                verification_evidence_json=json.dumps([e.model_dump() for e in ver.evidence]),
                provider_used=llm_resp.provider,
                offline_mode=1 if llm_resp.offline_mode else 0,
                status="pending",
            )
            db.add(prop)
            db.flush()
            saved_proposals.append(self.serialize_proposal(prop))

        db.commit()
        _last_request_ts[rate_key] = now
        _last_context_hash[rate_key] = ctx_hash
        _daily_usage[(scope, today)] = used_today + 1

        return {
            "triggered": True,
            "intent": intent,
            "provider_used": llm_resp.provider,
            "offline_mode": llm_resp.offline_mode,
            "fallback_triggered": llm_resp.fallback_triggered,
            "proposals": saved_proposals,
        }

    def serialize_proposal(self, prop: AssistProposal) -> Dict[str, Any]:
        evidence = []
        if prop.verification_evidence_json:
            try:
                evidence = json.loads(prop.verification_evidence_json)
            except Exception:
                evidence = []
        return {
            "id": prop.id,
            "project_id": prop.project_id,
            "file_path": prop.file_path,
            "intent": prop.intent,
            "action_type": prop.action_type,
            "title": prop.title,
            "reason": prop.reason,
            "explanation": prop.explanation,
            "base_sha256": prop.base_sha256,
            "proposed_content": prop.proposed_content,
            "diff_text": prop.diff_text or "",
            "files_touched_count": prop.files_touched_count,
            "verification_status": prop.verification_status,
            "verification_evidence": evidence,
            "provider_used": prop.provider_used,
            "offline_mode": bool(prop.offline_mode),
            "status": prop.status,
            "applied_at": prop.applied_at.isoformat() if prop.applied_at else None,
            "reverted_at": prop.reverted_at.isoformat() if prop.reverted_at else None,
            "created_at": prop.created_at.isoformat() if prop.created_at else None,
        }

    def apply_proposal(
        self,
        db: Session,
        proposal_id: str,
        current_content: str,
        confirm_multi_file: bool = False,
        write_to_disk: bool = False,
    ) -> Dict[str, Any]:
        """Hash-guarded Apply. Refuses with HTTP 409 if the file changed since proposal creation."""
        prop = db.get(AssistProposal, proposal_id)
        if not prop:
            raise AppException("Proposal not found.", status_code=404)
        if prop.status == "applied":
            raise AppException("Proposal has already been applied.", status_code=400)
        if prop.files_touched_count > 1 and not confirm_multi_file:
            raise AppException("Multi-file patch requires explicit confirmation.", status_code=409)

        current_hash = compute_sha256(current_content)
        if prop.base_sha256 and current_hash != prop.base_sha256:
            prop.status = "conflict"
            db.commit()
            raise AppException(
                "File changed since this suggestion was generated. Please regenerate before applying.",
                status_code=409,
            )

        # Optional real disk write (only when path is explicitly inside settings.UPLOAD_DIR for safety)
        if write_to_disk and prop.project_id:
            project_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, prop.project_id))
            target = os.path.abspath(os.path.join(project_dir, prop.file_path))
            if target.startswith(project_dir + os.sep) and os.path.isfile(target):
                with open(target, "w", encoding="utf-8") as fp:
                    fp.write(prop.proposed_content or "")

        prop.status = "applied"
        prop.applied_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(prop)
        return self.serialize_proposal(prop)

    def undo_proposal(
        self,
        db: Session,
        proposal_id: str,
        write_to_disk: bool = False,
    ) -> Dict[str, Any]:
        """Reverts an applied Live Assist change back to its original snapshot."""
        prop = db.get(AssistProposal, proposal_id)
        if not prop:
            raise AppException("Proposal not found.", status_code=404)
        if prop.status != "applied":
            raise AppException("Only applied proposals can be undone.", status_code=400)

        if write_to_disk and prop.project_id:
            project_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, prop.project_id))
            target = os.path.abspath(os.path.join(project_dir, prop.file_path))
            if target.startswith(project_dir + os.sep) and os.path.isfile(target):
                with open(target, "w", encoding="utf-8") as fp:
                    fp.write(prop.original_content or "")

        prop.status = "reverted"
        prop.reverted_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(prop)
        res = self.serialize_proposal(prop)
        res["restored_content"] = prop.original_content or ""
        return res

    def dismiss_proposal(self, db: Session, proposal_id: str) -> Dict[str, Any]:
        prop = db.get(AssistProposal, proposal_id)
        if not prop:
            raise AppException("Proposal not found.", status_code=404)
        prop.status = "dismissed"
        db.commit()
        db.refresh(prop)
        return self.serialize_proposal(prop)

    def list_proposals(
        self,
        db: Session,
        project_id: Optional[str] = None,
        limit: int = 40,
    ) -> List[Dict[str, Any]]:
        q = db.query(AssistProposal)
        if project_id:
            q = q.filter(AssistProposal.project_id == project_id)
        rows = q.order_by(AssistProposal.created_at.desc()).limit(limit).all()
        return [self.serialize_proposal(r) for r in rows]


live_assist_service = LiveAssistService()
