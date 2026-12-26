from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class VisualCheckReport(BaseModel):
    enabled: bool = True
    available: bool = False
    mismatch_score: Optional[float] = None
    mismatch_regions: List[str] = Field(default_factory=list)
    note: str = ""


class RecreationStrategyResult(BaseModel):
    strategy: str
    role: str
    role_confidence: float
    role_signals: List[str] = Field(default_factory=list)
    pattern_used: Optional[str] = None
    pattern_source: str = "original, authored by project"
    code_generated: bool = False
    token_css: str = ""
    code: str = ""
    placeholders_to_replace: List[str] = Field(default_factory=list)
    visual_check: Optional[VisualCheckReport] = None
    source_domain: Optional[str] = None


class BaseRecreationStrategy(ABC):
    strategy_id: str = "base"

    @abstractmethod
    def generate(
        self,
        spec: Dict[str, Any],
        component_name: str,
        source_label: str = "",
        reuse_button: bool = False,
        theme_override: Optional[Dict[str, str]] = None,
    ) -> RecreationStrategyResult:
        pass
