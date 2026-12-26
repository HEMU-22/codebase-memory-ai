from abc import ABC, abstractmethod
from typing import AsyncIterator, Dict, List, Optional
from pydantic import BaseModel

from backend.app.rag.llm.capabilities import ProviderCapabilities, get_capabilities


class LLMResponse(BaseModel):
    content: str
    model_name: str
    provider: str
    tokens_used: Optional[int] = None
    finish_reason: Optional[str] = None
    fallback_triggered: bool = False
    offline_mode: bool = False
    fallback_reason: Optional[str] = None
    requested_provider: Optional[str] = None


class BaseLLMProvider(ABC):
    """Abstract interface for LLM completion providers."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        pass

    @property
    @abstractmethod
    def is_configured(self) -> bool:
        """Returns True if the provider has the necessary credentials to execute requests."""
        pass

    @property
    def capabilities(self) -> ProviderCapabilities:
        """Capability metadata for task-aware routing."""
        return get_capabilities(self.provider_name)

    @abstractmethod
    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        """Generates completion for conversation messages."""
        pass

    async def stream_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> AsyncIterator[str]:
        """Optional streaming hook; defaults to emitting a full completion chunk."""
        result = await self.generate_response(messages, temperature=temperature, max_tokens=max_tokens)
        yield result.content
