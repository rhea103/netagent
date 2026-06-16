# Handoff Report: explorer_m3

## 1. Observation
We observed the requirements for the AI Threat Explainer Backend (Milestone 3) by analyzing the following source files:
- **`tests_e2e/test_ai_explain.py`**:
  - Validates endpoints under `/api/explain` using different inputs.
  - Verifies payloads, HTTP status codes, and exact text elements in returned mock explanations.
  - Assertions for invalid inputs:
    - Line 95-96: `assert response.status_code == 400` and `assert response.json()["detail"] == "Invalid source_type. Use 'scan' or 'alert'"`
    - Line 125-126: `assert response.status_code == 400` and `assert response.json()["detail"] == "Source ID cannot be negative"`
  - Assertions for missing items:
    - Line 105-106: `assert response.status_code == 404` and `assert response.json()["detail"] == "Scan not found"`
    - Line 115-116: `assert response.status_code == 404` and `assert response.json()["detail"] == "Alert not found"`
  - Offline mode validation:
    - Line 165-166: `assert response.status_code == 503` and `assert "Ollama service offline" in response.json()["detail"]`
- **`tests_e2e/mock_server.py`**:
  - Implements the `/api/explain` logic for mock validation.
  - Lines 388-390: Checks headers for `x-simulate-ollama-offline` is `"true"` and raises `HTTPException(status_code=503, detail="Ollama service offline. Fallback explanation not available.")`
  - Lines 400-484: Provides the detailed fallback string templates and severity levels for both scans (with and without vulnerabilities) and alerts (DDoS, port scans, and others).

---

## 2. Logic Chain
1. To satisfy `test_explain_invalid_source_type` and `test_explain_negative_scan_id`, the endpoint `/api/explain` must perform check validations on `source_id < 0` and `source_type not in ("scan", "alert")` and raise `HTTPException(status_code=400, detail=...)`.
2. To satisfy `test_explain_non_existent_scan` and `test_explain_non_existent_alert`, the database must be queried using the provided `source_id`. If the record does not exist in the database, the route must raise a `HTTPException(status_code=404, detail=...)`.
3. To satisfy `test_explain_ollama_offline_fallback`, the endpoint must parse the `X-Simulate-Ollama-Offline` header. If it's `"true"`, it must bypass Ollama and the fallback generator and raise `HTTPException(status_code=503, detail="Ollama service offline. Fallback explanation not available.")`.
4. In normal execution, if the `X-Simulate-Ollama-Offline` header is not set to `"true"`, the code must attempt to query a local Ollama instance (defaulting to port `11434` with model `llama2`) using an asynchronous `httpx.AsyncClient` with a customizable timeout.
5. If the Ollama query fails (due to timeout, connection failure, or parsing errors), the endpoint must gracefully degrade to returning a 200 OK response with the structured fallback explanations. The fallback response must perfectly match the mock responses in `mock_server.py` to ensure that all downstream UI/E2E assertions succeed.

---

## 3. Caveats
- **Ollama instance accessibility**: The local Ollama instance is assumed to run on the standard port `11434`.
- **JSON Formatting Mode**: The Ollama prompt asks for a JSON object containing keys `"explanation"`, `"severity"`, and `"remediation"`. The Ollama API should be queried with `"format": "json"`. If the returned string contains malformed JSON or lacks any of the keys, it is treated as a query failure, and the system falls back to the structured mock response.

---

## 4. Conclusion
We have completed a detailed investigation of the requirements and proposed a robust, error-tolerant design for `backend/app/ai_explainer.py`, along with Pydantic schema additions to `backend/app/schemas.py` and endpoint handler updates for `backend/app/main.py`. This design guarantees E2E test compliance and handles offline scenario graceful degradation.

---

## 5. Verification Method
1. Review the proposed changes detailed in the design report `/home/sarthak/Documents/netagent/.agents/explorer_m3/analysis.md`.
2. The implementation can be verified using the test suite runner:
   ```bash
   pytest tests_e2e/test_ai_explain.py
   ```
3. Custom manual curl commands can verify endpoint headers, negative input, and error conditions.
