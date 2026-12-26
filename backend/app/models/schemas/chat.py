from typing import Any, Dict, List, Optional
from datetime import datetime, timezone
from pydantic import BaseModel, Field


class ChatMessage(BaseModel):
    role: str = Field(..., description="Role: 'user', 'assistant', or 'system'")
    content: str = Field(..., description="Message text")
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SourceCitation(BaseModel):
    file_path: str
    start_line: Optional[int] = None
    end_line: Optional[int] = None
    snippet: Optional[str] = None
    kind: str = "source"
    page_number: Optional[int] = None
    citation_label: Optional[str] = None


class ChatRequest(BaseModel):
    project_id: str = Field(..., description="Project context identifier")
    query: str = Field(..., min_length=1, description="Question or prompt about the codebase")
    conversation_history: Optional[List[ChatMessage]] = Field(
        default_factory=list,
        description="Prior conversation history for multi-turn context",
    )
    llm_provider: Optional[str] = Field(
        default=None,
        description="Optional provider override (e.g. openai, anthropic, gemini)",
    )
    embedding_provider: Optional[str] = Field(
        default=None,
        description="Optional embedding provider override (e.g. mock, openai)",
    )
    allow_external_consent: bool = Field(
        default=True,
        description="Explicit user consent to query external AI providers",
    )
    allow_general_fallback: bool = Field(
        default=False,
        description="When True (e.g. Voice Assistant), routes general or unindexed questions through AIGateway instead of stopping at insufficient evidence.",
    )


class ChatResponse(BaseModel):
    project_id: str
    query: str
    response: str = Field(
        ...,
        description="AI response or placeholder status informing of pending RAG pipeline integration",
    )
    citations: List[SourceCitation] = Field(
        default_factory=list,
        description="Cited source files used in context generation",
    )
    model_used: Optional[str] = None
    provider_used: Optional[str] = None
    fallback_triggered: bool = False
    offline_mode: bool = False
    fallback_reason: Optional[str] = None
    capabilities_used: Optional[Dict[str, Any]] = None
    is_placeholder: bool = Field(
        default=True,
        description="Indicates whether this is a structured placeholder pending RAG engine wiring",
    )
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
