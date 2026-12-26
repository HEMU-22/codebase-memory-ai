import httpx
from typing import List, Dict
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger

GROQ_FALLBACK_MODELS: List[str] = [
    "openai/gpt-oss-120b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "llama-3.1-8b-instant",
]


class GroqLLMProvider(BaseLLMProvider):
    """Groq LPU LLM Provider with automatic model fallback and sanitized logging."""

    def __init__(self, api_key: str | None = None, model: str = settings.GROQ_MODEL):
        self.api_key = api_key or settings.GROQ_API_KEY
        self.model = model or "openai/gpt-oss-120b"

    @property
    def provider_name(self) -> str:
        return "groq"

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
                "Groq provider is not configured. GROQ_API_KEY is missing.",
                status_code=503,
            )

        candidate_models: List[str] = []
        # Put live-verified models first if configured model is deprecated
        ordered = [self.model] + GROQ_FALLBACK_MODELS
        for m in ordered:
            if m and m not in candidate_models:
                candidate_models.append(m)

        async with httpx.AsyncClient(timeout=20.0) as client:
            last_status: int | None = None
            for idx, target_model in enumerate(candidate_models):
                try:
                    resp = await client.post(
                        "https://api.groq.com/openai/v1/chat/completions",
                        headers={
                            "Authorization": f"Bearer {self.api_key}",
                            "Content-Type": "application/json",
                        },
                        json={
                            "model": target_model,
                            "messages": messages,
                            "temperature": temperature,
                            "max_tokens": max_tokens,
                        },
                    )
                    if resp.status_code in (400, 404, 429, 503) and idx < len(candidate_models) - 1:
                        last_status = resp.status_code
                        logger.warning(
                            f"Groq model '{target_model}' returned HTTP {resp.status_code}; trying next available model."
                        )
                        continue
                    resp.raise_for_status()
                    data = resp.json()
                    choice = data["choices"][0]
                    content = (choice.get("message", {}).get("content") or "").strip()
                    if not content:
                        if idx < len(candidate_models) - 1:
                            logger.warning(f"Groq model '{target_model}' returned empty content; trying next.")
                            continue
                        raise AppException("Groq returned empty completion text.", status_code=502)

                    return LLMResponse(
                        content=content,
                        model_name=data.get("model", target_model),
                        provider="groq",
                        tokens_used=data.get("usage", {}).get("total_tokens"),
                        finish_reason=choice.get("finish_reason"),
                    )
                except httpx.HTTPStatusError as exc:
                    last_status = exc.response.status_code
                    logger.error(f"Groq API HTTP error {last_status}")
                    if idx < len(candidate_models) - 1 and last_status in (400, 404, 429, 500, 503):
                        continue
                    raise AppException(
                        f"Groq completion error: HTTP {last_status}",
                        status_code=last_status,
                    )
                except httpx.RequestError:
                    logger.error("Groq service unreachable")
                    raise AppException("Groq service unreachable.", status_code=503)

            raise AppException(f"Groq completion failed (last status: {last_status}).", status_code=503)
