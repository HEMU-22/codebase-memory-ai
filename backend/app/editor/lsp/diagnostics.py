import ast
import os
import time
from typing import Any, Dict, List, Optional

from backend.app.parser.manager import parser_manager
from backend.app.services.bug_analyzer import StaticBugAnalyzer

MAX_DIAGNOSTICS_PER_FILE = 20

# LSP DiagnosticSeverity: 1 = Error, 2 = Warning, 3 = Information, 4 = Hint
_SEVERITY_TO_LSP = {
    "critical": 1,
    "error": 1,
    "high": 1,
    "medium": 2,
    "warning": 2,
    "low": 3,
    "info": 3,
}

_RULE_EXPLANATIONS: Dict[str, str] = {
    "SEC-001": "Hardcoded credentials risk accidental exposure via git history or logs. Move secrets to environment variables.",
    "SEC-002": "Interpolating variables directly into SQL strings enables SQL injection. Use parameterized queries instead.",
    "SEC-003": "eval()/exec() execute arbitrary code at runtime. Use ast.literal_eval() or an explicit lookup table.",
    "CODE-001": "A bare `except:` swallows KeyboardInterrupt and SystemExit, making bugs hard to diagnose. Catch a specific exception type.",
    "SYNTAX": "The parser detected invalid syntax at this location. Fix missing delimiters, indentation, or tokens before running.",
}


def analyze_diagnostics(
    file_path: str,
    content: str,
    active_line: Optional[int] = None,
    include_active_line: bool = False,
) -> Dict[str, Any]:
    """Fast, non-LLM diagnostics (<150ms): Tree-sitter + Python AST + StaticBugAnalyzer."""
    t0 = time.perf_counter()
    raw_items: List[Dict[str, Any]] = []
    ext = os.path.splitext(file_path)[1].lower()
    lines = content.splitlines()

    def _add_diag(
        line_0: int,
        col_0: int,
        end_col_0: int,
        severity_label: str,
        code: str,
        title: str,
        message: str,
        suggested_fix: Optional[str] = None,
    ) -> None:
        if not include_active_line and active_line is not None and line_0 == active_line:
            return
        max_line = max(0, len(lines) - 1)
        ln = max(0, min(line_0, max_line))
        line_len = len(lines[ln]) if lines else 1
        start_c = max(0, min(col_0, line_len))
        end_c = max(start_c + 1, min(end_col_0, max(line_len, start_c + 1)))
        raw_items.append(
            {
                "range": {
                    "start": {"line": ln, "character": start_c},
                    "end": {"line": ln, "character": end_c},
                },
                "severity": _SEVERITY_TO_LSP.get(severity_label.lower(), 2),
                "severity_label": severity_label.lower(),
                "code": code,
                "source": "codebase-memory-ai",
                "message": message,
                "data": {
                    "title": title,
                    "suggested_fix": suggested_fix,
                    "explanation": _RULE_EXPLANATIONS.get(code.split("-")[0] + ("-" + code.split("-")[1] if "-" in code else ""), message),
                },
            }
        )

    # 1. Exact Python AST syntax check
    if ext == ".py":
        try:
            ast.parse(content, filename=file_path)
        except SyntaxError as exc:
            err_ln = max(0, (exc.lineno or 1) - 1)
            err_col = max(0, (exc.offset or 1) - 1)
            _add_diag(
                err_ln,
                err_col,
                err_col + 6,
                "error",
                "SYNTAX",
                "Python Syntax Error",
                f"SyntaxError: {exc.msg}",
                "Check missing colon, parenthesis, quote, or indentation on this line.",
            )
    else:
        # 2. Tree-sitter parse check for JS/TS/Java/C/C++/SQL
        lang = parser_manager.detect_language(file_path)
        if lang:
            parsed = parser_manager.parse_code(content.encode("utf-8"), file_path)
            if parsed and parsed.has_errors:
                _add_diag(
                    0,
                    0,
                    len(lines[0]) if lines else 1,
                    "error",
                    "SYNTAX",
                    f"{lang.title()} Parse Error",
                    parsed.error_message or "Tree-sitter detected syntax errors in this file.",
                    "Inspect unmatched brackets, missing semicolons, or malformed expressions.",
                )

    # 3. Deterministic static analysis rules (SEC-001..CODE-001)
    for issue in StaticBugAnalyzer.scan_code(file_path, content):
        rule_id = "-".join(issue.id.split("-")[:2]) if "-" in issue.id else issue.id
        ln_0 = max(0, (issue.line_number or 1) - 1)
        line_txt = lines[ln_0] if ln_0 < len(lines) else ""
        first_non_ws = len(line_txt) - len(line_txt.lstrip())
        _add_diag(
            ln_0,
            first_non_ws,
            len(line_txt),
            issue.severity,
            rule_id,
            issue.title,
            issue.description,
            issue.suggested_fix,
        )

    # Sort by severity (1=Error first), then line number; cap at MAX_DIAGNOSTICS_PER_FILE
    raw_items.sort(key=lambda d: (d["severity"], d["range"]["start"]["line"]))
    capped = raw_items[:MAX_DIAGNOSTICS_PER_FILE]
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)

    return {
        "uri": file_path,
        "diagnostics": capped,
        "total_found": len(raw_items),
        "truncated": len(raw_items) > MAX_DIAGNOSTICS_PER_FILE,
        "elapsed_ms": elapsed_ms,
    }


def get_hover_info(file_path: str, content: str, line: int) -> Optional[Dict[str, Any]]:
    """Returns plain-language hover info for any diagnostic rule on the hovered line."""
    diag_res = analyze_diagnostics(file_path, content, active_line=None, include_active_line=True)
    matches = [d for d in diag_res["diagnostics"] if d["range"]["start"]["line"] == line]
    if not matches:
        return None
    parts = []
    for d in matches:
        code = d["code"]
        title = d["data"]["title"]
        expl = d["data"]["explanation"]
        fix = d["data"].get("suggested_fix")
        block = f"**{code} — {title}**\n\n{expl}"
        if fix:
            block += f"\n\n*Suggested fix:* {fix}"
        parts.append(block)
    return {
        "contents": {"kind": "markdown", "value": "\n\n---\n\n".join(parts)},
        "range": matches[0]["range"],
    }
