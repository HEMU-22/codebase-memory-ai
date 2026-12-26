from typing import Any, Dict, Optional

from backend.app.recreation.patterns.classifier import classify_spec_role
from backend.app.recreation.patterns.loader import match_pattern, render_pattern
from backend.app.recreation.strategies.base import (
    BaseRecreationStrategy,
    RecreationStrategyResult,
)


def _extract_tokens(spec: Dict[str, Any], theme_override: Optional[Dict[str, str]] = None):
    tokens = spec.get("tokens") if isinstance(spec.get("tokens"), dict) else {}
    colors = tokens.get("colors") if isinstance(tokens.get("colors"), list) else []
    fonts = tokens.get("fonts") if isinstance(tokens.get("fonts"), list) else []
    bg = (theme_override or {}).get("background") or (colors[0] if len(colors) > 0 else "#0B1220")
    accent = (theme_override or {}).get("accent") or (colors[1] if len(colors) > 1 else "#00D9F5")
    font = (theme_override or {}).get("font") or (fonts[0] if fonts else "system-ui, sans-serif")
    return bg, accent, font


class SpecBasedStrategy(BaseRecreationStrategy):
    """Default strategy: classify role -> match original pattern -> render project-aware TSX."""

    strategy_id = "spec_based"

    def generate(
        self,
        spec: Dict[str, Any],
        component_name: str,
        source_label: str = "",
        reuse_button: bool = False,
        theme_override: Optional[Dict[str, str]] = None,
    ) -> RecreationStrategyResult:
        cls = classify_spec_role(spec, source_label=source_label)
        bg, accent, font = _extract_tokens(spec, theme_override)
        origin = (spec.get("page") or {}).get("origin") if isinstance(spec.get("page"), dict) else None

        matched = match_pattern(cls.role, cls.confidence, threshold=0.55)
        pattern_id = matched["meta"]["id"] if matched else "card_grid"
        meta = matched["meta"] if matched else {"placeholders_to_replace": ["Heading", "Body copy", "CTA label"]}

        code = render_pattern(
            pattern_id=pattern_id,
            component_name=component_name,
            bg_color=bg,
            accent_color=accent,
            font_family=font,
            reuse_button=reuse_button,
        ) or ""

        token_css = (
            ":root {\n"
            f"  --cmai-bg: {bg};\n"
            f"  --cmai-accent: {accent};\n"
            f"  --cmai-font: {font};\n"
            "}\n"
        )

        return RecreationStrategyResult(
            strategy=self.strategy_id,
            role=cls.role,
            role_confidence=cls.confidence,
            role_signals=cls.signals,
            pattern_used=pattern_id,
            pattern_source="original, authored by project",
            code_generated=bool(code),
            token_css=token_css,
            code=code,
            placeholders_to_replace=meta.get("placeholders_to_replace", []),
            source_domain=origin,
        )
