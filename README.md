# Codebase Memory AI

> **"Your Entire Codebase, Understood by AI."**

> **Latest Release (Phases 0–8):** Added Model-Independent BYOK AI Gateway (Gemini → Groq → fallback), Trust & Verification Layer, Live Assist side panel, Inline Code Editor (Monaco + LSP + VS Code extension `editor-extension/`), Website Intelligence (Manifest V3 `browser-extension/` + 5 original patterns + 3 strategies), Project-Aware Generation, Focus Mode notification tiers, and **Project Redesign Studio** (`/preview/{session_id}/`, secret-scanned zip export, hash-guarded Apply). Docs: [`docs/LIVE_ASSIST_AND_WEBSITE_INTEL.md`](docs/LIVE_ASSIST_AND_WEBSITE_INTEL.md) · [`docs/REDESIGN_STUDIO.md`](docs/REDESIGN_STUDIO.md) · [`docs/BUILD_PROGRESS.md`](docs/BUILD_PROGRESS.md).

**Codebase Memory AI** is a full-stack AI developer intelligence platform that ingests software repositories, parses multi-language source code into Abstract Syntax Trees (ASTs) using Tree-sitter, stores persistent code symbols/relationships/embeddings, answers codebase questions via **source-grounded Retrieval-Augmented Generation (RAG)** with exact file-and-line citations, detects security/static bugs, visualizes interactive dependency graphs, generates documentation, and provides an in-app diagnostics and repair hub.

---

## Table of Contents

