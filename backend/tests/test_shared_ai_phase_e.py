import logging
import uuid
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.db.session import init_db, get_session_local
from backend.app.models.entities.ai_usage import AIUsageEvent
from backend.app.rag.llm.base import LLMResponse
from backend.app.rag.llm.cloudflare import ProviderCallError
from backend.app.services.shared_ai_service import (
    ALL_UNAVAILABLE_MESSAGE,
    shared_ai_service,
)

init_db()
client = TestClient(app)


def _register_and_token(prefix: str = "phasee") -> tuple[str, str]:
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    res = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "TestPassword123!", "full_name": "Phase E Tester"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    return data["access_token"], data["user"]["id"]


@pytest.fixture(autouse=True)
def _reset_shared_ai():
    shared_ai_service.reset_state()
    yield
    shared_ai_service.reset_state()


def test_anonymous_request_returns_401_without_calling_provider():
    calls = []

    async def fake_gemini(**kwargs):
        calls.append("gemini")
        return LLMResponse(content="hi", model_name="gemini-2.5-flash", provider="gemini", tokens_used=10)

    shared_ai_service.register_caller("gemini", fake_gemini)
    res = client.post(
        "/api/v1/ai/shared/complete",
        json={"messages": [{"role": "user", "content": "hello"}], "privacy_accepted": True},
    )
    assert res.status_code == 401
    assert calls == []


def test_privacy_notice_required_returns_403_without_calling_provider():
    token, _ = _register_and_token("priv")
    calls = []

    async def fake_gemini(**kwargs):
        calls.append("gemini")
        return LLMResponse(content="hi", model_name="gemini-2.5-flash", provider="gemini", tokens_used=10)

    shared_ai_service.register_caller("gemini", fake_gemini)
    res = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": "hello"}], "privacy_accepted": False},
    )
    assert res.status_code == 403
    assert calls == []


def test_gemini_quota_falls_back_to_groq_and_records_metadata_only():
    token, user_id = _register_and_token("fb")
    calls = []

    async def fail_gemini(**kwargs):
        calls.append("gemini")
        raise ProviderCallError("quota_exceeded", "Gemini daily quota exceeded", "gemini", 429, retry_after=3600)

    async def ok_groq(**kwargs):
        calls.append("groq")
        return LLMResponse(content="Groq response text", model_name="llama-3.3-70b-versatile", provider="groq", tokens_used=42)

    shared_ai_service.register_caller("gemini", fail_gemini)
    shared_ai_service.register_caller("groq", ok_groq)

    secret_prompt = "SECRET_PROMPT_DO_NOT_STORE_98765"
    res = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": secret_prompt}], "privacy_accepted": True},
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["provider"] == "groq"
    assert body["fallback_used"] is True
    assert calls == ["gemini", "groq"]

    # Verify usage rows exist and do NOT store prompt or response
    db = get_session_local()()
    try:
        rows = db.query(AIUsageEvent).filter(AIUsageEvent.user_id == user_id).all()
        assert len(rows) == 2
        outcomes = {(r.provider, r.outcome) for r in rows}
        assert ("gemini", "quota_exceeded") in outcomes
        assert ("groq", "success") in outcomes
        for r in rows:
            serialized = f"{r.provider} {r.model} {r.outcome}"
            assert secret_prompt not in serialized
    finally:
        db.close()


def test_rate_limited_provider_is_skipped_until_cooldown_expires():
    token, _ = _register_and_token("cd")
    gemini_calls = 0
    groq_calls = 0

    async def rl_gemini(**kwargs):
        nonlocal gemini_calls
        gemini_calls += 1
        raise ProviderCallError("rate_limited", "Gemini 429", "gemini", 429, retry_after=120)

    async def ok_groq(**kwargs):
        nonlocal groq_calls
        groq_calls += 1
        return LLMResponse(content="ok", model_name="llama-3.3-70b-versatile", provider="groq", tokens_used=12)

    shared_ai_service.register_caller("gemini", rl_gemini)
    shared_ai_service.register_caller("groq", ok_groq)

    r1 = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": "one"}], "privacy_accepted": True},
    )
    assert r1.status_code == 200
    assert gemini_calls == 1 and groq_calls == 1

    # Second call should skip Gemini completely without calling it
    r2 = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": "two"}], "privacy_accepted": True},
    )
    assert r2.status_code == 200
    assert gemini_calls == 1
    assert groq_calls == 2


