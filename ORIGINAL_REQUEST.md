# Original User Request

## Initial Request — 2026-06-10T01:36:38Z

Project NetAgent: An autonomous, AI-driven network security ecosystem — a "SOC Analyst in a Box." It combines active vulnerability scanning with passive real-time Deep Packet Inspection, and uses a local, air-gapped AI (via Ollama) to translate complex network data and malicious activity into plain English explanations with actionable fixes. Delivered as a polished full-stack application with a Python backend and React/JS dashboard.

Working directory: ~/Documents/netagent
Integrity mode: development

## Requirements

### R1. Active Network Scanning Engine
A backend service that performs real network scans to discover hosts, open ports, running services, and known vulnerabilities. It should support configurable scan targets (IP, CIDR range) and scan profiles (quick, full, targeted). Scan results must be stored persistently and exposed via a REST API.

### R2. Passive Traffic Analysis Engine
A backend service that performs deep packet inspection on network traffic. It must support both live packet capture and PCAP file ingestion. It should detect anomalous patterns (port scans, suspicious DNS queries, unusual traffic volumes, known malicious signatures) and generate alerts. Analysis results and alerts must be stored persistently and exposed via a REST API.

### R3. AI-Powered Threat Explanation
Integration with a local Ollama instance to provide plain-English explanations of detected vulnerabilities and traffic anomalies. Given a scan finding or traffic alert, the AI component should explain what was found, why it matters (severity/risk), and suggest concrete remediation steps. Must operate fully air-gapped with no external API calls.

### R4. Web Dashboard
A polished React-based web dashboard that visualizes the system's output. It should display: a real-time overview of network health, active scan results and history, live traffic analysis with alert feeds, AI-generated threat explanations, and the ability to trigger new scans and upload PCAP files. The UI should be clean, professional, and responsive.

### R5. System Integration & Documentation
The components must work together as a cohesive system with clear setup instructions. The project should include a README with installation steps, configuration guide (Ollama model setup, network permissions), and usage documentation. A Docker Compose or equivalent setup for easy deployment is desirable.

## Acceptance Criteria

