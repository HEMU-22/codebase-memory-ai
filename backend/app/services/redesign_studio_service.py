import difflib
import hashlib
import io
import json
import os
import re
import shutil
import socket
import subprocess
import uuid
import zipfile
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.models.entities.file import File as FileEntity
from backend.app.rag.prompts import PromptSanitizer
from backend.app.recreation.strategies import get_strategy
from backend.app.services.verification_engine import verification_engine

WORKSPACES_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "workspaces")
)

EXCLUDED_DIRS = {
    "node_modules",
    ".git",
    ".venv",
    "venv",
    "__pycache__",
    ".pytest_cache",
    "dist",
    "build",
    ".next",
    ".cmai_meta",
}
EXCLUDED_FILES = {".env", ".env.local", ".env.production", ".DS_Store"}

# Additional strict secret regexes alongside PromptSanitizer.SECRET_PATTERNS
EXTRA_SECRET_PATTERNS = [
    re.compile(r"sk-[a-zA-Z0-9_\-]{20,}"),
    re.compile(r"gsk_[a-zA-Z0-9_\-]{20,}"),
    re.compile(r"AIza[0-9A-Za-z_\-]{30,}"),
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
]


_WIN_DOCKER_FALLBACK = r"C:\Program Files\Docker\Docker\resources\bin\docker.exe"
PREVIEW_IMAGE = "nginx:1.27-alpine"


def _docker_cmd() -> Optional[str]:
    found = shutil.which("docker")
    if found:
        return found
    if os.path.isfile(_WIN_DOCKER_FALLBACK):
        return _WIN_DOCKER_FALLBACK
    return None


def _running_inside_container() -> bool:
    return os.path.exists("/.dockerenv")


def _docker_env(docker: str) -> Dict[str, str]:
    """Subprocess env with Docker's own bin dir on PATH so credential helpers resolve."""
    env = dict(os.environ)
    bin_dir = os.path.dirname(os.path.abspath(docker))
    env["PATH"] = bin_dir + os.pathsep + env.get("PATH", "")
    return env


def _ensure_preview_image(docker: str) -> bool:
    env = _docker_env(docker)
    try:
        have = subprocess.run([docker, "image", "inspect", PREVIEW_IMAGE], capture_output=True, timeout=15, shell=False, env=env)
        if have.returncode == 0:
            return True
        pulled = subprocess.run([docker, "pull", PREVIEW_IMAGE], capture_output=True, timeout=240, shell=False, env=env)
        return pulled.returncode == 0
    except Exception:
        return False


def _docker_daemon_ok(docker: str) -> bool:
    try:
        proc = subprocess.run([docker, "info", "--format", "{{.ServerVersion}}"], capture_output=True, text=True, timeout=6, shell=False, env=_docker_env(docker))
        return proc.returncode == 0 and bool(proc.stdout.strip())
    except Exception:
        return False


def detect_sandbox(enable_docker: bool = True) -> Dict[str, str]:
    """Honest sandbox detection: real Docker daemon vs in-container backend vs no Docker."""
    if _running_inside_container():
        return {
            "mode": "in_container_static_proxy",
            "notice": "Backend is running inside a Docker container. Preview is served by a path-confined static proxy (no host paths, .env blocked, no code execution). Run the backend on the host to launch per-session preview containers.",
        }
    docker = _docker_cmd() if enable_docker else None
    if docker is None:
        return {
            "mode": "local_restricted_fallback",
            "notice": "Docker CLI not found. Preview is served by a path-confined static proxy (no code execution).",
        }
    if not _docker_daemon_ok(docker):
        return {
            "mode": "local_restricted_fallback",
            "notice": "Docker is installed but the engine is not running. Start Docker Desktop to enable container-isolated previews; using path-confined static proxy meanwhile.",
        }
    return {
        "mode": "docker",
        "notice": "Docker container sandbox: each preview runs in its own read-only nginx container (working copy mounted read-only, all capabilities dropped, memory/CPU/PID limits, bound to 127.0.0.1 only).",
    }


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _sha256_file(path: str) -> Optional[str]:
    if not os.path.isfile(path):
        return None
    with open(path, "rb") as fp:
        return _sha256_bytes(fp.read())


