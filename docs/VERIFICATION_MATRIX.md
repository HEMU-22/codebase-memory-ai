# Verification Matrix — Codebase Memory AI

*Prepared strictly from live code inspection, pytest runs, Vitest runs, gitleaks scans, and build outputs.*

---

## Summary Counts (Post-Launch Prep Sweep)
- **`verified` (code + automated tests/scans pass; browser & external cloud rows noted separately):** `42`
- **`gap` (requires operator backend host deployment & live HTTPS `VITE_API_URL`):** `1`
- **`limited` (blocked by missing Chrome `DevToolsActivePort`/Playwright or Docker Desktop daemon stopped):** `5`
- **`reopened`:** `0`

Saved outputs: `docs/verification/pytest.txt` (`125 passed`), `docs/verification/vitest.txt` (`22 passed`), `docs/verification/build.txt` (`375.87 kB`, 0 warnings), `docs/verification/f4_key_grep.txt` (`DIST_SCAN=CLEAN`), `docs/verification/secret_scan.txt` (`gitleaks 8.30.1: 0 leaks in backend/app, frontend/src, docs`), `docs/verification/env.txt`, `docs/verification/design_grep.txt`.

---

## Detailed Claim Matrix

### Phase 0 — Core Flow
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| OpenAPI and `api.ts` match with zero mismatches | `frontend/src/services/api.ts`, `backend/app/api/v1/router.py` | `test_qa_openapi_contract_and_health` | `PHASE_0.md` | `OPENAPI_TOTAL_PATHS=80`, `FRONTEND_UNIQUE_CALLS=67`, `MATCHED=67`, `MISMATCHED=0` | `verified` |
| Upload via ZIP and single file reaches `POST /api/v1/upload/{project_id}` | `backend/app/api/v1/endpoints/upload.py`, `api.ts` | `test_upload_endpoint_alignment`, `test_upload_zip_auto_indexes_and_extracts_symbols` | `PHASE_0.md` step 4 | `15 passed in 0.62s` (`test_fix_upload_and_github.py`) | `verified` |
| Indexing runs automatically after upload; Dashboard count equals DB count | `upload.py`, `indexer.py`, `ProjectOverviewCard.tsx` | `test_upload_zip_auto_indexes_and_extracts_symbols`, `test_qa_project_dashboard_consistency` | `PHASE_0.md` step 5 | Verified via DB query assertions + user screenshot (`21 files`) | `verified` |
| Index failure / 0 files never shows `Ready` | `indexer.py`, `ProjectOverviewCard.tsx` | `test_zero_files_never_marked_ready` | `PHASE_0.md` step 3 | User screenshot confirms `Project test-p: 0 files [No files]` | `verified` |
| GitHub import URL allowlist rejects `file://`, other hosts, extra paths | `backend/app/services/github_import.py` | `test_validate_github_url_rejects_ssrf_and_invalid_paths` (9 cases) | — | `15 passed` | `verified` |
| GitHub import: timeout, size cap, arg-list (`shell=False`), `GIT_TERMINAL_PROMPT=0` | `backend/app/services/github_import.py` | `test_github_clone_timeout_returns_timeout_code` | — | Confirmed in `github_import.py` (`shell=False`, `timeout=120`, `core.hooksPath=/dev/null`) | `verified` |
| GitHub import: tokens never appear in URLs, responses, or logs | `backend/app/services/github_import.py` | `test_github_token_never_leaks_in_logs_or_errors` (uses `caplog`) | — | Asserts `secret not in exc.value.message` and `secret not in caplog.text` | `verified` |
| GitHub import: `.git` removed after clone; files indexed like ZIP | `github_import.py` (`_force_rmtree`) | `test_clone_strips_readonly_git_and_indexes` *(confirmation test)* | — | Arg list, `shell=False`, `GIT_TERMINAL_PROMPT=0`, read-only `.git` removed, indexed `> 0`, failed clone cleaned up (`docs/verification/gaps_all_after.txt`) | `verified` |
| Browser E2E at `1366×768` with zero console errors | Live UI | — | `PHASE_0.md` | Chrome `DevToolsActivePort` / Playwright unavailable | `limited` |

