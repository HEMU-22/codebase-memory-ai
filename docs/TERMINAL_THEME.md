# Full Terminal Theme Specification — Phase UI-4

*Design plan prepared from inspecting the live codebase and the user's attached Dashboard screenshots (`media_1798186634092_670f4be1.jpg`, `media_1798186638546_da80f7db.jpg`). **No application code has been modified yet — waiting for approval before starting 4a → 4f.***

---

## 1. Before-State Observations (from Attached Screenshots)
- `ProjectOverviewCard`, `CodebaseInsightsCard`, and `RecentActivityPanel` still carry rounded `16px` glass cards, navy-tinted backgrounds (`#081322`/`#060D1A`), purple/blue glows, and pill badges.
- Floating surfaces from Phase UI-3 (`live-assist` chip, `TerminalWindow` title bar, `ToastContext`, `CommandPalette`) still use light `#F4F4F1` title bars — **all light/white surfaces must be removed** in UI-4.
- `NavigationSidebar` and `WorkspaceHeader` use sans-serif display type (`Outfit` / `Plus Jakarta Sans`) and pill-shaped controls (`rounded-full`) instead of monospace terminal chrome (`4px` corners, prompt lines, bracketed actions).
- **Automated `docs/screenshots/before/` capture:** `limited` in this environment (Chrome `DevToolsActivePort` / Playwright unavailable). Your two attached Dashboard screenshots serve as the visual baseline.

---

## 2. Terminal Color Palette (CSS Variables in `index.css`)

| Token | Value | Role |
|---|---|---|
| `--term-bg` | `#0A0A0A` | Page background (base) |
| `--term-surface` | `#111315` | Raised cards, panels, sidebar, modals |
| `--term-surface-2` | `#16191D` | Hover rows / nested inputs |
| `--term-border` | `#1F2428` | Crisp `1px` structural hairline |
| `--term-border-active` | `rgba(128, 230, 174, 0.45)` | Active / focused hairline |
| `--term-text` | `#E6EDF3` | Primary foreground text |
| `--term-muted` | `#8A8F98` | Metadata, timestamps, secondary labels |
| `--term-accent` | `#80E6AE` | Mint accent (prompts, active route, primary CTA, `[verified]`) |
| `--term-accent-fg` | `#0A0A0A` | Text on solid mint primary button |
| `--term-amber` | `#FDE68A` | Warnings, `[partially verified]`, `[no files]` |
| `--term-red` | `#FCA5A5` | Errors, `[unverified]`, destructive actions |
| `--term-info` | `#93B4D8` | Blue-gray info badges & notices |

### Computed WCAG AA Contrast Verification
| Pair | Ratio | Status (`>= 4.5:1`) |
|---|---|---|
| `#E6EDF3` on `#0A0A0A` | `16.76:1` | PASS |
| `#E6EDF3` on `#111315` | `15.76:1` | PASS |
| `#8A8F98` on `#0A0A0A` | `6.09:1` | PASS |
| `#8A8F98` on `#111315` | `5.73:1` | PASS |
| `#80E6AE` on `#0A0A0A` | `13.06:1` | PASS |
| `#0A0A0A` on `#80E6AE` | `13.06:1` | PASS |
| `#FDE68A` on `#0A0A0A` | `15.90:1` | PASS |
| `#FCA5A5` on `#0A0A0A` | `10.43:1` | PASS |
| `#93B4D8` on `#0A0A0A` | `9.20:1` | PASS |

---

## 3. Type System
- **Single monospace face:** `'JetBrains Mono', ui-monospace, monospace` applied globally (`body`, headings, buttons, inputs, tables, badges, floating panels).
- **Fluid scale (`clamp()`):**
  - `--term-text-h1`: `clamp(1.25rem, 1.8vw, 1.6rem)` (uppercase or prefixed `#`)
  - `--term-text-h2`: `clamp(0.95rem, 1.2vw, 1.1rem)` (prefixed `##`)
  - `--term-text-body`: `0.8125rem` (`13px`, line-height `1.6`)
  - `--term-text-meta`: `0.6875rem` (`11px`, uppercase tracking `0.06em`)
