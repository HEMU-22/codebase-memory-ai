# Phase WS-2 Design Plan — AI Assistant, Multi-Language Run & Smooth Workspace

*Prepared from auditing the existing workspace, Monaco editor, LSP server, sandbox, and provider gateway. **No application code has been modified yet — waiting for approval before starting W2-a → W2-f.***

---

## 1. Existing Assets vs. Missing Pieces
- **Already works (reuse):** `UnifiedWorkspaceScreen` + `local_save.py`, Monaco + `backend/app/editor/lsp/`, `PromptSanitizer`, Phase 1 BYOK gateway (`rag/llm/factory.py`), Phase 3 verification engine, Phase 7 Focus Mode & toasts, Phase 8 Docker sandbox (`redesign_studio_service.py`), Phase UI-4 terminal theme.
- **Missing (to build in WS-2):**
  1. `backend/app/languages/registry.py` + frontend language map (`Tier 1`, `Tier 2`, `Tier 3` with pinned runner images — no `:latest` tags).
  2. `backend/app/assistant/` (contextual chat/actions/design assistant endpoints with `PromptSanitizer` redaction, diff-only proposals, contrast ratio calculator for Design tab).
  3. `backend/app/sandbox/runner.py` (allowlist-only execution, timeout kill, `1 MB` output truncation, exit code + duration + honest sandbox mode label).
  4. `frontend/src/components/assistant/` (`WorkspaceAssistantPanel.tsx` with `Chat`, `Actions`, and `Design` tabs, cancelable requests, apply gate).
  5. Route-level `React.lazy` + `Suspense` code splitting & `ErrorBoundary` in `App.tsx` to clear the `> 500 kB` chunk warning and prevent any broken panel from blanking the page.

---

## 2. Language Tiers (`backend/app/languages/registry.py`)
- **Tier 1 (run, diagnostics, AI help):** Python, JavaScript, TypeScript, Java, C, C++, Go, Rust, SQL — each with a pinned image version/digest (no `:latest`), parser check, and allowlisted run command.
- **Tier 2 (diagnostics + AI help, no run by default):** HTML, CSS, JSON, YAML, Bash, PHP, Ruby, C#.
- **Tier 3 (highlighting + AI help only):** All other Monaco languages; unknown extensions open as `plain text` with explicit UI status.

---

## 3. Security Rules
- Run commands execute **only** from the language registry's allowlist — AI-suggested commands are never executed.
- All assistant prompts pass through `PromptSanitizer` before any external provider call.
- External providers require `REQUIRE_EXTERNAL_AI_CONSENT`.
- Design suggestions include computed WCAG contrast ratios where colors exist and carry `[unverified: no visual check]` when no visual build check ran.
- Runner output is truncated at `1 MB` with a clear notice; runaway processes are killed at timeout.

---

## 4. Sub-Phase Split
- **W2-a:** `backend/app/languages/registry.py` + matching frontend map + `/api/v1/languages` endpoint.
- **W2-b:** `backend/app/assistant/` endpoints (actions returning diffs, RAG chat, `PromptSanitizer`) + `WorkspaceAssistantPanel` (`Chat`, `Actions`, `Design` tabs).
- **W2-c:** Design Assistant (WCAG contrast measurement, spacing/a11y/structure diffs labeled `[unverified: no visual check]`).
- **W2-d:** `backend/app/sandbox/runner.py` (allowlist-only multi-language runner, timeout kill, `1 MB` cap, honest sandbox mode label) + Run terminal UI.
- **W2-e:** Route-level `React.lazy` + `Suspense` splitting + `ErrorBoundary` wrapper (clears the `> 500 kB` chunk warning).
- **W2-f:** Backend pytest + Vitest + production build + `docs/WORKSPACE_ASSISTANT.md` + `docs/PERFORMANCE_BASELINE.md` + `docs/BUILD_PROGRESS.md`.

**Status:** Waiting for your approval before writing code.