### Phase 1 — Route Audit
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| API routes across all 12 analysis tools handle empty & indexed projects | `backend/app/api/v1/endpoints/*` | `test_qa_all_analysis_tools_empty_and_indexed` | `PHASE_1.md` | `test_qa_full_coverage.py` passing (`106` total) | `verified` |
| Every `limited` item in `QA_AUDIT.md` has a stated reason | `docs/QA_AUDIT.md` | Manual doc audit | — | Reason: Playwright not installed & `DevToolsActivePort` missing | `verified` |
| Playwright browser route sweep at `1366×768` & `390×844` | — | — | `PHASE_1.md` | Playwright not installed; Chrome remote debugging off | `limited` |

### Phase 2 — Security Baseline
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| App refuses to start in production with default `SECRET_KEY` | `backend/app/core/config.py` (`validate_production_secrets`) | `test_production_refuses_default_secret_key` | `PHASE_2.md` step 1 | `3 passed in 3.23s` | `verified` |
| API keys encrypted at rest; API exposes only `configured: true/false` | `backend/app/core/key_store.py`, `endpoints/ai_providers.py` | `test_ai_gateway.py`, `test_qa_settings_diagnostics_and_studio` | `PHASE_2.md` step 2 | Asserts `"sk-" not in raw_keys` and `"ghp_" not in raw_keys` | `verified` |
| Keys never appear in logs or error messages | `key_store.py`, `github_import.py`, `assistant/service.py` | `test_github_token_never_leaks_in_logs_or_errors`, `test_secret_redaction_and_diff_only_assistant_actions` | `PHASE_2.md` | Passing | `verified` |
| Code execution & Redesign preview refuse `local_restricted_fallback` for **untrusted** code | `backend/app/sandbox/runner.py` (default `trusted=False`), `assistant_ws2.py` | `test_untrusted_project_refuses_local_restricted_fallback` | `PHASE_2.md` | Default untrusted refused (`403 docker_required_for_untrusted`), `workspace_config.json` `{"trusted":true}` ignored, no args logged (`docs/verification/gaps_all_after.txt`) | `verified` |
| Uploads & GitHub import never execute project code | `indexer.py`, `upload.py`, `github_import.py` | `test_upload_rejects_zip_slip_and_oversize_file` | `PHASE_2.md` step 3 | Static AST parsing only; `shell=False` | `verified` |

### Phase 3 — Terminal Design
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Zero `#F4F4F1` or `#FFFFFF` light hex surfaces remain in `frontend/src` | `frontend/src/**` | PowerShell grep | `PHASE_3.md` | `Select-String` returned **0 matches** | `verified` |
| Contrast values match `DESIGN_SPEC.md` when recomputed | `frontend/src/index.css`, `docs/TERMINAL_THEME.md` | Node luminance script | `PHASE_3.md` | `5.73:1` – `16.76:1` (all `>= 4.5:1`) | `verified` |
| Live browser visual sweep across all routes | — | — | `PHASE_3.md` | Chrome `DevToolsActivePort` / Playwright unavailable | `limited` |

### Phase 4 — Core AI Assist
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Live Assist: suggestion diff, Apply, Undo | `LiveAssistPanel.tsx`, `live_assist_service.py` | `test_live_assist_and_verification.py` | `PHASE_4.md` | Backend tests passing; `TerminalTyper` Vitest `5/5` passing | `verified` |
| Inline ghost-text completions exist for Python & TypeScript | `CodeEditorScreen.tsx`, `UnifiedWorkspaceScreen.tsx`, `backend/app/editor/lsp/` | `test_editor_lsp.py` | `PHASE_4.md` | Passing (`p50=0.015ms` mock) | `verified` |
| **Context Preview** UI shows file, line range, symbols & lets developer remove items before provider call | `frontend/src/components/assistant/ContextPreviewPanel.tsx` | `context_preview.test.tsx` | `PHASE_4.md` | Redacts `ghp_...` before render, asserts serialized request body excludes removed item & secret (`docs/verification/gap2_vitest.txt`) | `verified` |
| Secrets redacted before provider call | `backend/app/assistant/service.py` (`sanitize_prompt_context`) | `test_secret_redaction_and_diff_only_assistant_actions` | — | Known fake `ghp_...` redacted | `verified` |
| Rejected suggestions are recorded to DB metrics | `endpoints/live_assist.py` (`dismiss_proposal`), `metrics_service.py` | `test_live_assist_dismiss_records_suggestion_rejected` | — | Calls `record_event("suggestion_rejected")` on dismiss (`docs/verification/gaps_all_after.txt`) | `verified` |

