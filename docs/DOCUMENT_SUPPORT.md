# Document Support (PDF & Mixed ZIPs) — Codebase Memory AI

## Extraction Library
- **Package:** `pypdf==5.4.0` (pinned in `backend/requirements.txt`)
- **License:** BSD-3-Clause
- **Isolation:** Extraction executes in a separate worker process with per-file timeout (`30s`), page cap (`500` pages), and extracted-text cap (`5 MB`).

## Supported vs. Unsupported PDFs
| Type | Behavior |
|---|---|
| Text-based PDF (`.pdf`, standalone or inside `.zip`) | Extracted per page, chunked with sliding character windows, embedded (`kind = document`), searchable & cited as `filename.pdf, page N`. |
| Mixed ZIP (source code + PDFs) | Source files parsed via Tree-sitter AST; PDFs extracted as `kind = document` with 0 AST symbols. |
| Encrypted / password-protected PDF | Rejected with `"password-protected PDFs are not supported."` |
| Scanned / image-only PDF (`> 50%` pages without text layer) | Marked `limited: scanned, OCR not enabled`; not indexed as text. |
| Malformed / corrupt PDF | Handled inside isolated worker; returns error status without crashing server. |
| PDF with embedded JavaScript / actions | Treated as passive data only; JavaScript & actions are never executed. |
| PDF > 500 pages or > 5 MB extracted text | Stopped and rejected/reported with limit reason. |

## OCR Note
OCR is **not included**. Adding OCR later would require an explicit optical character recognition engine (e.g., Tesseract or a vision model) with additional CPU/memory/privacy controls.

## Privacy Note
Extracted text from uploaded PDF documents is sent to the configured embedding and chat AI providers under the **same consent, redaction, and quota rules** as uploaded source code.

## Performance Benchmark (50-Page Text PDF)
- *Pending implementation (will be measured and recorded in sub-phase D-e: extraction ms/page and peak worker memory).*

### Measured 50-Page Benchmark Results
- Total extraction time (isolated `spawn` worker process): `1883.7 ms` (`37.67 ms/page`)
- Peak parent memory (`tracemalloc`): `1.16 MB` (`1187.2 KB`)
- Pages extracted: `50 / 50` (`ok=True`)
