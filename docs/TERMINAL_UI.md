# Terminal-Style Floating Surfaces & Human-Paced Live Assist (Phase UI-3)

## Overview
All floating surfaces across Codebase Memory AI share one cohesive terminal window design:
- **Light title bar** (`#F4F4F1`) with black text (`#0A0A0A`), traffic-light dots, monospace title, and high-contrast close/control buttons with visible focus rings.
- **Black terminal body** (`#0A0A0A`) with monospace typography (`JetBrains Mono`, `13px`, `line-height: 1.6`), mint (`#80E6AE`) `❯` / `$` prompts, and a blinking block cursor (`530ms` step-end when idle, solid while typing).
- **Reactive mint glow** that brightens while typing and dims when idle.

## Surfaces Covered
- **Live Assist trigger chip** (`App.tsx`) — Compact light title-bar pill (`live-assist`); mint dot pulses **only** when `silentBadgeCount > 0`.
- **Live Assist panel** (`LiveAssistPanel.tsx`) — Wrapped in `TerminalWindow` (`360–440px` wide), `$ classify:` line, `TerminalTyper` suggestion reason, green `+` / red `-` diff lines, bracketed `[apply]` / `[undo]` / `[dismiss]` actions, and Phase 3 verification badges.
- **Toasts** (`ToastContext.tsx`) — Mini terminal windows with `notify — {level}` title bar and mint/amber/red/info `❯` prompt.
- **Tooltips** (`Tooltip.tsx`) — Compact black terminal chips with `1px` mint border and `❯` prefix.
- **Command Palette** (`CommandPalette.tsx`) — Terminal shell (`command-palette — ctrl+k`) with light title bar and `❯` prompt input.
- **Dev Preview** (`/__components`) — Shows live `TerminalWindow` + `TerminalTyper` example.

## Design Tokens (`frontend/src/index.css`)
| Token | Value | Contrast (Computed) |
|---|---|---|
| `--term-title-bg` / `--term-title-fg` | `#F4F4F1` / `#0A0A0A` | `17.97:1` |
| `--term-body-bg` / `--term-body-fg` | `#0A0A0A` / `#F5F7FA` | `18.45:1` |
| `--term-body-bg` / `--term-muted` | `#0A0A0A` / `#8A8F98` | `6.09:1` |
| `--term-body-bg` / `--term-accent` | `#0A0A0A` / `#80E6AE` | `13.06:1` |
| `--term-body-bg` / `--term-amber` | `#0A0A0A` / `#FDE68A` | `15.90:1` |
| `--term-body-bg` / `--term-red` | `#0A0A0A` / `#FCA5A5` | `10.43:1` |

## Shared Typing Engine (`TerminalTyper` + `timeline.ts`)
- Both the **login showcase** and **Live Assist** share `buildTextTimeline(text, seed)` in `frontend/src/components/auth/showcase/timeline.ts` (zero duplication).
- Weight rules: `1.0 ± 15%` deterministic FNV-1a/Mulberry32 jitter, `0.4` leading indent spaces, `0.8 ± 15%` inside strings/comments, `>= 2.5` after `. , ; : { ( )`, `>= 4.0` after `\n`, `+2.5` before `}`.
- Driven by `requestAnimationFrame` (default `msPerWeight = 16`). Tune pacing via the `msPerWeight` prop or weight constants in `timeline.ts`.
- **Skip:** Click the text or press `Escape` to display the full text immediately.
- **Play once:** Played suggestion seeds are tracked in memory so reopening never replays.
- **Accessibility:** `aria-live="polite"` only activates **after** typing completes (prevents per-character screen-reader spam).

## Reduced Motion & Focus Mode
- Under `prefers-reduced-motion: reduce`, typing animations, dot pulses, and cursor blinks stop and full text renders immediately.
- When **Focus Mode** (`ToastContext`) is active, Live Assist skips typing animations and suppresses toasts while silently queuing the badge count.
