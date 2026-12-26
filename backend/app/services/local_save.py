import hashlib
import io
import os
import re
import shutil
import zipfile
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

from backend.app.core.config import settings

_IGNORED_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", ".backups", "tmp"}
_SECRET_PATTERNS = [
    ("openai_key", re.compile(r"\bsk-[A-Za-z0-9_\-]{20,}\b")),
    ("github_token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b")),
    ("google_api_key", re.compile(r"\bAIza[0-9A-Za-z\-_]{30,}\b")),
    ("aws_access_key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    ("private_key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
]


class WorkspaceError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _sha256_text(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8", errors="replace")).hexdigest()


def _safe_rel_path(rel_path: str) -> str:
    if not rel_path or "\x00" in rel_path:
        raise WorkspaceError("invalid_path", "File path is required.", 400)
    normalized = rel_path.replace("\\", "/").strip("/")
    parts = [p for p in normalized.split("/") if p]
    if not parts or any(p in (".", "..") for p in parts):
        raise WorkspaceError("invalid_path", f"Disallowed path traversal: '{rel_path}'", 400)
    if normalized.startswith("/") or re.match(r"^[A-Za-z]:", normalized):
        raise WorkspaceError("invalid_path", f"Absolute paths are disallowed: '{rel_path}'", 400)
    base = parts[-1].lower()
    if base == ".env" or base.startswith(".env."):
        raise WorkspaceError("blocked_file", "Environment (.env) files cannot be accessed in the workspace.", 403)
    return "/".join(parts)


def get_workspace_dir(project_id: str) -> str:
    safe_id = os.path.basename(project_id.strip())
    return os.path.abspath(os.path.join(settings.UPLOAD_DIR, "workspaces", safe_id))


def get_original_project_dir(project_id: str) -> str:
    safe_id = os.path.basename(project_id.strip())
    return os.path.abspath(os.path.join(settings.UPLOAD_DIR, safe_id))


def scan_content_for_secrets(rel_path: str, content: str) -> List[Dict[str, str]]:
    findings: List[Dict[str, str]] = []
    for kind, rx in _SECRET_PATTERNS:
        if rx.search(content):
            findings.append({"file": rel_path, "rule": kind})
    return findings


def ensure_working_copy(project_id: str) -> str:
    """Copies source files from uploads/{project_id} into uploads/workspaces/{project_id} if absent."""
    ws_dir = get_workspace_dir(project_id)
    if os.path.exists(ws_dir) and os.listdir(ws_dir):
        return ws_dir

    orig_dir = get_original_project_dir(project_id)
    os.makedirs(ws_dir, exist_ok=True)
    if not os.path.exists(orig_dir):
        return ws_dir

    for root, dirs, files in os.walk(orig_dir):
        dirs[:] = [d for d in dirs if d not in _IGNORED_DIRS and not d.startswith(".")]
        for fname in files:
            low = fname.lower()
            if low == ".env" or low.startswith(".env.") or low.endswith(".zip"):
                continue
            src = os.path.join(root, fname)
            rel = os.path.relpath(src, orig_dir).replace("\\", "/")
            dst = os.path.abspath(os.path.join(ws_dir, rel))
            if not dst.startswith(ws_dir + os.sep):
                continue
            try:
                if os.path.getsize(src) > settings.MAX_INDEXABLE_FILE_SIZE_KB * 1024:
                    continue
                with open(src, "rb") as fp:
                    if b"\x00" in fp.read(512):
                        continue
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(src, dst)
            except OSError:
                continue

    return ws_dir


def list_working_copy_files(project_id: str) -> List[Dict]:
    ws_dir = ensure_working_copy(project_id)
    items: List[Dict] = []
    for root, dirs, files in os.walk(ws_dir):
        dirs[:] = sorted(d for d in dirs if d not in _IGNORED_DIRS and not d.startswith("."))
        for fname in sorted(files):
            low = fname.lower()
            if low == ".env" or low.startswith(".env."):
                continue
            full = os.path.join(root, fname)
            rel = os.path.relpath(full, ws_dir).replace("\\", "/")
            try:
                with open(full, "r", encoding="utf-8", errors="replace") as fp:
                    content = fp.read()
                items.append({
                    "path": rel,
                    "size_bytes": os.path.getsize(full),
                    "sha256": _sha256_text(content),
                })
            except OSError:
                continue
    return items


def read_working_copy_file(project_id: str, rel_path: str) -> Dict:
    clean = _safe_rel_path(rel_path)
    ws_dir = ensure_working_copy(project_id)
    target = os.path.abspath(os.path.join(ws_dir, clean))
    if not target.startswith(ws_dir + os.sep) or not os.path.exists(target):
        raise WorkspaceError("not_found", f"File '{clean}' not found in working copy.", 404)
    with open(target, "r", encoding="utf-8", errors="replace") as fp:
        content = fp.read()
    return {
        "path": clean,
        "content": content,
        "sha256": _sha256_text(content),
        "size_bytes": os.path.getsize(target),
    }


def write_working_copy_file(
    project_id: str,
    rel_path: str,
    content: str,
    expected_hash: Optional[str] = None,
) -> Dict:
    clean = _safe_rel_path(rel_path)
    secrets = scan_content_for_secrets(clean, content)
    if secrets:
        raise WorkspaceError(
            "secret_detected",
            f"Save blocked: potential secret detected in '{clean}' ({secrets[0]['rule']}).",
            409,
        )

    ws_dir = ensure_working_copy(project_id)
    target = os.path.abspath(os.path.join(ws_dir, clean))
    if not target.startswith(ws_dir + os.sep):
        raise WorkspaceError("invalid_path", f"Invalid target path: '{clean}'", 400)

    existed = os.path.exists(target)
    if existed and expected_hash:
        with open(target, "r", encoding="utf-8", errors="replace") as fp:
            current_hash = _sha256_text(fp.read())
        if current_hash != expected_hash:
            raise WorkspaceError(
                "conflict",
                f"Overwrite refused: '{clean}' changed on disk since it was loaded.",
                409,
            )

    # Keep automatic backup of every overwritten file
    backup_path: Optional[str] = None
    if existed:
        stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        backup_dir = os.path.join(ws_dir, ".backups", stamp)
        backup_target = os.path.join(backup_dir, clean)
        os.makedirs(os.path.dirname(backup_target), exist_ok=True)
        shutil.copy2(target, backup_target)
        backup_path = os.path.relpath(backup_target, ws_dir).replace("\\", "/")

    os.makedirs(os.path.dirname(target), exist_ok=True)
    with open(target, "w", encoding="utf-8") as fp:
        fp.write(content)

    return {
        "path": clean,
        "sha256": _sha256_text(content),
        "size_bytes": len(content.encode("utf-8")),
        "created": not existed,
        "backup_path": backup_path,
    }


def prepare_save_manifest(project_id: str) -> Dict:
    ws_dir = ensure_working_copy(project_id)
    files_out: List[Dict] = []
    secret_findings: List[Dict[str, str]] = []
    has_package_json = False
    start_page: Optional[str] = None

    for root, dirs, files in os.walk(ws_dir):
        dirs[:] = sorted(d for d in dirs if d not in _IGNORED_DIRS and not d.startswith("."))
        for fname in sorted(files):
            low = fname.lower()
            if low == ".env" or low.startswith(".env."):
                continue
            full = os.path.join(root, fname)
            rel = os.path.relpath(full, ws_dir).replace("\\", "/")
            if low == "package.json":
                has_package_json = True
            if start_page is None and low == "index.html":
                start_page = rel
            with open(full, "r", encoding="utf-8", errors="replace") as fp:
                content = fp.read()
            secret_findings.extend(scan_content_for_secrets(rel, content))
            files_out.append({
                "path": rel,
                "content": content,
                "sha256": _sha256_text(content),
                "size_bytes": os.path.getsize(full),
            })

    project_kind = "build" if has_package_json else "static"
    run_command = "npm install && npm run dev" if has_package_json else (f"open {start_page}" if start_page else "python -m http.server 8080")

    return {
        "project_id": project_id,
        "project_kind": project_kind,
        "start_page": start_page,
        "run_command": run_command,
        "file_count": len(files_out),
        "secret_findings": secret_findings,
        "blocked": len(secret_findings) > 0,
        "files": [] if secret_findings else files_out,
    }


def build_workspace_zip_bytes(project_id: str) -> Tuple[bytes, Dict]:
    manifest = prepare_save_manifest(project_id)
    if manifest["blocked"]:
        first = manifest["secret_findings"][0]
        raise WorkspaceError(
            "secret_detected",
            f"Download blocked: potential secret detected in '{first['file']}' ({first['rule']}).",
            409,
        )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for f in manifest["files"]:
            zf.writestr(f["path"], f["content"])
        zf.writestr(
            "CHANGES.md",
            f"# Workspace Export — {project_id}\n\nTotal files: {manifest['file_count']}\nRun: `{manifest['run_command']}`\n",
        )
        zf.writestr("changes.patch", "# Exported from Codebase Memory AI working copy.\n")
        zf.writestr(
            "VERIFICATION.md",
            "# Verification Summary\n\nSecret scan passed. Run project tests/build locally before deploying.\n",
        )
        zf.writestr("NEW_DEPENDENCIES.md", "# New Dependencies\n\nNone added automatically.\n")

    return buf.getvalue(), manifest
