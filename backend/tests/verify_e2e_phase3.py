import asyncio
import os
from backend.app.db.session import get_session_local
from backend.app.models.schemas.projects import ProjectCreate
from backend.app.models.schemas.analysis import AnalysisTriggerRequest
from backend.app.models.schemas.search import EmbeddingsGenerationRequest, SearchRequest
from backend.app.models.schemas.chat import ChatRequest
from backend.app.models.schemas.bug_detection import BugDetectionScanRequest
from backend.app.api.v1.endpoints import projects, analysis, search, chat, bug_detection

async def main():
    SessionLocal = get_session_local()
    with SessionLocal() as db:
        # 1. Create project
        p = projects.create_project(ProjectCreate(name="E2E Phase 3 Project"), db=db)
        proj_id = p.data.id
        print("1. PROJECT CREATED:", proj_id)

        # 2. Write sample code to disk in upload directory
        upload_path = os.path.join("uploads", proj_id)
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
        with open(os.path.join(upload_path, "auth.py"), "w", encoding="utf-8") as f:
            f.write(code)

        # 3. Trigger Indexing
        t = analysis.trigger_analysis(AnalysisTriggerRequest(project_id=proj_id), db=db)
        print("2. INDEXING JOB:", t.data.job_id, "STATUS:", t.data.status, "FILES:", t.data.files_processed, "SYMBOLS:", t.data.symbols_extracted)

        # 4. Generate Embeddings (Phase 3)
        emb_res = await analysis.generate_embeddings(EmbeddingsGenerationRequest(project_id=proj_id, embedding_provider="mock"), db=db)
        print("3. EMBEDDINGS GENERATED:", emb_res.data.embeddings_generated, "CHUNKS:", emb_res.data.chunks_created)

        # 5. Semantic Search (Phase 3)
        s_res = await search.semantic_search(SearchRequest(project_id=proj_id, query="Where is token verification handled?", embedding_provider="mock"), db=db)
        print("4. SEMANTIC SEARCH RESULTS:", s_res.data.total_results, "TOP MATCH:", s_res.data.results[0].symbol_name, "SCORE:", s_res.data.results[0].score)

        # 6. AI Code Chat (Phase 3)
        c_res = await chat.query_codebase(ChatRequest(project_id=proj_id, query="Explain how token verification works", embedding_provider="mock"), db=db)
        print("5. CHAT RESPONSE MODEL:", c_res.data.model_used, "CITATIONS:", len(c_res.data.citations))
        print("   CHAT FIRST CITATION:", c_res.data.citations[0].file_path, f"Lines {c_res.data.citations[0].start_line}-{c_res.data.citations[0].end_line}")

        # 7. Bug Analysis (Phase 3)
        b_res = await bug_detection.scan_for_bugs(BugDetectionScanRequest(project_id=proj_id), db=db)
        print("6. BUG ANALYSIS ISSUES:", b_res.data.total_issues_found, "TITLES:", [i.title for i in b_res.data.issues])

        # 8. Project Memory State (Phase 3)
        m_res = projects.get_project_memory(proj_id, db=db)
        print("7. PROJECT MEMORY:", m_res.data.memory_status, "EMBEDDINGS:", m_res.data.total_embeddings)

if __name__ == "__main__":
    asyncio.run(main())
