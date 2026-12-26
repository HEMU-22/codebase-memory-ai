# Privacy Notice — Codebase Memory AI

*Draft for public launch (Phase H.5).*

## What We Store
- Account profile (ID, email, display name) when authentication is configured.
- Uploaded repository source files and extracted AST symbols/relationships in your isolated workspace.
- Optional bring-your-own API keys encrypted at rest with Fernet (never logged, never returned to the browser).
- Aggregate local usage metrics (event type, language, provider, latency, verification status) — **never** source code contents or API keys.

## External AI Providers
When you enable external AI assistance or shared free-tier AI, only the redacted context you confirm in **Context Preview** may be sent to:
- Google Gemini
- Groq
- Cloudflare Workers AI
Secrets matching common token patterns (`sk-`, `gsk_`, `ghp_`, `AIza`, `AKIA`, private keys) are redacted prior to sending.

## Quotas & Account Deletion
- Shared free-tier AI is subject to daily per-user and global request caps.
- Deleting your account removes your projects, uploaded files, working copies, stored encrypted keys, and usage rows.
