import uuid
from typing import Optional
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends, status
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from backend.app.db.session import get_db
from backend.app.models.entities import (
    Project as ProjectEntity,
    AnalysisJob as JobEntity,
    File as FileEntity,
    CodeSymbol as SymbolEntity,
    CodeRelationship as RelationshipEntity,
)
from backend.app.models.schemas.common import APIResponse
from backend.app.models.schemas.analysis import (
    AnalysisTriggerRequest,
    AnalysisJobResponse,
    CodeAnalysisSummary,
)
from backend.app.models.schemas.search import (
    EmbeddingsGenerationRequest,
    EmbeddingsGenerationResponse,
)
from backend.app.rag.chunking.chunker import code_chunker
from backend.app.rag.retrieval.vector_store import vector_store
from backend.app.services.indexer import indexer_service
from backend.app.core.config import settings

router = APIRouter()


@router.post(
    "/embeddings",
    response_model=APIResponse[EmbeddingsGenerationResponse],
    summary="Generate Codebase Embeddings",
    description="Extracts AST-aware code chunks and persists vector embeddings into pgvector/database for semantic search.",
)
async def generate_embeddings(
    request: EmbeddingsGenerationRequest,
    db: Session = Depends(get_db),
) -> APIResponse[EmbeddingsGenerationResponse]:
    project = db.get(ProjectEntity, request.project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID '{request.project_id}' not found.",
        )

    # Fetch all project files and associated symbols
    files = db.query(FileEntity).filter(FileEntity.project_id == request.project_id).all()
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files have been indexed for this project yet. Run /trigger first.",
        )

    all_chunks = []
    import os

    for f in files:
        # Load content from disk (check relative to upload dir if needed)
        disk_path = f.path
        if not os.path.exists(disk_path):
            candidate = os.path.join(settings.UPLOAD_DIR, request.project_id, f.path)
            if os.path.exists(candidate):
                disk_path = candidate
            else:
                continue
        try:
            with open(disk_path, "r", encoding="utf-8", errors="ignore") as fp:
                content = fp.read()
        except Exception:
            continue

        # Get symbols for file
        sym_records = db.query(SymbolEntity).filter(SymbolEntity.file_id == f.id).all()
        sym_dicts = [
            {
                "id": s.id,
                "name": s.name,
                "kind": s.kind,
                "start_line": s.start_line,
                "end_line": s.end_line,
                "signature": s.signature,
                "parameters": s.parameters,
                "return_type": s.return_type,
            }
            for s in sym_records
        ]

        chunks = code_chunker.chunk_file(
            project_id=request.project_id,
            file_id=f.id,
            file_path=f.filename or f.path,
            language=f.language or "text",
            content=content,
            symbols=sym_dicts,
        )
        all_chunks.extend(chunks)

    # Persist and vectorize
    generated_count = await vector_store.index_chunks(
        db=db,
        chunks=all_chunks,
        provider_name=request.embedding_provider,
        allow_external_consent=request.allow_external_consent,
    )

    return APIResponse(
        success=True,
        message=f"Generated and indexed {generated_count} vector chunks.",
        data=EmbeddingsGenerationResponse(
            project_id=request.project_id,
            files_chunked=len(files),
            chunks_created=len(all_chunks),
            embeddings_generated=generated_count,
            status="completed",
            provider=request.embedding_provider or "default",
        ),
    )


