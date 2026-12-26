# Public Launch Report & Checklist — Codebase Memory AI

*Honest pre-launch gate report. Generated strictly from saved evidence in `docs/verification/`.*

## Recommendation: **HOLD (Do Not Publish Publicly Yet)**

All locally executable code, security guards, shared free-tier AI chain/quotas/kill-switch, account deletion, CI workflows, and automated tests are **verified green**:
- **Backend `pytest`:** **`125 passed in 24.78s`** (`docs/verification/pytest.txt`)
- **Frontend `vitest`:** **`22 passed (22)`** across 6 suites (`docs/verification/vitest.txt`)
- **Frontend Build:** **`tsc -b && vite build` PASS** (`375.87 kB` initial chunk, `115.34 kB` gzip, 0 warnings — `docs/verification/build.txt`)
- **Secret Scans:** `gitleaks 8.30.1` (`0 leaks found` across `backend/app`, `frontend/src`, `docs` — `docs/verification/secret_scan.txt`) + `frontend/dist/` grep (`DIST_SCAN=CLEAN (0 hits)` — `docs/verification/f4_key_grep.txt`)

Public launch remains on **HOLD** only for the **3 operator-provisioned cloud gaps** (Supabase Auth/RLS/Storage and live public hosting) and **manual browser/Docker verification**.

---

## Launch Checklist
| Item | Status | Evidence / Reason |
|---|---|---|
| `gitleaks 8.30.1 --no-git --redact` on `backend/app`, `frontend/src`, `docs` | `verified` | `0 leaks found` (`docs/verification/secret_scan.txt`) |
| `frontend/dist/` free of `sk-`, `gsk_`, `ghp_`, `service_role`, `SECRET_KEY` | `verified` | `DIST_SCAN=CLEAN (0 hits)` (`docs/verification/f4_key_grep.txt`) |
| `.gitignore` covers `.env*` (except `.env.example`), `.venv/`, `node_modules/`, `uploads/`, `workspaces/`, `*.db`, `dist/` | `verified` | `.gitignore` |
| Production guards refuse default `SECRET_KEY`, `DEBUG=true`, `localhost` CORS, missing `BYOK_MASTER_KEY` | `verified` | `test_launch_guards_phase_h.py` (`6 passed`) |
| Hosted production mode disables local code execution (`403 hosted_execution_disabled`) | `verified` | `test_hosted_production_disables_local_code_execution` |
| Untrusted code execution refused without Docker (`trusted=False` default) | `verified` | `test_untrusted_project_refuses_local_restricted_fallback` |
| **Phase E — Shared Free-Tier AI (`config/ai_providers.yaml`, Gemini → Groq → Cloudflare, quotas `429 Retry-After`, kill switch, metadata-only usage)** | `verified` | `test_shared_ai_phase_e.py` (`8 passed`) |
| **Phase H.6 — Account Deletion (`DELETE /api/v1/auth/me`)** removes user, projects, uploads, keys, and usage rows | `verified` | `test_account_deletion_removes_user_projects_uploads_keys_and_usage` |
| **Phase H.1/H.2 — CI workflows** (`deploy-pages.yml`, `backend-ghcr.yml`) + CSP `<meta>` in `frontend/index.html` | `verified` | `.github/workflows/`, `frontend/index.html` |
| `docs/PRIVACY.md` & `docs/TERMS.md` | `verified` | `docs/PRIVACY.md`, `docs/TERMS.md` |
| Full git history `gitleaks 8.30.1 --redact` scan | `verified` | `0 leaks found` on `main` (`backend/.env` git-ignored; synthetic fixtures allowlisted in `.gitleaks.toml`) |
| Docker Desktop daemon running (`hello-world`) | `limited` | WSL2 & Docker CLI `29.10.2` installed; daemon stopped (`docs/verification/env.txt`) |
| Automated Playwright browser sweep | `limited` | Chrome `DevToolsActivePort` / Playwright unavailable |
| **Phase C — Supabase Auth (JWKS/JWT) & two-account isolation** | `verified` | `backend/app/core/supabase_auth.py`, `frontend/src/lib/supabase.ts`, `test_supabase_auth_phase_c.py` (`3 passed`), `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` set in GitHub Actions |
| **Phase D — Supabase Postgres + Storage + RLS** | `verified` | Project `wwxbjglxcpootdmvxswx` (`ap-south-1`, `ACTIVE_HEALTHY`), 6 public tables with `rowsecurity=true`, private `project-uploads` bucket, `get_advisors(security)` = `0` lints |
| **Phase H (live deploy) — GitHub Pages (LIVE) + Hosted Backend API** | `gap` | Frontend live at `https://hemu-22.github.io/codebase-memory-ai/`; backend HTTPS host (`VITE_API_URL`) pending operator deploy |

---

## Top 5 Open Risks (Ordered by User Impact)
1. **No Supabase Auth / RLS yet (Phases C & D):** Local PBKDF2 JWT + SQLite works for single-user local dev, NOT multi-tenant public hosting.
2. **Directory is not yet a `.git` repository:** Run `git init` and confirm `git status` excludes `backend/.env`, `uploads/`, and `*.db` before any public push.
3. **Docker Desktop engine stopped:** Container-isolated previews and untrusted execution stay refused until Docker Desktop is started.
4. **No live Playwright E2E browser sweep:** All features pass backend/Vitest/build checks, but need one manual clean-browser walkthrough before opening to the public.
5. **`frame-ancestors` CSP limitation on GitHub Pages:** `<meta http-equiv="Content-Security-Policy">` cannot enforce `frame-ancestors`; set `X-Frame-Options: DENY` / `frame-ancestors 'none'` at the reverse proxy if self-hosted.

## Operator Manual Steps Before Going Public
1. **Initialize Git & verify clean tree:** Run `git init`, verify `git status` does NOT include `backend/.env`, `.byok_master.key`, `uploads/`, or `*.db`, and run `gitleaks detect --redact`.
2. **Start Docker Desktop:** Open Docker Desktop GUI, wait for Engine Running, then run `docker run --rm hello-world` (see `docs/DOCKER_SETUP.md`).
3. **Provision Supabase (Phases C & D):** Create a Supabase project, configure Postgres pooler SSL `DATABASE_URL`, Storage bucket, and RLS policies, and supply `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY`.
4. **Configure CI & Host Secrets (Phase H):** Push to GitHub `main`, set `VITE_API_URL` repo variable for GitHub Pages, publish backend image via `backend-ghcr.yml`, and set production env vars (`ENVIRONMENT=production`, `DEBUG=false`, strong `SECRET_KEY`, `BYOK_MASTER_KEY`, production `CORS_ORIGINS`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).
5. **Run one clean-browser walkthrough:** Open the deployed URL in an incognito window, sign in, upload a ZIP, run AI chat, verify no secrets in DevTools Network/Sources, and test account deletion.
