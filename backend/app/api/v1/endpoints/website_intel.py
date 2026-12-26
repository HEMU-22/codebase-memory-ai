from typing import Any, Dict, Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.exceptions import AppException
from backend.app.core.security import decode_access_token
from backend.app.db.session import get_db
from backend.app.recreation.patterns import list_patterns
from backend.app.services.website_intel_service import website_intel_service

router = APIRouter()


def _optional_user_id(authorization: Optional[str]) -> Optional[str]:
    if not isinstance(authorization, str) or not authorization.startswith("Bearer "):
        return None
    payload = decode_access_token(authorization.split(" ", 1)[1].strip())
    return payload.get("sub") if payload and isinstance(payload.get("sub"), str) else None


class CreateSpecRequest(BaseModel):
    project_id: Optional[str] = None
    source_label: Optional[str] = None
    spec: Dict[str, Any]


class RunModeRequest(BaseModel):
    mode: str = Field(..., description="recreate | improve | transform | learn")
    project_id: Optional[str] = None
    component_name: Optional[str] = None
    theme_override: Optional[Dict[str, str]] = None
    strategy: str = Field(default="spec_based", description="spec_based | spec_visual | token_transfer")


class CreateRecreationRequest(BaseModel):
    project_id: str = Field(..., min_length=1)
    component_name: Optional[str] = None
    theme_override: Optional[Dict[str, str]] = None
    strategy: str = Field(default="spec_based", description="spec_based | spec_visual | token_transfer")


class ApplyRecreationRequest(BaseModel):
    resolution: str = "apply"  # apply | rename | replace
    new_component_name: Optional[str] = None
    confirm_overwrite: bool = False
    write_to_disk: bool = True


class RollbackRecreationRequest(BaseModel):
    write_to_disk: bool = True


@router.post("/specs")
def ingest_design_spec(
    payload: CreateSpecRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    return website_intel_service.save_spec(
        db=db,
        raw_spec=payload.spec,
        project_id=payload.project_id,
        user_id=_optional_user_id(authorization),
        source_label=payload.source_label,
    )


@router.get("/specs")
def list_design_specs(project_id: Optional[str] = None, db: Session = Depends(get_db)):
    return {"specs": website_intel_service.list_specs(db, project_id=project_id)}


@router.get("/specs/{spec_id}")
def get_design_spec(spec_id: str, db: Session = Depends(get_db)):
    try:
        return website_intel_service.serialize_spec(website_intel_service.get_spec(db, spec_id))
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.delete("/specs/{spec_id}")
def delete_design_spec(spec_id: str, db: Session = Depends(get_db)):
    deleted = website_intel_service.delete_spec(db, spec_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Design spec not found.")
    return {"deleted": True, "id": spec_id}


@router.get("/patterns")
def get_recreation_patterns():
    """Lists all original project-authored UI recreation patterns (Phase 4B)."""
    return {"patterns": list_patterns()}


@router.post("/specs/{spec_id}/mode")
def run_intelligence_mode(
    spec_id: str,
    payload: RunModeRequest,
    db: Session = Depends(get_db),
):
    try:
        merged_theme = dict(payload.theme_override or {})
        merged_theme["_strategy"] = payload.strategy
        return website_intel_service.run_mode(
            db=db,
            spec_id=spec_id,
            mode=payload.mode,
            project_id=payload.project_id,
            theme_override=merged_theme,
            component_name=payload.component_name,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/specs/{spec_id}/recreate")
def create_recreation_patch(
    spec_id: str,
    payload: CreateRecreationRequest,
    db: Session = Depends(get_db),
):
    try:
        return website_intel_service.create_recreation_patch(
            db=db,
            spec_id=spec_id,
            project_id=payload.project_id,
            component_name=payload.component_name,
            theme_override=payload.theme_override,
            strategy=payload.strategy,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.get("/recreate")
def list_recreation_patches(project_id: Optional[str] = None, db: Session = Depends(get_db)):
    return {"patches": website_intel_service.list_patches(db, project_id=project_id)}


@router.post("/recreate/{patch_id}/apply")
def apply_recreation_patch(
    patch_id: str,
    payload: ApplyRecreationRequest,
    db: Session = Depends(get_db),
):
    try:
        return website_intel_service.apply_patch(
            db=db,
            patch_id=patch_id,
            resolution=payload.resolution,
            new_component_name=payload.new_component_name,
            confirm_overwrite=payload.confirm_overwrite,
            write_to_disk=payload.write_to_disk,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/recreate/{patch_id}/rollback")
def rollback_recreation_patch(
    patch_id: str,
    payload: RollbackRecreationRequest = RollbackRecreationRequest(),
    db: Session = Depends(get_db),
):
    try:
        return website_intel_service.rollback_patch(
            db=db,
            patch_id=patch_id,
            write_to_disk=payload.write_to_disk,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)
