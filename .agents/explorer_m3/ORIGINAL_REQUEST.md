## 2026-06-10T03:15:25Z
Investigate the requirements for the AI Threat Explainer Backend (Milestone 3).

Your tasks:
1. Read `tests_e2e/test_ai_explain.py` and `tests_e2e/mock_server.py` to identify the exact behavior, mock explanations, severity ratings, and error conditions expected for `/api/explain`.
2. Propose a concrete design for `backend/app/ai_explainer.py` that:
   - Queries a local Ollama instance (default port 11434, model `llama2` or customizable via env/config).
   - Uses appropriate prompting templates for scan results and alerts.
   - Gracefully handles Ollama connection failures/timeouts: if Ollama is unavailable, fall back to returning a structured mock explanation based on the scan/alert details (with 200 OK status).
   - If the header `X-Simulate-Ollama-Offline` is set to `"true"`, raises a 503 HTTPException with the detail `"Ollama service offline. Fallback explanation not available."`.
3. Propose how to integrate the route `POST /api/explain` in `backend/app/main.py` using Pydantic schemas.
4. Write your design report to `/home/sarthak/Documents/netagent/.agents/explorer_m3/analysis.md`.

Coordinate with me by message when completed.
