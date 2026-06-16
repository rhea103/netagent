## 2026-06-10T03:17:03Z

<USER_REQUEST>
Implement the AI Threat Explainer Backend (Milestone 3) in the backend codebase.

MANDATORY INTEGRITY WARNING:
> DO NOT CHEAT. All implementations must be genuine. DO NOT
> hardcode test results, create dummy/facade implementations, or
> circumvent the intended task. A Forensic Auditor will independently
> verify your work. Integrity violations WILL be detected and your
> work WILL be rejected.

Refer to the design details in `/home/sarthak/Documents/netagent/.agents/explorer_m3/analysis.md` and `/home/sarthak/Documents/netagent/.agents/explorer_m3/handoff.md`.

Your tasks:
1. Create `backend/app/ai_explainer.py` implementing Ollama integration with robust fallback mapping.
   - Use `httpx.AsyncClient` to POST to `http://localhost:11434/api/generate` with a customizable prompt and `"format": "json"`.
   - If Ollama is unavailable or fails, fall back to returning a database-driven mock explanation (based on target scan or alert attributes, including specific CVE tags, ports, and remediation lines matched by the test assertions).
2. Update `backend/app/schemas.py` to add `ExplainRequest` and `ExplainResponse` models.
3. Update `backend/app/main.py` to import `ai_explainer` and add the `/api/explain` endpoint.
   - Support `X-Simulate-Ollama-Offline` header. If it's `"true"`, return 503 Service Unavailable with the exact message `"Ollama service offline. Fallback explanation not available."`.
   - Perform status-level input checks: return 400 Bad Request if `source_id < 0` or if `source_type` is not `"scan"` or `"alert"`.
   - Perform database checks: return 404 Not Found if the ID is not found.
4. Add unit tests for the AI Explainer in the backend unit tests (e.g. under `backend/tests/test_ai.py`).
5. Verify your work:
   - Run backend unit tests (`pytest backend/tests/`).
   - Start the FastAPI backend on port 8000 and run E2E AI explain tests:
     `pytest tests_e2e/test_ai_explain.py`
     Ensure all E2E AI explain tests pass 100% against the production backend.
6. Write your completion report to `/home/sarthak/Documents/netagent/.agents/worker_m3/handoff.md`.

Let me know when completed and verified.
</USER_REQUEST>
