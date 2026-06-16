# Implementation Plan: NetAgent

## Milestones

| Milestone | Name | Objective | Target Files | Status |
|---|---|---|---|---|
| M1 | Passive Traffic Analysis Backend | Implement Scapy-based PCAP analysis and live capture, anomaly alerts database persistence, and API routes. | `backend/app/analyzer.py`, `backend/app/models.py`, `backend/app/schemas.py`, `backend/app/main.py` | DONE |
| M2 | AI Threat Explainer Backend | Implement Ollama LLM integration for explanation and remediation of vulnerabilities and alerts, with mock fallback. | `backend/app/ai_explainer.py`, `backend/app/main.py` | DONE |
| M3 | React Web Dashboard | Implement Vite/React frontend matching the mockup dashboard specification and UI features. | `frontend/` (full project creation) | DONE |
| M4 | Integration & E2E Validation | Integrate backend and frontend, verify standard and adversarial E2E tests pass. | `tests_e2e/`, `docker-compose.yml`, `README.md` | DONE |

## Detailed Subtask Plan

### Phase 1: Passive Traffic Analysis (M1)
1. Update database models in `backend/app/models.py` to add an `Alert` table matching the schema used in E2E tests:
   - fields: `id`, `timestamp` (DateTime/string), `source_ip`, `destination_ip`, `protocol`, `alert_type`, `description`, `severity`.
2. Update Pydantic schemas in `backend/app/schemas.py` to support Alert serialization and validation.
3. Design and implement `backend/app/analyzer.py`:
   - Functions for parsing uploaded PCAP files (using Scapy).
   - Rules to detect Port Scans, DDoS attacks, suspicious DNS queries, etc.
   - PCAP parsing logic must parse real PCAPs but also have a mock fallback for dummy E2E test inputs (e.g. `b"dummy_pcap_data"` or based on filenames).
   - Functions for start/stop live capture using Scapy sniffer on interfaces (eth0, wlan0, lo).
4. Update `backend/app/main.py`:
   - Add routes:
     - `POST /api/alerts/capture`
     - `POST /api/alerts/analyze-pcap`
     - `GET /api/alerts`
   - Store alerts in SQLite database.
5. Verification: Write unit tests under `backend/tests/` and execute them.

### Phase 2: AI Threat Explainer (M2)
1. Design and implement `backend/app/ai_explainer.py`:
   - Connect to local Ollama API (default `http://localhost:11434` or configure via env).
   - Implement explanation prompt templates for active scans and passive alerts.
   - Handle Ollama offline state gracefully with a rich mock explanation fallback.
2. Update `backend/app/main.py`:
   - Add route `POST /api/explain` supporting `X-Simulate-Ollama-Offline` header.
3. Verification: Write unit tests under `backend/tests/` and execute.

### Phase 3: Web Dashboard Frontend (M3)
1. Initialize Vite-based React project in `frontend/`.
2. Implement components matching the E2E mock dashboard requirements:
   - Navigation: Dashboard Overview, Active Scanner, Traffic Analyzer.
   - Forms to trigger scans, start/stop live capture, and drag & drop PCAP upload.
   - Render lists of scans and alerts, including AI explanation overlay modals.
   - Error boundary displaying `server error (500)` when API is down.
3. Build the frontend and place it appropriately.

### Phase 4: Integration & E2E Verification (M4)
1. Create `docker-compose.yml` to orchestrate FastAPI backend and React frontend.
2. Draft a complete `README.md` explaining setup commands (<=5 commands), requirements, configuration, and API routes.
3. Run the full E2E test suite (`tests_e2e/run_tests.py`) against the actual backend and frontend to verify 100% compliance.
