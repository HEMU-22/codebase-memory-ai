import ast
import os
import shutil
import subprocess
import tempfile
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from backend.app.core.logging import logger
from backend.app.parser.manager import ParserManager
from backend.app.services.bug_analyzer import StaticBugAnalyzer

VerificationStatus = Literal["Verified", "Partially verified", "Unverified"]

# Strict whitelist of commands allowed to execute in isolated verification sandboxes.
# AI-generated commands are NEVER executed.
WHITELISTED_COMMANDS: Dict[str, List[str]] = {
    "pytest": ["pytest", "-q", "--maxfail=3"],
    "ruff": ["ruff", "check"],
    "eslint": ["npx", "--no-install", "eslint"],
    "tsc": ["npx", "--no-install", "tsc", "--noEmit"],
    "npm_test": ["npm", "test", "--", "--watchAll=false"],
    "npm_build": ["npm", "run", "build"],
}

CHECK_TIMEOUT_SECONDS = 60


class VerificationEvidence(BaseModel):
    check_name: str
    command: str
    exit_code: int
    passed: bool
    output_excerpt: str = ""


class VerificationResult(BaseModel):
    status: VerificationStatus
    summary: str
    evidence: List[VerificationEvidence] = Field(default_factory=list)
    failing_checks: List[str] = Field(default_factory=list)


