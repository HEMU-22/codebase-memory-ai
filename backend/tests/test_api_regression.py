import os
import pytest
from backend.app.api.v1.endpoints import (
    health,
    projects,
    analysis,
    chat,
    bug_detection,
    code_graph,
)
from backend.app.models.schemas.projects import ProjectCreate
from backend.app.models.schemas.analysis import AnalysisTriggerRequest
from backend.app.models.schemas.chat import ChatRequest
from backend.app.models.schemas.bug_detection import BugDetectionScanRequest
from backend.app.core.config import settings


def test_health_endpoint():
    resp = health.check_health()
    assert resp.success is True
    assert resp.data.project == "Codebase Memory AI"
    assert resp.data.database is not None
    assert resp.data.database.tables_accessible is True


def test_project_crud_and_isolation(db_session):
    # 1. Create project
    create_req = ProjectCreate(
        name="Regression Test Project",
        description="Verifying project endpoints",
    )
    res_create = projects.create_project(create_req, db=db_session)
    assert res_create.success is True
    proj_id = res_create.data.id

    # 2. Get project
    res_get = projects.get_project(proj_id, db=db_session)
    assert res_get.success is True
    assert res_get.data.name == "Regression Test Project"

    # 3. List projects
    res_list = projects.list_projects(db=db_session)
    assert res_list.success is True
    assert any(p.id == proj_id for p in res_list.data)

    # 4. Delete project
    res_del = projects.delete_project(proj_id, db=db_session)
    assert res_del.success is True
    assert res_del.data["deleted_project_id"] == proj_id


def test_analysis_trigger_and_job_endpoints(db_session):
    # Create project
    res_create = projects.create_project(
        ProjectCreate(name="Analysis API Test"),
        db=db_session,
    )
    proj_id = res_create.data.id

    # Write test file into project folder
    proj_dir = os.path.join(settings.UPLOAD_DIR, proj_id)
    os.makedirs(proj_dir, exist_ok=True)
    with open(os.path.join(proj_dir, "app.py"), "wb") as f:
        f.write(b"import math\ndef calc():\n    return math.sqrt(16)\n")

    # Trigger analysis
    trigger_req = AnalysisTriggerRequest(project_id=proj_id)
    res_trigger = analysis.trigger_analysis(trigger_req, db=db_session)
    assert res_trigger.success is True
    job_id = res_trigger.data.job_id
    assert res_trigger.data.status == "completed"
    assert res_trigger.data.files_processed >= 1
    assert res_trigger.data.symbols_extracted >= 1

    # Query analysis job by ID
    res_job = analysis.get_analysis_job(job_id, db=db_session)
    assert res_job.success is True
    assert res_job.data.job_id == job_id
    assert res_job.data.status == "completed"

    # Query project summary status
    res_status = analysis.get_project_analysis_status(proj_id, db=db_session)
    assert res_status.success is True
    assert res_status.data.total_files_analyzed >= 1
    assert "python" in res_status.data.languages_detected


def test_paginated_files_symbols_relationships(db_session):
    # Create project
    proj_res = projects.create_project(ProjectCreate(name="Query API Test"), db=db_session)
    proj_id = proj_res.data.id

    pdir = os.path.join(settings.UPLOAD_DIR, proj_id)
    os.makedirs(pdir, exist_ok=True)
    with open(os.path.join(pdir, "main.py"), "wb") as f:
        f.write(b"import os\nclass Server:\n    def start(self): pass\n")
    with open(os.path.join(pdir, "types.ts"), "wb") as f:
        f.write(b"export interface User { id: string; }\n")

    # Trigger indexing
    analysis.trigger_analysis(AnalysisTriggerRequest(project_id=proj_id), db=db_session)

    # 1. Query files with pagination
    res_files = projects.get_project_files(proj_id, limit=10, offset=0, db=db_session)
    assert res_files.success is True
    assert res_files.data.total >= 2
    assert len(res_files.data.items) >= 2

    # Filter files by language
    res_py_files = projects.get_project_files(proj_id, language="python", db=db_session)
    assert res_py_files.success is True
    assert all(f.language == "python" for f in res_py_files.data.items)

    # 2. Query symbols with pagination and filter
    res_syms = projects.get_project_symbols(proj_id, limit=50, offset=0, db=db_session)
    assert res_syms.success is True
    assert res_syms.data.total >= 3
    assert any(s.name == "Server" for s in res_syms.data.items)
    assert any(s.name == "User" for s in res_syms.data.items)

    # Filter symbols by kind
    res_classes = projects.get_project_symbols(proj_id, kind="class", db=db_session)
    assert res_classes.success is True
    assert all(s.kind == "class" for s in res_classes.data.items)

    # 3. Query relationships with pagination
    res_rels = projects.get_project_relationships(proj_id, limit=10, offset=0, db=db_session)
    assert res_rels.success is True
    assert isinstance(res_rels.data.items, list)


