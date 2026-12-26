from typing import Optional, List
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class ProjectBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Project name")
    description: Optional[str] = Field(None, max_length=500, description="Project description")
    repository_url: Optional[str] = Field(None, description="Optional remote repository URL")


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    repository_url: Optional[str] = None


class ProjectResponse(ProjectBase):
    id: str = Field(..., description="Unique project identifier (UUID)")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = Field(default="initialized", description="Project processing status")
    total_files: int = Field(default=0, description="Total files tracked in project")
    source_files: int = Field(default=0, description="Source code files tracked in project")
    document_files: int = Field(default=0, description="Indexed PDF document files tracked in project")
