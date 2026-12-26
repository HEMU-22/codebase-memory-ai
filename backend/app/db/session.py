import os
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.db.base import Base

_engine = None
_SessionLocal = None
_active_db_type = "uninitialized"


def _normalize_database_url(url: str) -> str:
    """Normalize async connection strings to sync driver if running in sync mode."""
    if url.startswith("sqlite+aiosqlite:///"):
        return url.replace("sqlite+aiosqlite:///", "sqlite:///")
    if url.startswith("postgresql+asyncpg://"):
        return url.replace("postgresql+asyncpg://", "postgresql://")
    return url


def get_engine():
    global _engine, _active_db_type
    if _engine is not None:
        return _engine

    raw_url = settings.DATABASE_URL
    norm_url = _normalize_database_url(raw_url)
    is_pg = "postgres" in norm_url

    _active_db_type = "postgresql" if is_pg else "sqlite"

    try:
        if is_pg:
            _engine = create_engine(
                norm_url,
                pool_size=10,
                max_overflow=20,
                pool_pre_ping=True,
                echo=False,
            )
        else:
            # Ensure SQLite file directory exists
            if norm_url.startswith("sqlite:///"):
                file_path = norm_url.replace("sqlite:///", "")
                if file_path and not file_path.startswith(":"):
                    os.makedirs(os.path.dirname(os.path.abspath(file_path)), exist_ok=True)
            _engine = create_engine(
                norm_url,
                connect_args={"check_same_thread": False} if not is_pg else {},
                echo=False,
            )
    except Exception as exc:
        if settings.FALLBACK_TO_SQLITE_IF_PG_UNAVAILABLE:
            fallback_path = os.path.abspath(settings.SQLITE_DB_PATH)
            os.makedirs(os.path.dirname(fallback_path), exist_ok=True)
            fallback_url = f"sqlite:///{fallback_path}"
            logger.warning(
                f"Failed to create engine for {norm_url}: {exc}. "
                f"Falling back to SQLite: {fallback_url}"
            )
            _active_db_type = "sqlite"
            _engine = create_engine(
                fallback_url,
                connect_args={"check_same_thread": False},
                echo=False,
            )
        else:
            raise

    return _engine


def get_session_local():
    global _SessionLocal
    if _SessionLocal is None:
        engine = get_engine()
        _SessionLocal = sessionmaker(
            autocommit=False,
            autoflush=False,
            bind=engine,
        )
    return _SessionLocal


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for obtaining a database session."""
    session_factory = get_session_local()
    db = session_factory()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def init_db() -> None:
    """Create all tables in the active database."""
    global _active_db_type
    # Register all ORM models before creating tables
    import backend.app.models.entities  # noqa: F401
    engine = get_engine()

    with engine.begin() as conn:
        if _active_db_type == "postgresql":
            try:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
            except Exception as e:
                logger.warning(f"pgvector extension creation notice: {e}")
        Base.metadata.create_all(conn)
        # Lightweight additive column migration for existing SQLite/Postgres databases
        additive_columns = [
            ("files", "kind", "VARCHAR(32) NOT NULL DEFAULT 'source'"),
            ("files", "page_count", "INTEGER"),
            ("embeddings", "kind", "VARCHAR(32) NOT NULL DEFAULT 'source'"),
            ("embeddings", "page_number", "INTEGER"),
            ("embeddings", "char_start", "INTEGER"),
            ("embeddings", "char_end", "INTEGER"),
        ]
        for table_name, col_name, col_def in additive_columns:
            try:
                conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}"))
            except Exception:
                pass  # Column already exists

    logger.info(f"Database schema initialized successfully [Engine: {_active_db_type}]")


def close_db() -> None:
    """Dispose database engine cleanly on shutdown."""
    global _engine, _SessionLocal
    if _engine is not None:
        _engine.dispose()
        _engine = None
        _SessionLocal = None