def _safe_rel_path(rel_path: str) -> str:
    norm = rel_path.replace("\\", "/").lstrip("/")
    if not norm or ".." in norm.split("/"):
        raise AppException("Invalid relative path.", status_code=400)
    return norm


def _is_excluded_file(filename: str) -> bool:
    low = filename.lower()
    return low in EXCLUDED_FILES or (low.startswith(".env.") and low != ".env.example")


def detect_framework(working_copy_dir: str) -> Dict[str, Any]:
    pkg_path = os.path.join(working_copy_dir, "package.json")
    if os.path.isfile(pkg_path):
        try:
            with open(pkg_path, "r", encoding="utf-8", errors="ignore") as fp:
                pkg = json.load(fp)
            all_deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
            if "vite" in all_deps:
                return {"framework": "vite", "supported": True, "label": "Vite Project"}
            return {"framework": "unsupported", "supported": False, "label": "Node project (not yet supported for auto-preview)"}
        except Exception:
            return {"framework": "unsupported", "supported": False, "label": "Unreadable package.json"}

    if os.path.isfile(os.path.join(working_copy_dir, "index.html")):
        return {"framework": "static_html", "supported": True, "label": "Static HTML"}

    # Check if any top-level HTML exists
    for entry in os.listdir(working_copy_dir):
        if entry.lower().endswith(".html"):
            return {"framework": "static_html", "supported": True, "label": "Static HTML"}

    return {"framework": "unsupported", "supported": False, "label": "Framework not yet supported for preview"}


def scan_text_for_secrets(content: str) -> bool:
    """Returns True if any secret pattern matches. Never returns the secret value itself."""
    for pat in PromptSanitizer.SECRET_PATTERNS:
        if pat.search(content):
            return True
    for pat in EXTRA_SECRET_PATTERNS:
        if pat.search(content):
            return True
    return False


