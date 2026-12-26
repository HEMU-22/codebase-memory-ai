import base64
import os
import re
import shutil
import stat
import subprocess
import uuid
from dataclasses import dataclass
from typing import Optional, Tuple
from urllib.parse import urlparse

from backend.app.core.config import settings
from backend.app.core.logging import logger

# Strict GitHub owner/repo segment pattern (no path traversal, no query/fragment)
_SEGMENT_RE = re.compile(r"^[A-Za-z0-9._-]{1,100}$")
_BRANCH_RE = re.compile(r"^[A-Za-z0-9._/\-]{1,120}$")


class GitHubImportError(Exception):
    """Structured error carrying a machine-readable error code."""

    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


@dataclass
class ClonedRepoResult:
    owner: str
    repo: str
    branch: Optional[str]
    dest_dir: str
    size_bytes: int


def redact_secrets(text: str, token: Optional[str] = None) -> str:
    """Removes any GitHub token or Authorization header fragments from text/logs."""
    if not text:
        return ""
    cleaned = text
    if token:
        cleaned = cleaned.replace(token, "[REDACTED]")
        b64 = base64.b64encode(f"x-access-token:{token}".encode("utf-8")).decode("ascii")
        cleaned = cleaned.replace(b64, "[REDACTED]")
    cleaned = re.sub(r"gh[pousr]_[A-Za-z0-9_]{10,}", "[REDACTED]", cleaned)
    cleaned = re.sub(r"github_pat_[A-Za-z0-9_]{10,}", "[REDACTED]", cleaned)
    cleaned = re.sub(r"https://[^/@\s]+@github\.com", "https://[REDACTED]@github.com", cleaned)
    return cleaned


def validate_github_url(repo_url: str, branch: Optional[str] = None) -> Tuple[str, str, Optional[str]]:
    """Strictly validates https://github.com/{owner}/{repo} URLs to block SSRF & arbitrary git URLs.

    Returns (owner, repo, validated_branch).
    """
    if not repo_url or not isinstance(repo_url, str):
        raise GitHubImportError("invalid_url", "Repository URL is required.", status_code=400)

    raw = repo_url.strip()
    if any(ch in raw for ch in ("\r", "\n", "\x00", " ")):
        raise GitHubImportError("invalid_url", "Repository URL contains invalid characters.", status_code=400)

    parsed = urlparse(raw)
    if parsed.scheme != "https":
        raise GitHubImportError("invalid_url", "Only https://github.com URLs are allowed.", status_code=400)
    if parsed.hostname is None or parsed.hostname.lower() != "github.com":
        raise GitHubImportError("invalid_url", "Only github.com repositories are supported.", status_code=400)
    if parsed.username or parsed.password or parsed.port:
        raise GitHubImportError(
            "invalid_url",
            "Do not embed credentials or custom ports in the repository URL.",
            status_code=400,
        )
    if parsed.query or parsed.fragment:
        raise GitHubImportError("invalid_url", "Repository URL must not include query strings or fragments.", status_code=400)

    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) != 2:
        raise GitHubImportError(
            "invalid_url",
            "Repository URL must match https://github.com/{owner}/{repo}.",
            status_code=400,
        )

    owner, repo = parts[0], parts[1]
    if repo.endswith(".git"):
        repo = repo[:-4]

    if not _SEGMENT_RE.match(owner) or not _SEGMENT_RE.match(repo) or owner in (".", "..") or repo in (".", ".."):
        raise GitHubImportError("invalid_url", "Invalid GitHub owner or repository name.", status_code=400)

    clean_branch: Optional[str] = None
    if branch and branch.strip():
        b = branch.strip()
        if b.startswith("-") or ".." in b or not _BRANCH_RE.match(b):
            raise GitHubImportError("invalid_url", "Invalid branch or tag name.", status_code=400)
        clean_branch = b

    return owner, repo, clean_branch


def _force_rmtree(path: str) -> None:
    """Removes a directory tree even when Windows marks .git pack files read-only."""
    if not path or not os.path.exists(path):
        return

    def _on_error(func, target_path, _exc_info):
        try:
            os.chmod(target_path, stat.S_IWRITE | stat.S_IREAD)
            func(target_path)
        except OSError:
            pass

    shutil.rmtree(path, onerror=_on_error)


def _dir_size_bytes(path: str) -> int:
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except OSError:
                continue
    return total


