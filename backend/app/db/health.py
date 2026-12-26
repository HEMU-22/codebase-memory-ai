import time
from typing import Dict, Any
from sqlalchemy import text
from backend.app.db.session import get_engine, _active_db_type


def check_database_health() -> Dict[str, Any]:
    """Perform health and capability check on the active database."""
    engine = get_engine()
    start_time = time.perf_counter()
    status: Dict[str, Any] = {
        "status": "healthy",
        "engine": engine.dialect.name,
        "latency_ms": 0.0,
        "pgvector_enabled": False,
        "tables_accessible": False,
    }

    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
            duration = (time.perf_counter() - start_time) * 1000
            status["latency_ms"] = round(duration, 2)
            status["tables_accessible"] = True

            if _active_db_type == "postgresql":
                try:
                    res = conn.execute(
                        text("SELECT extname FROM pg_extension WHERE extname = 'vector';")
                    )
                    row = res.scalar_one_or_none()
                    status["pgvector_enabled"] = bool(row)
                except Exception:
                    status["pgvector_enabled"] = False
            else:
                # SQLite fallback
                status["pgvector_enabled"] = False
                status["info"] = "Running on local SQLite with JSON-vector serialization fallback"

    except Exception as exc:
        duration = (time.perf_counter() - start_time) * 1000
        status["status"] = "unhealthy"
        status["latency_ms"] = round(duration, 2)
        status["error"] = str(exc)

    return status