def _run_coro(coro):
    """Safely runs an async coroutine without triggering ProactorEventLoop deadlocks in Windows sandbox."""
    try:
        coro.send(None)
    except StopIteration as e:
        return e.value
    raise RuntimeError("Coroutine did not complete synchronously")


def test_phase1_endpoints_compatibility():
    # Chat real RAG pipeline response
    chat_resp = _run_coro(chat.query_codebase(ChatRequest(project_id="test-p", query="How does parser work?")))
    assert chat_resp.success is True
    assert isinstance(chat_resp.data.response, str)
    assert len(chat_resp.data.response) > 0

    # Bug detection endpoint
    bug_resp = _run_coro(bug_detection.scan_for_bugs(BugDetectionScanRequest(project_id="test-p")))
    assert bug_resp.success is True
    assert isinstance(bug_resp.data.issues, list)

    # Code graph endpoint
    graph_resp = _run_coro(code_graph.get_code_graph("test-p"))
    assert graph_resp.success is True
    assert len(graph_resp.data.nodes) > 0


def test_upload_endpoint_alignment():
    """Phase 0: Verify POST /api/v1/upload/{project_id} accepts `files` multipart field for code & zip."""
    import inspect
    import io
    import shutil
    import zipfile
    from backend.app.api.v1.endpoints import upload

    # Verify route parameter contract matches frontend uploadToProject (`files` field on /{project_id})
    sig = inspect.signature(upload.upload_codebase_files)
    assert "project_id" in sig.parameters
    assert "files" in sig.parameters

    class _SyncUploadFile:
        def __init__(self, filename: str, data: bytes, content_type: str = "application/octet-stream"):
            self.filename = filename
            self.content_type = content_type
            self._buf = io.BytesIO(data)

        async def read(self, size: int = -1) -> bytes:
            return self._buf.read(size)

        async def close(self) -> None:
            self._buf.close()

    proj_id = "test-phase0-upload"

    # 1. Single source file upload
    single_file = _SyncUploadFile("sample_module.py", b"def hello():\n    return 'world'\n", "text/x-python")
    resp_single = _run_coro(upload.upload_codebase_files(project_id=proj_id, files=[single_file]))
    assert resp_single.success is True
    assert resp_single.data.total_files == 1
    assert resp_single.data.uploaded_files[0].filename == "sample_module.py"

    # 2. ZIP archive upload
    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w") as zf:
        zf.writestr("main.py", "print('ok')\n")
    zip_file = _SyncUploadFile("repo.zip", zip_buf.getvalue(), "application/zip")
    resp_zip = _run_coro(upload.upload_codebase_files(project_id=proj_id, files=[zip_file]))
    assert resp_zip.success is True
    assert resp_zip.data.total_files == 1
    assert resp_zip.data.uploaded_files[0].filename == "repo.zip"

    # Clean up test upload artifacts
    proj_dir = os.path.join(settings.UPLOAD_DIR, proj_id)
    if os.path.exists(proj_dir):
        shutil.rmtree(proj_dir, ignore_errors=True)