class RedesignStudioService:
    """Phase 8: Working-copy Redesign Studio with approval gates, secret-scanned zip & rollback."""

    def __init__(self, workspaces_root: str = WORKSPACES_ROOT, enable_docker: bool = True):
        self.enable_docker = enable_docker
        self.workspaces_root = os.path.abspath(workspaces_root)
        os.makedirs(self.workspaces_root, exist_ok=True)

    def _session_dir(self, session_id: str) -> str:
        safe_id = re.sub(r"[^a-zA-Z0-9_\-]", "", session_id)
        if not safe_id:
            raise AppException("Invalid session ID.", status_code=400)
        return os.path.join(self.workspaces_root, safe_id)

    def _meta_path(self, session_id: str) -> str:
        return os.path.join(self._session_dir(session_id), ".cmai_meta", "session.json")

    def _working_dir(self, session_id: str) -> str:
        return os.path.join(self._session_dir(session_id), "working_copy")

    def _baseline_dir(self, session_id: str) -> str:
        return os.path.join(self._session_dir(session_id), ".cmai_meta", "baseline")

    def _snapshots_dir(self, session_id: str) -> str:
        return os.path.join(self._session_dir(session_id), ".cmai_meta", "snapshots")

    def _load_meta(self, session_id: str) -> Dict[str, Any]:
        mp = self._meta_path(session_id)
        if not os.path.isfile(mp):
            raise AppException("Redesign session not found or expired.", status_code=404)
        with open(mp, "r", encoding="utf-8") as fp:
            return json.load(fp)

    def _save_meta(self, session_id: str, meta: Dict[str, Any]) -> None:
        mp = self._meta_path(session_id)
        os.makedirs(os.path.dirname(mp), exist_ok=True)
        with open(mp, "w", encoding="utf-8") as fp:
            json.dump(meta, fp, indent=2)

    def cleanup_expired_sessions(self) -> int:
        now = datetime.now(timezone.utc)
        removed = 0
        if not os.path.isdir(self.workspaces_root):
            return 0
        for entry in os.listdir(self.workspaces_root):
            mp = os.path.join(self.workspaces_root, entry, ".cmai_meta", "session.json")
            if not os.path.isfile(mp):
                continue
            try:
                with open(mp, "r", encoding="utf-8") as fp:
                    meta = json.load(fp)
                exp = datetime.fromisoformat(meta["expires_at"])
                if now > exp:
                    shutil.rmtree(os.path.join(self.workspaces_root, entry), ignore_errors=True)
                    removed += 1
            except Exception:
                continue
        return removed

    def start_session(self, project_id: str, source_dir: Optional[str] = None, ttl_hours: int = 24) -> Dict[str, Any]:
        """Creates an isolated working copy in backend/workspaces/{session_id}/."""
        self.cleanup_expired_sessions()
        src_root = os.path.abspath(source_dir or os.path.join(settings.UPLOAD_DIR, project_id))
        if not os.path.isdir(src_root):
            raise AppException(f"Project files directory not found for '{project_id}'. Upload project files first.", status_code=404)

        session_id = str(uuid.uuid4())[:12]
        work_dir = self._working_dir(session_id)
        base_dir = self._baseline_dir(session_id)
        os.makedirs(work_dir, exist_ok=True)
        os.makedirs(base_dir, exist_ok=True)
        os.makedirs(self._snapshots_dir(session_id), exist_ok=True)

        baseline_hashes: Dict[str, str] = {}
        copied_files = 0

        for root, dirs, files in os.walk(src_root):
            dirs[:] = [d for d in dirs if d not in EXCLUDED_DIRS]
            for fname in files:
                if _is_excluded_file(fname):
                    continue
                abs_src = os.path.join(root, fname)
                rel = os.path.relpath(abs_src, src_root).replace("\\", "/")
                abs_work = os.path.join(work_dir, rel)
                abs_base = os.path.join(base_dir, rel)
                os.makedirs(os.path.dirname(abs_work), exist_ok=True)
                os.makedirs(os.path.dirname(abs_base), exist_ok=True)
                shutil.copy2(abs_src, abs_work)
                shutil.copy2(abs_src, abs_base)
                h = _sha256_file(abs_src)
                if h:
                    baseline_hashes[rel] = h
                copied_files += 1

        fw = detect_framework(work_dir)
        sandbox = detect_sandbox(self.enable_docker)
        now = datetime.now(timezone.utc)
        meta: Dict[str, Any] = {
            "session_id": session_id,
            "project_id": project_id,
            "source_root": src_root,
            "created_at": now.isoformat(),
            "expires_at": (now + timedelta(hours=ttl_hours)).isoformat(),
            "framework": fw,
            "sandbox_mode": sandbox["mode"],
            "sandbox_notice": sandbox["notice"],
            "preview_container": None,
            "preview_running": False,
            "preview_url": f"/preview/{session_id}/",
            "baseline_hashes": baseline_hashes,
            "pending_plan": None,
            "patches": [],
            "new_dependencies": [],
            "copied_files_count": copied_files,
            "applied_to_original": False,
            "applied_backup_dir": None,
        }
        self._save_meta(session_id, meta)
        return self.get_session_summary(session_id)

    def get_session_summary(self, session_id: str) -> Dict[str, Any]:
        meta = self._load_meta(session_id)
        return {
            k: v
            for k, v in meta.items()
            if k not in ("baseline_hashes", "source_root", "applied_backup_dir")
        } | {"files": sorted(meta.get("baseline_hashes", {}).keys())}

    def list_sessions(self) -> List[Dict[str, Any]]:
        self.cleanup_expired_sessions()
        out: List[Dict[str, Any]] = []
        if not os.path.isdir(self.workspaces_root):
            return out
        for entry in sorted(os.listdir(self.workspaces_root)):
            mp = os.path.join(self.workspaces_root, entry, ".cmai_meta", "session.json")
            if os.path.isfile(mp):
                try:
                    out.append(self.get_session_summary(entry))
                except Exception:
                    continue
        return out

    def delete_session(self, session_id: str) -> bool:
        sd = self._session_dir(session_id)
        if not os.path.isdir(sd):
            return False
        try:
            self.stop_preview(session_id)
        except Exception:
            pass
        shutil.rmtree(sd, ignore_errors=True)
        return True

    def start_preview(self, session_id: str) -> Dict[str, Any]:
        meta = self._load_meta(session_id)
        if not meta["framework"]["supported"]:
            raise AppException(f"Preview unavailable: {meta['framework']['label']}", status_code=400)
        # Re-detect at start time (Docker Desktop may have been started after the session was created)
        sandbox = detect_sandbox(self.enable_docker)
        meta["sandbox_mode"] = sandbox["mode"]
        meta["sandbox_notice"] = sandbox["notice"]
        meta["preview_url"] = f"/preview/{session_id}/"

        if sandbox["mode"] == "docker":
            docker = _docker_cmd()
            self._remove_container(meta)
            port = _free_port()
            name = f"cmai-preview-{session_id}"
            root = os.path.abspath(self._working_dir(session_id))
            serve_dir = os.path.join(root, "dist") if os.path.isfile(os.path.join(root, "dist", "index.html")) else root
            cmd = [
                docker, "run", "-d", "--rm", "--name", name,
                "--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
                "--memory", "128m", "--cpus", "0.5", "--pids-limit", "64",
                "--tmpfs", "/var/cache/nginx", "--tmpfs", "/var/run", "--tmpfs", "/tmp",
                "--cap-add", "CHOWN", "--cap-add", "SETUID", "--cap-add", "SETGID",
                "-v", f"{serve_dir}:/usr/share/nginx/html:ro",
                "-p", f"127.0.0.1:{port}:80",
                PREVIEW_IMAGE,
            ]
            try:
                if not _ensure_preview_image(docker):
                    raise RuntimeError("preview image unavailable")
                proc = subprocess.run(cmd, capture_output=True, text=True, timeout=60, shell=False, env=_docker_env(docker))
            except Exception:
                proc = None
            if proc is not None and proc.returncode == 0:
                meta["preview_container"] = name
                meta["preview_url"] = f"http://127.0.0.1:{port}/"
            else:
                meta["sandbox_mode"] = "local_restricted_fallback"
                meta["sandbox_notice"] = "Docker container failed to start; using path-confined static proxy instead."
                meta["preview_container"] = None

        meta["preview_running"] = True
        self._save_meta(session_id, meta)
        return {
            "preview_running": True,
            "preview_url": meta["preview_url"],
            "sandbox_mode": meta["sandbox_mode"],
            "sandbox_notice": meta["sandbox_notice"],
            "preview_container": meta.get("preview_container"),
        }

    def _remove_container(self, meta: Dict[str, Any]) -> None:
        name = meta.get("preview_container")
        docker = _docker_cmd()
        if name and docker:
            try:
                subprocess.run([docker, "rm", "-f", name], capture_output=True, timeout=20, shell=False, env=_docker_env(docker))
            except Exception:
                pass
        meta["preview_container"] = None

    def stop_preview(self, session_id: str) -> Dict[str, Any]:
        meta = self._load_meta(session_id)
        self._remove_container(meta)
        meta["preview_running"] = False
        meta["preview_url"] = f"/preview/{session_id}/"
        self._save_meta(session_id, meta)
        return {"preview_running": False}

    def resolve_preview_file(self, session_id: str, rel_path: str = "") -> Tuple[str, str]:
        """Safely resolves a preview file strictly inside working_copy/ (never host files)."""
        meta = self._load_meta(session_id)
        if not meta.get("preview_running"):
            raise AppException("Preview is stopped. Start preview in Redesign Studio first.", status_code=404)

        work_dir = os.path.abspath(self._working_dir(session_id))
        target_rel = rel_path.lstrip("/") or "index.html"
        if ".." in target_rel.split("/"):
            raise AppException("Path traversal blocked.", status_code=403)
        if _is_excluded_file(os.path.basename(target_rel)):
            raise AppException("Access to environment/secret files is blocked.", status_code=403)

        candidate = os.path.abspath(os.path.join(work_dir, target_rel))
        if not candidate.startswith(work_dir + os.sep) and candidate != work_dir:
            raise AppException("Access outside working copy is blocked.", status_code=403)
        if os.path.isdir(candidate):
            candidate = os.path.join(candidate, "index.html")
        if not os.path.isfile(candidate):
            # Fallback to dist/ for Vite projects
            dist_cand = os.path.abspath(os.path.join(work_dir, "dist", target_rel))
            if dist_cand.startswith(work_dir + os.sep) and os.path.isfile(dist_cand):
                candidate = dist_cand
            else:
                raise AppException("Preview file not found.", status_code=404)

        ext = os.path.splitext(candidate)[1].lower()
        mime_map = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".mjs": "application/javascript; charset=utf-8",
            ".json": "application/json; charset=utf-8",
            ".svg": "image/svg+xml",
            ".png": "image/png",
            ".jpg": "image/jpeg",
        }
        return candidate, mime_map.get(ext, "application/octet-stream")

    def create_change_plan(
        self,
        session_id: str,
        mode: str,
        options: Dict[str, Any],
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        """Generates a reviewable change plan BEFORE editing any file in the working copy."""
        meta = self._load_meta(session_id)
        work_dir = self._working_dir(session_id)
        mode_key = mode.lower().strip()
        if mode_key not in ("theme", "recreate", "redesign"):
            raise AppException("Mode must be 'theme', 'recreate', or 'redesign'.", status_code=400)

        planned_files: List[Dict[str, Any]] = []
        new_deps: List[str] = []

        if mode_key == "theme":
            primary = str(options.get("primary_color") or "#00D9F5")
            bg = str(options.get("background_color") or "#050B14")
            font = str(options.get("font_family") or "system-ui, sans-serif")
            radius = str(options.get("border_radius") or "12px")

            # Locate existing token/CSS file; markup is strictly unchanged
            token_candidates = [
                rel for rel in meta["baseline_hashes"].keys()
                if rel.lower().endswith(".css") and any(k in rel.lower() for k in ("token", "theme", "index", "style", "global"))
            ]
            target_rel = token_candidates[0] if token_candidates else "src/styles/theme-tokens.css"
            if not token_candidates and os.path.isfile(os.path.join(work_dir, "index.html")):
                target_rel = "theme-tokens.css"

            existing_path = os.path.join(work_dir, target_rel)
            old_text = open(existing_path, "r", encoding="utf-8", errors="ignore").read() if os.path.isfile(existing_path) else ""
            block = (
                "/* Codebase Memory AI — Redesign Studio Theme Tokens */\n"
                ":root {\n"
                f"  --cmai-primary: {primary};\n"
                f"  --cmai-bg: {bg};\n"
                f"  --cmai-font: {font};\n"
                f"  --cmai-radius: {radius};\n"
                "}\n"
            )
            if "/* Codebase Memory AI — Redesign Studio Theme Tokens */" in old_text:
                new_text = re.sub(
                    r"/\* Codebase Memory AI — Redesign Studio Theme Tokens \*/.*?\}\s*",
                    block,
                    old_text,
                    flags=re.DOTALL,
                )
            else:
                new_text = (old_text.rstrip() + "\n\n" + block) if old_text.strip() else block

            planned_files.append(
                {
                    "path": target_rel,
                    "reason": f"Update design tokens only (primary={primary}, bg={bg}, radius={radius}); markup unchanged.",
                    "content": new_text,
                }
            )

        elif mode_key == "recreate":
            comp_name = re.sub(r"[^a-zA-Z0-9]", "", str(options.get("component_name") or "AdaptedNavbar").title()) or "AdaptedNavbar"
            spec = options.get("spec") if isinstance(options.get("spec"), dict) else {
                "page": {"title": comp_name},
                "structure": {"landmarks": ["header", "nav"]},
                "tokens": {"colors": [options.get("background_color", "#050B14"), options.get("primary_color", "#00D9F5")]},
            }
            reuse_btn = any(os.path.basename(p).lower() == "button.tsx" for p in meta["baseline_hashes"].keys())
            strat = get_strategy("spec_based").generate(
                spec=spec,
                component_name=comp_name,
                source_label=comp_name,
                reuse_button=reuse_btn,
            )
            target_rel = f"src/components/{comp_name}.tsx"
            collision = target_rel in meta["baseline_hashes"] or os.path.isfile(os.path.join(work_dir, target_rel))
            planned_files.append(
                {
                    "path": target_rel,
                    "reason": (
                        f"Generate original {strat.pattern_used} component "
                        + ("(reuses existing Button)" if reuse_btn else "(standalone)")
                        + (" [CONFLICT: file exists]" if collision else "")
                    ),
                    "conflict": collision,
                    "content": strat.code,
                }
            )

        elif mode_key == "redesign":
            target_page = _safe_rel_path(str(options.get("target_page") or "index.html"))
            abs_target = os.path.join(work_dir, target_page)
            if not os.path.isfile(abs_target):
                # Fallback to first HTML or TSX file
                candidates = [p for p in meta["baseline_hashes"].keys() if p.lower().endswith((".html", ".tsx", ".jsx"))]
                if not candidates:
                    raise AppException("No HTML/TSX page found in working copy to redesign.", status_code=404)
                target_page = candidates[0]
                abs_target = os.path.join(work_dir, target_page)

            old_text = open(abs_target, "r", encoding="utf-8", errors="ignore").read()
            if target_page.lower().endswith(".html"):
                addition = (
                    "\n<style id=\"cmai-redesign-a11y\">\n"
                    "  :focus-visible { outline: 2px solid #00D9F5; outline-offset: 2px; }\n"
                    "  @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }\n"
                    "</style>\n"
                )
                if 'id="cmai-redesign-a11y"' in old_text:
                    new_text = old_text
                elif "</head>" in old_text:
                    new_text = old_text.replace("</head>", addition + "</head>", 1)
                else:
                    new_text = addition + old_text
            else:
                note = "// Redesign review: ensure keyboard focus rings, responsive flex/grid wrapping, and prefers-reduced-motion.\n"
                new_text = old_text if note.strip() in old_text else note + old_text

            planned_files.append(
                {
                    "path": target_page,
                    "reason": "Single-page accessibility, focus-ring, and reduced-motion redesign upgrade.",
                    "content": new_text,
                }
            )

        plan = {
            "plan_id": str(uuid.uuid4())[:8],
            "mode": mode_key,
            "files": planned_files,
            "new_dependencies": new_deps,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "status": "awaiting_approval",
        }
        meta["pending_plan"] = plan
        self._save_meta(session_id, meta)
        # Return summary without hiding content preview length
        return {
            "plan_id": plan["plan_id"],
            "mode": plan["mode"],
            "status": plan["status"],
            "new_dependencies": new_deps,
            "files": [
                {"path": f["path"], "reason": f["reason"], "conflict": bool(f.get("conflict", False))}
                for f in planned_files
            ],
        }

    def approve_and_apply_plan(self, session_id: str, plan_id: str) -> Dict[str, Any]:
        """Applies an approved change plan strictly to the working copy as a numbered patch."""
        meta = self._load_meta(session_id)
        plan = meta.get("pending_plan")
        if not plan or plan.get("plan_id") != plan_id:
            raise AppException("Change plan not found or already applied.", status_code=404)

        work_dir = self._working_dir(session_id)
        patch_num = len(meta["patches"]) + 1
        snap_dir = os.path.join(self._snapshots_dir(session_id), f"patch_{patch_num}")
        os.makedirs(snap_dir, exist_ok=True)

        changed_files: List[Dict[str, Any]] = []
        combined_diffs: List[str] = []
        worst_status = "Partially verified"

        for item in plan["files"]:
            rel = _safe_rel_path(item["path"])
            dest = os.path.join(work_dir, rel)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            existed = os.path.isfile(dest)
            before = open(dest, "r", encoding="utf-8", errors="ignore").read() if existed else ""
            after = item["content"]

            # Backup pre-patch content for rollback
            if existed:
                bpath = os.path.join(snap_dir, rel)
                os.makedirs(os.path.dirname(bpath), exist_ok=True)
                with open(bpath, "w", encoding="utf-8") as fp:
                    fp.write(before)

            with open(dest, "w", encoding="utf-8") as fp:
                fp.write(after)

            ver = verification_engine.verify_change(rel, after, run_external_tools=False)
            if ver.status == "Unverified":
                worst_status = "Unverified"

            diff_txt = "\n".join(
                difflib.unified_diff(
                    before.splitlines(),
                    after.splitlines(),
                    fromfile=f"a/{rel}" if existed else "/dev/null",
                    tofile=f"b/{rel}",
                    lineterm="",
                )
            )
            combined_diffs.append(diff_txt)
            changed_files.append(
                {
                    "path": rel,
                    "existed_before": existed,
                    "reason": item["reason"],
                    "verification_status": ver.status,
                    "evidence": [e.model_dump() for e in ver.evidence],
                }
            )

        patch_record = {
            "number": patch_num,
            "mode": plan["mode"],
            "created_at": datetime.now(timezone.utc).isoformat(),
            "verification_status": worst_status,
            "files": changed_files,
            "diff_text": "\n".join(combined_diffs),
            "reverted": False,
        }
        meta["patches"].append(patch_record)
        meta["pending_plan"] = None
        if plan.get("new_dependencies"):
            meta["new_dependencies"] = sorted(set(meta["new_dependencies"] + plan["new_dependencies"]))
        self._save_meta(session_id, meta)
        return patch_record

    def rollback_to_patch(self, session_id: str, target_patch_number: int) -> Dict[str, Any]:
        """Reverts patches down to (and removing) patches > target_patch_number."""
        meta = self._load_meta(session_id)
        work_dir = self._working_dir(session_id)
        reverted_count = 0

        for patch in reversed(meta["patches"]):
            if patch["number"] <= target_patch_number:
                break
            if patch.get("reverted"):
                continue
            snap_dir = os.path.join(self._snapshots_dir(session_id), f"patch_{patch['number']}")
            for fmeta in patch["files"]:
                rel = fmeta["path"]
                dest = os.path.join(work_dir, rel)
                if fmeta.get("existed_before"):
                    bpath = os.path.join(snap_dir, rel)
                    if os.path.isfile(bpath):
                        os.makedirs(os.path.dirname(dest), exist_ok=True)
                        shutil.copy2(bpath, dest)
                elif os.path.isfile(dest):
                    os.remove(dest)
            patch["reverted"] = True
            reverted_count += 1

        self._save_meta(session_id, meta)
        return {"target_patch": target_patch_number, "reverted_patches": reverted_count}

    def _collect_changed_files(self, session_id: str) -> List[str]:
        meta = self._load_meta(session_id)
        work_dir = self._working_dir(session_id)
        changed = set()
        for patch in meta["patches"]:
            if not patch.get("reverted"):
                for f in patch["files"]:
                    if os.path.isfile(os.path.join(work_dir, f["path"])):
                        changed.add(f["path"])
        return sorted(changed)

    def build_download_zip(self, session_id: str) -> bytes:
        """Builds a secret-scanned ZIP package containing changed files + audit markdowns."""
        meta = self._load_meta(session_id)
        work_dir = self._working_dir(session_id)
        base_dir = self._baseline_dir(session_id)
        changed_paths = self._collect_changed_files(session_id)

        # Secret scan BEFORE creating ZIP — blocks download and names offending file(s)
        flagged_files: List[str] = []
        file_contents: Dict[str, str] = {}
        for rel in changed_paths:
            abs_f = os.path.join(work_dir, rel)
            txt = open(abs_f, "r", encoding="utf-8", errors="ignore").read()
            if scan_text_for_secrets(txt):
                flagged_files.append(rel)
            file_contents[rel] = txt

        if flagged_files:
            raise AppException(
                f"Download blocked by secret scan. Remove potential secret(s) in: {', '.join(flagged_files)}",
                status_code=409,
            )

        # Compute unified diff against baseline (`git apply`-compatible)
        patch_chunks: List[str] = []
        for rel in changed_paths:
            base_f = os.path.join(base_dir, rel)
            old_lines = open(base_f, "r", encoding="utf-8", errors="ignore").read().splitlines() if os.path.isfile(base_f) else []
            new_lines = file_contents[rel].splitlines()
            patch_chunks.append(
                "\n".join(
                    difflib.unified_diff(
                        old_lines,
                        new_lines,
                        fromfile=f"a/{rel}",
                        tofile=f"b/{rel}",
                        lineterm="",
                    )
                )
            )

        changes_md = ["# Changes Summary\n"]
        ver_md = ["# Verification Evidence\n"]
        for p in meta["patches"]:
            if p.get("reverted"):
                continue
            changes_md.append(f"## Patch #{p['number']} ({p['mode']})\n")
            ver_md.append(f"## Patch #{p['number']} — **{p['verification_status']}**\n")
            for f in p["files"]:
                changes_md.append(f"- `{f['path']}`: {f['reason']}\n")
                ver_md.append(f"- `{f['path']}` ({f['verification_status']})\n")
                for ev in f.get("evidence", []):
                    ver_md.append(f"  - `{ev['command']}` → exit `{ev['exit_code']}`: {ev['output_excerpt']}\n")

        deps = meta.get("new_dependencies", [])
        deps_md = "# New Dependencies\n\n" + ("\n".join(f"- {d}" for d in deps) if deps else "None added.\n")

        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for rel, txt in file_contents.items():
                zf.writestr(rel, txt)
            zf.writestr("CHANGES.md", "".join(changes_md))
            zf.writestr("changes.patch", "\n\n".join(patch_chunks))
            zf.writestr("VERIFICATION.md", "".join(ver_md))
            zf.writestr("NEW_DEPENDENCIES.md", deps_md)
        return buf.getvalue()

    def apply_to_original(self, session_id: str, confirm_apply: bool = False) -> Dict[str, Any]:
        """Explicitly applies working-copy changes to the original project with hash guard."""
        if not confirm_apply:
            raise AppException("Explicit confirmation is required to apply changes to original project files.", status_code=409)

        meta = self._load_meta(session_id)
        src_root = meta["source_root"]
        work_dir = self._working_dir(session_id)
        changed_paths = self._collect_changed_files(session_id)
        if not changed_paths:
            raise AppException("No active patches to apply.", status_code=400)

        # Refuse if ANY original file changed since session began
        drifted: List[str] = []
        for rel in changed_paths:
            expected_hash = meta["baseline_hashes"].get(rel)
            current_hash = _sha256_file(os.path.join(src_root, rel))
            if expected_hash is not None and current_hash != expected_hash:
                drifted.append(rel)
        if drifted:
            raise AppException(
                f"Original files changed since session started ({', '.join(drifted)}). Rebase or start a new session.",
                status_code=409,
            )

        backup_dir = os.path.join(self._session_dir(session_id), ".cmai_meta", "original_backup")
        os.makedirs(backup_dir, exist_ok=True)
        applied_files: List[str] = []

        for rel in changed_paths:
            src_f = os.path.join(work_dir, rel)
            dst_f = os.path.join(src_root, rel)
            if os.path.isfile(dst_f):
                bk = os.path.join(backup_dir, rel)
                os.makedirs(os.path.dirname(bk), exist_ok=True)
                shutil.copy2(dst_f, bk)
            os.makedirs(os.path.dirname(dst_f), exist_ok=True)
            shutil.copy2(src_f, dst_f)
            applied_files.append(rel)

        meta["applied_to_original"] = True
        meta["applied_backup_dir"] = backup_dir
        self._save_meta(session_id, meta)
        return {"applied": True, "files": applied_files}


redesign_studio_service = RedesignStudioService()
