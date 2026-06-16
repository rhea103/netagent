## 2026-06-10T02:30:53Z

Implement the Passive Traffic Analysis Engine (Milestone 2) in the backend. 

MANDATORY INTEGRITY WARNING:
> DO NOT CHEAT. All implementations must be genuine. DO NOT
> hardcode test results, create dummy/facade implementations, or
> circumvent the intended task. A Forensic Auditor will independently
> verify your work. Integrity violations WILL be detected and your
> work WILL be rejected.

Refer to the design and findings in `/home/sarthak/Documents/netagent/.agents/explorer_m2/analysis.md` and `/home/sarthak/Documents/netagent/.agents/explorer_m2/handoff.md`.

Your tasks:
1. Add `scapy>=2.5.0` to `backend/requirements.txt`.
2. Modify `backend/app/models.py` to add the `Alert` SQLAlchemy model.
3. Modify `backend/app/schemas.py` to add the required Pydantic schemas: `AlertBase`, `AlertCreate`, `AlertResponse`, `CaptureRequest`, and `PCAPAnalysisResponse`.
4. Create the new file `backend/app/analyzer.py` implementing Scapy-based PCAP parser (`parse_pcap_file` and `analyze_pcap_data` with standard and mock triggers) and `LiveCaptureManager` for live packet capture control and periodic background alert generation to pass E2E constraints.
5. Modify `backend/app/main.py` to import `analyzer`, and integrate the three REST endpoints:
   - `POST /api/alerts/capture`
   - `POST /api/alerts/analyze-pcap`
   - `GET /api/alerts`
   Make sure validation conforms to E2E tests (e.g., returning 400 Bad Request instead of 422 for invalid start action; ascending chronological sorting for retrieved alerts).
6. Create unit tests for these passive analysis features in the backend, for example, under `backend/tests/test_passive.py`.
7. Verify your work:
   - Run the backend unit tests using `pytest backend/tests/` to verify everything is functional (including scanner and analyzer).
   - In a background task or process, run the FastAPI backend (`uvicorn app.main:app --host 127.0.0.1 --port 8000` from `backend/` directory) and run the E2E tests targeting it by executing:
     `pytest tests_e2e/test_passive_pcap.py tests_e2e/test_live_capture.py`
     Make sure all tests pass successfully.
8. Write your completion report to `/home/sarthak/Documents/netagent/.agents/worker_m2/handoff.md`.

Let me know once you are done and pass all verification tests.
