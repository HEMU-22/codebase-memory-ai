from typing import List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class SearchRequest(BaseModel):
    project_id: str = Field(..., description="Project context identifier")
    query: str = Field(..., min_length=1, description="Search terms or natural language query")
    file_path: Optional[str] = Field(default=None, description="Optional filter to single file path")
    top_k: int = Field(default=5, ge=1, le=50, description="Maximum number of chunks to return")
    embedding_provider: Optional[str] = Field(default=None, description="Embedding provider: mock or openai")
    allow_external_consent: bool = Field(default=True, description="Explicit user consent for external AI")


class SearchResultChunkResponse(BaseModel):
    chunk_id: str
    project_id: str
    file_id: str
    file_path: str
    language: str
    start_line: int
    end_line: int
    chunk_type: str
    symbol_name: Optional[str] = None
    symbol_kind: Optional[str] = None
    content: str
    score: float


class SearchResponse(BaseModel):
    project_id: str
    query: str
    total_results: int
    results: List[SearchResultChunkResponse] = Field(default_factory=list)


class EmbeddingsGenerationRequest(BaseModel):
    project_id: str = Field(..., description="Project ID to chunk and generate embeddings for")
    embedding_provider: Optional[str] = Field(default=None, description="mock or openai")
    allow_external_consent: bool = Field(default=True, description="Explicit user consent for external AI")


class EmbeddingsGenerationResponse(BaseModel):
    project_id: str
    files_chunked: int
    chunks_created: int
    embeddings_generated: int
    status: str
    provider: str


class ProjectMemoryResponse(BaseModel):
    project_id: str
    total_files_indexed: int
    total_symbols_extracted: int
    total_relationships: int
    total_embeddings: int
    embedding_model: str
    vector_dimension: int
    memory_status: str
