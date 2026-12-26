# AI Provider Research Report: Free-Tier, Commercial & Self-Hosted Solutions

**Project:** Codebase Memory AI  
**Author:** AI Engineering & Architecture Team  
**Date:** November 2026  
**Scope:** Comprehensive investigation of cloud AI providers, free-tier quotas, code embedding models, speech processing APIs, and self-hosted open-source alternatives.

---

## Executive Summary

To deliver enterprise-grade codebase intelligence while offering accessible development and zero mandatory operating costs, Codebase Memory AI supports a multi-tier hybrid architecture:
1. **Free-Tier Cloud Providers** (Google Gemini, Groq, OpenRouter) for rapid zero-cost prototyping and cloud inference.
2. **Local & Self-Hosted Providers** (Ollama, vLLM, local Sentence-Transformers) for 100% offline air-gapped security, zero egress fees, and developer privacy.
3. **Commercial Cloud Providers** (OpenAI, Anthropic Claude) for high-end reasoning and enterprise production deployments.
4. **Deterministic Fallbacks** (Mock providers with SHA-256 seeding) for automated regression testing and offline CI/CD pipelines.

---

## 1. Cloud AI Provider Catalog & Detailed Analysis

### 1.1 Google Gemini (Google AI Studio)
* **Official Website:** [https://ai.google.dev/](https://ai.google.dev/)
* **API Documentation:** [https://ai.google.dev/docs](https://ai.google.dev/docs)
* **Free-Tier Availability:** **Yes — Highly Generous.** Google provides free API keys via Google AI Studio with no credit card required for developer prototyping.
* **Usage Limits (Free Tier):**
  * **Gemini 2.0 Flash / 1.5 Flash:** 15 Requests Per Minute (RPM), 1,000,000 Tokens Per Minute (TPM), 1,500 Requests Per Day (RPD).
  * **Gemini 1.5 Pro:** 2 Requests Per Minute (RPM), 32,000 Tokens Per Minute (TPM), 50 Requests Per Day (RPD).
  * *Note:* Data submitted via the free tier may be used by Google for product improvements. For commercial privacy, paid Pay-as-you-go Tier 1 is recommended.
* **Pricing (Paid Tier):**
  * Gemini 1.5 Flash: $0.075 / 1M input tokens, $0.30 / 1M output tokens (under 128k prompt).
  * Gemini 2.0 Flash: Similar aggressive low-cost tier.
* **Model Availability:** `gemini-2.0-flash`, `gemini-1.5-flash`, `gemini-1.5-pro`, `text-embedding-004`.
* **API Key Creation Instructions:**
  1. Visit [Google AI Studio](https://aistudio.google.com/).
  2. Sign in with a standard Google account.
  3. Click **"Get API key"** in the sidebar.
  4. Select or create a Google Cloud Project and generate the key.
  5. Add to backend environment: `GEMINI_API_KEY="AIzaSy..."`.

---

### 1.2 Groq (LPU Inference Engine)
* **Official Website:** [https://groq.com/](https://groq.com/)
* **API Documentation:** [https://console.groq.com/docs/quickstart](https://console.groq.com/docs/quickstart)
* **Free-Tier Availability:** **Yes.** Groq provides free developer access powered by their custom Language Processing Unit (LPU) architecture, yielding ultra-low latency (300–800 tokens/sec).
* **Usage Limits (Free Tier):**
  * **Llama 3.3 70B Versatile:** 30 RPM, 1,000 RPD, ~12,000 TPM.
  * **Llama 3.1 8B Instant:** 30 RPM, 14,400 RPD, ~6,000 TPM.
  * **Mixtral 8x7B:** 30 RPM, 14,400 RPD, ~5,000 TPM.
  * **Whisper Large V3 (Audio):** 2,000 RPD, 25 MB max file upload size.
* **Pricing (Paid Developer Tier):** Pay-as-you-go: Llama 3.3 70B ($0.59 / 1M input tokens, $0.79 / 1M output tokens); Llama 3.1 8B ($0.05 / 1M input tokens, $0.08 / 1M output tokens).
* **Model Availability:** `llama-3.3-70b-versatile`, `llama-3.1-8b-instant`, `mixtral-8x7b-32768`, `whisper-large-v3`, `whisper-large-v3-turbo`.
* **API Key Creation Instructions:**
  1. Go to [Groq Console](https://console.groq.com/).
  2. Create an account via GitHub or Google SSO.
  3. Navigate to **API Keys** and click **"Create API Key"**.
  4. Save the key as `GROQ_API_KEY="gsk_..."` in your environment.

---

### 1.3 OpenRouter
* **Official Website:** [https://openrouter.ai/](https://openrouter.ai/)
* **API Documentation:** [https://openrouter.ai/docs](https://openrouter.ai/docs)
* **Free-Tier Availability:** **Yes.** OpenRouter routes to hundreds of open and proprietary models and offers dedicated free variants with the `:free` suffix.
* **Usage Limits (Free Models):**
  * **Standard Free Account:** 20 RPM, 50 requests per day across all `:free` models.
  * **Supporter Tier ($10 lifetime purchase):** Increases to 20 RPM and 1,000 requests per day.
* **Pricing:** Pay-as-you-go per model with no subscription fee.
* **Model Availability:** `meta-llama/llama-3.3-70b-instruct:free`, `deepseek/deepseek-r1:free`, `google/gemini-2.0-flash-exp:free`, `mistralai/mistral-7b-instruct:free`.
* **API Key Creation Instructions:**
  1. Visit [OpenRouter](https://openrouter.ai/).
  2. Sign in with GitHub or Google.
  3. Navigate to **Keys** and click **"Create Key"**.
  4. Save as `OPENROUTER_API_KEY="sk-or-v1-..."`.

---

### 1.4 Mistral AI (La Plateforme)
* **Official Website:** [https://mistral.ai/](https://mistral.ai/)
* **API Documentation:** [https://docs.mistral.ai/](https://docs.mistral.ai/)
* **Free-Tier Availability:** **Yes (Experimentation Tier).** Allows free experimentation without entering a credit card.
* **Usage Limits (Free Mode):** 1 Request Per Second (RPS), approximately 30 RPM, designed for testing and development.
* **Pricing (Usage Tier):** Codestral ($0.20 / 1M input, $0.60 / 1M output); Mistral Small ($0.20 / 1M input, $0.60 / 1M output).
* **Model Availability:** `codestral-latest` (128k context, Fill-in-the-Middle FIM support), `mistral-large-latest`, `mistral-embed`.
* **API Key Creation Instructions:**
  1. Go to [console.mistral.ai](https://console.mistral.ai/).
  2. Register and verify your email.
  3. Navigate to **API Keys** and generate a new key.
  4. Save as `MISTRAL_API_KEY="...`.

---

### 1.5 Hugging Face (Inference Providers & Hub)
* **Official Website:** [https://huggingface.co/](https://huggingface.co/)
* **API Documentation:** [https://huggingface.co/docs/api-inference](https://huggingface.co/docs/api-inference)
* **Free-Tier Status:** Hugging Face transitioned the legacy serverless inference API into managed Inference Providers. Free accounts have limited trial credits; PRO accounts ($9/mo) include monthly inference credits.
* **Self-Hosted / Local Usage:** **100% Free & Open-Source.** All weights and tokenizers can be downloaded locally and run using `transformers` or `sentence-transformers` under Apache 2.0 / MIT licenses.
* **Top Models for Code:**
  * `jinaai/jina-embeddings-v2-base-code` (8,192 token context, 161M params, Apache 2.0).
  * `BAAI/bge-m3` (8,192 context, Dense + Lexical Sparse + Multi-vector, MIT).
  * `sentence-transformers/all-MiniLM-L6-v2` (384d, ultra-lightweight CPU embedding).

---

### 1.6 Commercial Providers (OpenAI & Anthropic)
* **OpenAI:**
  * Endpoint: `https://api.openai.com/v1/chat/completions`
  * Models: `gpt-4o`, `gpt-4o-mini`, `text-embedding-3-small` (1536d), `text-embedding-3-large` (3072d).
  * Pricing: $0.150 / 1M input, $0.600 / 1M output (`gpt-4o-mini`); $0.020 / 1M tokens (`text-embedding-3-small`).
  * Free Tier: $5 initial credit for newly registered accounts with phone verification (expires in 3 months).
* **Anthropic:**
  * Endpoint: `https://api.anthropic.com/v1/messages`
  * Models: `claude-3-5-sonnet-20241022`, `claude-3-5-haiku-20241022`.
  * Pricing: $3.00 / 1M input, $15.00 / 1M output (Sonnet); $0.80 / 1M input, $4.00 / 1M output (Haiku).
  * Free Tier: $5 credit upon initial business evaluation.

---

## 2. Self-Hosted & Local AI Alternatives

| Solution | Type | License | Hardware Requirement | Ideal Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **Ollama** | Local LLM Runner | MIT | 8GB–32GB RAM / GPU | 100% private offline pair-programming (Qwen2.5-Coder, DeepSeek-R1-Distill, Llama 3.2) |
| **vLLM** | High-throughput Engine | Apache-2.0 | NVIDIA GPU with VRAM | Production self-hosted enterprise cluster serving 100+ concurrent developers |
| **Sentence-Transformers** | Local Vector Embeddings | Apache-2.0 | Standard CPU | Embedding source code chunks into pgvector without external network access |
| **LocalAI** | Drop-in OpenAI API Clone | MIT | CPU or GPU | Drop-in replacement for OpenAI endpoints running entirely on private infrastructure |

---

## 3. Speech-to-Text & Text-to-Speech Analysis

### 3.1 Speech-to-Text (STT)
1. **Groq Whisper API (Cloud Free Tier):**
   * Powered by `whisper-large-v3` and `whisper-large-v3-turbo`.
   * Limit: 2,000 requests/day, max 25MB file upload.
   * Latency: Sub-second audio transcription.
   * Cost: Free tier available, $0.03/hour on paid tier.
2. **OpenAI Whisper (Cloud):**
   * Standard endpoint: `/v1/audio/transcriptions`.
   * Cost: $0.006 / minute.
3. **Faster-Whisper / Whisper.cpp (Local Self-Hosted):**
   * MIT / Apache-2.0 licensed C++/Python implementations.
   * Runs locally on developer workstation CPU with INT8 quantization. Zero network transmission.

### 3.2 Text-to-Speech (TTS)
1. **Web Speech API (`window.speechSynthesis`):**
   * **Free & Native:** Built directly into modern browsers (Chrome, Edge, Firefox, Safari).
   * Zero backend bandwidth, zero API keys, zero latency overhead.
   * Perfect fit for inline audible code explanations and interactive voice pair-programming.
2. **Kokoro TTS (Open Source):**
   * Apache-2.0 weight model with 82M parameters.
   * Produces natural, high-fidelity speech at 10x real-time speed on CPU.
3. **ElevenLabs (Commercial):**
   * Free tier: 10,000 characters/month.

---

## 4. Vector Database Comparison

| Vector Database | Hosting Mode | Index Types | Codebase Memory AI Alignment |
| :--- | :--- | :--- | :--- |
| **PostgreSQL + pgvector** | Self-hosted or Cloud (Neon, Supabase) | HNSW, IVFFlat, Exact Cosine/L2 | **Primary & Recommended Engine:** Already integrated! Allows transactional consistency between relational project metadata and vector embeddings in a single database. |
| **SQLite + Float Array (Current Fallback)** | Local Embedded | Brute-force Exact Cosine | **Zero-Config Default:** Shipped with the project for instant development without Docker or Postgres installation. |
| **Qdrant** | Self-hosted (Docker) or Cloud Free Tier (1GB) | HNSW, Payload Filtering | Excellent alternative for dedicated billion-scale vector clusters with rich payload filtering. |
| **Chroma** | Embedded / Docker | HNSW | Simple Python embedded DB; lightweight but less scalable than Postgres pgvector for relational joins. |

---

## 5. Security & Credential Compliance

1. **Zero Hardcoded Secrets:** No API keys are committed to Git. All credentials reside exclusively in `.env` or system environment variables.
2. **Explicit User Consent:** Under `REQUIRE_EXTERNAL_AI_CONSENT=True`, code snippets are never transmitted to third-party cloud APIs (OpenAI, Gemini, Groq) without user confirmation.
3. **Deterministic Mock Fallback:** When no cloud keys are configured, the application falls back gracefully to deterministic AST intelligence and mock embeddings, ensuring zero runtime crashes.
