import os
import tempfile
import zipfile
import pytest
from backend.app.core.exceptions import AppException
from backend.app.services.indexer import (
    safe_extract_zip,
    scan_directory_files,
    indexer_service,
)
from backend.app.models.entities import Project, AnalysisJob


def test_zip_path_traversal_prevention():
    """ZIP archives attempting to write outside target destination must be blocked."""
    temp_dir = tempfile.mkdtemp()
    malicious_zip = os.path.join(temp_dir, "malicious.zip")
    extract_target = os.path.join(temp_dir, "extracted")

    with zipfile.ZipFile(malicious_zip, "w") as zf:
        # Malicious Zip Slip entry
        zf.writestr("../../etc/passwd", "root:x:0:0:")

    with pytest.raises(AppException) as excinfo:
        safe_extract_zip(malicious_zip, extract_target)

    assert excinfo.value.status_code == 400
    assert "traversal" in str(excinfo.value.message).lower() or "suspicious" in str(excinfo.value.message).lower()


def test_zip_oversized_archive_protection(monkeypatch):
    """Archives exceeding configured uncompressed size limit must be blocked."""
    from backend.app.core.config import settings
    # Set small temporary limit of 1MB for test
    monkeypatch.setattr(settings, "MAX_ARCHIVE_SIZE_MB", 1)

    temp_dir = tempfile.mkdtemp()
    large_zip = os.path.join(temp_dir, "large.zip")
    extract_target = os.path.join(temp_dir, "extracted")

    with zipfile.ZipFile(large_zip, "w") as zf:
        # Write 2MB payload
        zf.writestr("big_file.txt", "a" * (2 * 1024 * 1024))

    with pytest.raises(AppException) as excinfo:
        safe_extract_zip(large_zip, extract_target)

    assert excinfo.value.status_code == 400
    assert "exceeds maximum uncompressed size" in str(excinfo.value.message).lower()


def test_directory_scanning_exclusions():
    """Scanner must exclude ignored folders (.git, node_modules, .venv) and binary files."""
    temp_dir = tempfile.mkdtemp()

    # Valid files
    os.makedirs(os.path.join(temp_dir, "src"), exist_ok=True)
    with open(os.path.join(temp_dir, "src", "app.py"), "w") as f:
        f.write("def run(): pass\n")

    # Ignored directory: node_modules
    os.makedirs(os.path.join(temp_dir, "node_modules", "package"), exist_ok=True)
    with open(os.path.join(temp_dir, "node_modules", "package", "index.js"), "w") as f:
        f.write("console.log('ignored');\n")

    # Ignored directory: .git
    os.makedirs(os.path.join(temp_dir, ".git"), exist_ok=True)
    with open(os.path.join(temp_dir, ".git", "config"), "w") as f:
        f.write("repo config\n")

    # Ignored extension: binary .exe
    with open(os.path.join(temp_dir, "program.exe"), "wb") as f:
        f.write(b"MZ\x90\x00\x03\x00\x00\x00")

    scanned = scan_directory_files(temp_dir)
    rel_paths = [rel for _, rel in scanned]

    assert "src/app.py" in rel_paths
    assert not any("node_modules" in p for p in rel_paths)
    assert not any(".git" in p for p in rel_paths)
    assert not any(p.endswith(".exe") for p in rel_paths)


def test_end_to_end_project_indexing(db_session):
    """Tests the full indexing pipeline with file and symbol storage."""
    project_id = "test-indexing-proj"
    project = Project(
        id=project_id,
        name="Indexing Test Project",
        status="initialized",
    )
    job = AnalysisJob(
        id="test-job-123",
        project_id=project_id,
        status="pending",
    )
    db_session.add(project)
    db_session.add(job)
    db_session.commit()

    # Create temporary directory with Python and TypeScript files
    temp_dir = tempfile.mkdtemp()
    with open(os.path.join(temp_dir, "math.py"), "wb") as f:
        f.write(b"def add(a: int, b: int) -> int:\n    return a + b\n")

    with open(os.path.join(temp_dir, "service.ts"), "wb") as f:
        f.write(b"export class AuthService {\n    login() { return true; }\n}\n")

    # Run indexer
    finished_job = indexer_service.run_indexing(
        db=db_session,
        project_id=project_id,
        job_id="test-job-123",
        target_dir=temp_dir,
    )

    assert finished_job.status == "completed"
    assert finished_job.files_processed == 2
    assert finished_job.symbols_extracted >= 2
    assert project.status == "ready"
