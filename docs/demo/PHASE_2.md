# Phase 2 Demo — Security Baseline (5 min)
1. Run `pytest backend/tests/test_master_phases_2_5_7.py -k secret -q` — confirms production refuses default `SECRET_KEY`.
2. Open `system/ → settings` and verify saved API keys show only configured status (never the secret value).
3. Open `workspace/ → upload-index` and confirm `.env` files and Zip-Slip archives are blocked.
4. Review `docs/SECURITY.md`.
