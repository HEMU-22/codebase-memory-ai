import pytest
from fastapi.testclient import TestClient

from backend.app.assistant.service import run_assistant_action, run_design_review, sanitize_prompt_context
from backend.app.languages.registry import (
    LANGUAGE_REGISTRY,
    detect_language_for_path,
    is_command_allowed,
)
from backend.app.main import app
from backend.app.sandbox.runner import MAX_OUTPUT_BYTES, SandboxRunError, _truncate_output, run_language_command

client = TestClient(app)


def test_tier1_languages_have_pinned_images_and_no_latest():
    tier1 = [lang for lang in LANGUAGE_REGISTRY if lang.tier == 1]
    expected = {"python", "javascript", "typescript", "java", "c", "cpp", "go", "rust", "sql"}
    assert expected.issubset({l.id for l in tier1})

    for lang in tier1:
        assert lang.runner_image, f"{lang.id} missing pinned runner_image"
        assert ":latest" not in lang.runner_image, f"{lang.id} must not use :latest"
        assert "@sha256:" in lang.runner_image, f"{lang.id} must be pinned by digest"
        assert lang.default_command, f"{lang.id} missing default_command"
        assert len(lang.allowed_commands) >= 1


def test_unknown_extension_falls_back_to_plaintext_tier3():
    spec = detect_language_for_path("notes.unknownext")
    assert spec.id == "plaintext"
    assert spec.tier == 3


def test_run_command_allowlist_blocks_arbitrary_executables():
    assert is_command_allowed("python", "python") is True
    assert is_command_allowed("python", "rm") is False
    assert is_command_allowed("markdown", "node") is False

    with pytest.raises(SandboxRunError) as exc:
        run_language_command("python", "curl", ["https://evil.example"], trusted=True)
    assert exc.value.code == "command_not_allowed"

    with pytest.raises(SandboxRunError) as exc2:
        run_language_command("markdown", "node", ["-e", "1"], trusted=True)
    assert exc2.value.code == "run_not_available"


def test_output_truncation_at_1mb_cap():
    big = "A" * (MAX_OUTPUT_BYTES + 5000)
    out, truncated = _truncate_output(big)
    assert truncated is True
    assert "[output truncated at 1 MB limit]" in out


def test_timeout_kills_runaway_process():
    res = run_language_command(
        lang_id="python",
        executable="python",
        args=["-c", "import time; time.sleep(5)"],
        timeout_seconds=1,
        trusted=True,
    )
    assert res["timed_out"] is True
    assert res["exit_code"] == -1
    assert res["sandbox_mode"] == "local_restricted_fallback"


def test_secret_redaction_and_diff_only_assistant_actions():
    secret = "ghp_" + "Z" * 32
    clean = sanitize_prompt_context(f"const token = '{secret}'")
    assert secret not in clean
    assert "[REDACTED" in clean

    act = run_assistant_action("docstring", "app.py", "def f(): pass")
    assert act["requires_apply"] is True
    assert act["diff_text"].startswith("--- app.py")

    review = run_design_review("Card.tsx", '<div style="color:#777777;background:#888888"><img src="x" /></div>')
    assert review["verification_status"] == "[unverified: no visual check]"
    assert len(review["contrast_checks"]) >= 1
    assert any(s["category"] == "accessibility" for s in review["suggestions"])


def test_ws2_endpoints_respond_cleanly():
    r_langs = client.get("/api/v1/languages")
    assert r_langs.status_code == 200
    assert len(r_langs.json()["data"]["languages"]) >= 15

    r_act = client.post(
        "/api/v1/assistant/action",
        json={"action": "explain", "file_path": "app.py", "code": "print('hi')"},
    )
    assert r_act.status_code == 200

    r_design = client.post(
        "/api/v1/assistant/design-review",
        json={"file_path": "Page.tsx", "code": '<div className="outline-none" style={{color:"#111111",background:"#222222"}} />'},
    )
    assert r_design.status_code == 200
    assert r_design.json()["data"]["verification_status"] == "[unverified: no visual check]"
