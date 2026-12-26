# Full-Black Split Login & 3D Code-Typed Feature Showcase (Phase UI-1 rev 2)

## Layout
- **Background:** pure black (`#000000`) across the entire viewport with a `1px` vertical mint divider (`#80E6AE` at `15%` opacity) between the columns on desktop.
- **Desktop (≥ 1024px):**
  - Left column (`~62%`, `#000000`): a 3D stage with a faint dotted grid floor (`.showcase-grid-floor` with radial edge fade) and a soft radial mint glow behind a floating code editor (`560–640 px` wide).
  - Right column (`~38%`, `#000000`): sticky (`lg:sticky lg:top-0 lg:h-screen`) dark glass auth panel (`rgba(255,255,255,0.04)` fill, `1px` `rgba(255,255,255,0.08)` border, `backdrop-blur-2xl`) containing Login, Sign Up, Forgot Password, password strength meter, mint `#80E6AE` primary button (`#0B0D0F` text), and ghost secondary **Continue as Local Guest** action.
- **Mobile / Tablet (< 1024px):**
  - Single column. The auth card renders **first** (usable without scrolling), followed by all 6 chapters stacked statically with 3D tilt, floating, and typing disabled.

## Editing or Adding Chapters
All showcase content lives in [`frontend/src/components/auth/showcase/content.ts`](../frontend/src/components/auth/showcase/content.ts) inside `SHOWCASE_CHAPTERS`.

Each chapter requires:
- `id`: unique kebab-case identifier (used as the deterministic PRNG seed, anchor ID, React key, and button selector).
- `fileName`: shown in the horizontally scrollable editor tab bar (e.g., `07-new-feature.ts`).
- `title`: plain-text heading for screen readers (`sr-only` transcript) and chapter buttons.
- `description`: plain-text summary for screen readers.
- `lines`: array of TypeScript source lines typed character by character. Keep every heading, description, and bullet inside code literals or comments.

To add a chapter, append an object to `SHOWCASE_CHAPTERS`. `tokenizer.ts`, `timeline.ts`, `progress.ts`, `ChapterNav.tsx`, and `AccessibleTranscript.tsx` pick it up automatically.

## 3D Floating Editor Settings
Implemented in [`frontend/src/components/auth/showcase/FloatingEditor3D.tsx`](../frontend/src/components/auth/showcase/FloatingEditor3D.tsx):
- **Perspective & depth:** outer stage uses `perspective: 1400px`; the editor window uses `transform-style: preserve-3d` with `will-change: transform` **only** on the animated window.
- **Layered Z separation** (`EditorChrome.tsx`): title bar (`translateZ(24px)`), tab strip (`translateZ(16px)`), code surface (`translateZ(0px)`).
- **Floating oscillation:** vertical `6px` amplitude over a `6s` cycle (`.cmai-float-motion`), paired with a shadow beneath (`.cmai-float-shadow-motion`) that shrinks and fades as the window rises.
- **Mouse tilt:** rotates up to `±6°` on X and Y based on cursor position inside the stage using Framer Motion `useMotionValue` + `useSpring` (zero `setState` on `mousemove`). Smoothly resets to `0°` on mouse leave.
- **Typing-reactive glow:** mint underglow brightens while scroll-typing is active and dims when idle.

## Human-Paced Typing Timeline
Implemented in [`frontend/src/components/auth/showcase/timeline.ts`](../frontend/src/components/auth/showcase/timeline.ts):
- Deterministic per-chapter PRNG: **FNV-1a 32-bit** seed from `chapter.id` feeding **Mulberry32**. Same chapter always produces the identical rhythm.
- Keystroke weights:
  - Normal characters: `1.0` with `±15%` seeded jitter.
  - Leading indentation spaces: `0.4` per space (except the first character after `\n`).
  - Inside string literals or comments: `0.8` with `±15%` seeded jitter.
  - Immediately after `;`, `,`, `{`, or `(`: `>= 2.5` (short pause).
  - Immediately after `\n`: `>= 4.0` (thinking pause).
  - Before closing `}`: `+2.5` extra pause.
- Cumulative weights are queried with O(log n) binary search (`fractionToCharIndex`). Scrolling up reverses along the exact same timeline.
- **Cursor:** `2px` mint bar (`#80E6AE`) that stays solid while typing (`.cmai-cursor-typing`) and blinks at `530ms` step-end when idle (`.cmai-cursor-idle`).
- **Pre-tokenization:** `tokenizer.ts` pre-tokenizes every chapter **once** at module load using a lightweight local regex tokenizer (no external highlighter dependency).
- Optional typo polish is **omitted/off by default** so the displayed source at rest always matches the exact chapter text.

To tune typing feel, adjust the numeric weights in `buildChapterTimeline()` inside `timeline.ts` and re-run `npm test --prefix frontend`.

## Reduced Motion & Accessibility
- Under `prefers-reduced-motion: reduce`: no mouse tilt, no floating animation, no cursor blink, no sticky pinning. All 6 chapters render stacked and fully typed.
- The typed code container is `aria-hidden="true"`. `AccessibleTranscript.tsx` renders an `sr-only` ordered list with the exact plain-text source of every chapter in reading order.
- Chapter buttons (`01`–`06`) support click navigation plus `ArrowRight`, `ArrowLeft`, `Home`, and `End` keyboard navigation with visible focus rings on `#000000` (`focus-visible:ring-[#80E6AE]`).
- `EditorChrome.tsx` guards `scrollIntoView` so environments without it (e.g., jsdom) render cleanly without errors.

## Verified WCAG AA Contrast Ratios (Computed)
| Pair | Colors | Ratio |
|---|---|---|
| Keyword / accent on `#000000` | `#80E6AE` on `#000000` | `13.85:1` |
| Identifier / body on `#000000` | `#F1F5F9` on `#000000` | `19.17:1` |
| String on `#000000` | `#FDE68A` on `#000000` | `16.86:1` |
| Number on `#000000` | `#7DD3FC` on `#000000` | `12.60:1` |
| Comment / muted on `#000000` | `#9CA3AF` on `#000000` | `8.27:1` |
| Punctuation on `#000000` | `#CBD5E1` on `#000000` | `14.14:1` |
| Input text on `#0A0C0E` | `#F1F5F9` on `#0A0C0E` | `17.88:1` |
| Input placeholder on `#0A0C0E` | `#9CA3AF` on `#0A0C0E` | `7.72:1` |
| Primary button text on `#80E6AE` | `#0B0D0F` on `#80E6AE` | `12.84:1` |
| Code text on editor `#0B0C0E` | `#F1F5F9` on `#0B0C0E` | `17.86:1` |

## Running Tests & Build
```powershell
npm test --prefix frontend
npm run build --prefix frontend
$env:PYTHONPATH = "."; .\backend\.venv\Scripts\python.exe -m pytest backend/tests -q
```
