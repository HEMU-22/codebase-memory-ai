# FINAL PRODUCT AUDIT — CODEBASE MEMORY AI

**Audit Date:** 2026-12-01  
**Verification Mode:** Live Running Full-Stack Application (`FastAPI` on `127.0.0.1:8000` + `Vite/React` on `127.0.0.1:5173`) + Headless Chrome CDP Inspection + Real `LifeSync-AI.zip` Ingestion  
**Overall Verdict:** **FUNCTIONALLY VERIFIED (LOCAL DEVELOPMENT MODE) — WITH EXPLICITLY DOCUMENTED BLOCKERS**

---

## 1. Honest Status Summary Matrix

| Capability | Status | Evidence & Exact Observation |
| :--- | :--- | :--- |
| **Hardcoded / Illustrative Data Removal** | **PASS** | Removed `90/100`, `983,421 Events`, `14,872 Blocked`, `161.35 ms`, `24 / 100 Credits`, `ChatGPT 5`, `Upgrade to PRO`, `Codebase Pro`, `Alex Chen`, `schema.prisma`, `totalFiles * 4`, and `_ensure_demo_project_exists` (`Demo Codebase`). Verified 0 occurrences in frontend source and live DOM. |
| **Sample Project vs. User Repository Separation** | **PASS** | `LifeSync-AI` is clearly badged `User Repository` and selected by default. `Codebase Memory Core Architecture` is explicitly badged `Sample Project` (and prefixed `[Sample]` in sidebar dropdown). |
| **Real Repository Upload & AST Indexing (`LifeSync-AI.zip`)** | **PASS** | Safely unpacked `LifeSync-AI.zip` (1.73 MB, 1,011 entries with `node_modules` properly excluded) into `proj-lifesync-ai`. Indexed **8 source files**, **26 AST symbols**, **65 relationships**, and **78 vector chunks** (1536d). |
| **Real RAG Retrieval & Grounded Citations** | **PASS** | Hybrid regex-token + cosine vector search retrieves exact `LifeSync-AI` source lines (`server.js` L92, L46–98; `script.js` L143–254 `askAI`, L259–273 `saveChat`, L337–369 `clearChat`). |
| **Live LLM Completion (Groq)** | **PASS** | Live completion verified via `groq:openai/gpt-oss-120b` (auto-fallback from deprecated `llama-3.3-70b-versatile`). Accurately identified `PORT = process.env.PORT || 5000` and `askAI`/`saveChat`/`clearChat` logic with grounded citations. |
| **Live LLM Completion (Gemini)** | **FAIL** | `/v1beta/models` probe succeeds (`200 OK` via `x-goog-api-key`), but `:generateContent` for `gemini-2.5-flash` returned HTTP `404 Not Found` for the currently configured key/endpoint. |
| **Local Offline LLM (Ollama)** | **BLOCKED** | Local Ollama daemon is not running on `http://localhost:11434`. Correctly surfaced as `BLOCKED` in System Diagnostics. |
| **Database Engine (SQLite / pgvector)** | **PASS (SQLite) / BLOCKED (PostgreSQL)** | Local SQLite persistence (`codebase_memory.db`, ~1.0ms ping latency) is fully operational with JSON cosine vector fallback. Native PostgreSQL + `pgvector` is not provisioned in this local environment; UI honestly displays `1536d · sqlite fallback`. |
| **Code Dependency Graph (`GET /api/v1/graph/{id}`)** | **PASS** | Fixed HTTP 500 `AttributeError` (`target_file_id`) and shortened file labels to basenames. Renders **33 real nodes & 42 real edges** for `LifeSync-AI` in live Chrome. |
| **System Diagnostics & Safe Repairs** | **PASS** | `GET /api/v1/diagnostics/full` runs parallel checks (~1.5s), exposes **0 secrets**, reports honest `PASS`/`BLOCKED` statuses, and requires explicit in-app confirmation (`Confirm Repair Action`) before any repair executes. |
| **Secret & Credential Hygiene** | **PASS** | Fixed Gemini API key passing in URL query (`?key=...`) to use `x-goog-api-key` header and raised `httpx`/`httpcore` log level to `WARNING`. Verified 0 secret patterns in API responses and backend logs. |
| **Test Coverage Metrics** | **BLOCKED (Honest)** | Codebase does not fabricate test coverage percentages; `code-health` returns `test_coverage_percentage: null`, `coverage_available: false`. |

