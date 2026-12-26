import io
import logging
import os
import shutil
import stat
import subprocess
import tempfile
import uuid
import zipfile
from unittest.mock import patch

import pytest

from backend.app.api.v1.endpoints import upload
from backend.app.core.config import settings
from backend.app.db.session import get_session_local
from backend.app.models.entities import AnalysisJob as JobEntity, Project as ProjectEntity
from backend.app.sandbox.runner import SandboxRunError, run_language_command
from backend.app.services.git_output import GitOutputError, apply_patches_to_git_branch
from backend.app.services.github_import import GitHubImportError, clone_github_repo
from backend.app.services.indexer import indexer_service
from backend.app.services.metrics_service import get_metrics_summary


class _FakeUpload:
    def __init__(self, filename: str, data: bytes):
        self.filename = filename
        self.content_type = "application/zip"
        self._buf = io.BytesIO(data)

    async def read(self, size: int = -1) -> bytes:
        return self._buf.read(size)

    async def close(self) -> None:
        self._buf.close()


# --- Gap 1 (Phase 2): Refuse local_restricted_fallback for untrusted code ---
def test_untrusted_project_refuses_local_restricted_fallback(caplog):
    # 1. Explicit untrusted=False refused without logging file/arg contents
    with caplog.at_level(logging.WARNING):
        with pytest.raises(SandboxRunError) as exc:
            run_language_command(
                lang_id="python",
                executable="python",
                args=["-c", "print('SUPER_SECRET_CONTENT')"],
                trusted=False,
            )
        assert exc.value.code == "docker_required_for_untrusted"
        assert "SUPER_SECRET_CONTENT" not in caplog.text

    # 2. Default (trusted omitted) is UNTRUSTED and refused
    with pytest.raises(SandboxRunError) as exc_default:
        run_language_command(
            lang_id="python",
            executable="python",
            args=["-c", "print('should not run')"],
        )
    assert exc_default.value.code == "docker_required_for_untrusted"

    # 3. Project's own config file cannot set trusted=True
    pid = f"test-cfg-{uuid.uuid4().hex[:8]}"
    ws_dir = os.path.join(settings.UPLOAD_DIR, "workspaces", pid)
    os.makedirs(ws_dir, exist_ok=True)
    try:
        with open(os.path.join(ws_dir, "workspace_config.json"), "w", encoding="utf-8") as fp:
            fp.write('{"trusted": true}')
        with pytest.raises(SandboxRunError) as exc_cfg:
            run_language_command(
                lang_id="python",
                executable="python",
                args=["-c", "print('nope')"],
                project_id=pid,
            )
        assert exc_cfg.value.code == "docker_required_for_untrusted"
    finally:
        shutil.rmtree(ws_dir, ignore_errors=True)

    # 4. Explicit trusted=True still works
    ok = run_language_command(
        lang_id="python",
        executable="python",
        args=["-c", "print('trusted-ok')"],
        trusted=True,
    )
    assert ok["exit_code"] == 0
    assert "trusted-ok" in ok["stdout"]


def test_live_assist_dismiss_records_suggestion_rejected(monkeypatch, tmp_path):
    from backend.app.api.v1.endpoints import live_assist
    db_file = tmp_path / "dismiss_metrics.db"
    monkeypatch.setenv("CMAI_METRICS_DB", str(db_file))

    with patch(
        "backend.app.api.v1.endpoints.live_assist.live_assist_service.dismiss_proposal",
        return_value={"id": "prop-1", "project_id": "proj-reject", "status": "dismissed"},
    ):
        res = live_assist.dismiss_proposal("prop-1", db=None)
    assert res["status"] == "dismissed"
    summary = get_metrics_summary("proj-reject")
    assert summary["counts"].get("suggestion_rejected", 0) == 1


# --- Gap 3 (Phase 7): Live flows emit local metrics events ---
def test_live_flows_emit_local_metrics_events(monkeypatch, tmp_path):
    import asyncio
    db_file = tmp_path / "live_metrics.db"
    monkeypatch.setenv("CMAI_METRICS_DB", str(db_file))

    db = get_session_local()()
    pid = f"test-m-{uuid.uuid4().hex[:8]}"
    db.add(ProjectEntity(id=pid, name=pid, status="initialized"))
    db.commit()
    try:
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr("main.py", "def add(a, b): return a + b\n")
        up = _FakeUpload("repo.zip", buf.getvalue())
        asyncio.run(upload.upload_codebase_files(project_id=pid, files=[up], db=db))

        summary = get_metrics_summary(pid)
        assert summary["counts"].get("upload_succeeded", 0) >= 1
        assert summary["counts"].get("index_completed", 0) >= 1
    finally:
        proj = db.get(ProjectEntity, pid)
        if proj:
            db.delete(proj)
            db.commit()
        pdir = os.path.join(settings.UPLOAD_DIR, pid)
        if os.path.exists(pdir):
            shutil.rmtree(pdir, ignore_errors=True)
        db.close()


