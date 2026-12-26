# Design Reference & Asset Inventory Audit

**Project:** Codebase Memory AI  
**Author:** 3D Motion, Creative UI & Product Design Team  
**Date:** November 2026  
**Scope:** Detailed inventory of all user-supplied media files, videos, design mockups, color systems, and interaction models.

---

## 1. Visual Reference Inventory

| # | Asset Identifier | Screen / Domain | Visual Style & Theme | Core Interaction & Features to Preserve |
| :- | :--- | :--- | :--- | :--- |
| **1** | `media_1796062310368_9da3d70a.mp4` | **Login & Signup** | 3D Stylized Anime Chibi Boy (Red Cap, Glasses, Dark Outfit, Sneakers) | Smooth continuous walk cycle entering from left; seamless dark blend; right-side glassmorphism auth card; zero Instagram overlays. |
| **2** | `media_1796062291090_759e0ab9.jpg` | **Dashboard & Health Monitor** | Aegis AI SOC Grid: Dark Glass Cards (`#0D1929`), Cyan/Teal Accents | **Incident Health Score** semi-circular arc gauge (90/100 Excellent); Incident Volume Trend chart; Network Topology node graph. |
| **3** | `media_1796062291090_fbfa6a91.jpg` | **Pricing & Tiers** | 3-Card Glassmorphism Tier Layout | Starter ($0), Professional ($49 with glowing cyan border & "Popular" badge), Enterprise (Custom). |
| **4** | `media_1796062291090_bdffbd93.jpg` | **AI Bug & Architecture Analysis** | Neural Synaptic Chord Diagram, Cybernetic Security Analyst | Circular chord diagram connecting symbols/files; tabs for Root Cause Analysis, Threat Classification, Attack Attribution, MITRE Mapping. |
| **5** | `media_1796062291090_c680a2a5.jpg` | **Feature Highlights** | 3-Pillar Feature Layout with Glowing Holographic Orbs | Pillar 1: Detect Threats (cyan shield orb); Pillar 2: Investigate Incidents; Pillar 3: Respond & Secure. |
| **6** | `media_1796062291093_58406234.jpg` | **AI Chat Interface** | Clean Reimagined ChatGPT Layout | Chronological Chat History sidebar (Today, Yesterday); prompt suggestion chips; elegant typography. |
| **7** | `media_1796062291094_80271484.jpg` | **Advanced AI Chat** | Cinematic Dark Chat Workspace (`#080F1C`) | Model header ("ChatGPT 5" / "Codebase AI v2.4"), **"Think Longer" (Deep Reasoning)** toggle, Documents attachment drawer, **Daily Credits Tracker** (20/100 Credits). |
| **8** | `media_1796062291096_34322306.jpg` | **Dashboard Hero & Code Graph** | Cybernetic SOC with 3D Holographic Wireframe Globe | 3D rotating globe showing global threat sources; Threat Activity timeline; Attack Volume Trend; Threat Radar (983 Active Sources). |
| **9** | `media_1796062291097_d7e5907d.jpg` | **Dashboard Atmosphere** | Dark Studio Lighting with Overhead Spotlights | Subtle ambient cone lighting from top left and right corners illuminating the workspace. |
| **10**| `media_1796062291098_0bc84e8d.jpg` | **Design System Tokens** | Palette & Typography Specs | Deep blacks, vibrant electric blues, warm amber highlights, soft neutral text. |
| **11**| `media_1796062291100_05e14782.jpg` | **AI Chat Sidebar & Upgrade** | Full-height Sidebar Navigation | "Upgrade to PRO" glass card at bottom of drawer; Pinned/Shared documents tabs; token balance progress bar. |
| **12**| `media_1796062291125_3de1a86e.jpg` | **Mobile Responsive Experience** | Kiro.ai Mobile Dark Glassmorphism | Rounded cards (24px), glowing lime progress bars (50%), avatar stack, task recommendations with checkmarks. |

---

## 2. Design System Tokens & Brand Standards

### 2.1 Palette Specifications
* **Backgrounds:**
  * Base: `#050B14` (Deep Space Dark)
  * Sidebar: `#080F1C` (Midnight Cyber Navy)
  * Surface Cards: `#0D1929` (Translucent Charcoal Glass)
  * Inset Fields: `#060D1A` (Deep Inset)
* **Accents:**
  * Cyan / Electric Teal: `#00D9F5` (Primary Intelligence Glow)
  * Emerald / Success: `#00E89A` (AST Determinism & Verified Fixes)
  * Neon Blue: `#268BFF` (Links & Active Focus)
  * Controlled Amber / Warning: `#FFB547` (Moderate Severity & Warnings)
  * Orange / Crimson Alert: `#FF4B4B` (Critical Security & Regressions)
  * Purple / Neural: `#A855F7` (AI Memory & Chord Relationships)
* **Typography:**
  * Primary: `'Outfit', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
  * Code & Monospace: `'JetBrains Mono', 'Fira Code', 'Courier New', monospace`

### 2.2 Glassmorphism & Depth Rules
* **Border:** `1px solid rgba(0, 217, 245, 0.12)` or `1px solid rgba(255, 255, 255, 0.08)`.
* **Backdrop Blur:** `backdrop-blur-xl` (16px to 24px blur).
* **Lighting:** Radial ambient glows positioned in card corners (`blur-3xl`, opacity 0.08 to 0.15).

---

## 3. Screen-by-Screen Implementation Mapping

1. **Login & Signup:** Implement the 3D anime boy walking animation seamlessly integrated into a `#000000` to `#050B14` stage. Right-side glass card handles real authentication with full validation.
2. **Main Dashboard:** Incorporate the holographic cybernetic globe, the 90/100 arc health score gauge (from Reference 2 & 8), real project list, AST symbol counts, and live RAG assistant launcher.
3. **AI Chat Screen:** Infuse with the chat history sidebar, "Think Longer" reasoning mode, daily credits balance indicator, document attachments drawer, and glowing animated AI orb (References 6, 7, 10).
4. **Bug Detection Screen:** Adopt the cybersecurity SOC layout (References 2, 4) with severity cards, AST issue inspector, suggested patch diff viewer, and interactive approval workflow.
5. **Code Graph & Project X-Ray:** Complement standard React Flow with the circular synaptic chord diagram (Reference 4) visualizing interconnected function calls and import trees.
6. **AI Voice Assistant:** Cinematic dark stage featuring an animated particle orb responsive to speech states (Idle, Listening, Thinking, Speaking) with real speech recognition and synthesis.
