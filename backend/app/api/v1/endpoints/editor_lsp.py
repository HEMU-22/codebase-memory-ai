from typing import Optional
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from backend.app.editor.lsp.server import editor_lsp_server

router = APIRouter()


class CompletionRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    content: str
    line: int = Field(default=0, ge=0)
    character: int = Field(default=0, ge=0)
    seq: int = Field(default=1, ge=1)
    provider: Optional[str] = "mock"
    allow_external_consent: bool = True


class DiagnosticsRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    content: str
    active_line: Optional[int] = None
    include_active_line: bool = False


class CodeActionRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    content: str
    line: int = Field(default=0, ge=0)
    diagnostic_code: Optional[str] = None


class HoverRequest(BaseModel):
    file_path: str = Field(..., min_length=1)
    content: str
    line: int = Field(default=0, ge=0)


@router.post("/completion")
async def inline_completion(payload: CompletionRequest):
    return await editor_lsp_server.complete(
        file_path=payload.file_path,
        content=payload.content,
        line=payload.line,
        character=payload.character,
        seq=payload.seq,
        provider_name=payload.provider,
        allow_external_consent=payload.allow_external_consent,
    )


@router.post("/diagnostics")
def inline_diagnostics(payload: DiagnosticsRequest):
    return editor_lsp_server.diagnostics(
        file_path=payload.file_path,
        content=payload.content,
        active_line=payload.active_line,
        include_active_line=payload.include_active_line,
    )


@router.post("/code-actions")
def inline_code_actions(payload: CodeActionRequest):
    return editor_lsp_server.code_actions(
        file_path=payload.file_path,
        content=payload.content,
        line=payload.line,
        diagnostic_code=payload.diagnostic_code,
    )


@router.post("/hover")
def inline_hover(payload: HoverRequest):
    return editor_lsp_server.hover(
        file_path=payload.file_path,
        content=payload.content,
        line=payload.line,
    )


@router.websocket("/lsp")
async def lsp_websocket(websocket: WebSocket):
    """JSON-RPC WebSocket bridge for the in-app Monaco editor."""
    await websocket.accept()
    try:
        while True:
            msg = await websocket.receive_json()
            reply = await editor_lsp_server.handle_rpc(msg)
            if reply is not None:
                await websocket.send_json(reply)
    except WebSocketDisconnect:
        return