# --- Gap 4 (Phase 5): git apply --check & git apply on a clean copy ---
def test_git_apply_exported_patch_on_clean_copy():
    base_dir = tempfile.mkdtemp(prefix="cmai-apply-base-")
    clean_dir = tempfile.mkdtemp(prefix="cmai-apply-clean-")
    try:
        subprocess.run(["git", "init"], cwd=base_dir, check=True, stdout=subprocess.DEVNULL)
        with open(os.path.join(base_dir, "style.css"), "w", encoding="utf-8") as fp:
            fp.write(":root { --accent: #000000; }\n")
        subprocess.run(["git", "add", "style.css"], cwd=base_dir, check=True)
        subprocess.run(
            ["git", "-c", "user.name=T", "-c", "user.email=t@e.com", "commit", "-m", "base"],
            cwd=base_dir,
            check=True,
            stdout=subprocess.DEVNULL,
        )

        # Copy clean repo before committing patch
        shutil.copytree(base_dir, clean_dir, dirs_exist_ok=True)

        # Apply approved patch via our service
        new_content = ":root { --accent: #80E6AE; }\n"
        apply_patches_to_git_branch(
            base_dir,
            "ai/theme",
            [{"path": "style.css", "content": new_content, "message": "theme accent"}],
        )

        # Export patch from HEAD~1..HEAD
        diff_proc = subprocess.run(
            ["git", "diff", "HEAD~1", "HEAD"],
            cwd=base_dir,
            text=True,
            stdout=subprocess.PIPE,
            check=True,
        )
        patch_file = os.path.join(clean_dir, "changes.patch")
        with open(patch_file, "w", encoding="utf-8") as fp:
            fp.write(diff_proc.stdout)

        # Verify git apply --check & git apply succeed on clean copy
        chk = subprocess.run(["git", "apply", "--check", patch_file], cwd=clean_dir, check=False)
        assert chk.returncode == 0
        app_res = subprocess.run(["git", "apply", patch_file], cwd=clean_dir, check=False)
        assert app_res.returncode == 0

        with open(os.path.join(clean_dir, "style.css"), "r", encoding="utf-8") as fp:
            assert fp.read() == new_content

        # Secret scan still blocks export
        with pytest.raises(GitOutputError) as exc:
            apply_patches_to_git_branch(
                base_dir,
                "ai/leak",
                [{"path": "bad.py", "content": "ghp_" + "X" * 32, "message": "bad"}],
            )
        assert exc.value.code == "secret_detected"
    finally:
        shutil.rmtree(base_dir, ignore_errors=True)
        shutil.rmtree(clean_dir, ignore_errors=True)


# --- Gap 5 (Phase 0): Mocked git clone, read-only .git removal, index, cleanup ---
def test_clone_strips_readonly_git_and_indexes():
    db = get_session_local()()
    pid = f"test-gh-{uuid.uuid4().hex[:8]}"
    db.add(ProjectEntity(id=pid, name=pid, status="initialized"))
    db.commit()
    try:
        captured = {}

        def fake_run(cmd, shell=False, env=None, **kwargs):
            captured["cmd"] = cmd
            captured["shell"] = shell
            captured["env"] = env or {}
            dest = cmd[-1]
            os.makedirs(os.path.join(dest, ".git", "objects", "pack"), exist_ok=True)
            idx_path = os.path.join(dest, ".git", "objects", "pack", "pack-123.idx")
            with open(idx_path, "w", encoding="utf-8") as fp:
                fp.write("readonly")
            os.chmod(idx_path, stat.S_IREAD)
            with open(os.path.join(dest, "hello.py"), "w", encoding="utf-8") as fp:
                fp.write("def hello():\n    return 42\n")
            return subprocess.CompletedProcess(args=cmd, returncode=0, stdout="", stderr="")

        with patch("backend.app.services.github_import.subprocess.run", side_effect=fake_run):
            cloned = clone_github_repo("https://github.com/org/sample", pid)

        assert isinstance(captured["cmd"], list)
        assert captured["shell"] is False
        assert captured["env"].get("GIT_TERMINAL_PROMPT") == "0"
        assert not os.path.exists(os.path.join(cloned.dest_dir, ".git"))

        job_id = str(uuid.uuid4())
        db.add(JobEntity(id=job_id, project_id=pid, status="pending"))
        db.commit()
        indexer_service.run_indexing(db, pid, job_id)
        job = db.get(JobEntity, job_id)
        assert job.files_processed > 0

        # Clone failure leaves no tmp dir behind
        def fake_fail(cmd, **kwargs):
            os.makedirs(cmd[-1], exist_ok=True)
            return subprocess.CompletedProcess(args=cmd, returncode=128, stdout="", stderr="not found")

        with patch("backend.app.services.github_import.subprocess.run", side_effect=fake_fail):
            with pytest.raises(GitHubImportError) as fexc:
                clone_github_repo("https://github.com/org/missing", pid)
            assert fexc.value.code == "repo_not_found"
    finally:
        proj = db.get(ProjectEntity, pid)
        if proj:
            db.delete(proj)
            db.commit()
        pdir = os.path.join(settings.UPLOAD_DIR, pid)
        if os.path.exists(pdir):
            shutil.rmtree(pdir, ignore_errors=True)
        db.close()
