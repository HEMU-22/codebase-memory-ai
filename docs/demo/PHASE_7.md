# Phase 7 Demo — Local Metrics & Rates (5 min)
1. Run `pytest backend/tests/test_master_phases_2_5_7.py -k metrics -v`.
2. Query `GET http://127.0.0.1:8000/api/v1/metrics/summary` to inspect real `acceptance_rate`, `verification_pass_rate`, and `index_success_rate` (reports `"not enough data"` when `n < 5`).
3. Confirm no file contents or secrets are stored in `local_metrics_events`.
