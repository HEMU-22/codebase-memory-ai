# Workspace AI Assistant, Multi-Language Run & Performance (Phase WS-2)

## Language Registry (`backend/app/languages/registry.py`)
To add a new language, append one `LanguageSpec` entry to `LANGUAGE_REGISTRY` (with a pinned runner image digest — never `:latest`). No other files need changes.

| Tier | Languages | Capabilities |
|---|---|---|
| **Tier 1** | Python, JavaScript, TypeScript, Java, C, C++, Go, Rust, SQL | Run (allowlisted), diagnostics, AI help, pinned runner images |
| **Tier 2** | HTML, CSS, JSON, YAML, Shell, PHP, Ruby, C# | Diagnostics & AI help (no run by default) |
| **Tier 3** | Markdown, XML, Plain Text (+ unknown extensions) | Highlighting & AI help only |

## Endpoints (`/api/v1`)
- `GET /languages` — Full language registry with tiers, extensions, Monaco IDs, and `can_run`.
- `GET /languages/detect?path=...` — Detects tier & Monaco language (unknown → `plaintext`, Tier 3).
- `POST /assistant/action` — Actions (`explain`, `fix`, `tests`, `docstring`, `refactor`). Secrets redacted first via `PromptSanitizer` + regex fallback. Returns **diff-only** proposals (`requires_apply: true`, never writes to disk).
- `POST /assistant/design-review` — Computes real WCAG contrast ratios from hex colors in the file, checks basic accessibility (`alt`, `focus-visible`), and labels every suggestion `[unverified: no visual check]`.
- `POST /sandbox/run` — Runs **only** allowlisted executables for Tier 1 languages (`shell=False`, timeout kill, `1 MB` output truncation cap, honest `sandbox_mode: "local_restricted_fallback"` label). AI-suggested commands are never executed.

## Code Splitting & Resilience (W2-e)
- Every workspace route in `App.tsx` is lazy-loaded via `React.lazy` + `Suspense` (clears the single `> 500 kB` chunk warning).
- Every route is wrapped in `ErrorBoundary` so a broken panel never blanks the entire page.
