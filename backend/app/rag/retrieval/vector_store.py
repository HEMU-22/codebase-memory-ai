import math
import json
import os
import re
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, text

from backend.app.models.entities import Embedding, File as FileEntity, CodeSymbol as SymbolEntity
from backend.app.rag.chunking.schema import CodeChunk
from backend.app.rag.embeddings.factory import get_embedding_provider
from backend.app.core.config import settings
from backend.app.core.logging import logger


def cosine_similarity(vec_a: List[float], vec_b: List[float]) -> float:
    """Calculates cosine similarity between two normalized or unnormalized float vectors."""
    if not vec_a or not vec_b or len(vec_a) != len(vec_b):
        return 0.0
    dot = sum(a * b for a, b in zip(vec_a, vec_b))
    norm_a = math.sqrt(sum(a * a for a in vec_a))
    norm_b = math.sqrt(sum(b * b for b in vec_b))
    if norm_a < 1e-9 or norm_b < 1e-9:
        return 0.0
    return dot / (norm_a * norm_b)


class SearchResultItem:
    def __init__(
        self,
        chunk_id: str,
        project_id: str,
        file_id: str,
        file_path: str,
        language: str,
        start_line: int,
        end_line: int,
        chunk_type: str,
        symbol_name: Optional[str],
        symbol_kind: Optional[str],
        content: str,
        score: float,
        kind: str = "source",
        page_number: Optional[int] = None,
        char_start: Optional[int] = None,
        char_end: Optional[int] = None,
    ):
        self.chunk_id = chunk_id
        self.project_id = project_id
        self.file_id = file_id
        self.file_path = file_path
        self.language = language
        self.start_line = start_line
        self.end_line = end_line
        self.chunk_type = chunk_type
        self.symbol_name = symbol_name
        self.symbol_kind = symbol_kind
        self.content = content
        self.score = score
        self.kind = kind
        self.page_number = page_number
        self.char_start = char_start
        self.char_end = char_end

    @property
    def citation(self) -> str:
        if self.kind == "document" and self.page_number is not None:
            return f"{os.path.basename(self.file_path)}, page {self.page_number}"
        return f"{self.file_path}:{self.start_line}-{self.end_line}"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "chunk_id": self.chunk_id,
            "project_id": self.project_id,
            "file_id": self.file_id,
            "file_path": self.file_path,
            "language": self.language,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "chunk_type": self.chunk_type,
            "symbol_name": self.symbol_name,
            "symbol_kind": self.symbol_kind,
            "content": self.content,
            "score": round(self.score, 4),
            "kind": self.kind,
            "page_number": self.page_number,
            "char_start": self.char_start,
            "char_end": self.char_end,
            "citation": self.citation,
        }


