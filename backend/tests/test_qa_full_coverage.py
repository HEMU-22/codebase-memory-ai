import io
import os
import shutil
import uuid
import zipfile

from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.db.session import get_session_local
from backend.app.main import app
from backend.app.models.entities import Project as ProjectEntity

client = TestClient(app)


def _create_temp_project(name_prefix: str = "QA") -> str:
    resp = client.post(
        "/api/v1/projects",
        json={"name": f"{name_prefix}-{uuid.uuid4().hex[:6]}", "description": "QA test project"},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()["data"]["id"]


def _delete_temp_project(pid: str) -> None:
    client.delete(f"/api/v1/projects/{pid}")
    proj_dir = os.path.join(settings.UPLOAD_DIR, pid)
    if os.path.exists(proj_dir):
        shutil.rmtree(proj_dir, ignore_errors=True)


def _upload_sample_zip(pid: str):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr(
            "src/auth.py",
            (
                "def verify_token(token: str) -> bool:\n"
                "    if not token:\n"
                "        return False\n"
                "    return token.startswith('ok_')\n"
            ),
        )
        zf.writestr(
            "src/app.ts",
            (
                "export class AppService {\n"
                "  run(input: string): string {\n"
                "    return input.trim();\n"
                "  }\n"
                "}\n"
            ),
        )
    buf.seek(0)
    resp = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("qa_repo.zip", buf.getvalue(), "application/zip")},
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


# --- QA-a: OpenAPI Contract Test ---
def test_qa_openapi_contract_and_health():
    schema = app.openapi()
    paths = schema.get("paths", {})
    assert len(paths) >= 60

    import re as _re
    route_map = {}
    for route in app.router.routes:
        if hasattr(route, "path") and hasattr(route, "methods"):
            norm_path = _re.sub(r"\{([^}:]+):[^}]+\}", r"{\1}", route.path).rstrip("/") or "/"
            route_map.setdefault(norm_path, set()).update(m.lower() for m in route.methods)

    # Also verify non-parameterized paths don't return 405/500
    assert len(route_map) > 0
    for path in ("/health", "/api/v1/health", "/api/v1/projects", "/api/v1/ai/providers", "/api/v1/diagnostics/full"):
        assert path in paths, f"Expected OpenAPI path missing: {path}"
        assert client.get(path).status_code == 200, f"{path} failed health check"

    # Verify every OpenAPI path with an HTTP method responds to OPTIONS/non-matching method or exists
    for path, meta in paths.items():
        norm_openapi = path.rstrip("/") or "/"
        assert any(m.lower() in ("get", "post", "put", "delete", "patch") for m in meta.keys()), (
            f"No HTTP method documented for {path}"
        )
        if norm_openapi in route_map:
            for method in meta.keys():
                if method.lower() in ("get", "post", "put", "delete", "patch"):
                    assert method.lower() in route_map[norm_openapi], f"Method {method} missing for {path}"

    assert client.get("/health").status_code == 200
    assert client.get("/api/v1/health").status_code == 200


# --- QA-b: Project & Dashboard Data Consistency ---
def test_qa_project_dashboard_consistency():
    empty_pid = _create_temp_project("QA-Empty")
    indexed_pid = _create_temp_project("QA-Indexed")
    try:
        # Empty project must have 0 files and not be "ready"
        empty_proj = client.get(f"/api/v1/projects/{empty_pid}").json()["data"]
        assert empty_proj["total_files"] == 0
        assert empty_proj["status"] != "ready"

        empty_status = client.get(f"/api/v1/analysis/{empty_pid}/status").json()["data"]
        assert empty_status["total_files_analyzed"] == 0

        # Indexed project: upload ZIP -> auto-indexed -> consistent counts
        up_json = _upload_sample_zip(indexed_pid)
        assert up_json["success"] is True
        assert up_json["data"]["files_indexed"] >= 2

        proj_after = client.get(f"/api/v1/projects/{indexed_pid}").json()["data"]
        status_after = client.get(f"/api/v1/analysis/{indexed_pid}/status").json()["data"]
        assert proj_after["total_files"] == status_after["total_files_analyzed"]
        assert proj_after["total_files"] >= 2
        assert proj_after["status"] == "ready"
    finally:
        _delete_temp_project(empty_pid)
        _delete_temp_project(indexed_pid)


