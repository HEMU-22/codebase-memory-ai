import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, Integer, String
from backend.app.db.base import Base


class AIUsageEvent(Base):
    """Tracks shared AI usage metadata for quotas and reliability.

    Privacy invariant: NEVER stores prompts, source code, responses, or API keys.
    """

    __tablename__ = "ai_usage_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(64), nullable=False, index=True)
    provider = Column(String(32), nullable=False, index=True)
    model = Column(String(128), nullable=False)
    tokens = Column(Integer, nullable=False, default=0)
    latency_ms = Column(Float, nullable=False, default=0.0)
    outcome = Column(String(32), nullable=False, index=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )
