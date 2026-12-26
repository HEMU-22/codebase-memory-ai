import httpx
from typing import List, Dict, Any
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger


class OpenRouterLLMProvider(BaseLLMProvider):
    """OpenRouter multi-model router provider (supports free models like Llama 3.3 :free)."""

    def __init__(
        self,
        api_key: str | None = None,
        model: str = settings.OPENROUTER_MODEL,
    ):
        self.api_key = api_key or settings.OPENROUTER_API_KEY
        self.model = model

    @property
    def provider_name(self) -> str:
        return "openrouter"

    @property
    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key.strip())

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        if not self.is_configured:
            raise AppException(
                "OpenRouter provider is not configured. OPENROUTER_API_KEY is missing.",
                status_code=503,
            )

        async with httpx.AsyncClient(timeout=45.0) as client:
            try:
                resp = await client.post(
                    "https://openrouter.ai/api/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
                        "HTTP-Referer": "http://localhost:5173",
                        "X-Title": "Codebase Memory AI",
                    },
                    json={
                        "model": self.model,
                        "messages": messages,
                        "temperature": temperature,
                        "max_tokens": max_tokens,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                choice = data["choices"][0]
                return LLMResponse(
                    content=choice["message"]["content"],
                    model_name=data.get("model", self.model),
                    provider="openrouter",
                    tokens_used=data.get("usage", {}).get("total_tokens"),
                    finish_reason=choice.get("finish_reason"),
                )
            except httpx.HTTPStatusError as exc:
                logger.error(f"OpenRouter API HTTP error {exc.response.status_code}")
                raise AppException(
                    f"OpenRouter error: HTTP {exc.response.status_code}",
                    status_code=exc.response.status_code,
                )
            except httpx.RequestError:
                logger.error("OpenRouter service unreachable")
                raise AppException("OpenRouter service unreachable.", status_code=503)
