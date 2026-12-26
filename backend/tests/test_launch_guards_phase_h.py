import os
import uuid
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from backend.app.core.config import Settings, validate_production_secrets, settings
from backend.app.core.key_store import save_provider_key
from backend.app.db.session import init_db, get_session_local
from backend.app.main import app
from backend.app.models.entities.ai_usage import AIUsageEvent
from backend.app.models.entities.project import Project
from backend.app.models.entities.provider_key import ProviderKey
from backend.app.sandbox.runner import SandboxRunError, run_language_command

init_db()
client = TestClient(app)


def test_production_guard_refuses_debug_true():
    cfg = Settings(
        ENVIRONMENT="production",
        DEBUG=True,
        SECRET_KEY="a-very-strong-unique-production-secret-key-1234",
        CORS_ORIGINS=["https://app.example.com"],
        BYOK_MASTER_KEY=Fernet.generate_key().decode("utf-8"),
    )
    with pytest.raises(RuntimeError, match="DEBUG"):
        validate_production_secrets(cfg)


def test_production_guard_refuses_localhost_cors():
    cfg = Settings(
        ENVIRONMENT="production",
        DEBUG=False,
        SECRET_KEY="a-very-strong-unique-production-secret-key-1234",
        CORS_ORIGINS=["http://localhost:5173"],
        BYOK_MASTER_KEY=Fernet.generate_key().decode("utf-8"),
    )
    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        validate_production_secrets(cfg)


def test_production_guard_refuses_missing_byok_master_key():
    cfg = Settings(
        ENVIRONMENT="production",
        DEBUG=False,
        SECRET_KEY="a-very-strong-unique-production-secret-key-1234",
        CORS_ORIGINS=["https://app.example.com"],
        BYOK_MASTER_KEY=None,
    )
    with pytest.raises(RuntimeError, match="BYOK_MASTER_KEY"):
        validate_production_secrets(cfg)


def test_production_guard_accepts_valid_production_config():
    cfg = Settings(
        ENVIRONMENT="production",
        DEBUG=False,
        SECRET_KEY="a-very-strong-unique-production-secret-key-1234",
        CORS_ORIGINS=["https://app.example.com"],
        BYOK_MASTER_KEY=Fernet.generate_key().decode("utf-8"),
    )
    validate_production_secrets(cfg)


def test_hosted_production_disables_local_code_execution(monkeypatch):
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    with pytest.raises(SandboxRunError) as exc_info:
        run_language_command("python", "python", ["-c", "print(1)"], trusted=True)
    assert exc_info.value.code == "hosted_execution_disabled"
    assert exc_info.value.status_code == 403


def test_account_deletion_removes_user_projects_uploads_keys_and_usage():
    email = f"del_{uuid.uuid4().hex[:8]}@example.com"
    reg = client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": "DeleteMePass123!", "full_name": "Delete Tester"},
    )
    assert reg.status_code == 200, reg.text
    token = reg.json()["access_token"]
    user_id = reg.json()["user"]["id"]

    # Create a project, an upload folder, an encrypted key, and a usage row for this user
    db = get_session_local()()
    proj_id = str(uuid.uuid4())
    upload_dir = os.path.join(settings.UPLOAD_DIR, proj_id)
    os.makedirs(upload_dir, exist_ok=True)
    with open(os.path.join(upload_dir, "sample.py"), "w", encoding="utf-8") as fp:
        fp.write("print('bye')\n")

    try:
        db.add(Project(id=proj_id, name="To Delete", owner_id=user_id, status="ready"))
        save_provider_key(db, "openai", "sk-test-delete-me-key-1234567890", user_id=user_id)
        db.add(
            AIUsageEvent(
                user_id=user_id,
                provider="gemini",
                model="gemini-2.5-flash",
                tokens=25,
                latency_ms=10.0,
                outcome="success",
            )
        )
        db.commit()
    finally:
        db.close()

    res = client.delete("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["deleted"] is True
    assert body["projects_removed"] == 1
    assert body["keys_removed"] == 1
    assert body["usage_events_removed"] == 1
    assert not os.path.exists(upload_dir)

    # Verify DB rows are gone and /me no longer succeeds
    db2 = get_session_local()()
    try:
        assert db2.query(Project).filter(Project.id == proj_id).first() is None
        assert db2.query(ProviderKey).filter(ProviderKey.user_id == user_id).count() == 0
        assert db2.query(AIUsageEvent).filter(AIUsageEvent.user_id == user_id).count() == 0
    finally:
        db2.close()

    after = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert after.status_code in (401, 404)
