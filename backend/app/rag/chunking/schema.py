from pydantic import BaseModel, Field
from typing import Optional, Dict, Any


class CodeChunk(BaseModel):
    """Normalized code chunk for semantic indexing and retrieval."""
    id: str
    project_id: str
    file_id: str
    symbol_id: Optional[str] = None
    file_path: str
    language: str
    start_line: int
    end_line: int
    chunk_type: str = Field(..., description="'symbol' | 'module' | 'sliding_window'")
    symbol_name: Optional[str] = None
    symbol_kind: Optional[str] = None
    content: str
    metadata: Dict[str, Any] = Field(default_factory=dict)
