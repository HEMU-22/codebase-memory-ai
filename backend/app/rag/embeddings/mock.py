import hashlib
import math
from typing import List
from backend.app.rag.embeddings.base import BaseEmbeddingProvider
from backend.app.core.config import settings


class DeterministicMockEmbeddingProvider(BaseEmbeddingProvider):
    """Offline, deterministic embedding provider for tests, sandbox, and local dev.
    
    Produces normalized 1536-dimensional vectors using SHA256 projection.
    Semantically identical texts produce identical vectors; overlapping token counts
    produce higher cosine similarity. Does not require network access or API keys.
    """

    def __init__(self, dimension: int = settings.EMBEDDING_DIMENSIONS):
        self._dim = dimension

    @property
    def provider_name(self) -> str:
        return "mock"

    @property
    def dimension(self) -> int:
        return self._dim

    def _generate_vector(self, text: str) -> List[float]:
        if not text:
            return [0.0] * self._dim

        # Tokenize simply on alphanumeric words
        tokens = [t.lower() for t in text.split() if t.strip()]
        vec = [0.0] * self._dim

        # Project tokens deterministically onto vector dimensions
        for t in tokens:
            h = int(hashlib.md5(t.encode("utf-8")).hexdigest(), 16)
            idx = h % self._dim
            sign = 1.0 if ((h >> 4) & 1) == 0 else -1.0
            vec[idx] += sign

        # Global hash bias
        full_h = int(hashlib.sha256(text.encode("utf-8")).hexdigest()[:8], 16)
        vec[full_h % self._dim] += 0.5

        # L2 Normalize
        norm = math.sqrt(sum(x * x for x in vec))
        if norm > 1e-9:
            vec = [round(x / norm, 6) for x in vec]
        else:
            vec[0] = 1.0

        return vec

    async def embed_query(self, text: str) -> List[float]:
        return self._generate_vector(text)

    async def embed_documents(self, texts: List[str]) -> List[List[float]]:
        return [self._generate_vector(t) for t in texts]
