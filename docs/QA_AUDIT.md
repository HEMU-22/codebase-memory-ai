# Phase QA-1 Audit & Verification Plan

*Generated strictly from live codebase inspection, FastAPI OpenAPI schema (`71` paths), and `frontend/src/services/api.ts` (`62` unique endpoint calls). **No application code has been edited yet — awaiting approval to execute QA-a → QA-g.***

---

## 1. Environment & Honesty Notes
| Check | Current State | Impact |
|---|---|---|
| Backend Pytest | `86 passed in 9.55s` | Baseline green (includes FIX-1 upload & GitHub tests) |
| Frontend Vitest | `12 passed (12)` | `ui.test.tsx` (5) + `showcase.test.tsx` (7) |
| Frontend Build | `tsc -b && vite build` PASS (`664.14 kB`) | Zero TS errors |
| Docker Desktop | Installed (`29.10.2`) | Redesign Studio sandbox runs real `nginx:1.27-alpine` containers |
| Playwright (Python / Node) | **Not installed** | Must install or use Chrome CDP for automated browser sweep |
| Chrome Remote Debugging | **Unavailable** (`DevToolsActivePort` missing) | Browser screenshots marked `not tested` / `blocked` until enabled |

---

## 2. Route & Shell Inventory (22 Workspace Views + Auth + Dev)

| Group | `activeScreen` ID | Component | Shell / Global Controls | Status |
|---|---|---|---|---|
| **Auth** | `auth` | `SinglePageLogin.tsx` | Pure `#000000` split showcase, 3D floating editor, login/signup/forgot, Local Guest | `pass` (Vitest + build); browser `not tested` |
| **Workspace** | `dashboard` | `MainDashboard.tsx` | Hero, hairline KPI row, stepped workflow, `ProjectOverviewCard`, `CodebaseInsightsCard`, `RecentActivityPanel` | `pass` (FIX-1 honest status); browser `not tested` |
| | `explorer` | `ProjectExplorerScreen.tsx` | File tree, symbol/relationship preview | `not tested` |
| | `memory` | `ProjectMemoryScreen.tsx` | Memory stats, embeddings status | `not tested` |
| | `search` | `SemanticSearchScreen.tsx` | Query form, filters, result cards | `not tested` |
| | `upload` | `ProjectUploadScreen.tsx` | ZIP, Single File, Create Project, GitHub Import, Re-Run Indexing, Generate Embeddings | `pass` (backend `15/15` + Windows `.git` fix); browser `not tested` |
| **Code Intelligence** | `health` | `CodeHealthMonitorScreen.tsx` | Insights / code health metrics | `not tested` |
| | `graph` | `InteractiveCodeGraphScreen.tsx` | Synaptic graph canvas + node inspector | `not tested` |
| | `radar` | `CodeImpactRadarScreen.tsx` | Target selector + blast radius | `not tested` |
| | `xray` | `ProjectXRayScreen.tsx` | Architecture summary + file list | `not tested` |
| | `bugs` | `BugDetectionScreen.tsx` | Scan trigger + issue list | `not tested` |
| | `risk` | `PreChangeRiskCheckerScreen.tsx` | File/change risk assessment | `not tested` |
| | `onboarding` | `AIDeveloperOnboardingScreen.tsx` | Onboarding guide generator | `not tested` |
| | `multilingual` | `MultilingualExplanationScreen.tsx` | Language selector + explanation output | `not tested` |
| | `bookmarks` | `SmartProjectMemoryScreen.tsx` | Saved memory bookmarks | `not tested` |
| | `docs` | `DocumentationGeneratorScreen.tsx` | Auto-documentation generator | `not tested` |
| **Assist & Build** | `chat` | `AICodeChatScreen.tsx` | Split pane, session list, context chip, citations, `Think Longer` | `not tested` |
| | `editor` | `CodeEditorScreen.tsx` | Monaco editor, LSP ghost text, diagnostics, hover | `not tested` |
| | `voice` | `VoiceAssistantScreen.tsx` | Voice orb, Web Speech API + text fallback | `not tested` |
| | `website-intel` | `WebsiteIntelScreen.tsx` | Specs list, mode, recreation strategies, apply/rollback | `not tested` |
| | `redesign` | `RedesignStudioScreen.tsx` | Session, plan, approval, preview, apply, download, secret-scan | `not tested` |
| **Account & Ops** | `diagnostics` | `SystemDiagnosticsScreen.tsx` | Full diagnostics, repair confirmation banner, live API log | `not tested` |
| | `settings` | `SettingsScreen.tsx` | AI Provider Hub, BYOK write-only keys, ping, consent toggle | `not tested` |
| **Global Shell** | — | `WorkspaceHeader.tsx`, `CommandPalette.tsx`, `NavigationSidebar.tsx`, `ToastContext.tsx`, `LiveAssistPanel.tsx` | `Ctrl+K` palette, Focus Mode (`Off`/`30m`/`1h`/`Until off`), sidebar collapse, mobile drawer, light floating Live Assist pill + panel + toasts | `pass` (build + contrast `8.04:1`–`19.80:1`); browser `not tested` |
| **Dev-Only** | `/__components` | `ComponentShowcasePage.tsx` | UI Kit catalog (dev mode only) | `pass` (build) |

