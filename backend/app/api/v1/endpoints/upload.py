import os
import uuid
import zipfile
from typing import List, Optional
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.db.session import get_db
from backend.app.models.entities import (
    Project as ProjectEntity,
    AnalysisJob as JobEntity,
)
from backend.app.models.schemas.common import APIResponse
from backend.app.models.schemas.upload import (
    FileUploadResponse,
    RejectedFileMeta,
    UploadedFileMeta,
)
from backend.app.services.indexer import indexer_service, safe_extract_zip
from backend.app.services.metrics_service import record_event

router = APIRouter()


def _validate_archive_safety(zip_path: str) -> Optional[str]:
    """Quick pre-check for corrupted archives, Zip-Slip, and uncompressed size limit."""
    max_bytes = settings.MAX_ARCHIVE_SIZE_MB * 1024 * 1024
    total_uncompressed = 0
    try:
        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.infolist():
                total_uncompressed += member.file_size
                if total_uncompressed > max_bytes:
                    return f"Archive exceeds max uncompressed limit of {settings.MAX_ARCHIVE_SIZE_MB}MB"
                fname = member.filename
                if fname.startswith("/") or fname.startswith("\\") or ".." in fname:
                    return f"Security rejection: suspicious path '{fname}' in archive"
    except zipfile.BadZipFile:
        return "Corrupted or invalid ZIP archive"
    return None


