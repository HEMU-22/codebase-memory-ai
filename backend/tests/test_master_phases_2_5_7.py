import os
import shutil
import subprocess
import tempfile

import pytest
from fastapi.testclient import TestClient

from backend.app.core.config import Settings, validate_production_secrets
from backend.app.main import app
from backend.app.services.git_output import GitOutputError, apply_patches_to_git_branch
from backend.app.services.metrics_service import get_metrics_summary, record_event

client = TestClient(app)


# --- Phase 2: Production SECRET_KEY guard ---
def test_production_refuses_default_secret_key():
    cfg = Settings(ENVIRONMENT="production", SECRET_KEY="dev-insecure-default-change-me")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        validate_production_secrets(cfg)

    strong = Settings(
        ENVIRONMENT="production",
        DEBUG=False,
        SECRET_KEY="a" * 32,
        CORS_ORIGINS=["https://app.example.com"],
        BYOK_MASTER_KEY="dGVzdC1tYXN0ZXIta2V5LXZhbHVlLTI0LWNoYXJz",
    )
    validate_production_secrets(strong)  # must not raise


# --- Phase 5: Git branch output & secret scan ---
def test_git_branch_commits_only_approved_patches_and_blocks_secrets():
    tmp = tempfile.mkdtemp(prefix="cmai-git-test-")
    try:
        subprocess.run(["git", "init"], cwd=tmp, check=True, stdout=subprocess.DEVNULL)
        with open(os.path.join(tmp, "README.md"), "w", encoding="utf-8") as fp:
            fp.write("# Demo\n")
        subprocess.run(["git", "add", "README.md"], cwd=tmp, check=True)
        subprocess.run(
            [
                "git",
                "-c", "user.name=Test",
                "-c", "user.email=test@example.com",
                "commit", "-m", "init",
            ],
            cwd=tmp,
            check=True,
            stdout=subprocess.DEVNULL,
        )

        # Secret scan must block export
        secret = "ghp_" + "S" * 32
        with pytest.raises(GitOutputError) as exc:
            apply_patches_to_git_branch(tmp, "ai/bad", [{"path": "leak.py", "content": secret, "message": "bad"}])
        assert exc.value.code == "secret_detected"

        # Clean approved patches commit to new branch
        res = apply_patches_to_git_branch(
            tmp,
            "ai/theme-update",
            [
                {"path": "theme.css", "content": ":root { --accent: #80E6AE; }\n", "message": "update accent"},
                {"path": "notes.txt", "content": "ok\n", "message": "add notes"},
            ],
        )
        assert res.mode == "git_branch"
        assert res.branch_name == "ai/theme-update"
        assert res.commits_created == 2

        log = subprocess.run(["git", "log", "--oneline", "-n", "2"], cwd=tmp, text=True, stdout=subprocess.PIPE)
        assert "add notes" in log.stdout
        assert "update accent" in log.stdout
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# --- Phase 7: Local metrics events & rates ---
def test_local_metrics_events_and_rates(monkeypatch, tmp_path):
    db_file = tmp_path / "metrics.db"
    monkeypatch.setenv("CMAI_METRICS_DB", str(db_file))

    # Below minimum sample size -> "not enough data"
    record_event("suggestion_accepted", project_id="p1", meta={"language": "python"})
    s1 = get_metrics_summary("p1")
    assert s1["acceptance_rate"]["label"] == "not enough data"

    # Reach n=5 -> exact rate math
    record_event("suggestion_accepted", project_id="p1")
    record_event("suggestion_accepted", project_id="p1")
    record_event("suggestion_rejected", project_id="p1")
    record_event("suggestion_rejected", project_id="p1")
    s2 = get_metrics_summary("p1")
    assert s2["acceptance_rate"]["sample_size"] == 5
    assert s2["acceptance_rate"]["rate"] == pytest.approx(0.6, rel=1e-3)
    assert s2["acceptance_rate"]["label"] == "60.0%"

    # API endpoint responds
    assert client.get("/api/v1/metrics/summary").status_code == 200
