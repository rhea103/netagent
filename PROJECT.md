# Project: NetAgent

## Architecture
Project NetAgent is a full-stack network security dashboard ("SOC Analyst in a Box") composed of:
1. **Python FastAPI Backend**:
   - **Active Scan Module**: Uses Python sockets (or Nmap if available) to scan target IPs/ranges and ports. Persists results to SQLite.
   - **Passive Analysis Module**: Uses Scapy to sniff live packets or parse PCAP files, flagging anomalies (port scans, DDoS, signature-based detections).
   - **AI Threat Explainer**: Communicates with a local, air-gapped Ollama instance to summarize and explain threats/vulnerabilities.
   - **SQLite Database**: Single-file relational storage for scans, alerts, and system configuration.
2. **React Frontend (Vite)**:
   - **Dashboard View**: Real-time charts of traffic, network health metric, and active alert list.
   - **Scanner View**: Interface to configure, trigger, and view history of quick/full network scans.
   - **Traffic View**: Shows live alerts, allows packet capture controls (start/stop), and has PCAP file upload drag-and-drop.
   - **Threat Details & AI Explainer View**: Interactive overlays displaying AI explanations for selected vulnerabilities/alerts.

```
+-------------------------------------------------------------+
|                     React Frontend (Vite)                   |
|  +-------------------+  +------------------+  +----------+  |
|  | Scan Trigger/Hist |  | Alerts / Capture |  | AI Explanation |
|  +---------+---------+  +--------+---------+  +----+-----+  |
+------------|---------------------|-----------------|--------+
             | REST                | REST / WS       | REST
             v                     v                 v
+------------|---------------------|-----------------|--------+
|            v                     v                 v        |
|                     FastAPI Backend                         |
|  +-------------------+  +------------------+  +----------+  |
|  |   Active Scanner  |  | Passive Analyzer |  | AI Agent |  |
|  +---------+---------+  +--------+---------+  +----+-----+  |
|            |                     |                 |        |
|            | SQL                 | SQL             | REST   |
|            v                     v                 v        |
|     +--------------+      +--------------+    +----------+  |
|     |  SQLite DB   |      |  SQLite DB   |    |  Ollama  |  |
|     +--------------+      +--------------+    +----------+  |
+-------------------------------------------------------------+
```

## Milestones

| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Active Scanner Backend | FastAPI endpoints for triggering and retrieving scans; socket scanning implementation; sqlite persistence | None | DONE |
| M2 | Passive Traffic Analyzer Backend | FastAPI endpoints for PCAP upload and live packet capture; Scapy-based PCAP parser and sniffer; anomaly rules | M1 | DONE |
| M3 | AI Threat Explainer Backend | FastAPI endpoints for AI explanation; Ollama API integration; fallback mock-explainer for air-gap robustness | M1, M2 | DONE |
| M4 | Web Dashboard Frontend | React dashboard UI; visual representation of scans, alerts, and AI explanations; API integration | M1, M2, M3 | DONE |
| M5 | System Integration & E2E Validation | Run 100% of E2E test suite; compile instructions; Docker Compose config; adversarial Tier 5 test hardening | M1, M2, M3, M4 | DONE |

## Interface Contracts

### 1. Active Scan Endpoints
- **POST `/api/scans`**: Trigger a new scan.
  - Request Body:
    ```json
    {
      "target": "127.0.0.1",
      "profile": "quick" // "quick" | "full" | "targeted"
    }
    ```
  - Response:
    ```json
    {
      "id": 1,
      "target": "127.0.0.1",
      "profile": "quick",
      "status": "running",
      "created_at": "2026-06-10T01:37:00Z"
    }
    ```
- **GET `/api/scans`**: Retrieve scan history.
  - Response: Array of scan summaries.
- **GET `/api/scans/{id}`**: Retrieve detailed results for a scan.
  - Response: Scan details with open ports list, services, vulnerabilities.

### 2. Passive Traffic Endpoints
- **POST `/api/alerts/capture`**: Start or stop live traffic capture.
  - Request Body:
    ```json
    {
      "action": "start", // "start" | "stop"
      "interface": "eth0"
    }
    ```
  - Response: Capture status.
- **POST `/api/alerts/analyze-pcap`**: Upload and analyze a PCAP file.
  - Request: multipart/form-data with `file`.
  - Response: Structured analysis report with a list of alerts generated.
- **GET `/api/alerts`**: Retrieve persisted traffic alerts.

### 3. AI Explanation Endpoints
- **POST `/api/explain`**: Request AI explanation for a scan finding or alert.
  - Request Body:
    ```json
    {
      "source_type": "scan", // "scan" | "alert"
      "source_id": 1
    }
    ```
  - Response:
    ```json
    {
      "explanation": "This port scan represents suspicious reconnaissance...",
      "severity": "medium",
      "remediation": "Configure firewall rules to block unsolicited connections..."
    }
    ```

## Code Layout
- `backend/`
  - `app/`
    - `__init__.py`
    - `main.py` (FastAPI app, routes, middleware)
    - `database.py` (SQLAlchemy/SQLite configuration)
    - `models.py` (SQLAlchemy DB schemas)
    - `schemas.py` (Pydantic models)
    - `scanner.py` (Active scanner execution logic)
    - `analyzer.py` (Scapy PCAP/capture analyzer)
    - `ai_explainer.py` (Ollama client & templates)
  - `requirements.txt`
  - `tests/` (Backend unit tests)
- `frontend/`
  - `src/`
    - `components/` (UI components: Dashboard, ScanList, AlertFeed, UploadBox, ExplainCard)
    - `App.jsx`
    - `main.jsx`
    - `index.css`
  - `package.json`
  - `vite.config.js`
- `tests_e2e/` (Dual Track E2E test cases: Tiers 1-4)
- `docker-compose.yml` (For deploying backend + frontend + optional mockup Ollama)
- `README.md` (Installation and setup guide)
