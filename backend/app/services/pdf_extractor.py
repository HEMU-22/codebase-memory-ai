import multiprocessing
import os
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

DEFAULT_PDF_TIMEOUT_SECONDS = 30.0
DEFAULT_PDF_MAX_PAGES = 500
DEFAULT_PDF_MAX_TEXT_BYTES = 5 * 1024 * 1024  # 5 MB extracted text cap

_JS_SNIPPET_RE = re.compile(r"/JavaScript\b|/JS\b|/OpenAction\b|/AA\b", re.IGNORECASE)


@dataclass
class ExtractedPage:
    page_number: int
    text: str
    has_text_layer: bool


@dataclass
class PDFExtractionResult:
    ok: bool
    status: str  # indexed | limited: scanned, OCR not enabled | rejected: encrypted | error
    page_count: int = 0
    blank_page_count: int = 0
    pages: List[ExtractedPage] = field(default_factory=list)
    error_code: Optional[str] = None
    error_message: Optional[str] = None
    truncated: bool = False
    javascript_detected: bool = False


def _strip_control_and_js(text: str) -> str:
    """Normalizes extracted text as passive data only; strips null bytes."""
    if not text:
        return ""
    return text.replace("\x00", "").strip()


def _pdf_worker(
    pdf_path: str,
    max_pages: int,
    max_text_bytes: int,
    result_queue: "multiprocessing.Queue[Dict[str, Any]]",
) -> None:
    """Isolated worker process so malformed PDFs cannot crash the main FastAPI server."""
    try:
        from pypdf import PdfReader

        # Quick passive scan for embedded JS/action markers (never executed)
        js_detected = False
        try:
            with open(pdf_path, "rb") as raw_fp:
                head = raw_fp.read(512 * 1024)
                if _JS_SNIPPET_RE.search(head.decode("latin-1", errors="ignore")):
                    js_detected = True
        except Exception:
            pass

        reader = PdfReader(pdf_path, strict=False)
        if reader.is_encrypted:
            result_queue.put(
                {
                    "ok": False,
                    "status": "rejected: encrypted",
                    "page_count": 0,
                    "blank_page_count": 0,
                    "pages": [],
                    "error_code": "pdf_encrypted",
                    "error_message": "password-protected PDFs are not supported.",
                    "truncated": False,
                    "javascript_detected": js_detected,
                }
            )
            return

        total_pages = len(reader.pages)
        if total_pages == 0:
            result_queue.put(
                {
                    "ok": False,
                    "status": "error",
                    "page_count": 0,
                    "blank_page_count": 0,
                    "pages": [],
                    "error_code": "pdf_empty",
                    "error_message": "PDF contains no pages.",
                    "truncated": False,
                    "javascript_detected": js_detected,
                }
            )
            return

        if total_pages > max_pages:
            result_queue.put(
                {
                    "ok": False,
                    "status": f"rejected: exceeds {max_pages}-page limit",
                    "page_count": total_pages,
                    "blank_page_count": 0,
                    "pages": [],
                    "error_code": "pdf_page_limit_exceeded",
                    "error_message": f"PDF has {total_pages} pages, exceeding the {max_pages}-page limit.",
                    "truncated": False,
                    "javascript_detected": js_detected,
                }
            )
            return

        pages_out: List[Dict[str, Any]] = []
        blank_pages = 0
        total_bytes = 0
        truncated = False

        for idx, page in enumerate(reader.pages, start=1):
            raw_text = ""
            try:
                raw_text = page.extract_text() or ""
            except Exception:
                raw_text = ""
            cleaned = _strip_control_and_js(raw_text)
            if not cleaned:
                blank_pages += 1
                pages_out.append({"page_number": idx, "text": "", "has_text_layer": False})
                continue

            encoded = cleaned.encode("utf-8", errors="ignore")
            if total_bytes + len(encoded) > max_text_bytes:
                remaining = max(0, max_text_bytes - total_bytes)
                if remaining > 0:
                    clipped = encoded[:remaining].decode("utf-8", errors="ignore").strip()
                    if clipped:
                        pages_out.append({"page_number": idx, "text": clipped, "has_text_layer": True})
                        total_bytes += len(clipped.encode("utf-8"))
                truncated = True
                break

            total_bytes += len(encoded)
            pages_out.append({"page_number": idx, "text": cleaned, "has_text_layer": True})

        # If more than half of the pages have no extractable text, mark as scanned/limited
        if blank_pages > (total_pages / 2.0):
            result_queue.put(
                {
                    "ok": True,
                    "status": "limited: scanned, OCR not enabled",
                    "page_count": total_pages,
                    "blank_page_count": blank_pages,
                    "pages": [],  # Do not index scanned PDFs as if they had text
                    "error_code": None,
                    "error_message": (
                        f"Scanned or image-only PDF ({blank_pages}/{total_pages} pages have no text layer). "
                        "OCR is not enabled."
                    ),
                    "truncated": truncated,
                    "javascript_detected": js_detected,
                }
            )
            return

        result_queue.put(
            {
                "ok": True,
                "status": "indexed",
                "page_count": total_pages,
                "blank_page_count": blank_pages,
                "pages": pages_out,
                "error_code": None,
                "error_message": None,
                "truncated": truncated,
                "javascript_detected": js_detected,
            }
        )
    except Exception as exc:
        result_queue.put(
            {
                "ok": False,
                "status": "error",
                "page_count": 0,
                "blank_page_count": 0,
                "pages": [],
                "error_code": "pdf_malformed",
                "error_message": f"Malformed or unreadable PDF: {type(exc).__name__}",
                "truncated": False,
                "javascript_detected": False,
            }
        )


