import statistics
import time

from backend.app.editor.lsp.context import build_completion_context
from backend.app.editor.lsp.diagnostics import MAX_DIAGNOSTICS_PER_FILE, analyze_diagnostics
from backend.app.editor.lsp.quickfix import generate_code_actions
from backend.app.editor.lsp.server import EditorLSPServer


def _run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as exc:
        return exc.value
    raise RuntimeError("Coroutine yielded unexpectedly")


def test_context_builder_window_and_secret_redaction():
    lines = [f"x_{i} = {i}" for i in range(100)]
    lines[2] = "import os"
    lines[50] = 'api_key = "sk-super-secret-value-1234567890"'
    lines[65] = "def compute_total(a, b):"
    src = "\n".join(lines)

    ctx = build_completion_context("sample.py", src, line=65, character=24, redact_secrets=True)
    assert "import os" in ctx.imports
    assert any("compute_total" in s for s in ctx.nearby_symbols)
    assert "sk-super-secret-value-1234567890" not in ctx.prefix_window
    assert "[REDACTED_SECRET]" in ctx.prefix_window
    assert ctx.at_end_of_line is True
    assert ctx.in_unfinished_block is True
    assert len(ctx.prefix_window.splitlines()) <= 61
    assert len(ctx.suffix_window.splitlines()) <= 21


def test_completion_cache_hit_miss_and_stale_cancellation():
    srv = EditorLSPServer()
    code = "def greet(name):\n"

    # First call: miss
    r1 = _run_coro(srv.complete("a.py", code, line=0, character=len(code.strip()), seq=5, provider_name="mock"))
    assert r1["cached"] is False
    assert r1["cancelled"] is False
    assert len(r1["items"]) == 1

    # Second identical call: cache hit
    r2 = _run_coro(srv.complete("a.py", code, line=0, character=len(code.strip()), seq=6, provider_name="mock"))
    assert r2["cached"] is True
    assert r2["provider_used"] == "cache"

    # Older seq must be cancelled immediately
    r3 = _run_coro(srv.complete("a.py", code, line=0, character=len(code.strip()), seq=2, provider_name="mock"))
    assert r3["cancelled"] is True
    assert r3["items"] == []


def test_diagnostics_speed_cap_and_active_line_suppression():
    # Syntax error detected well under 150 ms
    t0 = time.perf_counter()
    diag = analyze_diagnostics("broken.py", "def bad(:\n    return 1\n", include_active_line=True)
    elapsed_ms = (time.perf_counter() - t0) * 1000
    assert elapsed_ms < 150.0
    assert any(d["code"] == "SYNTAX" for d in diag["diagnostics"])

    # Active line suppression while typing
    noisy = "try:\n    x = 1\nexcept:\n    pass\n"
    suppressed = analyze_diagnostics("app.py", noisy, active_line=2, include_active_line=False)
    assert all(d["range"]["start"]["line"] != 2 for d in suppressed["diagnostics"])

    shown = analyze_diagnostics("app.py", noisy, active_line=2, include_active_line=True)
    assert any(d["code"] == "CODE-001" for d in shown["diagnostics"])

    # Noise cap at 20 diagnostics per file
    many_bad = "\n".join(["except:" for _ in range(35)])
    capped = analyze_diagnostics("many.py", many_bad, include_active_line=True)
    assert len(capped["diagnostics"]) == MAX_DIAGNOSTICS_PER_FILE
    assert capped["truncated"] is True


def test_quickfix_bare_except_yields_parseable_replacement():
    src = "try:\n    x = 1\nexcept:\n    pass\n"
    actions = generate_code_actions("fixme.py", src, line=2, diagnostic_code="CODE-001")
    fix = next(a for a in actions if a["kind"] == "quickfix")
    assert "except Exception as exc:" in fix["edit"]["newText"]
    assert fix["verification_status"] == "Partially verified"
    assert "-except:" in fix["diff_text"]
    assert "+except Exception as exc:" in fix["diff_text"]


def test_completion_latency_p50_under_800ms_mock():
    srv = EditorLSPServer()
    latencies = []
    for i in range(50):
        code = f"def fn_{i}(x):\n"
        t0 = time.perf_counter()
        _run_coro(srv.complete(f"f_{i}.py", code, line=0, character=len(code.strip()), seq=i + 1, provider_name="mock"))
        latencies.append((time.perf_counter() - t0) * 1000)

    p50 = statistics.median(latencies)
    assert p50 < 800.0
