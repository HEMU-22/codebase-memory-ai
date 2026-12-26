from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class AnalysisTriggerRequest(BaseModel):
    project_id: str = Field(..., description="Project ID to analyze")
    target_paths: Optional[List[str]] = Field(
        default=None,
        description="Optional list of specific files or directories to analyze (defaults to whole project)",
    )
    languages: Optional[List[str]] = Field(
        default=None,
        description="Optional language filters (e.g., ['python', 'typescript'])",
    )


class AnalysisJobResponse(BaseModel):
    job_id: str = Field(..., description="Unique analysis job identifier")
    project_id: str
    status: str = Field(..., description="'pending' | 'running' | 'completed' | 'failed'")
    total_files: int = 0
    files_processed: int = 0
    symbols_extracted: int = 0
    relationships_extracted: int = 0
    error_message: Optional[str] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class CodeAnalysisSummary(BaseModel):
    project_id: str
    job_id: Optional[str] = None
    total_files_analyzed: int = 0
    total_lines_of_code: int = 0
    languages_detected: Dict[str, int] = Field(
        default_factory=dict,
        description="Language distribution by file count",
    )
    symbols_extracted: int = 0
    relationships_extracted: int = 0
    status: str = Field(
        default="completed",
        description="Analysis status",
    )
    analyzed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class FileItemResponse(BaseModel):
    id: str
    project_id: str
    path: str
    filename: str
    extension: str
    language: str
    size_bytes: int
    line_count: int
    status: str
    error_message: Optional[str] = None
    created_at: datetime


class SymbolItemResponse(BaseModel):
    id: str
    project_id: str
    file_id: str
    name: str
    kind: str
    return_type: Optional[str] = None
    parameters: Optional[Any] = None
    signature: Optional[str] = None
    docstring: Optional[str] = None
    start_line: int
    end_line: int
    start_col: int = 0
    end_col: int = 0
    parent_symbol_id: Optional[str] = None
    created_at: datetime


class RelationshipItemResponse(BaseModel):
    id: str
    project_id: str
    file_id: str
    source_symbol_id: Optional[str] = None
    target_symbol_id: Optional[str] = None
    relationship_type: str
    target_name: str
    line_number: Optional[int] = None
    metadata_json: Optional[Any] = None
    created_at: datetime
