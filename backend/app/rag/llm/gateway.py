from typing import Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.core.key_store import (
    get_default_provider,
    resolve_provider_api_key,
    resolve_provider_model,
)
from backend.app.core.logging import logger
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse
from backend.app.rag.llm.capabilities import get_capabilities
from backend.app.rag.llm.factory import get_llm_provider

# Preferred cloud ordering for fallback chain: Gemini first -> Groq -> others
CLOUD_PROVIDER_ORDER: List[str] = [
    "gemini",
    "groq",
    "openrouter",
    "mistral",
    "openai",
    "anthropic",
]

LOCAL_PROVIDER_ORDER: List[str] = [
    "ollama",
    "local_bridge",
]

CLOUD_PROVIDERS = set(CLOUD_PROVIDER_ORDER)


class AIGateway:
    """Model-independent AI Gateway with capability routing and resilient fallback chain.

    Fallback order:
      user preferred -> next configured cloud provider -> ollama -> local_bridge -> mock (offline mode)

    Guarantees:
    - Never logs or leaks API keys in errors or `fallback_reason`.
    - Clearly flags `fallback_triggered=True` and `offline_mode=True` when falling back or using mock.
    - Respects `allow_external_consent=False` by excluding cloud providers.
    """

    def _matches_capabilities(
        self,
        provider_id: str,
        require_streaming: bool = False,
        require_json_mode: bool = False,
        min_context_tokens: Optional[int] = None,
        require_code: bool = False,
    ) -> bool:
        caps = get_capabilities(provider_id)
        if require_streaming and not caps.supports_streaming:
            return False
        if require_json_mode and not caps.supports_json_mode:
            return False
        if min_context_tokens is not None and caps.max_context_tokens < min_context_tokens:
            return False
        if require_code and not caps.supports_code:
            return False
        return True

    def build_fallback_chain(
        self,
        preferred: Optional[str] = None,
        db: Optional[Session] = None,
        user_id: Optional[str] = None,
        allow_external_consent: bool = True,
        require_streaming: bool = False,
        require_json_mode: bool = False,
        min_context_tokens: Optional[int] = None,
        require_code: bool = False,
        include_mock_fallback: bool = True,
    ) -> List[str]:
        """Builds an ordered, de-duplicated fallback chain honoring consent and capabilities."""
        raw_pref = (preferred or get_default_provider(db, user_id)).lower().strip()
        # "auto" selects the ordered primary pipeline: Gemini -> Groq -> OpenRouter -> Mistral -> OpenAI -> Anthropic -> Local -> Mock
        first = CLOUD_PROVIDER_ORDER[0] if raw_pref in ("", "auto", "pipeline") else raw_pref
        if first == "mock":
            return ["mock"]

        candidates: List[str] = []
        if allow_external_consent or first not in CLOUD_PROVIDERS:
            candidates.append(first)

        if allow_external_consent:
            for prov in CLOUD_PROVIDER_ORDER:
                if prov not in candidates and resolve_provider_api_key(prov, db, user_id):
                    candidates.append(prov)

        for prov in LOCAL_PROVIDER_ORDER:
            if prov not in candidates:
                candidates.append(prov)

        # Filter non-mock candidates by capability requirements when specified
        filtered: List[str] = []
        for prov in candidates:
            if self._matches_capabilities(
                prov,
                require_streaming=require_streaming,
                require_json_mode=require_json_mode,
                min_context_tokens=min_context_tokens,
                require_code=require_code,
            ):
                filtered.append(prov)

        # Ensure mock is always available as last-resort offline fallback
        if include_mock_fallback and "mock" not in filtered:
            filtered.append("mock")

        return filtered

    def select_provider(
        self,
        db: Optional[Session] = None,
        user_id: Optional[str] = None,
        preferred: Optional[str] = None,
        allow_external_consent: bool = True,
        require_streaming: bool = False,
        require_json_mode: bool = False,
        min_context_tokens: Optional[int] = None,
        require_code: bool = False,
    ) -> BaseLLMProvider:
        """Selects the highest-priority configured provider matching required capabilities."""
        chain = self.build_fallback_chain(
            preferred=preferred,
            db=db,
            user_id=user_id,
            allow_external_consent=allow_external_consent,
            require_streaming=require_streaming,
            require_json_mode=require_json_mode,
            min_context_tokens=min_context_tokens,
            require_code=require_code,
        )
        for prov_id in chain:
            provider = get_llm_provider(prov_id, db=db, user_id=user_id)
            if provider.is_configured:
                return provider
        return get_llm_provider("mock", db=db, user_id=user_id)

    def _safe_error_label(self, exc: Exception) -> str:
        """Produces a sanitized, secret-free error description."""
        if isinstance(exc, AppException):
            return f"HTTP {exc.status_code}" if exc.status_code else "provider error"
        return type(exc).__name__

    async def generate(
        self,
        messages: List[Dict[str, str]],
        db: Optional[Session] = None,
        user_id: Optional[str] = None,
        preferred: Optional[str] = None,
        temperature: float = 0.2,
        max_tokens: int = 2048,
        allow_external_consent: bool = True,
        allow_auto_fallback: Optional[bool] = None,
        require_streaming: bool = False,
        require_json_mode: bool = False,
        min_context_tokens: Optional[int] = None,
        require_code: bool = False,
    ) -> LLMResponse:
        """Executes a completion through the gateway with automatic provider fallback."""
        raw_req = (preferred or get_default_provider(db, user_id)).lower().strip()
        requested = CLOUD_PROVIDER_ORDER[0] if raw_req in ("", "auto", "pipeline") else raw_req
        use_fallback = (
            settings.AI_ENABLE_AUTO_FALLBACK
            if allow_auto_fallback is None
            else allow_auto_fallback
        )

        if not use_fallback:
            provider = get_llm_provider(requested, db=db, user_id=user_id)
            if requested in CLOUD_PROVIDERS and not allow_external_consent:
                raise AppException(
                    "External AI processing requires explicit user consent.",
                    status_code=403,
                )
            resp = await provider.generate_response(
                messages, temperature=temperature, max_tokens=max_tokens
            )
            resp.requested_provider = requested
            resp.offline_mode = resp.provider == "mock"
            return resp

        chain = self.build_fallback_chain(
            preferred=requested,
            db=db,
            user_id=user_id,
            allow_external_consent=allow_external_consent,
            require_streaming=require_streaming,
            require_json_mode=require_json_mode,
            min_context_tokens=min_context_tokens,
            require_code=require_code,
            include_mock_fallback=True,
        )

        failure_reasons: List[str] = []

        for prov_id in chain:
            provider = get_llm_provider(prov_id, db=db, user_id=user_id)

            if not provider.is_configured:
                if prov_id == requested:
                    failure_reasons.append(f"{prov_id}: not configured")
                continue

            # Probe local services quickly during fallback so offline localhost servers fail fast
            if prov_id in LOCAL_PROVIDER_ORDER and prov_id != requested and hasattr(provider, "check_health"):
                try:
                    healthy = await provider.check_health()
                    if not healthy:
                        failure_reasons.append(f"{prov_id}: unreachable")
                        continue
                except Exception:
                    failure_reasons.append(f"{prov_id}: unreachable")
                    continue

            # For local providers without explicit preference, avoid slow hangs only?
            # Let them attempt quickly inside their own short timeout or fallback cleanly.
            try:
                resp = await provider.generate_response(
                    messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                if not (resp.content or "").strip():
                    raise AppException(f"{prov_id} returned empty text.", status_code=502)
                is_fallback = prov_id != requested
                resp.requested_provider = requested
                resp.fallback_triggered = is_fallback
                resp.offline_mode = resp.provider == "mock"
                if is_fallback:
                    reason_text = "; ".join(failure_reasons) if failure_reasons else f"{requested} unavailable"
                    resp.fallback_reason = f"Fell back from '{requested}' to '{resp.provider}' ({reason_text})."
                    logger.info(
                        f"AIGateway fallback: requested='{requested}' -> used='{resp.provider}' ({reason_text})"
                    )
                return resp
            except Exception as exc:
                safe_err = self._safe_error_label(exc)
                failure_reasons.append(f"{prov_id}: {safe_err}")
                logger.warning(f"AIGateway provider '{prov_id}' failed ({safe_err}); trying next fallback.")
                continue

        # Ultimate deterministic safeguard (should never be reached since mock is in chain)
        mock_provider = get_llm_provider("mock")
        resp = await mock_provider.generate_response(
            messages, temperature=temperature, max_tokens=max_tokens
        )
        resp.requested_provider = requested
        resp.fallback_triggered = requested != "mock"
        resp.offline_mode = True
        resp.fallback_reason = (
            f"Fell back from '{requested}' to 'mock' ({'; '.join(failure_reasons)})."
            if failure_reasons
            else None
        )
        return resp

    def describe_provider_status(
        self,
        provider_id: str,
        db: Optional[Session] = None,
        user_id: Optional[str] = None,
    ) -> Tuple[bool, str]:
        """Returns (is_configured, source) for a provider without exposing any key value."""
        prov = provider_id.lower().strip()
        if prov == "mock":
            return True, "local"
        if prov == "ollama":
            return True, "local"
        if prov == "local_bridge":
            if resolve_provider_model(prov, db, user_id) or (settings.LOCAL_BRIDGE_URL or "").strip():
                return True, "env"
            return False, "none"

        # Check BYOK then .env
        if db is not None:
            from backend.app.core.key_store import _find_record, decrypt_secret

            rec = _find_record(db, prov, user_id)
            if rec and rec.encrypted_key and decrypt_secret(rec.encrypted_key):
                return True, "byok"

        key = resolve_provider_api_key(prov, db=None, user_id=None)
        if key:
            return True, "env"
        return False, "none"


ai_gateway = AIGateway()
