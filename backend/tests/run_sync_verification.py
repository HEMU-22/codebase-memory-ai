def drive(coro):
    try:
        coro.send(None)
    except StopIteration as e:
        return e.value
    raise RuntimeError("Did not complete synchronously")

import os
from backend.app.db.session import get_session_local
from backend.app.models.schemas.projects import ProjectCreate
from backend.app.models.schemas.analysis import AnalysisTriggerRequest
from backend.app.models.schemas.search import EmbeddingsGenerationRequest, SearchRequest
from backend.app.models.schemas.chat import ChatRequest
from backend.app.models.schemas.bug_detection import BugDetectionScanRequest
from backend.app.api.v1.endpoints import projects, analysis, search, chat, bug_detection

SessionLocal = get_session_local()
with SessionLocal() as db:
    p = projects.create_project(ProjectCreate(name='E2E Phase 3 Project'), db=db)
    proj_id = p.data.id
    print('1. PROJECT CREATED:', proj_id)

    upload_path = os.path.join('uploads', proj_id)
    os.makedirs(upload_path, exist_ok=True)
    code = (
        "class Authenticator:\n"
        "    def verify_token(self, token: str) -> bool:\n"
        "        if not token:\n"
        "            return False\n"
        "        return True\n\n"
        "def handle_login(username: str, secret: str):\n"
        "    eval('2 + 2')\n"
        "    api_key = 'abcdef1234567890'\n"
        "    return Authenticator().verify_token('sample_token')\n"
    )
    with open(os.path.join(upload_path, 'auth.py'), 'w', encoding='utf-8') as f:
        f.write(code)

    t = analysis.trigger_analysis(AnalysisTriggerRequest(project_id=proj_id), db=db)
    print('2. INDEXING JOB:', t.data.job_id, 'FILES:', t.data.files_processed, 'SYMBOLS:', t.data.symbols_extracted)

    emb_res = drive(analysis.generate_embeddings(EmbeddingsGenerationRequest(project_id=proj_id, embedding_provider='mock'), db=db))
    print('3. EMBEDDINGS:', emb_res.data.embeddings_generated, 'CHUNKS:', emb_res.data.chunks_created)

    s_res = drive(search.semantic_search(SearchRequest(project_id=proj_id, query='token verification', embedding_provider='mock'), db=db))
    print('4. SEARCH RESULTS:', s_res.data.total_results, 'TOP MATCH:', s_res.data.results[0].symbol_name, 'SCORE:', s_res.data.results[0].score)

    c_res = drive(chat.query_codebase(ChatRequest(project_id=proj_id, query='Explain how token verification works', embedding_provider='mock'), db=db))
    print('5. CHAT MODEL:', c_res.data.model_used, 'CITATIONS:', len(c_res.data.citations))
    print('   CITATION FILE:', c_res.data.citations[0].file_path, f'Lines {c_res.data.citations[0].start_line}-{c_res.data.citations[0].end_line}')

    b_res = drive(bug_detection.scan_for_bugs(BugDetectionScanRequest(project_id=proj_id), db=db))
    print('6. BUGS FOUND:', b_res.data.total_issues_found, 'TITLES:', [i.title for i in b_res.data.issues])

    m_res = projects.get_project_memory(proj_id, db=db)
    print('7. MEMORY STATE:', m_res.data.memory_status, 'EMBEDDINGS:', m_res.data.total_embeddings)