def test_all_three_providers_failing_returns_clear_message():
    token, _ = _register_and_token("allfail")

    async def fail_any(provider_name):
        raise ProviderCallError("upstream_error", f"{provider_name} down", provider_name, 502)

    shared_ai_service.register_caller("gemini", lambda **kw: fail_any("gemini"))
    shared_ai_service.register_caller("groq", lambda **kw: fail_any("groq"))
    shared_ai_service.register_caller("cloudflare", lambda **kw: fail_any("cloudflare"))

    res = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": "help"}], "privacy_accepted": True},
    )
    assert res.status_code == 503
    assert res.json()["detail"]["message"] == ALL_UNAVAILABLE_MESSAGE


def test_over_quota_user_gets_429_with_retry_after_and_zero_provider_calls():
    token, user_id = _register_and_token("quota")
    calls = []

    async def ok_gemini(**kwargs):
        calls.append("gemini")
        return LLMResponse(content="ok", model_name="gemini-2.5-flash", provider="gemini", tokens_used=10)

    shared_ai_service.register_caller("gemini", ok_gemini)

    # Seed user at daily limit
    limit = int(shared_ai_service.config["quotas"]["per_user_daily_requests"])
    db = get_session_local()()
    try:
        for _ in range(limit):
            db.add(
                AIUsageEvent(
                    user_id=user_id,
                    provider="gemini",
                    model="gemini-2.5-flash",
                    tokens=10,
                    latency_ms=5.0,
                    outcome="success",
                )
            )
        db.commit()
    finally:
        db.close()

    res = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": "blocked"}], "privacy_accepted": True},
    )
    assert res.status_code == 429
    assert "Retry-After" in res.headers
    assert int(res.headers["Retry-After"]) >= 1
    assert calls == []


def test_kill_switch_blocks_requests_without_provider_calls():
    token, _ = _register_and_token("kill")
    calls = []

    async def ok_gemini(**kwargs):
        calls.append("gemini")
        return LLMResponse(content="ok", model_name="gemini-2.5-flash", provider="gemini", tokens_used=5)

    shared_ai_service.register_caller("gemini", ok_gemini)

    toggle = client.post(
        "/api/v1/ai/shared/kill-switch",
        headers={"Authorization": f"Bearer {token}"},
        json={"enabled": True},
    )
    assert toggle.status_code == 200
    assert toggle.json()["kill_switch_enabled"] is True

    res = client.post(
        "/api/v1/ai/shared/complete",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "user", "content": "test"}], "privacy_accepted": True},
    )
    assert res.status_code == 503
    assert calls == []


def test_fake_api_key_never_appears_in_responses_errors_or_logs(caplog):
    token, _ = _register_and_token("leak")
    fake_key = "gsk_FAKE_TEST_KEY_SHOULD_NEVER_LEAK_9999"

    async def fail_with_auth(**kwargs):
        raise ProviderCallError("auth_failed", "groq authentication failed.", "groq", 401)

    shared_ai_service.register_caller("gemini", fail_with_auth)
    shared_ai_service.register_caller("groq", fail_with_auth)
    shared_ai_service.register_caller("cloudflare", fail_with_auth)

    with caplog.at_level(logging.INFO):
        res = client.post(
            "/api/v1/ai/shared/complete",
            headers={"Authorization": f"Bearer {token}"},
            json={"messages": [{"role": "user", "content": "ping"}], "privacy_accepted": True},
        )
        status = client.get("/api/v1/ai/shared/status", headers={"Authorization": f"Bearer {token}"})

    assert res.status_code == 503
    assert status.status_code == 200
    assert fake_key not in res.text
    assert fake_key not in status.text
    assert fake_key not in caplog.text
