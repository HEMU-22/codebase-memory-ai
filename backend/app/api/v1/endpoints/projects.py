from typing import List, Optional
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Depends, Header, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import select, func

from backend.app.core.key_store import resolve_provider_api_key, save_provider_key
from backend.app.core.security import decode_access_token
from backend.app.core.supabase_auth import verify_supabase_jwt
from backend.app.db.session import get_db
from backend.app.models.entities import (
    Project as ProjectEntity,
    File as FileEntity,
    CodeSymbol as SymbolEntity,
    CodeRelationship as RelationshipEntity,
    Embedding as EmbeddingEntity,
    AnalysisJob as JobEntity,
)
from backend.app.services.github_import import (
    GitHubImportError,
    clone_github_repo,
    redact_secrets,
)
from backend.app.services.indexer import indexer_service
from backend.app.models.schemas.search import ProjectMemoryResponse
from backend.app.core.config import settings
from backend.app.models.schemas.common import APIResponse, PaginatedData
from backend.app.models.schemas.projects import (
    ProjectCreate,
    ProjectResponse,
    ProjectUpdate,
)
from backend.app.models.schemas.analysis import (
    FileItemResponse,
    SymbolItemResponse,
    RelationshipItemResponse,
)

router = APIRouter()


@router.get(
    "",
    response_model=APIResponse[List[ProjectResponse]],
    summary="List all projects",
    description="Returns a list of all registered projects in the database.",
)
def list_projects(db: Session = Depends(get_db)) -> APIResponse[List[ProjectResponse]]:
    projects = db.query(ProjectEntity).order_by(ProjectEntity.created_at.desc()).all()
    
    result = []
    for p in projects:
        source_count = (
            db.query(func.count(FileEntity.id))
            .filter(FileEntity.project_id == p.id, FileEntity.kind == "source")
            .scalar()
            or 0
        )
        doc_count = (
            db.query(func.count(FileEntity.id))
            .filter(FileEntity.project_id == p.id, FileEntity.kind == "document")
            .scalar()
            or 0
        )
        file_count = source_count + doc_count
        result.append(
            ProjectResponse(
                id=p.id,
                name=p.name,
                description=p.description,
                repository_url=p.repository_url,
                status=p.status,
                total_files=file_count,
                source_files=source_count,
                document_files=doc_count,
                created_at=p.created_at,
                updated_at=p.updated_at,
            )
        )

    return APIResponse(
        success=True,
        message=f"Retrieved {len(result)} projects",
        data=result,
    )


def _optional_user_id(authorization: Optional[str]) -> Optional[str]:
    if not isinstance(authorization, str) or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    payload = verify_supabase_jwt(token) if token.count(".") == 2 else decode_access_token(token)
    return str(payload["sub"]) if payload and payload.get("sub") else None


@router.post(
    "",
    response_model=APIResponse[ProjectResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Create a new project",
    description="Registers a new codebase project for indexing and analysis.",
)
def create_project(
    project_in: ProjectCreate,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
) -> APIResponse[ProjectResponse]:
    project_id = str(uuid.uuid4())
    project = ProjectEntity(
        id=project_id,
        owner_id=_optional_user_id(authorization),
        name=project_in.name,
        description=project_in.description,
        repository_url=project_in.repository_url,
        status="initialized",
    )
    db.add(project)
    db.commit()
    db.refresh(project)

    return APIResponse(
        success=True,
        message=f"Project '{project.name}' successfully initialized",
        data=ProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            repository_url=project.repository_url,
            status=project.status,
            total_files=0,
            created_at=project.created_at,
            updated_at=project.updated_at,
        ),
    )


