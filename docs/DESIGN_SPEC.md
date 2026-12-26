# Locked Terminal Design Spec — Phase 3

All tokens live in `frontend/src/index.css` (`:root`). Change `--term-accent` in one place to re-theme the entire app.

- **Palette:** `#0A0A0A` base, `#111315` raised panels, `#1F2428` `1px` borders, `#E6EDF3` text (`16.76:1`), `#8A8F98` metadata (`6.09:1`), `#80E6AE` mint accent (`13.06:1`), `#FDE68A` amber (`15.90:1`), `#FCA5A5` red (`10.43:1`), `#93B4D8` info (`9.20:1`).
- **Typography:** Single monospace face (`JetBrains Mono`) with fluid `clamp()` heading scale.
- **Motifs:** `❯` / `$` prompts, `user@codebase-memory:~/route $` header, tree sidebar (`├─` / `└─`), bracketed actions & badges (`[apply]`, `[verified]`, `[partially verified]`, `[unverified]`, `[ready]`, `[no files]`), `4px` corners, `2px` mint focus rings.
- **Zero light/white surfaces:** Verified `0` matches for `#F4F4F1` across `frontend/src`.
- Full contrast tables & component mapping are recorded in `docs/TERMINAL_THEME.md`.
