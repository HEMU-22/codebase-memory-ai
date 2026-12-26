import os
from typing import Dict, List, Optional
import httpx

from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse


class ProviderCallError(Exception):
    """Unified provider error with normalized code and optional retry_after."""

    def __init__(
        self,
        code: str,
        message: str,
        provider: str,
        status_code: int = 502,
        retry_after: Optional[int] = None,
    ):
        super().__init__(message)
        self.code = code
        self.message = message
        self.provider = provider
        self.status_code = status_code
        self.retry_after = retry_after


def map_http_error(provider: str, status_code: int, body_text: str = "") -> ProviderCallError:
    """Maps upstream HTTP status codes to unified error codes without leaking secrets."""
    lower = (body_text or "").lower()
    if status_code in (401, 403):
        return ProviderCallError("auth_failed", f"{provider} authentication failed.", provider, status_code)
    if status_code == 404:
        return ProviderCallError("model_not_found", f"{provider} model not found.", provider, status_code)
    if status_code == 429:
        if "quota" in lower or "daily" in lower or "exceeded" in lower or "exhausted" in lower:
            return ProviderCallError("quota_exceeded", f"{provider} quota exceeded.", provider, 429, retry_after=3600)
        return ProviderCallError("rate_limited", f"{provider} rate limited.", provider, 429, retry_after=60)
    if status_code in (408, 504):
        return ProviderCallError("timeout", f"{provider} request timed out.", provider, status_code)
    return ProviderCallError("upstream_error", f"{provider} returned HTTP {status_code}.", provider, status_code)


class CloudflareWorkersAIProvider(BaseLLMProvider):
    """Cloudflare Workers AI adapter using header-only Bearer auth (never in URL)."""

    def __init__(
        self,
        api_token: Optional[str] = None,
        account_id: Optional[str] = None,
        model: str = "@cf/meta/llama-3.1-8b-instruct",
        timeout_seconds: float = 20.0,
    ):
        self._api_token = (api_token or os.getenv("CLOUDFLARE_API_TOKEN") or "").strip()
        self._account_id = (account_id or os.getenv("CLOUDFLARE_ACCOUNT_ID") or "").strip()
        self.model = model
        self.timeout_seconds = timeout_seconds

    @property
    def provider_name(self) -> str:
        return "cloudflare"

    @property
    def is_configured(self) -> bool:
        return bool(self._api_token and self._account_id)

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        if not self.is_configured:
            raise ProviderCallError("auth_failed", "Cloudflare Workers AI is not configured.", "cloudflare", 401)

        url = f"https://api.cloudflare.com/client/v4/accounts/{self._account_id}/ai/run/{self.model}"
        headers = {
            "Authorization": f"Bearer {self._api_token}",
            "Content-Type": "application/json",
        }
        payload = {
            "messages": messages,
            "temperature": temperature,
            "max_tokens": max_tokens,
        }
        try:
            async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                resp = await client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise ProviderCallError("timeout", "Cloudflare Workers AI request timed out.", "cloudflare", 504) from exc
        except httpx.HTTPError as exc:
            raise ProviderCallError("upstream_error", "Cloudflare Workers AI connection error.", "cloudflare", 502) from exc

        if resp.status_code >= 400:
            raise map_http_error("cloudflare", resp.status_code, resp.text)

        data = resp.json()
        result_obj = data.get("result") or {}
        content = result_obj.get("response") or ""
        usage = result_obj.get("usage") or {}
        tokens = usage.get("total_tokens")
        return LLMResponse(
            content=content,
            model_name=self.model,
            provider="cloudflare",
            tokens_used=int(tokens) if isinstance(tokens, int) else None,
            finish_reason="stop",
        )
