# Design Direction & System Specification — Phase UI-2

*Prepared from visual inspection of the user-provided screen recording (`Screen_Recording_2026-12-25_112931.mp4`, 18.7s, frames `00:00`–`00:16`). Described in original words for inspiration only — no code, copy, fonts, imagery, logos, or brand assets are copied.*

## 1. Reference Observations (In Our Own Words)

### Visual Atmosphere & Color Usage
- **Decisive restraint over neon clutter:** surfaces rely on pure black (`#000000`), deep charcoal elevated panels (`#0A0B0D` / `#111316`), and razor-thin `1px` hairlines (`rgba(255,255,255,0.10)`).
- **Single disciplined accent:** mint (`#80E6AE`) is reserved strictly for live indicators, active states, primary actions, and semantic `Verified` states — never spread indiscriminately across every border.
- **High-contrast editorial polarity:** comparison cards and action rows pair deep black bordered panels against crisp elevated charcoal surfaces with crisp horizontal row dividers instead of nested colored boxes.

### Type Scale & Hierarchy
- **Tight-tracked display headings:** large `clamp()` headings with `font-weight: 500–600`, tight tracking (`-0.03em` to `-0.04em`), and compact line-height (`1.04–1.10`) give screens quiet authority and clear reading order.
- **Numbered monospace eyebrows:** micro-uppercase labels prefixed with a small solid accent dot and index number (e.g., `01 · WORKSPACE`, `02 · CODE INTELLIGENCE`) anchor every section.
- **Stepped-opacity interactive lists:** active rows render in crisp high-contrast white (`#F5F7FA`), while sibling rows step down cleanly to muted neutral (`#8A94A6`), creating effortless visual scanning.
- **Font families (already loaded in `index.html`):**
  - Display / Headings: `'Outfit', system-ui, sans-serif`
  - UI / Body: `'Plus Jakarta Sans', system-ui, sans-serif`
  - Code / Eyebrows / Metrics: `'JetBrains Mono', monospace`

### Spacing Rhythm & Pacing
- `4px` base grid (`4, 8, 12, 16, 20, 24, 32, 48, 64px`).
- Asymmetric editorial grids on hero/feature sections (narrative & stepped controls on the left, live code/artifact preview on the right).
- Generous breathing room inside cards (`p-5` / `p-6`) with `1px` hairline row separators instead of heavy box-in-box nesting.

### Motion & Interaction Patterns
- **Duration tokens:** `fast: 150ms`, `base: 240ms`, `slow: 480ms`.
- **Standard curve:** `cubic-bezier(0.16, 1, 0.3, 1)` (crisp ease-out).
- **Scroll-driven reveals:** one-shot `Reveal` wrapper (`viewport={{ once: true, amount: 0.15 }}`) for long pages only.
- **Hover / cursor behavior:** subtle `-2px` lift and border brightening on interactive cards; arrow nudge (`translate-x-0.5 -translate-y-0.5`) on action links; **no** bouncy scale jumps on dense tables or code panels.
- **Dashboard hero only:** optional subtle cursor-following mint radial glow, disabled on touch devices and under `prefers-reduced-motion`.
- **Reduced motion:** all transitions, reveals, glows, and blinks collapse safely under `prefers-reduced-motion: reduce`.

---

## 2. Design Tokens (`--cmai-*`)

Defined in `frontend/src/index.css` and mirrored in `frontend/tailwind.config.js`:

| Token | Value | Role |
|---|---|---|
| `--cmai-bg` | `#000000` | Base viewport background |
| `--cmai-surface-1` | `#08090B` | Sidebar / shell surface |
| `--cmai-surface-2` | `#0F1115` | Card / panel surface |
| `--cmai-surface-3` | `#16191F` | Hover / nested control / modal surface |
| `--cmai-border` | `rgba(255, 255, 255, 0.08)` | Subtle hairline border |
| `--cmai-border-strong` | `rgba(255, 255, 255, 0.16)` | Hover / focus-adjacent border |
| `--cmai-text` | `#F5F7FA` | Primary high-contrast text |
| `--cmai-text-muted` | `#9CA3AF` | Secondary / helper text |
| `--cmai-text-subtle` | `#848D9A` | Eyebrows / captions (AA verified on `#000000`) |
| `--cmai-accent` | `#80E6AE` | Primary mint accent |
| `--cmai-accent-hover` | `#9AF0C0` | Hover state for primary buttons |
| `--cmai-accent-fg` | `#070A09` | Dark text on mint button |
| `--cmai-verified` | `#80E6AE` | Verified status |
| `--cmai-partial` | `#FDE68A` | Partially verified / warning status |
| `--cmai-unverified` | `#FCA5A5` | Unverified / error status |
| `--cmai-info` | `#7DD3FC` | Info / neutral technical status |

