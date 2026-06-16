## 2026-06-10T02:41:59Z
Fix the import bug in unit tests and align the validation error responses (returning 400 Bad Request instead of 422 Unprocessable Entity for invalid active scan inputs) to make sure unit tests and E2E tests pass 100% against the production backend.

MANDATORY INTEGRITY WARNING:
> DO NOT CHEAT. All implementations must be genuine. DO NOT
> hardcode test results, create dummy/facade implementations, or
> circumvent the intended task. A Forensic Auditor will independently
> verify your work. Integrity violations WILL be detected and your
> work WILL be rejected.

Your tasks:
1. Fix the broken import in `backend/tests/test_stress.py`:
   - Change `from app.database import SessionLocal, Base, engine, TestingSessionLocal` to import `TestingSessionLocal` from `tests.conftest` or `.conftest` instead.
2. In `backend/app/schemas.py`, update `ScanCreate` validation:
   - For `profile`, check if value is in `{"quick", "full", "targeted"}`. If not, raise `ValueError("Invalid scan profile")`.
   - For `target`, check if it is empty (after strip), if so raise `ValueError("Target is required")`.
   - Check if length > 256, if so raise `ValueError("Input string exceeds maximum allowed length")`.
   - Check if regex matches `r"^[a-zA-Z0-9\.\-\/:]+$"`. If not, raise `ValueError("Invalid IP address format")`.
   - Perform IP / target format check: if it is a dotted string (like `999.999.999.999` or `abc.def.ghi.jkl`), check if it's a valid IP address, valid CIDR range, or a resolvable host. If not, raise `ValueError("Invalid IP address format")`.
3. In `backend/app/main.py`, add a custom exception handler for `RequestValidationError` from `fastapi.exceptions`.
   - The exception handler should retrieve the first error msg, remove the Pydantic "Value error, " prefix if present, and return a `JSONResponse` with `status_code=400` and `content={"detail": message}`.
4. Modify backend unit tests in `backend/tests/test_scans.py` and `backend/tests/test_stress.py` that expect `422` for invalid target/profile to now expect `400` (since validation now returns `400 Bad Request`).
5. Run the backend unit tests using `pytest backend/tests/` to verify all scanner and analyzer tests pass.
6. Start the production FastAPI server (`uvicorn app.main:app --host 127.0.0.1 --port 8000` from `backend/`) and run the E2E tests:
   - `pytest tests_e2e/test_active_scan.py tests_e2e/test_passive_pcap.py tests_e2e/test_live_capture.py`
   Ensure all of them pass 100% successfully.
7. Write your completion report to `/home/sarthak/Documents/netagent/.agents/worker_m1_fix/handoff.md`.

Let me know once completed and verified.
