import pytest

from backend.app.core.exceptions import AppException
from backend.app.rag.llm.base import LLMResponse
from backend.app.rag.llm.gateway import AIGateway
from backend.app.services.live_assist_service import (
    classify_intent,
    live_assist_service,
)
from backend.app.services.verification_engine import verification_engine


def _run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as exc:
        return exc.value
    raise RuntimeError("Coroutine yielded unexpectedly")


def test_intent_classification_variants():
    assert classify_intent("def foo(x):\n    pass\n", 1) == "incomplete_function"
    assert classify_intent("# TODO: implement discount\nx = 1\n", 1) == "todo_marker"
    assert classify_intent("if x > 0:\n", 1) == "unfinished_block"
    assert classify_intent("def a(:\n", 1, lint_messages=["SyntaxError: invalid syntax"]) == "syntax_error"
    assert classify_intent("x = 1\n", 1, recent_edits=["e1", "e2", "e3"]) == "logic_stuck"


def test_verification_layer_syntax_error_is_unverified():
    res = verification_engine.verify_change(
        file_path="broken.py",
        proposed_content="def oops(:\n    return 1\n",
        run_external_tools=False,
    )
    assert res.status == "Unverified"
    assert "python_ast_syntax" in res.failing_checks
    assert any(not ev.passed and "SyntaxError" in ev.output_excerpt for ev in res.evidence)


def test_verification_layer_valid_python_without_tests_is_partially_verified():
    res = verification_engine.verify_change(
        file_path="clean.py",
        proposed_content="def add(a: int, b: int) -> int:\n    return a + b\n",
        run_external_tools=False,
    )
    assert res.status == "Partially verified"
    assert all(ev.passed for ev in res.evidence)


def test_verification_layer_high_static_issue_is_unverified():
    res = verification_engine.verify_change(
        file_path="risky.py",
        proposed_content="def run(x):\n    return eval(x)\n",
        run_external_tools=False,
    )
    assert res.status == "Unverified"
    assert "static_bug_analyzer" in res.failing_checks


def test_live_assist_pause_apply_hash_guard_and_undo(db_session, monkeypatch):
    live_assist_service.reset_rate_limits_for_tests()

    async def _mock_gateway(self, **kwargs):
        return LLMResponse(
            content="offline",
            model_name="deterministic-code-mock-v1",
            provider="mock",
            offline_mode=True,
        )

    monkeypatch.setattr(AIGateway, "generate", _mock_gateway)

    original = "def calc(x):\n    pass\n"
    res = _run_coro(
        live_assist_service.analyze_pause(
            db=db_session,
            file_path="scratch/calc.py",
            content=original,
            cursor_line=1,
            force=False,
        )
    )
    assert res["triggered"] is True
    assert res["intent"] == "incomplete_function"
    assert len(res["proposals"]) >= 2

    # Same context should be deduplicated
    dup = _run_coro(
        live_assist_service.analyze_pause(
            db=db_session,
            file_path="scratch/calc.py",
            content=original,
            cursor_line=1,
            force=False,
        )
    )
    assert dup["triggered"] is False

    # Pick a proposal with a diff
    prop = next(p for p in res["proposals"] if p["diff_text"])

    # Applying against a MODIFIED file must fail with 409 conflict
    with pytest.raises(AppException) as exc:
        live_assist_service.apply_proposal(
            db=db_session,
            proposal_id=prop["id"],
            current_content=original + "\n# changed\n",
        )
    assert exc.value.status_code == 409

    # Applying against matching hash succeeds
    applied = live_assist_service.apply_proposal(
        db=db_session,
        proposal_id=prop["id"],
        current_content=original,
    )
    assert applied["status"] == "applied"

    # Undo restores exact original content
    undone = live_assist_service.undo_proposal(db=db_session, proposal_id=prop["id"])
    assert undone["status"] == "reverted"
    assert undone["restored_content"] == original


def test_live_assist_snooze_and_idle_clamp():
    live_assist_service.reset_rate_limits_for_tests()
    cfg = live_assist_service.update_settings(idle_seconds=99, daily_budget=25)
    assert cfg["idle_seconds"] == 10
    cfg_low = live_assist_service.update_settings(idle_seconds=1)
    assert cfg_low["idle_seconds"] == 5

    snoozed = live_assist_service.snooze_file("a.py", True)
    assert "a.py" in snoozed
    unsnoozed = live_assist_service.snooze_file("a.py", False)
    assert "a.py" not in unsnoozed
