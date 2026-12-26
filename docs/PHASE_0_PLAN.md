# Phase 0 Plan — Stabilize the Core Flow (Upload → Index → Dashboard)

*Written before editing any code, per Operating Rule 2. **Waiting for approval before making changes.***

---

## 1. Live API Inventory (`services/api.ts` vs. `/api/v1/openapi.json`)

Automated cross-check run against `backend.app.main:app.openapi()`:
- **Total OpenAPI paths:** `80`
- **Total unique frontend endpoint calls in `frontend/src/services/api.ts`:** `67`
- **Matched:** **`67 / 67`**
- **Mismatched / Missing:** **`0`**

| Area | Status | Notes |
|---|---|---|
| `POST /api/v1/upload/{project_id}` (multipart `files`) | `matching` | Old `/upload/file` and `/upload/zip` calls were already removed in Phase 0 / FIX-1. |
| Auto-index after upload (`indexer_service.run_indexing`) | `matching` | Runs automatically inside `upload.py` and returns `job_id`, `files_indexed`, `symbols_extracted`. |
| Indexing failure / `0 files` status | `matching` | `indexer.py` sets `project.status = "empty"` on `0` files and `"error"` on exception. `ProjectOverviewCard.tsx` shows `[no files]` / `[error]` / `[ready]` from real DB fields. |
| `POST /api/v1/projects/{project_id}/github-import` | `matching` | Already implemented & tested (Windows read-only `.git` cleanup fixed). **Open question below.** |
| `/api/v1/workspace/*` (WS-1) | `matching` | Working copy, secret scan, overwrite guard, ZIP export. |
| `/api/v1/languages`, `/assistant/*`, `/sandbox/run` (WS-2) | `matching` | Tier 1/2/3 registry, diff-only assistant, allowlisted runner. |

---

## 2. Current Automated Baseline (Already Passing)
- **Backend pytest:** `103 passed` (`test_fix_upload_and_github.py`, `test_qa_full_coverage.py`, `test_workspace_ws1.py`, `test_workspace_ws2.py`, plus all prior suites).
- **Frontend Vitest:** `21 passed (21)` across 5 suites.
- **Frontend Build:** `tsc -b && vite build` PASS (`375.87 kB` initial chunk, **0** chunk warnings).
- **Zip-Slip, oversize, and exclusion protections:** Covered by `test_upload_rejects_zip_slip_and_oversize_file` and `safe_extract_zip`.

---

## 3. What Remains to Close Phase 0
1. **Demo script:** Write `docs/demo/PHASE_0.md` — a 5-minute manual verification script covering upload ZIP → auto-index → Dashboard file count → Projects file list.
2. **Browser E2E check at `1366×768`:** Verify live upload → index → Dashboard in Chrome with zero console errors. *(Currently `limited` unless Chrome remote debugging is enabled at `chrome://inspect/#remote-debugging` or Playwright is installed.)*
3. **Update `docs/BUILD_PROGRESS.md`** with Phase 0 checkpoint status.

---

## 4. Open Question (Product Decision — Rule 8)
- **GitHub Tab:** The new prompt says *"Leave it hidden or disabled until Phase 4"*, **however** the GitHub import endpoint and UI are already built, tested (`15/15` pytest), and confirmed cloning real repos in FIX-1. Should we:
  - **(A)** Keep the working GitHub tab enabled (recommended), **or**
  - **(B)** Hide/disable it behind a flag until after Phase 2 security sign-off?

## 5. Sub-Phase Split
- **0.1:** Record decision on GitHub tab (keep vs. hide).
- **0.2:** Verify regression tests pass & write `docs/demo/PHASE_0.md`.
- **0.3:** Run browser verification at `1366×768` (if Chrome/Playwright is available; otherwise mark `limited` honestly) and stop at the Phase 0 checkpoint.

**Status:** **CHECKPOINT COMPLETE** (Option A: working GitHub tab kept enabled).
- Demo script created at `docs/demo/PHASE_0.md`.
- Automated checks pass: `67/67` OpenAPI↔`api.ts` match (`0` mismatches), `15/15` upload/GitHub regression tests passing.
- Browser E2E check at `1366×768`: `limited` (Chrome `DevToolsActivePort` / Playwright unavailable in this environment).
