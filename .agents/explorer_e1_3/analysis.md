# Mock Server Design Analysis for E2E Validation

## Summary of Core Findings
This report details the architectural and functional design of the NetAgent Mock Server (`tests_e2e/mock_server.py`) and its integrated Mock Frontend UI (`tests_e2e/mock_frontend.html`). This setup enables complete offline, requirement-driven, and stateful E2E validation of all 5 core application features using Playwright, without needing a live SQLite database, a real Scapy sniffing environment, or a running Ollama server.

---

## 1. Mock Server Endpoint Specifications

The mock server complies fully with the contract defined in `PROJECT.md` and maintains in-memory state representing the application database.

### API Contract Table

| Endpoint | Method | Request Payload | Response Format / Status | Internal Mock State Changes |
| :--- | :--- | :--- | :--- | :--- |
| **Active Scan** | | | | |
| `/api/scans` | `POST` | `{"target": "127.0.0.1", "profile": "quick"}` | JSON representing running scan (201 Created) | Appends scan to `db.scans` with status `"running"`. Queues a background task to simulate scan completion. |
| `/api/scans` | `GET` | None | JSON Array of scan summaries (200 OK) | Returns list of all scans in `db.scans`. |
| `/api/scans/{id}` | `GET` | URL Parameter: `id` | JSON scan detail (200 OK or 404) | Retrieves detailed scan state. Returns empty ports if `"running"`; returns mock ports/vulns if `"completed"`. |
| **Passive Traffic** | | | | |
| `/api/alerts/capture` | `POST` | `{"action": "start", "interface": "eth0"}` or `{"action": "stop"}` | JSON status message (200 OK) | Sets `db.capture_active`. If `"start"`, spawns a background asyncio task generating periodic mock alerts. If `"stop"`, cancels the task. |
| `/api/alerts/analyze-pcap` | `POST` | `multipart/form-data` with `file` field | JSON structured analysis report (200 OK) | Simulates delay. Inspects filename: returns DDoS alerts if name contains "ddos"; Port Scan alerts if "scan"; otherwise generic alerts. Appends to `db.alerts`. |
| `/api/alerts` | `GET` | None | JSON Array of persisted alerts (200 OK) | Returns all alerts in `db.alerts`. |
| **AI Explanation** | | | | |
| `/api/explain` | `POST` | `{"source_type": "scan", "source_id": 1}` | JSON explanation, severity, and remediation (200 OK or 404) | Matches source. If scan, formats an explanation based on open ports. If alert, formats explanation based on alert type. |

### Background Tasks & State Transitions

1. **Scan Completion Delay**: When a scan is created, its initial status is `"running"`. A FastAPI `BackgroundTasks` executes a non-blocking asynchronous function that sleeps for a designated period (e.g., 2 seconds for quick profile, 5 seconds for full profile) and then updates the scan status to `"completed"` and populates mock ports (e.g., port 80/http, port 22/ssh).
2. **Live Alert Generation**: When a capture session starts, a background task loop running `while db.capture_active` appends a randomized mock security alert (e.g., "Port Scan", "DDoS Attack", "Brute Force SSH") to the database every 3 seconds. The loop safely exits upon receiving a stop signal or server teardown.

---

## 2. Mock Frontend UI Design

The mock frontend UI consists of a single-page HTML application (`mock_frontend.html`) with embedded Tailwind CSS and vanilla JavaScript. It mimics the functional flow of the React Vite client, serving as a reliable target for Playwright.

### UI Tab Layout & Component Mapping

1. **Dashboard Overview Tab**
   - Displays real-time counts of total scans conducted (`#metric-scans`) and total alerts logged (`#metric-alerts`).
   - Calculates dynamic System Health (`#metric-health`) from the alert database:
     - Critical alert present &rarr; `"Critical"` (red border)
     - High alert present &rarr; `"Warning"` (orange border)
     - Medium alert present &rarr; `"Elevated Risk"` (yellow border)
     - No alerts &rarr; `"Healthy"` (green border)
   - Previews recent security alerts in a table (`#dashboard-recent-alerts`).
