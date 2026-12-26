from fastapi import APIRouter
from backend.app.api.v1.endpoints import (
    health,
    auth,
    projects,
    upload,
    analysis,
    chat,
    bug_detection,
    code_graph,
    search,
    advanced,
    ai_providers,
    diagnostics,
    live_assist,
    website_intel,
    editor_lsp,
    redesign_studio,
    workspace,
    assistant_ws2,
    metrics,
    shared_ai,
)

api_router = APIRouter()

api_router.include_router(health.router, tags=["Health"])
api_router.include_router(auth.router, prefix="/auth", tags=["Authentication"])
api_router.include_router(projects.router, prefix="/projects", tags=["Projects"])
api_router.include_router(upload.router, prefix="/upload", tags=["Uploads"])
api_router.include_router(analysis.router, prefix="/analysis", tags=["Code Analysis"])
api_router.include_router(chat.router, prefix="/chat", tags=["AI Chat"])
api_router.include_router(bug_detection.router, prefix="/bugs", tags=["Bug Detection"])
api_router.include_router(code_graph.router, prefix="/graph", tags=["Code Graph"])
api_router.include_router(search.router, prefix="/search", tags=["Semantic Search"])
api_router.include_router(advanced.router, prefix="/advanced", tags=["Advanced Features"])
api_router.include_router(ai_providers.router, prefix="/ai", tags=["AI Providers"])
api_router.include_router(diagnostics.router, prefix="/diagnostics", tags=["System Diagnostics"])
api_router.include_router(live_assist.router, prefix="/live-assist", tags=["Live Assist & Verification"])
api_router.include_router(website_intel.router, prefix="/website-intel", tags=["Website Intelligence"])
api_router.include_router(editor_lsp.router, prefix="/editor", tags=["Inline Editor LSP"])
api_router.include_router(redesign_studio.router, prefix="/redesign", tags=["Project Redesign Studio"])
api_router.include_router(workspace.router, prefix="/workspace", tags=["Code & Site Workspace"])
api_router.include_router(assistant_ws2.router, tags=["Language Registry, Assistant & Sandbox"])
api_router.include_router(metrics.router, prefix="/metrics", tags=["Local Metrics"])
api_router.include_router(shared_ai.router, prefix="/ai/shared", tags=["Shared Free-Tier AI"])
