import uuid
from datetime import datetime
from typing import Optional, Any
from sqlalchemy import String, Integer, ForeignKey, DateTime, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.base import Base, utc_now


class CodeRelationship(Base):
    __tablename__ = "code_relationships"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("files.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source_symbol_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("code_symbols.id", ondelete="CASCADE"), nullable=True, index=True
    )
    target_symbol_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("code_symbols.id", ondelete="SET NULL"), nullable=True, index=True
    )

    relationship_type: Mapped[str] = mapped_column(
        String(50), nullable=False, index=True
    )  # calls, defines, imports, inherits, references
    target_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    line_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    metadata_json: Mapped[Optional[Any]] = mapped_column(JSON, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    project: Mapped["Project"] = relationship("Project", back_populates="relationships")
