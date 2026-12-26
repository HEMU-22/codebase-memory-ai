from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.api.v1.endpoints.auth import get_current_user
from backend.app.db.session import get_db
from backend.app.models.entities.user import User
from backend.app.services.shared_ai_service import (
    SharedAIQuotaError,
    SharedAIUnavailableError,
    shared_ai_service,
)

router = APIRouter()


class SharedAICompleteRequest(BaseModel):
    messages: List[Dict[str, str]] = Field(..., min_length=1)
    privacy_accepted: bool = False
    temperature: float = Field(default=0.2, ge=0.0, le=1.0)
    max_tokens: int = Field(default=1024, ge=1, le=4096)


class KillSwitchRequest(BaseModel):
    enabled: bool


@router.post("/complete")
async def shared_ai_complete(
    payload: SharedAICompleteRequest,
    response: Response,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Executes a shared free-tier AI completion with fallback, quotas, and privacy gate."""
    if not payload.privacy_accepted:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "privacy_notice_required",
                "message": "Accept the privacy notice before using shared free-tier AI.",
            },
        )
    try:
        return await shared_ai_service.complete(
            db=db,
            user_id=user.id,
            messages=payload.messages,
            temperature=payload.temperature,
            max_tokens=payload.max_tokens,
        )
    except SharedAIQuotaError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": exc.message, "retry_after": exc.retry_after},
            headers={"Retry-After": str(exc.retry_after)},
        )
    except SharedAIUnavailableError as exc:
        raise HTTPException(
            status_code=exc.status_code,
            detail={"code": exc.code, "message": exc.message},
        )


@router.get("/status")
def shared_ai_status(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Returns shared AI chain health, cooldowns, and user quota usage (no secrets)."""
    return shared_ai_service.get_status(db=db, user_id=user.id)


@router.post("/kill-switch")
def toggle_shared_ai_kill_switch(
    payload: KillSwitchRequest,
    user: User = Depends(get_current_user),
):
    """Live kill switch to disable/enable shared free-tier AI without restarting."""
    shared_ai_service.set_kill_switch(payload.enabled)
    return {"kill_switch_enabled": shared_ai_service.kill_switch_enabled}
