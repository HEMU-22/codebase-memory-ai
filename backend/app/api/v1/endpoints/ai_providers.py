import time
import httpx
from typing import List, Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.key_store import (
    BYOK_SUPPORTED_PROVIDERS,
    delete_provider_key,
    get_default_provider,
    list_key_statuses,
    resolve_provider_api_key,
    save_provider_key,
    set_default_provider,
)
from backend.app.core.security import decode_access_token
from backend.app.db.session import get_db
from backend.app.rag.llm.capabilities import ProviderCapabilities, get_capabilities
from backend.app.rag.llm.gateway import ai_gateway
from backend.app.rag.llm.local_bridge import detect_local_bridge

router = APIRouter()

ALL_KNOWN_PROVIDERS = set(BYOK_SUPPORTED_PROVIDERS) | {"ollama", "mock"}


def _extract_optional_user_id(authorization: Optional[str]) -> Optional[str]:
    """Extracts user ID from Bearer JWT when authenticated; returns None in Local Guest mode."""
    if not isinstance(authorization, str) or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if payload and isinstance(payload.get("sub"), str):
        return payload["sub"]
    return None


def _resolve_db(db) -> Optional[Session]:
    """Supports both FastAPI DI and direct unit test calls without db argument."""
    return db if isinstance(db, Session) else None


class ProviderInfo(BaseModel):
    id: str
    name: str
    category: str  # 'free_tier' | 'self_hosted' | 'commercial' | 'mock'
    is_configured: bool
    source: str = "none"  # 'byok' | 'env' | 'local' | 'none'
    default_model: str
    free_tier_limits: str
    docs_url: str
    env_var: str
    description: str
    capabilities: ProviderCapabilities = Field(default_factory=ProviderCapabilities)


class ProvidersListResponse(BaseModel):
    default_provider: str
    auto_fallback_enabled: bool = True
    providers: List[ProviderInfo]


class ProviderTestRequest(BaseModel):
    provider: str


class ProviderTestResponse(BaseModel):
    provider: str
    status: str  # 'online' | 'unconfigured' | 'offline'
    latency_ms: Optional[float] = None
    message: str


class ProviderKeyStatus(BaseModel):
    provider: str
    configured: bool
    source: str  # 'byok' | 'env' | 'none'
    needs_reentry: bool = False
    default_model: Optional[str] = None
    is_default: bool = False


class ProviderKeysListResponse(BaseModel):
    default_provider: str
    keys: List[ProviderKeyStatus]


class SetProviderKeyRequest(BaseModel):
    provider: str = Field(..., min_length=1)
    api_key: str = Field(..., min_length=1)
    default_model: Optional[str] = None


class SetProviderKeyResponse(BaseModel):
    provider: str
    configured: bool = True
    source: str = "byok"
    is_default: bool = False


class DeleteProviderKeyResponse(BaseModel):
    provider: str
    deleted: bool
    configured: bool


class SetDefaultProviderRequest(BaseModel):
    provider: str = Field(..., min_length=1)


class SetDefaultProviderResponse(BaseModel):
    default_provider: str


