from typing import Any, Dict, Optional
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel, Field

from backend.app.core.exceptions import AppException
from backend.app.services.redesign_studio_service import redesign_studio_service

router = APIRouter()


class StartSessionRequest(BaseModel):
    project_id: str = Field(..., min_length=1)


class CreatePlanRequest(BaseModel):
    mode: str = Field(..., description="theme | recreate | redesign")
    options: Dict[str, Any] = Field(default_factory=dict)


class ApprovePlanRequest(BaseModel):
    plan_id: str = Field(..., min_length=1)


class RollbackRequest(BaseModel):
    target_patch_number: int = Field(..., ge=0)


class ApplyOriginalRequest(BaseModel):
    confirm_apply: bool = False


@router.get("/sessions")
def list_sessions():
    return {"sessions": redesign_studio_service.list_sessions()}


@router.post("/sessions")
def start_session(payload: StartSessionRequest):
    try:
        return redesign_studio_service.start_session(project_id=payload.project_id)
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/sessions/{session_id}")
def get_session(session_id: str):
    try:
        return redesign_studio_service.get_session_summary(session_id)
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.delete("/sessions/{session_id}")
def delete_session(session_id: str):
    deleted = redesign_studio_service.delete_session(session_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found.")
    return {"deleted": True}


@router.post("/sessions/{session_id}/plan")
def create_plan(session_id: str, payload: CreatePlanRequest):
    try:
        return redesign_studio_service.create_change_plan(
            session_id=session_id,
            mode=payload.mode,
            options=payload.options,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/sessions/{session_id}/approve")
def approve_plan(session_id: str, payload: ApprovePlanRequest):
    try:
        return redesign_studio_service.approve_and_apply_plan(
            session_id=session_id,
            plan_id=payload.plan_id,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/sessions/{session_id}/rollback")
def rollback_session(session_id: str, payload: RollbackRequest):
    try:
        return redesign_studio_service.rollback_to_patch(
            session_id=session_id,
            target_patch_number=payload.target_patch_number,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/sessions/{session_id}/preview/start")
def start_preview(session_id: str):
    try:
        return redesign_studio_service.start_preview(session_id)
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/sessions/{session_id}/preview/stop")
def stop_preview(session_id: str):
    try:
        return redesign_studio_service.stop_preview(session_id)
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/sessions/{session_id}/download")
def download_zip(session_id: str):
    try:
        zip_bytes = redesign_studio_service.build_download_zip(session_id)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="redesign-{session_id}.zip"'},
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/sessions/{session_id}/apply")
def apply_to_original(session_id: str, payload: ApplyOriginalRequest):
    try:
        return redesign_studio_service.apply_to_original(
            session_id=session_id,
            confirm_apply=payload.confirm_apply,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
