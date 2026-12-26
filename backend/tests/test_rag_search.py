import pytest
import os
from backend.app.rag.chunking.schema import CodeChunk
from backend.app.rag.retrieval.vector_store import vector_store
from backend.app.models.entities import Project, File as FileEntity
from backend.app.rag.engine import rag_engine


def _run_coro(coro):
    try:
        coro.send(None)
    except StopIteration as e:
        return e.value
    raise RuntimeError("Coroutine did not complete synchronously")


def test_vector_indexing_and_semantic_search(db_session):
    # Setup test project and file
    proj = Project(name="RAG Search Test Project", description="Testing semantic retrieval")
    db_session.add(proj)
    db_session.commit()

    file_rec = FileEntity(
        project_id=proj.id,
        path="auth/jwt.py",
        filename="jwt.py",
        extension=".py",
        language="python",
        size_bytes=150,
        line_count=10,
    )
    db_session.add(file_rec)
    db_session.commit()

    # Index chunks
    chunk1 = CodeChunk(
        id="c-auth-1",
        project_id=proj.id,
        file_id=file_rec.id,
        file_path="auth/jwt.py",
        language="python",
        start_line=1,
        end_line=5,
        chunk_type="symbol",
        symbol_name="verify_jwt_token",
        symbol_kind="function",
        content="def verify_jwt_token(token: str):\n    return jwt.decode(token, secret_key)\n",
    )
    chunk2 = CodeChunk(
        id="c-auth-2",
        project_id=proj.id,
        file_id=file_rec.id,
        file_path="auth/jwt.py",
        language="python",
        start_line=6,
        end_line=10,
        chunk_type="symbol",
        symbol_name="create_refresh_token",
        symbol_kind="function",
        content="def create_refresh_token(user_id: str):\n    return jwt.encode({'sub': user_id})\n",
    )

    indexed_count = _run_coro(vector_store.index_chunks(db_session, [chunk1, chunk2], provider_name="mock"))
    assert indexed_count == 2

    # Query search
    results = _run_coro(vector_store.search(
        db=db_session,
        project_id=proj.id,
        query="Where is jwt token verification implemented?",
        top_k=2,
        provider_name="mock",
    ))
    assert len(results) >= 1
    assert results[0].file_path == "auth/jwt.py"
    assert "verify_jwt_token" in results[0].content


def test_cross_project_isolation(db_session):
    # Project A
    proj_a = Project(name="Project Alpha")
    proj_b = Project(name="Project Beta")
    db_session.add_all([proj_a, proj_b])
    db_session.commit()

    file_a = FileEntity(
        project_id=proj_a.id,
        path="secret_alpha.py",
        filename="secret_alpha.py",
        extension=".py",
        language="python",
        size_bytes=50,
        line_count=5,
    )
    file_b = FileEntity(
        project_id=proj_b.id,
        path="secret_beta.py",
        filename="secret_beta.py",
        extension=".py",
        language="python",
        size_bytes=50,
        line_count=5,
    )
    db_session.add_all([file_a, file_b])
    db_session.commit()

    chunk_a = CodeChunk(
        id="c-alpha",
        project_id=proj_a.id,
        file_id=file_a.id,
        file_path="secret_alpha.py",
        language="python",
        start_line=1,
        end_line=5,
        chunk_type="module",
        content="ALPHA_PROPRIETARY_ALGORITHM = 42\n",
    )
    _run_coro(vector_store.index_chunks(db_session, [chunk_a], provider_name="mock"))

    # Searching Project Beta for Alpha's secret should return EMPTY (Strict project isolation)
    results_beta = _run_coro(vector_store.search(
        db=db_session,
        project_id=proj_b.id,
        query="ALPHA_PROPRIETARY_ALGORITHM",
        top_k=5,
        provider_name="mock",
    ))
    assert len(results_beta) == 0


def test_empty_retrieval_insufficient_evidence(db_session):
    proj = Project(name="Empty Project")
    db_session.add(proj)
    db_session.commit()

    chat_resp = _run_coro(rag_engine.answer_query(
        db=db_session,
        project_id=proj.id,
        query="Explain the caching system",
        embedding_provider_name="mock",
    ))
    assert "insufficient evidence" in chat_resp.response.lower()
    assert len(chat_resp.citations) == 0
