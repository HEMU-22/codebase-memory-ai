import httpx
from typing import List, Dict, Any
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger


class AnthropicLLMProvider(BaseLLMProvider):
    """Anthropic Claude LLM Provider."""

    def __init__(self, api_key: str | None = None, model: str = "claude-3-5-sonnet-20241022"):
        self.api_key = api_key or settings.ANTHROPIC_API_KEY
        self.model = model

    @property
    def provider_name(self) -> str:
        return "anthropic"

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
                "Anthropic provider is not configured. ANTHROPIC_API_KEY is missing.",
                status_code=503,
            )

        # Separate system messages from user/assistant messages for Claude API
        system_prompt = ""
        claude_messages = []
        for m in messages:
            if m.get("role") == "system":
                system_prompt += m.get("content", "") + "\n"
            else:
                claude_messages.append({"role": m.get("role"), "content": m.get("content")})

        async with httpx.AsyncClient(timeout=45.0) as client:
            try:
                payload: Dict[str, Any] = {
                    "model": self.model,
                    "messages": claude_messages,
                    "max_tokens": max_tokens,
                    "temperature": temperature,
                }
                if system_prompt.strip():
                    payload["system"] = system_prompt.strip()

                resp = await client.post(
                    "https://api.anthropic.com/v1/messages",
                    headers={
                        "x-api-key": self.api_key,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
                content = "".join([block.get("text", "") for block in data.get("content", [])])
                return LLMResponse(
                    content=content,
                    model_name=data.get("model", self.model),
                    provider="anthropic",
                    tokens_used=data.get("usage", {}).get("output_tokens"),
                    finish_reason=data.get("stop_reason"),
                )
            except httpx.HTTPStatusError as exc:
                logger.error(f"Anthropic API HTTP error {exc.response.status_code}")
                raise AppException(f"Anthropic completion error: HTTP {exc.response.status_code}", status_code=502)
            except httpx.RequestError:
                logger.error("Anthropic service unreachable")
                raise AppException("Anthropic service unreachable.", status_code=503)