def clone_github_repo(
    repo_url: str,
    project_id: str,
    branch: Optional[str] = None,
    token: Optional[str] = None,
    timeout_seconds: int = 120,
) -> ClonedRepoResult:
    """Clones a GitHub repo safely into uploads/tmp/{uuid}, strips .git, checks size, and moves to project dir."""
    owner, repo, clean_branch = validate_github_url(repo_url, branch)
    canonical_url = f"https://github.com/{owner}/{repo}.git"

    tmp_root = os.path.abspath(os.path.join(settings.UPLOAD_DIR, "tmp"))
    os.makedirs(tmp_root, exist_ok=True)
    tmp_dir = os.path.join(tmp_root, f"gh_{uuid.uuid4().hex}")

    env = os.environ.copy()
    env["GIT_TERMINAL_PROMPT"] = "0"
    env["GIT_CONFIG_NOSYSTEM"] = "1"
    env["GIT_ASKPASS"] = ""

    # Build argument list — NEVER shell=True, NEVER embed token in URL
    cmd = ["git", "-c", "core.hooksPath=/dev/null"]
    if token:
        basic = base64.b64encode(f"x-access-token:{token}".encode("utf-8")).decode("ascii")
        cmd.extend(["-c", f"http.extraheader=AUTHORIZATION: basic {basic}"])

    cmd.extend(["clone", "--depth", "1", "--single-branch", "--no-tags"])
    if clean_branch:
        cmd.extend(["--branch", clean_branch])
    cmd.extend([canonical_url, tmp_dir])

    safe_log_cmd = f"git clone --depth 1 --single-branch {canonical_url}"
    logger.info(f"Starting GitHub import: {safe_log_cmd} (branch={clean_branch or 'default'})")

    try:
        proc = subprocess.run(
            cmd,
            shell=False,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired:
        _force_rmtree(tmp_dir)
        raise GitHubImportError(
            "timeout",
            f"GitHub clone timed out after {timeout_seconds} seconds.",
            status_code=504,
        )
    except FileNotFoundError:
        _force_rmtree(tmp_dir)
        raise GitHubImportError(
            "clone_failed",
            "git executable is not installed or not on PATH.",
            status_code=500,
        )

    if proc.returncode != 0:
        _force_rmtree(tmp_dir)
        stderr_clean = redact_secrets(proc.stderr or proc.stdout or "", token).strip()
        lower = stderr_clean.lower()
        logger.warning(f"GitHub clone failed for {owner}/{repo}: {stderr_clean[:240]}")

        if "authentication failed" in lower or "could not read username" in lower or "403" in lower:
            raise GitHubImportError(
                "auth_required",
                "Authentication failed or repository is private. Provide a valid GitHub token.",
                status_code=401,
            )
        if "repository not found" in lower or "not found" in lower or "404" in lower:
            raise GitHubImportError(
                "repo_not_found",
                f"GitHub repository '{owner}/{repo}' was not found (or is private without a token).",
                status_code=404,
            )
        raise GitHubImportError(
            "clone_failed",
            f"Failed to clone repository: {stderr_clean[:300] or 'unknown git error'}",
            status_code=502,
        )

    try:
        # Remove .git directory immediately after clone (handles Windows read-only pack files)
        git_dir = os.path.join(tmp_dir, ".git")
        if os.path.exists(git_dir):
            _force_rmtree(git_dir)

        size_bytes = _dir_size_bytes(tmp_dir)
        max_bytes = settings.MAX_ARCHIVE_SIZE_MB * 1024 * 1024
        if size_bytes > max_bytes:
            raise GitHubImportError(
                "too_large",
                f"Repository exceeds maximum size limit of {settings.MAX_ARCHIVE_SIZE_MB}MB.",
                status_code=413,
            )

        project_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, os.path.basename(project_id)))
        dest_dir = os.path.join(project_dir, f"github_{repo}")
        os.makedirs(project_dir, exist_ok=True)
        if os.path.exists(dest_dir):
            _force_rmtree(dest_dir)
        shutil.copytree(tmp_dir, dest_dir)
        _force_rmtree(tmp_dir)

        return ClonedRepoResult(
            owner=owner,
            repo=repo,
            branch=clean_branch,
            dest_dir=dest_dir,
            size_bytes=size_bytes,
        )
    except GitHubImportError:
        _force_rmtree(tmp_dir)
        raise
    except Exception as exc:
        _force_rmtree(tmp_dir)
        msg = redact_secrets(str(exc), token)
        raise GitHubImportError("clone_failed", f"Failed finalizing repository import: {msg}", status_code=500)
