# Codebase Memory AI — Frontend

The complete React + TypeScript + Vite web interface for **Codebase Memory AI** — a dark cyber-neon developer intelligence platform with 19 workspace views, animated 3D authentication, source-grounded RAG chat, interactive dependency graphs, voice assistance, diagnostics, and global dark-theme toast notifications.

> For full-stack architecture, backend API docs, database schema, security controls, and test results, see the root [README.md](../README.md).

---

## Tech Stack

| Tool | Version | Purpose |
|---|---|---|
| **React / React DOM** | `18.3.1` | Component UI framework |
| **TypeScript** | `~5.6.2` | Strict static typing (`tsc -b`) |
| **Vite** | `5.4.10` (`5.4.21` installed) | Dev server (`127.0.0.1:5173`) & bundler |
| **Tailwind CSS** | `3.4.15` | Dark cyber-neon design system & responsive layouts |
| **Framer Motion** | `11.11.17` | Smooth transitions, modals, and toast animations |
| **Three.js** | `0.187.0` | 3D chibi anime character on Login screen (w/ SVG fallback) |
| **Lucide React** | `0.460.0` | Consistent vector icon system |
| **Fonts** | Google Fonts | `Outfit`, `Plus Jakarta Sans`, `JetBrains Mono` |

---

## Application Screens

### Authentication (`activeScreen === 'auth'`)
- **`SinglePageLogin.tsx` + `ThreeAnimeCharacter.tsx`:** Full-screen `#000000` login, signup, and forgot-password card with a glowing cyan border, real-time password strength meter, password visibility toggle, Three.js animated chibi character (red cap, glasses, dark grey jacket), non-WebGL SVG fallback, `prefers-reduced-motion` toggle, real backend error handling, and **Continue as Local Guest** option for offline mode.

### Primary Navigation (10 Workspace Views)
1. **Dashboard** (`MainDashboard.tsx`) — Welcome header (project badge showing `User Repository` vs `Sample Project`), 4 real persisted KPI cards, Hero RAG quick-ask card, Aegis Code Health section (dynamic AST maintainability gauge, 3D canvas globe, per-file LOC distribution, live DB latency), Project Overview, Codebase Insights donut chart, and Recent Activity feed.
2. **Projects** (`ProjectExplorerScreen.tsx`) — File browser with language/search filters and AST symbol & relationship inspector.
3. **Code Memory** (`ProjectMemoryScreen.tsx`) — Persisted file/symbol/edge/embedding counts, vector dimensions, and DB engine telemetry (`sqlite` fallback vs `pgvector`).
4. **AI Assistant (`RAG`)** (`AICodeChatScreen.tsx`) — Split-pane chat workspace with session history, `Think Longer` toggle, real Grounded Context Files list, LLM engine selector, **removable AST Index Context chip** (paperclip toggle), dark-theme toast notifications, and exact file-and-line source citations.
5. **Voice Assistant (`AEGIS`)** (`VoiceAssistantScreen.tsx`) — Animated vocal orb (`idle`/`listening`/`processing`/`thinking`/`speaking`/`error`), Web Speech API (`SpeechRecognition` / `speechSynthesis`), voice & mute controls, waveform canvas, quick prompts, transcript feed, and text fallback.
6. **Documentation (`AUTO`)** (`DocumentationGeneratorScreen.tsx`) — AST-grounded Markdown generator (`Complete System`, `Architecture Overview`, `Functions & Methods`) with copy and `.md` download.
7. **Search** (`SemanticSearchScreen.tsx`) — Natural-language hybrid semantic code search with file filter and `top_k` selector.
8. **Insights** (`CodeHealthMonitorScreen.tsx`) — Deterministic maintainability index, high-span functions (`>25` lines), recommendations, and honest empty state when no coverage report is uploaded.
9. **System Health (`DIAG`)** (`SystemDiagnosticsScreen.tsx`) — Parallel diagnostics checklist (`PASS` / `WARNING` / `BLOCKED` / `FAIL`), safe repair actions with explicit **`Confirm Repair Action`** banner, and live network traffic/error log.
10. **Settings & Hub** (`SettingsScreen.tsx`) — Discovered AI provider hub (7 providers with limits, config state, and live **Test Ping**), embedding engine selector, external AI consent toggle, and developer profile.

