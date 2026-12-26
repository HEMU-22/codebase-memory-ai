# Phase WS-1 Design Plan — AI Code Workspace & Site Theme/Redesign Workspace

*Prepared from auditing the existing Monaco editor, LSP server, Live Assist, and Redesign Studio modules. **No application code has been modified yet — waiting for approval before starting WS-a → WS-f.***

---

## 1. Existing Assets Audit (What Works vs. What Is Missing)

### Already Working (Reuse — Do Not Duplicate)
- **Monaco Editor (`CodeEditorScreen.tsx`):** `@monaco-editor/react` integrated with Python/TS/JS scratch buffers, inline ghost-text completions, debounced diagnostics, and quick-fix actions via `/api/v1/editor/{completion,diagnostics,code-actions,hover}`.
- **Backend LSP (`backend/app/editor/lsp/`):** `context.py`, `diagnostics.py`, `quickfix.py`, `server.py`, `stdio.py` — AST/bug-analyzer diagnostics, inline completions (`p50=0.015ms` mock), code actions, and hover.
- **Live Assist (`LiveAssistPanel.tsx` + `TerminalWindow` + `TerminalTyper`):** Idle-pause suggestions, human-paced typing, verification badges (`[verified]` / `[partially verified]` / `[unverified]`), Apply/Undo, Focus Mode.
- **Redesign Studio (`RedesignStudioScreen.tsx` + `redesign_studio_service.py`):** Session creation, `theme`/`recreate`/`redesign` modes, change-plan approval gate, real **Docker** `nginx:1.27-alpine` read-only sandbox preview (with `local_restricted_fallback` label when unavailable), secret scan blocking ZIP export (`409`), patch history, rollback, viewport toggle (`desktop`/`tablet`/`mobile`).

### Missing (To Build in Phase WS-1)
1. **Real Working-Copy File Tree & Multi-Tab Editor (WS-a):** `CodeEditorScreen` currently opens hardcoded `SAMPLE_BUFFERS` instead of browsing/editing files from an active project's working copy.
2. **Unified Code Workspace Status Bar & In-Flight Cancellation (WS-b):** Abort previous completion/diagnostic requests on new keystrokes, cache by file path + context hash, display real status bar (`language`, `Ln/Col`, diagnostics count, AI status `online`/`local`/`offline`), and wire `Ctrl+.` quick-fix menu cleanly.
3. **Site Workspace Editor Integration (WS-c / WS-d):** Mode bar (`Theme` / `Redesign` / `Manual`) connected directly to the working-copy editor, numbered patch diffs with verification labels, before/after toggle, and **Open preview** button launching `/preview/{session_id}/` in a new tab with explicit sandbox mode badge.
4. **Save to Local Computer (`backend/app/services/local_save.py` + WS-e UI):**
   - Backend helper to prepare a save manifest (changed files + hashes + secret scan result + overwrite conflict detection + `start_page` / build command detection).
   - Frontend File System Access API (`window.showDirectoryPicker`) flow for Chromium with confirmation modal listing every file to create/overwrite, conflict refusal when a file changed on disk, and automatic backup copy.
   - ZIP fallback for non-Chromium browsers (with `CHANGES.md`, `changes.patch`, `VERIFICATION.md`, `NEW_DEPENDENCIES.md`).
   - Honest post-save guidance: link to open `index.html` for static projects or exact copyable command for build projects.
5. **Tests & Documentation (WS-f):** Backend tests (working copy, patch sequencing, secret-scan block, overwrite refusal, diagnostics latency budget, sandbox path blocking), Vitest tests (editor adapter, plan approval gate, save confirmation modal, ZIP fallback), and `docs/WORKSPACE.md`.

---

## 2. Architecture & Layout

```text
┌──────────────────────────────────────────────────────────────────────┐
│ user@codebase-memory:~/workspace $ --project=<name>  [save] [preview]│
├───────────────┬────────────────────────────────────┬─────────────────┤
│ File Tree     │  [tab: index.html] [tab: app.css]  │ AI Panel        │
│ (working copy)│  ───────────────────────────────── │ - diagnostics   │
│ ├─ src/       │  Monaco Editor                     │ - quick fixes   │
│ │  └─ App.tsx │  (ghost text: Tab / Esc)           │ - change plan   │
│ └─ index.html │  (quick fix: Ctrl+.)               │ - patch diffs   │
├───────────────┴────────────────────────────────────┴─────────────────┤
│ [ts]  Ln 12, Col 8  |  0 errors  |  ai: local  |  sandbox: docker    │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 3. Non-Negotiable Security Rules
- Never run arbitrary shell commands from AI output — only Phase 3/8 whitelisted commands.
- External AI providers require `REQUIRE_EXTERNAL_AI_CONSENT` satisfaction and explicit workspace selection.
- Save destination is chosen strictly by the developer via the browser folder picker (`showDirectoryPicker`); the backend never writes to arbitrary user paths.
- Secret scan runs before **every** local save or ZIP download; blocks and names the offending file on match.
- Overwrite protection compares content hashes before replacing any file on disk.
- Redesign output is original — no copied text, images, or brand assets.

---

## 4. Sub-Phase Split
- **WS-a:** Code Workspace shell (`backend/app/services/local_save.py` working-copy file list/read/write endpoints + `frontend/src/components/workspace/` file tree, tabs, working-copy editor).
- **WS-b:** AI watching in Monaco (abortable debounced diagnostics `<150ms` after `300ms` debounce, context-hash cache, `Tab`/`Esc` ghost text, `Ctrl+.` quick fixes with inline diff, real status bar).
- **WS-c:** Site Workspace (`Theme` / `Redesign` / `Manual` mode bar wired to Redesign Studio change plans, approval gate, numbered patches with `[verified]`/`[partially verified]`/`[unverified]` labels, undo/rollback).
- **WS-d:** Live preview launcher (`/preview/{session_id}/` in new tab, viewport switcher, before/after toggle, honest sandbox mode badge).
- **WS-e:** Save to local computer (`showDirectoryPicker` + confirmation modal + overwrite refusal + secret-scan block + ZIP fallback + post-save static/build instructions).
- **WS-f:** Terminal theme alignment, accessibility check, backend pytest + Vitest tests, `tsc -b && vite build`, `docs/WORKSPACE.md`, and `docs/BUILD_PROGRESS.md`.

**Status:** **DONE (WS-a → WS-f)** — Implemented & verified (`96` backend pytest passing, `19/19` Vitest passing). See `docs/WORKSPACE.md` for usage.