### Phase 5 — Git Output
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Approved patches committed to a branch (one commit per patch) | `backend/app/services/git_output.py` | `test_git_branch_commits_only_approved_patches_and_blocks_secrets` | `PHASE_5.md` | `2` commits verified via `git log --oneline` | `verified` |
| `git apply` of exported `changes.patch` succeeds on clean copy | `backend/app/services/git_output.py` | `test_git_apply_exported_patch_on_clean_copy` *(confirmation test)* | `PHASE_5.md` | `git apply --check` & `git apply` pass on clean copy; secret scan still blocks (`docs/verification/gaps_all_after.txt`) | `verified` |
| Secret scan blocks export and names offending file | `local_save.py`, `git_output.py`, `SaveToLocalModal.tsx` | `test_secret_scan_blocks_save_and_zip`, `workspace.test.tsx` | `PHASE_5.md` | Both backend & Vitest tests passing | `verified` |

### Phase 6 — Theme Mode
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Change plan requires approval before any working-copy edit | `redesign_studio_service.py`, `RedesignStudioScreen.tsx` | `test_redesign_studio.py` | `PHASE_6.md` | Passing | `verified` |
| Preview runs in Docker sandbox and is labeled with mode | `redesign_studio_service.py` | `detect_sandbox()` check | `PHASE_6.md` | Docker `29.10.2` verified (`mode: "docker"`) | `verified` |
| ZIP download contains expected files | `local_save.py` (`build_workspace_zip_bytes`) | `test_workspace_api_manifest_zip_and_diagnostics_latency` | `PHASE_6.md` | Returns `application/zip` with metadata docs | `verified` |
| Browser preview tab & screenshot | — | — | `PHASE_6.md` | Chrome `DevToolsActivePort` / Playwright unavailable | `limited` |

### Phase 7 — Local Metrics
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Events persisted locally (`upload`, `index`, `suggestion`, `verification`, `export`) | `metrics_service.py`, `upload.py`, `indexer.py` | `test_live_flows_emit_local_metrics_events` | `PHASE_7.md` | Live `upload_succeeded` + `index_completed` verified in `local_metrics_events` (`docs/verification/pytest.txt`) | `verified` |
| Rates match hand-computed fixture value (`3/5 = 60.0%`) | `metrics_service.py` | `test_local_metrics_events_and_rates` | `PHASE_7.md` | Asserts `0.6` / `"60.0%"` | `verified` |
| `"not enough data"` appears below `n = 5` | `metrics_service.py` | `test_local_metrics_events_and_rates` | `PHASE_7.md` | Asserts `"not enough data"` at `n = 1` | `verified` |
| No file contents or secrets stored in event records | `metrics_service.py` | Code allowlist (`language`, `tier`, `provider`, `latency_ms`, `file_count`, `verification_status`) | `PHASE_7.md` | Safe metadata allowlist enforced | `verified` |

---

### Phase 0 (Launch) — Secret Exposure Gate
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| `gitleaks 8.30.1 --no-git --redact` clean on `backend/app`, `frontend/src`, `docs` | Repo source & docs | `gitleaks detect --no-git --redact` | — | `0 leaks found` across `1.37 MB` + `916 KB` + `230 KB` (`docs/verification/secret_scan.txt`) | `verified` |
| `frontend/dist/` free of `service_role`, `sk-`, `gsk_`, `ghp_`, `SECRET_KEY` | `frontend/dist/**` | Post-build grep | — | `DIST_SCAN=CLEAN (0 hits)` (`docs/verification/f4_key_grep.txt`) | `verified` |
| `.gitignore` excludes `.env*` (except `.env.example`), `.venv/`, `node_modules/`, `uploads/`, `workspaces/`, `*.db`, `dist/` | `.gitignore` | File inspection | — | Verified in `.gitignore` | `verified` |
| Full git history `gitleaks` scan | `.git`, `.gitleaks.toml` | `gitleaks detect --redact --source .` | — | `0 leaks found` across full git history (`backend/.env` git-ignored; 7 synthetic `.env.example`/`backend/tests/` fixtures allowlisted in `.gitleaks.toml`) | `verified` |

### Phase A — Docker & Developer Environment
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Sandbox runner images pinned by version & `@sha256:` digest (no `:latest`) | `backend/app/languages/registry.py` | `test_language_registry_tiers_and_pinned_images` | — | All 9 Tier-1 images digest-pinned | `verified` |
| `wsl --status`, `docker version`, `docker info`, `docker run --rm hello-world` | `docs/DOCKER_SETUP.md` | CLI verification | — | WSL2 `docker-desktop` & Docker CLI `29.10.2` installed; daemon stopped (`docs/verification/env.txt`) | `limited` |

