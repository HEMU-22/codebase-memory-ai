# Phase 5 Demo — Git-Based Output & Patch Export (5 min)
1. Run `pytest backend/tests/test_master_phases_2_5_7.py -k git_branch -v`.
2. Verify approved patches commit cleanly to a new branch (`ai/theme-update`) and secrets block export (`secret_detected`).
3. In `assist/ → code-workspace`, click `[save to local]` → `[download zip]` to export `CHANGES.md`, `changes.patch`, `VERIFICATION.md`, and `NEW_DEPENDENCIES.md`.
