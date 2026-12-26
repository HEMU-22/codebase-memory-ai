import io
import os
import shutil
import tempfile
import zipfile
import pytest

from backend.app.core.exceptions import AppException
from backend.app.services.redesign_studio_service import RedesignStudioService


@pytest.fixture
def studio_fixture():
    tmp_root = tempfile.mkdtemp(prefix="cmai_studio_test_")
    src_dir = os.path.join(tmp_root, "orig_proj")
    ws_dir = os.path.join(tmp_root, "workspaces")
    os.makedirs(src_dir, exist_ok=True)
    with open(os.path.join(src_dir, "index.html"), "w", encoding="utf-8") as fp:
        fp.write("<!doctype html><html><head><link rel='stylesheet' href='styles.css'></head><body><h1>Hello</h1></body></html>")
    with open(os.path.join(src_dir, "styles.css"), "w", encoding="utf-8") as fp:
        fp.write("body { color: #111; }\n")
    with open(os.path.join(src_dir, ".env"), "w", encoding="utf-8") as fp:
        fp.write("OPENAI_API_KEY=sk-should-never-be-copied-1234567890\n")

    svc = RedesignStudioService(workspaces_root=ws_dir, enable_docker=False)
    yield svc, src_dir, ws_dir
    shutil.rmtree(tmp_root, ignore_errors=True)


def test_theme_session_plan_approval_preview_zip_and_rollback(studio_fixture):
    svc, src_dir, _ = studio_fixture
    session = svc.start_session("p-test", source_dir=src_dir)
    sid = session["session_id"]

    # .env must NEVER be copied into working copy
    assert ".env" not in session["files"]
    assert session["framework"]["framework"] == "static_html"

    # Generate Theme change plan (must not edit file before approval)
    plan = svc.create_change_plan(sid, "theme", {"primary_color": "#80E6AE", "background_color": "#050B14"})
    assert plan["status"] == "awaiting_approval"
    css_before = open(os.path.join(svc._working_dir(sid), "styles.css"), "r", encoding="utf-8").read()
    assert "--cmai-primary" not in css_before

    # Approve plan -> creates numbered patch #1
    patch = svc.approve_and_apply_plan(sid, plan["plan_id"])
    assert patch["number"] == 1
    assert patch["verification_status"] == "Partially verified"

    # Preview resolves safely and blocks path traversal / .env
    svc.start_preview(sid)
    html_path, mime = svc.resolve_preview_file(sid, "")
    assert os.path.isfile(html_path) and "text/html" in mime
    with pytest.raises(AppException) as exc:
        svc.resolve_preview_file(sid, "../.env")
    assert exc.value.status_code == 403

    # Download ZIP includes CHANGES.md, changes.patch, VERIFICATION.md, NEW_DEPENDENCIES.md and excludes .env
    zbytes = svc.build_download_zip(sid)
    with zipfile.ZipFile(io.BytesIO(zbytes), "r") as zf:
        names = set(zf.namelist())
        assert {"styles.css", "CHANGES.md", "changes.patch", "VERIFICATION.md", "NEW_DEPENDENCIES.md"}.issubset(names)
        assert ".env" not in names
        assert "+  --cmai-primary: #80E6AE;" in zf.read("changes.patch").decode("utf-8")

    # Rollback reverts working copy back to original css
    rb = svc.rollback_to_patch(sid, 0)
    assert rb["reverted_patches"] == 1
    css_after = open(os.path.join(svc._working_dir(sid), "styles.css"), "r", encoding="utf-8").read()
    assert "--cmai-primary" not in css_after


def test_download_blocked_when_secret_detected(studio_fixture):
    svc, src_dir, _ = studio_fixture
    session = svc.start_session("p-sec", source_dir=src_dir)
    sid = session["session_id"]

    plan = svc.create_change_plan(sid, "theme", {"primary_color": "#00D9F5"})
    svc.approve_and_apply_plan(sid, plan["plan_id"])

    # Inject a fake secret into working copy file to verify scan blocks download
    with open(os.path.join(svc._working_dir(sid), "styles.css"), "a", encoding="utf-8") as fp:
        fp.write("\n/* api_key = 'sk-leaked-secret-value-999999999999' */\n")

    with pytest.raises(AppException) as exc:
        svc.build_download_zip(sid)
    assert exc.value.status_code == 409
    assert "styles.css" in exc.value.message


def test_apply_to_original_hash_guard_refuses_drifted_file(studio_fixture):
    svc, src_dir, _ = studio_fixture
    session = svc.start_session("p-drift", source_dir=src_dir)
    sid = session["session_id"]

    plan = svc.create_change_plan(sid, "theme", {"primary_color": "#80E6AE"})
    svc.approve_and_apply_plan(sid, plan["plan_id"])

    # Mutate original file outside session -> Apply MUST refuse with 409
    with open(os.path.join(src_dir, "styles.css"), "a", encoding="utf-8") as fp:
        fp.write("\n/* external change */\n")

    with pytest.raises(AppException) as exc:
        svc.apply_to_original(sid, confirm_apply=True)
    assert exc.value.status_code == 409
