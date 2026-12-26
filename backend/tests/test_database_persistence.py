import uuid
import pytest
from sqlalchemy import select, func
from backend.app.models.entities import (
    User,
    Project,
    File as FileEntity,
    CodeSymbol as SymbolEntity,
    CodeRelationship as RelationshipEntity,
    AnalysisJob as JobEntity,
    Embedding as EmbeddingEntity,
)


def test_user_project_relationship(db_session):
    """User creation and foreign key project linkage."""
    user = User(
        id=str(uuid.uuid4()),
        email="developer@example.com",
        hashed_password="secure_hash_placeholder",
        full_name="Lead Architect",
    )
    db_session.add(user)
    db_session.commit()

    project = Project(
        id=str(uuid.uuid4()),
        name="Architecture Core",
        owner_id=user.id,
    )
    db_session.add(project)
    db_session.commit()

    db_session.refresh(user)
    assert len(user.projects) == 1
    assert user.projects[0].name == "Architecture Core"


def test_project_data_isolation_and_cascade(db_session):
    """Verifies that project data is strictly isolated and cascaded on deletion."""
    # Create Project 1
    p1 = Project(id="proj-alpha", name="Project Alpha")
    f1 = FileEntity(
        id="f-alpha-1",
        project_id="proj-alpha",
        path="main.py",
        filename="main.py",
        extension=".py",
        language="python",
    )
    s1 = SymbolEntity(
        id="sym-alpha-1",
        project_id="proj-alpha",
        file_id="f-alpha-1",
        name="alpha_func",
        kind="function",
        start_line=1,
        end_line=5,
    )
    r1 = RelationshipEntity(
        id="rel-alpha-1",
        project_id="proj-alpha",
        file_id="f-alpha-1",
        relationship_type="calls",
        target_name="sys.exit",
    )
    db_session.add_all([p1, f1, s1, r1])

    # Create Project 2
    p2 = Project(id="proj-beta", name="Project Beta")
    f2 = FileEntity(
        id="f-beta-1",
        project_id="proj-beta",
        path="index.ts",
        filename="index.ts",
        extension=".ts",
        language="typescript",
    )
    s2 = SymbolEntity(
        id="sym-beta-1",
        project_id="proj-beta",
        file_id="f-beta-1",
        name="beta_func",
        kind="function",
        start_line=10,
        end_line=20,
    )
    db_session.add_all([p2, f2, s2])
    db_session.commit()

    # Query Project 1 symbols: must NOT see Project 2 symbols
    p1_symbols = db_session.query(SymbolEntity).filter(SymbolEntity.project_id == "proj-alpha").all()
    assert len(p1_symbols) == 1
    assert p1_symbols[0].name == "alpha_func"

    # Query Project 2 symbols: must NOT see Project 1 symbols
    p2_symbols = db_session.query(SymbolEntity).filter(SymbolEntity.project_id == "proj-beta").all()
    assert len(p2_symbols) == 1
    assert p2_symbols[0].name == "beta_func"

    # Delete Project 1: verify cascade delete
    db_session.delete(p1)
    db_session.commit()

    assert db_session.get(Project, "proj-alpha") is None
    assert db_session.get(FileEntity, "f-alpha-1") is None
    assert db_session.get(SymbolEntity, "sym-alpha-1") is None
    assert db_session.get(RelationshipEntity, "rel-alpha-1") is None

    # Project 2 data must remain intact!
    assert db_session.get(Project, "proj-beta") is not None
    assert db_session.get(FileEntity, "f-beta-1") is not None
    assert db_session.get(SymbolEntity, "sym-beta-1") is not None
