## 2026-06-09T20:26:11Z

You are the Worker for Milestone E3 (Tier 2 Boundary & Edge Cases). Your working directory is /home/sarthak/Documents/netagent/.agents/worker_e3/.
Your task is to implement the Tier 2 Boundary & Edge cases E2E tests:

1. Add 5+ boundary and edge tests to each of the 5 E2E test files under tests_e2e/:
   - tests_e2e/test_active_scan.py (Add: invalid IP format, invalid scan profile, empty/missing target, very long string injection, concurrent scan validation)
   - tests_e2e/test_passive_pcap.py (Add: zero-byte file upload, corrupt binary file upload, missing multipart file field, invalid content-type upload, excessively large file simulation)
   - tests_e2e/test_live_capture.py (Add: non-existent interface capture start, missing body/parameters in action toggle, invalid action string like restart, concurrent starts validation, live alerts query limits)
   - tests_e2e/test_ai_explain.py (Add: non-existent scan ID, non-existent alert ID, malformed payload schema, invalid source_type value, Ollama offline/unavailable fallback test)
   - tests_e2e/test_dashboard.py (Add Playwright tests: API 500 error boundary UI message, mobile and tablet viewport layout rendering check, validation error prompt for malformed IPs, drag-and-drop file type mismatch warning, live capture start failure UI notification)
2. Ensure the tests connect to the mock uvicorn server at port 8000.
3. Validate that your new tests successfully run and pass. You can add mocks/seeding inside tests_e2e/mock_server.py if needed to support these edge conditions (e.g. simulating a 500 error, simulating Ollama server offline, etc.).
4. Run the test runner wrapper to verify that your E2E tests run and pass:
   python tests_e2e/run_tests.py
   Verify that all test cases (both Tier 1 and Tier 2) pass successfully.
5. Document the exact commands run and the test results in your handoff report handoff.md.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A Forensic Auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

When done, write handoff.md in your working directory and send a completion message to the E2E Testing Orchestrator (conversation ID: 1194bd7c-d1d9-4845-92a2-d48d6cccfe44).