### Expandable Code Intelligence Tools (9 Views)
11. **Upload & Index** (`ProjectUploadScreen.tsx`) — Create projects, upload `.zip` or single source files, trigger AST indexing, and generate embeddings.
12. **Synaptic Graph** (`InteractiveCodeGraphScreen.tsx`) — Glowing radial **Synaptic Chord** canvas & zoomable **Hierarchical Tree** with node inspector.
13. **Impact Radar** (`CodeImpactRadarScreen.tsx`) — Blast radius and downstream caller analysis for symbols/files.
14. **Project X-Ray** (`ProjectXRayScreen.tsx`) — Multi-tier architecture diagram (Frontend, Backend APIs, Database, Core Modules) with zoom, search, and file inspector.
15. **Bug Detection** (`BugDetectionScreen.tsx`) — Static security/bug scan findings filtered by severity with suggested fixes.
16. **Risk Checker** (`PreChangeRiskCheckerScreen.tsx`) — Pre-change regression risk factors & verification checklist.
17. **AI Onboarding** (`AIDeveloperOnboardingScreen.tsx`) — `Beginner` and `Senior Architect` guided walkthroughs with completion checkboxes.
18. **Multilingual (తెలుగు)** (`MultilingualExplanationScreen.tsx`) — Code explanations in English and Telugu across 3 depth levels while preserving code syntax.
19. **Smart Memory** (`SmartProjectMemoryScreen.tsx`) — Project-scoped `localStorage` bookmarks for explanations and references.

> **Preserved Legacy Components:** `components/lamp/*`, `components/auth/LoginSignupScreen.tsx`, `components/auth/FuturisticAuthCard.tsx`, and `components/sellution/*` remain in `src/` as unrouted earlier design prototypes.

---

## Key Frontend Systems

- **`src/context/AppContext.tsx`:** Manages auth session (`localStorage`), `activeScreen`, `projects`, `selectedProject` (prefers user repos over sample projects), and `systemHealth`.
- **`src/context/ToastContext.tsx`:** Replaces all native browser `alert()`/`confirm()` calls with dark-theme animated toasts (`#1C1E20` surface, `#80E6AE` mint success accent, 3s auto-dismiss, accessible `aria-live="polite"`).
- **`src/services/api.ts`:** Typed HTTP client targeting `VITE_API_URL` (default `http://127.0.0.1:8000/api/v1`) with Bearer JWT injection and a 100-entry live network log subscribed to by `SystemDiagnosticsScreen`.
- **Global Scroll & Layout (`src/index.css` & `src/App.tsx`):** `html, body, #root` at `height: 100%`, thin dark scrollbars, independently scrollable `NavigationSidebar`, `min-h-0` flex containers across every screen, `pb-16` bottom padding on scrollable pages, and full-height independent scroll panes in AI Chat.

---

## Environment Variables

Optional `.env` variable in `frontend/`:

```env
VITE_API_URL=http://127.0.0.1:8000/api/v1
```

---

## Development & Build Commands

Run from `frontend/` (or use `--prefix frontend` from the repo root):

```bash
# Install dependencies
npm install

# Start Vite development server (http://127.0.0.1:5173)
npm run dev

# Type-check & build production bundle (tsc -b && vite build)
npm run build

# Preview production build locally
npm run preview
```

---

## Known Frontend Notes

- **File Upload API Path:** `apiClient.uploadFile` / `uploadZip` currently post to `/upload/file` and `/upload/zip`, while the backend route is `POST /api/v1/upload/{project_id}` (`files` field).
- **Bundle Size:** Vite builds cleanly (`0` errors) with a standard chunk-size notice (`>500 kB`) since routes are not yet lazy-loaded via `React.lazy`.
- **Voice Input:** Depends on browser Web Speech API (`SpeechRecognition` / `speechSynthesis`) in Chrome/Edge; typed command fallback is always available.