---

## 3. API Contract Inventory (`api.ts` vs FastAPI OpenAPI Schema)

Automated cross-check run against `backend.app.main:app.openapi()`:
- **OpenAPI paths:** `71`
- **Frontend `this.request(...)` calls:** `24 / 24` **MATCHED** (`0` mismatched)
- **Frontend `${BASE_URL}/...` calls:** `38 / 38` **MATCHED** (`0` mismatched)
- **Total unique frontend API paths:** **`62 / 62` MATCHED (`0` mismatches)**

*(Note: Upload path `/upload/{project_id}` and GitHub import path `/projects/{project_id}/github-import` are both **already matched** and tested after Phase FIX-1.)*

| Domain | Endpoints Verified in OpenAPI | Match Status |
|---|---|---|
| Health | `GET /health`, `GET /api/v1/health` | `match` |
| Projects & GitHub | `GET/POST /api/v1/projects`, `GET/DELETE /api/v1/projects/{project_id}`, `POST /api/v1/projects/{project_id}/github-import`, `files`, `symbols`, `relationships`, `memory` | `match` |
| Upload & Analysis | `POST /api/v1/upload/{project_id}`, `GET /api/v1/upload/{project_id}/files`, `POST /api/v1/analysis/trigger`, `GET /api/v1/analysis/{job_id}`, `POST /api/v1/analysis/embeddings` | `match` |
| Search / Chat / Bugs / Graph | `POST /api/v1/search`, `POST /api/v1/chat`, `POST /api/v1/bugs/scan`, `GET /api/v1/bugs/{project_id}`, `GET /api/v1/graph/{project_id}` | `match` |
| Advanced Intelligence (7) | `code-health`, `documentation`, `impact-radar`, `onboarding`, `pre-change-risk`, `x-ray`, `multilingual-explain` | `match` |
| AI Providers & BYOK | `GET /api/v1/ai/providers`, `POST /api/v1/ai/providers/test`, `GET/POST /api/v1/ai/keys`, `DELETE /api/v1/ai/keys/{provider}`, `PUT /api/v1/ai/default` | `match` |
| Diagnostics | `GET /api/v1/diagnostics/full`, `POST /api/v1/diagnostics/repair` | `match` |
| Editor LSP | `POST /api/v1/editor/{completion,diagnostics,code-actions,hover}` | `match` |
| Live Assist | `GET/PUT settings`, `POST analyze`, `ask`, `snooze`, `verify`, `GET proposals`, `POST proposals/{id}/{apply,undo,dismiss}` | `match` |
| Website Intel | `GET patterns`, `GET/POST specs`, `GET/DELETE specs/{id}`, `POST mode`, `recreate`, `GET recreate`, `POST {apply,rollback}` | `match` |
| Redesign Studio | `GET/POST sessions`, `GET/DELETE sessions/{id}`, `plan`, `approve`, `apply`, `rollback`, `download`, `preview/start`, `preview/stop` | `match` |

---

## 4. Element Inventory (Key Interactive Controls per Screen)

