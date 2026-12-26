from typing import Generic, Optional, TypeVar, List
from pydantic import BaseModel, Field
from datetime import datetime, timezone

T = TypeVar("T")


class APIResponse(BaseModel, Generic[T]):
    """Standard API response wrapper."""
    success: bool = Field(default=True, description="Indicates if the request succeeded")
    message: str = Field(default="Operation completed successfully", description="Status message")
    data: Optional[T] = Field(default=None, description="Response payload")


class PaginatedData(BaseModel, Generic[T]):
    """Standard paginated container."""
    items: List[T] = Field(default_factory=list, description="Paginated items")
    total: int = Field(default=0, description="Total count matching query")
    limit: int = Field(default=50, description="Items per page")
    offset: int = Field(default=0, description="Current offset")
    has_more: bool = Field(default=False, description="Whether more items exist")


class ErrorDetails(BaseModel):
    message: str
    status_code: int
    details: Optional[dict] = None


class DatabaseHealthInfo(BaseModel):
    status: str
    engine: str
    latency_ms: float
    pgvector_enabled: bool
    tables_accessible: bool
    info: Optional[str] = None


class HealthResponse(BaseModel):
    """Health check payload."""
    status: str = Field(default="healthy", description="Current service health status")
    project: str = Field(default="Codebase Memory AI", description="Project name")
    version: str = Field(..., description="API version")
    environment: str = Field(..., description="Environment (development, production)")
    database: Optional[DatabaseHealthInfo] = Field(default=None, description="Database connection health")
    timestamp: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc),
        description="Current server UTC timestamp",
    )
