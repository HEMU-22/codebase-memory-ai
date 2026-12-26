from fastapi import APIRouter
from backend.app.core.config import settings
from backend.app.models.schemas.common import HealthResponse, APIResponse, DatabaseHealthInfo
from backend.app.db.health import check_database_health

router = APIRouter()


@router.get(
    "/health",
    response_model=APIResponse[HealthResponse],
    summary="Service Health Check",
    description="Returns the current operational status, environment, version, and database connectivity of the backend service.",
)
def check_health() -> APIResponse[HealthResponse]:
    db_health_data = check_database_health()
    db_info = DatabaseHealthInfo(
        status=db_health_data.get("status", "unknown"),
        engine=db_health_data.get("engine", "unknown"),
        latency_ms=db_health_data.get("latency_ms", 0.0),
        pgvector_enabled=db_health_data.get("pgvector_enabled", False),
        tables_accessible=db_health_data.get("tables_accessible", False),
        info=db_health_data.get("info"),
    )

    health_data = HealthResponse(
        status="healthy" if db_info.tables_accessible else "degraded",
        project=settings.PROJECT_NAME,
        version=settings.VERSION,
        environment=settings.ENVIRONMENT,
        database=db_info,
    )
    return APIResponse(
        success=True,
        message="Backend service is operational",
        data=health_data,
    )
