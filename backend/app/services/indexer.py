import os
import hashlib
import zipfile
import uuid
from typing import List, Dict, Tuple, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import select, delete

from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.core.exceptions import AppException
from backend.app.models.entities import (
    Project,
    File as FileEntity,
    CodeSymbol as SymbolEntity,
    CodeRelationship as RelationshipEntity,
    AnalysisJob as JobEntity,
    Embedding as EmbeddingEntity,
)
from backend.app.parser.manager import parser_manager
from backend.app.parser.schema import ParsedFileResult
from backend.app.rag.chunking.chunker import document_chunker
from backend.app.rag.embeddings.mock import DeterministicMockEmbeddingProvider
from backend.app.services.metrics_service import record_event
from backend.app.services.pdf_extractor import extract_pdf_in_worker


def is_binary_content(sample_bytes: bytes) -> bool:
    """Check if content appears to be binary by detecting null bytes."""
    return b"\x00" in sample_bytes[:1024]


def safe_extract_zip(zip_path: str, destination_dir: str) -> List[str]:
    """Safely extracts a ZIP archive protecting against path traversal and zip bombs.

    - Protects against Directory Traversal (Zip Slip).
    - Checks cumulative uncompressed size against MAX_ARCHIVE_SIZE_MB.
    - Never executes any extracted file.
    """
    extracted_paths: List[str] = []
    max_bytes = settings.MAX_ARCHIVE_SIZE_MB * 1024 * 1024
    total_uncompressed = 0
    resolved_dest = os.path.abspath(destination_dir)
    os.makedirs(resolved_dest, exist_ok=True)

    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.infolist():
            # Check uncompressed size
            total_uncompressed += member.file_size
            if total_uncompressed > max_bytes:
                raise AppException(
                    f"Archive exceeds maximum uncompressed size limit of {settings.MAX_ARCHIVE_SIZE_MB}MB",
                    status_code=400,
                )

            # Prevent Zip Slip / Path Traversal
            filename = member.filename
            if filename.startswith("/") or filename.startswith("\\") or ".." in filename:
                raise AppException(
                    f"Security Exception: Suspicious file path in archive: '{filename}'",
                    status_code=400,
                )

            target_path = os.path.abspath(os.path.join(resolved_dest, filename))
            if not target_path.startswith(resolved_dest + os.sep) and target_path != resolved_dest:
                raise AppException(
                    f"Security Exception: Path traversal attempt detected: '{filename}'",
                    status_code=400,
                )

            # Extract safely
            if member.is_dir():
                os.makedirs(target_path, exist_ok=True)
            else:
                os.makedirs(os.path.dirname(target_path), exist_ok=True)
                with zf.open(member) as source, open(target_path, "wb") as target:
                    while chunk := source.read(1024 * 1024):
                        target.write(chunk)
                extracted_paths.append(target_path)

    return extracted_paths


def scan_directory_files(root_dir: str) -> List[Tuple[str, str]]:
    """Recursively scan a directory for valid, indexable source files.

    Returns list of (absolute_path, relative_path).
    Filters out ignored directories and extensions.
    """
    results: List[Tuple[str, str]] = []
    ignored_dirs = set(settings.IGNORED_DIRECTORIES)
    ignored_exts = set(settings.IGNORED_EXTENSIONS)
    max_file_size = settings.MAX_INDEXABLE_FILE_SIZE_KB * 1024
    max_pdf_size = settings.MAX_FILE_SIZE_MB * 1024 * 1024

    for root, dirs, files in os.walk(root_dir):
        # Exclude ignored directories in-place so os.walk skips descending into them
        dirs[:] = [d for d in dirs if d not in ignored_dirs and not d.startswith(".")]

        for file in files:
            _, ext = os.path.splitext(file.lower())
            is_pdf = ext == ".pdf"
            if (not is_pdf and ext in ignored_exts) or file.startswith("."):
                continue

            abs_path = os.path.join(root, file)
            try:
                size = os.path.getsize(abs_path)
                cap = max_pdf_size if is_pdf else max_file_size
                if size > cap or size == 0:
                    continue

                if not is_pdf:
                    # Quick binary check for source files only
                    with open(abs_path, "rb") as f:
                        sample = f.read(1024)
                        if is_binary_content(sample):
                            continue

                rel_path = os.path.relpath(abs_path, root_dir).replace("\\", "/")
                results.append((abs_path, rel_path))
            except Exception as e:
                logger.warning(f"Failed scanning file {abs_path}: {e}")
                continue

    return results


