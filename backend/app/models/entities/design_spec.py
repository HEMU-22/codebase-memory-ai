import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, Text, DateTime, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.db.base import Base, utc_now


class DesignSpec(Base):
    """Persisted Website Intelligence Design Spec captured by the Manifest V3 extension."""

    __tablename__ = "design_specs"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    project_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="SET NULL"), nullable=True, index=True
    )
    user_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    schema_version: Mapped[str] = mapped_column(String(16), default="1.0", nullable=False)
    source_label: Mapped[str] = mapped_column(String(255), nullable=False)
    source_origin: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    behind_login: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    spec_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class RecreationPatch(Base):
    """Single commit-like patch for Project-Aware Recreation with 1-click rollback."""

    __tablename__ = "recreation_patches"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    spec_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("design_specs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    target_path: Mapped[str] = mapped_column(String(1000), nullable=False)
    component_name: Mapped[str] = mapped_column(String(120), nullable=False)
    proposed_content: Mapped[str] = mapped_column(Text, nullable=False)
    original_content: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    file_existed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    diff_text: Mapped[str] = mapped_column(Text, nullable=False)
    conflict_report_json: Mapped[str] = mapped_column(Text, nullable=False)
    verification_status: Mapped[str] = mapped_column(String(32), nullable=False, default="Unverified")
    verification_evidence_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    new_dependencies_json: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    status: Mapped[str] = mapped_column(
        String(32), default="pending", nullable=False
    )  # pending | applied | rolled_back
    applied_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    rolled_back_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
