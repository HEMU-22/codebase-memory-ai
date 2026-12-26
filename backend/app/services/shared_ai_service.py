import os
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, List, Optional, Tuple
import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.logging import logger
from backend.app.models.entities.ai_usage import AIUsageEvent
from backend.app.rag.llm.base import LLMResponse
from backend.app.rag.llm.cloudflare import (
    CloudflareWorkersAIProvider,
    ProviderCallError,
    map_http_error,
)

ALL_UNAVAILABLE_MESSAGE = (
    "All shared AI providers are unavailable right now. Try again later or add your own key."
)

_DEFAULT_CONFIG: Dict[str, Any] = {
    "fallback_order": ["gemini", "groq", "cloudflare"],
    "quotas": {
        "per_user_daily_requests": 50,
        "per_user_daily_tokens": 100000,
        "global_daily_requests": 1000,
        "rate_limit_cooldown_seconds": 60,
        "quota_cooldown_seconds": 3600,
    },
    "providers": {
        "gemini": {
            "display_name": "Google Gemini",
            "model": "gemini-2.5-flash",
            "rpm": 15,
            "rpd": 1500,
            "tpm": 1000000,
            "tpd": 10000000,
            "last_verified": "2026-12-26",
            "source_url": "https://ai.google.dev/gemini-api/docs/rate-limits",
        },
        "groq": {
            "display_name": "Groq",
            "model": "llama-3.3-70b-versatile",
            "rpm": 30,
            "rpd": 1000,
            "tpm": 12000,
            "tpd": 100000,
            "last_verified": "2026-12-26",
            "source_url": "https://console.groq.com/docs/rate-limits",
        },
        "cloudflare": {
            "display_name": "Cloudflare Workers AI",
            "model": "@cf/meta/llama-3.1-8b-instruct",
            "rpm": 50,
            "rpd": 10000,
            "tpm": 50000,
            "tpd": 500000,
            "last_verified": "2026-12-26",
            "source_url": "https://developers.cloudflare.com/workers-ai/platform/limits/",
        },
    },
}


class SharedAIQuotaError(Exception):
    def __init__(self, code: str, message: str, retry_after: int, status_code: int = 429):
        super().__init__(message)
        self.code = code
        self.message = message
        self.retry_after = retry_after
        self.status_code = status_code


class SharedAIUnavailableError(Exception):
    def __init__(self, code: str = "all_providers_unavailable", message: str = ALL_UNAVAILABLE_MESSAGE, status_code: int = 503):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def load_shared_ai_config(config_path: Optional[str] = None) -> Dict[str, Any]:
    """Loads config/ai_providers.yaml if available, falling back to safe defaults."""
    if not config_path:
        repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
        config_path = os.path.join(repo_root, "config", "ai_providers.yaml")
    if os.path.exists(config_path):
        try:
            import yaml  # type: ignore

            with open(config_path, "r", encoding="utf-8") as fp:
                loaded = yaml.safe_load(fp)
            if isinstance(loaded, dict) and loaded.get("providers"):
                return loaded
        except Exception as exc:
            logger.warning(f"Failed loading ai_providers.yaml ({exc}); using built-in defaults.")
    return _DEFAULT_CONFIG


def _seconds_until_utc_midnight() -> int:
    now = datetime.now(timezone.utc)
    tomorrow = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return max(1, int((tomorrow - now).total_seconds()))


def _utc_day_start() -> datetime:
    now = datetime.now(timezone.utc)
    return now.replace(hour=0, minute=0, second=0, microsecond=0)