- [Key Highlights & Current Status](#key-highlights--current-status)
- [Tech Stack (Verified Versions)](#tech-stack-verified-versions)
- [Complete Project Structure](#complete-project-structure)
- [All Application Screens & Routes (19 Workspace Views + Auth)](#all-application-screens--routes-19-workspace-views--auth)
- [Backend Architecture](#backend-architecture)
  - [Database Schema (7 ORM Tables)](#database-schema-7-orm-tables)
  - [Multi-Language Tree-sitter Parser (7 Languages)](#multi-language-tree-sitter-parser-7-languages)
  - [RAG & Hybrid Search Pipeline](#rag--hybrid-search-pipeline)
  - [Supported AI & Embedding Providers](#supported-ai--embedding-providers)
  - [Static Bug Detection Engine](#static-bug-detection-engine)
  - [Security & Privacy Controls](#security--privacy-controls)
- [Frontend Architecture & UX Systems](#frontend-architecture--ux-systems)
- [Environment Configuration](#environment-configuration)
- [Getting Started (Setup & Run)](#getting-started-setup--run)
- [Complete API Reference (`/api/v1`)](#complete-api-reference-apiv1)
- [Testing & Verification](#testing--verification)
- [Documentation & Scripts Index](#documentation--scripts-index)
- [Known Limitations & Honest Notes](#known-limitations--honest-notes)
- [Roadmap](#roadmap)

---

## Key Highlights & Current Status

- **Full-Stack Working Platform:** Modular **FastAPI** backend (`backend/app/`) paired with a dark cyber-neon **React + TypeScript + Vite** frontend (`frontend/src/`).
- **Honest Persisted Data Only:** Hardcoded demo numbers (`90/100`, `983,421 Events`, `14,872 Blocked`, `24 / 100 Credits`, `ChatGPT 5`, upsell banners, fake user profiles) have been removed. Sample repositories (e.g., `Codebase Memory Core Architecture`) are explicitly labeled **`Sample Project` / `[Sample]`**, separate from user-uploaded repositories (e.g., `LifeSync-AI`).
- **Real Repository Verified (`LifeSync-AI.zip`):** Safely extracted (excluding `node_modules/` and `.env`), indexed (**8 source files**, **26 AST symbols**, **65 relationships**), embedded (**78 × 1536d vectors**), and queried end-to-end with verified file-and-line citations.
- **Global Scroll & Layout Fixed:** Independent scrolling sidebar, `min-h-0` flex containers across all routes, zero horizontal overflow, clean dark thin scrollbars, and consistent bottom padding (`pb-16`).
- **Native Popups Eliminated:** All browser `alert()` / `confirm()` popups have been replaced with a dark-theme **`ToastContext`** notification system (`#1C1E20` surface, `#80E6AE` mint accent, 3s auto-dismiss), a **removable AST Index Context chip** inside AI Chat, and an explicit in-app confirmation banner for diagnostic repairs.
- **Automated Verification:** **41/41 backend pytest tests passing** across 13 test modules, **`tsc -b && vite build`** passing cleanly with 0 errors, and all 19 workspace routes verified in headless Chrome (`0` console exceptions).

---

## Tech Stack (Verified Versions)

### Backend (`backend/requirements.txt`)
| Layer | Package / Tool | Version |
|---|---|---|
| **Runtime** | Python | `3.13` |
| **Web Framework** | FastAPI | `0.165.0` |
| **ASGI Server** | Uvicorn (`standard`) | `0.55.0` |
| **Validation / Settings** | Pydantic / Pydantic Settings | `2.14.4` / `2.16.3` |
| **Uploads / Env** | `python-multipart` / `python-dotenv` | `0.0.34` / `1.2.4` |
| **ORM & Migrations** | SQLAlchemy / Alembic / Greenlet | `2.1.9` / `1.20.1` / `3.5.6` |
| **Databases / Vectors** | PostgreSQL (`asyncpg`) + `pgvector` / SQLite (`aiosqlite`) fallback | `0.32.0` / `0.5.1` / `0.22.1` |
| **AST Parsing** | `tree-sitter` | `0.27.0` |
| **Language Grammars** | `python` (`0.25.0`), `javascript` (`0.25.0`), `typescript` (`0.23.2`), `java` (`0.23.5`), `c` (`0.24.2`), `cpp` (`0.23.4`), `sql` (`0.3.13`) | Pinned |
| **HTTP Client / Tests** | `httpx` / `pytest` | `0.29.0` / `9.2.0` |

### Frontend (`frontend/package.json`)
| Layer | Package / Tool | Version |
|---|---|---|
| **UI Library** | React / React DOM | `18.3.1` |
| **Language** | TypeScript | `~5.6.2` |
| **Build Tool** | Vite (`@vitejs/plugin-react`) | `5.4.10` (`5.4.21` installed) |
| **Styling** | Tailwind CSS / PostCSS / Autoprefixer | `3.4.15` / `8.4.49` / `10.4.20` |
| **Animations** | Framer Motion | `11.11.17` |
| **3D Graphics** | Three.js (`@types/three`) | `0.187.0` |
| **Icons & Utilities** | `lucide-react` / `clsx` / `tailwind-merge` | `0.460.0` / `2.1.1` / `2.5.4` |
| **Fonts** | Outfit, Plus Jakarta Sans, JetBrains Mono (Google Fonts) | Loaded in `index.html` |

---

## Complete Project Structure

```text
Codebase Memory AI - Project/
├── backend/
│   ├── alembic/
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/
│   │       └── 001_initial_schema.py       # Initial DB schema migration
│   ├── app/
│   │   ├── api/v1/
│   │   │   ├── router.py                   # Aggregates all 12 v1 routers
│   │   │   └── endpoints/
│   │   │       ├── health.py               # GET /api/v1/health
│   │   │       ├── auth.py                 # Register, login, profile, forgot-password
│   │   │       ├── projects.py             # CRUD + files, symbols, relationships, memory
│   │   │       ├── upload.py               # File & archive upload endpoints
│   │   │       ├── analysis.py             # AST indexing trigger, status, embeddings
│   │   │       ├── chat.py                 # Source-grounded RAG chat endpoint
│   │   │       ├── search.py               # Hybrid semantic code search
│   │   │       ├── bug_detection.py        # Static bug scan & reports
│   │   │       ├── code_graph.py           # Dependency graph nodes & edges
│   │   │       ├── advanced.py             # Impact Radar, X-Ray, Onboarding, Health, Multilingual, Risk, Docs
│   │   │       ├── ai_providers.py         # Provider discovery & live ping testing
│   │   │       └── diagnostics.py          # Parallel full diagnostics & safe repairs
│   │   ├── core/
│   │   │   ├── config.py                   # Pydantic Settings & defaults
│   │   │   ├── logging.py                  # Structured logger (httpx/httpcore silenced to WARNING)
│   │   │   ├── exceptions.py               # AppException & global handlers
│   │   │   └── security.py                 # PBKDF2-HMAC-SHA256 & HMAC-SHA256 token auth
│   │   ├── db/
│   │   │   ├── base.py                     # SQLAlchemy Base & hybrid VectorType
│   │   │   ├── session.py                  # Engine, SessionLocal, init_db, close_db (PG->SQLite fallback)
│   │   │   └── health.py                   # Database ping, latency, pgvector probe
│   │   ├── models/
│   │   │   ├── entities/                   # 7 ORM tables (user, project, file, symbol, relationship, job, embedding)
│   │   │   └── schemas/                    # 10 Pydantic v2 schema modules
│   │   ├── parser/
│   │   │   ├── manager.py                  # Language detection & parser singleton
│   │   │   ├── schema.py                   # ParsedFileResult & AST schemas
│   │   │   └── languages/                  # base, python, javascript, typescript, java, c, cpp, sql
│   │   ├── rag/
│   │   │   ├── engine.py                   # RAGEngine orchestrator
│   │   │   ├── prompts.py                  # PromptSanitizer (XML sandboxing, secret redaction, injection guard)
│   │   │   ├── chunking/                   # AST symbol + sliding-window chunker
│   │   │   ├── embeddings/                 # base, factory, mock (1536d deterministic), openai
│   │   │   ├── llm/                        # base, factory, openai, anthropic, gemini, groq, openrouter, ollama, mock
│   │   │   └── retrieval/vector_store.py   # Hybrid vector + regex identifier search
│   │   ├── services/
│   │   │   ├── base.py
│   │   │   ├── indexer.py                  # Safe ZIP extraction, filtering, AST indexing
│   │   │   └── bug_analyzer.py             # StaticBugAnalyzer rules + optional AI explanation
│   │   └── main.py                         # FastAPI factory, CORS, pure-ASGI RequestLoggingMiddleware, lifespan
│   ├── tests/                              # 13 pytest modules (41 tests) + E2E verification scripts
│   ├── alembic.ini
│   ├── .env.example
│   ├── codebase_memory.db                  # Local SQLite database (gitignored)
│   └── requirements.txt
├── frontend/
│   ├── public/                             # Static media (anime_walk.mp4)
│   ├── src/
│   │   ├── components/
│   │   │   ├── auth/                       # SinglePageLogin (active) + legacy Lamp/Futuristic auth components
│   │   │   ├── bookmarks/                  # SmartProjectMemoryScreen
│   │   │   ├── bugs/                       # BugDetectionScreen
│   │   │   ├── character/                  # ThreeAnimeCharacter (active w/ SVG fallback) + AnimeBoyWalking/Atmosphere
│   │   │   ├── chat/                       # AICodeChatScreen (RAG workspace + toast + context chip)
│   │   │   ├── dashboard/                  # MainDashboard, Header, MetricCards, AI Card, Aegis, Overview, Insights, Activity
│   │   │   ├── diagnostics/                # SystemDiagnosticsScreen (checks, repairs w/ confirmation, live API log)
│   │   │   ├── docs/                       # DocumentationGeneratorScreen
│   │   │   ├── explorer/                   # ProjectExplorerScreen
│   │   │   ├── graph/                      # InteractiveCodeGraphScreen (Synaptic Chord canvas + Tree view)
│   │   │   ├── health/                     # CodeHealthMonitorScreen
│   │   │   ├── lamp/                       # Legacy interactive brass lamp scene components
│   │   │   ├── layout/                     # NavigationSidebar (collapsible, independently scrollable)
│   │   │   ├── memory/                     # ProjectMemoryScreen
│   │   │   ├── multilingual/               # MultilingualExplanationScreen (English & Telugu)
│   │   │   ├── onboarding/                 # AIDeveloperOnboardingScreen
│   │   │   ├── radar/                      # CodeImpactRadarScreen
│   │   │   ├── risk/                       # PreChangeRiskCheckerScreen
│   │   │   ├── search/                     # SemanticSearchScreen
│   │   │   ├── sellution/                  # Legacy unrouted prototype dashboard components
│   │   │   ├── settings/                   # SettingsScreen (AI Provider Hub + profile + consent)
│   │   │   ├── ui/                         # Button, Input, SkipButton
│   │   │   ├── upload/                     # ProjectUploadScreen (ZIP, file, create project, GitHub stub)
│   │   │   ├── voice/                      # VoiceAssistantScreen (Web Speech API + text fallback)
│   │   │   └── xray/                       # ProjectXRayScreen
│   │   ├── context/
│   │   │   ├── AppContext.tsx              # Auth state, projects, selected project, activeScreen, health
│   │   │   ├── ToastContext.tsx            # Dark-theme auto-dismiss toast notifications
│   │   │   └── LampContext.tsx             # Lighting mood state (legacy lamp auth screen)
│   │   ├── services/api.ts                 # Typed HTTP client, Bearer token injection, 100-entry live network log
│   │   ├── types/                          # api.ts, auth.ts
│   │   ├── App.tsx                         # Root layout shell & screen router
│   │   ├── index.css                       # Tailwind layers, glass utilities, dark scrollbars, reduced motion
│   │   └── main.tsx                        # React entrypoint
│   ├── index.html
│   ├── package.json
│   ├── README.md                           # Dedicated frontend documentation
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   └── vite.config.ts
├── docs/                                   # 14 architecture, research, security, and audit reports
├── scripts/                                # Helper & API verification scripts
├── uploads/                                # Uploaded repository storage (gitignored)
├── codebase_memory.db                      # Root SQLite database file (gitignored)
├── .gitignore
└── README.md
```

---

## All Application Screens & Routes (19 Workspace Views + Auth)

Navigation is managed via `activeScreen` in `AppContext.tsx` and rendered inside the collapsible `NavigationSidebar.tsx`:

### Authentication Entry
| Screen ID | Component | Description |
|---|---|---|
| `auth` | `SinglePageLogin.tsx` | Full-screen dark login/signup/forgot-password portal with Three.js `ThreeAnimeCharacter` walking animation (plus non-WebGL SVG fallback & `prefers-reduced-motion` toggle), password strength meter, real backend auth errors, and **Continue as Local Guest** bypass for offline development. |

### Primary Sidebar Navigation (10 Views)
| Screen ID | Label | Component | Description |
|---|---|---|---|
| `dashboard` | Dashboard | `MainDashboard.tsx` | Personalized header, 4 real KPI cards (`Total Projects`, `Code Memories`, `Extracted Symbols`, `RAG Grounding`), hero AI Assistant card, Aegis Code Health section (dynamic AST gauge, topology globe, real per-file LOC chart, live DB latency), Project Overview (with `[Sample Project]` / `[User Repository]` badges), Codebase Insights SVG donut chart, and Recent Activity feed. |
| `explorer` | Projects | `ProjectExplorerScreen.tsx` | Browse indexed files, filter by language/name, and inspect extracted AST symbols, signatures, parameters, and outbound/inbound relationships. |
| `memory` | Code Memory | `ProjectMemoryScreen.tsx` | Live status of indexed files, symbols, relationships, vector embedding counts/dimensions, active DB engine (`sqlite` vs `pgvector`), and project isolation state. |
| `chat` | AI Assistant (`RAG`) | `AICodeChatScreen.tsx` | Split-pane RAG workspace with session history, `Think Longer` toggle, real Grounded Context Files list, LLM engine selector, **removable AST Index Context chip** (paperclip toggle), toast notifications, prompt chips, and source citations with file + line ranges. |
| `voice` | Voice Assistant (`AEGIS`) | `VoiceAssistantScreen.tsx` | Dark vocal orb (`idle`, `listening`, `processing`, `thinking`, `speaking`, `error`), browser Web Speech API (`SpeechRecognition` / `speechSynthesis`), voice & mute controls, waveform canvas, quick command chips, transcript feed, and text fallback (with toast warnings if mic API is unsupported). |
| `docs` | Documentation (`AUTO`) | `DocumentationGeneratorScreen.tsx` | Generates Markdown documentation (`full`, `overview`, `functions`) directly from indexed AST data with copy and `.md` export. |
| `search` | Search | `SemanticSearchScreen.tsx` | Natural-language semantic code search with optional file filter, configurable `top_k`, similarity score badges, and syntax snippet blocks. |
| `health` | Insights | `CodeHealthMonitorScreen.tsx` | Deterministic maintainability index (0–100), complex/high-span functions (`>25` lines), duplicate symbols, architecture recommendations, and honest `coverage_available: false` state when no coverage report is uploaded. |
| `diagnostics` | System Health (`DIAG`) | `SystemDiagnosticsScreen.tsx` | In-app health hub running parallel checks (storage, DB latency, project index, 1536d vectors, mock engine, Ollama, cloud LLM reachability, JWT HMAC-SHA256), safe self-healing repairs guarded by an explicit **`Confirm Repair Action`** banner, and live API traffic/error inspector (last 100 calls). |
| `settings` | Settings & Hub | `SettingsScreen.tsx` | Live AI Provider Hub listing all 7 providers with categories, free-tier limits, config status, docs links, and live **Test Ping** latency checks; embedding engine selector; explicit external AI consent toggle; developer profile. |

### Code Intelligence Tools (9 Expandable Views)
| Screen ID | Label | Component | Description |
|---|---|---|---|
| `upload` | Upload & Index | `ProjectUploadScreen.tsx` | Create projects, upload `.zip` archives or single source files, trigger AST indexing, generate embeddings, and view GitHub URL placeholder tab. |
| `graph` | Synaptic Graph | `InteractiveCodeGraphScreen.tsx` | Dual-mode dependency graph: glowing **Synaptic Chord** radial canvas and zoomable **Hierarchical Tree**, with node inspector and relationship edges backed by `/api/v1/graph/{project_id}`. |
| `radar` | Impact Radar | `CodeImpactRadarScreen.tsx` | Computes downstream blast radius (`low`/`medium`/`high`), direct callers, and call paths for any selected symbol or file. |
| `xray` | Project X-Ray | `ProjectXRayScreen.tsx` | Multi-tier architectural topology separating Frontend, Backend APIs, Database & Storage, and Core Modules with zoom controls, layer search, and file inspector. |
| `bugs` | Bug Detection | `BugDetectionScreen.tsx` | Triggers static AST/regex security scans with severity filters (`critical`, `high`, `medium`, `low`), exact file/line locations, and suggested remediations (zero source mutation). |
| `risk` | Risk Checker | `PreChangeRiskCheckerScreen.tsx` | Evaluates risk level, affected downstream files, risk factors, and suggested verification steps before editing a symbol or file. |
| `onboarding` | AI Onboarding | `AIDeveloperOnboardingScreen.tsx` | Generates `Beginner` or `Senior Architect` onboarding guides with identified entry points and trackable learning steps. |
| `multilingual` | Multilingual (తెలుగు) | `MultilingualExplanationScreen.tsx` | Generates code explanations in **English** or **Telugu (`తెలుగు`)** at `beginner`, `intermediate`, or `expert` depth while preserving exact code syntax/identifiers, with bookmarking support. |
| `bookmarks` | Smart Memory | `SmartProjectMemoryScreen.tsx` | Project-scoped `localStorage` bookmarks for saving, searching, filtering, and deleting key explanations and architectural notes. |

---

## Backend Architecture

### Database Schema (7 ORM Tables)
Defined under `backend/app/models/entities/` and managed via SQLAlchemy 2.1 + Alembic (`backend/alembic/versions/001_initial_schema.py`):

| Table | Entity File | Purpose |
|---|---|---|
| `users` | `user.py` | Registered user accounts with salted PBKDF2-HMAC-SHA256 password hashes |
| `projects` | `project.py` | Project metadata, optional `owner_id` FK, status, timestamps (cascade delete) |
| `files` | `file.py` | Indexed source files (`path`, `filename`, `extension`, `language`, `size_bytes`, `line_count`, SHA-256 hash) |
| `code_symbols` | `symbol.py` | Extracted AST symbols (`name`, `kind`, `signature`, `parameters`, `return_type`, `docstring`, line/col spans) |
| `code_relationships` | `relationship.py` | Directed code relationships (`calls`, `imports`, `inherits`, `defines`, `references`) |
| `analysis_jobs` | `job.py` | Indexing job status, counters (`total_files`, `files_processed`, `symbols_extracted`, `relationships_extracted`), timestamps |
| `embeddings` | `embedding.py` | Code chunks + `VectorType(1536)` — native `pgvector` on PostgreSQL, JSON text fallback on SQLite |

### Multi-Language Tree-sitter Parser (7 Languages)
Managed by `backend/app/parser/manager.py`:

| Language | Supported Extensions |
|---|---|
| **Python** | `.py` |
| **JavaScript** | `.js`, `.mjs`, `.cjs`, `.jsx` |
| **TypeScript / TSX** | `.ts`, `.tsx` |
| **Java** | `.java` |
| **C** | `.c`, `.h` |
| **C++** | `.cpp`, `.cc`, `.cxx`, `.hpp`, `.hh` |
| **SQL** | `.sql` |

### RAG & Hybrid Search Pipeline
1. **AST-Aware Chunking (`backend/app/rag/chunking/chunker.py`):** Chunks around extracted AST symbol spans first, then covers remaining top-level code with sliding windows (`CHUNK_SIZE_LINES=60`, `CHUNK_OVERLAP_LINES=15`).
2. **Project-Scoped Hybrid Retrieval (`backend/app/rag/retrieval/vector_store.py`):**
   - Strictly filtered by `Embedding.project_id == project_id`.
   - Score = `0.45 × cosine_similarity` + `0.55 × regex_identifier_lexical_overlap` + symbol match boost (`+0.35`) + filename match boost (`+0.20`).
   - Automatically downweights lockfiles (`package-lock.json`, `yarn.lock`) by `0.25×` unless `"lock"` is in the query.
3. **Hardened Context Assembly (`backend/app/rag/prompts.py`):** Redacts secret patterns (`bearer`, `api_key`, `password`, `secret`), disarms prompt-injection phrases, and wraps untrusted code inside `<untrusted_codebase_context>` XML tags.
4. **Grounded Generation (`backend/app/rag/engine.py`):** Routes to the selected LLM provider, enforces `REQUIRE_EXTERNAL_AI_CONSENT`, handles unconfigured keys honestly by returning retrieved evidence without hallucination, and attaches exact `SourceCitation` objects (`file_path`, `start_line`, `end_line`, `snippet`).

### Supported AI & Embedding Providers
| Provider ID | Category | Default Model / Config | Notes |
|---|---|---|---|
| `groq` | Free Tier | `GROQ_MODEL` (auto-fallback: `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`, `llama-3.1-8b-instant`) | Live RAG completion verified via `openai/gpt-oss-120b` |
| `gemini` | Free Tier | `gemini-2.5-flash` (`x-goog-api-key` header) | `/models` probe works; see [Known Limitations](#known-limitations--honest-notes) |
| `openrouter` | Free Tier | `meta-llama/llama-3.3-70b-instruct:free` | Requires `OPENROUTER_API_KEY` |
| `ollama` | Self-Hosted (Local) | `qwen2.5-coder:7b` at `http://localhost:11434` | 100% offline/private when Ollama daemon is running |
| `openai` | Commercial | `gpt-4o-mini` / `text-embedding-3-small` | LLM & 1536d embeddings |
| `anthropic` | Commercial | `claude-3-5-sonnet-20241022` | Requires `ANTHROPIC_API_KEY` |
| `mock` | Local Offline | `deterministic-code-mock-v1` / SHA-256 1536d vector mock | Zero network egress; default embedding engine for offline dev & CI |

*(Note: `MISTRAL_API_KEY` and `MISTRAL_MODEL` placeholders also exist in `config.py`, though no Mistral LLM adapter is registered in `llm/factory.py` yet.)*

### Static Bug Detection Engine
Defined in `backend/app/services/bug_analyzer.py` (never mutates user source files):
- `SEC-001` (**Critical**): Hardcoded secret, API key, token, or password assignment.
- `SEC-002` (**High**): Potential SQL injection via dynamic string interpolation (`f"..."`, `.format`, `+`).
- `SEC-003` (**High**): Dangerous dynamic execution (`eval(`, `exec(`).
- `CODE-001` (**Medium**): Bare `except:` clause swallowing system exceptions.

### Security & Privacy Controls
- **Authentication:** Salted PBKDF2-HMAC-SHA256 (`100,000` iterations) password hashing and HMAC-SHA256 signed tokens (`SECRET_KEY`, 30-day default expiry).
- **Safe Archive Extraction (`indexer.py`):** Blocks Zip-Slip path traversal (`..`, absolute paths, root escape), enforces `MAX_ARCHIVE_SIZE_MB` (`100 MB`) and `MAX_INDEXABLE_FILE_SIZE_KB` (`2048 KB`), never executes uploaded code, and ignores `.git`, `node_modules`, `.venv`, `.env`, `__pycache__`, `dist`, `build`, binaries, images, and media.
- **Zero Secret Leakage:** API keys stay strictly in `backend/.env`; Gemini uses `x-goog-api-key` header instead of URL query strings; `httpx` and `httpcore` loggers are clamped to `WARNING`.
- **External AI Consent Gate:** `REQUIRE_EXTERNAL_AI_CONSENT=True` by default.
- **Safe Repairs:** Diagnostic repair buttons always require explicit UI confirmation before modifying DB state.

---

## Frontend Architecture & UX Systems

- **State Management:**
  - `AppContext.tsx`: Holds authenticated user (`codebase_memory_user` / `codebase_memory_token` in `localStorage`), `activeScreen`, `projects`, `selectedProject` (automatically prefers user repositories over seeded sample projects), and `systemHealth`.
  - `ToastContext.tsx`: App-wide dark-theme toast queue (`success`, `info`, `warning`, `error`) styled with `#1C1E20` surface and `#80E6AE` mint accent, auto-dismissing after 3 seconds.
- **Centralized API Client (`frontend/src/services/api.ts`):** Uses `VITE_API_URL` (default `http://127.0.0.1:8000/api/v1`), auto-injects `Authorization: Bearer <token>`, and records the last 100 requests (method, endpoint, HTTP status, latency ms, errors) into the Diagnostics Live Network Traffic log.
- **Global Scroll & Layout System:** `html, body, #root` at `height: 100%` with dark thin scrollbars (`index.css`); outer `flex h-screen w-full overflow-hidden` shell with independently scrollable `NavigationSidebar` and `flex-1 min-h-0 overflow-y-auto pb-16` main area (`App.tsx`); isolated full-height flex panes for AI Chat.
- **Accessibility & Resilience:** `prefers-reduced-motion` support across CSS and `SinglePageLogin`, WebGL failure fallback SVG inside `ThreeAnimeCharacter`, keyboard shortcut `Enter` submit in chat, and `Ctrl + K` visual hint in header search.
- **Preserved Legacy Components (Not Routed in Main Shell):** `components/lamp/*`, `components/auth/LoginSignupScreen.tsx`, `components/auth/FuturisticAuthCard.tsx`, and `components/sellution/*` remain in the repo for reference.

---

## Environment Configuration

Copy `backend/.env.example` to `backend/.env` (never commit `.env` files — ignored by `.gitignore`):

| Variable | Default (`config.py`) | Description |
|---|---|---|
| `PROJECT_NAME` / `VERSION` | `"Codebase Memory AI"` / `"0.2.0"` | App metadata (`backend/.env.example` currently lists `"0.1.0"`) |
| `ENVIRONMENT` / `DEBUG` | `"development"` / `True` | Runtime environment & debug logging |
| `HOST` / `PORT` | `"0.0.0.0"` / `8000` | Uvicorn bind address |
| `CORS_ORIGINS` | `localhost:5173`, `127.0.0.1:5173`, `localhost:3000`, `127.0.0.1:3000` | Allowed frontend origins |
| `DATABASE_URL` | `sqlite+aiosqlite:///./codebase_memory.db` | PostgreSQL (`postgresql+asyncpg://...`) or SQLite URL |
| `FALLBACK_TO_SQLITE_IF_PG_UNAVAILABLE` | `True` | Auto-fallback to SQLite if Postgres is unavailable |
| `UPLOAD_DIR` | `backend/uploads` | Uploaded file/archive directory |
| `MAX_FILE_SIZE_MB` / `MAX_ARCHIVE_SIZE_MB` | `50` / `100` | Upload safety caps |
| `EMBEDDING_DIMENSIONS` | `1536` | Vector dimension across store & models |
| `DEFAULT_LLM_PROVIDER` | `"openai"` | Default LLM (`groq`, `gemini`, `openrouter`, `ollama`, `openai`, `anthropic`, `mock`) |
| `DEFAULT_EMBEDDING_PROVIDER` | `"mock"` | Default embedding engine (`mock` or `openai`) |
| `GROQ_API_KEY` / `GROQ_MODEL` | `None` / `"llama-3.3-70b-versatile"` | Groq credentials & model (auto-fallbacks enabled) |
| `GEMINI_API_KEY` | `None` | Google Gemini API key |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | `None` / `"meta-llama/llama-3.3-70b-instruct:free"` | OpenRouter credentials & model |
| `OPENAI_API_KEY` / `LLM_MODEL` / `EMBEDDING_MODEL` | `None` / `"gpt-4o-mini"` / `"text-embedding-3-small"` | OpenAI credentials & models |
| `ANTHROPIC_API_KEY` | `None` | Anthropic Claude API key |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | `"http://localhost:11434"` / `"qwen2.5-coder:7b"` | Local Ollama endpoint & model |
| `SECRET_KEY` | Default dev string (`security.py`) | **Override in production** for HMAC token signing |
| `REQUIRE_EXTERNAL_AI_CONSENT` | `True` | Privacy gate before sending code to external LLMs |
| `CHUNK_SIZE_LINES` / `CHUNK_OVERLAP_LINES` | `60` / `15` | RAG sliding-window parameters |
| `MAX_RETRIEVAL_CHUNKS` / `SIMILARITY_THRESHOLD` | `5` / `0.2` | Retrieval count & threshold |
| `VITE_API_URL` *(frontend)* | `http://127.0.0.1:8000/api/v1` | Optional override for frontend API base URL |

---

## Getting Started (Setup & Run)

### Prerequisites
- **Python 3.13+**
- **Node.js 20+** and **npm**
- *(Optional)* PostgreSQL with `pgvector` extension, or **Ollama** for local offline LLM inference

### 1. Backend Setup (from project root)
```powershell
# Create & activate virtual environment (if not already present)
python -m venv backend/.venv
.\backend\.venv\Scripts\Activate.ps1

# Install pinned dependencies
pip install -r backend/requirements.txt

# Configure environment variables
Copy-Item backend\.env.example backend\.env
```

### 2. Frontend Setup
```powershell
npm install --prefix frontend
```

### 3. Run Both Servers
Open two terminals from the **project root**:

```powershell
# Terminal 1 — FastAPI Backend (http://127.0.0.1:8000)
$env:PYTHONPATH = "."
.\backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload
```

```powershell
# Terminal 2 — Vite Frontend (http://127.0.0.1:5173)
npm run dev --prefix frontend -- --port 5173 --host 127.0.0.1
```

### 4. Interactive URLs
- **Application UI:** http://127.0.0.1:5173/
- **Swagger UI:** http://127.0.0.1:8000/docs
- **ReDoc:** http://127.0.0.1:8000/redoc
- **OpenAPI JSON:** http://127.0.0.1:8000/api/v1/openapi.json

### 5. Database Migrations (Alembic — Optional for PostgreSQL)
SQLite tables are auto-created on server startup via `init_db()`. For Alembic migrations:
```powershell
cd backend
alembic upgrade head
```

---

## Complete API Reference (`/api/v1`)

### Root & Health
| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Root platform metadata and documentation links |
| `GET` | `/health` | Top-level uptime probe |
| `GET` | `/api/v1/health` | Detailed API v1 health + DB latency & `pgvector` status |

### Authentication (`/api/v1/auth`)
| Method | Path | Description |
|---|---|---|
| `POST` | `/auth/register` | Register a new user with PBKDF2-HMAC-SHA256 hashing |
| `POST` | `/auth/login` | Authenticate user and return signed access token |
| `GET` | `/auth/me` | Get authenticated user profile (Bearer token) |
| `POST` | `/auth/forgot-password` | Handle password reset request |

### Projects & Code Memory (`/api/v1/projects`)
| Method | Path | Description |
|---|---|---|
| `GET` | `/projects` | List all registered projects |
| `POST` | `/projects` | Create a new project |
| `GET` | `/projects/{project_id}` | Get project details |
| `DELETE` | `/projects/{project_id}` | Delete project and cascade-delete associated records |
| `GET` | `/projects/{project_id}/files` | Paginated indexed files list |
| `GET` | `/projects/{project_id}/symbols` | Paginated AST symbols list |
| `GET` | `/projects/{project_id}/relationships` | Paginated code relationships list |
| `GET` | `/projects/{project_id}/memory` | Project memory, symbol, edge, and vector counts |

### Uploads, Indexing & Embeddings (`/api/v1/upload`, `/api/v1/analysis`)
| Method | Path | Description |
|---|---|---|
| `POST` | `/upload/{project_id}` | Upload source files or ZIP archives (`multipart/form-data`, field: `files`) |
| `GET` | `/upload/{project_id}/files` | List uploaded files on disk for a project |
| `POST` | `/analysis/trigger` | Run Tree-sitter AST parsing & symbol/relationship extraction |
| `GET` | `/analysis/{job_id}` | Retrieve analysis job status & counts |
| `GET` | `/analysis/{project_id}/status` | Project-level analysis summary |
| `POST` | `/analysis/embeddings` | Generate AST-aware chunks & persist 1536d vectors |

### RAG Chat, Search, Bugs & Code Graph
| Method | Path | Description |
|---|---|---|
| `POST` | `/chat` | Project-scoped RAG Q&A with exact file + line citations |
| `POST` | `/search` | Hybrid vector + lexical semantic code search |
| `POST` | `/bugs/scan` | Trigger static security & bug detection scan |
| `GET` | `/bugs/{project_id}` | Retrieve bug report for a project |
| `GET` | `/graph/{project_id}` | Retrieve dependency graph nodes & edges |

### Advanced Intelligence (`/api/v1/advanced`)
| Method | Path | Description |
|---|---|---|
| `GET` | `/advanced/{project_id}/impact-radar` | Compute blast radius & dependent call paths |
| `GET` | `/advanced/{project_id}/x-ray` | Multi-tier architectural layer classification |
| `GET` | `/advanced/{project_id}/onboarding` | Generate beginner/senior onboarding guide |
| `GET` | `/advanced/{project_id}/code-health` | Compute maintainability score & complex functions |
| `POST` | `/advanced/multilingual-explain` | Explain file/symbol in English or Telugu |
| `GET` | `/advanced/{project_id}/pre-change-risk` | Evaluate pre-change regression risk & checks |
| `GET` | `/advanced/{project_id}/documentation` | Generate Markdown project/API/function documentation |

### AI Providers & System Diagnostics (`/api/v1/ai`, `/api/v1/diagnostics`)
| Method | Path | Description |
|---|---|---|
| `GET` | `/ai/providers` | List all 7 providers, free-tier limits, and config status |
| `POST` | `/ai/providers/test` | Live connectivity & latency ping for a provider |
| `GET` | `/diagnostics/full` | Parallel health check across storage, DB, vectors, AI, and auth |
| `POST` | `/diagnostics/repair` | Safe self-healing actions (`init_tables`, `clean_stale_jobs`, `seed_sample_project`) |

---

## Testing & Verification

### Backend Test Suite (41 Tests Across 13 Modules)
```powershell
$env:PYTHONPATH = "."
.\backend\.venv\Scripts\python.exe -m pytest backend/tests -v
```

| Test Module | Tests | Coverage |
|---|---|---|
| `test_languages.py` | 7 | Python, JS, TS, Java, C, C++, SQL Tree-sitter parsing |
| `test_api_regression.py` | 5 | Health, CRUD, analysis jobs, pagination, compatibility |
| `test_diagnostics.py` | 4 | Full diagnostics + `init_tables`, `clean_stale_jobs`, `seed_sample_project` |
| `test_edge_cases.py` | 4 | Invalid syntax, empty files, unsupported extensions, binary detection |
| `test_security_indexing.py` | 4 | Zip-Slip traversal, oversized archive, exclusions, E2E indexing |
| `test_ai_providers.py` | 3 | LLM factory resolution, provider list & test endpoints |
| `test_rag_search.py` | 3 | Vector indexing, project isolation, empty-evidence response |
| `test_security_bugs.py` | 3 | Prompt injection/secret sanitization, context assembly, bug rules |
| `test_database_persistence.py` | 2 | User-project FK relationship, isolation & cascade delete |
| `test_rag_chunking.py` | 2 | AST symbol & window chunking, empty files |
| `test_rag_embeddings.py` | 2 | Deterministic mock embeddings, external AI consent gate |
| `test_advanced_features.py` | 1 | Impact Radar, X-Ray, Onboarding, Health, Multilingual, Risk, Docs |
| `test_auth.py` | 1 | Register, login, token verify, profile |

### Frontend Production Build
```powershell
npm run build --prefix frontend    # Runs tsc -b && vite build
```

Last verified status:
- **Backend `pytest`:** `41 passed, 0 failed` (`3.23s`).
- **Frontend build:** `tsc -b && vite build` passed (`7.31s`, `0` errors).
- **Live Scroll & Route Check:** Verified across all 19 routes in headless Chrome (`1366x768`, `0` console exceptions, `0` horizontal overflow, independent sidebar scroll verified).

---

## Documentation & Scripts Index

### Reports & Guides (`docs/`)
- [FINAL_PRODUCT_AUDIT.md](docs/FINAL_PRODUCT_AUDIT.md) — Honest capability matrix, verified DB state, critical bugs fixed
- [FINAL_DESIGN_AUDIT.md](docs/FINAL_DESIGN_AUDIT.md) — Reference asset comparison & live browser screenshot inspection
- [FINAL_E2E_TEST_REPORT.md](docs/FINAL_E2E_TEST_REPORT.md) — Pytest, build, `LifeSync-AI` RAG queries, diagnostics & route sweep
- [FINAL_ARCHITECTURE.md](docs/FINAL_ARCHITECTURE.md) — System architecture overview
- [FINAL_TEST_REPORT.md](docs/FINAL_TEST_REPORT.md) — Earlier phase test summary
- [AI_PROVIDER_RESEARCH.md](docs/AI_PROVIDER_RESEARCH.md) — Free-tier, paid, and self-hosted AI provider research
- [AI_PROVIDER_VERIFICATION.md](docs/AI_PROVIDER_VERIFICATION.md) — Provider connectivity verification report
- [GITHUB_REPOSITORY_RESEARCH.md](docs/GITHUB_REPOSITORY_RESEARCH.md) — Open-source codebase AI repository research
- [INTEGRATION_PLAN.md](docs/INTEGRATION_PLAN.md) — Integration blueprint
- [PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) — Initial workspace audit
- [DESIGN_REFERENCE_AUDIT.md](docs/DESIGN_REFERENCE_AUDIT.md) — Supplied reference asset inventory
- [IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md) — Module completion tracker
- [SECURITY_REPORT.md](docs/SECURITY_REPORT.md) — Security findings and hardening controls
- [SETUP_GUIDE.md](docs/SETUP_GUIDE.md) — Environment and setup walkthrough

### Utility Scripts (`scripts/`)
- `scripts/verify_api.ps1` — PowerShell API verification script
- `scripts/inspect_dims.ps1` / `scripts/inspect_video.ps1` / `scripts/parse_mp4.py` — Reference video inspection utilities

---

## Known Limitations & Honest Notes

1. **Upload Route Mismatch in Frontend Client:** `frontend/src/services/api.ts` currently posts to `/upload/file` and `/upload/zip`, while `backend/app/api/v1/endpoints/upload.py` exposes `POST /api/v1/upload/{project_id}` (expecting field name `files`). Aligning those paths will enable direct browser file uploads from `ProjectUploadScreen.tsx`.
2. **PostgreSQL + `pgvector`:** Local development currently runs on SQLite fallback (`codebase_memory.db`) with JSON-serialized cosine vector similarity; UI honestly displays `1536d · sqlite fallback`.
3. **Gemini Completion (`:generateContent`):** Model discovery (`/v1beta/models`) succeeds with `x-goog-api-key`, but `:generateContent` for `gemini-2.5-flash` returned HTTP `404 Not Found` on the current key/endpoint. **Groq (`openai/gpt-oss-120b`)** is the verified live cloud LLM.
4. **Ollama Local Daemon:** Reports `BLOCKED` in System Diagnostics unless `ollama serve` is started locally.
5. **Voice Recognition:** Uses the browser Web Speech API (`SpeechRecognition` / `speechSynthesis`), which requires Chrome/Edge and microphone permission; a typed command fallback is always available.
6. **Smart Memory Persistence:** `SmartProjectMemoryScreen` bookmarks are currently stored in browser `localStorage` scoped by project ID (not yet synced to a backend table).
7. **Test Coverage & GitHub Clone:** Code Health honestly returns `test_coverage_percentage: null` until an `lcov`/XML report is uploaded. The GitHub URL tab in `Upload & Index` is a scheduled placeholder.
8. **Duplicate SQLite File:** Both root `./codebase_memory.db` and `backend/codebase_memory.db` exist depending on the working directory from which uvicorn is launched; launch from the project root so behavior stays consistent.

---

## Roadmap

- [x] Modular FastAPI v1 architecture, logging, exception handling, and CORS
- [x] SQLAlchemy 2.1 ORM (7 tables), Alembic initial migration, PG/`pgvector` + SQLite fallback
- [x] Multi-language Tree-sitter AST parsing (Python, JS/TS/TSX, Java, C, C++, SQL)
- [x] Safe ZIP extraction, Zip-Slip protection, and automated exclusion filters
- [x] AST-aware chunking, 1536d embeddings, hybrid RAG search, prompt sanitization, & citations
- [x] Multi-provider AI Hub (Groq, Gemini, OpenRouter, Ollama, OpenAI, Anthropic, Mock)
- [x] Full 19-route React + TypeScript + Vite dashboard & intelligence suite
- [x] Real `LifeSync-AI.zip` indexing, embedding, RAG citation & live browser verification
- [x] Global vertical scroll & layout overflow fixes across all routes + independent sidebar scroll
- [x] Dark-theme `ToastContext` notifications & removable AI Chat AST context chip (zero native `alert()`)
- [ ] Align frontend `uploadFile`/`uploadZip` calls with `POST /api/v1/upload/{project_id}`
- [ ] Resolve Gemini `:generateContent` model endpoint & add Mistral LLM adapter
- [ ] Backend persistence table for `SmartProjectMemoryScreen` bookmarks & persistent chat history
- [ ] Automated GitHub repository cloning & `lcov`/Cobertura test coverage ingestion
- [ ] React production code-splitting (reduce single bundle chunk warning > 500 kB)
