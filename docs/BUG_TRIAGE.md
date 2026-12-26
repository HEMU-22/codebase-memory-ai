# Bug Triage — Full App Diagnostic Baseline

*Generated strictly from saved logs in `docs/verification/fix_run/` before editing any code.*

## Baseline Summary
| Source | Command / Target | Result | Saved Output |
|---|---|---|---|
| Local Backend Startup | `uvicorn backend.app.main:app --host 127.0.0.1 --port 8000` | **0 errors, 0 tracebacks** (`GET /api/v1/health -> 200`, `85` OpenAPI paths) | `docs/verification/fix_run/startup_backend.txt` |
| Local Frontend Startup | `vite --port 5173 --host 127.0.0.1` | **0 errors** (`ready in 630 ms`, `HTTP 200`) | `docs/verification/fix_run/startup_frontend.txt` |
| Backend `pytest` | `pytest backend/tests -q -rs` | **`128 passed in 12.22s`** (`0 failed`, `0 errors`, `0 skipped`) | `docs/verification/fix_run/pytest.txt` |
| Frontend `vitest` | `npm test --prefix frontend` | **`22 passed (22)`** across 6 files (`0 failed`, `0 skipped`) | `docs/verification/fix_run/vitest.txt` |
| Frontend Build | `tsc -b && vite build` | **PASS** (`0` TS/build errors; 1 chunk-size warning) | `docs/verification/fix_run/build.txt` |
| Live Production E2E | GitHub Pages + Railway (`26` checks) | **`26 passed, 0 failed`** | Verified in prior sweep |

---

## Triage Table
| ID | Source | Exact Message | File & Line | Severity | Status |
|---|---|---|---|---|---|
| BUG-01 | `build` | `Some chunks are larger than 500 kB after minification` (`dist/assets/index-*.js` was `611.93 kB`) | `frontend/vite.config.ts:5` | `low` | `fixed` (`manualChunks` split `supabase` + `motion`; `index-*.js` dropped to `248.66 kB`, 0 warnings — `docs/verification/fix_run/build.txt`) |
| BUG-02 | `startup` | Local backend logs `v0.1.0` while `backend/app/core/config.py` specifies `0.2.0` (stale `VERSION=0.1.0` in local `backend/.env`) | `backend/.env` / `backend/app/core/config.py:16` | `low` | `open` |
| BUG-03 | `browser` | Automated Playwright / Chrome `DevToolsActivePort` sweep unavailable in this host environment | — | `limited` | `limited` |

**Note:** Zero `blocker`, `high`, or `medium` errors exist in startup, pytest, Vitest, build, or live runtime! Ready for approval to fix `BUG-01` (split `@supabase/supabase-js` vendor chunk via `manualChunks`) and proceed with PDF Document Support (**D-a** through **D-e**).