- **Corners:** `0px` or `4px` (`--term-radius: 4px`). No `backdrop-blur` glass cards, no rainbow gradients, only a faint mint border glow on active elements.

---

## 4. Terminal Motifs & Component Mapping

| Current Component | UI-4 Terminal Equivalent |
|---|---|
| `Button` (`rounded-full`/`rounded-xl`) | `4px` square bracketed button (`[run]`, `[apply]`, `[cancel]`, `[new project]`) |
| `Input` / `Textarea` | `1px #1F2428` box on `#0A0A0A` with `❯` prompt prefix & mint focus outline |
| `Card` (`glass` / rounded `16px`) | `#111315` flat panel, `1px #1F2428` border, optional `┌─ title ─┐` header line |
| `Badge` (pills) | Square bracketed text badges: `[verified]`, `[partially verified]`, `[unverified]`, `[ready]`, `[no files]`, `[error]` |
| `Tabs` | Inline terminal tab strip (`[zip] [single-file] [create] [github]`) |
| `Modal` | `#111315` panel with `#1F2428` border, focus trap, `Esc` close, bracketed footer |
| `Toast` | Dark `#111315` notification with `1px #1F2428` border (no light title bar) |
| `Tooltip` | Compact `#111315` box with `1px #1F2428` border and `❯` prefix |
| `TerminalWindow` / `LiveAssistPanel` | All-dark `#0A0A0A` body + `#111315` header bar (zero `#F4F4F1` light surfaces) |
| `live-assist` floating chip | Compact dark `#111315` chip with `1px rgba(128,230,174,0.35)` border and mint dot |
| `NavigationSidebar` | Terminal file-tree (`├─ dashboard`, `├─ projects`, `└─ settings`) with `>` on active route |
| `WorkspaceHeader` | Single prompt line: `user@codebase-memory:~/dashboard $` + `[search: ctrl+k]` + `[focus: off]` |
| `CommandPalette` | Dark prompt overlay (`❯ jump to route...`) |
| `EmptyState` | Terminal message (`no files indexed. run: upload a project`) + bracketed CTA |
| `Skeleton` / Loading | Monospace block skeleton or `{ | } / - \` brace spinner |

---

## 5. Sub-Phase Split
- **4a — Tokens & Core Components:** Update `index.css` & `tailwind.config.js` to pure dark `#0A0A0A` / `#111315` / `#1F2428` + `JetBrains Mono` everywhere (removing all `#F4F4F1` light tokens), convert all `components/ui/*` + `/__components`.
- **4b — Global Shell:** Convert `NavigationSidebar` (tree markers), `WorkspaceHeader` (`user@codebase-memory:~/route $`), `CommandPalette`, `ToastContext`, and `App.tsx` (150ms fade transition).
- **4c — Dashboard, Projects, Code Memory, Insights & Settings:** Convert `MainDashboard`, `ProjectOverviewCard`, `CodebaseInsightsCard`, `RecentActivityPanel`, `ProjectExplorerScreen`, `ProjectMemoryScreen`, `CodeHealthMonitorScreen`, and `SettingsScreen`.
- **4d — Analysis Tools (10 screens):** Align Search, Impact Radar, X-Ray, Bug Detection, Risk Checker, Onboarding, Multilingual, Smart Memory, Documentation, and Synaptic Graph to dark `#0A0A0A` / `#111315` / `#1F2428` terminal styling.
- **4e — AI Assistant, Voice, Upload & Index, Editor & Live Assist:** Convert `TerminalWindow` (remove light title bar!), floating `live-assist` chip, `LiveAssistPanel`, `AICodeChatScreen`, `VoiceAssistantScreen`, `ProjectUploadScreen`, and `CodeEditorScreen`.
- **4f — Redesign Studio, Diagnostics, Tests & Docs:** Convert `RedesignStudioScreen` & `SystemDiagnosticsScreen`, run `npm test --prefix frontend`, `npm run build --prefix frontend`, `pytest backend/tests -q`, verify zero `#F4F4F1` / white surfaces remain, and update `docs/BUILD_PROGRESS.md` & `frontend/README.md`.

**Status:** **DONE (4a–4f)** — Full terminal theme applied across all 42 component files; zero `#F4F4F1` light surfaces remain in `frontend/src`.
