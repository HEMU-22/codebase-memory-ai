from backend.app.api.v1.endpoints.diagnostics import (
    run_full_system_diagnostics,
    execute_safe_system_repair,
    RepairActionRequest,
)

def test_full_diagnostics(db_session):
    resp = run_full_system_diagnostics(db=db_session)
    assert resp.overall_status in ["PASS", "DEGRADED", "FAIL"]
    assert "users" in resp.metrics
    assert "projects" in resp.metrics
    assert len(resp.checks) >= 5
    assert any(c.id == "db_connectivity" for c in resp.checks)

def test_repair_init_tables(db_session):
    req = RepairActionRequest(action="init_tables")
    res = execute_safe_system_repair(req, db=db_session)
    assert res.success is True
    assert res.action == "init_tables"

def test_repair_clean_stale_jobs(db_session):
    req = RepairActionRequest(action="clean_stale_jobs")
    res = execute_safe_system_repair(req, db=db_session)
    assert res.success is True

def test_repair_seed_sample_project(db_session):
    req = RepairActionRequest(action="seed_sample_project")
    res = execute_safe_system_repair(req, db=db_session)
    assert res.success is True
    assert "Codebase Memory Core Architecture" in res.message
