import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Dict, List, Optional

ALLOWED_EVENT_TYPES = {
    "upload_succeeded",
    "index_completed",
    "index_failed",
    "suggestion_shown",
    "suggestion_accepted",
    "suggestion_rejected",
    "verification_passed",
    "verification_failed",
    "export_downloaded",
}

MIN_SAMPLE_SIZE = 5
_DB_LOCK = threading.Lock()


def _metrics_db_path() -> str:
    return os.path.abspath(os.environ.get("CMAI_METRICS_DB", "codebase_memory_metrics.db"))


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(_metrics_db_path())
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS local_metrics_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_type TEXT NOT NULL,
            project_id TEXT,
            meta_json TEXT,
            created_at TEXT NOT NULL
        )
        """
    )
    return conn


def record_event(event_type: str, project_id: Optional[str] = None, meta: Optional[Dict] = None) -> Dict:
    """Records a local-only product metric event (NEVER stores file contents or secrets)."""
    if event_type not in ALLOWED_EVENT_TYPES:
        raise ValueError(f"Unsupported event_type: '{event_type}'")

    # Allow only small safe metadata keys (no source code, no tokens)
    safe_meta: Dict = {}
    if meta:
        for k in ("language", "tier", "provider", "latency_ms", "file_count", "verification_status"):
            if k in meta:
                safe_meta[k] = meta[k]

    now = datetime.now(timezone.utc).isoformat()
    with _DB_LOCK:
        conn = _connect()
        try:
            conn.execute(
                "INSERT INTO local_metrics_events (event_type, project_id, meta_json, created_at) VALUES (?, ?, ?, ?)",
                (event_type, project_id, json.dumps(safe_meta), now),
            )
            conn.commit()
        finally:
            conn.close()

    return {"event_type": event_type, "project_id": project_id, "created_at": now}


def _rate_or_insufficient(numerator: int, denominator: int, min_n: int = MIN_SAMPLE_SIZE):
    if denominator < min_n:
        return {"status": "not_enough_data", "label": "not enough data", "rate": None, "sample_size": denominator}
    return {
        "status": "ok",
        "label": f"{round((numerator / denominator) * 100, 1)}%",
        "rate": round(numerator / denominator, 4),
        "sample_size": denominator,
    }


def get_metrics_summary(project_id: Optional[str] = None) -> Dict:
    with _DB_LOCK:
        conn = _connect()
        try:
            if project_id:
                rows = conn.execute(
                    "SELECT event_type, COUNT(*) FROM local_metrics_events WHERE project_id = ? GROUP BY event_type",
                    (project_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT event_type, COUNT(*) FROM local_metrics_events GROUP BY event_type"
                ).fetchall()
        finally:
            conn.close()

    counts: Dict[str, int] = {k: int(v) for k, v in rows}
    accepted = counts.get("suggestion_accepted", 0)
    rejected = counts.get("suggestion_rejected", 0)
    ver_pass = counts.get("verification_passed", 0)
    ver_fail = counts.get("verification_failed", 0)
    idx_ok = counts.get("index_completed", 0)
    idx_fail = counts.get("index_failed", 0)

    return {
        "counts": counts,
        "min_sample_size": MIN_SAMPLE_SIZE,
        "acceptance_rate": _rate_or_insufficient(accepted, accepted + rejected),
        "verification_pass_rate": _rate_or_insufficient(ver_pass, ver_pass + ver_fail),
        "index_success_rate": _rate_or_insufficient(idx_ok, idx_ok + idx_fail),
    }