2. **Active Scanner Tab**
   - Target configuration field: `<input id="scan-target">`
   - Profile selector: `<select id="scan-profile">`
   - Trigger button: `<button id="btn-trigger-scan">`
   - Scan history table: `<tbody id="scan-list">`
   - Scan detail panel: `<div id="scan-details-panel">` displaying raw JSON scan detail in a `<pre id="scan-details-raw">` block.
3. **Traffic Analyzer & Alerts Tab**
   - Live Sniffer controls: `<select id="capture-interface">`, toggle button `<button id="btn-capture-toggle">`, and status text `<span id="capture-status">`.
   - PCAP Import: Drop zone `<div id="pcap-drop-area">`, file input `<input id="file-pcap-upload">`, upload submit button `<button id="btn-pcap-upload">`, and status `<span id="pcap-upload-status">`.
   - Complete Alert Log table: `<tbody id="alert-list">`.
4. **AI Threat Explainer Modal Overlay**
   - Overlay container: `<div id="ai-explainer-modal">`
   - Content: source details (`#ai-source-info`), text explanation (`#ai-explanation`), severity badge (`#ai-severity`), remediation list (`#ai-remediation`), and dismiss button (`#btn-close-explainer`).

### Playwright Selector Strategy
To enable seamless interaction within Playwright, the following class names are used:
- **Details Buttons**: `.btn-view-scan[data-id="X"]`
- **Explain with AI (Scan)**: `.btn-explain-scan[data-id="X"]`
- **Explain with AI (Alert)**: `.btn-explain-alert[data-id="X"]`
- **Scan Status Indicator**: `.scan-status-running` (indicates active progress)

---

## 3. Communication and Polling Architecture

The JavaScript block in `mock_frontend.html` handles communications using standard `window.fetch()` API:

```
+------------------------------------+          REST Requests          +-------------------------------+
|         Mock Frontend UI           | ------------------------------> |      FastAPI Mock Server      |
|  (Tab navigation, event listeners)  | <------------------------------ |  (Handles API routes, returns |
+------------------------------------+          JSON Responses         |   in-memory DB state / HTML)  |
     |                     |                                           +-------------------------------+
     | Polls every 2s      | Polls every 2s
     v                     v
[Running Scans]     [Active Capture]
(Checks if status    (Fetches latest
 changes to completed)  security alerts)
```

1. **Active Polling**:
   - The frontend maintains a global interval running every 2 seconds.
   - If any scan row displays `.scan-status-running`, it calls `fetchScans()` to query `/api/scans`. Once the status transitions to `completed`, the polling UI renders the action buttons ("Details", "Explain with AI").
   - If `isCapturing` is true, the frontend calls `fetchAlerts()` to retrieve the latest alerts generated by the backend background task loop and appends them to the log.
2. **PCAP Upload Flow**:
   - Selecting a file updates the label and enables the upload button.
   - Clicking upload sends a `multipart/form-data` POST request containing the file payload to `/api/alerts/analyze-pcap`.
   - Upon a successful response, the alert list automatically reloads.

---

## 4. Location of Proposed Implementation Files

The proposed files are checked in under the agent working directory. The final implementation targets are:
- **Backend Mock Server**: `/home/sarthak/Documents/netagent/tests_e2e/mock_server.py`
  - *Agent Source Reference*: `/home/sarthak/Documents/netagent/.agents/explorer_e1_3/proposed_mock_server.py`
- **Mock Frontend Template**: `/home/sarthak/Documents/netagent/tests_e2e/mock_frontend.html`
  - *Agent Source Reference*: `/home/sarthak/Documents/netagent/.agents/explorer_e1_3/proposed_mock_frontend.html`
