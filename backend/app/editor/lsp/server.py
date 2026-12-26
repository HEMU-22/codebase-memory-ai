import asyncio
import os
import time
from collections import OrderedDict
from typing import Any, Dict, Optional

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.editor.lsp.context import CompletionContext, build_completion_context
from backend.app.editor.lsp.diagnostics import analyze_diagnostics, get_hover_info
from backend.app.editor.lsp.quickfix import generate_code_actions
from backend.app.rag.llm.factory import get_llm_provider
from backend.app.rag.llm.ollama import OllamaLLMProvider

COMPLETION_BUDGET_MS = 800
COMPLETION_CACHE_MAX = 256


class EditorLSPServer:
    """Fast, non-mutating LSP core for in-app Monaco & VS Code extension clients.

    Safety guarantees:
    - Never writes to disk.
    - Redacts secrets via PromptSanitizer before any external call.
    - Cancels stale completion requests using per-document sequence IDs.
    - Drops completions exceeding the 800ms latency budget instead of returning late text.
    """

    def __init__(self):
        self._cache: "OrderedDict[str, str]" = OrderedDict()
        self._latest_seq: Dict[str, int] = {}
        self._documents: Dict[str, str] = {}

    def clear_state(self) -> None:
        self._cache.clear()
        self._latest_seq.clear()
        self._documents.clear()

    def update_document(self, uri: str, content: str) -> None:
        self._documents[uri] = content

    def get_document(self, uri: str) -> str:
        return self._documents.get(uri, "")

    def cancel_document_requests(self, uri: str, seq: int) -> None:
        prev = self._latest_seq.get(uri, 0)
        if seq > prev:
            self._latest_seq[uri] = seq

    def _cache_get(self, key: str) -> Optional[str]:
        val = self._cache.get(key)
        if val is not None:
            self._cache.move_to_end(key)
        return val

    def _cache_set(self, key: str, value: str) -> None:
        self._cache[key] = value
        self._cache.move_to_end(key)
        while len(self._cache) > COMPLETION_CACHE_MAX:
            self._cache.popitem(last=False)

    def _deterministic_inline_suggestion(self, ctx: CompletionContext) -> str:
        """Fast local fallback completion for common incomplete lines (mock/offline mode)."""
        tail = ctx.prefix_window.rstrip().splitlines()[-1].strip() if ctx.prefix_window.strip() else ""
        ext = os.path.splitext(ctx.file_path)[1].lower()

        if ext == ".py":
            if tail.startswith("def ") and tail.endswith(":"):
                return "\n    raise NotImplementedError('TODO: implement')"
            if tail == "except:":
                return " Exception as exc:"
            if tail.startswith("if ") and tail.endswith(":"):
                return "\n    return None"
            if tail.startswith("for ") and tail.endswith(":"):
                return "\n    continue"
            if tail.startswith("return "):
                return ""
            return ""
        if ext in {".ts", ".tsx", ".js", ".jsx"}:
            if tail.endswith("=> {"):
                return "\n  return null;\n}"
            if tail.startswith("function ") and tail.endswith("{"):
                return "\n  // TODO: implement\n}"
            return ""
        return ""

    async def complete(
        self,
        file_path: str,
        content: str,
        line: int,
        character: int,
        seq: int = 1,
        provider_name: Optional[str] = None,
        allow_external_consent: bool = True,
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        t0 = time.perf_counter()

        # Register latest request ID for stale-request cancellation
        if seq < self._latest_seq.get(file_path, 0):
            return {"items": [], "cancelled": True, "cached": False, "latency_ms": 0.0}
        self._latest_seq[file_path] = seq

        ctx = build_completion_context(file_path, content, line, character, redact_secrets=True)

        # Suppress multi-line completions unless at end of line or in unfinished block
        allow_multiline = ctx.at_end_of_line or ctx.in_unfinished_block

        # Cache lookup
        cached = self._cache_get(ctx.cache_key)
        if cached is not None:
            text = cached if allow_multiline else cached.splitlines()[0] if cached else ""
            return {
                "items": [{"insertText": text, "kind": "inline"}] if text else [],
                "cancelled": False,
                "cached": True,
                "provider_used": "cache",
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            }

        # Pick fast local/mock provider by default; respect consent gate for external providers
        chosen = (provider_name or "mock").lower().strip()
        if chosen not in ("mock", "ollama", "local_bridge") and settings.REQUIRE_EXTERNAL_AI_CONSENT and not allow_external_consent:
            chosen = "mock"

        suggestion = ""
        provider_used = chosen

        if chosen == "mock":
            suggestion = self._deterministic_inline_suggestion(ctx)
        else:
            provider = get_llm_provider(chosen, db=db)
            if isinstance(provider, OllamaLLMProvider):
                try:
                    healthy = await asyncio.wait_for(provider.check_health(), timeout=0.2)
                except Exception:
                    healthy = False
                if not healthy:
                    suggestion = self._deterministic_inline_suggestion(ctx)
                    provider_used = "mock"
                    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
                    if suggestion:
                        self._cache_set(ctx.cache_key, suggestion)
                    return {
                        "items": [{"insertText": suggestion, "kind": "inline"}] if suggestion else [],
                        "cancelled": False,
                        "cached": False,
                        "provider_used": provider_used,
                        "offline_mode": True,
                        "latency_ms": elapsed_ms,
                    }

            if provider.is_configured:
                prompt = (
                    "Return ONLY the raw code completion text to insert at <CURSOR> (no markdown fences, no commentary). "
                    "Keep it concise.\n\n"
                    f"File: {file_path}\n"
                    f"Prefix:\n{ctx.prefix_window}<CURSOR>\n"
                    f"Suffix:\n{ctx.suffix_window}"
                )
                try:
                    resp = await asyncio.wait_for(
                        provider.generate_response(
                            [{"role": "user", "content": prompt}],
                            temperature=0.0,
                            max_tokens=96,
                        ),
                        timeout=COMPLETION_BUDGET_MS / 1000.0,
                    )
                    suggestion = (resp.content or "").strip("`")
                    provider_used = resp.provider
                except asyncio.TimeoutError:
                    # Drop late suggestion rather than interrupting typing
                    return {
                        "items": [],
                        "cancelled": False,
                        "cached": False,
                        "timed_out": True,
                        "provider_used": chosen,
                        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                    }
                except Exception:
                    suggestion = self._deterministic_inline_suggestion(ctx)
                    provider_used = "mock"
            else:
                suggestion = self._deterministic_inline_suggestion(ctx)
                provider_used = "mock"

        # Check cancellation after async await
        if seq < self._latest_seq.get(file_path, 0):
            return {"items": [], "cancelled": True, "cached": False, "latency_ms": round((time.perf_counter() - t0) * 1000, 2)}

        if suggestion and not allow_multiline:
            suggestion = suggestion.splitlines()[0]

        if suggestion:
            self._cache_set(ctx.cache_key, suggestion)

        return {
            "items": [{"insertText": suggestion, "kind": "inline"}] if suggestion else [],
            "cancelled": False,
            "cached": False,
            "provider_used": provider_used,
            "offline_mode": provider_used == "mock",
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        }

    def diagnostics(
        self,
        file_path: str,
        content: str,
        active_line: Optional[int] = None,
        include_active_line: bool = False,
    ) -> Dict[str, Any]:
        return analyze_diagnostics(
            file_path=file_path,
            content=content,
            active_line=active_line,
            include_active_line=include_active_line,
        )

    def code_actions(
        self,
        file_path: str,
        content: str,
        line: int,
        diagnostic_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        return {
            "uri": file_path,
            "line": line,
            "actions": generate_code_actions(file_path, content, line, diagnostic_code=diagnostic_code),
        }

    def hover(self, file_path: str, content: str, line: int) -> Dict[str, Any]:
        return {"uri": file_path, "hover": get_hover_info(file_path, content, line)}

    async def handle_rpc(self, msg: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        """Handles a single LSP JSON-RPC request/notification dict."""
        method = msg.get("method", "")
        msg_id = msg.get("id")
        params = msg.get("params") or {}

        if method == "initialize":
            return {
                "jsonrpc": "2.0",
                "id": msg_id,
                "result": {
                    "capabilities": {
                        "textDocumentSync": 1,
                        "completionProvider": {"triggerCharacters": [".", ":", "(", " "]},
                        "codeActionProvider": True,
                        "hoverProvider": True,
                    },
                    "serverInfo": {"name": "codebase-memory-lsp", "version": "1.0.0"},
                },
            }
        if method == "initialized":
            return None
        if method == "shutdown":
            return {"jsonrpc": "2.0", "id": msg_id, "result": None}
        if method == "textDocument/didOpen":
            td = params.get("textDocument") or {}
            uri = td.get("uri", "")
            text = td.get("text", "")
            self.update_document(uri, text)
            diag = self.diagnostics(uri, text, include_active_line=True)
            return {
                "jsonrpc": "2.0",
                "method": "textDocument/publishDiagnostics",
                "params": {"uri": uri, "diagnostics": diag["diagnostics"]},
            }
        if method == "textDocument/didChange":
            td = params.get("textDocument") or {}
            uri = td.get("uri", "")
            changes = params.get("contentChanges") or []
            if changes:
                text = changes[-1].get("text", "")
                self.update_document(uri, text)
                active_line = params.get("activeLine")
                diag = self.diagnostics(uri, text, active_line=active_line, include_active_line=active_line is None)
                return {
                    "jsonrpc": "2.0",
                    "method": "textDocument/publishDiagnostics",
                    "params": {"uri": uri, "diagnostics": diag["diagnostics"]},
                }
            return None
        if method == "$/cancelRequest":
            uri = params.get("uri") or ""
            seq = int(params.get("seq", 0))
            if uri:
                self.cancel_document_requests(uri, seq)
            return None
        if method == "textDocument/completion":
            td = params.get("textDocument") or {}
            pos = params.get("position") or {}
            uri = td.get("uri", "")
            text = params.get("text", self.get_document(uri))
            res = await self.complete(
                file_path=uri,
                content=text,
                line=int(pos.get("line", 0)),
                character=int(pos.get("character", 0)),
                seq=int(params.get("seq", msg_id or 1)),
                provider_name=params.get("provider"),
                allow_external_consent=bool(params.get("allow_external_consent", True)),
            )
            return {"jsonrpc": "2.0", "id": msg_id, "result": res}
        if method == "textDocument/codeAction":
            td = params.get("textDocument") or {}
            rng = params.get("range") or {}
            start = rng.get("start") or {}
            uri = td.get("uri", "")
            text = params.get("text", self.get_document(uri))
            res = self.code_actions(
                file_path=uri,
                content=text,
                line=int(start.get("line", 0)),
                diagnostic_code=params.get("diagnosticCode"),
            )
            return {"jsonrpc": "2.0", "id": msg_id, "result": res["actions"]}
        if method == "textDocument/hover":
            td = params.get("textDocument") or {}
            pos = params.get("position") or {}
            uri = td.get("uri", "")
            text = params.get("text", self.get_document(uri))
            res = self.hover(uri, text, int(pos.get("line", 0)))
            return {"jsonrpc": "2.0", "id": msg_id, "result": res["hover"]}

        if msg_id is not None:
            return {"jsonrpc": "2.0", "id": msg_id, "result": None}
        return None


editor_lsp_server = EditorLSPServer()
