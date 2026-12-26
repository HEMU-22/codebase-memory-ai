from typing import List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class UploadedFileMeta(BaseModel):
    filename: str
    size_bytes: int
    content_type: Optional[str] = None
    path: str


class RejectedFileMeta(BaseModel):
    filename: str
    reason: str
    code: str = "rejected"


class FileUploadResponse(BaseModel):
    project_id: str
    uploaded_files: List[UploadedFileMeta] = []
    accepted_files: List[UploadedFileMeta] = []
    rejected_files: List[RejectedFileMeta] = []
    total_files: int
    total_bytes: int
    job_id: Optional[str] = None
    files_indexed: int = 0
    symbols_extracted: int = 0
    relationships_extracted: int = 0
    indexing_status: Optional[str] = None
    error_message: Optional[str] = None
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = Field(default="uploaded", description="Upload status")