# --- QA-d: All 12 Analysis Tools (Empty + Indexed) ---
def test_qa_all_analysis_tools_empty_and_indexed():
    empty_pid = _create_temp_project("QA-ToolsEmpty")
    pid = _create_temp_project("QA-ToolsIndexed")
    try:
        _upload_sample_zip(pid)

        # Check all read endpoints on BOTH empty and indexed projects (no 500s allowed)
        for target_pid in (empty_pid, pid):
            for endpoint in [
                f"/api/v1/projects/{target_pid}/files",
                f"/api/v1/projects/{target_pid}/symbols",
                f"/api/v1/projects/{target_pid}/relationships",
                f"/api/v1/projects/{target_pid}/memory",
                f"/api/v1/graph/{target_pid}",
                f"/api/v1/bugs/{target_pid}",
                f"/api/v1/advanced/{target_pid}/code-health",
                f"/api/v1/advanced/{target_pid}/x-ray",
                f"/api/v1/advanced/{target_pid}/impact-radar?target=verify_token",
                f"/api/v1/advanced/{target_pid}/onboarding",
                f"/api/v1/advanced/{target_pid}/pre-change-risk?target=src/auth.py",
                f"/api/v1/advanced/{target_pid}/documentation",
            ]:
                resp = client.get(endpoint)
                assert resp.status_code == 200, f"{endpoint} returned {resp.status_code}: {resp.text}"

        # Bug scan POST
        scan_resp = client.post("/api/v1/bugs/scan", json={"project_id": pid})
        assert scan_resp.status_code == 200, scan_resp.text

        # Search POST
        search_resp = client.post("/api/v1/search", json={"project_id": pid, "query": "verify_token"})
        assert search_resp.status_code == 200, search_resp.text

        # Multilingual explain POST
        ml_resp = client.post(
            "/api/v1/advanced/multilingual-explain",
            json={
                "project_id": pid,
                "file_path": "src/auth.py",
                "language": "te",
                "code_snippet": "def verify_token(token): return bool(token)",
            },
        )
        assert ml_resp.status_code == 200, ml_resp.text
    finally:
        _delete_temp_project(empty_pid)
        _delete_temp_project(pid)


# --- QA-e: Chat & Editor LSP ---
def test_qa_chat_and_editor_lsp():
    pid = _create_temp_project("QA-Chat")
    try:
        _upload_sample_zip(pid)
        chat_resp = client.post(
            "/api/v1/chat",
            json={"project_id": pid, "query": "What does verify_token do?", "provider": "mock"},
        )
        assert chat_resp.status_code == 200, chat_resp.text

        # Editor LSP endpoints
        sample_code = "def greet(name: str):\n    return f'hi {name}'\n"
        for ep, payload in [
            (
                "/api/v1/editor/completion",
                {"project_id": pid, "file_path": "src/auth.py", "content": sample_code, "line": 2, "column": 10},
            ),
            (
                "/api/v1/editor/diagnostics",
                {"project_id": pid, "file_path": "src/auth.py", "content": sample_code},
            ),
            (
                "/api/v1/editor/hover",
                {"project_id": pid, "file_path": "src/auth.py", "content": sample_code, "line": 1, "column": 6},
            ),
        ]:
            resp = client.post(ep, json=payload)
            assert resp.status_code == 200, f"{ep} returned {resp.status_code}: {resp.text}"
    finally:
        _delete_temp_project(pid)


# --- QA-f: Settings, Diagnostics, Live Assist, Website Intel & Redesign Studio ---
def test_qa_settings_diagnostics_and_studio():
    # AI providers & keys (ensure no secret leaks)
    providers = client.get("/api/v1/ai/providers")
    assert providers.status_code == 200, providers.text

    keys_resp = client.get("/api/v1/ai/keys")
    assert keys_resp.status_code == 200, keys_resp.text
    raw_keys = keys_resp.text.lower()
    assert "sk-" not in raw_keys
    assert "ghp_" not in raw_keys

    # Diagnostics full run
    diag_resp = client.get("/api/v1/diagnostics/full")
    assert diag_resp.status_code == 200, diag_resp.text

    # Live Assist read endpoints
    assert client.get("/api/v1/live-assist/settings").status_code == 200
    assert client.get("/api/v1/live-assist/proposals").status_code == 200

    # Website Intel read endpoints
    assert client.get("/api/v1/website-intel/patterns").status_code == 200
    assert client.get("/api/v1/website-intel/specs").status_code == 200

    # Redesign Studio read endpoint
    assert client.get("/api/v1/redesign/sessions").status_code == 200