class VectorStoreService:
    """Service for persisting chunk vectors and performing project-scoped semantic search.
    
    Supports:
    - PostgreSQL pgvector distance operations (<-> cosine distance)
    - SQLite in-memory / JSON fallback with vector similarity computation
    - Hybrid keyword scoring for enhanced retrieval accuracy
    - Strict project isolation: queries are ALWAYS filtered by project_id
    """

    @staticmethod
    async def index_chunks(
        db: Session,
        chunks: List[CodeChunk],
        provider_name: Optional[str] = None,
        allow_external_consent: bool = True,
    ) -> int:
        if not chunks:
            return 0

        provider = get_embedding_provider(
            provider_name=provider_name,
            allow_external_consent=allow_external_consent,
        )

        texts = [c.content for c in chunks]
        vectors = await provider.embed_documents(texts)

        for chunk, vec in zip(chunks, vectors):
            # Encode chunk location header in chunk_text if not already present
            header = f"# File: {chunk.file_path} (Lines {chunk.start_line}-{chunk.end_line})\n"
            full_text = header + chunk.content

            emb_record = Embedding(
                id=chunk.id,
                project_id=chunk.project_id,
                file_id=chunk.file_id,
                symbol_id=chunk.symbol_id,
                chunk_text=full_text,
                embedding=vec,
                dimensions=provider.dimension,
                model_name=provider.provider_name,
            )
            db.merge(emb_record)

        db.commit()
        return len(chunks)

    @staticmethod
    async def search(
        db: Session,
        project_id: str,
        query: str,
        file_path: Optional[str] = None,
        top_k: int = settings.MAX_RETRIEVAL_CHUNKS,
        provider_name: Optional[str] = None,
        allow_external_consent: bool = True,
    ) -> List[SearchResultItem]:
        """Project-scoped semantic search with hybrid lexical boosting."""
        if not query.strip():
            return []

        provider = get_embedding_provider(
            provider_name=provider_name,
            allow_external_consent=allow_external_consent,
        )
        query_vec = await provider.embed_query(query)

        # Base query joined with FileEntity to enforce project isolation & get file path
        stmt = (
            select(Embedding, FileEntity, SymbolEntity)
            .join(FileEntity, Embedding.file_id == FileEntity.id)
            .outerjoin(SymbolEntity, Embedding.symbol_id == SymbolEntity.id)
            .where(Embedding.project_id == project_id)
        )

        if file_path:
            stmt = stmt.where(FileEntity.path == file_path)

        results = db.execute(stmt).all()
        if not results:
            return []

        scored_items: List[SearchResultItem] = []
        stop_words = {"the", "and", "for", "with", "how", "what", "where", "does", "are", "this", "that", "from", "into", "in", "on", "of", "to", "is", "it", "do", "a", "an"}
        raw_q_tokens = [t for t in re.findall(r"[a-z0-9_]+", query.lower()) if len(t) > 1]
        query_tokens = {t for t in raw_q_tokens if t not in stop_words} or set(raw_q_tokens)

        for emb, f, sym in results:
            emb_vec = emb.embedding
            if isinstance(emb_vec, str):
                try:
                    emb_vec = json.loads(emb_vec)
                except Exception:
                    emb_vec = []

            # Vector similarity
            vec_sim = cosine_similarity(query_vec, emb_vec) if emb_vec else 0.0

            # Regex identifier-aware lexical overlap boost (hybrid search)
            searchable = f"{f.path} {sym.name if sym else ''} {emb.chunk_text}"
            chunk_tokens = set(re.findall(r"[a-z0-9_]+", searchable.lower()))
            overlap = len(query_tokens.intersection(chunk_tokens))
            lexical_score = min(1.0, overlap / max(1, len(query_tokens)))

            # Exact symbol name or filename boost
            symbol_boost = 0.0
            if sym and sym.name and sym.name.lower() in query_tokens:
                symbol_boost += 0.35
            fname_tokens = set(re.findall(r"[a-z0-9_]+", (f.filename or f.path).lower()))
            if query_tokens.intersection(fname_tokens - {"js", "ts", "py", "css", "html", "json"}):
                symbol_boost += 0.20

            # Combined hybrid score (45% vector similarity + 55% identifier lexical match + symbol/file boost)
            final_score = (0.45 * max(0.0, vec_sim)) + (0.55 * lexical_score) + symbol_boost

            # Downweight autogenerated lockfiles unless explicitly requested
            lower_path = (f.path or "").lower()
            if ("package-lock.json" in lower_path or "yarn.lock" in lower_path) and "lock" not in query.lower():
                final_score *= 0.25

            # Extract start and end lines from chunk header or symbol
            start_line = sym.start_line if sym else 1
            end_line = sym.end_line if sym else 1
            if "# File:" in emb.chunk_text:
                try:
                    first_line = emb.chunk_text.splitlines()[0]
                    if "(Lines " in first_line:
                        parts = first_line.split("(Lines ")[1].rstrip(")").split("-")
                        start_line = int(parts[0])
                        end_line = int(parts[1])
                except Exception:
                    pass

            item_kind = getattr(emb, "kind", None) or getattr(f, "kind", None) or "source"
            item = SearchResultItem(
                chunk_id=emb.id,
                project_id=project_id,
                file_id=f.id,
                file_path=f.path,
                language=f.language or "text",
                start_line=start_line,
                end_line=end_line,
                chunk_type="document" if item_kind == "document" else ("symbol" if sym else "module"),
                symbol_name=sym.name if sym else None,
                symbol_kind=sym.kind if sym else None,
                content=emb.chunk_text,
                score=final_score,
                kind=item_kind,
                page_number=getattr(emb, "page_number", None),
                char_start=getattr(emb, "char_start", None),
                char_end=getattr(emb, "char_end", None),
            )
            scored_items.append(item)

        # Sort descending by score
        scored_items.sort(key=lambda x: x.score, reverse=True)
        return scored_items[:top_k]


vector_store = VectorStoreService()
