# Project Redesign Studio (Phase 8)

Work safely on an isolated copy of your project (`backend/workspaces/{session_id}/`) with change-plan approval gates, preview in a new browser tab, secret-scanned zip export, and hash-guarded Apply.

## Supported Frameworks
- **Static HTML** (`index.html` / top-level HTML files): supported for preview and all three modes.
- **Vite Projects** (`package.json` with `vite`): supported for Theme/Recreate/Redesign and preview when built assets (`dist/` or `index.html`) are present.
- **Other frameworks:** honestly reported as `"not yet supported for preview"`.

## Modes (Change Plan First, Approval Second)
1. **Theme:** edits CSS design tokens only (`:root` variables). Markup is unchanged.
2. **Recreate:** generates original component code via Phase 4B patterns and Phase 6 reuse/conflict checks.
3. **Redesign:** single-page layout/accessibility/reduced-motion enhancements.

## Sandbox Modes (detected at session start and again at preview start)
- **`docker` (backend running on the host with Docker Desktop engine running):** each preview runs in its own `nginx:1.27-alpine` container. The working copy (or its `dist/`) is mounted **read-only**; the container uses `--read-only`, `--cap-drop ALL` (only CHOWN/SETUID/SETGID re-added for nginx), `no-new-privileges`, `128m` memory, `0.5` CPU, `64` PIDs, and binds to `127.0.0.1` on a random free port. The container is removed on Stop or session delete. Verified: `index.html` is served by the container and `.env` returns `404`.
- **`in_container_static_proxy` (backend itself running via `docker compose`):** the backend cannot launch sibling containers without mounting the Docker socket (deliberately not done). Previews are served by the path-confined static proxy at `/preview/{session_id}/` (traversal and `.env` blocked, no code execution).
- **`local_restricted_fallback` (no Docker CLI, or engine not running):** same path-confined static proxy. The UI notice states exactly which reason applies.
- **Not provided in any mode:** executing project code (`npm install`, dev servers). Previews are static files only, so a container's network egress is not exercised.

## Honest Limitations
- **Verification does not guarantee visual perfection:** Every patch is checked with Phase 3 static/syntax checks and labeled `Verified`, `Partially verified`, or `Unverified` with command evidence.
- **First Docker preview pulls `nginx:1.27-alpine`** (needs internet once).
- **Session expiry:** Working copies expire automatically after 24 hours.

## Safety Controls
- **Download ZIP** excludes `node_modules`, `.env`, `dist`, caches, and `.git`, includes `CHANGES.md`, `changes.patch` (`git apply`-compatible), `VERIFICATION.md`, and `NEW_DEPENDENCIES.md`. Secret scanning runs before zipping and blocks downloads naming offending file(s).
- **Apply to Original** is separate from Download, requires explicit confirmation listing all changed files, retains a backup snapshot, and refuses with HTTP `409` if any original file changed after the session began.