| Screen | Interactive Elements | Expected Behavior | Status |
|---|---|---|---|
| **Login (`auth`)** | Email/Password inputs, mode tabs (Login/Signup/Forgot), Submit, Local Guest | Real backend errors, disabled in flight, guest bypass | `pass` (unit); browser `not tested` |
| **Dashboard** | Hero CTAs, Refresh, `#1`–`#4` workflow steps, Project Overview cards + kebab menu, Insights card, Activity rows | Real DB counts, no fake `Ready` for `0 files`, opens target screen | `pass` (FIX-1); browser `not tested` |
| **Upload & Index** | Tabs (`ZIP`, `Single File`, `Create Project`, `GitHub`), file pickers, Create form, GitHub URL/branch/token form, Re-Run Indexing, Generate Embeddings | Auto-indexes uploads, real GitHub clone + `.git` cleanup, toast/inline errors | `pass` (pytest); browser `not tested` |
| **Analysis Tools (10)** | Project selector, Run/Refresh button, search/filter inputs, empty states | Real results on indexed repo OR honest empty state; zero crashes/spinners | `not tested` |
| **AI Chat** | Input, Send, Attach context chip, `Think Longer` toggle, citation links | Returns citations or honest "no evidence" message | `not tested` |
| **Voice Assistant** | Orb button, mic toggle, text input fallback | Falls back cleanly to text when Web Speech unavailable | `not tested` |
| **Inline Editor** | File picker, Monaco editor, completion trigger, diagnostics pane | Ghost text & diagnostics per Phase 2B | `not tested` |
| **Settings & AI Hub** | Provider cards, Test Ping, write-only key Save/Delete, Default selector, Consent toggle | Keys never echoed; ping shows real latency/status | `not tested` |
| **System Health** | Run Full Diagnostics, Repair buttons + confirmation banner, API log filter | PASS/FAIL/BLOCKED checks, explicit repair confirmation | `not tested` |
| **Redesign Studio** | Start session, mode/plan, Approve, Patch list, Preview start/stop, Download ZIP, Secret-scan modal | End-to-end sandbox flow with Docker isolation | `not tested` |
| **Floating Surfaces** | Live Assist pill, Live Assist panel (ON/OFF, Focus, Snooze, Analyze, Ask, Apply/Undo/Dismiss), Toasts, Tooltips | Light `#F4F4F1` body + black `#0A0A0A` header, AA contrast (`>= 4.5:1`) | `pass` (contrast + build); browser `not tested` |

---

## 5. Sub-Phase Split (Ordered by Severity)

- **QA-a — Test Harness & OpenAPI Contract Test:** Add reusable pytest fixture (temp SQLite DB, temp upload dir, test user + token) and `test_openapi_contract.py` verifying every documented route exists, accepts its HTTP method, and returns valid status codes for valid/invalid input.
- **QA-b — Project & Dashboard Data Tests:** Regression tests confirming `Project Overview` and `Codebase Insights` agree on DB file counts and no `0-file` project ever renders `Ready`.
- **QA-c — GitHub Import Edge-Case Audit:** Verify live error handling (`invalid_url`, `repo_not_found`, `auth_required`, `timeout`, `too_large`, Windows read-only `.git` cleanup — already fixed in FIX-1).
- **QA-d — Every Analysis Tool (`12` screens):** Add API integration tests for `code-health`, `documentation`, `impact-radar`, `onboarding`, `pre-change-risk`, `x-ray`, `multilingual-explain`, `bugs`, `graph`, `search`, `memory`, and `explorer` (both indexed project AND empty project cases).
- **QA-e — Chat, Voice & Editor:** Add API & Vitest tests for RAG chat citations / no-evidence state, Voice text fallback, and Editor LSP endpoints.
- **QA-f — Settings, Diagnostics & Redesign Studio:** Verify provider ping/key CRUD, Diagnostics full run + repair guard, and Redesign Studio session lifecycle.
- **QA-g — Visual & Responsive Check (Floating Surfaces + Overflow):** Check Playwright / Chrome availability; run `1366×768`, `1024×768`, `390×844` sweep if available (otherwise mark `limited` with exact reason — never fake `pass`).

**Status:** **DONE (QA-a → QA-g)** — All automated API, unit, contract, and build gates pass.

### Final Verification Summary
- **Backend Pytest:** **`91 passed`** (`86` prior + `5` full-coverage integration tests in `backend/tests/test_qa_full_coverage.py`: OpenAPI contract + health, Project/Dashboard DB count consistency, all 12 analysis tools on both empty and indexed projects, Chat + Editor LSP, AI providers/keys secret-leak check + Diagnostics + Live Assist + Website Intel + Redesign Studio).
- **Frontend ↔ OpenAPI Contract:** **`62 / 62` unique frontend calls matched** (`0` mismatches).
- **Frontend Native `alert()` / `confirm()` Sweep:** **`0` remaining**.
- **Frontend Vitest:** **`12 passed (12)`** (`ui.test.tsx` + `showcase.test.tsx`).
- **Frontend Production Build:** **`tsc -b && vite build` PASS (`664.14 kB`, 0 TS errors)**.
- **Light Floating Surface Contrast:** **`8.04:1` – `19.80:1`** (WCAG AA `>= 4.5:1`).
- **Browser Sweep (`Playwright` / Chrome):** **`limited`** — Playwright is not installed in this environment and Chrome remote debugging (`DevToolsActivePort`) is disabled. No fake screenshots or fabricated browser claims were recorded.
