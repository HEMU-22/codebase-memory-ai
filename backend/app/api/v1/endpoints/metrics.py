from typing import Dict, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.app.models.schemas.common import APIResponse
from backend.app.services.metrics_service import get_metrics_summary, record_event

router = APIRouter()


class MetricEventRequest(BaseModel):
    event_type: str
    project_id: Optional[str] = None
    meta: Optional[Dict] = None


@router.post("/event")
def post_metric_event(payload: MetricEventRequest) -> APIResponse[dict]:
    try:
        data = record_event(payload.event_type, payload.project_id, payload.meta)
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err))
    return APIResponse(success=True, message="Event recorded locally", data=data)


@router.get("/summary")
def get_summary(project_id: Optional[str] = None) -> APIResponse[dict]:
    data = get_metrics_summary(project_id)
    return APIResponse(success=True, message="Local metrics summary", data=data)
