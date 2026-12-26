import httpx
from typing import List, Dict, Any
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger


class OllamaLLMProvider(BaseLLMProvider):
    """Local offline Ollama LLM Provider (supports Qwen 2.5 Coder, Llama 3.2, DeepSeek)."""

    def __init__(
        self,
        base_url: str = settings.OLLAMA_BASE_URL,
        model: str = settings.OLLAMA_MODEL,
    ):
        self.base_url = base_url.rstrip("/")
        self.model = model

    @property
    def provider_name(self) -> str:
        return "ollama"

    @property
    def is_configured(self) -> bool:
        # Ollama is local, always configured if endpoint is set
        return bool(self.base_url)

    async def check_health(self) -> bool:
        """Pings local Ollama service to check if running."""
        try:
            async with httpx.AsyncClient(timeout=2.0) as client:
                res = await client.get(f"{self.base_url}/api/tags")
                return res.status_code == 200
        except Exception:
            return False

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        endpoint = f"{self.base_url}/api/chat"

        async with httpx.AsyncClient(timeout=60.0) as client:
            try:
                resp = await client.post(
                    endpoint,
                    json={
                        "model": self.model,
                        "messages": messages,
                        "stream": False,
                        "options": {
                            "temperature": temperature,
                            "num_predict": max_tokens,
                        },
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                msg = data.get("message", {})
                return LLMResponse(
                    content=msg.get("content", ""),
                    model_name=data.get("model", self.model),
                    provider="ollama",
                    tokens_used=data.get("eval_count"),
                    finish_reason=data.get("done_reason", "stop"),
                )
            except httpx.RequestError as exc:
                logger.error(f"Local Ollama connection failed at {endpoint}: {str(exc)}")
                raise AppException(
                    f"Local Ollama service unreachable at {self.base_url}. Ensure 'ollama serve' is running.",
                    status_code=503,
                )
            except Exception as exc:
                logger.error(f"Ollama execution error: {str(exc)}")
                raise AppException(f"Ollama execution failed: {str(exc)}", status_code=500)
