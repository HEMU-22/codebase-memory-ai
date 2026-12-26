from typing import List, Optional
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from backend.app.assistant.service import run_assistant_action, run_design_review
from backend.app.languages.registry import detect_language_for_path, list_languages
from backend.app.models.schemas.common import APIResponse
from backend.app.sandbox.runner import SandboxRunError, run_language_command

router = APIRouter()


class AssistantActionRequest(BaseModel):
    action: str = Field(..., description="explain | fix | tests | docstring | refactor")
    file_path: str
    code: str
    selection: Optional[str] = None


class DesignReviewRequest(BaseModel):
    file_path: str
    code: str


class SandboxRunRequest(BaseModel):
    language: str
    executable: str
    args: List[str] = []
    project_id: Optional[str] = None
    stdin: Optional[str] = None
    timeout_seconds: int = Field(default=10, ge=1, le=30)
    trusted: bool = False


@router.get("/languages")
def get_languages() -> APIResponse[dict]:
    langs = list_languages()
    return APIResponse(
        success=True,
        message=f"Loaded {len(langs)} languages",
        data={"languages": langs},
    )


@router.get("/languages/detect")
def detect_language(path: str) -> APIResponse[dict]:
    spec = detect_language_for_path(path)
    return APIResponse(success=True, message=spec.name, data=spec.to_dict())


@router.post("/assistant/action")
def assistant_action(payload: AssistantActionRequest) -> APIResponse[dict]:
    result = run_assistant_action(
        action=payload.action,
        file_path=payload.file_path,
        code=payload.code,
        selection=payload.selection,
    )
    return APIResponse(success=True, message=result["summary"], data=result)


@router.post("/assistant/design-review")
def assistant_design_review(payload: DesignReviewRequest) -> APIResponse[dict]:
    result = run_design_review(file_path=payload.file_path, code=payload.code)
    return APIResponse(
        success=True,
        message=f"Found {len(result['suggestions'])} design suggestion(s)",
        data=result,
    )


@router.post("/sandbox/run")
def sandbox_run(payload: SandboxRunRequest) -> APIResponse[dict]:
    try:
        result = run_language_command(
            lang_id=payload.language,
            executable=payload.executable,
            args=payload.args,
            project_id=payload.project_id,
            stdin_text=payload.stdin,
            timeout_seconds=payload.timeout_seconds,
            trusted=payload.trusted,
        )
    except SandboxRunError as err:
        raise HTTPException(
            status_code=err.status_code,
            detail={"code": err.code, "message": err.message},
        )
    return APIResponse(
        success=result["exit_code"] == 0,
        message=f"Exited with {result['exit_code']} ({result['sandbox_mode']})",
        data=result,
    )