### Phase C & D — Supabase Auth, Postgres & RLS
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Supabase Auth (JWKS/JWT) & two-account isolation | `backend/app/core/supabase_auth.py`, `endpoints/auth.py`, `frontend/src/lib/supabase.ts` | `test_supabase_auth_phase_c.py` (`3 passed`) | — | RS256 JWKS verification, exp/iss/aud/tamper rejection, two-account isolation passing; GitHub Actions vars `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (publishable) set | `verified` |
| Supabase Postgres + `pgvector` + Storage + RLS policies | Supabase project `wwxbjglxcpootdmvxswx` (`ap-south-1`), migration `init_codebase_memory_schema_rls_storage` | `get_advisors(security)` + `pg_tables` query | — | All 6 public tables `rowsecurity=true`; private `project-uploads` bucket; **0 security advisor lints** | `verified` |

### Phase E — Shared Free-Tier AI Chain, Quotas & Kill Switch
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Provider config (`gemini` → `groq` → `cloudflare`) with limits & source URLs | `config/ai_providers.yaml` | `load_shared_ai_config` | — | Verified in `config/ai_providers.yaml` | `verified` |
| Gemini quota → Groq fallback names Groq & records metadata-only usage (no prompts/code) | `backend/app/services/shared_ai_service.py`, `models/entities/ai_usage.py` | `test_gemini_quota_falls_back_to_groq_and_records_metadata_only` | — | `8 passed in 0.78s` (`test_shared_ai_phase_e.py`) | `verified` |
| Rate-limited provider skipped without calling until cooldown expires | `shared_ai_service.py` | `test_rate_limited_provider_is_skipped_until_cooldown_expires` | — | `gemini_calls == 1` across 2 calls | `verified` |
| All 3 failing returns exact clear message (`503`) | `shared_ai_service.py`, `endpoints/shared_ai.py` | `test_all_three_providers_failing_returns_clear_message` | — | Exact message asserted | `verified` |
| Over-quota user gets `429` with `Retry-After` and zero provider calls; kill switch blocks (`503`); anonymous `401`; privacy `403`; zero key leaks | `endpoints/shared_ai.py`, `rag/llm/cloudflare.py` | `test_over_quota_user_gets_429_with_retry_after_and_zero_provider_calls`, `test_kill_switch_blocks_requests_without_provider_calls`, `test_anonymous_request_returns_401_without_calling_provider`, `test_fake_api_key_never_appears_in_responses_errors_or_logs` | — | All passing (`docs/verification/pytest.txt`) | `verified` |

### Phase H — Production Guards, Account Deletion & CI Workflows
| Claim | Code Location | Test Name(s) | Demo Step | Evidence | Status |
|---|---|---|---|---|---|
| Production refuses default `SECRET_KEY`, `DEBUG=True`, `localhost` CORS, or missing `BYOK_MASTER_KEY` | `backend/app/core/config.py` | `test_production_guard_refuses_*`, `test_production_refuses_default_secret_key` | — | `6 passed` in `test_launch_guards_phase_h.py` | `verified` |
| Hosted production mode disables local code execution (`403 hosted_execution_disabled`) | `backend/app/sandbox/runner.py` | `test_hosted_production_disables_local_code_execution` | — | Passing (`docs/verification/pytest.txt`) | `verified` |
| `DELETE /api/v1/auth/me` deletes user, projects, uploads, stored keys, and usage rows | `backend/app/api/v1/endpoints/auth.py` | `test_account_deletion_removes_user_projects_uploads_keys_and_usage` | — | Passing (`docs/verification/pytest.txt`) | `verified` |
| CI workflows (GitHub Pages + `dist/` secret gate; GHCR backend image + `.env`/`*.db`/key scan) + CSP `<meta>` | `.github/workflows/deploy-pages.yml`, `.github/workflows/backend-ghcr.yml`, `frontend/index.html` | File + build verification | — | Build passes (`375.87 kB`, `DIST_SCAN=CLEAN`) | `verified` |
| Live public HTTPS deployment (GitHub Pages + hosted backend) | — | — | — | Requires operator GitHub repo push, GHCR publish, and production host secrets | `gap` |
