import pytest
from cryptography.fernet import Fernet

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.key_store import (
    delete_provider_key,
    get_default_provider,
    list_key_statuses,
    reset_fernet_cache,
    resolve_provider_api_key,
    save_provider_key,
    set_default_provider,
)
from backend.app.models.entities.provider_key import ProviderKey
from backend.app.api.v1.endpoints.ai_providers import (
    SetDefaultProviderRequest,
    SetProviderKeyRequest,
    get_provider_keys,
    list_ai_providers,
    remove_provider_key,
    update_default_provider,
    upsert_provider_key,
)
from backend.app.rag.llm.base import LLMResponse
from backend.app.rag.llm.capabilities import get_capabilities
from backend.app.rag.llm.factory import get_llm_provider
from backend.app.rag.llm.gateway import AIGateway
from backend.app.rag.llm.local_bridge import LocalBridgeLLMProvider
from backend.app.rag.llm.mistral import MistralLLMProvider
from backend.app.rag.llm.ollama import OllamaLLMProvider
from backend.app.rag.llm.openai import OpenAILLMProvider
from backend.app.rag.llm.groq import GroqLLMProvider


def _run_coro(coro):
    """Runs async coroutines synchronously for Windows sandbox compatibility."""
    try:
        coro.send(None)
    except StopIteration as exc:
        return exc.value
    raise RuntimeError("Coroutine yielded unexpectedly (performed real async I/O)")


@pytest.fixture
def isolated_env(monkeypatch):
    """Clears all env API keys and uses an ephemeral Fernet master key for tests."""
    test_master = Fernet.generate_key().decode("utf-8")
    monkeypatch.setattr(settings, "BYOK_MASTER_KEY", test_master)
    monkeypatch.setattr(settings, "OPENAI_API_KEY", None)
    monkeypatch.setattr(settings, "ANTHROPIC_API_KEY", None)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", None)
    monkeypatch.setattr(settings, "GROQ_API_KEY", None)
    monkeypatch.setattr(settings, "OPENROUTER_API_KEY", None)
    monkeypatch.setattr(settings, "MISTRAL_API_KEY", None)
    monkeypatch.setattr(settings, "LOCAL_BRIDGE_URL", None)
    reset_fernet_cache()
    yield
    reset_fernet_cache()


def test_no_key_configured_reports_false_and_none(db_session, isolated_env):
    statuses = list_key_statuses(db_session)
    assert len(statuses) >= 6
    for s in statuses:
        assert s["configured"] is False
        assert s["source"] == "none"
        assert s["needs_reentry"] is False

    resp = get_provider_keys(authorization=None, db=db_session)
    assert all(k.configured is False for k in resp.keys)


def test_save_key_encrypted_write_only_and_never_echoed(db_session, isolated_env):
    secret = "sk-test-super-secret-value-987654321"
    write_resp = upsert_provider_key(
        SetProviderKeyRequest(provider="mistral", api_key=secret, default_model="codestral-latest"),
        authorization=None,
        db=db_session,
    )
    assert write_resp.provider == "mistral"
    assert write_resp.configured is True
    assert write_resp.source == "byok"
    assert secret not in write_resp.model_dump_json()

    # Stored row in DB must be Fernet ciphertext, never plaintext
    row = db_session.query(ProviderKey).filter(ProviderKey.provider == "mistral").first()
    assert row is not None
    assert row.encrypted_key is not None
    assert row.encrypted_key != secret
    assert secret not in row.encrypted_key

    # GET /keys must never return plaintext or even prefixes
    list_resp = get_provider_keys(authorization=None, db=db_session)
    raw_json = list_resp.model_dump_json()
    assert secret not in raw_json
    assert secret[:8] not in raw_json
    mistral_entry = next(k for k in list_resp.keys if k.provider == "mistral")
    assert mistral_entry.configured is True
    assert mistral_entry.source == "byok"
    assert mistral_entry.default_model == "codestral-latest"

    # In-memory backend resolution decrypts cleanly
    assert resolve_provider_api_key("mistral", db=db_session) == secret

    # Delete removes key cleanly
    del_resp = remove_provider_key("mistral", authorization=None, db=db_session)
    assert del_resp.deleted is True
    assert del_resp.configured is False
    assert resolve_provider_api_key("mistral", db=db_session) is None


def test_invalid_master_key_flags_needs_reentry(db_session, isolated_env, monkeypatch):
    save_provider_key(db_session, "openai", "sk-initial-key")

    # Rotate master key to a different valid Fernet key -> decrypt should fail safely
    monkeypatch.setattr(settings, "BYOK_MASTER_KEY", Fernet.generate_key().decode("utf-8"))
    reset_fernet_cache()

    assert resolve_provider_api_key("openai", db=db_session) is None
    statuses = list_key_statuses(db_session)
    openai_status = next(s for s in statuses if s["provider"] == "openai")
    assert openai_status["configured"] is False
    assert openai_status["needs_reentry"] is True


def test_default_provider_persistence_and_factory_resolution(db_session, isolated_env):
    res = update_default_provider(
        SetDefaultProviderRequest(provider="mistral"),
        authorization=None,
        db=db_session,
    )
    assert res.default_provider == "mistral"
    assert get_default_provider(db_session) == "mistral"

    save_provider_key(db_session, "mistral", "mistral-test-key", default_model="codestral-latest")
    prov = get_llm_provider(db=db_session)
    assert isinstance(prov, MistralLLMProvider)
    assert prov.is_configured is True

    bridge = get_llm_provider("local_bridge", db=db_session)
    assert isinstance(bridge, LocalBridgeLLMProvider)

    # Capabilities metadata check
    caps = get_capabilities("mistral")
    assert caps.supports_streaming is True
    assert caps.supports_json_mode is True
    assert caps.max_context_tokens == 256000


