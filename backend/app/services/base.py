"""Service layer abstract bases and interfaces.

This modular layer isolates domain logic (parsing, indexing, LLM reasoning, graph generation, storage)
from the HTTP/FastAPI delivery mechanism.
"""

from abc import ABC, abstractmethod
from typing import Any, Dict, List, Optional


class BaseService:
    """Base class for all business logic services."""
    pass


class BaseParserService(ABC):
    """Abstract interface for AST code parsing and symbol extraction."""

    @abstractmethod
    def parse_file(self, file_path: str, content: bytes) -> Dict[str, Any]:
        """Parse source code into AST and extract functions, classes, imports."""
        pass


class BaseLLMService(ABC):
    """Provider-agnostic interface for LLM completions and reasoning."""

    @abstractmethod
    async def generate_response(
        self,
        prompt: str,
        context_chunks: List[str],
        conversation_history: Optional[List[Dict[str, str]]] = None,
    ) -> str:
        """Generate an AI response using retrieved context."""
        pass


class BaseEmbeddingService(ABC):
    """Provider-agnostic interface for generating vector embeddings."""

    @abstractmethod
    async def generate_embedding(self, text: str) -> List[float]:
        """Compute high-dimensional vector embeddings for code chunks."""
        pass
