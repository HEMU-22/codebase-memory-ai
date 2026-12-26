from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.exceptions import AppException
from backend.app.core.security import decode_access_token
from backend.app.db.session import get_db
from backend.app.services.live_assist_service import live_assist_service
from backend.app.services.verification_engine import VerificationResult, verification_engine

router = APIRouter()


def _optional_user_id(authorization: Optional[str]) -> Optional[str]:
    if not isinstance(authorization, str) or not authorization.startswith("Bearer "):
        return None
    payload = decode_access_token(authorization.split(" ", 1)[1].strip())
    return payload.get("sub") if payload and isinstance(payload.get("sub"), str) else None


class LiveAssistSettingsUpdate(BaseModel):
    enabled: Optional[bool] = None
    idle_seconds: Optional[int] = Field(default=None, ge=5, le=10)
    daily_budget: Optional[int] = Field(default=None, ge=1, le=1000)


class LiveAssistAnalyzeRequest(BaseModel):
    project_id: Optional[str] = None
    file_path: str = Field(..., min_length=1)
    content: str
    cursor_line: int = Field(default=1, ge=1)
    screen_name: Optional[str] = None
    recent_edits: List[str] = Field(default_factory=list)
    lint_messages: List[str] = Field(default_factory=list)
    force: bool = False
    llm_provider: Optional[str] = None


class LiveAssistAskRequest(BaseModel):
    project_id: Optional[str] = None
    file_path: str = Field(..., min_length=1)
    content: str
    cursor_line: int = Field(default=1, ge=1)
    question: str = Field(..., min_length=1)
    llm_provider: Optional[str] = None


class ApplyProposalRequest(BaseModel):
    current_content: str
    confirm_multi_file: bool = False
    write_to_disk: bool = False


class UndoProposalRequest(BaseModel):
    write_to_disk: bool = False


class SnoozeFileRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    snoozed: bool = True


class VerifyChangeRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    proposed_content: str
    run_external_tools: bool = False


@router.get("/settings")
def get_live_assist_settings(authorization: Optional[str] = Header(None)):
    return live_assist_service.get_settings(_optional_user_id(authorization))


@router.put("/settings")
def update_live_assist_settings(
    payload: LiveAssistSettingsUpdate,
    authorization: Optional[str] = Header(None),
):
    return live_assist_service.update_settings(
        user_id=_optional_user_id(authorization),
        enabled=payload.enabled,
        idle_seconds=payload.idle_seconds,
        daily_budget=payload.daily_budget,
    )


@router.post("/analyze")
async def analyze_pause(
    payload: LiveAssistAnalyzeRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    return await live_assist_service.analyze_pause(
        db=db,
        project_id=payload.project_id,
        file_path=payload.file_path,
        content=payload.content,
        cursor_line=payload.cursor_line,
        user_id=_optional_user_id(authorization),
        screen_name=payload.screen_name,
        recent_edits=payload.recent_edits,
        lint_messages=payload.lint_messages,
        force=payload.force,
        llm_provider=payload.llm_provider,
    )


@router.post("/ask")
async def ask_about_code(
    payload: LiveAssistAskRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    return await live_assist_service.analyze_pause(
        db=db,
        project_id=payload.project_id,
        file_path=payload.file_path,
        content=payload.content,
        cursor_line=payload.cursor_line,
        user_id=_optional_user_id(authorization),
        question=payload.question,
        force=True,
        llm_provider=payload.llm_provider,
    )


@router.get("/proposals")
def list_proposals(
    project_id: Optional[str] = None,
    limit: int = 40,
    db: Session = Depends(get_db),
):
    items = live_assist_service.list_proposals(db, project_id=project_id, limit=limit)
    pending_count = sum(1 for p in items if p["status"] == "pending")
    return {"pending_count": pending_count, "proposals": items}


@router.post("/proposals/{proposal_id}/apply")
def apply_proposal(
    proposal_id: str,
    payload: ApplyProposalRequest,
    db: Session = Depends(get_db),
):
    try:
        return live_assist_service.apply_proposal(
            db=db,
            proposal_id=proposal_id,
            current_content=payload.current_content,
            confirm_multi_file=payload.confirm_multi_file,
            write_to_disk=payload.write_to_disk,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/proposals/{proposal_id}/undo")
def undo_proposal(
    proposal_id: str,
    payload: UndoProposalRequest = UndoProposalRequest(),
    db: Session = Depends(get_db),
):
    try:
        return live_assist_service.undo_proposal(
            db=db,
            proposal_id=proposal_id,
            write_to_disk=payload.write_to_disk,
        )
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


from backend.app.services.metrics_service import record_event


@router.post("/proposals/{proposal_id}/dismiss")
def dismiss_proposal(proposal_id: str, db: Session = Depends(get_db)):
    try:
        res = live_assist_service.dismiss_proposal(db=db, proposal_id=proposal_id)
        try:
            proj_id = res.get("project_id") if isinstance(res, dict) else getattr(res, "project_id", None)
            record_event("suggestion_rejected", project_id=proj_id)
        except Exception:
            pass
        return res
    except AppException as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message)


@router.post("/snooze")
def snooze_file(
    payload: SnoozeFileRequest,
    authorization: Optional[str] = Header(None),
):
    files = live_assist_service.snooze_file(
        file_path=payload.file_path,
        snoozed=payload.snoozed,
        user_id=_optional_user_id(authorization),
    )
    return {"snoozed_files": files}


@router.post("/verify", response_model=VerificationResult)
def verify_candidate_change(payload: VerifyChangeRequest):
    """Phase 3 Trust & Verification Layer direct endpoint."""
    return verification_engine.verify_change(
        file_path=payload.file_path,
        proposed_content=payload.proposed_content,
        run_external_tools=payload.run_external_tools,
    )
