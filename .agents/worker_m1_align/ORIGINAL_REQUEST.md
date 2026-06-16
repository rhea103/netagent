## 2026-06-10T02:59:27Z

Align the Scan detail schemas and unit tests so that the active scan E2E tests and unit tests both pass 100% against the production backend.

MANDATORY INTEGRITY WARNING:
> DO NOT CHEAT. All implementations must be genuine. DO NOT
> hardcode test results, create dummy/facade implementations, or
> circumvent the intended task. A Forensic Auditor will independently
> verify your work. Integrity violations WILL be detected and your
> work WILL be rejected.

Your tasks:
1. In `backend/app/schemas.py`:
   - Change `vulnerabilities` in `ScanResultResponse` to `Optional[List[str]] = None`.
   - Add a `@field_validator("vulnerabilities", mode="before")` to `ScanResultResponse` to deserialize `vulnerabilities` as a list of strings:
     - If it is `None`, return `[]`.
     - If it is already a list, return it.
     - If it is a string, strip it and split it using `" | "` as a delimiter, returning a list of strings (e.g. `"CVE-2021-41773 | CVE-2024-XXXX"` becomes `["CVE-2021-41773", "CVE-2024-XXXX"]`).
   - Define a `ScanResultsWrapper` schema:
     ```python
     class ScanResultsWrapper(BaseModel):
         ports: List[ScanResultResponse] = []
         class Config:
             from_attributes = True
     ```
   - In `ScanDetailResponse`, change `results` from `List[ScanResultResponse] = []` to `Optional[ScanResultsWrapper] = None`.
   - Add a `@model_validator(mode="before")` to `ScanDetailResponse` to wrap results under `"ports"`:
     - If the object has a `results` attribute that is a list, or if it is a dictionary with a `"results"` key that is a list, map it to `{"ports": results}` and return the dictionary representation.
2. In `backend/tests/test_scans.py`:
   - In `test_get_scan_details_success`, update the assertions on `data["results"]` to use `data["results"]["ports"]` instead, e.g. `assert len(data["results"]["ports"]) == 1` and `assert data["results"]["ports"][0]["port"] == 443`.
3. Verify your work:
   - Run backend unit tests (`pytest backend/tests/`). Make sure 100% of unit tests pass.
   - Start the FastAPI backend on port 8000 and run the E2E tests:
     `pytest tests_e2e/test_active_scan.py tests_e2e/test_passive_pcap.py tests_e2e/test_live_capture.py`
     Make sure 100% of these tests pass against the production backend.
4. Write your completion report to `/home/sarthak/Documents/netagent/.agents/worker_m1_align/handoff.md`.

Let me know once done and verified.
