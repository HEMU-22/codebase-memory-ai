import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, Text, DateTime, Integer, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.db.base import Base, utc_now


class AssistProposal(Base):
    """Persisted Live Assist suggestion proposal with hash-guarded Apply and Undo history."""

    __tablename__ = "assist_proposals"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    project_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=True, index=True
    )
    user_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    file_path: Mapped[str] = mapped_column(String(1000), nullable=False, index=True)
    intent: Mapped[str] = mapped_column(String(64), nullable=False, default="unknown")
    action_type: Mapped[str] = mapped_column(
        String(32), nullable=False, default="complete"
    )  # explain | complete | alternative | ask
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Patch & hash guard
    context_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    base_sha256: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    original_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    proposed_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    diff_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    files_touched_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # Trust & Verification Layer (Phase 3)
    verification_status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="Unverified"
    )  # Verified | Partially verified | Unverified
    verification_evidence_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    provider_used: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    offline_mode: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Lifecycle state
    status: Mapped[str] = mapped_column(
        String(32), nullable=False, default="pending"
    )  # pending | applied | dismissed | reverted | conflict
    applied_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    reverted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
