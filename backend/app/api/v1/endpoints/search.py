from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select

from backend.app.db.session import get_db
from backend.app.models.entities import Project as ProjectEntity
from backend.app.models.schemas.common import APIResponse
from backend.app.models.schemas.search import (
    SearchRequest,
    SearchResponse,
    SearchResultChunkResponse,
)
from backend.app.rag.retrieval.vector_store import vector_store

router = APIRouter()


@router.post(
    "",
    response_model=APIResponse[SearchResponse],
    summary="Semantic Code Search",
    description="Executes project-scoped semantic search using vector similarity and hybrid lexical scoring.",
)
async def semantic_search(
    request: SearchRequest,
    db: Session = Depends(get_db),
) -> APIResponse[SearchResponse]:
    # Enforce project existence and isolation
    project = db.get(ProjectEntity, request.project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID '{request.project_id}' not found.",
        )

    results = await vector_store.search(
        db=db,
        project_id=request.project_id,
        query=request.query,
        file_path=request.file_path,
        top_k=request.top_k,
        provider_name=request.embedding_provider,
        allow_external_consent=request.allow_external_consent,
    )

    chunk_responses = [
        SearchResultChunkResponse(
            chunk_id=r.chunk_id,
            project_id=r.project_id,
            file_id=r.file_id,
            file_path=r.file_path,
            language=r.language,
            start_line=r.start_line,
            end_line=r.end_line,
            chunk_type=r.chunk_type,
            symbol_name=r.symbol_name,
            symbol_kind=r.symbol_kind,
            content=r.content,
            score=r.score,
        )
        for r in results
    ]

    return APIResponse(
        success=True,
        message=f"Found {len(chunk_responses)} matching code chunks.",
        data=SearchResponse(
            project_id=request.project_id,
            query=request.query,
            total_results=len(chunk_responses),
            results=chunk_responses,
        ),
    )
