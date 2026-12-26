# Codebase Memory AI — Final System Architecture

**Project:** Codebase Memory AI  
**Author:** Principal Software Architect & Engineering Team  
**Date:** November 2026  
**Document Version:** 2.0 (Ultimate Master Build)

---

## 1. High-Level Architecture Diagram

```
+-----------------------------------------------------------------------------------------+
|                                    CLIENT APPLICATION                                    |
|                      (React 18 + TypeScript + Vite + Tailwind CSS)                       |
|                                                                                         |
|  [Auth / 3D Walk]   [Cyber Dashboard]   [AI Chat + Orb]   [SOC Bug Scanner]   [Code Graph] |
|  [Voice Assistant]  [Project X-Ray]     [Impact Radar]    [Doc Generator]     [Settings]   |
+-----------------------------------------------------------------------------------------+
                                             |
                                  HTTPS / JSON (REST API)
                                             |
+-----------------------------------------------------------------------------------------+
|                                  FASTAPI APPLICATION CORE                                |
|                                                                                         |
|  [JWT Auth Gate]  -->  [Rate Limiter]  -->  [Pydantic Validators]  -->  [Dependency DI] |
|                                                                                         |
|   /api/v1/auth        /api/v1/projects       /api/v1/upload       /api/v1/analysis       |
|   /api/v1/chat        /api/v1/search         /api/v1/bugs         /api/v1/graph          |
|   /api/v1/advanced    /api/v1/ai             /api/v1/health       /api/v1/voice          |
+-----------------------------------------------------------------------------------------+
                                             |
                       +---------------------+---------------------+
                       |                                           |
+-----------------------------------------------+ +---------------------------------------+
|             CODE INTELLIGENCE CORE            | |            STORAGE LAYER              |
|                                               | |                                       |
| - Tree-Sitter Parser (Py, TS, JS, Go, C++, SQL)| | - PostgreSQL 16 + pgvector (1536d)    |
| - AST Block Chunker (Semantic Boundaries)     | | - SQLite 3.40+ (aiosqlite sync/async) |
| - Security Rule Engine (Semgrep Pattern AST)  | | - Encrypted User & Project Metadata   |
| - Dependency Graph & Call Matrix Builder      | | - File Store (Secure Local Chunks)    |
+-----------------------------------------------+ +---------------------------------------+
                       |
                       +-------------------------------------------+
                                                                   |
+-----------------------------------------------------------------------------------------+
|                              MULTI-PROVIDER AI INFERENCE ENGINE                         |
|                                                                                         |
|  [Cloud Free Tier]         [Local & Offline]            [Commercial Production]         |
|  - Groq LPU (Llama 3.3)    - Ollama (Qwen2.5-Coder)     - OpenAI (GPT-4o, 1536d vectors)|
|  - Google Gemini (Flash)   - Sentence-Transformers      - Anthropic (Claude 3.5 Sonnet) |
|  - OpenRouter (Free :free) - Deterministic Mock Engine                                  |
+-----------------------------------------------------------------------------------------+
```

---

## 2. Layer Specifications

### 2.1 Client Application
* **Framework:** React 18, TypeScript 5.6, Vite 5.4.
* **Component Architecture:**
  * Global state management via `AppContext.tsx` providing user authentication, project selection, and real-time health.
  * Responsive 16-route workspace navigation shell (`NavigationSidebar.tsx`).
  * Interactive 2D/3D visualizations: Three.js for anime walk and cybernetic orb; React Flow for interactive dependency networks.

### 2.2 API & Business Logic Layer
* **Framework:** FastAPI with asynchronous endpoints (`async def` / thread-pool dispatched sync routes).
* **Authentication:** Password hashing via bcrypt/hashlib, signed JWT bearer tokens (`HS256`), automatic user context extraction.
* **Archive Security:** ZIP upload handling with strict path sanitation:
  ```python
  # Zip-slip prevention
  for member in archive.namelist():
      target_path = os.path.abspath(os.path.join(extract_dir, member))
      if not target_path.startswith(os.path.abspath(extract_dir)):
          raise SecurityViolation("Attempted directory traversal in archive")
  ```

### 2.3 AST Parser & Intelligence Layer
* **Tree-Sitter Multi-Grammar Parsing:**
  * Supported: Python, JavaScript, TypeScript, Java, C, C++, SQL, Go, Rust.
  * Extracts concrete syntax trees with zero code execution.
* **Semantic Chunker:**
  * Splits source files along semantic AST node boundaries (entire function blocks, class definitions, method scopes).
  * Preserves exact file paths, line start/end numbers, and symbol metadata.

### 2.4 Vector Search & Relational Storage
* **Dual-Store Architecture:**
  * **Primary:** PostgreSQL with `pgvector` extension for cosine distance indexing (`<=>`).
  * **Zero-Config Fallback:** Embedded SQLite with float array cosine similarity computation.
* **Relational Consistency:** `users` -> `projects` -> `files` -> `symbols` -> `chunks` -> `relationships`.

---

## 3. Data Flow Pipelines

### 3.1 Project Ingestion & Indexing Pipeline
```
ZIP / File Upload
  │
  ▼
Archive Validation & Safe Extraction (Zip-Slip Check)
  │
  ▼
Language Detection & File Classification
  │
  ▼
Tree-Sitter Concrete Syntax Tree Parsing
  │
  ▼
Extraction of Functions, Classes, Imports & Call Relationships
  │
  ▼
Semantic AST Block Chunking (Configurable line limits & overlap)
  │
  ▼
Vector Generation (pgvector / SQLite hybrid store)
  │
  ▼
Project Memory Registered & Ready for RAG Queries
```

### 3.2 Grounded RAG Query Pipeline
```
User Query ("Where is authentication handled?")
  │
  ▼
Query Embedding Generation
  │
  ▼
Cosine Similarity Search over Project Code Chunks (Top-K)
  │
  ▼
Context Ranking & Exact Symbol Cross-Verification
  │
  ▼
Prompt Sanitization & Security Injection Defenses
  │
  ▼
LLM Generation (Groq / Gemini / Ollama / OpenAI / Anthropic)
  │
  ▼
Grounded Answer with Exact File Path & Line Citations
```
