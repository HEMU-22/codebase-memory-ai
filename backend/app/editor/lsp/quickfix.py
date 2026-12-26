import difflib
import re
from typing import Any, Dict, List, Optional

from backend.app.editor.lsp.diagnostics import analyze_diagnostics
from backend.app.services.verification_engine import verification_engine


def _make_diff(file_path: str, before: str, after: str) -> str:
    return "\n".join(
        difflib.unified_diff(
            before.splitlines(),
            after.splitlines(),
            fromfile=f"a/{file_path}",
            tofile=f"b/{file_path}",
            lineterm="",
        )
    )


def _build_action(
    file_path: str,
    original_content: str,
    patched_content: str,
    line_0: int,
    new_line_text: str,
    title: str,
    kind: str,
    rule_code: str,
    explanation: str,
    is_edit: bool = True,
) -> Dict[str, Any]:
    """Parser-checks patched file before surfacing it; marks Unverified if check fails."""
    lines = original_content.splitlines()
    end_col = len(lines[line_0]) if 0 <= line_0 < len(lines) else 0

    if not is_edit:
        return {
            "title": title,
            "kind": kind,
            "rule": rule_code,
            "explanation": explanation,
            "verification_status": "N/A",
            "diff_text": "",
            "edit": None,
        }

    ver = verification_engine.verify_change(
        file_path=file_path,
        proposed_content=patched_content,
        run_external_tools=False,
    )
    return {
        "title": title,
        "kind": kind,
        "rule": rule_code,
        "explanation": explanation,
        "verification_status": ver.status,
        "verification_summary": ver.summary,
        "verification_evidence": [e.model_dump() for e in ver.evidence],
        "diff_text": _make_diff(file_path, original_content, patched_content),
        "edit": {
            "range": {
                "start": {"line": line_0, "character": 0},
                "end": {"line": line_0, "character": end_col},
            },
            "newText": new_line_text,
        },
    }


def generate_code_actions(
    file_path: str,
    content: str,
    line: int,
    diagnostic_code: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Generates minimal, parser-verified lightbulb quick fixes for a line."""
    lines = content.splitlines(keepends=False)
    if line < 0 or line >= len(lines):
        return []

    diags = analyze_diagnostics(file_path, content, include_active_line=True)["diagnostics"]
    target_diags = [d for d in diags if d["range"]["start"]["line"] == line]
    if diagnostic_code:
        target_diags = [d for d in target_diags if d["code"] == diagnostic_code]

    actions: List[Dict[str, Any]] = []
    cur_line = lines[line]
    trailing_nl = "\n" if content.endswith("\n") else ""

    for d in target_diags:
        code = d["code"]
        explanation = d["data"].get("explanation", d["message"])

        if code == "CODE-001" and re.search(r"except\s*:", cur_line):
            # Minimal primary fix: except Exception as exc:
            fixed_line = re.sub(r"except\s*:", "except Exception as exc:", cur_line, count=1)
            new_lines = list(lines)
            new_lines[line] = fixed_line
            patched = "\n".join(new_lines) + trailing_nl
            actions.append(
                _build_action(
                    file_path,
                    content,
                    patched,
                    line,
                    fixed_line,
                    "Replace bare except with `except Exception as exc:`",
                    "quickfix",
                    code,
                    "Catches standard runtime errors without swallowing SystemExit or KeyboardInterrupt.",
                )
            )
            # Alternative fix: except (ValueError, RuntimeError) as exc:
            alt_line = re.sub(r"except\s*:", "except RuntimeError as exc:", cur_line, count=1)
            alt_lines = list(lines)
            alt_lines[line] = alt_line
            alt_patched = "\n".join(alt_lines) + trailing_nl
            actions.append(
                _build_action(
                    file_path,
                    content,
                    alt_patched,
                    line,
                    alt_line,
                    "Alternative: narrow to `except RuntimeError as exc:`",
                    "refactor.rewrite",
                    code,
                    "Catching a narrower exception avoids hiding unexpected programming errors.",
                )
            )

        elif code == "SEC-003" and re.search(r"\beval\s*\(", cur_line):
            fixed_line = re.sub(r"\beval\s*\(", "ast.literal_eval(", cur_line, count=1)
            new_lines = list(lines)
            new_lines[line] = fixed_line
            patched = "\n".join(new_lines) + trailing_nl
            actions.append(
                _build_action(
                    file_path,
                    content,
                    patched,
                    line,
                    fixed_line,
                    "Replace `eval(` with `ast.literal_eval(` (ensure `import ast`)",
                    "quickfix",
                    code,
                    "ast.literal_eval only evaluates safe Python literals (strings, numbers, tuples, lists, dicts).",
                )
            )

        elif code == "SEC-001":
            m = re.match(r"^(\s*)([A-Za-z_][A-Za-z0-9_]*)\s*=\s*['\"][^'\"]+['\"](.*)$", cur_line)
            if m:
                indent, var_name, rest = m.groups()
                env_name = var_name.upper()
                fixed_line = f'{indent}{var_name} = os.getenv("{env_name}", ""){rest}'
                new_lines = list(lines)
                new_lines[line] = fixed_line
                patched = "\n".join(new_lines) + trailing_nl
                actions.append(
                    _build_action(
                        file_path,
                        content,
                        patched,
                        line,
                        fixed_line,
                        f'Load `{var_name}` from environment variable `{env_name}`',
                        "quickfix",
                        code,
                        "Moves the credential out of source code (ensure `import os` is present).",
                    )
                )

        # Always include non-mutating Explain action
        actions.append(
            _build_action(
                file_path,
                content,
                content,
                line,
                cur_line,
                f"Explain {code}",
                "info",
                code,
                explanation,
                is_edit=False,
            )
        )

    return actions
