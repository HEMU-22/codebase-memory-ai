import os
import subprocess
from dataclasses import dataclass
from typing import Dict, List, Optional

from backend.app.services.local_save import scan_content_for_secrets


class GitOutputError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass
class PatchCommitResult:
    branch_name: str
    commits_created: int
    repo_dir: str
    mode: str  # "git_branch" | "patch_only"


def _is_git_repo(repo_dir: str) -> bool:
    return os.path.isdir(os.path.join(repo_dir, ".git"))


def _run_git(repo_dir: str, args: List[str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["git", *args],
        cwd=repo_dir,
        shell=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        check=False,
    )


def apply_patches_to_git_branch(
    repo_dir: str,
    branch_name: str,
    approved_patches: List[Dict[str, str]],
) -> PatchCommitResult:
    """Commits ONLY approved patches to a new git branch after running secret scan.

    Each patch dict expects: { "path": str, "content": str, "message": str }.
    """
    # 1. Secret scan EVERY patch before writing or committing
    for patch in approved_patches:
        findings = scan_content_for_secrets(patch["path"], patch["content"])
        if findings:
            raise GitOutputError(
                "secret_detected",
                f"Export blocked: potential secret detected in '{patch['path']}' ({findings[0]['rule']}).",
            )

    if not _is_git_repo(repo_dir):
        return PatchCommitResult(
            branch_name="",
            commits_created=0,
            repo_dir=repo_dir,
            mode="patch_only",
        )

    safe_branch = branch_name.strip().replace(" ", "-")
    if not safe_branch or safe_branch.startswith("-") or ".." in safe_branch:
        raise GitOutputError("invalid_branch", f"Invalid branch name: '{branch_name}'")

    r_co = _run_git(repo_dir, ["checkout", "-B", safe_branch])
    if r_co.returncode != 0:
        raise GitOutputError("git_error", f"Failed creating branch '{safe_branch}': {r_co.stderr.strip()}")

    commits = 0
    for patch in approved_patches:
        rel = patch["path"].replace("\\", "/").lstrip("/")
        if ".." in rel.split("/"):
            raise GitOutputError("invalid_path", f"Disallowed path: '{rel}'")
        target = os.path.abspath(os.path.join(repo_dir, rel))
        if not target.startswith(os.path.abspath(repo_dir) + os.sep):
            raise GitOutputError("invalid_path", f"Path escapes repository: '{rel}'")
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with open(target, "w", encoding="utf-8") as fp:
            fp.write(patch["content"])

        _run_git(repo_dir, ["add", rel])
        msg = patch.get("message") or f"Apply approved patch to {rel}"
        r_cm = _run_git(
            repo_dir,
            [
                "-c", "user.name=Codebase Memory AI",
                "-c", "user.email=local@codebase-memory.invalid",
                "commit", "-m", msg,
            ],
        )
        if r_cm.returncode == 0:
            commits += 1

    return PatchCommitResult(
        branch_name=safe_branch,
        commits_created=commits,
        repo_dir=repo_dir,
        mode="git_branch",
    )
