import json
import os
from string import Template
from typing import Any, Dict, List, Optional

PATTERNS_DIR = os.path.dirname(__file__)


def list_patterns() -> List[Dict[str, Any]]:
    """Lists all original project-authored recreation patterns."""
    results: List[Dict[str, Any]] = []
    for fname in sorted(os.listdir(PATTERNS_DIR)):
        if fname.endswith(".v1.json"):
            with open(os.path.join(PATTERNS_DIR, fname), "r", encoding="utf-8") as fp:
                results.append(json.load(fp))
    return results


def load_pattern(pattern_id: str) -> Optional[Dict[str, Any]]:
    meta_path = os.path.join(PATTERNS_DIR, f"{pattern_id}.v1.json")
    tpl_path = os.path.join(PATTERNS_DIR, f"{pattern_id}.v1.tsx.j2")
    if not os.path.isfile(meta_path) or not os.path.isfile(tpl_path):
        return None
    with open(meta_path, "r", encoding="utf-8") as fp:
        meta = json.load(fp)
    with open(tpl_path, "r", encoding="utf-8") as fp:
        template = fp.read()
    return {"meta": meta, "template": template}


def match_pattern(role: str, confidence: float, threshold: float = 0.55) -> Optional[Dict[str, Any]]:
    if confidence < threshold:
        return None
    return load_pattern(role)


def render_pattern(
    pattern_id: str,
    component_name: str,
    bg_color: str,
    accent_color: str,
    font_family: str,
    reuse_button: bool,
) -> Optional[str]:
    """Renders an original pattern template using stdlib string.Template (no extra dependencies)."""
    loaded = load_pattern(pattern_id)
    if not loaded:
        return None

    button_import = "import { Button } from '../ui/Button';\n" if reuse_button else ""
    cta_jsx = (
        "<Button onClick={onPrimaryAction}>Get Started</Button>"
        if reuse_button
        else (
            '<button\n'
            '          type="button"\n'
            '          onClick={onPrimaryAction}\n'
            '          className="px-4 py-2 rounded-lg text-sm font-semibold transition-opacity hover:opacity-90"\n'
            f'          style={{{{ backgroundColor: "{accent_color}", color: "#050B14" }}}}\n'
            '        >\n'
            '          Get Started\n'
            '        </button>'
        )
    )

    tpl = Template(loaded["template"])
    return tpl.safe_substitute(
        component_name=component_name,
        bg_color=bg_color,
        accent_color=accent_color,
        font_family=font_family,
        button_import=button_import,
        cta_jsx=cta_jsx,
    )