class CodebaseIndexerService:
    """Orchestrates file scanning, AST parsing, symbol indexing, and persistence."""

    def run_indexing(
        self,
        db: Session,
        project_id: str,
        job_id: str,
        target_dir: Optional[str] = None,
    ) -> JobEntity:
        # 1. Fetch Job and Project
        job = db.get(JobEntity, job_id)
        project = db.get(Project, project_id)

        if not job or not project:
            raise AppException(f"Job '{job_id}' or Project '{project_id}' not found", status_code=404)

        job.status = "running"
        job.started_at = datetime.now(timezone.utc)
        db.commit()

        # Determine target directory: project upload directory
        scan_dir = target_dir or os.path.join(settings.UPLOAD_DIR, project_id)
        if not os.path.exists(scan_dir):
            job.status = "completed"
            job.total_files = 0
            job.files_processed = 0
            job.error_message = "No uploaded files found for this project."
            job.completed_at = datetime.now(timezone.utc)
            project.status = "empty"
            db.commit()
            return job

        try:
            # 2. Check for zip files to unpack safely (re-unpack if archive is newer)
            for entry in os.listdir(scan_dir):
                entry_path = os.path.join(scan_dir, entry)
                if os.path.isfile(entry_path) and entry.lower().endswith(".zip"):
                    unpacked_dir = os.path.join(scan_dir, f"unpacked_{os.path.splitext(entry)[0]}")
                    needs_unpack = not os.path.exists(unpacked_dir) or (
                        os.path.getmtime(entry_path) > os.path.getmtime(unpacked_dir)
                    )
                    if needs_unpack:
                        logger.info(f"Safely extracting uploaded archive: {entry}")
                        safe_extract_zip(entry_path, unpacked_dir)

            # 3. Discover indexable files
            discovered = scan_directory_files(scan_dir)
            job.total_files = len(discovered)
            db.commit()

            total_symbols = 0
            total_relationships = 0

            # 4. Process each file
            for abs_path, rel_path in discovered:
                try:
                    with open(abs_path, "rb") as f:
                        code_bytes = f.read()

                    sha256 = hashlib.sha256(code_bytes).hexdigest()
                    size_bytes = len(code_bytes)
                    _, ext = os.path.splitext(rel_path)
                    is_pdf = ext.lower() == ".pdf"
                    line_count = 0 if is_pdf else len(code_bytes.split(b"\n"))
                    language = "pdf" if is_pdf else (parser_manager.detect_language(rel_path) or "unknown")
                    file_kind = "document" if is_pdf else "source"

                    # Existing file entity or new?
                    stmt = select(FileEntity).where(
                        FileEntity.project_id == project_id,
                        FileEntity.path == rel_path,
                    )
                    file_record = db.execute(stmt).scalar_one_or_none()

                    if not file_record:
                        file_record = FileEntity(
                            id=str(uuid.uuid4()),
                            project_id=project_id,
                            path=rel_path,
                            filename=os.path.basename(rel_path),
                            extension=ext,
                            language=language,
                            kind=file_kind,
                            size_bytes=size_bytes,
                            line_count=line_count,
                            sha256_hash=sha256,
                            status="pending",
                        )
                        db.add(file_record)
                        db.flush()
                    else:
                        file_record.size_bytes = size_bytes
                        file_record.line_count = line_count
                        file_record.sha256_hash = sha256
                        file_record.language = language
                        file_record.kind = file_kind
                        file_record.updated_at = datetime.now(timezone.utc)
                        # Clean existing symbols, relationships, & document embeddings to avoid duplicates
                        db.execute(delete(SymbolEntity).where(SymbolEntity.file_id == file_record.id))
                        db.execute(delete(RelationshipEntity).where(RelationshipEntity.file_id == file_record.id))
                        if is_pdf:
                            db.execute(delete(EmbeddingEntity).where(EmbeddingEntity.file_id == file_record.id))
                        db.flush()

                    # 5A. Document Branch (.pdf) — NEVER goes through Tree-sitter AST
                    if is_pdf:
                        pdf_res = extract_pdf_in_worker(abs_path)
                        file_record.page_count = pdf_res.page_count
                        file_record.status = pdf_res.status
                        file_record.error_message = pdf_res.error_message

                        if pdf_res.ok and pdf_res.pages:
                            page_dicts = [
                                {"page_number": p.page_number, "text": p.text}
                                for p in pdf_res.pages
                                if p.has_text_layer and p.text
                            ]
                            doc_chunks = document_chunker.chunk_pages(
                                project_id=project_id,
                                file_id=file_record.id,
                                file_path=rel_path,
                                pages=page_dicts,
                            )
                            embedder = DeterministicMockEmbeddingProvider()
                            for ch in doc_chunks:
                                citation_header = f"# Document: {file_record.filename}, page {ch['page_number']}\n"
                                full_chunk_text = citation_header + ch["content"]
                                vec = embedder._generate_vector(ch["content"])
                                db.add(
                                    EmbeddingEntity(
                                        id=ch["id"],
                                        project_id=project_id,
                                        file_id=file_record.id,
                                        symbol_id=None,
                                        chunk_text=full_chunk_text,
                                        kind="document",
                                        page_number=ch["page_number"],
                                        char_start=ch["char_start"],
                                        char_end=ch["char_end"],
                                        embedding=vec,
                                        dimensions=embedder.dimension,
                                        model_name=embedder.provider_name,
                                    )
                                )
                        db.flush()
                        job.files_processed += 1
                        continue

                    # 5B. Source Code Branch — AST Parse & Symbol Extraction
                    parse_result: ParsedFileResult = parser_manager.parse_code(code_bytes, rel_path)

                    file_record.status = "error" if parse_result.has_errors else "parsed"
                    file_record.error_message = parse_result.error_message

                    # Map of symbol name -> created SymbolEntity for parent/relationship linking
                    symbol_map: Dict[str, SymbolEntity] = {}

                    # Insert Symbols
                    for sym in parse_result.symbols:
                        sym_entity = SymbolEntity(
                            id=str(uuid.uuid4()),
                            project_id=project_id,
                            file_id=file_record.id,
                            name=sym.name,
                            kind=sym.kind,
                            return_type=sym.return_type,
                            parameters=sym.parameters,
                            signature=sym.signature,
                            docstring=sym.docstring,
                            start_line=sym.start_line,
                            end_line=sym.end_line,
                            start_col=sym.start_col,
                            end_col=sym.end_col,
                        )
                        db.add(sym_entity)
                        symbol_map[sym.name] = sym_entity
                        total_symbols += 1

                    db.flush()

                    # Link parents for methods
                    for sym in parse_result.symbols:
                        if sym.parent_name and sym.parent_name in symbol_map and sym.name in symbol_map:
                            symbol_map[sym.name].parent_symbol_id = symbol_map[sym.parent_name].id

                    # Insert Relationships
                    for rel in parse_result.relationships:
                        source_id = symbol_map[rel.source_name].id if rel.source_name and rel.source_name in symbol_map else None
                        target_id = symbol_map[rel.target_name].id if rel.target_name in symbol_map else None

                        rel_entity = RelationshipEntity(
                            id=str(uuid.uuid4()),
                            project_id=project_id,
                            file_id=file_record.id,
                            source_symbol_id=source_id,
                            target_symbol_id=target_id,
                            relationship_type=rel.relationship_type,
                            target_name=rel.target_name,
                            line_number=rel.line_number,
                            metadata_json=rel.metadata,
                        )
                        db.add(rel_entity)
                        total_relationships += 1

                    job.files_processed += 1
                    job.symbols_extracted = total_symbols
                    job.relationships_extracted = total_relationships
                    db.commit()

                except Exception as file_err:
                    logger.warning(f"Error indexing file {rel_path}: {file_err}")
                    # Continue with next file, do not crash whole scan!
                    continue

            # Update project status honestly (never mark "ready" with 0 usable indexed files)
            usable_count = (
                db.query(FileEntity)
                .filter(
                    FileEntity.project_id == project_id,
                    FileEntity.status.in_(["parsed", "indexed"]),
                )
                .count()
            )
            limited_count = (
                db.query(FileEntity)
                .filter(
                    FileEntity.project_id == project_id,
                    FileEntity.status.like("limited:%"),
                )
                .count()
            )
            if usable_count > 0:
                project.status = "ready"
                job.status = "completed"
            elif limited_count > 0:
                project.status = "limited"
                job.status = "completed"
                job.error_message = "Indexed files are limited (e.g. scanned PDF without OCR)."
            elif job.files_processed > 0:
                project.status = "error"
                job.status = "completed"
                job.error_message = "No usable text or source code could be extracted from uploaded files."
            else:
                project.status = "empty"
                job.status = "completed"
                job.error_message = "No indexable source files or documents were found."
            job.completed_at = datetime.now(timezone.utc)
            db.commit()
            try:
                record_event("index_completed", project_id=project_id, meta={"file_count": job.files_processed})
            except Exception:
                pass
            logger.info(
                f"Indexing finished for project {project_id}: "
                f"{job.files_processed} files, {total_symbols} symbols, {total_relationships} relations."
            )

        except Exception as job_err:
            logger.exception(f"Fatal error during indexing job {job_id}: {job_err}")
            job.status = "failed"
            job.error_message = str(job_err)
            job.completed_at = datetime.now(timezone.utc)
            project.status = "error"
            db.commit()
            try:
                record_event("index_failed", project_id=project_id)
            except Exception:
                pass

        return job


indexer_service = CodebaseIndexerService()
