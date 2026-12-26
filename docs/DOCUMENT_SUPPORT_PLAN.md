# Document Support Plan — ZIP and PDF Indexing

## 1. Audit: Where the Current Code Assumes Every File Is Source Code
1. **`backend/app/core/config.py:55`** — `IGNORED_EXTENSIONS` explicitly includes `".pdf"`, blocking `.pdf` uploads and directory scans.
2. **`backend/app/api/v1/endpoints/upload.py:88,111`** — Rejects extensions in `IGNORED_EXTENSIONS` and caps all non-ZIP uploads at `MAX_INDEXABLE_FILE_SIZE_KB` (2 MB) instead of `MAX_FILE_SIZE_MB` (50 MB) for PDFs.
3. **`backend/app/services/indexer.py:101,111`** — `scan_directory_files()` skips `.pdf` and rejects files containing null bytes (`is_binary_content`), and `index_project()` passes every discovered file into Tree-sitter (`parser_manager`) for AST symbol extraction.
4. **`backend/app/models/entities/file.py`** — `File` table has no `kind` (`source` | `document` | `unsupported`) or `page_count` column.
5. **`backend/app/models/entities/embedding.py`** — `Embedding` table has no `kind` (`source` | `document`), `page_number`, `char_start`, or `char_end` metadata columns.
6. **`backend/app/rag/chunking/chunker.py`** — `CodeChunker` splits strictly by `splitlines()` and AST symbols; there is no character/word sliding-window chunker for page-based document text.
7. **`backend/app/rag/retrieval/` & `prompts.py`** — Citations format exclusively as `file_path (lines start-end)`; document chunks require `filename.pdf, page N` citations and document-only evidence notices.
8. **`frontend/src/components/upload/ProjectUploadScreen.tsx` & Dashboard/Projects** — File input `accept` excludes `.pdf`; project counts do not separate source files from documents.

---

## 2. Library Choice & License
- **Library:** `pypdf==5.4.0` (pinned exact version in `backend/requirements.txt`)
- **License:** BSD-3-Clause (permissive, compatible with commercial and open-source distribution)
- **Why:** Pure Python, zero native C/C++ PDF engine vulnerabilities, supports encryption detection (`reader.is_encrypted`), per-page text extraction, and never executes embedded PDF JavaScript or actions.

---

## 3. File Kinds & Extraction Flow
- **File `kind` enum (`files.kind`, default `'source'`):**
  - `source`: code files parsed via Tree-sitter AST (unchanged).
  - `document`: `.pdf` files extracted via isolated worker process; **never** sent to AST parser, produce **0** code symbols/relationships.
  - `unsupported`: rejected binaries / invalid types with explicit reason.
- **PDF Extraction Worker (`backend/app/services/pdf_extractor.py`):**
  - Runs in a dedicated `multiprocessing` worker process with strict timeout (default `30s`) and memory cap so a malformed PDF cannot crash FastAPI.
  - Enforces page cap (`MAX_PDF_PAGES = 500`) and extracted text cap (`MAX_PDF_TEXT_BYTES = 5 MB`).
  - Strips/ignores embedded JavaScript & PDF actions (reads text streams only, never invokes action handlers).
  - **Encrypted PDFs:** rejected with `"password-protected PDFs are not supported."`
  - **Scanned / image-only PDFs:** pages with empty text recorded as `no text layer`; if `> 50%` of pages have no text, file is marked `limited: scanned, OCR not enabled` and not indexed as if it had text.
  - **Malformed PDFs:** caught cleanly in worker, returns error status without crashing server; temp files always cleaned up.
- **ZIP Handling:**
  - Mixed ZIPs (source + `.pdf`) processed per entry kind; PDF bytes count toward `MAX_ARCHIVE_SIZE_MB` / `MAX_EXTRACTED_SIZE_MB` and undergo all existing Zip-Slip, symlink, and zip-bomb checks.

---

## 4. Explicitly Unsupported (Honest Limits)
- Scanned/image-only PDFs without an embedded text layer (OCR is not enabled).
- Password-protected / encrypted PDFs.
- Interactive PDF forms and embedded PDF JavaScript actions (stripped/ignored).
- PDFs exceeding 500 pages or 5 MB of extracted text.

---

## 5. Sub-Phase Split
- **D-a (Model & Upload Validation):** Add `kind` & `page_count` to `File`, `kind`/`page_number`/`char_start`/`char_end` to `Embedding` (+ SQLite/Postgres migration), allow `.pdf` in `upload.py` and ZIP extraction with all safety caps intact.
- **D-b (PDF Extraction & Document Chunking):** Add pinned `pypdf==5.4.0`, isolated worker `pdf_extractor.py` (timeout, page cap, 5 MB text cap, encrypted/scanned/JS/malformed handling), and sliding-window `DocumentChunker` storing page + char offsets.
- **D-c (Indexing, Hybrid Search & Chat Citations):** Branch `indexer.py` by file `kind`, index document chunks into `embeddings` (`kind='document'`), surface `filename.pdf, page N` in search and RAG chat responses (with document-only evidence notice).
- **D-d (Frontend UI):** Update Upload screen (`.pdf` + `.zip`, kind/status/page count), Projects & Dashboard (separate document count from source count; honest badges).
- **D-e (Tests, Benchmarks & Docs):** Write all 12 required failing-first pytest tests, run full suite (`docs/verification/documents_pytest.txt`), benchmark 50-page PDF (ms/page + peak RAM) in `docs/DOCUMENT_SUPPORT.md`, update `BUILD_PROGRESS.md` & `FEATURE_MATRIX.md`, and deploy/verify live.

**Status:** Waiting for approval before editing code.
