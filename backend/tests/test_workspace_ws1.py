import os
import shutil
import time
import uuid

import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import settings
from backend.app.main import app
from backend.app.services.local_save import (
    WorkspaceError,
    build_workspace_zip_bytes,
    ensure_working_copy,
    list_working_copy_files,
    prepare_save_manifest,
    read_working_copy_file,
    write_working_copy_file,
)

client = TestClient(app)


def _setup_sample_project():
    pid = f"test-ws-{uuid.uuid4().hex[:8]}"
    orig = os.path.join(settings.UPLOAD_DIR, pid)
    os.makedirs(orig, exist_ok=True)
    with open(os.path.join(orig, "index.html"), "w", encoding="utf-8") as fp:
        fp.write("<html><body><h1>Original</h1></body></html>\n")
    with open(os.path.join(orig, "app.py"), "w", encoding="utf-8") as fp:
        fp.write("def greet(name):\n    return f'hi {name}'\n")
    return pid, orig


def _cleanup(pid: str):
    for p in (
        os.path.join(settings.UPLOAD_DIR, pid),
        os.path.join(settings.UPLOAD_DIR, "workspaces", pid),
    ):
        if os.path.exists(p):
            shutil.rmtree(p, ignore_errors=True)


def test_working_copy_preserves_original_and_creates_backups():
    pid, orig = _setup_sample_project()
    try:
        files = list_working_copy_files(pid)
        paths = {f["path"] for f in files}
        assert "index.html" in paths and "app.py" in paths

        loaded = read_working_copy_file(pid, "index.html")
        res = write_working_copy_file(
            pid,
            "index.html",
            "<html><body><h1>Edited</h1></body></html>\n",
            expected_hash=loaded["sha256"],
        )
        assert res["created"] is False
        assert res["backup_path"] is not None

        # Original uploaded file MUST stay untouched
        with open(os.path.join(orig, "index.html"), "r", encoding="utf-8") as fp:
            assert "Original" in fp.read()
    finally:
        _cleanup(pid)


def test_overwrite_refused_when_hash_changes():
    pid, _ = _setup_sample_project()
    try:
        ensure_working_copy(pid)
        with pytest.raises(WorkspaceError) as exc:
            write_working_copy_file(pid, "app.py", "x = 1\n", expected_hash="stale-hash")
        assert exc.value.code == "conflict"
    finally:
        _cleanup(pid)


def test_secret_scan_blocks_save_and_zip():
    pid, _ = _setup_sample_project()
    fake_secret = "ghp_" + "A" * 36
    try:
        with pytest.raises(WorkspaceError) as exc:
            write_working_copy_file(pid, "leak.py", f"TOKEN = '{fake_secret}'\n")
        assert exc.value.code == "secret_detected"

        # Simulate secret already on disk -> manifest & ZIP must block
        ws_dir = ensure_working_copy(pid)
        with open(os.path.join(ws_dir, "bad.txt"), "w", encoding="utf-8") as fp:
            fp.write(f"secret={fake_secret}\n")

        manifest = prepare_save_manifest(pid)
        assert manifest["blocked"] is True
        assert manifest["secret_findings"][0]["file"] == "bad.txt"

        with pytest.raises(WorkspaceError) as zexc:
            build_workspace_zip_bytes(pid)
        assert zexc.value.code == "secret_detected"
    finally:
        _cleanup(pid)


def test_traversal_and_env_blocked():
    pid, _ = _setup_sample_project()
    try:
        with pytest.raises(WorkspaceError) as exc1:
            read_working_copy_file(pid, "../.env")
        assert exc1.value.code == "invalid_path"

        with pytest.raises(WorkspaceError) as exc2:
            read_working_copy_file(pid, ".env")
        assert exc2.value.code == "blocked_file"
    finally:
        _cleanup(pid)


def test_workspace_api_manifest_zip_and_diagnostics_latency():
    pid, _ = _setup_sample_project()
    try:
        r_files = client.get(f"/api/v1/workspace/{pid}/files")
        assert r_files.status_code == 200
        assert len(r_files.json()["data"]["files"]) == 2

        r_manifest = client.get(f"/api/v1/workspace/{pid}/save-manifest")
        assert r_manifest.status_code == 200
        assert r_manifest.json()["data"]["project_kind"] == "static"
        assert r_manifest.json()["data"]["start_page"] == "index.html"

        r_zip = client.get(f"/api/v1/workspace/{pid}/download-zip")
        assert r_zip.status_code == 200
        assert r_zip.headers["content-type"] == "application/zip"

        t0 = time.perf_counter()
        r_diag = client.post(
            "/api/v1/editor/diagnostics",
            json={"project_id": pid, "file_path": "app.py", "content": "def f():\n  return eval('1')\n"},
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000
        assert r_diag.status_code == 200
        assert elapsed_ms < 2000  # generous CI bound; local mock typically <50ms
    finally:
        _cleanup(pid)