## 3. WCAG AA Contrast Verification (Computed)

| Pair | Ratio | WCAG AA (`>= 4.5:1`) |
|---|---|---|
| `#F5F7FA` on `#000000` | `19.62:1` | PASS |
| `#9CA3AF` on `#000000` | `8.27:1` | PASS |
| `#848D9A` on `#000000` | `6.14:1` | PASS |
| `#80E6AE` on `#000000` | `13.85:1` | PASS |
| `#FDE68A` on `#000000` | `16.86:1` | PASS |
| `#FCA5A5` on `#000000` | `10.52:1` | PASS |
| `#7DD3FC` on `#000000` | `12.60:1` | PASS |
| `#070A09` on `#80E6AE` | `13.10:1` | PASS |
| `#F5F7FA` on `#0F1115` | `17.61:1` | PASS |
| `#9CA3AF` on `#0F1115` | `7.42:1` | PASS |

---

## 4. Screen Inventory (22 Workspace Views + Auth)

| Group | `activeScreen` ID | Component |
|---|---|---|
| **Auth** | `auth` | `SinglePageLogin.tsx` (Phase UI-1 rev 2) |
| **Workspace** | `dashboard` | `MainDashboard.tsx` |
| | `explorer` | `ProjectExplorerScreen.tsx` |
| | `memory` | `ProjectMemoryScreen.tsx` |
| | `search` | `SemanticSearchScreen.tsx` |
| | `upload` | `ProjectUploadScreen.tsx` |
| **Code Intelligence** | `health` | `CodeHealthMonitorScreen.tsx` |
| | `graph` | `InteractiveCodeGraphScreen.tsx` |
| | `radar` | `CodeImpactRadarScreen.tsx` |
| | `xray` | `ProjectXRayScreen.tsx` |
| | `bugs` | `BugDetectionScreen.tsx` |
| | `risk` | `PreChangeRiskCheckerScreen.tsx` |
| | `onboarding` | `AIDeveloperOnboardingScreen.tsx` |
| | `multilingual` | `MultilingualExplanationScreen.tsx` |
| | `bookmarks` | `SmartProjectMemoryScreen.tsx` |
| | `docs` | `DocumentationGeneratorScreen.tsx` |
| **Assist & Build** | `chat` | `AICodeChatScreen.tsx` |
| | `editor` | `CodeEditorScreen.tsx` (+ `LiveAssistPanel.tsx`) |
| | `voice` | `VoiceAssistantScreen.tsx` |
| | `website-intel` | `WebsiteIntelScreen.tsx` |
| | `redesign` | `RedesignStudioScreen.tsx` |
| **Account / Ops** | `diagnostics` | `SystemDiagnosticsScreen.tsx` |
| | `settings` | `SettingsScreen.tsx` |

---

## 5. Sub-Phase Plan

- **2a (Current):** Design tokens in `index.css` & `tailwind.config.js`, complete `components/ui/` kit (`Button`, `Input`, `Textarea`, `Card`, `Badge`, `Tabs`, `Modal` with focus trap + Escape, `Tooltip`, `Skeleton`, `EmptyState`, `CodeBlock`, `Reveal`), dev `/__components` showcase, and Vitest unit tests.
- **2b:** Global shell (`App.tsx`, `NavigationSidebar.tsx` grouped sections, unified `WorkspaceHeader` with `Ctrl+K` command/search palette & Focus Mode toggle, restyled `ToastContext.tsx`).
- **2c:** Dashboard editorial redesign (stepped quick actions, hairline KPI cards, cursor-glow hero, honest project/activity lists), Auth token check, Settings (AI Provider Hub), and System Health (Diagnostics).
- **2d:** Shared `ToolPageTemplate` across Projects, Code Memory, Search, Insights, Impact Radar, X-Ray, Bug Detection, Risk Checker, Onboarding, Multilingual, Smart Memory, Documentation.
- **2e:** AI Assistant (Chat), Voice Assistant orb, Synaptic Graph, Upload & Index, Monaco Editor + Live Assist panel.
- **2f:** Redesign Studio, final motion polish, accessibility/contrast sweep, and build/test verification.
