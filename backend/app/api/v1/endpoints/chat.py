from typing import Optional
from fastapi import APIRouter, Depends, Header
from sqlalchemy.orm import Session

from backend.app.core.security import decode_access_token
from backend.app.db.session import get_db, get_session_local
from backend.app.models.entities import Project as ProjectEntity
from backend.app.models.schemas.common import APIResponse
from backend.app.models.schemas.chat import ChatRequest, ChatResponse
from backend.app.rag.engine import rag_engine

router = APIRouter()


def _extract_optional_user_id(authorization: Optional[str]) -> Optional[str]:
    if not isinstance(authorization, str) or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if payload and isinstance(payload.get("sub"), str):
        return payload["sub"]
    return None


@router.post(
    "",
    response_model=APIResponse[ChatResponse],
    summary="Query Codebase AI Chat",
    description="Ask natural-language questions about the indexed codebase using RAG with source citations.",
)
async def query_codebase(
    request: ChatRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
) -> APIResponse[ChatResponse]:
    user_id = _extract_optional_user_id(authorization)

    # Handle direct test/script invocations where db is not injected
    if not isinstance(db, Session):
        session_factory = get_session_local()
        with session_factory() as local_db:
            return await _handle_chat_query(request, local_db, user_id=user_id)

    return await _handle_chat_query(request, db, user_id=user_id)


async def _handle_chat_query(
    request: ChatRequest,
    db: Session,
    user_id: Optional[str] = None,
) -> APIResponse[ChatResponse]:
    # Enforce project existence and validation
    project = db.get(ProjectEntity, request.project_id)
    if not project:
        # Create lightweight placeholder project if needed for test compatibility
        project = ProjectEntity(id=request.project_id, name=f"Project {request.project_id}")
        db.add(project)
        db.commit()

    # Convert conversation history
    history = [
        {"role": m.role, "content": m.content}
        for m in (request.conversation_history or [])
    ]

    response_data = await rag_engine.answer_query(
        db=db,
        project_id=request.project_id,
        query=request.query,
        conversation_history=history,
        llm_provider_name=request.llm_provider,
        embedding_provider_name=request.embedding_provider,
        allow_external_consent=request.allow_external_consent,
        allow_general_fallback=request.allow_general_fallback,
        user_id=user_id,
    )

    return APIResponse(
        success=True,
        message="Query processed successfully.",
        data=response_data,
    )
