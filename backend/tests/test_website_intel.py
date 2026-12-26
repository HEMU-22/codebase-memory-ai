import os
import shutil
import pytest

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.models.entities.file import File as FileEntity
from backend.app.models.entities.project import Project
from backend.app.services.website_intel_service import (
    scrub_sensitive_data,
    wcag_contrast_ratio,
    website_intel_service,
)


def test_privacy_scrubber_strips_cookies_tokens_and_inputs():
    dirty = {
        "schema_version": "1.0",
        "cookies": "sessionid=abc123",
        "input_value": "secret-user-input",
        "authorization": "Bearer eyJhbGciOiJIUzI1NiJ9",
        "page": {"title": "Dashboard user@example.com", "origin": "https://example.com"},
        "tokens": {"colors": ["#050B14", "#80E6AE"]},
    }
    clean, removed = scrub_sensitive_data(dirty)
    assert removed >= 4
    assert "cookies" not in clean
    assert "input_value" not in clean
    assert "authorization" not in clean
    assert "user@example.com" not in clean["page"]["title"]


def test_wcag_contrast_ratio_calculation():
    # Pure white on pure black = 21:1
    assert wcag_contrast_ratio("#FFFFFF", "#000000") == pytest.approx(21.0, 0.05)
    # Very low contrast gray on slightly darker gray
    low = wcag_contrast_ratio("#555555", "#444444")
    assert low is not None and low < 2.0


def test_four_intelligence_modes_and_project_recreation_conflict_rollback(db_session):
    proj_id = "test-web-intel-proj"
    proj = Project(id=proj_id, name="Web Intel Test Repo")
    db_session.add(proj)
    db_session.add(
        FileEntity(
            project_id=proj_id,
            path="src/components/ui/Button.tsx",
            filename="Button.tsx",
            extension=".tsx",
            language="tsx",
            size_bytes=200,
            line_count=12,
            status="indexed",
        )
    )
    db_session.add(
        FileEntity(
            project_id=proj_id,
            path="src/components/Navbar.tsx",
            filename="Navbar.tsx",
            extension=".tsx",
            language="tsx",
            size_bytes=300,
            line_count=20,
            status="indexed",
        )
    )
    db_session.commit()

    saved = website_intel_service.save_spec(
        db=db_session,
        project_id=proj_id,
        raw_spec={
            "schema_version": "1.0",
            "page": {"title": "Pricing Page", "origin": "https://demo.local"},
            "cookies": "SHOULD_BE_REMOVED",
            "technology": {"detected": [{"name": "React", "confidence": 0.9, "signals": ["react"]}]},
            "structure": {"landmarks": ["header", "main", "footer"], "repeated_patterns": []},
            "tokens": {"colors": ["#050B14", "#80E6AE"], "fonts": ["Outfit"], "font_sizes": ["11px", "16px"]},
            "layout": {"uses_flexbox": True, "uses_grid": True},
            "motion": {"transitions": ["all 0.2s ease"], "keyframes": []},
            "responsive": {"breakpoints": ["(min-width: 768px)"], "inaccessible_stylesheets": 1},
        },
    )
    assert "cookies" not in saved["spec"]

    # Learn mode MUST generate zero code
    learn = website_intel_service.run_mode(db_session, saved["id"], "learn", project_id=proj_id)
    assert learn["code_generated"] is False
    assert "code" not in learn

    # Improve mode cites measured values
    improve = website_intel_service.run_mode(db_session, saved["id"], "improve", project_id=proj_id)
    assert improve["code_generated"] is False
    assert len(improve["improvements"]) >= 3
    assert all(imp.get("measured_value") for imp in improve["improvements"])

    # Transform mode produces tokens + verified code
    transform = website_intel_service.run_mode(db_session, saved["id"], "transform", project_id=proj_id)
    assert transform["code_generated"] is True
    assert "--cmai-accent" in transform["theme_tokens_css"]

    # Standalone component (no Button reuse) must emit valid JSX double braces and pass syntax check
    standalone = website_intel_service.run_mode(db_session, saved["id"], "recreate", project_id=None)
    assert "style={{" in standalone["code"]
    assert standalone["verification"]["status"] == "Partially verified"

    # Recreate mode reuses existing Button component
    recreate = website_intel_service.run_mode(db_session, saved["id"], "recreate", project_id=proj_id)
    assert "Button" in recreate["reused_components"]
    assert "import { Button } from '../ui/Button';" in recreate["code"]

    # Phase 6: Conflict check detects existing Navbar.tsx
    patch = website_intel_service.create_recreation_patch(
        db=db_session,
        spec_id=saved["id"],
        project_id=proj_id,
        component_name="Navbar",
    )
    assert patch["conflict_report"]["has_conflicts"] is True
    assert any("Navbar.tsx" in c for c in patch["conflict_report"]["name_collisions"])

    # Applying without conflict resolution fails with 409
    with pytest.raises(AppException) as exc:
        website_intel_service.apply_patch(db_session, patch["id"], resolution="apply", write_to_disk=False)
    assert exc.value.status_code == 409

    # Rename & apply writes cleanly into UPLOAD_DIR sandbox and rollback removes it
    proj_dir = os.path.join(settings.UPLOAD_DIR, proj_id)
    try:
        applied = website_intel_service.apply_patch(
            db_session,
            patch["id"],
            resolution="rename",
            new_component_name="NavbarAdapted",
            write_to_disk=True,
        )
        assert applied["status"] == "applied"
        dest_file = os.path.join(proj_dir, "src", "components", "NavbarAdapted.tsx")
        assert os.path.isfile(dest_file)

        rolled = website_intel_service.rollback_patch(db_session, patch["id"], write_to_disk=True)
        assert rolled["status"] == "rolled_back"
        assert not os.path.isfile(dest_file)
    finally:
        if os.path.isdir(proj_dir):
            shutil.rmtree(proj_dir, ignore_errors=True)
