from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class GraphNodePosition(BaseModel):
    x: float = 0.0
    y: float = 0.0


class GraphNode(BaseModel):
    id: str = Field(..., description="Unique node ID (e.g., file path or symbol identifier)")
    type: str = Field(default="file", description="Node type: 'file', 'class', 'function', 'module'")
    data: Dict[str, Any] = Field(
        default_factory=dict,
        description="Node properties such as label, language, symbol name, line count",
    )
    position: Optional[GraphNodePosition] = Field(
        default=None,
        description="Layout coordinates for React Flow",
    )


class GraphEdge(BaseModel):
    id: str = Field(..., description="Unique edge ID")
    source: str = Field(..., description="Source node ID")
    target: str = Field(..., description="Target node ID")
    label: Optional[str] = Field(None, description="Relationship type: 'imports', 'calls', 'inherits', 'defines'")
    type: str = Field(default="default", description="React Flow edge type ('smoothstep', 'straight', etc.)")


class CodeGraphResponse(BaseModel):
    project_id: str
    nodes: List[GraphNode] = Field(default_factory=list)
    edges: List[GraphEdge] = Field(default_factory=list)
    total_nodes: int = 0
    total_edges: int = 0
    status: str = Field(
        default="pending_implementation",
        description="Status of dependency/AST graph generator",
    )
    is_placeholder: bool = Field(
        default=True,
        description="Indicates graph extraction pipeline is pending implementation",
    )
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