def extract_pdf_in_worker(
    pdf_path: str,
    timeout_seconds: float = DEFAULT_PDF_TIMEOUT_SECONDS,
    max_pages: int = DEFAULT_PDF_MAX_PAGES,
    max_text_bytes: int = DEFAULT_PDF_MAX_TEXT_BYTES,
) -> PDFExtractionResult:
    """Runs PDF text extraction in an isolated child process with hard timeout enforcement."""
    if not os.path.isfile(pdf_path):
        return PDFExtractionResult(
            ok=False,
            status="error",
            error_code="pdf_missing",
            error_message="PDF file not found.",
        )

    ctx = multiprocessing.get_context("spawn")
    queue: "multiprocessing.Queue[Dict[str, Any]]" = ctx.Queue(maxsize=1)
    proc = ctx.Process(
        target=_pdf_worker,
        args=(pdf_path, max_pages, max_text_bytes, queue),
        daemon=True,
    )
    proc.start()
    proc.join(timeout=timeout_seconds)

    if proc.is_alive():
        proc.terminate()
        proc.join(timeout=2.0)
        if proc.is_alive():
            proc.kill()
            proc.join(timeout=1.0)
        return PDFExtractionResult(
            ok=False,
            status="error",
            error_code="pdf_timeout",
            error_message=f"PDF extraction timed out after {timeout_seconds}s.",
        )

    if queue.empty():
        return PDFExtractionResult(
            ok=False,
            status="error",
            error_code="pdf_worker_crashed",
            error_message="PDF extraction worker exited unexpectedly.",
        )

    raw = queue.get()
    pages = [
        ExtractedPage(
            page_number=int(p["page_number"]),
            text=str(p["text"]),
            has_text_layer=bool(p["has_text_layer"]),
        )
        for p in raw.get("pages", [])
    ]
    return PDFExtractionResult(
        ok=bool(raw.get("ok")),
        status=str(raw.get("status", "error")),
        page_count=int(raw.get("page_count", 0)),
        blank_page_count=int(raw.get("blank_page_count", 0)),
        pages=pages,
        error_code=raw.get("error_code"),
        error_message=raw.get("error_message"),
        truncated=bool(raw.get("truncated", False)),
        javascript_detected=bool(raw.get("javascript_detected", False)),
    )
