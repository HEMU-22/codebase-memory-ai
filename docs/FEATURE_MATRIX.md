# Feature Matrix — Codebase Memory AI (Phase B)

| # | Feature | Status | Evidence / Notes |
|---|---|---|---|
| 1 | Upload (ZIP & single file) | `verified` | `POST /api/v1/upload/{project_id}`, Zip-Slip & oversize guards (`test_fix_upload_and_github.py`) |
| 2 | GitHub Import | `verified` | Allowlist, `shell=False`, `GIT_TERMINAL_PROMPT=0`, read-only `.git` cleanup, token redaction (`test_clone_strips_readonly_git_and_indexes`) |
| 3 | AST Indexing | `verified` | Auto-indexes on upload; `0-file` never marked `ready` (`test_zero_files_never_marked_ready`) |
| 4 | Dashboard | `verified` | Real DB counts, honest `[ready]`/`[no files]`/`[error]`, terminal theme; browser check `limited` |
| 5 | Chat with Citations | `verified` | `test_qa_chat_and_editor_lsp` |
| 6 | Semantic Search | `verified` | `test_qa_all_analysis_tools_empty_and_indexed` |
| 7 | Synaptic Graph | `verified` | `GET /api/v1/graph/{id}` tested on empty & indexed |
| 8 | Impact Radar | `verified` | `GET /api/v1/advanced/{id}/impact-radar` |
| 9 | Project X-Ray | `verified` | `GET /api/v1/advanced/{id}/x-ray` |
| 10 | Bug Scan | `verified` | `POST /api/v1/bugs/scan`, `GET /api/v1/bugs/{id}` |
| 11 | Risk Checker | `verified` | `GET /api/v1/advanced/{id}/pre-change-risk` |
| 12 | AI Onboarding | `verified` | `GET /api/v1/advanced/{id}/onboarding` |
| 13 | Multilingual (`తెలుగు`) | `verified` | `POST /api/v1/advanced/multilingual-explain` |
| 14 | Code Memory | `verified` | `GET /api/v1/projects/{id}/memory` |
| 15 | Documentation | `verified` | `GET /api/v1/advanced/{id}/documentation` |
| 16 | Live Assist | `verified` | Diffs, Apply/Undo, `TerminalTyper`, `suggestion_rejected` event (`test_live_assist_dismiss_records_suggestion_rejected`) |
| 17 | Inline Completions | `verified` | `test_editor_lsp.py` (`p50=0.015ms` mock) |
| 18 | Context Preview | `verified` | `ContextPreviewPanel.tsx` + `context_preview.test.tsx` (secret redaction + item removal) |
| 19 | Apply & Undo | `verified` | `test_live_assist_and_verification.py` |
| 20 | Redesign Studio | `verified` | Plan approval gate, patch diffs, rollback (`test_redesign_studio.py`) |
| 21 | Preview Sandbox | `limited` | Docker CLI `29.10.2` installed; engine currently stopped in `env.txt`. Untrusted fallback refused (`403`). |
| 22 | ZIP Download | `verified` | `test_workspace_api_manifest_zip_and_diagnostics_latency`, secret scan blocks (`409`) |
| 23 | Git Branch Export | `verified` | `test_git_branch_commits_only_approved_patches_and_blocks_secrets`, `test_git_apply_exported_patch_on_clean_copy` |
| 24 | Local Metrics | `verified` | `metrics_service.py` + `test_local_metrics_events_and_rates` (`not enough data` below `n=5`) |
| 25 | Settings & AI Hub | `verified` | `GET /api/v1/ai/providers`, encrypted BYOK keys (`test_ai_gateway.py`) |
| 26 | Diagnostics | `verified` | `GET /api/v1/diagnostics/full` (`test_diagnostics.py`) |
| 27 | Supabase Auth / RLS / Storage | `gap` | Deferred — currently local PBKDF2 JWT + SQLite (`Phase C/D` not yet provisioned on Supabase) |
| 28 | Public Hosting (GH Pages + GHCR) | `gap` | Not yet deployed (`Phase H` awaits operator Supabase + GitHub repo setup) |
| 29 | Automated Browser E2E Sweep | `limited` | Chrome `DevToolsActivePort` / Playwright unavailable in this environment |