@router.post(
    "/trigger",
    response_model=APIResponse[AnalysisJobResponse],
    summary="Trigger Codebase Analysis",
    description="Initiates real multi-language AST parsing, symbol indexing, and relationship extraction for a project.",
)
def trigger_analysis(
    request: AnalysisTriggerRequest, db: Session = Depends(get_db)
) -> APIResponse[AnalysisJobResponse]:
    # 1. Validate project exists
    project = db.get(ProjectEntity, request.project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID '{request.project_id}' not found.",
        )

    # 2. Create AnalysisJob entity
    job_id = str(uuid.uuid4())
    job = JobEntity(
        id=job_id,
        project_id=request.project_id,
        status="pending",
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    # 3. Execute indexing pipeline
    # For small/medium repositories or synchronous API requests, execute directly and record progress
    indexer_service.run_indexing(db, request.project_id, job_id)
    db.refresh(job)

    job_data = AnalysisJobResponse(
        job_id=job.id,
        project_id=job.project_id,
        status=job.status,
        total_files=job.total_files,
        files_processed=job.files_processed,
        symbols_extracted=job.symbols_extracted,
        relationships_extracted=job.relationships_extracted,
        error_message=job.error_message,
        started_at=job.started_at,
        completed_at=job.completed_at,
        created_at=job.created_at,
    )

    return APIResponse(
        success=True,
        message=f"Analysis job {job.id} completed: {job.files_processed} files processed, {job.symbols_extracted} symbols extracted.",
        data=job_data,
    )


@router.get(
    "/{job_id}",
    response_model=APIResponse[AnalysisJobResponse],
    summary="Get Analysis Job Status",
    description="Retrieves the live processing status and extracted metrics of an analysis job by its job ID.",
)
def get_analysis_job(job_id: str, db: Session = Depends(get_db)) -> APIResponse[AnalysisJobResponse]:
    job = db.get(JobEntity, job_id)
    if not job:
        # Fallback check: maybe job_id was passed as project_id
        job = db.query(JobEntity).filter(JobEntity.project_id == job_id).order_by(JobEntity.created_at.desc()).first()
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Analysis job '{job_id}' not found.",
            )

    job_data = AnalysisJobResponse(
        job_id=job.id,
        project_id=job.project_id,
        status=job.status,
        total_files=job.total_files,
        files_processed=job.files_processed,
        symbols_extracted=job.symbols_extracted,
        relationships_extracted=job.relationships_extracted,
        error_message=job.error_message,
        started_at=job.started_at,
        completed_at=job.completed_at,
        created_at=job.created_at,
    )

    return APIResponse(
        success=True,
        message=f"Analysis job status: {job.status}",
        data=job_data,
    )


@router.get(
    "/{project_id}/status",
    response_model=APIResponse[CodeAnalysisSummary],
    summary="Get Project Analysis Summary Status",
    description="Retrieves high-level symbol and language distribution metrics for a project.",
)
def get_project_analysis_status(
    project_id: str, db: Session = Depends(get_db)
) -> APIResponse[CodeAnalysisSummary]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )

    # Compute language distribution
    lang_query = (
        db.query(FileEntity.language, func.count(FileEntity.id))
        .filter(FileEntity.project_id == project_id)
        .group_by(FileEntity.language)
        .all()
    )
    lang_dict = {lang: count for lang, count in lang_query}

    file_count = db.query(func.count(FileEntity.id)).filter(FileEntity.project_id == project_id).scalar() or 0
    total_loc = db.query(func.sum(FileEntity.line_count)).filter(FileEntity.project_id == project_id).scalar() or 0
    symbol_count = db.query(func.count(SymbolEntity.id)).filter(SymbolEntity.project_id == project_id).scalar() or 0
    rel_count = db.query(func.count(RelationshipEntity.id)).filter(RelationshipEntity.project_id == project_id).scalar() or 0

    latest_job = (
        db.query(JobEntity)
        .filter(JobEntity.project_id == project_id)
        .order_by(JobEntity.created_at.desc())
        .first()
    )

    summary = CodeAnalysisSummary(
        project_id=project_id,
        job_id=latest_job.id if latest_job else None,
        total_files_analyzed=file_count,
        total_lines_of_code=int(total_loc),
        languages_detected=lang_dict,
        symbols_extracted=symbol_count,
        relationships_extracted=rel_count,
        status="completed" if file_count > 0 else "not_started",
        analyzed_at=latest_job.completed_at if (latest_job and latest_job.completed_at) else datetime.now(timezone.utc),
    )

    return APIResponse(
        success=True,
        message="Project analysis summary retrieved successfully",
        data=summary,
    )
