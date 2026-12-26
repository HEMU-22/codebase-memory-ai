import httpx
from typing import List
from backend.app.rag.embeddings.base import BaseEmbeddingProvider
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger


class OpenAIEmbeddingProvider(BaseEmbeddingProvider):
    """OpenAI Embedding Provider using text-embedding-3-small / text-embedding-ada-002."""

    def __init__(
        self,
        api_key: str | None = None,
        model: str = settings.EMBEDDING_MODEL,
        dimension: int = settings.EMBEDDING_DIMENSIONS,
    ):
        self.api_key = api_key or settings.OPENAI_API_KEY
        self.model = model
        self._dim = dimension

    @property
    def provider_name(self) -> str:
        return "openai"

    @property
    def dimension(self) -> int:
        return self._dim

    async def embed_documents(self, texts: List[str]) -> List[List[float]]:
        if not self.api_key:
            raise AppException(
                "OpenAI API key is not configured. Please set OPENAI_API_KEY or use mock provider.",
                status_code=503,
            )
        if not texts:
            return []

        # Batch in sizes of 64
        batch_size = 64
        all_embeddings: List[List[float]] = []

        async with httpx.AsyncClient(timeout=30.0) as client:
            for i in range(0, len(texts), batch_size):
                batch = texts[i : i + batch_size]
                try:
                    resp = await client.post(
                        "https://api.openai.com/v1/embeddings",
                        headers={
                            "Authorization": f"Bearer {self.api_key}",
                            "Content-Type": "application/json",
                        },
                        json={"input": batch, "model": self.model},
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    embeddings = [item["embedding"] for item in data.get("data", [])]
                    all_embeddings.extend(embeddings)
                except httpx.HTTPError as exc:
                    logger.error(f"OpenAI embedding batch request failed: {exc}")
                    raise AppException(f"Embedding generation failed: {exc}", status_code=502)

        return all_embeddings

    async def embed_query(self, text: str) -> List[float]:
        res = await self.embed_documents([text])
        if not res:
            raise AppException("Failed to generate embedding for query", status_code=500)
        return res[0]