@router.get(
    "/{project_id}",
    response_model=APIResponse[ProjectResponse],
    summary="Get project details",
    description="Fetches project information by its unique identifier.",
)
def get_project(project_id: str, db: Session = Depends(get_db)) -> APIResponse[ProjectResponse]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID '{project_id}' not found.",
        )

    file_count = db.query(func.count(FileEntity.id)).filter(FileEntity.project_id == project.id).scalar() or 0

    return APIResponse(
        success=True,
        message="Project details retrieved",
        data=ProjectResponse(
            id=project.id,
            name=project.name,
            description=project.description,
            repository_url=project.repository_url,
            status=project.status,
            total_files=file_count,
            created_at=project.created_at,
            updated_at=project.updated_at,
        ),
    )


@router.delete(
    "/{project_id}",
    response_model=APIResponse[dict],
    summary="Delete a project",
    description="Deletes a project record and all associated files, symbols, and relationships via cascade.",
)
def delete_project(project_id: str, db: Session = Depends(get_db)) -> APIResponse[dict]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID '{project_id}' not found.",
        )
    db.delete(project)
    db.commit()

    return APIResponse(
        success=True,
        message=f"Project '{project_id}' deleted successfully",
        data={"deleted_project_id": project_id},
    )


@router.get(
    "/{project_id}/files",
    response_model=APIResponse[PaginatedData[FileItemResponse]],
    summary="List files in a project",
    description="Retrieves a paginated list of indexed source files belonging strictly to the specified project.",
)
def get_project_files(
    project_id: str,
    language: Optional[str] = Query(None, description="Filter by language"),
    file_status: Optional[str] = Query(None, alias="status", description="Filter by file parse status"),
    limit: int = Query(50, ge=1, le=500, description="Items per page"),
    offset: int = Query(0, ge=0, description="Page offset"),
    db: Session = Depends(get_db),
) -> APIResponse[PaginatedData[FileItemResponse]]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Project '{project_id}' not found")

    query = db.query(FileEntity).filter(FileEntity.project_id == project_id)
    if language is not None and not hasattr(language, "default"):
        query = query.filter(FileEntity.language == str(language))
    if file_status is not None and not hasattr(file_status, "default"):
        query = query.filter(FileEntity.status == str(file_status))

    limit_val = getattr(limit, "default", limit) if hasattr(limit, "default") else limit
    offset_val = getattr(offset, "default", offset) if hasattr(offset, "default") else offset
    total = query.count()
    files = query.order_by(FileEntity.path.asc()).offset(int(offset_val)).limit(int(limit_val)).all()

    items = [
        FileItemResponse(
            id=f.id,
            project_id=f.project_id,
            path=f.path,
            filename=f.filename,
            extension=f.extension,
            language=f.language,
            size_bytes=f.size_bytes,
            line_count=f.line_count,
            status=f.status,
            error_message=f.error_message,
            created_at=f.created_at,
        )
        for f in files
    ]

    return APIResponse(
        success=True,
        message=f"Retrieved {len(items)} files",
        data=PaginatedData(
            items=items,
            total=total,
            limit=int(limit_val),
            offset=int(offset_val),
            has_more=(int(offset_val) + int(limit_val)) < total,
        ),
    )