### Active Scanning
- [ ] Running a scan against a target host returns a structured result containing discovered hosts, open ports, and service identification
- [ ] Scan results are persisted and retrievable via API (GET /api/scans, GET /api/scans/{id})
- [ ] At least two scan profiles are available (e.g., quick and full)
- [ ] Scanning a known-open port (e.g., the dashboard's own port) correctly identifies it as open

### Passive Traffic Analysis
- [ ] The system can ingest a PCAP file and produce a structured analysis report identifying protocols, top talkers, and any flagged anomalies
- [ ] The system can start/stop live packet capture and display results in real-time via the dashboard
- [ ] A PCAP file containing a simulated port scan is correctly flagged as anomalous
- [ ] Alerts are persisted and retrievable via API

### AI Threat Explanation
- [ ] Given a scan finding or alert, the system produces a plain-English explanation via the local Ollama model
- [ ] The explanation includes: what was found, risk/severity assessment, and at least one remediation suggestion
- [ ] The system gracefully handles Ollama being unavailable (clear error message, no crash)

### Dashboard
- [ ] The dashboard loads and displays a network overview page without errors
- [ ] A user can trigger a new scan from the UI and see results populate
- [ ] A user can upload a PCAP file from the UI and see analysis results
- [ ] Alert feed updates in real-time (or near-real-time via polling/WebSocket)
- [ ] The UI is responsive and renders correctly at common viewport sizes (desktop and tablet)

### Integration & Docs
- [ ] The project can be started with a documented sequence of no more than 5 setup commands
- [ ] README includes: project overview, prerequisites, installation, configuration, and usage sections
- [ ] All API endpoints are documented (at minimum: route, method, purpose)

## Re-launch Request — 2026-06-10T07:55:49Z

# Teamwork Project Prompt — Draft

> Status: **🚀 LAUNCHED**
> Goal: Craft prompt → get user approval → delegate to teamwork_preview

Project NetAgent: An autonomous, AI-driven network security ecosystem — a "SOC Analyst in a Box." It combines active vulnerability scanning with passive real-time Deep Packet Inspection, and uses a local, air-gapped AI (via Ollama) to translate complex network data and malicious activity into plain English explanations with actionable fixes. Delivered as a polished full-stack application with a Python backend and React/JS dashboard.

Working directory: ~/Documents/netagent
Integrity mode: development

IMPORTANT: This is a RE-LAUNCH. A previous run partially built the project. The following already exists and should be preserved/extended (not rewritten from scratch unless broken):
- `backend/app/` — has `__init__.py`, `database.py`, `main.py`, `models.py`, `scanner.py`, `schemas.py`
- `backend/requirements.txt`, `backend/tests/`
- `tests_e2e/` — has E2E tests, mock server, test PCAP generators
- `PROJECT.md`, `TEST_INFRA.md`, `ORIGINAL_REQUEST.md`

Still MISSING and needs to be built:
- `backend/app/analyzer.py` — Passive traffic analysis with Scapy (PCAP ingestion + live capture)
- `backend/app/ai_explainer.py` — Ollama AI integration for threat explanations
- `frontend/` — Complete React dashboard (Vite-based)
- `docker-compose.yml`
- `README.md`
- Integration of analyzer.py and ai_explainer.py into main.py routes

## Requirements

### R1. Active Network Scanning Engine
A backend service that performs real network scans to discover hosts, open ports, running services, and known vulnerabilities. It should support configurable scan targets (IP, CIDR range) and scan profiles (quick, full, targeted). Scan results must be stored persistently and exposed via a REST API.

### R2. Passive Traffic Analysis Engine
A backend service that performs deep packet inspection on network traffic. It must support both live packet capture and PCAP file ingestion. It should detect anomalous patterns (port scans, suspicious DNS queries, unusual traffic volumes, known malicious signatures) and generate alerts. Analysis results and alerts must be stored persistently and exposed via a REST API.

### R3. AI-Powered Threat Explanation
Integration with a local Ollama instance to provide plain-English explanations of detected vulnerabilities and traffic anomalies. Given a scan finding or traffic alert, the AI component should explain what was found, why it matters (severity/risk), and suggest concrete remediation steps. Must operate fully air-gapped with no external API calls.

### R4. Web Dashboard
A polished React-based web dashboard that visualizes the system's output. It should display: a real-time overview of network health, active scan results and history, live traffic analysis with alert feeds, AI-generated threat explanations, and the ability to trigger new scans and upload PCAP files. The UI should be clean, professional, and responsive.

### R5. System Integration & Documentation
The components must work together as a cohesive system with clear setup instructions. The project should include a README with installation steps, configuration guide (Ollama model setup, network permissions), and usage documentation. A Docker Compose or equivalent setup for easy deployment is desirable.

## Acceptance Criteria

### Active Scanning
- [ ] Running a scan against a target host returns a structured result containing discovered hosts, open ports, and service identification
- [ ] Scan results are persisted and retrievable via API (GET /api/scans, GET /api/scans/{id})
- [ ] At least two scan profiles are available (e.g., quick and full)
- [ ] Scanning a known-open port (e.g., the dashboard's own port) correctly identifies it as open

### Passive Traffic Analysis
- [ ] The system can ingest a PCAP file and produce a structured analysis report identifying protocols, top talkers, and any flagged anomalies
- [ ] The system can start/stop live packet capture and display results in real-time via the dashboard
- [ ] A PCAP file containing a simulated port scan is correctly flagged as anomalous
- [ ] Alerts are persisted and retrievable via API

### AI Threat Explanation
- [ ] Given a scan finding or alert, the system produces a plain-English explanation via the local Ollama model
- [ ] The explanation includes: what was found, risk/severity assessment, and at least one remediation suggestion
- [ ] The system gracefully handles Ollama being unavailable (clear error message, no crash)

### Dashboard
- [ ] The dashboard loads and displays a network overview page without errors
- [ ] A user can trigger a new scan from the UI and see results populate
- [ ] A user can upload a PCAP file from the UI and see analysis results
- [ ] Alert feed updates in real-time (or near-real-time via polling/WebSocket)
- [ ] The UI is responsive and renders correctly at common viewport sizes (desktop and tablet)

### Integration & Docs
- [ ] The project can be started with a documented sequence of no more than 5 setup commands
- [ ] README includes: project overview, prerequisites, installation, configuration, and usage sections
- [ ] All API endpoints are documented (at minimum: route, method, purpose)

## Re-launch Request #3 — 2026-06-10T08:22:53Z

# Teamwork Project Prompt — NetAgent (RE-LAUNCH #3)

> Status: **🚀 LAUNCHED**

Project NetAgent: An autonomous, AI-driven network security ecosystem — a "SOC Analyst in a Box." It combines active vulnerability scanning with passive real-time Deep Packet Inspection, and uses a local, air-gapped AI (via Ollama) to translate complex network data and malicious activity into plain English explanations with actionable fixes. Delivered as a polished full-stack application with a Python backend and React/JS dashboard.

Working directory: ~/Documents/netagent
Integrity mode: development

## CRITICAL: CURRENT STATE — BACKEND IS COMPLETE

This is re-launch #3. The entire backend (M1, M2, M3) has been built and verified in previous runs. The following already exists and MUST be preserved (do NOT rewrite):

### Already Complete — DO NOT REBUILD:
- `backend/app/__init__.py` — package init
- `backend/app/main.py` (11983 bytes) — FastAPI app with all routes for scans, alerts, capture, PCAP analysis, and AI explain
- `backend/app/database.py` — SQLAlchemy/SQLite config
- `backend/app/models.py` — DB schemas for scans and alerts
- `backend/app/schemas.py` — Pydantic models for all endpoints
- `backend/app/scanner.py` — Active network scanner with mock fallbacks
- `backend/app/analyzer.py` (11594 bytes) — Scapy-based PCAP analysis + live capture + anomaly detection
- `backend/app/ai_explainer.py` (7924 bytes) — Ollama AI integration with graceful degradation
- `backend/requirements.txt`
- `backend/tests/` — unit tests
- `tests_e2e/` — full E2E test suite with mock server, test PCAP generators
- `PROJECT.md`, `TEST_INFRA.md`, `ORIGINAL_REQUEST.md`

### REMAINING WORK — BUILD THESE:

**Milestone 4: Web Dashboard Frontend (React + Vite)**
Build a polished, professional React-based web dashboard:
- Network Overview page — real-time health status, active hosts, total alerts, traffic volume
- Active Scans page — trigger new scans (quick/full), view scan history and detailed results
- Traffic Monitor page — live alerts feed, packet capture controls (start/stop), PCAP file upload
- AI Threat Explainer — display AI-generated What-Why-How explanations for selected findings
- The UI must be clean, modern, responsive (desktop + tablet), and visually impressive
- Connect to the existing backend REST API endpoints
- Use Vite as the build tool

**Milestone 5: System Integration & Documentation**
- `docker-compose.yml` — containerized deployment (backend + frontend + optional Ollama)
- `README.md` — project overview, prerequisites, installation (≤5 commands), configuration, usage, API docs
- Ensure everything works together end-to-end

## API Endpoints (already implemented in backend):
- POST /api/scans — trigger scan
- GET /api/scans — list scans
- GET /api/scans/{id} — scan details
- POST /api/alerts/capture — start/stop live capture
- POST /api/alerts/analyze-pcap — upload PCAP file
- GET /api/alerts — list alerts
- POST /api/explain — AI explanation

## Acceptance Criteria

### Dashboard
- [ ] The dashboard loads and displays a network overview page without errors
- [ ] A user can trigger a new scan from the UI and see results populate
- [ ] A user can upload a PCAP file from the UI and see analysis results
- [ ] Alert feed updates in real-time (or near-real-time via polling/WebSocket)
- [ ] The UI is responsive and renders correctly at common viewport sizes (desktop and tablet)

### Integration & Docs
- [ ] The project can be started with a documented sequence of no more than 5 setup commands
- [ ] README includes: project overview, prerequisites, installation, configuration, and usage sections
- [ ] All API endpoints are documented (at minimum: route, method, purpose)
