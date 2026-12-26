# Security Baseline — Codebase Memory AI (Phase 2)

| Control | Implementation | Test Coverage |
|---|---|---|
| **Production `SECRET_KEY` guard** | `validate_production_secrets()` in `backend/app/core/config.py` refuses default/short keys when `ENVIRONMENT=production`. | `test_production_refuses_default_secret_key` |
| **Encrypted API keys at rest** | Fernet encryption in `backend/app/core/key_store.py`; API exposes only `configured: true/false`. | `test_ai_gateway.py` |
| **No secret leaks in prompts/logs/exports** | `PromptSanitizer` + regex redaction in `assistant/service.py`, `github_import.py`, `local_save.py`, `git_output.py`. | `test_github_token_never_leaks_in_logs_or_errors`, `test_secret_scan_blocks_save_and_zip` |
| **Uploads & GitHub import never execute code** | Static AST parsing only; `git clone` runs with `shell=False`, `GIT_TERMINAL_PROMPT=0`, `core.hooksPath=/dev/null`, Zip-Slip checks. | `test_upload_rejects_zip_slip_and_oversize_file` |
| **Allowlisted commands & untrusted fallback refusal** | `backend/app/sandbox/runner.py` rejects executables outside the allowlist and refuses `local_restricted_fallback` when `trusted=False` (`403 docker_required_for_untrusted`). | `test_run_command_allowlist_blocks_arbitrary_executables`, `test_untrusted_project_refuses_local_restricted_fallback` |
| **Container preview isolation** | Docker `nginx:1.27-alpine` read-only container when Docker Engine is running (`29.10.2` verified); explicitly labeled `local_restricted_fallback` otherwise. | `test_redesign_studio.py` |
| **Overwrite & traversal guards** | `local_save.py` blocks `.env*` and `..`, checks `expected_hash`, creates `.backups/`. | `test_traversal_and_env_blocked`, `test_overwrite_refused_when_hash_changes` |

## Open Items
- Enforce Docker-only execution automatically in production environments where untrusted repositories are accepted.