@router.get(
    "/{project_id}/symbols",
    response_model=APIResponse[PaginatedData[SymbolItemResponse]],
    summary="List symbols in a project",
    description="Retrieves a paginated list of extracted symbols (classes, functions, interfaces, methods) with isolation to this project.",
)
def get_project_symbols(
    project_id: str,
    kind: Optional[str] = Query(None, description="Filter by symbol kind (e.g., function, class, interface)"),
    name: Optional[str] = Query(None, description="Filter by symbol name substring"),
    file_id: Optional[str] = Query(None, description="Filter by specific file ID"),
    limit: int = Query(50, ge=1, le=500, description="Items per page"),
    offset: int = Query(0, ge=0, description="Page offset"),
    db: Session = Depends(get_db),
) -> APIResponse[PaginatedData[SymbolItemResponse]]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Project '{project_id}' not found")

    query = db.query(SymbolEntity).filter(SymbolEntity.project_id == project_id)
    if kind is not None and not hasattr(kind, "default"):
        query = query.filter(SymbolEntity.kind == str(kind))
    if name is not None and not hasattr(name, "default"):
        query = query.filter(SymbolEntity.name.ilike(f"%{name}%"))
    if file_id is not None and not hasattr(file_id, "default"):
        query = query.filter(SymbolEntity.file_id == str(file_id))

    limit_val = getattr(limit, "default", limit) if hasattr(limit, "default") else limit
    offset_val = getattr(offset, "default", offset) if hasattr(offset, "default") else offset
    total = query.count()
    symbols = query.order_by(SymbolEntity.start_line.asc()).offset(int(offset_val)).limit(int(limit_val)).all()

    items = [
        SymbolItemResponse(
            id=s.id,
            project_id=s.project_id,
            file_id=s.file_id,
            name=s.name,
            kind=s.kind,
            return_type=s.return_type,
            parameters=s.parameters,
            signature=s.signature,
            docstring=s.docstring,
            start_line=s.start_line,
            end_line=s.end_line,
            start_col=s.start_col,
            end_col=s.end_col,
            parent_symbol_id=s.parent_symbol_id,
            created_at=s.created_at,
        )
        for s in symbols
    ]

    return APIResponse(
        success=True,
        message=f"Retrieved {len(items)} symbols",
        data=PaginatedData(
            items=items,
            total=total,
            limit=int(limit_val),
            offset=int(offset_val),
            has_more=(int(offset_val) + int(limit_val)) < total,
        ),
    )


@router.get(
    "/{project_id}/relationships",
    response_model=APIResponse[PaginatedData[RelationshipItemResponse]],
    summary="List relationships in a project",
    description="Retrieves a paginated list of symbol relationships (calls, defines, imports, inherits, references) in the project.",
)
def get_project_relationships(
    project_id: str,
    relationship_type: Optional[str] = Query(None, description="Filter by relationship type (calls, defines, imports, inherits, references)"),
    target_name: Optional[str] = Query(None, description="Filter by target name"),
    limit: int = Query(50, ge=1, le=500, description="Items per page"),
    offset: int = Query(0, ge=0, description="Page offset"),
    db: Session = Depends(get_db),
) -> APIResponse[PaginatedData[RelationshipItemResponse]]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Project '{project_id}' not found")

    query = db.query(RelationshipEntity).filter(RelationshipEntity.project_id == project_id)
    if relationship_type is not None and not hasattr(relationship_type, "default"):
        query = query.filter(RelationshipEntity.relationship_type == str(relationship_type))
    if target_name is not None and not hasattr(target_name, "default"):
        query = query.filter(RelationshipEntity.target_name.ilike(f"%{target_name}%"))

    limit_val = getattr(limit, "default", limit) if hasattr(limit, "default") else limit
    offset_val = getattr(offset, "default", offset) if hasattr(offset, "default") else offset
    total = query.count()
    rels = query.order_by(RelationshipEntity.created_at.desc()).offset(int(offset_val)).limit(int(limit_val)).all()

    items = [
        RelationshipItemResponse(
            id=r.id,
            project_id=r.project_id,
            file_id=r.file_id,
            source_symbol_id=r.source_symbol_id,
            target_symbol_id=r.target_symbol_id,
            relationship_type=r.relationship_type,
            target_name=r.target_name,
            line_number=r.line_number,
            metadata_json=r.metadata_json,
            created_at=r.created_at,
        )
        for r in rels
    ]

    return APIResponse(
        success=True,
        message=f"Retrieved {len(items)} relationships",
        data=PaginatedData(
            items=items,
            total=total,
            limit=int(limit_val),
            offset=int(offset_val),
            has_more=(int(offset_val) + int(limit_val)) < total,
        ),
    )


class GitHubImportRequest(BaseModel):
    repo_url: str = Field(..., description="Public or private https://github.com/{owner}/{repo} URL")
    branch: Optional[str] = Field(None, description="Optional branch or tag name")
    token: Optional[str] = Field(None, description="Optional write-only GitHub token for private repos")


