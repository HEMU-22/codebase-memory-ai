import httpx
from typing import Dict, List, Optional, Tuple

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.logging import logger
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse

# Safe default localhost OpenAI-compatible bridge endpoints (never probes port 8000 = our own backend)
DEFAULT_BRIDGE_CANDIDATES: List[Tuple[str, str]] = [
    ("http://localhost:1234/v1", "LM Studio Local Bridge"),
]


def detect_local_bridge(custom_url: Optional[str] = None) -> Optional[Dict[str, str]]:
    """Checks an opt-in OpenAI-compatible local bridge or IDE-linked session endpoint.

    Strictly probes only localhost/configured OpenAI-compatible `/models` endpoints.
    Never scrapes or reverse-engineers consumer web chat products.
    """
    candidates: List[Tuple[str, str]] = []
    target = (custom_url or settings.LOCAL_BRIDGE_URL or "").strip().rstrip("/")
    if target:
        candidates.append((target, "Configured Local Bridge"))
    else:
        candidates.extend(DEFAULT_BRIDGE_CANDIDATES)

    for base_url, label in candidates:
        try:
            with httpx.Client(timeout=0.75) as client:
                resp = client.get(f"{base_url}/models")
                if resp.status_code == 200:
                    data = resp.json()
                    models = data.get("data", [])
                    first_model = models[0].get("id") if models and isinstance(models[0], dict) else settings.LOCAL_BRIDGE_MODEL
                    return {
                        "base_url": base_url,
                        "label": label,
                        "model": first_model or settings.LOCAL_BRIDGE_MODEL,
                    }
        except Exception:
            continue
    return None


class LocalBridgeLLMProvider(BaseLLMProvider):
    """Bring-your-own-subscription local OpenAI-compatible bridge provider.

    Works with IDE-linked local proxies, LM Studio, or user-hosted vLLM bridges.
    """

    def __init__(
        self,
        base_url: str | None = None,
        model: str | None = None,
        api_key: str | None = None,
    ):
        self.base_url = (base_url or settings.LOCAL_BRIDGE_URL or "").strip().rstrip("/")
        self.model = model or settings.LOCAL_BRIDGE_MODEL
        self.api_key = api_key

    @property
    def provider_name(self) -> str:
        return "local_bridge"

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url)

    async def check_health(self) -> bool:
        if not self.base_url:
            return False
        try:
            async with httpx.AsyncClient(timeout=1.5) as client:
                res = await client.get(f"{self.base_url}/models")
                return res.status_code == 200
        except Exception:
            return False

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        if not self.is_configured:
            raise AppException(
                "Local bridge is not configured. Set LOCAL_BRIDGE_URL or start an OpenAI-compatible local bridge.",
                status_code=503,
            )

        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"

        async with httpx.AsyncClient(timeout=60.0) as client:
            try:
                resp = await client.post(
                    f"{self.base_url}/chat/completions",
                    headers=headers,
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
                    provider="local_bridge",
                    tokens_used=data.get("usage", {}).get("total_tokens"),
                    finish_reason=choice.get("finish_reason"),
                )
            except httpx.HTTPStatusError as exc:
                logger.error(f"Local bridge HTTP error {exc.response.status_code}")
                raise AppException(
                    f"Local bridge completion error: HTTP {exc.response.status_code}",
                    status_code=exc.response.status_code,
                )
            except httpx.RequestError:
                logger.error("Local bridge endpoint unreachable")
                raise AppException(
                    "Local bridge endpoint unreachable. Ensure your local bridge service is running.",
                    status_code=503,
                )
