# AI Code Workspace & Site Theme/Redesign Workspace (Phase WS-1)

## Overview
The **Code & Site Workspace** (`code-workspace` in the sidebar, route `workspace`) unifies real working-copy editing, live AI diagnostics/suggestions, theme/redesign workflows, and safe saving to the developer's local computer.

Original uploaded project files under `uploads/{project_id}/` are **never modified in place**. All edits happen inside an isolated working copy at `uploads/workspaces/{project_id}/`.

## Modes
- **`[manual]`** — Edit working-copy files directly in Monaco with debounced live diagnostics (`300ms`), context-hash caching, and on-demand inline suggestions (`[suggest]`). AI never inserts text automatically.
- **`[theme]`** — Changes only colors, typography, spacing, radius, and tokens; markup stays intact. Opens the Redesign Studio plan approval gate before any AI change touches the working copy.
- **`[redesign]`** — Page-level layout and accessibility redesign with numbered patch diffs, verification labels (`[verified]`, `[partially verified]`, `[unverified]`), rollback, and sandboxed preview.

## Save to Local Computer (`local_save.py` + `SaveToLocalModal`)
- **Primary (Chromium):** Uses the browser File System Access API (`window.showDirectoryPicker`). The developer picks the destination folder directly — the backend never writes to arbitrary paths on disk.
- **Fallback (non-Chromium browsers):** Downloads a ZIP archive containing the workspace files plus `CHANGES.md`, `changes.patch`, `VERIFICATION.md`, and `NEW_DEPENDENCIES.md`.
- **Secret scan:** Runs before **every** write or ZIP download; blocks and names the offending file on match (`409 secret_detected`).
- **Overwrite protection:** `PUT /api/v1/workspace/{project_id}/file` refuses overwrites when `expected_hash` does not match the current file on disk (`409 conflict`) and creates a timestamped backup under `.backups/` before overwriting.
- **Post-save guidance:** Shows `index.html` path instructions for static projects or the exact copyable command (`npm install && npm run dev`) for build projects. The app never claims to start a user's local server automatically.

## API Endpoints (`/api/v1/workspace`)
| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/{project_id}/files` | Ensures & lists working-copy files with SHA-256 hashes |
| `GET` | `/{project_id}/file?path=...` | Reads a working-copy file (blocks traversal & `.env`) |
| `PUT` | `/{project_id}/file` | Saves file with secret scan, `expected_hash` guard, and backup |
| `GET` | `/{project_id}/save-manifest` | Builds save manifest & runs secret scan (`409` if blocked) |
| `GET` | `/{project_id}/download-zip` | ZIP fallback export (`409` if secret detected) |

## Limitations & Security Notes
- Folder saving requires a Chromium-based browser supporting `showDirectoryPicker`.
- Preview isolation uses Docker `nginx:1.27-alpine` when Docker is available (otherwise clearly labeled `local_restricted_fallback`).
- Automated verification labels (`[verified]` / `[partially verified]` / `[unverified]`) reflect executed checks only and do not guarantee visual perfection.
