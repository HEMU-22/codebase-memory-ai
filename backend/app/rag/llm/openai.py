import httpx
from typing import List, Dict, Any
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger


class OpenAILLMProvider(BaseLLMProvider):
    """OpenAI LLM Provider (supports GPT-4o, GPT-4o-mini)."""

    def __init__(self, api_key: str | None = None, model: str = settings.LLM_MODEL):
        self.api_key = api_key or settings.OPENAI_API_KEY
        self.model = model

    @property
    def provider_name(self) -> str:
        return "openai"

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
                "OpenAI provider is not configured. OPENAI_API_KEY is missing.",
                status_code=503,
            )

        async with httpx.AsyncClient(timeout=45.0) as client:
            try:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={
                        "Authorization": f"Bearer {self.api_key}",
                        "Content-Type": "application/json",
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
                    provider="openai",
                    tokens_used=data.get("usage", {}).get("total_tokens"),
                    finish_reason=choice.get("finish_reason"),
                )
            except httpx.HTTPStatusError as exc:
                logger.error(f"OpenAI completion HTTP error {exc.response.status_code}")
                raise AppException(f"OpenAI completion error: HTTP {exc.response.status_code}", status_code=502)
            except httpx.RequestError:
                logger.error("OpenAI service unreachable")
                raise AppException("OpenAI service unreachable.", status_code=503)
