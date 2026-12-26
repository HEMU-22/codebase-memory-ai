import pytest
from fastapi import HTTPException
from backend.app.api.v1.endpoints import advanced, projects
from backend.app.models.schemas.projects import ProjectCreate
from backend.app.models.schemas.advanced import MultilingualExplanationRequest
from backend.app.models.entities import File as FileEntity, CodeSymbol as SymbolEntity, CodeRelationship as RelationshipEntity


def test_advanced_features_suite(db_session):
    # 1. Setup a test project with files, symbols, and relationships
    proj_resp = projects.create_project(
        ProjectCreate(
            name="Advanced Test Codebase",
            description="Testing impact radar, x-ray, onboarding, health, multilingual and pre-change risk",
        ),
        db=db_session,
    )
    assert proj_resp.success is True
    project_id = proj_resp.data.id

    # Add mock files
    file_fe = FileEntity(
        id="fe-1",
        project_id=project_id,
        path="frontend/src/components/App.tsx",
        filename="App.tsx",
        extension=".tsx",
        language="typescript",
        line_count=120,
    )
    file_be = FileEntity(
        id="be-1",
        project_id=project_id,
        path="backend/app/api/endpoints.py",
        filename="endpoints.py",
        extension=".py",
        language="python",
        line_count=180,
    )
    file_db = FileEntity(
        id="db-1",
        project_id=project_id,
        path="backend/app/db/session.py",
        filename="session.py",
        extension=".py",
        language="python",
        line_count=60,
    )
    db_session.add_all([file_fe, file_be, file_db])

    # Add symbols (including a complex function > 25 lines)
    sym_1 = SymbolEntity(
        id="sym-1",
        project_id=project_id,
        file_id="be-1",
        name="process_code_data",
        kind="function",
        start_line=10,
        end_line=55,
        signature="def process_code_data(data: dict) -> bool:",
    )
    sym_2 = SymbolEntity(
        id="sym-2",
        project_id=project_id,
        file_id="fe-1",
        name="AppRoot",
        kind="class",
        start_line=1,
        end_line=20,
        signature="export const AppRoot: React.FC = () => {",
    )
    db_session.add_all([sym_1, sym_2])

    # Add relationships: frontend references backend symbol
    rel_1 = RelationshipEntity(
        id="rel-1",
        project_id=project_id,
        file_id="fe-1",
        source_symbol_id="sym-2",
        target_symbol_id="sym-1",
        target_name="process_code_data",
        relationship_type="calls",
        line_number=15,
    )
    db_session.add(rel_1)
    db_session.commit()

    # -------------------------------------------------------------------------
    # TEST 1: Code Impact Radar
    # -------------------------------------------------------------------------
    radar_res = advanced.get_code_impact_radar(
        project_id=project_id,
        target="process_code_data",
        db=db_session,
    )
    assert radar_res.success is True
    assert radar_res.data.target_identifier == "process_code_data"
    assert "frontend/src/components/App.tsx" in radar_res.data.directly_dependent_files
    assert radar_res.data.total_dependents >= 1
    assert len(radar_res.data.dependency_paths) >= 1

    # Non-existent project returns 404
    with pytest.raises(HTTPException) as exc_info:
        advanced.get_code_impact_radar(project_id="non-existent-proj", target="target", db=db_session)
    assert exc_info.value.status_code == 404

    # -------------------------------------------------------------------------
    # TEST 2: Project X-Ray
    # -------------------------------------------------------------------------
    xray_res = advanced.get_project_xray(project_id=project_id, db=db_session)
    assert xray_res.success is True
    assert xray_res.data.total_files == 3
    layer_names = [l.name for l in xray_res.data.layers]
    assert "Frontend Layer" in layer_names
    assert "Backend & API Services" in layer_names
    assert "Database & Storage Layer" in layer_names
    assert len(xray_res.data.key_relationships) >= 3

    # -------------------------------------------------------------------------
    # TEST 3: AI Developer Onboarding Guide
    # -------------------------------------------------------------------------
    onboard_res = advanced.get_onboarding_guide(
        project_id=project_id,
        level="Beginner",
        db=db_session,
    )
    assert onboard_res.success is True
    assert onboard_res.data.project_name == "Advanced Test Codebase"
    assert onboard_res.data.level == "Beginner"
    assert len(onboard_res.data.guided_path) >= 3

    # -------------------------------------------------------------------------
    # TEST 4: Code Health Monitor (Honesty & Unfabricated Coverage)
    # -------------------------------------------------------------------------
    health_res = advanced.get_code_health(project_id=project_id, db=db_session)
    assert health_res.success is True
    assert health_res.data.total_files == 3
    assert health_res.data.maintainability_index > 0
    # Must NOT fabricate coverage
    assert health_res.data.test_coverage_percentage is None
    assert health_res.data.coverage_available is False
    assert len(health_res.data.complex_functions) == 1
    assert health_res.data.complex_functions[0]["name"] == "process_code_data"

    # -------------------------------------------------------------------------
    # TEST 5: Multilingual Code Explanation (English & Telugu)
    # -------------------------------------------------------------------------
    # English
    en_req = MultilingualExplanationRequest(
        project_id=project_id,
        file_path="backend/app/api/endpoints.py",
        symbol_name="process_code_data",
        language="English",
        level="Intermediate",
    )
    en_res = advanced.explain_code_multilingual(request=en_req, db=db_session)
    assert en_res.success is True
    assert "backend/app/api/endpoints.py" in en_res.data.explanation
    assert "def process_code_data" in en_res.data.preserved_code_snippet

    # Telugu (programming syntax preserved, explanation in Telugu)
    te_req = MultilingualExplanationRequest(
        project_id=project_id,
        file_path="backend/app/api/endpoints.py",
        symbol_name="process_code_data",
        language="Telugu",
        level="Beginner",
    )
    te_res = advanced.explain_code_multilingual(request=te_req, db=db_session)
    assert te_res.success is True
    assert "ఈ కోడ్" in te_res.data.explanation
    assert "def process_code_data" in te_res.data.preserved_code_snippet

    # -------------------------------------------------------------------------
    # TEST 6: Pre-Change Risk Assessment
    # -------------------------------------------------------------------------
    risk_res = advanced.get_pre_change_risk(
        project_id=project_id,
        target="process_code_data",
        db=db_session,
    )
    assert risk_res.success is True
    assert risk_res.data.target == "process_code_data"
    assert "frontend/src/components/App.tsx" in risk_res.data.affected_files
    # Honest: static risk, tests not executed
    assert risk_res.data.tests_executed is False
    assert len(risk_res.data.suggested_verification_steps) > 0
