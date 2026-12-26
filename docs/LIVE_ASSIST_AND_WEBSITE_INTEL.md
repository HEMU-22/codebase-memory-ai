# Live Assist, Trust Layer & Website Intelligence

This document summarizes Phases 0–7 implemented on top of **Codebase Memory AI**.

## Phase Summary
| Phase | Feature | Key Files |
|---|---|---|
| **0** | Upload endpoint alignment (`POST /api/v1/upload/{project_id}`, field `files`) | `frontend/src/services/api.ts` |
| **1** | Model-Independent AI Gateway (BYOK Fernet vault, capability routing, fallback chain, Mistral & Local Bridge) | `backend/app/core/key_store.py`, `backend/app/rag/llm/gateway.py`, `backend/app/rag/llm/capabilities.py`, `backend/app/rag/llm/mistral.py`, `backend/app/rag/llm/local_bridge.py`, `backend/app/api/v1/endpoints/ai_providers.py`, `SettingsScreen.tsx` |
| **2** | Live Assist ("Stuck Detection" side panel): 5–10s idle trigger, context hash dedup, 30s per-file rate limit, daily budget, AST symbols, intent classifier, hash-guarded Apply, Undo, Snooze | `backend/app/models/entities/assist_proposal.py`, `backend/app/services/live_assist_service.py`, `backend/app/api/v1/endpoints/live_assist.py`, `frontend/src/components/live_assist/LiveAssistPanel.tsx` |
| **3** | Trust & Verification Layer: isolated temp copy checks, Python AST + Tree-sitter syntax + `StaticBugAnalyzer` + whitelisted external commands (`pytest`, `ruff`, `tsc`, `npm run build`), `Verified` / `Partially verified` / `Unverified` with command evidence | `backend/app/services/verification_engine.py` |
| **4** | Website Intelligence Browser Extension (Manifest V3): `activeTab` + `scripting` only, strips cookies/tokens/input values, excludes selectors, warns on password inputs, exports or POSTs Design Spec JSON v1.0 | `browser-extension/`, `backend/app/models/entities/design_spec.py`, `backend/app/api/v1/endpoints/website_intel.py` |
| **5** | Four Intelligence Modes: **Learn** (no code), **Improve** (WCAG contrast, font-size & motion measurements), **Transform** (custom CSS tokens + verified code), **Recreate** (original structural TSX) | `backend/app/services/website_intel_service.py`, `frontend/src/components/website_intel/WebsiteIntelScreen.tsx` |
| **6** | Project-Aware Recreation: scans project AST/files for design system & reusable components (e.g., `Button`), flags name/dependency conflicts, isolated sandboxed responsive preview (Desktop/Tablet/Mobile), approval gate (`rename` / `replace`), 1-click rollback | `backend/app/services/website_intel_service.py`, `WebsiteIntelScreen.tsx` |
| **7** | Low-Interruption Notification Rules & Focus Mode: Tier 1 silent badge count, Tier 2 auto-dismissing toast (`ToastContext`), Tier 3 modal only for destructive/multi-file/conflict confirmations, Focus Mode (`off` / `30m` / `1h` / `indefinite`) | `frontend/src/context/ToastContext.tsx`, `SettingsScreen.tsx`, `LiveAssistPanel.tsx`, `App.tsx` |

## Honest Known Limitations
- **Cross-origin stylesheets:** Browsers block reading `cssRules` on third-party stylesheets without CORS; both the extension and `Improve`/`Learn` modes report the exact inaccessible count honestly.
- **No automated tests in scratch buffer:** When `run_external_tools` is false or no tests cover a proposed file, the Trust Layer labels it **`Partially verified`** rather than `Verified`.
- **Live external providers:** Ollama and LM Studio/local bridge are optional and report `offline` when not running locally; OpenAI/Anthropic probes avoid billable generation requests.
- **Browser extension:** Must be loaded unpacked from `browser-extension/` in Chrome/Edge (`chrome://extensions` → Developer mode → Load unpacked).
- **License boundary:** Generated components use original code inspired by structural layout/tokens only—no proprietary source code, logos, copyrighted text, or third-party assets are copied.
