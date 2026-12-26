from contextlib import asynccontextmanager
import time
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.types import ASGIApp, Scope, Receive, Send

from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.core.exceptions import (
    AppException,
    app_exception_handler,
    unhandled_exception_handler,
)
from backend.app.api.v1.router import api_router
from backend.app.db.session import init_db, close_db


class RequestLoggingMiddleware:
    """Pure ASGI timing & logging middleware to avoid BaseHTTPMiddleware overhead and deadlocks."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        start_time = time.time()
        status_code = 500

        async def send_wrapper(message):
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, send_wrapper)
        finally:
            duration = (time.time() - start_time) * 1000
            method = scope.get("method", "UNKNOWN")
            path = scope.get("path", "")
            logger.info(f"{method} {path} -> {status_code} ({duration:.2f}ms)")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application startup and shutdown lifecycle management."""
    logger.info(
        f"Starting {settings.PROJECT_NAME} v{settings.VERSION} [{settings.ENVIRONMENT}]"
    )
    try:
        init_db()
    except Exception as e:
        logger.error(f"Error during database initialization: {e}")
    yield
    try:
        close_db()
    except Exception as e:
        logger.warning(f"Error closing database connection: {e}")
    logger.info(f"Shutting down {settings.PROJECT_NAME}")


def create_application() -> FastAPI:
    """FastAPI application factory."""
    app = FastAPI(
        title=settings.PROJECT_NAME,
        version=settings.VERSION,
        description=(
            "AI-powered platform that understands entire software codebases, answers "
            "questions using source code RAG, detects potential bugs, explains code, "
            "and visualizes relationships between files, functions, classes, and dependencies."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url=f"{settings.API_V1_STR}/openapi.json",
        lifespan=lifespan,
    )

    # 1. CORS Middleware (explicit localhost origins + browser extension popups)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_origin_regex=r"^(chrome|moz|edge)-extension://[a-zA-Z0-9_-]+$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # 2. Request Timing & Logging ASGI Middleware
    app.add_middleware(RequestLoggingMiddleware)

    # 3. Exception Handlers
    app.add_exception_handler(AppException, app_exception_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    # 4. Root & Top-Level Health Endpoints
    @app.get(
        "/",
        tags=["General"],
        summary="API Root",
        description="Returns basic platform metadata, current version, and documentation links.",
    )
    async def root():
        return {
            "name": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "environment": settings.ENVIRONMENT,
            "status": "operational",
            "docs_url": "/docs",
            "api_v1_prefix": settings.API_V1_STR,
        }

    @app.get(
        "/health",
        tags=["Health"],
        summary="Service Health Check (Root Alias)",
        description="Fast uptime probe for container and load-balancer health monitoring.",
    )
    async def health():
        return {
            "status": "healthy",
            "project": settings.PROJECT_NAME,
            "version": settings.VERSION,
            "environment": settings.ENVIRONMENT,
        }

    # 5. Isolated Preview Proxy Route for Redesign Studio (Phase 8.2)
    @app.get("/preview/{session_id}", tags=["Redesign Preview"])
    @app.get("/preview/{session_id}/{rel_path:path}", tags=["Redesign Preview"])
    async def preview_redesign_session(session_id: str, rel_path: str = ""):
        from backend.app.services.redesign_studio_service import redesign_studio_service

        try:
            abs_path, media_type = redesign_studio_service.resolve_preview_file(session_id, rel_path)
            return FileResponse(
                abs_path,
                media_type=media_type,
                headers={
                    "X-Content-Type-Options": "nosniff",
                    "Cache-Control": "no-store",
                },
            )
        except AppException as exc:
            raise HTTPException(status_code=exc.status_code, detail=exc.message)

    # 6. Include API v1 Router
    app.include_router(api_router, prefix=settings.API_V1_STR)

    return app


app = create_application()
