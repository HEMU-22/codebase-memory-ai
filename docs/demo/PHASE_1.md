# Phase 1 Demo — Full Route Audit (5 min)
1. Start backend & frontend and open `http://127.0.0.1:5173/`.
2. Click through each sidebar group (`workspace/`, `intelligence/`, `assist/`, `system/`).
3. Confirm every route loads with no blank screen (protected by `ErrorBoundary`) and `0` console errors.
4. Confirm empty projects show honest empty states with no fake numbers.
5. Run automated check: `pytest backend/tests/test_qa_full_coverage.py -q`.
