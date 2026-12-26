from typing import List, Optional, Dict, Any
from sqlalchemy.orm import Session

from backend.app.rag.retrieval.vector_store import vector_store, SearchResultItem
from backend.app.rag.llm.gateway import ai_gateway
from backend.app.rag.llm.capabilities import get_capabilities
from backend.app.rag.prompts import PromptSanitizer
from backend.app.models.schemas.chat import SourceCitation, ChatResponse
from backend.app.core.config import settings
from backend.app.core.logging import logger


class RAGEngine:
    """Core Retrieval-Augmented Generation Orchestrator.
    
    Pipeline:
    User Question -> Query Processing -> Semantic Retrieval -> Context Ranking -> Context Assembly -> AIGateway -> Grounded Answer with Citations.
    """

    async def answer_query(
        self,
        db: Session,
        project_id: str,
        query: str,
        conversation_history: Optional[List[Dict[str, str]]] = None,
        llm_provider_name: Optional[str] = None,
        embedding_provider_name: Optional[str] = None,
        allow_external_consent: bool = True,
        allow_general_fallback: bool = False,
        user_id: Optional[str] = None,
        top_k: int = settings.MAX_RETRIEVAL_CHUNKS,
    ) -> ChatResponse:
        # 1. Semantic Retrieval (Scoped strictly to this project)
        retrieved_chunks = await vector_store.search(
            db=db,
            project_id=project_id,
            query=query,
            top_k=top_k,
            provider_name=embedding_provider_name,
            allow_external_consent=allow_external_consent,
        )

        # 2. Build citations from retrieved chunks
        citations: List[SourceCitation] = [
            SourceCitation(
                file_path=c.file_path,
                start_line=c.start_line,
                end_line=c.end_line,
                snippet=c.content[:200] + ("..." if len(c.content) > 200 else ""),
                kind=c.kind,
                page_number=c.page_number,
                citation_label=c.citation,
            )
            for c in retrieved_chunks
        ]

        # 3. Check for empty retrieval
        effective_consent = (
            allow_external_consent if settings.REQUIRE_EXTERNAL_AI_CONSENT else True
        )
        if not retrieved_chunks:
            if not allow_general_fallback:
                return ChatResponse(
                    project_id=project_id,
                    query=query,
                    response=(
                        "Based on the indexed codebase files, there is insufficient evidence to answer this question. "
                        "No relevant source code fragments or symbols were matched in this project."
                    ),
                    citations=[],
                    model_used="retrieval-evaluator",
                    provider_used="retrieval-evaluator",
                    is_placeholder=False,
                )

            # General / Voice Assistant fallback: route through AIGateway (Gemini -> Groq -> ...)
            # while explicitly forbidding invented file paths or line numbers.
            general_messages: List[Dict[str, str]] = [
                {
                    "role": "system",
                    "content": (
                        "You are Codebase Memory AI, a helpful voice and coding assistant. "
                        "No indexed code fragments matched this specific message. Answer the user's question clearly, "
                        "concisely, and accurately using general software engineering knowledge. "
                        "If the user asks about specific files or functions inside their repository, remind them to "
                        "select or index that repository — NEVER invent fake file names, functions, or line numbers."
                    ),
                }
            ]
            if conversation_history:
                for msg in conversation_history[-8:]:
                    general_messages.append(
                        {"role": msg.get("role", "user"), "content": PromptSanitizer.sanitize_text(msg.get("content", ""))}
                    )
            general_messages.append({"role": "user", "content": PromptSanitizer.sanitize_text(query)})

            try:
                llm_result = await ai_gateway.generate(
                    messages=general_messages,
                    db=db,
                    user_id=user_id,
                    preferred=llm_provider_name or "auto",
                    allow_external_consent=effective_consent,
                    allow_auto_fallback=settings.AI_ENABLE_AUTO_FALLBACK,
                    require_code=True,
                )
                caps = get_capabilities(llm_result.provider).model_dump()
                return ChatResponse(
                    project_id=project_id,
                    query=query,
                    response=llm_result.content,
                    citations=[],
                    model_used=f"{llm_result.provider}:{llm_result.model_name}",
                    provider_used=llm_result.provider,
                    fallback_triggered=llm_result.fallback_triggered,
                    offline_mode=llm_result.offline_mode,
                    fallback_reason=llm_result.fallback_reason,
                    capabilities_used=caps,
                    is_placeholder=False,
                )
            except Exception as exc:
                logger.error(f"AIGateway general fallback failed ({type(exc).__name__})")
                return ChatResponse(
                    project_id=project_id,
                    query=query,
                    response="Unable to reach any configured AI provider right now. Check your API keys in Settings.",
                    citations=[],
                    model_used="gateway-error",
                    provider_used="none",
                    offline_mode=False,
                    is_placeholder=False,
                )

        # 4. Assemble Sanitized Prompt & Context
        messages = PromptSanitizer.build_messages(
            query=query,
            chunks=retrieved_chunks,
            conversation_history=conversation_history,
        )

        # 5. Execute through model-independent AIGateway (Gemini -> Groq -> ... -> Mock)
        try:
            llm_result = await ai_gateway.generate(
                messages=messages,
                db=db,
                user_id=user_id,
                preferred=llm_provider_name,
                allow_external_consent=effective_consent,
                allow_auto_fallback=settings.AI_ENABLE_AUTO_FALLBACK,
                require_code=True,
            )
            caps = get_capabilities(llm_result.provider).model_dump()
            return ChatResponse(
                project_id=project_id,
                query=query,
                response=llm_result.content,
                citations=citations,
                model_used=f"{llm_result.provider}:{llm_result.model_name}",
                provider_used=llm_result.provider,
                fallback_triggered=llm_result.fallback_triggered,
                offline_mode=llm_result.offline_mode,
                fallback_reason=llm_result.fallback_reason,
                capabilities_used=caps,
                is_placeholder=False,
            )
        except Exception as exc:
            logger.error(f"AIGateway generation failed ({type(exc).__name__})")
            return ChatResponse(
                project_id=project_id,
                query=query,
                response=(
                    "LLM completion error: unable to reach the requested AI provider. "
                    "The retrieved source citations remain valid above."
                ),
                citations=citations,
                model_used=f"{(llm_provider_name or settings.DEFAULT_LLM_PROVIDER)}-error",
                provider_used=llm_provider_name or settings.DEFAULT_LLM_PROVIDER,
                offline_mode=False,
                is_placeholder=False,
            )


rag_engine = RAGEngine()