@router.post(
    "/{project_id}",
    response_model=APIResponse[FileUploadResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Upload codebase files and auto-index",
    description="Upload source files or .zip archives for a project, validate safely, extract, and automatically run AST indexing.",
)
async def upload_codebase_files(
    project_id: str,
    files: List[UploadFile] = File(..., description="List of source files or zip archive"),
    db: Session = Depends(get_db),
) -> APIResponse[FileUploadResponse]:
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No files provided for upload.",
        )

    project_upload_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, os.path.basename(project_id)))
    os.makedirs(project_upload_dir, exist_ok=True)

    max_archive_bytes = settings.MAX_ARCHIVE_SIZE_MB * 1024 * 1024
    max_single_bytes = settings.MAX_INDEXABLE_FILE_SIZE_KB * 1024
    ignored_exts = set(settings.IGNORED_EXTENSIONS)

    accepted_meta: List[UploadedFileMeta] = []
    rejected_meta: List[RejectedFileMeta] = []
    total_bytes = 0

    for file in files:
        raw_name = file.filename or "unnamed_file"
        safe_filename = os.path.basename(raw_name).strip()
        if not safe_filename or safe_filename in (".", ".."):
            rejected_meta.append(
                RejectedFileMeta(filename=raw_name, reason="Invalid filename", code="invalid_name")
            )
            await file.close()
            continue

        _, ext = os.path.splitext(safe_filename.lower())
        is_zip = ext == ".zip"
        is_pdf = ext == ".pdf"

        if not is_zip and not is_pdf and ext in ignored_exts:
            rejected_meta.append(
                RejectedFileMeta(
                    filename=safe_filename,
                    reason=f"Unsupported or binary file extension '{ext}'",
                    code="unsupported_extension",
                )
            )
            await file.close()
            continue

        destination_path = os.path.abspath(os.path.join(project_upload_dir, safe_filename))
        if not destination_path.startswith(project_upload_dir + os.sep):
            rejected_meta.append(
                RejectedFileMeta(
                    filename=raw_name,
                    reason="Path traversal detected",
                    code="path_traversal",
                )
            )
            await file.close()
            continue

        max_pdf_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
        limit_bytes = max_archive_bytes if is_zip else (max_pdf_bytes if is_pdf else max_single_bytes)
        file_size = 0
        oversized = False
        try:
            with open(destination_path, "wb") as buffer:
                while chunk := await file.read(1024 * 1024):  # 1MB chunks
                    file_size += len(chunk)
                    if file_size > limit_bytes:
                        oversized = True
                        break
                    buffer.write(chunk)
        finally:
            await file.close()

        if oversized:
            try:
                os.remove(destination_path)
            except OSError:
                pass
            label = f"{settings.MAX_ARCHIVE_SIZE_MB}MB" if is_zip else f"{settings.MAX_INDEXABLE_FILE_SIZE_KB}KB"
            rejected_meta.append(
                RejectedFileMeta(
                    filename=safe_filename,
                    reason=f"File exceeds size limit ({label})",
                    code="too_large",
                )
            )
            continue

        if file_size == 0:
            try:
                os.remove(destination_path)
            except OSError:
                pass
            rejected_meta.append(
                RejectedFileMeta(filename=safe_filename, reason="File is empty", code="empty_file")
            )
            continue

        # Validate & unpack ZIP safely
        if is_zip:
            zip_err = _validate_archive_safety(destination_path)
            if zip_err:
                try:
                    os.remove(destination_path)
                except OSError:
                    pass
                rejected_meta.append(
                    RejectedFileMeta(filename=safe_filename, reason=zip_err, code="unsafe_archive")
                )
                continue
            try:
                unpacked_dir = os.path.join(project_upload_dir, f"unpacked_{os.path.splitext(safe_filename)[0]}")
                safe_extract_zip(destination_path, unpacked_dir)
            except Exception as exc:
                try:
                    os.remove(destination_path)
                except OSError:
                    pass
                rejected_meta.append(
                    RejectedFileMeta(filename=safe_filename, reason=str(exc), code="extract_failed")
                )
                continue

        total_bytes += file_size
        accepted_meta.append(
            UploadedFileMeta(
                filename=safe_filename,
                size_bytes=file_size,
                content_type=file.content_type,
                path=destination_path,
            )
        )

    # Auto-index when a valid SQLAlchemy Session is injected and project exists
    job_id: Optional[str] = None
    files_indexed = 0
    symbols_extracted = 0
    relationships_extracted = 0
    indexing_status: Optional[str] = None
    error_message: Optional[str] = None

    if accepted_meta and isinstance(db, Session):
        try:
            record_event("upload_succeeded", project_id=project_id, meta={"file_count": len(accepted_meta)})
        except Exception:
            pass
        project = db.get(ProjectEntity, project_id)
        if project:
            job_id = str(uuid.uuid4())
            job = JobEntity(id=job_id, project_id=project_id, status="pending")
            db.add(job)
            db.commit()
            db.refresh(job)
            try:
                indexer_service.run_indexing(db, project_id, job_id)
                db.refresh(job)
                files_indexed = job.files_processed
                symbols_extracted = job.symbols_extracted
                relationships_extracted = job.relationships_extracted
                indexing_status = job.status
                error_message = job.error_message
            except Exception as idx_err:
                logger.exception(f"Auto-indexing failed after upload for '{project_id}': {idx_err}")
                indexing_status = "error"
                error_message = str(idx_err)
                project.status = "error"
                db.commit()

    overall_status = (
        "uploaded_and_indexed"
        if indexing_status == "completed" and files_indexed > 0
        else ("uploaded_successfully" if accepted_meta else "rejected")
    )

    response_data = FileUploadResponse(
        project_id=project_id,
        uploaded_files=accepted_meta,
        accepted_files=accepted_meta,
        rejected_files=rejected_meta,
        total_files=len(accepted_meta),
        total_bytes=total_bytes,
        job_id=job_id,
        files_indexed=files_indexed,
        symbols_extracted=symbols_extracted,
        relationships_extracted=relationships_extracted,
        indexing_status=indexing_status,
        error_message=error_message,
        status=overall_status,
    )

    if accepted_meta and indexing_status == "completed" and files_indexed > 0:
        msg = (
            f"Uploaded {len(accepted_meta)} file(s) and indexed {files_indexed} source file(s) "
            f"({symbols_extracted} symbols)."
        )
    elif accepted_meta:
        msg = f"Uploaded {len(accepted_meta)} file(s) for project '{project_id}'"
    else:
        msg = f"All {len(rejected_meta)} uploaded file(s) were rejected."

    return APIResponse(
        success=len(accepted_meta) > 0,
        message=msg,
        data=response_data,
    )


@router.get(
    "/{project_id}/files",
    response_model=APIResponse[List[UploadedFileMeta]],
    summary="List uploaded files for a project",
    description="Returns metadata of files uploaded to the project upload directory.",
)
async def list_uploaded_files(project_id: str) -> APIResponse[List[UploadedFileMeta]]:
    project_upload_dir = os.path.join(settings.UPLOAD_DIR, os.path.basename(project_id))
    if not os.path.exists(project_upload_dir):
        return APIResponse(
            success=True,
            message="No upload directory found for this project",
            data=[],
        )

    file_list: List[UploadedFileMeta] = []
    for root, _, files in os.walk(project_upload_dir):
        for f in files:
            full_path = os.path.join(root, f)
            size = os.path.getsize(full_path)
            file_list.append(
                UploadedFileMeta(
                    filename=f,
                    size_bytes=size,
                    path=full_path,
                )
            )

    return APIResponse(
        success=True,
        message=f"Found {len(file_list)} files for project '{project_id}'",
        data=file_list,
    )
