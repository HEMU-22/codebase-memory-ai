from typing import Optional
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.key_store import (
    get_default_provider,
    resolve_provider_api_key,
    resolve_provider_model,
)
from backend.app.rag.llm.base import BaseLLMProvider
from backend.app.rag.llm.openai import OpenAILLMProvider
from backend.app.rag.llm.anthropic import AnthropicLLMProvider
from backend.app.rag.llm.gemini import GeminiLLMProvider
from backend.app.rag.llm.groq import GroqLLMProvider
from backend.app.rag.llm.ollama import OllamaLLMProvider
from backend.app.rag.llm.openrouter import OpenRouterLLMProvider
from backend.app.rag.llm.mistral import MistralLLMProvider
from backend.app.rag.llm.local_bridge import LocalBridgeLLMProvider
from backend.app.rag.llm.mock import MockLLMProvider


def get_llm_provider(
    provider_name: Optional[str] = None,
    api_key_override: Optional[str] = None,
    model_override: Optional[str] = None,
    db: Optional[Session] = None,
    user_id: Optional[str] = None,
) -> BaseLLMProvider:
    """Factory to retrieve requested LLM provider instance.

    Resolves credentials in precedence order:
      explicit override -> user encrypted BYOK key -> workspace encrypted BYOK key -> backend/.env
    """
    selected = (provider_name or get_default_provider(db, user_id)).lower().strip()

    key = api_key_override or resolve_provider_api_key(selected, db=db, user_id=user_id)
    model = model_override or resolve_provider_model(selected, db=db, user_id=user_id)

    if selected == "openai":
        return OpenAILLMProvider(api_key=key, model=model or settings.LLM_MODEL)
    elif selected == "anthropic":
        return AnthropicLLMProvider(api_key=key, model=model or "claude-3-5-sonnet-20241022")
    elif selected == "gemini":
        return GeminiLLMProvider(api_key=key, model=model or "gemini-3-flash-preview")
    elif selected == "groq":
        return GroqLLMProvider(api_key=key, model=model or settings.GROQ_MODEL)
    elif selected == "ollama":
        return OllamaLLMProvider(base_url=settings.OLLAMA_BASE_URL, model=model or settings.OLLAMA_MODEL)
    elif selected == "openrouter":
        return OpenRouterLLMProvider(api_key=key, model=model or settings.OPENROUTER_MODEL)
    elif selected == "mistral":
        return MistralLLMProvider(api_key=key, model=model or settings.MISTRAL_MODEL)
    elif selected == "local_bridge":
        return LocalBridgeLLMProvider(
            base_url=settings.LOCAL_BRIDGE_URL,
            model=model or settings.LOCAL_BRIDGE_MODEL,
            api_key=key,
        )
    elif selected == "mock":
        return MockLLMProvider()

    # Unknown provider safely resolves to deterministic mock rather than leaking wrong credentials
    return MockLLMProvider()

