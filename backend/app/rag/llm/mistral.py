import httpx
from typing import Dict, List

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse


class MistralLLMProvider(BaseLLMProvider):
    """Mistral AI / Codestral LLM Provider."""

    def __init__(self, api_key: str | None = None, model: str | None = None):
        self.api_key = api_key or settings.MISTRAL_API_KEY
        self.model = model or settings.MISTRAL_MODEL

    @property
    def provider_name(self) -> str:
        return "mistral"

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
                "Mistral provider is not configured. MISTRAL_API_KEY is missing.",
                status_code=503,
            )

        async with httpx.AsyncClient(timeout=45.0) as client:
            try:
                resp = await client.post(
                    "https://api.mistral.ai/v1/chat/completions",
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
                    provider="mistral",
                    tokens_used=data.get("usage", {}).get("total_tokens"),
                    finish_reason=choice.get("finish_reason"),
                )
            except httpx.HTTPStatusError as exc:
                logger.error(f"Mistral API error HTTP {exc.response.status_code}")
                raise AppException(
                    f"Mistral completion error: HTTP {exc.response.status_code}",
                    status_code=exc.response.status_code,
                )
            except httpx.RequestError:
                logger.error("Mistral service unreachable")
                raise AppException("Mistral service unreachable.", status_code=503)
