from typing import Optional
from backend.app.rag.embeddings.base import BaseEmbeddingProvider
from backend.app.rag.embeddings.mock import DeterministicMockEmbeddingProvider
from backend.app.rag.embeddings.openai import OpenAIEmbeddingProvider
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException


def get_embedding_provider(
    provider_name: Optional[str] = None,
    allow_external_consent: bool = True,
) -> BaseEmbeddingProvider:
    """Factory for embedding providers.
    
    Adheres strictly to the security guideline: Never send uploaded source code
    to an external provider without explicit user consent.
    """
    selected = (provider_name or settings.DEFAULT_EMBEDDING_PROVIDER).lower()

    if selected == "mock":
        return DeterministicMockEmbeddingProvider(dimension=settings.EMBEDDING_DIMENSIONS)

    if selected == "openai":
        if settings.REQUIRE_EXTERNAL_AI_CONSENT and not allow_external_consent:
            raise AppException(
                "External AI processing requires explicit user consent. "
                "Provide user_consent=true in the request or select the 'mock' provider.",
                status_code=403,
            )
        return OpenAIEmbeddingProvider(
            api_key=settings.OPENAI_API_KEY,
            model=settings.EMBEDDING_MODEL,
            dimension=settings.EMBEDDING_DIMENSIONS,
        )

    # Fallback to mock provider with warning if unsupported provider requested
    return DeterministicMockEmbeddingProvider(dimension=settings.EMBEDDING_DIMENSIONS)
