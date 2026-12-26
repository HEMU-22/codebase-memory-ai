from typing import Any, Dict, List
from pydantic import BaseModel, Field


class RoleClassification(BaseModel):
    role: str  # navbar | hero | card_grid | pricing_table | footer | form | section
    confidence: float = Field(ge=0.0, le=1.0)
    signals: List[str] = Field(default_factory=list)


def classify_spec_role(spec: Dict[str, Any], source_label: str = "") -> RoleClassification:
    """Classifies captured Design Spec role from tag/landmark/pattern hints (no content copied)."""
    structure = spec.get("structure") if isinstance(spec.get("structure"), dict) else {}
    landmarks = [str(x).lower() for x in (structure.get("landmarks") or [])]
    patterns = structure.get("repeated_patterns") or []
    layout = spec.get("layout") if isinstance(spec.get("layout"), dict) else {}
    label_low = (source_label or (spec.get("page") or {}).get("title") or "").lower()

    signals: List[str] = []
    # Explicit title/label hints + structural landmarks
    if "pricing" in label_low or "plan" in label_low:
        signals.append("title hint: pricing/plan")
        if layout.get("uses_grid") or len(patterns) > 0:
            signals.append("repeated grid/column pattern")
            return RoleClassification(role="pricing_table", confidence=0.88, signals=signals)
        return RoleClassification(role="pricing_table", confidence=0.72, signals=signals)

    if "navbar" in label_low or "navigation" in label_low or ("nav" in landmarks and len(landmarks) <= 2):
        if "nav" in landmarks:
            signals.append("landmark: <nav>")
        if "header" in landmarks:
            signals.append("landmark: <header>")
        if "navbar" in label_low or "navigation" in label_low:
            signals.append("title hint: navbar/navigation")
        return RoleClassification(role="navbar", confidence=0.85 if "nav" in landmarks else 0.72, signals=signals)

    if "footer" in label_low or (landmarks == ["footer"]):
        signals.append("landmark/hint: footer")
        return RoleClassification(role="footer", confidence=0.86 if "footer" in landmarks else 0.7, signals=signals)

    if "form" in label_low or "login" in label_low or "signup" in label_low:
        signals.append("hint: form/auth")
        return RoleClassification(role="form", confidence=0.76, signals=signals)

    if "hero" in label_low:
        signals.append("title hint: hero")
        return RoleClassification(role="hero", confidence=0.82, signals=signals)

    # Structural heuristics
    has_repeated_cards = any(
        isinstance(p, dict) and p.get("tag") in ("article", "li", "div") and int(p.get("count", 0)) >= 3
        for p in patterns
    )
    if layout.get("uses_grid") and has_repeated_cards:
        signals.append("layout: CSS grid")
        signals.append("repeated sibling container pattern")
        return RoleClassification(role="card_grid", confidence=0.78, signals=signals)

    if "header" in landmarks and "main" in landmarks:
        signals.append("landmarks: <header> + <main>")
        return RoleClassification(role="hero", confidence=0.62, signals=signals)

    if "nav" in landmarks:
        signals.append("landmark: <nav>")
        return RoleClassification(role="navbar", confidence=0.6, signals=signals)

    if "footer" in landmarks:
        signals.append("landmark: <footer>")
        return RoleClassification(role="footer", confidence=0.6, signals=signals)

    return RoleClassification(role="card_grid", confidence=0.45, signals=["fallback: generic section"])
