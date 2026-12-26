# AI Integration Plan & Multi-Provider Architecture

**Project:** Codebase Memory AI  
**Author:** AI Engineering & Architecture Team  
**Date:** November 2026  
**Scope:** Architecture roadmap for multi-provider LLM support, local offline inference, dynamic provider selection, connection health diagnostics, and production rollout.

---

## 1. Architecture Overview

Codebase Memory AI decouples model inference from codebase indexing. The application is designed to function seamlessly across three operational modes:

```
+-----------------------------------------------------------------------------------+
|                            Codebase Memory AI Platform                            |
+-----------------------------------------------------------------------------------+
                                         |
               +-------------------------+-------------------------+
               |                                                   |
       [Cloud Providers]                                   [Local / Offline]
       - Google Gemini (Flash 1.5/2.0)                     - Ollama (Qwen2.5-Coder, DeepSeek)
       - Groq (Llama 3.3 70B, Whisper)                     - Local Sentence-Transformers
       - OpenRouter (Free models)                          - Deterministic Mock Provider (Tests)
       - OpenAI (GPT-4o, Embeddings)                       - Web Speech API (Browser Native TTS)
       - Anthropic (Claude 3.5 Sonnet)
```

---

## 2. Recommended Providers by Feature

| Feature | Primary Recommendation | Secondary / Local Fallback | Key Selection Rationale |
| :--- | :--- | :--- | :--- |
| **Interactive Code Chat** | **Groq** (`llama-3.3-70b-versatile`) | **Ollama** (`qwen2.5-coder:7b`) | Groq delivers ~300+ tokens/sec on free tier; Ollama offers 100% private offline pair-programming. |
| **Deep Architecture Explanation** | **Gemini 1.5/2.0 Flash** | **Claude 3.5 Sonnet** (Paid) | Gemini provides a generous free tier (1,500 RPD, 1M TPM) with up to 1M context window for large files. |
| **Fast Semantic Code Search** | **Postgres pgvector** + **OpenAI** `text-embedding-3-small` | **Deterministic Mock** / Local Sentence-Transformers | pgvector delivers microsecond vector search; Mock provider runs offline with zero setup. |
| **Code Bug & Security Scan** | **Tree-sitter AST Rules** + **Groq Llama 3.3** | **Tree-sitter Deterministic Rule Engine** | 100% deterministic pattern matching first, enriched with AI explanations. |
| **Voice Query & Dictation** | **Groq Whisper Large V3** (Cloud Free) | **Browser Web Speech API** | Groq handles audio files up to 25MB free; Web Speech runs client-side with zero latency. |
| **Spoken Code Explanations** | **Browser Web Speech API** (`window.speechSynthesis`) | **Kokoro TTS / ElevenLabs** | Built directly into modern browsers with zero API keys or external billing. |

---

## 3. Implementation Plan & Deliverables

### Phase 1: Backend Provider Expansion
1. **Groq LLM Provider (`backend/app/rag/llm/groq.py`):**
   * Implement `GroqLLMProvider` targeting `https://api.groq.com/openai/v1/chat/completions`.
   * Support `llama-3.3-70b-versatile` and `llama-3.1-8b-instant`.
2. **Ollama Local LLM Provider (`backend/app/rag/llm/ollama.py`):**
   * Implement `OllamaLLMProvider` targeting local host `http://localhost:11434/api/chat`.
   * Automatically detect running local models (`qwen2.5-coder`, `deepseek-r1`, `llama3.2`, etc.).
3. **OpenRouter Provider (`backend/app/rag/llm/openrouter.py`):**
   * Support routing to top free models (`meta-llama/llama-3.3-70b-instruct:free`).
4. **Enhanced Factory (`backend/app/rag/llm/factory.py`):**
   * Allow dynamic provider resolution with clean fallback when credentials are absent.
5. **Provider Health & Diagnostics Endpoint (`GET /api/v1/ai/providers`):**
   * Return real-time configuration status, active model, connection ping test, and setup links for all supported providers.

### Phase 2: Frontend Dynamic Provider Configuration
1. **Settings / Provider Management UI:**
   * Display card for each provider (Gemini, Groq, Ollama, OpenRouter, OpenAI, Anthropic, Mock).
   * Live badge: `Configured & Ready`, `Offline / Local Detected`, or `Key Required`.
   * Quick action to test latency / connection.
2. **AI Chat & Assistant Screen Integration:**
   * Allow switching LLM provider directly from the chat header or settings drawer.

### Phase 3: Security & Verification
1. Verify all 33 backend tests pass without regression.
2. Verify production frontend build succeeds with zero errors.
3. Keep all credentials strictly in `.env`.
