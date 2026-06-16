## 2026-06-10T02:28:03Z

Investigate the workspace at `/home/sarthak/Documents/netagent/` to draft a detailed design and implementation plan for the Passive Traffic Analysis Engine (Milestone 2).

Your goals are to:
1. Analyze how the database (`models.py`, `schemas.py`, `database.py`) and FastAPI app (`main.py`) are structured.
2. Read `tests_e2e/test_passive_pcap.py` and `tests_e2e/test_live_capture.py` to understand the exact requirements, validations, error handling, mock data, and expectations for PCAP analysis, live capture control, and alert querying.
3. Propose a concrete design for:
   - Modifying `backend/app/models.py` to include an `Alert` table.
   - Modifying `backend/app/schemas.py` to add appropriate Pydantic schemas for Alerts.
   - Creating `backend/app/analyzer.py` utilizing Scapy to:
     - Perform actual PCAP parsing when a valid PCAP file is uploaded.
     - Detect anomalies: Port Scans (multiple SYNs from same IP to different ports), DDoS (high traffic volume/SYN flood), Suspicious DNS queries (like querying C2 domains).
     - Provide a mock/bypass fallback if the input is dummy data like `b"dummy_pcap_data"`, returning appropriate alert types (e.g., "Port Scan" & "OS Fingerprinting" for filename containing 'scan'; "DDoS Attack" & "Anomaly" for filename containing 'ddos'; "Suspicious Traffic" for generic traffic) to satisfy the E2E test suite.
     - Implement start/stop live packet capture. In the live capture loop, it should sniff packets and trigger background alerts or run mock alerts generator matching the mock server behavior.
   - Modifying `backend/app/main.py` to integrate the routes and DB persistence for:
     - `POST /api/alerts/capture`
     - `POST /api/alerts/analyze-pcap`
     - `GET /api/alerts`
4. Document your findings and code snippets in `/home/sarthak/Documents/netagent/.agents/explorer_m2/analysis.md`.

Write your analysis report to `/home/sarthak/Documents/netagent/.agents/explorer_m2/analysis.md` first, then send me a message coordinating that you have completed it.
