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
Integration with a local Ollama instance to provide plain-English explanations of detected vulnerabilities and traffic anomalies. Given a scan finding or alert, the AI component should explain what was found, why it matters (severity/risk), and suggest concrete remediation steps. Must operate fully air-gapped with no external API calls.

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