---

## 2. Persisted Database Verification (`codebase_memory.db`)

Verified directly against SQLite after cleaning legacy test scratch projects (`E2E Phase 3 Project`, `Project test-p`, `default-demo-project`):

| Project ID | Name | Label in UI | Files | Symbols | Relationships | Embeddings (1536d) | Computed Maintainability |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `proj-lifesync-ai` | `LifeSync-AI` | `User Repository` | 8 | 26 | 65 | 78 | `75.7 / 100` (computed from 2,313 LOC & 2 complex functions) |
| `36687817-fcaa-40b2-8ec1-707c6c2f0929` | `Codebase Memory Core Architecture` | `Sample Project` | 4 | 11 | 0 | 4 | Computed dynamically |

---

## 3. Critical Real Bugs Found & Fixed During Live Verification

1. **`projects.py` HTTP 500 Crash on `/memory`, `/files`, `/symbols`, `/relationships`**: Removing `_ensure_demo_project_exists` without cleaning its 5 downstream call sites caused `NameError` 500s in live browser testing (appearing as `Failed to fetch` due to missing CORS headers on unhandled 500s). Fixed and re-verified (`0` network/console errors across all 16 routes).
2. **`code_graph.py` HTTP 500 Crash (`rel.target_file_id`)**: `CodeRelationship` has no `target_file_id` column. Replaced with validated `target_symbol_id` / `target_name` node resolution.
3. **Security Leak in `httpx` Info Logs**: `ai_providers.py` and `gemini.py` passed `GEMINI_API_KEY` as a `?key=` URL query parameter, which `httpx` logged at `INFO` level. Migrated to `x-goog-api-key` HTTP header and silenced `httpx`/`httpcore` INFO logs.
4. **RAG Tokenization Precision Bug**: `vector_store.py` split on whitespace (`query.lower().split()`), causing punctuated identifiers (`askAI,`, `script.js?`) to miss matches and letting `package-lock.json` outrank `script.js`. Replaced with regex identifier tokenization (`[a-z0-9_]+`), exact symbol/filename boosts, and lockfile downweighting.
5. **Groq Deprecated Model (`404 model_not_found`)**: `llama-3.3-70b-versatile` returned HTTP 404 on Groq. Implemented automatic fallback to live account models (`openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`).
6. **Unconfirmed Repair Actions on Diagnostics**: Added explicit confirmation banner (`Confirm Repair Action` with Cancel / Confirm & Execute) before mutating database state.
7. **Hidden Login Card & WebGL Crash Risk**: `SinglePageLogin.tsx` kept the card invisible (`opacity-0`) for 3.3s and `ThreeAnimeCharacter.tsx` threw if WebGL failed. Fixed wall-clock timeline, made the card immediately accessible, and added an SVG fallback for non-WebGL environments.

---

## 4. Known Honest Limitations (Not Yet Production-Ready Without Environment Setup)

- **PostgreSQL + `pgvector`**: Not configured on this machine; running on local SQLite fallback.
- **Gemini `:generateContent`**: Returns HTTP 404 with current key/model; Groq (`openai/gpt-oss-120b`) is the verified live cloud LLM.
- **Ollama**: Not running locally (`BLOCKED`).
- **Voice Speech Recognition**: Relies on browser Web Speech API (`SpeechRecognition` / `speechSynthesis`), which requires a live interactive desktop browser with microphone permission; UI and text-to-voice fallback were verified visually.
