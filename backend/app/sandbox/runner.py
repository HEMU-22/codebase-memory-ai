import os
import subprocess
import time
from typing import Dict, List, Optional

from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.languages.registry import get_language_by_id, is_command_allowed
from backend.app.services.local_save import get_workspace_dir

MAX_OUTPUT_BYTES = 1024 * 1024  # 1 MB cap
DEFAULT_TIMEOUT_SECONDS = 10


class SandboxRunError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _truncate_output(text: str) -> tuple[str, bool]:
    encoded = text.encode("utf-8", errors="replace")
    if len(encoded) <= MAX_OUTPUT_BYTES:
        return text, False
    truncated = encoded[:MAX_OUTPUT_BYTES].decode("utf-8", errors="ignore")
    return truncated + "\n\n[output truncated at 1 MB limit]", True


def run_language_command(
    lang_id: str,
    executable: str,
    args: List[str],
    project_id: Optional[str] = None,
    stdin_text: Optional[str] = None,
    timeout_seconds: int = DEFAULT_TIMEOUT_SECONDS,
    trusted: bool = False,
) -> Dict:
    """Executes ONLY registry-allowlisted commands with timeout & 1 MB output cap (shell=False).

    Refuses local_restricted_fallback when trusted=False (untrusted projects require Docker),
    and disables host-local code execution entirely in hosted production mode.
    """
    if settings.ENVIRONMENT.lower() == "production":
        logger.warning(
            f"Refused host-local execution in production environment (language={lang_id}, project={project_id or 'none'})"
        )
        raise SandboxRunError(
            "hosted_execution_disabled",
            "Host-local code execution is disabled in hosted production mode.",
            403,
        )
    if not trusted:
        logger.warning(
            f"Refused local_restricted_fallback for untrusted execution (language={lang_id}, project={project_id or 'none'})"
        )
        raise SandboxRunError(
            "docker_required_for_untrusted",
            "Untrusted project execution requires Docker container isolation; local fallback is disabled.",
            403,
        )

    spec = get_language_by_id(lang_id)
    if not spec:
        raise SandboxRunError("unknown_language", f"Language '{lang_id}' is not registered.", 400)
    if spec.tier != 1:
        raise SandboxRunError(
            "run_not_available",
            f"Run is not available for Tier {spec.tier} language '{spec.name}'.",
            400,
        )
    if not is_command_allowed(lang_id, executable):
        raise SandboxRunError(
            "command_not_allowed",
            f"Executable '{executable}' is not in the allowlist for '{spec.name}'.",
            403,
        )

    cwd = get_workspace_dir(project_id) if project_id else None
    if cwd and not os.path.exists(cwd):
        cwd = None

    cmd = [executable, *args]
    t0 = time.perf_counter()
    env = {"PATH": os.environ.get("PATH", ""), "PYTHONUNBUFFERED": "1"}

    try:
        proc = subprocess.run(
            cmd,
            shell=False,
            cwd=cwd,
            env=env,
            input=stdin_text,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        stdout, out_trunc = _truncate_output(proc.stdout or "")
        stderr, err_trunc = _truncate_output(proc.stderr or "")
        return {
            "language": spec.id,
            "exit_code": proc.returncode,
            "stdout": stdout,
            "stderr": stderr,
            "truncated": out_trunc or err_trunc,
            "timed_out": False,
            "duration_ms": duration_ms,
            "sandbox_mode": "local_restricted_fallback",
        }
    except subprocess.TimeoutExpired:
        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "language": spec.id,
            "exit_code": -1,
            "stdout": "",
            "stderr": f"Execution killed after {timeout_seconds}s timeout.",
            "truncated": False,
            "timed_out": True,
            "duration_ms": duration_ms,
            "sandbox_mode": "local_restricted_fallback",
        }
    except FileNotFoundError:
        raise SandboxRunError(
            "runner_missing",
            f"Executable '{executable}' is not installed on this host.",
            503,
        )