def test_fallback_chain_unconfigured_to_mock_offline(db_session, isolated_env, monkeypatch):
    # Ensure local Ollama & bridge report unreachable so fallback reaches mock synchronously
    async def _down(self):
        return False

    monkeypatch.setattr(OllamaLLMProvider, "check_health", _down)
    monkeypatch.setattr(LocalBridgeLLMProvider, "check_health", _down)

    gw = AIGateway()
    resp = _run_coro(
        gw.generate(
            messages=[{"role": "user", "content": "Explain main.py"}],
            db=db_session,
            preferred="openai",
            allow_auto_fallback=True,
        )
    )
    assert resp.provider == "mock"
    assert resp.requested_provider == "openai"
    assert resp.fallback_triggered is True
    assert resp.offline_mode is True
    assert resp.fallback_reason is not None
    assert "openai" in resp.fallback_reason


def test_fallback_chain_failing_preferred_uses_next_configured_without_secret_leak(
    db_session, isolated_env, monkeypatch
):
    secret_groq = "gsk_super_secret_do_not_leak"
    secret_openai = "sk_super_secret_do_not_leak"
    save_provider_key(db_session, "groq", secret_groq)
    save_provider_key(db_session, "openai", secret_openai)

    async def _groq_fail(self, messages, temperature=0.2, max_tokens=2048):
        raise AppException("Groq completion error: HTTP 503", status_code=503)

    async def _openai_ok(self, messages, temperature=0.2, max_tokens=2048):
        return LLMResponse(
            content="Answer from OpenAI fallback",
            model_name="gpt-4o-mini",
            provider="openai",
        )

    monkeypatch.setattr(GroqLLMProvider, "generate_response", _groq_fail)
    monkeypatch.setattr(OpenAILLMProvider, "generate_response", _openai_ok)

    gw = AIGateway()
    resp = _run_coro(
        gw.generate(
            messages=[{"role": "user", "content": "Where is auth?"}],
            db=db_session,
            preferred="groq",
            allow_auto_fallback=True,
        )
    )
    assert resp.provider == "openai"
    assert resp.content == "Answer from OpenAI fallback"
    assert resp.requested_provider == "groq"
    assert resp.fallback_triggered is True
    assert resp.offline_mode is False
    assert secret_groq not in (resp.fallback_reason or "")
    assert secret_openai not in (resp.fallback_reason or "")


def test_fallback_respects_consent_gate_and_uses_local_or_mock(
    db_session, isolated_env, monkeypatch
):
    save_provider_key(db_session, "groq", "gsk_configured_but_blocked_by_consent")

    async def _ollama_healthy(self):
        return True

    async def _ollama_ok(self, messages, temperature=0.2, max_tokens=2048):
        return LLMResponse(
            content="Local Ollama answer",
            model_name="qwen2.5-coder:7b",
            provider="ollama",
        )

    monkeypatch.setattr(OllamaLLMProvider, "check_health", _ollama_healthy)
    monkeypatch.setattr(OllamaLLMProvider, "generate_response", _ollama_ok)

    gw = AIGateway()
    resp = _run_coro(
        gw.generate(
            messages=[{"role": "user", "content": "Explain parser"}],
            db=db_session,
            preferred="groq",
            allow_external_consent=False,
            allow_auto_fallback=True,
        )
    )
    assert resp.provider == "ollama"
    assert resp.content == "Local Ollama answer"
    assert resp.fallback_triggered is True
    assert resp.offline_mode is False


def test_list_ai_providers_includes_mistral_and_local_bridge_with_capabilities(db_session, isolated_env):
    res = list_ai_providers(authorization=None, db=db_session)
    ids = [p.id for p in res.providers]
    assert "mistral" in ids
    assert "local_bridge" in ids
    for p in res.providers:
        assert p.capabilities is not None
        assert p.capabilities.max_context_tokens > 0


def test_auto_pipeline_orders_gemini_before_groq_and_falls_back_on_blank(
    db_session, isolated_env, monkeypatch
):
    from backend.app.rag.llm.gemini import GeminiLLMProvider

    save_provider_key(db_session, "gemini", "gem_test_key")
    save_provider_key(db_session, "groq", "gsk_test_key")

    gw = AIGateway()
    chain = gw.build_fallback_chain(preferred="auto", db=db_session)
    assert chain[0] == "gemini"
    assert chain[1] == "groq"

    # Simulate Gemini returning blank text -> must automatically fall back to Groq
    async def _gemini_blank(self, messages, temperature=0.2, max_tokens=2048):
        return LLMResponse(content="   ", model_name="gemini-3-flash-preview", provider="gemini")

    async def _groq_ok(self, messages, temperature=0.2, max_tokens=2048):
        return LLMResponse(content="Groq answered cleanly", model_name="openai/gpt-oss-120b", provider="groq")

    monkeypatch.setattr(GeminiLLMProvider, "generate_response", _gemini_blank)
    monkeypatch.setattr(GroqLLMProvider, "generate_response", _groq_ok)

    resp = _run_coro(
        gw.generate(
            messages=[{"role": "user", "content": "Hello"}],
            db=db_session,
            preferred="auto",
            allow_auto_fallback=True,
        )
    )
    assert resp.provider == "groq"
    assert resp.requested_provider == "gemini"
    assert resp.fallback_triggered is True
    assert resp.content == "Groq answered cleanly"
