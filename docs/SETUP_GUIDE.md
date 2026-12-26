# Codebase Memory AI — Complete Developer Setup & Deployment Guide

This guide provides step-by-step instructions to set up, configure, and run **Codebase Memory AI** locally or in production.

---

## 1. System Requirements

- **Operating System:** Windows 10/11, macOS Sonoma/Ventura, or Ubuntu 22.04 LTS
- **Node.js:** v18.0.0 or higher (v20+ recommended)
- **Python:** Python 3.10 to 3.13
- **Git:** 2.40+
- **Browser:** Google Chrome, Microsoft Edge, or Firefox (Chrome/Edge recommended for Web Speech API)

---

## 2. Repository Layout

```
Codebase Memory AI - Project/
├── backend/
│   ├── app/
│   │   ├── api/v1/endpoints/  # FastAPI REST endpoints (auth, ai_providers, projects, chat, advanced)
│   │   ├── core/              # Security (PBKDF2, JWT), Config, Exceptions
│   │   ├── database/          # SQLite / PostgreSQL pgvector connection & sessions
│   │   ├── models/            # SQLAlchemy DB entities & Pydantic request/response schemas
│   │   ├── parser/            # Multi-language Tree-sitter & AST symbol extraction
│   │   └── rag/               # Vector database, chunking, and LLM Provider Factory (Groq, Gemini, Ollama...)
│   ├── tests/                 # Automated pytest regression & unit test suite
│   ├── requirements.txt       # Python dependencies
│   └── .env.example           # Environment template
├── frontend/
│   ├── public/
│   │   └── anime_walk.mp4     # Isolated 3D Anime walking character video asset
│   ├── src/
│   │   ├── components/        # 16-route UI screens (auth, dashboard, chat, voice, graph, docs...)
│   │   ├── context/           # AppContext & LampContext state stores
│   │   ├── services/          # Typed API client wrapper with JWT header interceptors
│   │   └── types/             # Full TypeScript interfaces
│   ├── package.json
│   └── vite.config.ts
└── docs/                      # Comprehensive technical, architectural, and security documentation
```

---

## 3. Backend Setup

### Step 3.1: Navigate and Create Virtual Environment

```bash
cd backend

# On Windows:
python -m venv .venv
.\.venv\Scripts\activate

# On macOS/Linux:
python3 -m venv .venv
source .venv/bin/activate
```

### Step 3.2: Install Python Dependencies

```bash
pip install --upgrade pip
pip install -r requirements.txt
```

### Step 3.3: Configure Environment Variables

Create a `.env` file in the `backend/` directory:

```env
PROJECT_NAME="Codebase Memory AI"
SECRET_KEY="your-super-secure-production-secret-key-change-this"
DATABASE_URL="sqlite:///./codebase_memory.db"
# Or PostgreSQL pgvector:
# DATABASE_URL="postgresql+psycopg://user:password@localhost:5432/codebase_memory"

# LLM Providers (Optional - Mock engine works out-of-the-box offline)
GROQ_API_KEY=""
GEMINI_API_KEY=""
OPENROUTER_API_KEY=""
OPENAI_API_KEY=""
OLLAMA_BASE_URL="http://localhost:11434"
```

### Step 3.4: Run Database Migrations & Start Server

```bash
# Initialize SQLite database and start FastAPI server on port 8000
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

The interactive OpenAPI docs will be available at: `http://localhost:8000/docs`

---

## 4. Frontend Setup

### Step 4.1: Install Node Dependencies

Open a new terminal:

```bash
cd frontend
npm install
```

### Step 4.2: Start Vite Development Server

```bash
npm run dev
```

The frontend will be running at: `http://localhost:5173`

---

## 5. Verification & Running Tests

### Running Backend Pytest Suite

```bash
cd backend
.\.venv\Scripts\python.exe -m pytest tests -v
```

Expected result: **37+ passed in under 1 second**.

### Building Frontend for Production

```bash
cd frontend
npm run build
```

This compiles TypeScript, optimizes bundle assets into `frontend/dist/`, and validates all types.

---

## 6. Default Credentials & Offline Demo Mode

- **Demo User:** `alex.chen@codexr.ai`
- **Demo Password:** `CodebaseSecure123!`
- **Offline / Air-Gapped Mode:** Select `Ollama` or `Deterministic Mock` in Settings or Chat. No external network requests will be dispatched, keeping proprietary IP 100% on-device.
