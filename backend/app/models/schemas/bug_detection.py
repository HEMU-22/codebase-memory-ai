from typing import List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class BugDetectionScanRequest(BaseModel):
    project_id: str = Field(..., description="Project ID to run static bug analysis on")
    file_path: Optional[str] = Field(
        default=None,
        description="Optional single file path to scan. Omit to scan full codebase",
    )
    severity_filter: Optional[str] = Field(
        default=None,
        description="Optional filter by severity: low, medium, high, critical",
    )


class BugReportItem(BaseModel):
    id: str = Field(..., description="Bug identification code")
    file_path: str
    line_number: Optional[int] = None
    severity: str = Field(..., description="'low' | 'medium' | 'high' | 'critical'")
    title: str
    description: str
    suggested_fix: Optional[str] = None


class BugDetectionResponse(BaseModel):
    project_id: str
    total_issues_found: int = 0
    issues: List[BugReportItem] = Field(default_factory=list)
    scanned_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    status: str = Field(
        default="pending_implementation",
        description="Scan engine status (AST / Tree-sitter linting pending integration)",
    )
    is_placeholder: bool = Field(
        default=True,
        description="Indicates static analysis engine is pending phase 2",
    )
