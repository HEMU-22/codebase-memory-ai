from backend.app.recreation.patterns import (
    classify_spec_role,
    list_patterns,
    render_pattern,
)
from backend.app.recreation.strategies import get_strategy
from backend.app.services.verification_engine import verification_engine


def test_pattern_library_has_five_original_patterns():
    patterns = list_patterns()
    ids = {p["id"] for p in patterns}
    assert {"navbar", "hero", "card_grid", "pricing_table", "footer"}.issubset(ids)
    for p in patterns:
        assert p["source"] == "original, authored by project"
        code = render_pattern(
            pattern_id=p["id"],
            component_name="TestComp",
            bg_color="#050B14",
            accent_color="#80E6AE",
            font_family="Outfit, sans-serif",
            reuse_button=False,
        )
        assert code is not None and "export default TestComp;" in code
        ver = verification_engine.verify_change("TestComp.tsx", code, run_external_tools=False)
        assert ver.status == "Partially verified"


def test_role_classifier_detects_navbar_pricing_and_footer():
    nav = classify_spec_role({"structure": {"landmarks": ["header", "nav"]}}, "Site Navbar")
    assert nav.role == "navbar" and nav.confidence >= 0.7

    pricing = classify_spec_role({"layout": {"uses_grid": True}, "structure": {"repeated_patterns": [{"tag": "div", "count": 3}]}}, "Pricing Plans")
    assert pricing.role == "pricing_table" and pricing.confidence >= 0.8

    footer = classify_spec_role({"structure": {"landmarks": ["footer"]}}, "")
    assert footer.role == "footer"


def test_strategies_spec_based_visual_and_token_transfer():
    spec = {
        "page": {"title": "Top Navbar", "origin": "https://example.org"},
        "structure": {"landmarks": ["header", "nav"], "repeated_patterns": []},
        "tokens": {"colors": ["#0B1220", "#00D9F5"], "fonts": ["Inter"], "border_radii": ["10px"], "spacing": ["12px"]},
    }

    # Spec-based reuses existing Button component
    sb = get_strategy("spec_based").generate(spec, "SiteNavbar", source_label="Top Navbar", reuse_button=True)
    assert sb.code_generated is True
    assert sb.pattern_used == "navbar"
    assert "import { Button } from '../ui/Button';" in sb.code

    # Spec + visual attaches honest visual_check report
    sv = get_strategy("spec_visual").generate(spec, "SiteNavbar", source_label="Top Navbar", reuse_button=False)
    assert sv.visual_check is not None and sv.visual_check.enabled is True

    # Token transfer generates ZERO markup
    tt = get_strategy("token_transfer").generate(spec, "SiteNavbar", source_label="Top Navbar", reuse_button=True)
    assert tt.code_generated is False
    assert tt.code == ""
    assert "--cmai-radius: 10px;" in tt.token_css
