from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.db.session import get_db, get_session_local
from backend.app.models.entities import Project as ProjectEntity
from backend.app.models.schemas.common import APIResponse
from backend.app.models.schemas.bug_detection import (
    BugDetectionScanRequest,
    BugDetectionResponse,
)
from backend.app.services.bug_analyzer import bug_analysis_service

router = APIRouter()


@router.post(
    "/scan",
    response_model=APIResponse[BugDetectionResponse],
    summary="Initiate Bug Detection Scan",
    description="Scans project source files for potential bugs, antipatterns, and syntax anomalies using AST analysis.",
)
async def scan_for_bugs(
    request: BugDetectionScanRequest,
    db: Session = Depends(get_db),
) -> APIResponse[BugDetectionResponse]:
    if not isinstance(db, Session):
        session_factory = get_session_local()
        with session_factory() as local_db:
            return await _handle_bug_scan(request, local_db)
    return await _handle_bug_scan(request, db)


async def _handle_bug_scan(request: BugDetectionScanRequest, db: Session) -> APIResponse[BugDetectionResponse]:
    # Enforce project existence
    project = db.get(ProjectEntity, request.project_id)
    if not project:
        project = ProjectEntity(id=request.project_id, name=f"Project {request.project_id}")
        db.add(project)
        db.commit()

    scan_result = await bug_analysis_service.scan_project(
        db=db,
        project_id=request.project_id,
        file_path=request.file_path,
        severity_filter=request.severity_filter,
    )

    return APIResponse(
        success=True,
        message=f"Bug scan complete. Found {scan_result.total_issues_found} potential issue(s).",
        data=scan_result,
    )


@router.get(
    "/{project_id}",
    response_model=APIResponse[BugDetectionResponse],
    summary="Get Bug Scan Report",
    description="Retrieves the latest bug report and detected code issues for a project.",
)
async def get_bug_report(
    project_id: str,
    db: Session = Depends(get_db),
) -> APIResponse[BugDetectionResponse]:
    project = db.get(ProjectEntity, project_id)
    if not project:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Project with ID '{project_id}' not found.",
        )

    scan_result = await bug_analysis_service.scan_project(
        db=db,
        project_id=project_id,
    )

    return APIResponse(
        success=True,
        message="Bug report retrieved.",
        data=scan_result,
    )
