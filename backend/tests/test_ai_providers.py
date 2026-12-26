from backend.app.rag.llm.factory import get_llm_provider
from backend.app.api.v1.endpoints.ai_providers import (
    list_ai_providers,
    check_provider_connection,
    ProviderTestRequest,
)


def test_llm_provider_factory_resolution():
    """Verify that all supported LLM providers resolve correctly via factory."""
    groq = get_llm_provider("groq")
    assert groq.provider_name == "groq"

    ollama = get_llm_provider("ollama")
    assert ollama.provider_name == "ollama"

    openrouter = get_llm_provider("openrouter")
    assert openrouter.provider_name == "openrouter"

    mock_prov = get_llm_provider("mock")
    assert mock_prov.provider_name == "mock"
    assert mock_prov.is_configured is True


def test_ai_providers_list_endpoint():
    """Verify list_ai_providers returns all provider metadata."""
    res = list_ai_providers()
    assert res.default_provider is not None
    assert len(res.providers) >= 6
    prov_ids = [p.id for p in res.providers]
    assert "gemini" in prov_ids
    assert "groq" in prov_ids
    assert "ollama" in prov_ids
    assert "openrouter" in prov_ids
    assert "mock" in prov_ids


def test_ai_provider_test_endpoint():
    """Verify check_provider_connection executes connection checks."""
    # Test mock provider
    res_mock = check_provider_connection(ProviderTestRequest(provider="mock"))
    assert res_mock.provider == "mock"
    assert res_mock.status == "online"
    assert res_mock.latency_ms is not None

    # Test unconfigured provider without key
    res_groq = check_provider_connection(ProviderTestRequest(provider="groq"))
    assert res_groq.provider == "groq"
    assert res_groq.status in ["online", "unconfigured", "offline"]
