from typing import Dict, Literal
from pydantic import BaseModel, Field


CostTier = Literal["free", "free_tier", "paid", "local"]


class ProviderCapabilities(BaseModel):
    """Structured capability metadata used by AIGateway for task-aware routing."""

    supports_streaming: bool = Field(default=False)
    max_context_tokens: int = Field(default=8192)
    supports_json_mode: bool = Field(default=False)
    supports_code: bool = Field(default=True)
    supports_code_completion: bool = Field(default=True)
    cost_tier: CostTier = Field(default="paid")
    requires_api_key: bool = Field(default=True)
    is_local_bridge: bool = Field(default=False)


PROVIDER_CAPABILITIES: Dict[str, ProviderCapabilities] = {
    "openai": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=128000,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="paid",
        requires_api_key=True,
    ),
    "anthropic": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=200000,
        supports_json_mode=False,
        supports_code=True,
        cost_tier="paid",
        requires_api_key=True,
    ),
    "gemini": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=1000000,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="free_tier",
        requires_api_key=True,
    ),
    "groq": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=131072,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="free_tier",
        requires_api_key=True,
    ),
    "openrouter": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=128000,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="free_tier",
        requires_api_key=True,
    ),
    "mistral": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=256000,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="free_tier",
        requires_api_key=True,
    ),
    "ollama": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=32768,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="local",
        requires_api_key=False,
    ),
    "local_bridge": ProviderCapabilities(
        supports_streaming=True,
        max_context_tokens=32768,
        supports_json_mode=True,
        supports_code=True,
        cost_tier="local",
        requires_api_key=False,
        is_local_bridge=True,
    ),
    "mock": ProviderCapabilities(
        supports_streaming=False,
        max_context_tokens=8192,
        supports_json_mode=False,
        supports_code=True,
        cost_tier="free",
        requires_api_key=False,
    ),
}


def get_capabilities(provider_id: str) -> ProviderCapabilities:
    return PROVIDER_CAPABILITIES.get(
        provider_id.lower().strip(),
        ProviderCapabilities(),
    )
