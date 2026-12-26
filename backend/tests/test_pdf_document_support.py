import io
import os
import tempfile
import time
import uuid
import zipfile
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from backend.app.db.session import get_session_local, init_db
from backend.app.main import app
from backend.app.models.entities import CodeSymbol, Embedding, File as FileEntity, Project
from backend.app.services.pdf_extractor import extract_pdf_in_worker

init_db()
client = TestClient(app)


def _make_text_pdf_bytes(page_texts: list[str], encrypt_password: str | None = None, add_js: bool = False) -> bytes:
    """Builds a real valid PDF in memory with optional text layers, encryption, or embedded JS."""
    writer = PdfWriter()
    for text in page_texts:
        page = writer.add_blank_page(width=612, height=792)
        if text:
            # Attach Helvetica Type1 font & text content stream
            font_dict = DictionaryObject(
                {
                    NameObject("/Type"): NameObject("/Font"),
                    NameObject("/Subtype"): NameObject("/Type1"),
                    NameObject("/BaseFont"): NameObject("/Helvetica"),
                }
            )
            font_ref = writer._add_object(font_dict)
            page[NameObject("/Resources")] = DictionaryObject(
                {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font_ref})}
            )
            safe_txt = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
            stream = DecodedStreamObject()
            stream.set_data(f"BT /F1 12 Tf 72 720 Td ({safe_txt}) Tj ET".encode("latin-1"))
            stream_ref = writer._add_object(stream)
            page[NameObject("/Contents")] = stream_ref
    if add_js:
        writer.add_js("app.alert('SHOULD_NEVER_EXECUTE');")
    if encrypt_password:
        writer.encrypt(encrypt_password)
    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def _create_project(name: str) -> str:
    res = client.post("/api/v1/projects", json={"name": name, "description": "PDF test"})
    assert res.status_code == 201, res.text
    return res.json()["data"]["id"]


def test_valid_pdf_uploads_kind_document_and_page_numbered_chunks():
    pid = _create_project("PDFValid")
    pdf_bytes = _make_text_pdf_bytes(
        [
            "Architecture Overview: The payment gateway uses idempotent keys.",
            "Security Policy: All tokens rotate every twenty four hours.",
        ]
    )
    up = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("spec.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201, up.text

    db = get_session_local()()
    try:
        f = db.query(FileEntity).filter(FileEntity.project_id == pid).first()
        assert f is not None
        assert f.kind == "document"
        assert f.page_count == 2
        assert f.status == "indexed"
        # Documents never produce AST symbols
        syms = db.query(CodeSymbol).filter(CodeSymbol.project_id == pid).count()
        assert syms == 0
        embs = db.query(Embedding).filter(Embedding.project_id == pid).order_by(Embedding.page_number).all()
        assert len(embs) == 2
        assert [e.page_number for e in embs] == [1, 2]
        assert all(e.kind == "document" for e in embs)
    finally:
        db.close()

    # Chat citations show filename.pdf, page N
    chat = client.post(
        "/api/v1/chat",
        json={"project_id": pid, "query": "idempotent keys payment gateway", "llm_provider": "mock"},
    )
    assert chat.status_code == 200, chat.text
    cits = chat.json()["data"]["citations"]
    assert len(cits) >= 1
    assert any(c.get("kind") == "document" and c.get("citation_label") == "spec.pdf, page 1" for c in cits)


def test_mixed_zip_indexes_source_ast_and_pdf_documents_separately():
    pid = _create_project("MixedZip")
    pdf_bytes = _make_text_pdf_bytes(["Runbook page one explains blue green deployment."])
    zbuf = io.BytesIO()
    with zipfile.ZipFile(zbuf, "w") as zf:
        zf.writestr("src/service.py", "def compute_total(a: int, b: int) -> int:\n    return a + b\n")
        zf.writestr("docs/runbook.pdf", pdf_bytes)

    up = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("bundle.zip", zbuf.getvalue(), "application/zip")},
    )
    assert up.status_code == 201, up.text

    db = get_session_local()()
    try:
        files = db.query(FileEntity).filter(FileEntity.project_id == pid).all()
        kinds = {f.filename: f.kind for f in files}
        assert kinds["service.py"] == "source"
        assert kinds["runbook.pdf"] == "document"
        # Source file produced AST symbols; PDF produced 0
        py_file = next(f for f in files if f.filename == "service.py")
        pdf_file = next(f for f in files if f.filename == "runbook.pdf")
        assert db.query(CodeSymbol).filter(CodeSymbol.file_id == py_file.id).count() >= 1
        assert db.query(CodeSymbol).filter(CodeSymbol.file_id == pdf_file.id).count() == 0
    finally:
        db.close()

    # Project listing separates source_files and document_files
    projs = client.get("/api/v1/projects").json()["data"]
    mine = next(p for p in projs if p["id"] == pid)
    assert mine["source_files"] == 1
    assert mine["document_files"] == 1


