from typing import List, Dict
from backend.app.rag.llm.base import BaseLLMProvider, LLMResponse


class MockLLMProvider(BaseLLMProvider):
    """Deterministic Mock LLM Provider for offline development and CI/CD test runs."""

    def __init__(self, model: str = "deterministic-code-mock-v1"):
        self.model = model

    @property
    def provider_name(self) -> str:
        return "mock"

    @property
    def is_configured(self) -> bool:
        return True

    async def generate_response(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        # Extract last user query
        user_query = ""
        for m in reversed(messages):
            if m.get("role") == "user":
                user_query = m.get("content", "")
                break

        response_content = (
            f"### Codebase Memory AI (Deterministic Offline Mode)\n\n"
            f"Based on repository AST analysis and context grounding for: '{user_query}'\n\n"
            f"1. **Architecture Structure**: Verified AST symbols across parsed modules.\n"
            f"2. **Citations**: Citations and chunk references are deterministically mapped.\n"
            f"3. **AI Provider Notice**: To switch to live cloud reasoning, configure Google Gemini, Groq, or OpenAI in Settings."
        )

        return LLMResponse(
            content=response_content,
            model_name=self.model,
            provider="mock",
            tokens_used=120,
            finish_reason="stop",
        )
