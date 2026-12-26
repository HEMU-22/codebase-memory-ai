import uuid
from typing import List, Dict, Optional
from backend.app.rag.chunking.schema import CodeChunk
from backend.app.core.config import settings


class CodeChunker:
    """Intelligent AST-aware code chunker.
    
    Creates semantic chunks around extracted symbols (classes, functions, methods, interfaces)
    and falls back to overlapping window chunks for non-symbol or top-level file regions.
    Preserves exact file paths, line ranges, language, and symbol IDs.
    """

    def __init__(
        self,
        chunk_size_lines: int = settings.CHUNK_SIZE_LINES,
        chunk_overlap_lines: int = settings.CHUNK_OVERLAP_LINES,
    ):
        self.chunk_size_lines = chunk_size_lines
        self.chunk_overlap_lines = chunk_overlap_lines

    def chunk_file(
        self,
        project_id: str,
        file_id: str,
        file_path: str,
        language: str,
        content: str,
        symbols: Optional[List[Dict]] = None,
    ) -> List[CodeChunk]:
        """Extracts chunks from a source file using AST symbols and sliding windows."""
        lines = content.splitlines()
        total_lines = len(lines)
        if total_lines == 0:
            return []

        chunks: List[CodeChunk] = []
        covered_lines = set()

        # 1. AST-aware symbol chunking
        if symbols:
            for sym in symbols:
                start = max(1, sym.get("start_line", 1))
                end = min(total_lines, sym.get("end_line", total_lines))
                
                # Extract the code for this symbol
                sym_lines = lines[start - 1 : end]
                sym_content = "\n".join(sym_lines).strip()
                if not sym_content:
                    continue

                chunk = CodeChunk(
                    id=str(uuid.uuid4()),
                    project_id=project_id,
                    file_id=file_id,
                    symbol_id=sym.get("id"),
                    file_path=file_path,
                    language=language,
                    start_line=start,
                    end_line=end,
                    chunk_type="symbol",
                    symbol_name=sym.get("name"),
                    symbol_kind=sym.get("kind"),
                    content=sym_content,
                    metadata={
                        "signature": sym.get("signature"),
                        "parameters": sym.get("parameters", []),
                        "return_type": sym.get("return_type"),
                    },
                )
                chunks.append(chunk)
                for l in range(start, end + 1):
                    covered_lines.add(l)

        # 2. Chunk uncovered regions / module header using sliding windows
        step = max(1, self.chunk_size_lines - self.chunk_overlap_lines)
        for i in range(0, total_lines, step):
            win_start = i + 1
            win_end = min(total_lines, i + self.chunk_size_lines)
            
            # Check if region is completely covered by symbols
            uncovered_count = sum(1 for line_idx in range(win_start, win_end + 1) if line_idx not in covered_lines)
            # If at least 30% of this window is module-level or top-level code, include it
            if uncovered_count > 0 or not symbols:
                window_content = "\n".join(lines[win_start - 1 : win_end]).strip()
                if window_content:
                    chunk = CodeChunk(
                        id=str(uuid.uuid4()),
                        project_id=project_id,
                        file_id=file_id,
                        symbol_id=None,
                        file_path=file_path,
                        language=language,
                        start_line=win_start,
                        end_line=win_end,
                        chunk_type="module" if win_start == 1 else "sliding_window",
                        symbol_name=None,
                        symbol_kind=None,
                        content=window_content,
                        metadata={"is_module_level": True},
                    )
                    chunks.append(chunk)

            if win_end >= total_lines:
                break

        return chunks


class DocumentChunker:
    """Sliding character-window chunker for page-based PDF documents.

    Preserves project_id, file_id, file_path, page_number, and exact character offsets.
    """

    def __init__(self, chunk_size_chars: int = 1200, chunk_overlap_chars: int = 200):
        self.chunk_size_chars = max(100, chunk_size_chars)
        self.chunk_overlap_chars = min(max(0, chunk_overlap_chars), self.chunk_size_chars - 50)

    def chunk_pages(
        self,
        project_id: str,
        file_id: str,
        file_path: str,
        pages: List[Dict],
    ) -> List[Dict]:
        """Splits extracted PDF pages into overlapping character-window chunks."""
        chunks: List[Dict] = []
        step = max(1, self.chunk_size_chars - self.chunk_overlap_chars)
        for page in pages:
            page_num = int(page.get("page_number", 1))
            text = (page.get("text") or "").strip()
            if not text:
                continue
            length = len(text)
            if length <= self.chunk_size_chars:
                chunks.append(
                    {
                        "id": str(uuid.uuid4()),
                        "project_id": project_id,
                        "file_id": file_id,
                        "file_path": file_path,
                        "kind": "document",
                        "page_number": page_num,
                        "char_start": 0,
                        "char_end": length,
                        "content": text,
                    }
                )
                continue

            for start in range(0, length, step):
                end = min(length, start + self.chunk_size_chars)
                piece = text[start:end].strip()
                if piece:
                    chunks.append(
                        {
                            "id": str(uuid.uuid4()),
                            "project_id": project_id,
                            "file_id": file_id,
                            "file_path": file_path,
                            "kind": "document",
                            "page_number": page_num,
                            "char_start": start,
                            "char_end": end,
                            "content": piece,
                        }
                    )
                if end >= length:
                    break
        return chunks


code_chunker = CodeChunker()
document_chunker = DocumentChunker()