class GitHubImportResponse(BaseModel):
    project_id: str
    job_id: str
    repo_url: str
    owner: str
    repo: str
    branch: Optional[str] = None
    size_bytes: int
    files_indexed: int
    symbols_extracted: int
    relationships_extracted: int
    status: str


@router.post(
    "/{project_id}/github-import",
    response_model=APIResponse[GitHubImportResponse],
    summary="Import and index a GitHub repository",
    description="Clones a GitHub repository (shallow, single-branch, hooks disabled), strips .git, and indexes source files.",
)
def import_github_repository(
    project_id: str,
    payload: GitHubImportRequest,
    db: Session = Depends(get_db),
) -> APIResponse[GitHubImportResponse]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project '{project_id}' not found.",
        )

    # Save write-only token encrypted at rest if supplied (never returned or logged)
    provided_token = payload.token.strip() if payload.token and payload.token.strip() else None
    if provided_token:
        save_provider_key(db=db, provider="github", api_key=provided_token)
        token_to_use: Optional[str] = provided_token
    else:
        token_to_use = resolve_provider_api_key(db=db, provider="github")

    try:
        cloned = clone_github_repo(
            repo_url=payload.repo_url,
            project_id=project_id,
            branch=payload.branch,
            token=token_to_use,
        )
    except GitHubImportError as err:
        raise HTTPException(
            status_code=err.status_code,
            detail={"code": err.code, "message": redact_secrets(err.message, token_to_use)},
        )

    project.repository_url = f"https://github.com/{cloned.owner}/{cloned.repo}"
    job_id = str(uuid.uuid4())
    job = JobEntity(id=job_id, project_id=project_id, status="pending")
    db.add(job)
    db.commit()
    db.refresh(job)

    indexer_service.run_indexing(db, project_id, job_id)
    db.refresh(job)

    return APIResponse(
        success=job.status == "completed",
        message=(
            f"Imported {cloned.owner}/{cloned.repo}: "
            f"{job.files_processed} files indexed, {job.symbols_extracted} symbols extracted."
        ),
        data=GitHubImportResponse(
            project_id=project_id,
            job_id=job.id,
            repo_url=project.repository_url,
            owner=cloned.owner,
            repo=cloned.repo,
            branch=cloned.branch,
            size_bytes=cloned.size_bytes,
            files_indexed=job.files_processed,
            symbols_extracted=job.symbols_extracted,
            relationships_extracted=job.relationships_extracted,
            status=job.status,
        ),
    )


@router.get(
    "/{project_id}/memory",
    response_model=APIResponse[ProjectMemoryResponse],
    summary="Get Project Memory State",
    description="Returns aggregate AI memory stats: indexed files, symbols, relationships, and persisted vector embeddings.",
)
def get_project_memory(
    project_id: str,
    db: Session = Depends(get_db),
) -> APIResponse[ProjectMemoryResponse]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Project '{project_id}' not found")

    file_count = db.query(func.count(FileEntity.id)).filter(FileEntity.project_id == project_id).scalar() or 0
    symbol_count = db.query(func.count(SymbolEntity.id)).filter(SymbolEntity.project_id == project_id).scalar() or 0
    rel_count = db.query(func.count(RelationshipEntity.id)).filter(RelationshipEntity.project_id == project_id).scalar() or 0
    emb_count = db.query(func.count(EmbeddingEntity.id)).filter(EmbeddingEntity.project_id == project_id).scalar() or 0

    memory_status = "active" if emb_count > 0 else ("indexed_needs_embedding" if file_count > 0 else "empty")

    return APIResponse(
        success=True,
        message="Project memory status retrieved",
        data=ProjectMemoryResponse(
            project_id=project_id,
            total_files_indexed=file_count,
            total_symbols_extracted=symbol_count,
            total_relationships=rel_count,
            total_embeddings=emb_count,
            embedding_model=settings.EMBEDDING_MODEL,
            vector_dimension=settings.EMBEDDING_DIMENSIONS,
            memory_status=memory_status,
        ),
    )
