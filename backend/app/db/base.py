from datetime import datetime, timezone
from typing import Any
import json
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy import DateTime, TypeDecorator, Text
from pgvector.sqlalchemy import Vector


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy 2.x declarative models."""
    pass


class VectorType(TypeDecorator):
    """Hybrid Vector type decorator.

    Uses native `pgvector.sqlalchemy.Vector` on PostgreSQL,
    and serializes/deserializes to JSON text on SQLite/fallback databases.
    """
    impl = Text
    cache_ok = True

    def __init__(self, dim: int = 1536, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.dim = dim

    def load_dialect_impl(self, dialect):
        if dialect.name == "postgresql":
            return dialect.type_descriptor(Vector(self.dim))
        return dialect.type_descriptor(Text())

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value
        if isinstance(value, list):
            return json.dumps(value)
        return str(value)

    def process_result_value(self, value, dialect):
        if value is None:
            return None
        if dialect.name == "postgresql":
            return value
        if isinstance(value, str):
            try:
                return json.loads(value)
            except Exception:
                return value
        return value


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
