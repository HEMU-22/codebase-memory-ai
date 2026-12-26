import os
from typing import List, Union
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env", "../.env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # General App Config
    PROJECT_NAME: str = "Codebase Memory AI"
    VERSION: str = "0.2.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "dev-insecure-default-change-me"
    SUPABASE_URL: str | None = None
    SUPABASE_JWT_AUDIENCE: str = "authenticated"
    SUPABASE_JWT_SECRET: str | None = None
    
    # Server Binding
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # CORS Configuration
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",") if i.strip()]
        elif isinstance(v, list):
            return v
        return []

    # Storage & Uploads
    UPLOAD_DIR: str = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads")
    MAX_FILE_SIZE_MB: int = 50
    MAX_ARCHIVE_SIZE_MB: int = 100
    MAX_INDEXABLE_FILE_SIZE_KB: int = 2048  # 2MB limit per individual code file

    # Default Ignored Directories & File Patterns for Codebase Indexer
    IGNORED_DIRECTORIES: List[str] = [
        ".git", ".svn", ".hg",
        "node_modules", "bower_components",
        ".venv", "venv", "env", ".env",
        "__pycache__", ".pytest_cache", ".mypy_cache",
        "dist", "build", "out", ".next", ".nuxt", "target",
        "vendor", "coverage", ".idea", ".vscode"
    ]
    IGNORED_EXTENSIONS: List[str] = [
        ".exe", ".dll", ".so", ".dylib", ".bin",
        ".png", ".jpg", ".jpeg", ".gif", ".ico", ".svg", ".webp",
        ".pdf", ".zip", ".tar", ".gz", ".7z", ".rar",
        ".mp4", ".mp3", ".wav", ".avi",
        ".pyc", ".pyo", ".class", ".o", ".obj"
    ]

    # Database Configuration (PostgreSQL + pgvector or local SQLite fallback)
    DATABASE_URL: str = Field(
        default="sqlite+aiosqlite:///./codebase_memory.db",
        description="Database connection URL (PostgreSQL + asyncpg or SQLite + aiosqlite)",
    )
    FALLBACK_TO_SQLITE_IF_PG_UNAVAILABLE: bool = True
    SQLITE_DB_PATH: str = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "codebase_memory.db"
    )

    # pgvector & Vector Dimensions
    EMBEDDING_DIMENSIONS: int = 1536
    DEFAULT_LLM_PROVIDER: str = "openai"
    DEFAULT_EMBEDDING_PROVIDER: str = "mock"  # "mock" (offline deterministic test provider), "openai", "gemini", "anthropic"
    OPENAI_API_KEY: str | None = None
    ANTHROPIC_API_KEY: str | None = None
    GEMINI_API_KEY: str | None = None
    GROQ_API_KEY: str | None = None
    GROQ_MODEL: str = "llama-3.3-70b-versatile"
    OPENROUTER_API_KEY: str | None = None
    OPENROUTER_MODEL: str = "meta-llama/llama-3.3-70b-instruct:free"
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5-coder:7b"
    LOCAL_BRIDGE_URL: str | None = None  # Opt-in OpenAI-compatible local bridge (e.g. http://localhost:1234/v1)
    LOCAL_BRIDGE_MODEL: str = "local-model"
    MISTRAL_API_KEY: str | None = None
    MISTRAL_MODEL: str = "codestral-latest"
    BYOK_MASTER_KEY: str | None = None  # Optional Fernet key (base64); auto-generated locally if unset
    AI_ENABLE_AUTO_FALLBACK: bool = True
    EMBEDDING_MODEL: str = "text-embedding-3-small"
    LLM_MODEL: str = "gpt-4o-mini"
    REQUIRE_EXTERNAL_AI_CONSENT: bool = True  # Strict security check: explicit user consent before external calls
    
    # RAG & Chunking
    CHUNK_SIZE_LINES: int = 60
    CHUNK_OVERLAP_LINES: int = 15
    MAX_RETRIEVAL_CHUNKS: int = 5
    SIMILARITY_THRESHOLD: float = 0.2


def validate_production_secrets(cfg: Settings) -> None:
    """Phase 2 & H.4 launch blockers: enforce strict production invariants."""
    if cfg.ENVIRONMENT.lower() != "production":
        return

    if not cfg.SECRET_KEY or cfg.SECRET_KEY == "dev-insecure-default-change-me" or len(cfg.SECRET_KEY) < 24:
        raise RuntimeError(
            "Security error: SECRET_KEY must be set to a strong unique value (>= 24 chars) in production."
        )
    if cfg.DEBUG:
        raise RuntimeError("Security error: DEBUG must be False in production.")
    for origin in cfg.CORS_ORIGINS:
        low = origin.lower()
        if "localhost" in low or "127.0.0.1" in low or low == "*":
            raise RuntimeError(
                f"Security error: CORS_ORIGINS cannot contain localhost or wildcard in production (found '{origin}')."
            )
    if not (cfg.BYOK_MASTER_KEY or "").strip():
        raise RuntimeError(
            "Security error: BYOK_MASTER_KEY must be explicitly configured in production."
        )


settings = Settings()
validate_production_secrets(settings)
