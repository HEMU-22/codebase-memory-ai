# Performance Baseline — Phase WS-2

*Measured directly from the local workspace before Phase WS-2 optimizations. Browser FCP/TTI timings require Chrome remote debugging (`DevToolsActivePort`), which is currently unavailable in this environment.*

## 1. Current Production Bundle (`frontend/dist/`, pre-WS-2)
| Asset | Raw Size | Gzip Size (Last Build) | Notes |
|---|---|---|---|
| `index.html` | `0.98 kB` | `0.56 kB` | Single entry document |
| `assets/index-*.css` | `120.45 kB` | `18.61 kB` | All terminal tokens & Tailwind utilities |
| `assets/index-*.js` | **`682.14 kB`** | **`184.48 kB`** | **Single chunk warning (`> 500 kB`) — no route-level lazy loading yet** |

## 2. Backend Measured Latencies (Mock Provider, Prior Phases)
| Operation | Measured Value | Budget |
|---|---|---|
| Inline completion (`editor_lsp`, 50 reqs) | `p50 = 0.015 ms`, `max = 0.204 ms` | `< 800 ms` |
| Inline diagnostics (`editor_lsp`) | `< 50 ms` typical | `< 150 ms` after 300ms debounce |
| Full pytest suite (`96` tests) | `25.43 s` | All passing |

## 3. Browser Timings (Pre-WS-2)
- Cold load / TTI / route-change timings: **not measured** (Chrome `DevToolsActivePort` / Playwright unavailable).

## 5. Measured Post-WS-2e Results (`tsc -b && vite build`, 6.03s)
- **Initial JS entry chunk:** dropped from **`682.14 kB`** (`184.48 kB` gzip) → **`375.87 kB`** (`115.33 kB` gzip) (**-44.9%**).
- **Vite `> 500 kB` chunk warning:** **CLEARED (0 warnings)**.
- **Per-route on-demand chunks:** `MainDashboard` `32.13 kB`, `SettingsScreen` `21.87 kB`, `AICodeChatScreen` `21.49 kB`, `VoiceAssistantScreen` `20.48 kB`, `UnifiedWorkspaceScreen` `15.53 kB`, `RedesignStudioScreen` `15.20 kB`, `InteractiveCodeGraphScreen` `15.08 kB`, `CodeEditorScreen` `12.30 kB`, analysis tools `4.79–8.27 kB` each.
- **Route resilience:** every route wrapped in `ErrorBoundary` + `Suspense`.
