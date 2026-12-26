import pytest
from backend.app.rag.embeddings.mock import DeterministicMockEmbeddingProvider
from backend.app.rag.embeddings.factory import get_embedding_provider
from backend.app.rag.retrieval.vector_store import cosine_similarity
from backend.app.core.exceptions import AppException


def test_deterministic_mock_embedding():
    provider = DeterministicMockEmbeddingProvider(dimension=1536)
    assert provider.provider_name == "mock"
    assert provider.dimension == 1536

    # Test identical queries generate identical vectors
    vec1 = provider._generate_vector("authenticate user with token")
    vec2 = provider._generate_vector("authenticate user with token")
    assert len(vec1) == 1536
    assert vec1 == vec2

    # Test cosine similarity calculation
    sim_identical = cosine_similarity(vec1, vec2)
    assert pytest.approx(sim_identical, 0.001) == 1.0

    # Test different text similarity is lower
    vec3 = provider._generate_vector("database migration sql table")
    sim_different = cosine_similarity(vec1, vec3)
    assert sim_different < 0.95


def test_consent_security_gate():
    # Attempting to load external provider without consent should fail if consent required
    with pytest.raises(AppException) as exc_info:
        get_embedding_provider(provider_name="openai", allow_external_consent=False)
    assert exc_info.value.status_code == 403
