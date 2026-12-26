import httpx
from typing import List, Dict, Any
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger

# Ordered by live reliability on Gemini v1beta endpoints
GEMINI_FALLBACK_MODELS: List[str] = [
    "gemini-3-flash-preview",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemma-4-26b-a4b-it",
]


class GeminiLLMProvider(BaseLLMProvider):
    """Google Gemini LLM Provider with automatic model fallback and thought-part filtering."""

    def __init__(self, api_key: str | None = None, model: str = "gemini-3-flash-preview"):
        self.api_key = api_key or settings.GEMINI_API_KEY
        self.model = model or "gemini-3-flash-preview"

    @property
    def provider_name(self) -> str:
        return "gemini"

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
                "Gemini provider is not configured. GEMINI_API_KEY is missing.",
                status_code=503,
            )

        # Convert chat messages to Gemini contents structure
        contents = []
        system_instruction = None
        for m in messages:
            role = m.get("role")
            text = m.get("content", "")
            if not text:
                continue
            if role == "system":
                system_instruction = {"parts": [{"text": text}]}
            else:
                gemini_role = "user" if role == "user" else "model"
                contents.append({"role": gemini_role, "parts": [{"text": text}]})

        if not contents:
            contents = [{"role": "user", "parts": [{"text": "Hello"}]}]

        # Build deduplicated candidate list prioritizing working Gemini Flash models
        candidate_models = [self.model]
        for m in GEMINI_FALLBACK_MODELS:
            if m not in candidate_models:
                candidate_models.append(m)

        headers = {
            "x-goog-api-key": self.api_key,
            "Content-Type": "application/json",
        }
        payload: Dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": temperature,
                "maxOutputTokens": max_tokens,
            },
        }
        if system_instruction:
            payload["systemInstruction"] = system_instruction

        last_status: int | None = None
        async with httpx.AsyncClient(timeout=20.0) as client:
            for idx, target_model in enumerate(candidate_models):
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{target_model}:generateContent"
                try:
                    resp = await client.post(url, headers=headers, json=payload)
                    if resp.status_code in (400, 404, 429, 503) and idx < len(candidate_models) - 1:
                        last_status = resp.status_code
                        logger.warning(
                            f"Gemini model '{target_model}' returned HTTP {resp.status_code}; trying next Gemini model."
                        )
                        continue
                    resp.raise_for_status()
                    data = resp.json()
                    candidates = data.get("candidates", [])
                    if not candidates:
                        if idx < len(candidate_models) - 1:
                            logger.warning(f"Gemini model '{target_model}' returned empty candidates; trying next.")
                            continue
                        raise AppException("Gemini returned empty candidate response.", status_code=502)

                    parts = candidates[0].get("content", {}).get("parts", [])
                    # Exclude internal thinking tokens if present
                    text_content = "".join(
                        p.get("text", "") for p in parts if isinstance(p, dict) and not p.get("thought")
                    ).strip()
                    if not text_content:
                        text_content = "".join(
                            p.get("text", "") for p in parts if isinstance(p, dict)
                        ).strip()

                    if not text_content:
                        if idx < len(candidate_models) - 1:
                            logger.warning(f"Gemini model '{target_model}' returned blank text; trying next.")
                            continue
                        raise AppException("Gemini returned blank response text.", status_code=502)

                    return LLMResponse(
                        content=text_content,
                        model_name=target_model,
                        provider="gemini",
                        tokens_used=data.get("usageMetadata", {}).get("totalTokenCount"),
                        finish_reason=candidates[0].get("finishReason"),
                    )
                except httpx.HTTPStatusError as exc:
                    last_status = exc.response.status_code
                    logger.error(f"Gemini API HTTP error {last_status}")
                    if idx < len(candidate_models) - 1 and last_status in (400, 404, 429, 500, 503):
                        continue
                    raise AppException(
                        f"Gemini completion error: HTTP {last_status}",
                        status_code=502,
                    )
                except httpx.RequestError:
                    logger.error(f"Gemini model '{target_model}' unreachable or timed out.")
                    raise AppException("Gemini service unreachable.", status_code=503)

        raise AppException(
            f"Gemini completion failed (last status: {last_status}).",
            status_code=502,
        )
