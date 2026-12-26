import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import String, Integer, Text, ForeignKey, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.app.db.base import Base, VectorType, utc_now
from backend.app.core.config import settings


class Embedding(Base):
    __tablename__ = "embeddings"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    project_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True
    )
    file_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("files.id", ondelete="CASCADE"), nullable=False, index=True
    )
    symbol_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("code_symbols.id", ondelete="CASCADE"), nullable=True, index=True
    )

    chunk_text: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(String(32), default="source", nullable=False, index=True)
    page_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    char_start: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    char_end: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    embedding: Mapped[Optional[list[float]]] = mapped_column(
        VectorType(dim=settings.EMBEDDING_DIMENSIONS), nullable=True
    )
    dimensions: Mapped[int] = mapped_column(
        Integer, default=settings.EMBEDDING_DIMENSIONS, nullable=False
    )
    model_name: Mapped[str] = mapped_column(
        String(100), default=settings.EMBEDDING_MODEL, nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)

    project: Mapped["Project"] = relationship("Project", back_populates="embeddings")
