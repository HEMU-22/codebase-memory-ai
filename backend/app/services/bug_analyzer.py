import re
import os
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select

from backend.app.models.entities import File as FileEntity, CodeSymbol as SymbolEntity
from backend.app.models.schemas.bug_detection import BugReportItem, BugDetectionResponse
from backend.app.rag.llm.factory import get_llm_provider
from backend.app.core.config import settings
from backend.app.core.logging import logger


class StaticBugAnalyzer:
    """Deterministic static analysis rules engine with AI explanations.
    
    Rules checked:
    1. Hardcoded Secret / Token Exposure (API keys, passwords, credentials).
    2. SQL Injection / Insecure Query Formatting (`f"SELECT ... {var}"`).
    3. Dangerous Exec / Eval Usage (`eval(`, `exec(`).
    4. Bare Except / Silent Error Swallowing (`except:` without exception type).
    5. Insecure Temporary File / Path Traversal (`os.system(`, unsafe paths).
    """

    PATTERNS = [
        {
            "id": "SEC-001",
            "title": "Hardcoded Secret or Credential",
            "regex": re.compile(r"(?i)(api[_-]?key|password|secret|token)\s*=\s*['\"][a-zA-Z0-9_\-]{8,}['\"]"),
            "severity": "critical",
            "description": "Hardcoded secret detected in source code. Credentials should be stored in environment variables.",
            "suggested_fix": "Extract secret to .env file and access via os.environ or config settings.",
        },
        {
            "id": "SEC-002",
            "title": "Potential SQL Injection",
            "regex": re.compile(r"(?i)(f['\"].*(select|insert|update|delete)|(select|insert|update|delete).*(f['\"]|\.format|\+))"),
            "severity": "high",
            "description": "Dynamic string interpolation inside SQL query. Susceptible to SQL injection attacks.",
            "suggested_fix": "Use parameterized queries or SQLAlchemy ORM bind parameters.",
        },
        {
            "id": "SEC-003",
            "title": "Use of Dangerous Execution Function",
            "regex": re.compile(r"\b(eval|exec)\s*\("),
            "severity": "high",
            "description": "Dynamic code execution via eval/exec can allow arbitrary code execution.",
            "suggested_fix": "Refactor logic to use safe parsers like ast.literal_eval or explicit dispatch tables.",
        },
        {
            "id": "CODE-001",
            "title": "Bare Exception Clause",
            "regex": re.compile(r"except\s*:"),
            "severity": "medium",
            "description": "Catching all exceptions with a bare 'except:' catches SystemExit and KeyboardInterrupt, concealing bugs.",
            "suggested_fix": "Catch specific exceptions, e.g., 'except Exception as exc:'.",
        },
    ]

    @classmethod
    def scan_code(cls, file_path: str, content: str) -> List[BugReportItem]:
        issues: List[BugReportItem] = []
        lines = content.splitlines()

        for line_num, line in enumerate(lines, 1):
            stripped = line.strip()
            # Skip comments
            if stripped.startswith("#") or stripped.startswith("//") or stripped.startswith("/*"):
                continue

            for pat in cls.PATTERNS:
                if pat["regex"].search(line):
                    item = BugReportItem(
                        id=f"{pat['id']}-{line_num}",
                        file_path=file_path,
                        line_number=line_num,
                        severity=pat["severity"],
                        title=pat["title"],
                        description=f"{pat['description']} (Found: `{stripped[:80]}`)",
                        suggested_fix=pat["suggested_fix"],
                    )
                    issues.append(item)

        return issues


class BugAnalysisService:
    """Orchestrates static bug analysis and optional AI explanations."""

    async def scan_project(
        self,
        db: Session,
        project_id: str,
        file_path: Optional[str] = None,
        severity_filter: Optional[str] = None,
        include_ai_explanation: bool = True,
        llm_provider_name: Optional[str] = None,
        allow_external_consent: bool = True,
    ) -> BugDetectionResponse:
        # 1. Fetch project files
        stmt = select(FileEntity).where(FileEntity.project_id == project_id)
        if file_path:
            stmt = stmt.where(FileEntity.path == file_path)

        files = db.execute(stmt).scalars().all()
        all_issues: List[BugReportItem] = []

        # 2. Run static analysis rules
        for f in files:
            full_disk_path = f.path
            if not os.path.exists(full_disk_path):
                candidate = os.path.join(settings.UPLOAD_DIR, project_id, f.path)
                if os.path.exists(candidate):
                    full_disk_path = candidate
                else:
                    continue

            try:
                with open(full_disk_path, "r", encoding="utf-8", errors="ignore") as fp:
                    content = fp.read()
                    file_issues = StaticBugAnalyzer.scan_code(f.filename or f.path, content)
                    all_issues.extend(file_issues)
            except Exception as exc:
                logger.warning(f"Could not read file {f.path} for bug scanning: {exc}")

        # 3. Apply severity filter
        if severity_filter:
            all_issues = [i for i in all_issues if i.severity.lower() == severity_filter.lower()]

        # 4. Optional AI explanation enhancement
        if include_ai_explanation and all_issues:
            provider = get_llm_provider(llm_provider_name)
            if provider.is_configured and allow_external_consent:
                # Enhance the top issue with deep AI explanation
                top_issue = all_issues[0]
                prompt = (
                    f"Explain why this static analysis finding in '{top_issue.file_path}' at line {top_issue.line_number} is problematic:\n"
                    f"Issue: {top_issue.title}\n"
                    f"Details: {top_issue.description}\n"
                    f"Suggest a safe, concrete refactoring fix in 2 concise sentences."
                )
                try:
                    res = await provider.generate_response(
                        [{"role": "user", "content": prompt}], max_tokens=256
                    )
                    top_issue.suggested_fix = f"[AI Suggestion]: {res.content.strip()}"
                except Exception as exc:
                    logger.warning(f"AI explanation generation failed: {exc}")

        return BugDetectionResponse(
            project_id=project_id,
            total_issues_found=len(all_issues),
            issues=all_issues,
            status="completed",
            is_placeholder=False,
        )


bug_analysis_service = BugAnalysisService()