async def _call_gemini_header_only(
    messages: List[Dict[str, str]],
    model: str,
    api_key: str,
    temperature: float,
    max_tokens: int,
) -> LLMResponse:
    """Calls Gemini REST API with API key strictly in x-goog-api-key header (never in URL)."""
    if not api_key:
        raise ProviderCallError("auth_failed", "Gemini shared key is not configured.", "gemini", 401)
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    headers = {
        "x-goog-api-key": api_key,
        "Content-Type": "application/json",
    }
    contents = [
        {
            "role": "model" if m.get("role") == "assistant" else "user",
            "parts": [{"text": m.get("content", "")}],
        }
        for m in messages
    ]
    payload = {
        "contents": contents,
        "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException as exc:
        raise ProviderCallError("timeout", "Gemini request timed out.", "gemini", 504) from exc
    except httpx.HTTPError as exc:
        raise ProviderCallError("upstream_error", "Gemini connection error.", "gemini", 502) from exc

    if resp.status_code >= 400:
        raise map_http_error("gemini", resp.status_code, resp.text)

    data = resp.json()
    candidates = data.get("candidates") or []
    parts = (candidates[0].get("content") or {}).get("parts") or [] if candidates else []
    content = "".join(p.get("text", "") for p in parts)
    usage = data.get("usageMetadata") or {}
    tokens = usage.get("totalTokenCount")
    return LLMResponse(
        content=content,
        model_name=model,
        provider="gemini",
        tokens_used=int(tokens) if isinstance(tokens, int) else None,
        finish_reason="stop",
    )


async def _call_groq_header_only(
    messages: List[Dict[str, str]],
    model: str,
    api_key: str,
    temperature: float,
    max_tokens: int,
) -> LLMResponse:
    """Calls Groq OpenAI-compatible endpoint with header-only Bearer auth."""
    if not api_key:
        raise ProviderCallError("auth_failed", "Groq shared key is not configured.", "groq", 401)
    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException as exc:
        raise ProviderCallError("timeout", "Groq request timed out.", "groq", 504) from exc
    except httpx.HTTPError as exc:
        raise ProviderCallError("upstream_error", "Groq connection error.", "groq", 502) from exc

    if resp.status_code >= 400:
        raise map_http_error("groq", resp.status_code, resp.text)

    data = resp.json()
    choices = data.get("choices") or []
    content = (choices[0].get("message") or {}).get("content", "") if choices else ""
    usage = data.get("usage") or {}
    tokens = usage.get("total_tokens")
    return LLMResponse(
        content=content,
        model_name=model,
        provider="groq",
        tokens_used=int(tokens) if isinstance(tokens, int) else None,
        finish_reason="stop",
    )


class SharedAIService:
    """Shared free-tier AI gateway with fallback chain, quotas, cooldowns, and live kill switch."""

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        self.config = config or load_shared_ai_config()
        self._cooldowns: Dict[str, float] = {}
        self._kill_switch_enabled: bool = False
        self._custom_callers: Dict[str, Callable] = {}

    def reset_state(self) -> None:
        self._cooldowns.clear()
        self._kill_switch_enabled = False
        self._custom_callers.clear()

    def set_kill_switch(self, enabled: bool) -> None:
        self._kill_switch_enabled = bool(enabled)

    @property
    def kill_switch_enabled(self) -> bool:
        return self._kill_switch_enabled

    def register_caller(self, provider: str, caller: Callable) -> None:
        """Test/DI hook to replace a provider HTTP caller."""
        self._custom_callers[provider] = caller

    def mark_cooldown(self, provider: str, seconds: int) -> None:
        self._cooldowns[provider] = time.time() + max(1, seconds)

    def is_in_cooldown(self, provider: str) -> Tuple[bool, int]:
        until = self._cooldowns.get(provider, 0.0)
        remaining = int(until - time.time())
        if remaining > 0:
            return True, remaining
        self._cooldowns.pop(provider, None)
        return False, 0

    def get_user_daily_usage(self, db: Session, user_id: str) -> Tuple[int, int]:
        day_start = _utc_day_start()
        row = (
            db.query(
                func.count(AIUsageEvent.id),
                func.coalesce(func.sum(AIUsageEvent.tokens), 0),
            )
            .filter(
                AIUsageEvent.user_id == user_id,
                AIUsageEvent.created_at >= day_start,
                AIUsageEvent.outcome == "success",
            )
            .first()
        )
        return int(row[0] or 0), int(row[1] or 0)

    def get_global_daily_requests(self, db: Session) -> int:
        day_start = _utc_day_start()
        count = (
            db.query(func.count(AIUsageEvent.id))
            .filter(
                AIUsageEvent.created_at >= day_start,
                AIUsageEvent.outcome == "success",
            )
            .scalar()
        )
        return int(count or 0)

    def check_quotas(self, db: Session, user_id: str) -> Dict[str, int]:
        quotas = self.config.get("quotas", {})
        user_req_limit = int(quotas.get("per_user_daily_requests", 50))
        user_tok_limit = int(quotas.get("per_user_daily_tokens", 100000))
        global_req_limit = int(quotas.get("global_daily_requests", 1000))

        user_reqs, user_toks = self.get_user_daily_usage(db, user_id)
        global_reqs = self.get_global_daily_requests(db)
        retry_after = _seconds_until_utc_midnight()

        if global_reqs >= global_req_limit:
            raise SharedAIQuotaError(
                "global_daily_cap_exceeded",
                "Global shared AI daily capacity has been reached. Try again tomorrow or add your own key.",
                retry_after=retry_after,
            )
        if user_reqs >= user_req_limit:
            raise SharedAIQuotaError(
                "user_daily_request_quota_exceeded",
                f"Daily shared AI request quota ({user_req_limit}) reached. Try again tomorrow or add your own key.",
                retry_after=retry_after,
            )
        if user_toks >= user_tok_limit:
            raise SharedAIQuotaError(
                "user_daily_token_quota_exceeded",
                f"Daily shared AI token quota ({user_tok_limit}) reached. Try again tomorrow or add your own key.",
                retry_after=retry_after,
            )

        return {
            "user_requests_used": user_reqs,
            "user_requests_limit": user_req_limit,
            "user_tokens_used": user_toks,
            "user_tokens_limit": user_tok_limit,
            "global_requests_used": global_reqs,
            "global_requests_limit": global_req_limit,
        }

    def _record_usage(
        self,
        db: Session,
        user_id: str,
        provider: str,
        model: str,
        tokens: int,
        latency_ms: float,
        outcome: str,
    ) -> None:
        event = AIUsageEvent(
            user_id=user_id,
            provider=provider,
            model=model,
            tokens=max(0, int(tokens or 0)),
            latency_ms=round(float(latency_ms), 2),
            outcome=outcome,
        )
        db.add(event)
        db.commit()

    async def _invoke_provider(
        self,
        provider: str,
        model: str,
        messages: List[Dict[str, str]],
        temperature: float,
        max_tokens: int,
    ) -> LLMResponse:
        if provider in self._custom_callers:
            return await self._custom_callers[provider](
                messages=messages,
                model=model,
                temperature=temperature,
                max_tokens=max_tokens,
            )
        if provider == "gemini":
            key = (settings.GEMINI_API_KEY or os.getenv("GEMINI_API_KEY") or "").strip()
            return await _call_gemini_header_only(messages, model, key, temperature, max_tokens)
        if provider == "groq":
            key = (settings.GROQ_API_KEY or os.getenv("GROQ_API_KEY") or "").strip()
            return await _call_groq_header_only(messages, model, key, temperature, max_tokens)
        if provider == "cloudflare":
            cf = CloudflareWorkersAIProvider(model=model)
            return await cf.generate_response(messages, temperature=temperature, max_tokens=max_tokens)
        raise ProviderCallError("model_not_found", f"Unsupported shared provider '{provider}'.", provider, 400)

    async def complete(
        self,
        db: Session,
        user_id: str,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 1024,
    ) -> Dict[str, Any]:
        if self._kill_switch_enabled:
            raise SharedAIUnavailableError(
                "shared_ai_disabled",
                "Shared AI is temporarily disabled by the operator. Add your own key in Settings to continue.",
                status_code=503,
            )

        quota_snapshot = self.check_quotas(db, user_id)
        order: List[str] = list(self.config.get("fallback_order", ["gemini", "groq", "cloudflare"]))
        providers_cfg = self.config.get("providers", {})
        quotas_cfg = self.config.get("quotas", {})
        rl_cooldown = int(quotas_cfg.get("rate_limit_cooldown_seconds", 60))
        quota_cooldown = int(quotas_cfg.get("quota_cooldown_seconds", 3600))

        attempted: List[Dict[str, str]] = []

        for provider in order:
            p_cfg = providers_cfg.get(provider, {})
            model = str(p_cfg.get("model", "unknown"))

            in_cd, rem = self.is_in_cooldown(provider)
            if in_cd:
                attempted.append({"provider": provider, "outcome": f"skipped_cooldown_{rem}s"})
                continue

            t0 = time.perf_counter()
            try:
                result = await self._invoke_provider(provider, model, messages, temperature, max_tokens)
                latency_ms = (time.perf_counter() - t0) * 1000.0
                tokens = int(result.tokens_used or max(1, len(result.content) // 4))
                self._record_usage(db, user_id, provider, result.model_name or model, tokens, latency_ms, "success")
                return {
                    "provider": provider,
                    "model": result.model_name or model,
                    "content": result.content,
                    "tokens_used": tokens,
                    "fallback_used": len(attempted) > 0,
                    "attempts": attempted,
                    "quota": {
                        "user_requests_used": quota_snapshot["user_requests_used"] + 1,
                        "user_requests_limit": quota_snapshot["user_requests_limit"],
                        "user_tokens_used": quota_snapshot["user_tokens_used"] + tokens,
                        "user_tokens_limit": quota_snapshot["user_tokens_limit"],
                    },
                }
            except ProviderCallError as exc:
                latency_ms = (time.perf_counter() - t0) * 1000.0
                self._record_usage(db, user_id, provider, model, 0, latency_ms, exc.code)
                attempted.append({"provider": provider, "outcome": exc.code})
                if exc.code == "rate_limited":
                    self.mark_cooldown(provider, exc.retry_after or rl_cooldown)
                elif exc.code == "quota_exceeded":
                    self.mark_cooldown(provider, exc.retry_after or quota_cooldown)
                logger.warning(f"Shared AI provider '{provider}' failed with code={exc.code}; trying next in chain.")
                continue
            except Exception:
                latency_ms = (time.perf_counter() - t0) * 1000.0
                self._record_usage(db, user_id, provider, model, 0, latency_ms, "upstream_error")
                attempted.append({"provider": provider, "outcome": "upstream_error"})
                logger.warning(f"Shared AI provider '{provider}' raised unexpected error; trying next in chain.")
                continue

        raise SharedAIUnavailableError("all_providers_unavailable", ALL_UNAVAILABLE_MESSAGE, status_code=503)

    def get_status(self, db: Session, user_id: Optional[str] = None) -> Dict[str, Any]:
        providers_cfg = self.config.get("providers", {})
        order = self.config.get("fallback_order", ["gemini", "groq", "cloudflare"])
        quotas = self.config.get("quotas", {})
        provider_list = []
        for p in order:
            meta = providers_cfg.get(p, {})
            in_cd, rem = self.is_in_cooldown(p)
            provider_list.append(
                {
                    "provider": p,
                    "display_name": meta.get("display_name", p),
                    "model": meta.get("model", ""),
                    "rpm": meta.get("rpm"),
                    "rpd": meta.get("rpd"),
                    "last_verified": meta.get("last_verified"),
                    "in_cooldown": in_cd,
                    "cooldown_remaining_seconds": rem,
                }
            )
        user_reqs, user_toks = self.get_user_daily_usage(db, user_id) if user_id else (0, 0)
        global_reqs = self.get_global_daily_requests(db)
        return {
            "kill_switch_enabled": self._kill_switch_enabled,
            "fallback_order": order,
            "providers": provider_list,
            "quotas": {
                "user_requests_used": user_reqs,
                "user_requests_limit": int(quotas.get("per_user_daily_requests", 50)),
                "user_tokens_used": user_toks,
                "user_tokens_limit": int(quotas.get("per_user_daily_tokens", 100000)),
                "global_requests_used": global_reqs,
                "global_requests_limit": int(quotas.get("global_daily_requests", 1000)),
            },
        }


shared_ai_service = SharedAIService()