@router.get("/providers", response_model=ProvidersListResponse)
def list_ai_providers(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Lists all supported AI providers, their configuration source, capabilities, and limits."""
    active_db = _resolve_db(db)
    user_id = _extract_optional_user_id(authorization)
    bridge_info = detect_local_bridge()

    def _status(prov_id: str):
        return ai_gateway.describe_provider_status(prov_id, db=active_db, user_id=user_id)

    gemini_cfg, gemini_src = _status("gemini")
    groq_cfg, groq_src = _status("groq")
    openrouter_cfg, openrouter_src = _status("openrouter")
    mistral_cfg, mistral_src = _status("mistral")
    openai_cfg, openai_src = _status("openai")
    anthropic_cfg, anthropic_src = _status("anthropic")
    bridge_cfg, bridge_src = _status("local_bridge")
    if bridge_info is not None:
        bridge_cfg = True
        bridge_src = "local"

    providers_data = [
        ProviderInfo(
            id="gemini",
            name="Google Gemini",
            category="free_tier",
            is_configured=gemini_cfg,
            source=gemini_src,
            default_model="gemini-3-flash-preview",
            free_tier_limits="15 RPM • 1M TPM • Free Tier (Rate-Limited)",
            docs_url="https://ai.google.dev/docs",
            env_var="GEMINI_API_KEY",
            description="High-speed model with up to 1M context window for full-repository reasoning.",
            capabilities=get_capabilities("gemini"),
        ),
        ProviderInfo(
            id="groq",
            name="Groq LPU",
            category="free_tier",
            is_configured=groq_cfg,
            source=groq_src,
            default_model=settings.GROQ_MODEL,
            free_tier_limits="30 RPM • 1,000 RPD (Free Tier)",
            docs_url="https://console.groq.com/docs",
            env_var="GROQ_API_KEY",
            description="Ultra-fast LPU inference with automatic fallback across available Groq models.",
            capabilities=get_capabilities("groq"),
        ),
        ProviderInfo(
            id="openrouter",
            name="OpenRouter",
            category="free_tier",
            is_configured=openrouter_cfg,
            source=openrouter_src,
            default_model=settings.OPENROUTER_MODEL,
            free_tier_limits="20 RPM • 50 RPD (Free Models)",
            docs_url="https://openrouter.ai/docs",
            env_var="OPENROUTER_API_KEY",
            description="Unified routing to open-source models with dedicated free-tier endpoints.",
            capabilities=get_capabilities("openrouter"),
        ),
        ProviderInfo(
            id="mistral",
            name="Mistral AI / Codestral",
            category="free_tier",
            is_configured=mistral_cfg,
            source=mistral_src,
            default_model=settings.MISTRAL_MODEL,
            free_tier_limits="Experiment / Codestral Free Tier (Rate-Limited)",
            docs_url="https://docs.mistral.ai/",
            env_var="MISTRAL_API_KEY",
            description="Code-specialized Codestral and Mistral models with 256k context and JSON mode.",
            capabilities=get_capabilities("mistral"),
        ),
        ProviderInfo(
            id="ollama",
            name="Ollama (Local Offline)",
            category="self_hosted",
            is_configured=True,
            source="local",
            default_model=settings.OLLAMA_MODEL,
            free_tier_limits="Unlimited • 100% Local & Private",
            docs_url="https://ollama.com/",
            env_var="OLLAMA_BASE_URL",
            description="Self-hosted local runner for Qwen 2.5 Coder, DeepSeek R1, and Llama 3.2 without cloud egress.",
            capabilities=get_capabilities("ollama"),
        ),
        ProviderInfo(
            id="local_bridge",
            name="Local Bridge (BYO Subscription)",
            category="self_hosted",
            is_configured=bridge_cfg,
            source=bridge_src,
            default_model=(bridge_info or {}).get("model") or settings.LOCAL_BRIDGE_MODEL,
            free_tier_limits="Localhost OpenAI-Compatible Proxy (LM Studio / IDE Bridge)",
            docs_url="https://lmstudio.ai/docs/api",
            env_var="LOCAL_BRIDGE_URL",
            description=(
                f"Detected {bridge_info['label']} at {bridge_info['base_url']}."
                if bridge_info
                else "Opt-in localhost OpenAI-compatible bridge (LM Studio or IDE-linked session)."
            ),
            capabilities=get_capabilities("local_bridge"),
        ),
        ProviderInfo(
            id="openai",
            name="OpenAI",
            category="commercial",
            is_configured=openai_cfg,
            source=openai_src,
            default_model=settings.LLM_MODEL,
            free_tier_limits="Pay-As-You-Go ($0.15/1M tokens for mini)",
            docs_url="https://platform.openai.com/docs",
            env_var="OPENAI_API_KEY",
            description="GPT-4o, GPT-4o-mini and text-embedding-3 vectors for production RAG pipelines.",
            capabilities=get_capabilities("openai"),
        ),
        ProviderInfo(
            id="anthropic",
            name="Anthropic Claude",
            category="commercial",
            is_configured=anthropic_cfg,
            source=anthropic_src,
            default_model="claude-3-5-sonnet-20241022",
            free_tier_limits="Commercial Pay-As-You-Go",
            docs_url="https://docs.anthropic.com/",
            env_var="ANTHROPIC_API_KEY",
            description="Premier coding intelligence with Claude 3.5 Sonnet and high-level architectural reasoning.",
            capabilities=get_capabilities("anthropic"),
        ),
        ProviderInfo(
            id="mock",
            name="Deterministic Mock",
            category="mock",
            is_configured=True,
            source="local",
            default_model="deterministic-code-mock-v1",
            free_tier_limits="Unlimited • Zero Network Egress",
            docs_url="https://github.com/",
            env_var="N/A",
            description="Offline deterministic engine for tests and honest offline fallback mode.",
            capabilities=get_capabilities("mock"),
        ),
    ]

    return ProvidersListResponse(
        default_provider=get_default_provider(active_db, user_id),
        auto_fallback_enabled=settings.AI_ENABLE_AUTO_FALLBACK,
        providers=providers_data,
    )


@router.get("/keys", response_model=ProviderKeysListResponse)
def get_provider_keys(
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Returns boolean-only BYOK configuration status. NEVER returns plaintext keys or prefixes."""
    user_id = _extract_optional_user_id(authorization)
    rows = list_key_statuses(db, user_id=user_id)
    return ProviderKeysListResponse(
        default_provider=get_default_provider(db, user_id=user_id),
        keys=[ProviderKeyStatus(**r) for r in rows],
    )


@router.post("/keys", response_model=SetProviderKeyResponse)
def upsert_provider_key(
    payload: SetProviderKeyRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Write-only endpoint storing a Fernet-encrypted API key. Never echoes or logs the key."""
    prov = payload.provider.lower().strip()
    if prov not in BYOK_SUPPORTED_PROVIDERS:
        raise HTTPException(
            status_code=400,
            detail=f"Provider '{prov}' does not support stored API keys.",
        )

    cleaned_key = payload.api_key.strip()
    if not cleaned_key:
        raise HTTPException(status_code=400, detail="API key cannot be empty.")

    user_id = _extract_optional_user_id(authorization)
    rec = save_provider_key(
        db=db,
        provider=prov,
        api_key=cleaned_key,
        default_model=payload.default_model,
        user_id=user_id,
    )
    return SetProviderKeyResponse(
        provider=prov,
        configured=True,
        source="byok",
        is_default=bool(rec.is_default),
    )


@router.delete("/keys/{provider}", response_model=DeleteProviderKeyResponse)
def remove_provider_key(
    provider: str,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Deletes a stored BYOK key and reports remaining env fallback configuration honestly."""
    prov = provider.lower().strip()
    if prov not in BYOK_SUPPORTED_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unknown BYOK provider '{prov}'.")

    user_id = _extract_optional_user_id(authorization)
    deleted = delete_provider_key(db=db, provider=prov, user_id=user_id)
    still_configured = resolve_provider_api_key(prov, db=db, user_id=user_id) is not None
    return DeleteProviderKeyResponse(
        provider=prov,
        deleted=deleted,
        configured=still_configured,
    )


@router.put("/default", response_model=SetDefaultProviderResponse)
def update_default_provider(
    payload: SetDefaultProviderRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Persists the developer's preferred default LLM provider."""
    prov = payload.provider.lower().strip()
    if prov not in ALL_KNOWN_PROVIDERS:
        raise HTTPException(status_code=400, detail=f"Unknown provider '{prov}'.")

    user_id = _extract_optional_user_id(authorization)
    chosen = set_default_provider(db=db, provider=prov, user_id=user_id)
    return SetDefaultProviderResponse(default_provider=chosen)


@router.post("/providers/test", response_model=ProviderTestResponse)
def check_provider_connection(
    payload: ProviderTestRequest,
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    """Pings the requested provider to evaluate real-time connectivity without exposing keys."""
    active_db = _resolve_db(db)
    user_id = _extract_optional_user_id(authorization)
    prov_id = payload.provider.lower().strip()
    start_time = time.perf_counter()

    if prov_id == "mock":
        latency = round((time.perf_counter() - start_time) * 1000, 2)
        return ProviderTestResponse(
            provider="mock",
            status="online",
            latency_ms=latency,
            message="Deterministic mock engine is online and ready for offline development.",
        )

    if prov_id == "ollama":
        try:
            with httpx.Client(timeout=1.5) as client:
                res = client.get(f"{settings.OLLAMA_BASE_URL.rstrip('/')}/api/tags")
                latency = round((time.perf_counter() - start_time) * 1000, 2)
                if res.status_code == 200:
                    models = [m.get("name") for m in res.json().get("models", [])]
                    model_str = f"Available: {', '.join(models[:3])}" if models else "No models loaded"
                    return ProviderTestResponse(
                        provider="ollama",
                        status="online",
                        latency_ms=latency,
                        message=f"Local Ollama server active at {settings.OLLAMA_BASE_URL}. {model_str}",
                    )
                return ProviderTestResponse(
                    provider="ollama",
                    status="offline",
                    message=f"Ollama returned HTTP {res.status_code}",
                )
        except Exception:
            return ProviderTestResponse(
                provider="ollama",
                status="offline",
                message=f"Local Ollama unreachable at {settings.OLLAMA_BASE_URL}. Run 'ollama serve' to enable.",
            )

    if prov_id == "local_bridge":
        info = detect_local_bridge()
        latency = round((time.perf_counter() - start_time) * 1000, 2)
        if info:
            return ProviderTestResponse(
                provider="local_bridge",
                status="online",
                latency_ms=latency,
                message=f"{info['label']} online at {info['base_url']} (model: {info['model']}).",
            )
        return ProviderTestResponse(
            provider="local_bridge",
            status="offline",
            message="No OpenAI-compatible local bridge detected (checked LOCAL_BRIDGE_URL and localhost:1234/v1).",
        )

    api_key = resolve_provider_api_key(prov_id, db=active_db, user_id=user_id)

    if prov_id == "groq":
        if not api_key:
            return ProviderTestResponse(
                provider="groq",
                status="unconfigured",
                message="GROQ_API_KEY is not configured (neither BYOK nor backend/.env).",
            )
        try:
            with httpx.Client(timeout=3.0) as client:
                res = client.get(
                    "https://api.groq.com/openai/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                )
                latency = round((time.perf_counter() - start_time) * 1000, 2)
                if res.status_code == 200:
                    return ProviderTestResponse(
                        provider="groq",
                        status="online",
                        latency_ms=latency,
                        message=f"Groq LPU endpoint active. Default: {settings.GROQ_MODEL}",
                    )
                return ProviderTestResponse(
                    provider="groq",
                    status="offline",
                    message=f"Groq API returned HTTP {res.status_code}: Check API key validity.",
                )
        except Exception:
            return ProviderTestResponse(
                provider="groq",
                status="offline",
                message="Network error communicating with Groq.",
            )

    if prov_id == "gemini":
        if not api_key:
            return ProviderTestResponse(
                provider="gemini",
                status="unconfigured",
                message="GEMINI_API_KEY is not configured (neither BYOK nor backend/.env).",
            )
        try:
            with httpx.Client(timeout=3.0) as client:
                res = client.get(
                    "https://generativelanguage.googleapis.com/v1beta/models",
                    headers={"x-goog-api-key": api_key},
                )
                latency = round((time.perf_counter() - start_time) * 1000, 2)
                if res.status_code == 200:
                    return ProviderTestResponse(
                        provider="gemini",
                        status="online",
                        latency_ms=latency,
                        message="Google Gemini API reachable via /v1beta/models.",
                    )
                return ProviderTestResponse(
                    provider="gemini",
                    status="offline",
                    message=f"Gemini API returned HTTP {res.status_code}: Check API key validity.",
                )
        except Exception:
            return ProviderTestResponse(
                provider="gemini",
                status="offline",
                message="Network error communicating with Gemini.",
            )

    if prov_id == "mistral":
        if not api_key:
            return ProviderTestResponse(
                provider="mistral",
                status="unconfigured",
                message="MISTRAL_API_KEY is not configured (neither BYOK nor backend/.env).",
            )
        try:
            with httpx.Client(timeout=3.0) as client:
                res = client.get(
                    "https://api.mistral.ai/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                )
                latency = round((time.perf_counter() - start_time) * 1000, 2)
                if res.status_code == 200:
                    return ProviderTestResponse(
                        provider="mistral",
                        status="online",
                        latency_ms=latency,
                        message=f"Mistral API active. Default: {settings.MISTRAL_MODEL}",
                    )
                return ProviderTestResponse(
                    provider="mistral",
                    status="offline",
                    message=f"Mistral API returned HTTP {res.status_code}: Check API key validity.",
                )
        except Exception:
            return ProviderTestResponse(
                provider="mistral",
                status="offline",
                message="Network error communicating with Mistral.",
            )

    if prov_id == "openai":
        if not api_key:
            return ProviderTestResponse(
                provider="openai",
                status="unconfigured",
                message="OPENAI_API_KEY is not configured (neither BYOK nor backend/.env).",
            )
        return ProviderTestResponse(
            provider="openai",
            status="online",
            message="OpenAI API key configured. Ready for GPT-4o and text-embedding-3-small (live probe skipped to avoid billable calls).",
        )

    if prov_id == "anthropic":
        if not api_key:
            return ProviderTestResponse(
                provider="anthropic",
                status="unconfigured",
                message="ANTHROPIC_API_KEY is not configured (neither BYOK nor backend/.env).",
            )
        return ProviderTestResponse(
            provider="anthropic",
            status="online",
            message="Anthropic API key configured. Ready for Claude 3.5 Sonnet (live probe skipped to avoid billable calls).",
        )

    if prov_id == "openrouter":
        if not api_key:
            return ProviderTestResponse(
                provider="openrouter",
                status="unconfigured",
                message="OPENROUTER_API_KEY is not configured (neither BYOK nor backend/.env).",
            )
        try:
            with httpx.Client(timeout=3.0) as client:
                res = client.get(
                    "https://openrouter.ai/api/v1/models",
                    headers={"Authorization": f"Bearer {api_key}"},
                )
                latency = round((time.perf_counter() - start_time) * 1000, 2)
                if res.status_code == 200:
                    return ProviderTestResponse(
                        provider="openrouter",
                        status="online",
                        latency_ms=latency,
                        message=f"OpenRouter reachable. Default model: {settings.OPENROUTER_MODEL}",
                    )
                return ProviderTestResponse(
                    provider="openrouter",
                    status="offline",
                    message=f"OpenRouter returned HTTP {res.status_code}: Check API key validity.",
                )
        except Exception:
            return ProviderTestResponse(
                provider="openrouter",
                status="offline",
                message="Network error communicating with OpenRouter.",
            )

    return ProviderTestResponse(
        provider=prov_id,
        status="unconfigured",
        message=f"Unknown provider '{prov_id}' requested.",
    )
