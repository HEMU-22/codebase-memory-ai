import hashlib
import re
from dataclasses import dataclass, field
from typing import List

from backend.app.rag.prompts import PromptSanitizer

MAX_PREFIX_LINES = 60
MAX_SUFFIX_LINES = 20

_IMPORT_RE = re.compile(r"^\s*(?:from\s+\S+\s+import\s+.+|import\s+.+|#include\s+.+)$")
_SYMBOL_DEF_RE = re.compile(
    r"^\s*(?:export\s+)?(?:async\s+)?(?:def|class|function|interface|type|const)\s+([A-Za-z_][A-Za-z0-9_]*)\b.*"
)


@dataclass
class CompletionContext:
    file_path: str
    line: int  # 0-indexed LSP line
    character: int  # 0-indexed LSP col
    prefix_window: str
    suffix_window: str
    imports: List[str] = field(default_factory=list)
    nearby_symbols: List[str] = field(default_factory=list)
    cache_key: str = ""
    current_line_text: str = ""
    at_end_of_line: bool = True
    in_unfinished_block: bool = False


def compute_completion_cache_key(file_path: str, prefix_window: str, suffix_window: str) -> str:
    payload = f"{file_path}\0{prefix_window}\0{suffix_window}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def build_completion_context(
    file_path: str,
    content: str,
    line: int,
    character: int,
    redact_secrets: bool = True,
) -> CompletionContext:
    """Builds a minimal, secret-redacted completion window (60 lines before, 20 after)."""
    lines = content.splitlines()
    if not lines:
        raw_prefix = ""
        raw_suffix = ""
        cur_line = ""
        clamped_line = 0
        clamped_char = 0
    else:
        clamped_line = max(0, min(line, len(lines) - 1))
        cur_line = lines[clamped_line]
        clamped_char = max(0, min(character, len(cur_line)))

        prefix_start = max(0, clamped_line - MAX_PREFIX_LINES)
        before_lines = lines[prefix_start:clamped_line]
        before_lines.append(cur_line[:clamped_char])
        raw_prefix = "\n".join(before_lines)

        suffix_end = min(len(lines), clamped_line + 1 + MAX_SUFFIX_LINES)
        after_lines = [cur_line[clamped_char:]]
        after_lines.extend(lines[clamped_line + 1 : suffix_end])
        raw_suffix = "\n".join(after_lines)

    # Extract imports and nearby symbol signatures from the file (deduplicated, capped)
    imports: List[str] = []
    symbols: List[str] = []
    for ln in lines[:400]:
        s = ln.strip()
        if _IMPORT_RE.match(s) and len(imports) < 20:
            imports.append(PromptSanitizer.sanitize_text(s) if redact_secrets else s)
        elif _SYMBOL_DEF_RE.match(s) and len(symbols) < 20:
            symbols.append(PromptSanitizer.sanitize_text(s[:120]) if redact_secrets else s[:120])

    safe_prefix = PromptSanitizer.sanitize_text(raw_prefix) if redact_secrets else raw_prefix
    safe_suffix = PromptSanitizer.sanitize_text(raw_suffix) if redact_secrets else raw_suffix

    at_eol = clamped_char >= len(cur_line.rstrip()) if lines else True
    stripped_before = cur_line[:clamped_char].rstrip() if lines else ""
    in_unfinished = stripped_before.endswith((":", "{", "(", "[", "=>"))

    cache_key = compute_completion_cache_key(file_path, safe_prefix, safe_suffix)

    return CompletionContext(
        file_path=file_path,
        line=clamped_line,
        character=clamped_char,
        prefix_window=safe_prefix,
        suffix_window=safe_suffix,
        imports=imports,
        nearby_symbols=symbols,
        cache_key=cache_key,
        current_line_text=PromptSanitizer.sanitize_text(cur_line) if redact_secrets else cur_line,
        at_end_of_line=at_eol,
        in_unfinished_block=in_unfinished,
    )
