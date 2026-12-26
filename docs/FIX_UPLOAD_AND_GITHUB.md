# Phase FIX-1 Plan — GitHub Import, File Upload Pipeline & Light Floating Surfaces

*Root-cause investigation completed strictly from reading the codebase and user screenshots. No application code has been modified yet.*

---

## 1. Confirmed Root Causes (from Code Audit)

| # | Symptom (Screenshots) | Exact Root Cause in Code | File & Line |
|---|---|---|---|
| **A** | `0 files tracked` after uploading ZIP or single files | `POST /api/v1/upload/{project_id}` only writes raw bytes to `uploads/{project_id}/`. It does **not** extract `.zip` files, does **not** create DB `File` rows, does **not** return accepted/rejected files or a `job_id`, and does **not** trigger AST indexing automatically. | `backend/app/api/v1/endpoints/upload.py` lines 12–71 |
| **B** | Manual extra step required after upload | `ProjectUploadScreen.tsx` calls `uploadZip`/`uploadFile` (already aligned to `POST /api/v1/upload/{project_id}` with multipart field `files` from Phase 0) and only displays `"Ready to trigger AST parsing & indexing."` — it never auto-triggers analysis or polls completion, so `total_files` stays `0` unless the user manually clicks **Run AST Indexing**. | `frontend/src/components/upload/ProjectUploadScreen.tsx` lines 61–91 |
| **C** | Projects with `0 files` falsely show green **`Ready`** badge (`Project general-voice-session`, `Project test-p`) | Two places: (1) `indexer.py` sets `project.status = "ready"` unconditionally even when `files_processed == 0`; (2) `ProjectOverviewCard.tsx` **hardcodes** the green `"Ready"` pill for every project instead of reading `proj.status` and `proj.total_files`. | `backend/app/services/indexer.py` lines 134–141 & 253; `frontend/src/components/dashboard/ProjectOverviewCard.tsx` line 138 |
| **D** | GitHub tab shows placeholder warning & does nothing | `"Sync from GitHub"` button only sets a hardcoded info notice (`"GitHub clone integration scheduled..."`). There is no `github_import.py` service and no `POST /api/v1/projects/{project_id}/github-import` endpoint. | `frontend/src/components/upload/ProjectUploadScreen.tsx` lines 387–394 |
| **E** | Bottom-right **Live Assist** button & floating surfaces blend into pure-black background | `App.tsx` (Live Assist pill), `LiveAssistPanel.tsx`, `ToastContext.tsx`, and `Tooltip.tsx` use dark glass (`#0F1115`) on `#000000` with low contrast separation. | `App.tsx`, `LiveAssistPanel.tsx`, `ToastContext.tsx`, `Tooltip.tsx` |

*(Note on `api.ts`: The old `/upload/file` and `/upload/zip` endpoints were already aligned to `POST /api/v1/upload/{project_id}` with multipart field `files` in Phase 0; `uploadFile` and `uploadZip` are thin wrappers around `uploadToProject`.)*

---

## 2. Proposed Sub-Phase Split

### **1a — Upload Contract & Validation (`backend/app/api/v1/endpoints/upload.py`, `models/schemas/upload.py`, `frontend/src/services/api.ts`)**
- Validate each uploaded file (`.zip` archives and supported source files; enforce `MAX_ARCHIVE_SIZE_MB` and `MAX_INDEXABLE_FILE_SIZE_KB`; reject empty/traversal names).
- Reuse `safe_extract_zip` in `indexer.py` (do **not** weaken Zip-Slip or size limits).
- Extend `FileUploadResponse` to return `accepted_files`, `rejected_files` (with `reason`), `job_id`, `files_indexed`, and `status`.
- Update `api.ts` types to surface accepted/rejected files and `job_id`.

### **1b — Auto-Index After Upload & Honest Dashboard Status (`upload.py`, `indexer.py`, `ProjectUploadScreen.tsx`, `ProjectOverviewCard.tsx`)**
- After a successful upload, automatically create an `AnalysisJob` and run `indexer_service.run_indexing(...)` (returning the real `job_id` and indexed counts).
- Fix `indexer.py`: if `files_processed == 0`, set `project.status = "empty"` (never `"ready"`); on exception, set `project.status = "error"` with `error_message`.
- Fix `ProjectOverviewCard.tsx`: replace hardcoded `"Ready"` badge with real status mapping (`ready` + `total_files > 0` → `Ready`; `0 files` → `Empty` / `Needs Upload`; `error`/`failed` → `Error`; `running` → `Indexing`).
- Upgrade `ProjectUploadScreen.tsx`: upload progress/stages, per-file accepted/rejected feedback, toast on success (`ToastContext`), inline error on failure (no `alert()`), automatic `refreshProjects()` so Dashboard updates immediately.
- Add backend regression tests: sample ZIP upload → non-zero `total_files` and symbols; Zip-Slip & oversize rejection preserved; `0 files` does not report `ready`.