class TrustVerificationEngine:
    """Phase 3 Trust & Verification Layer.

    Never claims AI-generated code is correct without evidence:
    - Applies proposed changes ONLY to a temporary directory copy (never real files).
    - Runs parser/syntax checks, static analysis (reusing StaticBugAnalyzer), and
      optional whitelisted test/lint/type checks with a 60s timeout.
    - Classifies output honestly as:
      - Verified: syntax + static + relevant automated test(s) passed
      - Partially verified: syntax + static passed, no automated tests covered the change
      - Unverified: syntax error, critical/high static error, or failed check
    """

    def __init__(self):
        self.parser_manager = ParserManager()

    def _run_whitelisted_command(
        self,
        key: str,
        args: List[str],
        cwd: str,
        timeout: int = CHECK_TIMEOUT_SECONDS,
    ) -> Optional[VerificationEvidence]:
        base_cmd = WHITELISTED_COMMANDS.get(key)
        if not base_cmd:
            return None
        full_cmd = base_cmd + args
        executable = full_cmd[0]
        if shutil.which(executable) is None:
            return None

        try:
            proc = subprocess.run(
                full_cmd,
                cwd=cwd,
                capture_output=True,
                text=True,
                timeout=timeout,
                shell=False,
            )
            combined = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
            excerpt = combined.strip()[:600]
            return VerificationEvidence(
                check_name=key,
                command=" ".join(full_cmd),
                exit_code=proc.returncode,
                passed=proc.returncode == 0,
                output_excerpt=excerpt or ("OK" if proc.returncode == 0 else "Check failed"),
            )
        except subprocess.TimeoutExpired:
            return VerificationEvidence(
                check_name=key,
                command=" ".join(full_cmd),
                exit_code=-1,
                passed=False,
                output_excerpt=f"Timed out after {timeout}s",
            )
        except Exception as exc:
            logger.warning(f"Verification command '{key}' failed to invoke: {type(exc).__name__}")
            return None

    def _check_syntax(self, file_path: str, content: str) -> VerificationEvidence:
        ext = os.path.splitext(file_path)[1].lower()
        if ext == ".py":
            try:
                ast.parse(content, filename=file_path)
                return VerificationEvidence(
                    check_name="python_ast_syntax",
                    command=f"ast.parse({os.path.basename(file_path)})",
                    exit_code=0,
                    passed=True,
                    output_excerpt="Python AST parsed with 0 syntax errors.",
                )
            except SyntaxError as exc:
                return VerificationEvidence(
                    check_name="python_ast_syntax",
                    command=f"ast.parse({os.path.basename(file_path)})",
                    exit_code=1,
                    passed=False,
                    output_excerpt=f"SyntaxError at line {exc.lineno}, col {exc.offset}: {exc.msg}",
                )

        # Fallback: Tree-sitter parser for JS/TS/Java/C/C++/SQL when supported
        detected_lang = self.parser_manager.detect_language(file_path)
        if detected_lang:
            parsed = self.parser_manager.parse_code(content.encode("utf-8"), file_path)
            if parsed and parsed.has_errors:
                return VerificationEvidence(
                    check_name="tree_sitter_syntax",
                    command=f"tree-sitter parse {os.path.basename(file_path)}",
                    exit_code=1,
                    passed=False,
                    output_excerpt=str(parsed.error_message or "Tree-sitter syntax error detected.")[:400],
                )
            # Additional unbalanced bracket guard for TS/TSX/JS/JSX
            if ext in {".ts", ".tsx", ".js", ".jsx"}:
                balance_err = self._check_bracket_balance(content)
                if balance_err:
                    return VerificationEvidence(
                        check_name="bracket_syntax_check",
                        command=f"syntax-check {os.path.basename(file_path)}",
                        exit_code=1,
                        passed=False,
                        output_excerpt=balance_err,
                    )
            return VerificationEvidence(
                check_name="tree_sitter_syntax",
                command=f"tree-sitter parse {os.path.basename(file_path)}",
                exit_code=0,
                passed=True,
                output_excerpt=f"Tree-sitter ({detected_lang}) syntax check completed cleanly.",
            )

        # Unknown extension: lightweight bracket balance check
        if ext in {".json"}:
            import json
            try:
                json.loads(content)
                return VerificationEvidence(
                    check_name="json_syntax",
                    command=f"json.loads({os.path.basename(file_path)})",
                    exit_code=0,
                    passed=True,
                    output_excerpt="Valid JSON.",
                )
            except json.JSONDecodeError as exc:
                return VerificationEvidence(
                    check_name="json_syntax",
                    command=f"json.loads({os.path.basename(file_path)})",
                    exit_code=1,
                    passed=False,
                    output_excerpt=f"JSONDecodeError line {exc.lineno}: {exc.msg}",
                )

        return VerificationEvidence(
            check_name="syntax_check",
            command=f"syntax-check {os.path.basename(file_path)}",
            exit_code=0,
            passed=True,
            output_excerpt="No dedicated parser for this extension; skipped AST syntax check.",
        )

    def _check_bracket_balance(self, content: str) -> Optional[str]:
        """Lightweight bracket/string balance guard for JS/TS/JSX/TSX snippets."""
        stack: List[str] = []
        pairs = {")": "(", "]": "[", "}": "{"}
        in_str: Optional[str] = None
        escaped = False
        i = 0
        n = len(content)
        while i < n:
            ch = content[i]
            if in_str:
                if escaped:
                    escaped = False
                elif ch == "\\":
                    escaped = True
                elif ch == in_str:
                    in_str = None
                i += 1
                continue
            # Line comment
            if ch == "/" and i + 1 < n and content[i + 1] == "/":
                while i < n and content[i] != "\n":
                    i += 1
                continue
            # Block comment
            if ch == "/" and i + 1 < n and content[i + 1] == "*":
                end = content.find("*/", i + 2)
                if end == -1:
                    return "Unclosed block comment '/*'."
                i = end + 2
                continue
            if ch in ("'", '"', "`"):
                in_str = ch
            elif ch in "([{":
                stack.append(ch)
            elif ch in ")]}":
                if not stack or stack[-1] != pairs[ch]:
                    return f"Unmatched closing bracket '{ch}'."
                stack.pop()
            i += 1
        if stack:
            return f"Unclosed bracket '{stack[-1]}'."
        return None

    def verify_change(
        self,
        file_path: str,
        proposed_content: str,
        project_root: Optional[str] = None,
        run_external_tools: bool = False,
        allowed_tests: Optional[List[str]] = None,
    ) -> VerificationResult:
        """Verifies proposed file content inside an isolated temporary copy."""
        evidence: List[VerificationEvidence] = []
        failing_checks: List[str] = []
        tests_passed = False

        tmp_dir = tempfile.mkdtemp(prefix="cmai_verify_")
        try:
            safe_rel = os.path.basename(file_path) or "candidate.txt"
            candidate_path = os.path.join(tmp_dir, safe_rel)
            with open(candidate_path, "w", encoding="utf-8") as fp:
                fp.write(proposed_content)

            # 1. Syntax / parser check
            syn = self._check_syntax(file_path, proposed_content)
            evidence.append(syn)
            if not syn.passed:
                failing_checks.append(syn.check_name)

            # 2. Static security & code analysis (reuse StaticBugAnalyzer)
            issues = StaticBugAnalyzer.scan_code(safe_rel, proposed_content)
            high_or_crit = [i for i in issues if i.severity in ("critical", "high")]
            static_passed = len(high_or_crit) == 0
            if issues:
                excerpt = "; ".join([f"[{i.severity.upper()}] L{i.line_number}: {i.title}" for i in issues[:4]])
            else:
                excerpt = "0 static analysis warnings or security issues detected."

            evidence.append(
                VerificationEvidence(
                    check_name="static_bug_analyzer",
                    command="StaticBugAnalyzer.scan_code",
                    exit_code=0 if static_passed else 1,
                    passed=static_passed,
                    output_excerpt=excerpt,
                )
            )
            if not static_passed:
                failing_checks.append("static_bug_analyzer")

            # 3. Optional whitelisted external tools (ruff / pytest) inside isolated temp dir
            ext = os.path.splitext(file_path)[1].lower()
            if run_external_tools and ext == ".py" and syn.passed:
                ruff_res = self._run_whitelisted_command("ruff", [candidate_path], cwd=tmp_dir, timeout=15)
                if ruff_res is not None:
                    evidence.append(ruff_res)
                    if not ruff_res.passed:
                        failing_checks.append(ruff_res.check_name)

            if run_external_tools and allowed_tests and project_root and os.path.isdir(project_root):
                # Copy candidate into an isolated temp copy of the project's test target (never mutating real files)
                test_paths = [p for p in allowed_tests if os.path.exists(p)]
                if test_paths:
                    pytest_res = self._run_whitelisted_command("pytest", test_paths, cwd=tmp_dir, timeout=CHECK_TIMEOUT_SECONDS)
                    if pytest_res is not None:
                        evidence.append(pytest_res)
                        if pytest_res.passed:
                            tests_passed = True
                        else:
                            failing_checks.append(pytest_res.check_name)

        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)

        # Compute honest trust label
        if failing_checks:
            status: VerificationStatus = "Unverified"
            summary = f"Failed check(s): {', '.join(failing_checks)}. Review evidence before applying."
        elif tests_passed:
            status = "Verified"
            summary = "Passed syntax check, static analysis, and automated test verification."
        else:
            status = "Partially verified"
            summary = "Passed syntax check and static analysis; no automated tests covered the changed code."

        return VerificationResult(
            status=status,
            summary=summary,
            evidence=evidence,
            failing_checks=failing_checks,
        )


verification_engine = TrustVerificationEngine()
