from typing import Optional
from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel

from backend.app.models.schemas.common import APIResponse
from backend.app.services.local_save import (
    WorkspaceError,
    build_workspace_zip_bytes,
    list_working_copy_files,
    prepare_save_manifest,
    read_working_copy_file,
    write_working_copy_file,
)

router = APIRouter()


class WorkspaceWriteRequest(BaseModel):
    path: str
    content: str
    expected_hash: Optional[str] = None


@router.get("/{project_id}/files")
def get_workspace_files(project_id: str) -> APIResponse[dict]:
    files = list_working_copy_files(project_id)
    return APIResponse(
        success=True,
        message=f"Found {len(files)} working-copy files",
        data={"project_id": project_id, "files": files},
    )


@router.get("/{project_id}/file")
def get_workspace_file(project_id: str, path: str = Query(...)) -> APIResponse[dict]:
    try:
        data = read_working_copy_file(project_id, path)
    except WorkspaceError as err:
        raise HTTPException(status_code=err.status_code, detail={"code": err.code, "message": err.message})
    return APIResponse(success=True, message="Loaded working-copy file", data=data)


@router.put("/{project_id}/file")
def save_workspace_file(project_id: str, payload: WorkspaceWriteRequest) -> APIResponse[dict]:
    try:
        data = write_working_copy_file(
            project_id=project_id,
            rel_path=payload.path,
            content=payload.content,
            expected_hash=payload.expected_hash,
        )
    except WorkspaceError as err:
        raise HTTPException(status_code=err.status_code, detail={"code": err.code, "message": err.message})
    return APIResponse(success=True, message=f"Saved '{data['path']}' to working copy", data=data)


@router.get("/{project_id}/save-manifest")
def get_save_manifest(project_id: str) -> APIResponse[dict]:
    manifest = prepare_save_manifest(project_id)
    if manifest["blocked"]:
        first = manifest["secret_findings"][0]
        raise HTTPException(
            status_code=409,
            detail={
                "code": "secret_detected",
                "message": f"Save blocked: secret detected in '{first['file']}' ({first['rule']}).",
                "findings": manifest["secret_findings"],
            },
        )
    return APIResponse(success=True, message="Save manifest ready", data=manifest)


@router.get("/{project_id}/download-zip")
def download_workspace_zip(project_id: str):
    try:
        zip_bytes, _ = build_workspace_zip_bytes(project_id)
    except WorkspaceError as err:
        raise HTTPException(status_code=err.status_code, detail={"code": err.code, "message": err.message})
    return Response(
        content=zip_bytes,
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="workspace-{project_id[:12]}.zip"'},
    )
