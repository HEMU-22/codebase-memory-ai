import asyncio
import io
import logging
import os
import shutil
import subprocess
import uuid
import zipfile
from unittest.mock import patch

import pytest

from backend.app.api.v1.endpoints import upload
from backend.app.core.config import settings
from backend.app.db.session import get_session_local
from backend.app.models.entities import Project as ProjectEntity, File as FileEntity, CodeSymbol as SymbolEntity, AnalysisJob as JobEntity
from backend.app.services.github_import import (
    GitHubImportError,
    clone_github_repo,
    redact_secrets,
    validate_github_url,
)
from backend.app.services.indexer import indexer_service


class _FakeUploadFile:
    def __init__(self, filename: str, data: bytes, content_type: str = "application/octet-stream"):
        self.filename = filename
        self.content_type = content_type
        self._buf = io.BytesIO(data)

    async def read(self, size: int = -1) -> bytes:
        return self._buf.read(size)

    async def close(self) -> None:
        self._buf.close()


def _make_project(db) -> str:
    pid = f"test-fix1-{uuid.uuid4().hex[:8]}"
    proj = ProjectEntity(id=pid, name=f"Fix1 {pid}", status="initialized")
    db.add(proj)
    db.commit()
    return pid


def _cleanup_project(db, pid: str):
    proj = db.get(ProjectEntity, pid)
    if proj:
        db.delete(proj)
        db.commit()
    proj_dir = os.path.join(settings.UPLOAD_DIR, pid)
    if os.path.exists(proj_dir):
        shutil.rmtree(proj_dir, ignore_errors=True)


def test_upload_zip_auto_indexes_and_extracts_symbols():
    db = get_session_local()()
    pid = _make_project(db)
    try:
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr(
                "app/service.py",
                "def compute_total(a: int, b: int) -> int:\n    return a + b\n",
            )
            zf.writestr(
                "app/utils.ts",
                "export function greet(name: string): string { return `hi ${name}`; }\n",
            )

        up = _FakeUploadFile("sample_repo.zip", buf.getvalue(), "application/zip")
        resp = asyncio.run(upload.upload_codebase_files(project_id=pid, files=[up], db=db))

        assert resp.success is True
        assert len(resp.data.accepted_files) == 1
        assert len(resp.data.rejected_files) == 0
        assert resp.data.job_id is not None
        assert resp.data.files_indexed >= 2
        assert resp.data.symbols_extracted >= 1

        # Verify persisted DB rows
        file_count = db.query(FileEntity).filter(FileEntity.project_id == pid).count()
        sym_count = db.query(SymbolEntity).filter(SymbolEntity.project_id == pid).count()
        assert file_count >= 2
        assert sym_count >= 1

        proj = db.get(ProjectEntity, pid)
        assert proj.status == "ready"
    finally:
        _cleanup_project(db, pid)
        db.close()


def test_zero_files_never_marked_ready():
    db = get_session_local()()
    pid = _make_project(db)
    try:
        job_id = str(uuid.uuid4())
        db.add(JobEntity(id=job_id, project_id=pid, status="pending"))
        db.commit()

        indexer_service.run_indexing(db, pid, job_id)
        proj = db.get(ProjectEntity, pid)
        assert proj.status != "ready"
        assert proj.status == "empty"
    finally:
        _cleanup_project(db, pid)
        db.close()


def test_upload_rejects_zip_slip_and_oversize_file():
    db = get_session_local()()
    pid = _make_project(db)
    try:
        # 1. Zip-Slip traversal
        bad_buf = io.BytesIO()
        with zipfile.ZipFile(bad_buf, "w") as zf:
            zf.writestr("../../evil.py", "print('pwn')\n")
        bad_zip = _FakeUploadFile("evil.zip", bad_buf.getvalue(), "application/zip")

        # 2. Oversized single file
        big_data = b"x = 1\n" * ((settings.MAX_INDEXABLE_FILE_SIZE_KB * 1024 // 6) + 200)
        big_file = _FakeUploadFile("huge.py", big_data, "text/x-python")

        resp = asyncio.run(upload.upload_codebase_files(project_id=pid, files=[bad_zip, big_file], db=db))
        assert resp.success is False
        assert len(resp.data.accepted_files) == 0
        assert len(resp.data.rejected_files) == 2

        codes = {r.code for r in resp.data.rejected_files}
        assert "unsafe_archive" in codes
        assert "too_large" in codes
    finally:
        _cleanup_project(db, pid)
        db.close()


@pytest.mark.parametrize(
    "bad_url",
    [
        "http://github.com/org/repo",
        "https://gitlab.com/org/repo",
        "file:///etc/passwd",
        "https://github.com/org/repo/tree/main",
        "https://github.com/org",
        "https://user:secret@github.com/org/repo",
        "https://github.com/org/repo?foo=bar",
        "https://github.com:8443/org/repo",
        "not-a-url",
    ],
)
def test_validate_github_url_rejects_ssrf_and_invalid_paths(bad_url: str):
    with pytest.raises(GitHubImportError) as exc:
        validate_github_url(bad_url)
    assert exc.value.code == "invalid_url"


def test_validate_github_url_accepts_valid_repo_and_branch():
    owner, repo, branch = validate_github_url("https://github.com/openai/tiktoken.git", "main")
    assert owner == "openai"
    assert repo == "tiktoken"
    assert branch == "main"


def test_github_token_never_leaks_in_logs_or_errors(caplog):
    secret = "ghp_TESTSECRETTOKEN1234567890abcdef"
    with caplog.at_level(logging.WARNING):
        fake_proc = subprocess.CompletedProcess(
            args=["git"],
            returncode=128,
            stdout="",
            stderr=f"fatal: Authentication failed for 'https://{secret}@github.com/org/priv.git/'",
        )
        with patch("backend.app.services.github_import.subprocess.run", return_value=fake_proc):
            with pytest.raises(GitHubImportError) as exc:
                clone_github_repo(
                    repo_url="https://github.com/org/priv",
                    project_id="test-redact",
                    token=secret,
                )
            assert exc.value.code == "auth_required"
            assert secret not in exc.value.message
            assert secret not in caplog.text

    assert secret not in redact_secrets(f"error token={secret}", secret)


def test_github_clone_timeout_returns_timeout_code():
    with patch(
        "backend.app.services.github_import.subprocess.run",
        side_effect=subprocess.TimeoutExpired(cmd="git", timeout=120),
    ):
        with pytest.raises(GitHubImportError) as exc:
            clone_github_repo(
                repo_url="https://github.com/org/repo",
                project_id="test-timeout",
                timeout_seconds=120,
            )
        assert exc.value.code == "timeout"
