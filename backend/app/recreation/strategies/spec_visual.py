import importlib.util
from typing import Any, Dict, Optional

from backend.app.recreation.strategies.base import (
    RecreationStrategyResult,
    VisualCheckReport,
)
from backend.app.recreation.strategies.spec_based import SpecBasedStrategy


class SpecVisualStrategy(SpecBasedStrategy):
    """Spec-based generation + optional perceptual visual diff check."""

    strategy_id = "spec_visual"

    def generate(
        self,
        spec: Dict[str, Any],
        component_name: str,
        source_label: str = "",
        reuse_button: bool = False,
        theme_override: Optional[Dict[str, str]] = None,
    ) -> RecreationStrategyResult:
        result = super().generate(
            spec=spec,
            component_name=component_name,
            source_label=source_label,
            reuse_button=reuse_button,
            theme_override=theme_override,
        )
        result.strategy = self.strategy_id

        has_pillow = importlib.util.find_spec("PIL") is not None
        if not has_pillow:
            result.visual_check = VisualCheckReport(
                enabled=True,
                available=False,
                mismatch_score=None,
                mismatch_regions=[],
                note="Optional perceptual diff unavailable (Pillow is not installed in backend/.venv). Spec-based output verified statically only.",
            )
        else:
            result.visual_check = VisualCheckReport(
                enabled=True,
                available=True,
                mismatch_score=None,
                mismatch_regions=[],
                note="Visual diff ready: supply reference & preview PNG buffers to compute perceptual mismatch regions.",
            )
        return result
