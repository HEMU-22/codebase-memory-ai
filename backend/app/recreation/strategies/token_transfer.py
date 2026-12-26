from typing import Any, Dict, Optional

from backend.app.recreation.patterns.classifier import classify_spec_role
from backend.app.recreation.strategies.base import (
    BaseRecreationStrategy,
    RecreationStrategyResult,
)
from backend.app.recreation.strategies.spec_based import _extract_tokens


class TokenTransferStrategy(BaseRecreationStrategy):
    """Transfers measured style tokens (colors, fonts, spacing) ONLY. Generates zero new markup."""

    strategy_id = "token_transfer"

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
        tokens = spec.get("tokens") if isinstance(spec.get("tokens"), dict) else {}
        radii = tokens.get("border_radii") if isinstance(tokens.get("border_radii"), list) else []
        spacing = tokens.get("spacing") if isinstance(tokens.get("spacing"), list) else []
        radius = radii[0] if radii else "12px"
        space = spacing[0] if spacing else "16px"
        origin = (spec.get("page") or {}).get("origin") if isinstance(spec.get("page"), dict) else None

        token_css = (
            "/* Token Transfer Only — no markup generated or copied */\n"
            ":root {\n"
            f"  --cmai-bg: {bg};\n"
            f"  --cmai-accent: {accent};\n"
            f"  --cmai-font: {font};\n"
            f"  --cmai-radius: {radius};\n"
            f"  --cmai-space: {space};\n"
            "}\n"
        )

        return RecreationStrategyResult(
            strategy=self.strategy_id,
            role=cls.role,
            role_confidence=cls.confidence,
            role_signals=cls.signals,
            pattern_used=None,
            pattern_source="original, token transfer only",
            code_generated=False,
            token_css=token_css,
            code="",
            placeholders_to_replace=[],
            source_domain=origin,
        )
