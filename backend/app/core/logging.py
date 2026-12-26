import logging
import sys
from backend.app.core.config import settings


def setup_logging() -> logging.Logger:
    """Configure application-wide structured logging."""
    app_log_level = logging.DEBUG if settings.DEBUG else logging.INFO
    
    # Custom format with timestamp, level, logger name, and message
    log_format = "%(asctime)s [%(levelname)s] [%(name)s] %(message)s"
    date_format = "%Y-%m-%d %H:%M:%S"

    # Set root logger to INFO so library internals (asyncio, anyio) do not spam
    logging.basicConfig(
        level=logging.INFO,
        format=log_format,
        datefmt=date_format,
        handlers=[
            logging.StreamHandler(sys.stdout),
        ],
        force=True,
    )

    # Specific logger for Codebase Memory AI
    logger = logging.getLogger(settings.PROJECT_NAME)
    logger.setLevel(app_log_level)
    
    # Silence noisy background loop and HTTP client loggers (prevents URL/query leaks)
    logging.getLogger("asyncio").setLevel(logging.WARNING)
    logging.getLogger("anyio").setLevel(logging.WARNING)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("httpcore").setLevel(logging.WARNING)
    
    return logger


logger = setup_logging()