### **1c — GitHub Import Backend (`backend/app/services/github_import.py`, `backend/app/api/v1/endpoints/projects.py`)**
- Strict URL validator allowing **only** `https://github.com/{owner}/{repo}` (reject any other host, scheme, query/fragment, or extra path segments → SSRF protection).
- Optional branch/tag validation (alphanumeric, `-`, `_`, `.`, `/`, no leading `-`, no `..`).
- Clone via `subprocess.run(["git", "clone", "--depth", "1", "--single-branch", ...], shell=False, timeout=120, env={..., "GIT_TERMINAL_PROMPT": "0", "GIT_CONFIG_NOSYSTEM": "1"})` with hooks disabled (`-c core.hooksPath=/dev/null`) into `uploads/tmp/{uuid}/`.
- Private repo support: resolve optional token from the existing Fernet-encrypted `key_store.py` (`provider="github"`), pass via HTTP `Authorization` extraheader **only** in subprocess `git -c` / env (never in the URL, logs, or error text). Strip any token pattern from all error messages.
- Check cloned size against `MAX_ARCHIVE_SIZE_MB`, remove `.git/`, copy/move into `uploads/{project_id}/`, and run the exact same `indexer_service.run_indexing(...)`.
- Add endpoint `POST /api/v1/projects/{project_id}/github-import` with `{ repo_url, branch?, token? }` (if `token` is supplied, save write-only via `key_store.save_provider_key(..., provider="github")` and never echo it back).
- Distinct error codes: `invalid_url`, `repo_not_found`, `auth_required`, `timeout`, `too_large`, `clone_failed`.
- Tests: invalid URL/SSRF rejections, token redaction in logs/responses (captured logs), simulated timeout returns `timeout` error code.

### **1d — GitHub Import UI (`ProjectUploadScreen.tsx`, `api.ts`)**
- Remove the placeholder warning completely.
- Real form: Repository URL, Branch (optional), Private Repo Token (write-only password input, cleared after submit, never displayed again).
- Stage indicator: `Cloning` → `Extracting` → `Indexing` → `Complete` with final file count.
- Disable submit while running (prevent double submit).

### **1e — Light Floating Surfaces (`index.css`, `App.tsx`, `LiveAssistPanel.tsx`, `ToastContext.tsx`, `Tooltip.tsx`)**
- Add CSS variables in `index.css`:
  - `--float-bg: #F4F4F1` (body)
  - `--float-fg: #0A0A0A` (primary text — `18.3:1` on `#F4F4F1`)
  - `--float-muted: #4A4A4A` (secondary text — `8.1:1` on `#F4F4F1`)
  - `--float-header: #0A0A0A` (header bar with `#FFFFFF` title and `#80E6AE` mint status dot)
  - `--float-border: rgba(10, 10, 10, 0.12)`
  - Primary action rule on light floating surfaces: **solid black button (`#0A0A0A`) with white text (`#FFFFFF`)**.
- Apply to: floating **Live Assist** pill button, **Live Assist** panel, inline assist popover, **Toasts**, and **Tooltips**.
- Disable entrance animations under `prefers-reduced-motion`.
- Keep the main page background pure `#000000`.

---

## 3. Verification Plan
- `pytest backend/tests -q` (all existing 71 tests + new upload/indexer/GitHub/redaction/timeout tests).
- `npm test --prefix frontend` & `npm run build --prefix frontend` (0 TS errors).
- Contrast math verification for `--float-*` tokens (`>= 4.5:1`).
- Live browser verification at `1366×768` (if Chrome remote debugging is enabled; otherwise report `BLOCKED` honestly and give manual verification steps).

**Status:** **DONE** (1a–1e implemented & verified).

## 4. Verification Results
- **Backend pytest (`pytest backend/tests -q`):** `86 passed in 9.55s` (15 new tests in `backend/tests/test_fix_upload_and_github.py`: auto-index ZIP upload, DB symbol persistence, zero-files status != `ready`, Zip-Slip & oversize rejection, 9 SSRF/invalid URL cases, valid GitHub URL parsing, token redaction in logs & errors, simulated timeout error code).
- **Frontend Vitest (`npm test --prefix frontend`):** `12 passed (12)` in `6.42s`.
- **Light floating surface WCAG AA contrast (computed):**
  - `#0A0A0A` on `#F4F4F1` = `17.97:1`
  - `#4A4A4A` on `#F4F4F1` = `8.04:1`
  - `#FFFFFF` on `#0A0A0A` = `19.80:1`
  - `#80E6AE` on `#0A0A0A` = `13.06:1`
- **Live browser verification:** Not run (Chrome `DevToolsActivePort` unavailable in this environment).

## 5. New Endpoint & Limits Reference
- **`POST /api/v1/upload/{project_id}`** (multipart field `files`) — Validates size (`MAX_ARCHIVE_SIZE_MB` / `MAX_INDEXABLE_FILE_SIZE_KB`), Zip-Slip, empty files, and ignored extensions; unpacks `.zip`; auto-runs AST indexing; returns `accepted_files`, `rejected_files`, `job_id`, `files_indexed`, `symbols_extracted`, `relationships_extracted`.
- **`POST /api/v1/projects/{project_id}/github-import`** — Body: `{ repo_url, branch?, token? }`. Strictly accepts `https://github.com/{owner}/{repo}`. Clones shallowly (`--depth 1 --single-branch`, hooks disabled, `GIT_TERMINAL_PROMPT=0`, 120s timeout), strips `.git`, enforces `MAX_ARCHIVE_SIZE_MB`, stores optional token encrypted at rest (Fernet via `key_store.py`, write-only, never logged or returned), and runs AST indexing. Error codes: `invalid_url`, `repo_not_found`, `auth_required`, `timeout`, `too_large`, `clone_failed`.