def test_encrypted_pdf_rejected_with_exact_message():
    pid = _create_project("EncryptedPDF")
    pdf_bytes = _make_text_pdf_bytes(["Secret text"], encrypt_password="topsecretpassword")
    up = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("locked.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201, up.text
    db = get_session_local()()
    try:
        f = db.query(FileEntity).filter(FileEntity.project_id == pid).first()
        assert f is not None
        assert f.status == "rejected: encrypted"
        assert f.error_message == "password-protected PDFs are not supported."
        assert db.query(Embedding).filter(Embedding.project_id == pid).count() == 0
    finally:
        db.close()


def test_scanned_pdf_marked_limited_and_not_indexed_as_text():
    pid = _create_project("ScannedPDF")
    pdf_bytes = _make_text_pdf_bytes(["", "", ""])  # 3 blank/image-only pages
    up = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("scan.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201, up.text
    db = get_session_local()()
    try:
        f = db.query(FileEntity).filter(FileEntity.project_id == pid).first()
        proj = db.get(Project, pid)
        assert f is not None
        assert f.status == "limited: scanned, OCR not enabled"
        assert f.page_count == 3
        assert db.query(Embedding).filter(Embedding.project_id == pid).count() == 0
        assert proj.status == "limited"  # Never "ready" with 0 usable content
    finally:
        db.close()


def test_malformed_pdf_does_not_crash_server():
    pid = _create_project("MalformedPDF")
    up = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("broken.pdf", b"%PDF-1.7\nGARBAGE_CORRUPT_DATA_%%%EOF", "application/pdf")},
    )
    assert up.status_code == 201, up.text
    db = get_session_local()()
    try:
        f = db.query(FileEntity).filter(FileEntity.project_id == pid).first()
        assert f is not None
        assert f.status == "error"
        assert db.query(Embedding).filter(Embedding.project_id == pid).count() == 0
    finally:
        db.close()


def test_pdf_over_page_limit_is_rejected():
    pdf_bytes = _make_text_pdf_bytes([f"Page {i}" for i in range(1, 6)])
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:
        tf.write(pdf_bytes)
        path = tf.name
    try:
        res = extract_pdf_in_worker(path, max_pages=3)
        assert not res.ok
        assert res.error_code == "pdf_page_limit_exceeded"
        assert res.page_count == 5
    finally:
        if os.path.exists(path):
            os.remove(path)


def test_pdf_timeout_kills_worker_and_reports_timeout():
    pdf_bytes = _make_text_pdf_bytes(["Hello timeout check"])
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:
        tf.write(pdf_bytes)
        path = tf.name
    try:
        # 1 millisecond timeout forces child process termination on spawn
        res = extract_pdf_in_worker(path, timeout_seconds=0.001)
        assert not res.ok
        assert res.error_code == "pdf_timeout"
    finally:
        if os.path.exists(path):
            os.remove(path)


def test_pdf_with_javascript_never_executes_actions():
    pdf_bytes = _make_text_pdf_bytes(["Safe passive text content"], add_js=True)
    with tempfile.NamedTemporaryFile(suffix=".pdf", delete=False) as tf:
        tf.write(pdf_bytes)
        path = tf.name
    try:
        res = extract_pdf_in_worker(path)
        assert res.ok
        assert res.javascript_detected is True
        assert any("Safe passive text content" in p.text for p in res.pages)
    finally:
        if os.path.exists(path):
            os.remove(path)


def test_zip_slip_still_rejects_malicious_pdf_entry():
    pid = _create_project("ZipSlipPDF")
    zbuf = io.BytesIO()
    with zipfile.ZipFile(zbuf, "w") as zf:
        zf.writestr("../../evil.pdf", _make_text_pdf_bytes(["evil"]))
    up = client.post(
        f"/api/v1/upload/{pid}",
        files={"files": ("attack.zip", zbuf.getvalue(), "application/zip")},
    )
    assert up.status_code == 201
    data = up.json()["data"]
    assert len(data["rejected_files"]) >= 1
    assert "suspicious path" in data["rejected_files"][0]["reason"].lower()
