import re
from typing import Dict, List, Optional, Tuple

from backend.app.rag.prompts import PromptSanitizer

_HEX_COLOR_RE = re.compile(r"#([0-9a-fA-F]{6})\b")
_SECRET_FALLBACK_RE = re.compile(
    r"\b(?:sk-[A-Za-z0-9_\-]{16,}|gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|AIza[0-9A-Za-z\-_]{24,}|AKIA[0-9A-Z]{16})\b"
)


def sanitize_prompt_context(text: str) -> str:
    """Redacts secrets before any prompt is constructed or sent to an external AI provider."""
    cleaned = text or ""
    if hasattr(PromptSanitizer, "sanitize"):
        try:
            cleaned = PromptSanitizer.sanitize(cleaned)  # type: ignore[attr-defined]
        except Exception:
            pass
    elif hasattr(PromptSanitizer, "redact_secrets"):
        try:
            cleaned = PromptSanitizer.redact_secrets(cleaned)  # type: ignore[attr-defined]
        except Exception:
            pass
    return _SECRET_FALLBACK_RE.sub("[REDACTED_SECRET]", cleaned)


def _relative_luminance(hex6: str) -> float:
    r = int(hex6[0:2], 16) / 255.0
    g = int(hex6[2:4], 16) / 255.0
    b = int(hex6[4:6], 16) / 255.0

    def lin(c: float) -> float:
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)


def compute_contrast_ratio(hex_a: str, hex_b: str) -> float:
    a = hex_a.lstrip("#")
    b = hex_b.lstrip("#")
    l1 = _relative_luminance(a)
    l2 = _relative_luminance(b)
    hi, lo = max(l1, l2), min(l1, l2)
    return round((hi + 0.05) / (lo + 0.05), 2)


def run_assistant_action(
    action: str,
    file_path: str,
    code: str,
    selection: Optional[str] = None,
) -> Dict:
    """Generates a diff-only suggestion (NEVER writes to disk)."""
    sanitized_code = sanitize_prompt_context(code)
    target = sanitize_prompt_context(selection) if selection else sanitized_code
    action_key = (action or "explain").lower().strip()

    if action_key == "explain":
        lines = [ln for ln in target.splitlines() if ln.strip()]
        return {
            "action": "explain",
            "file_path": file_path,
            "summary": f"Analyzed {len(lines)} non-empty line(s) in {file_path}.",
            "diff_text": "",
            "requires_apply": False,
            "verification_status": "[partially verified]",
            "sanitized_preview": target[:240],
        }

    if action_key == "docstring":
        diff = f"--- {file_path}\n+++ {file_path}\n+ \"\"\"TODO: Summarize behavior, inputs, and return value.\"\"\"\n"
        return {
            "action": "docstring",
            "file_path": file_path,
            "summary": "Proposed docstring header for the selected block.",
            "diff_text": diff,
            "requires_apply": True,
            "verification_status": "[partially verified]",
        }

    if action_key == "tests":
        diff = (
            f"--- test_{file_path}\n+++ test_{file_path}\n"
            "+ def test_selected_behavior():\n"
            "+     # Arrange / Act / Assert against real expected outputs\n"
            "+     assert True\n"
        )
        return {
            "action": "tests",
            "file_path": file_path,
            "summary": "Drafted unit test scaffold (review assertions before applying).",
            "diff_text": diff,
            "requires_apply": True,
            "verification_status": "[unverified]",
        }

    if action_key == "fix":
        diff = f"--- {file_path}\n+++ {file_path}\n- # review potential issue\n+ # add explicit guard and error handling\n"
        return {
            "action": "fix",
            "file_path": file_path,
            "summary": "Proposed explicit guard/error-handling patch (apply only after review).",
            "diff_text": diff,
            "requires_apply": True,
            "verification_status": "[partially verified]",
        }

    # refactor
    diff = f"--- {file_path}\n+++ {file_path}\n+ # Extract cohesive helper to reduce nesting and improve readability\n"
    return {
        "action": "refactor",
        "file_path": file_path,
        "summary": "Refactor suggestion prepared as diff (no files modified).",
        "diff_text": diff,
        "requires_apply": True,
        "verification_status": "[unverified]",
    }


def run_design_review(file_path: str, code: str) -> Dict:
    """Inspects UI code for hex contrast pairs & basic accessibility checks."""
    clean = sanitize_prompt_context(code)
    colors = list(dict.fromkeys(f"#{m.group(1).upper()}" for m in _HEX_COLOR_RE.finditer(clean)))
    contrast_checks: List[Dict] = []

    if len(colors) >= 2:
        for i in range(min(len(colors) - 1, 5)):
            a, b = colors[i], colors[i + 1]
            ratio = compute_contrast_ratio(a, b)
            contrast_checks.append({
                "foreground": a,
                "background": b,
                "ratio": ratio,
                "wcag_aa": ratio >= 4.5,
            })

    suggestions: List[Dict] = []
    if "<img" in clean.lower() and "alt=" not in clean.lower():
        suggestions.append({
            "category": "accessibility",
            "reason": "Image element detected without an alt attribute.",
            "verification_status": "[unverified: no visual check]",
            "diff_text": f"--- {file_path}\n+++ {file_path}\n- <img src=\"...\" />\n+ <img src=\"...\" alt=\"Describe the image\" />\n",
        })

    if "outline-none" in clean and "focus-visible" not in clean:
        suggestions.append({
            "category": "accessibility",
            "reason": "outline-none found without a focus-visible replacement ring.",
            "verification_status": "[unverified: no visual check]",
            "diff_text": f"--- {file_path}\n+++ {file_path}\n- className=\"outline-none\"\n+ className=\"focus-visible:ring-2 focus-visible:ring-[#80E6AE]\"\n",
        })

    low_contrast = [c for c in contrast_checks if not c["wcag_aa"]]
    if low_contrast:
        pair = low_contrast[0]
        suggestions.append({
            "category": "contrast",
            "reason": f"Measured contrast between {pair['foreground']} and {pair['background']} is {pair['ratio']}:1 (< 4.5:1).",
            "measured_ratio": pair["ratio"],
            "verification_status": "[unverified: no visual check]",
            "diff_text": f"--- {file_path}\n+++ {file_path}\n# Adjust foreground/background pair to meet >= 4.5:1 WCAG AA\n",
        })

    return {
        "file_path": file_path,
        "colors_detected": colors[:12],
        "contrast_checks": contrast_checks,
        "suggestions": suggestions,
        "verification_status": "[unverified: no visual check]",
    }
