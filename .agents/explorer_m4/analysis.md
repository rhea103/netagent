# React Web Dashboard Design & Setup Report (Milestone 4)

## Executive Summary
This document outlines the architectural design and setup specifications for the React-based Security Ops Center Dashboard (Milestone 4) of Project NetAgent. The design strictly respects the interface contracts and E2E test selectors verified by Playwright in `tests_e2e/test_dashboard.py` and implemented in `tests_e2e/mock_frontend.html`. 

---

## 1. Catalog of E2E UI Contract Requirements

The Playwright test suite in `tests_e2e/test_dashboard.py` and the reference frontend in `tests_e2e/mock_frontend.html` mandate the presence of specific HTML elements, IDs, classes, and layout expectations. Below is the comprehensive catalog:

### 1.1 Header & Section Controls
* **Page Title / Header**: Must contain an `h1` element containing the text `"NetAgent Security Ops Center"`.
* **Tab Controls (Buttons)**:
  * `#tab-dashboard-btn`: Triggers switching to the Dashboard Overview.
  * `#tab-scanner-btn`: Triggers switching to the Active Scanner.
  * `#tab-traffic-btn`: Triggers switching to the Traffic Analyzer & Alerts.
* **Tab Section Containers**:
  * `#section-dashboard`: Tab page containing System Health, Scan Count, Alert Count metrics, and Recent Alerts list.
  * `#section-scanner`: Tab page containing scan configuration form, scan history, and detailed scan reports.
  * `#section-traffic`: Tab page containing live sniffing interface, PCAP file upload, and the complete alert log.

### 1.2 Dashboard Tab (`#section-dashboard`)
* **Metric Cards**:
  * `#card-health`: Container for System Health indicator.
    * `#metric-health`: Text showing calculated health status. Expected text transitions:
      * `"Healthy"` (green/emerald border-left `border-emerald-500` or equivalent)
      * `"Warning"` (orange border-left `border-orange-500` or equivalent)
      * `"Elevated Risk"` (amber border-left `border-amber-500` or equivalent)
      * `"Critical"` (red border-left `border-red-500` or equivalent)
      * Note: Health status is dynamically computed based on alert severities present in the system.
  * `#metric-scans`: Text showing total number of scans conducted (must map to `/api/scans` length).
  * `#card-alerts`: Container for Total Security Alerts.
    * `#metric-alerts`: Text showing total number of alerts recorded (must map to `/api/alerts` length).
* **Recent Alerts Feed Table**:
  * `#dashboard-recent-alerts`: The `tbody` element for the recent alerts preview.
  * Rows inside the recent alerts table should render `tr` elements representing the first 5 (latest) alerts.

### 1.3 Active Scanner Tab (`#section-scanner`)
* **Form Inputs**:
  * `#scan-target`: Text input for target IP address / hostname.
  * `#scan-profile`: Dropdown `select` element with options:
    * `quick`: Quick Scan (Common Ports)
    * `full`: Full Scan (Comprehensive)
    * `targeted`: Targeted Scan (Custom)
* **Trigger Button**:
  * `#btn-trigger-scan`: Button to post scan parameters.
* **Status Message**:
  * `#scan-trigger-status`: Display element showing triggering messages or validation errors.
    * Success text must contain `"triggered successfully"`.
    * Malformed IP error must contain `"Invalid IP address format"` and must apply the text color class `text-red-500`.
* **Scan History Table**:
  * `#scan-list`: The `tbody` element showing all historical scans.
  * Table row buttons:
    * `.btn-view-scan`: Details button to inspect scan results.
    * `.btn-explain-scan`: Explain with AI button, must contain the custom attribute `data-id` set to the specific scan ID.
* **Detailed Scan Panel**:
  * `#scan-details-panel`: Hidden by default; visible when `.btn-view-scan` is clicked.
  * `#scan-details-title`: Title label showing target context.
  * `#scan-details-raw`: Preformatted block (`pre`) containing raw JSON results returned by the backend.

### 1.4 Traffic Analyzer Tab (`#section-traffic`)
* **Live Capture Panel**:
  * `#capture-interface`: Dropdown `select` element containing interface choices (`eth0`, `wlan0`, `lo`).
  * `#capture-status`: Text element displaying either `"Stopped"` or `"Capturing"`.
  * `#btn-capture-toggle`: Toggle button initially labeled `"Start Capture"` and switching to `"Stop Capture"` when capturing.
  * `#capture-status-notification`: Display area showing error details (e.g. `"Interface eth99 does not exist"`) on start failures.
* **PCAP Upload Dropzone**:
  * `#pcap-drop-area`: Drag-and-drop container.
  * `#file-pcap-upload`: Hidden file `input` accepting `.pcap` and `.pcapng`.
  * `#upload-label-text`: Label text showing either prompt instruction or selected filename (e.g., `"mock_traffic.pcap"`).
  * `#btn-pcap-upload`: Trigger upload button. Disabled when no file is chosen.
  * `#pcap-upload-status`: Ingestion status display.
    * Must display `"PCAP Ingested!"` upon successful upload.
    * Must display `"Only .pcap and .pcapng files are supported"` when a non-pcap format is dragged in.
* **Complete Alert Log**:
  * `#alert-list`: The `tbody` element for rendering all alerts.
  * Row buttons:
    * `.btn-explain-alert`: Explain with AI button, must contain `data-id` set to the alert ID.

### 1.5 Threat Details & AI Explainer Modal (`#ai-explainer-modal`)
* **Modal Window**: `#ai-explainer-modal` (fixed overlay container, hidden by default).
* **Modal Context Info**: `#ai-source-info` (e.g. `"Record #1"`).
* **AI Explanation Content**:
  * `#ai-explanation`: Renders threat analysis. Must default to showing `"Thinking..."` while loading.
* **Severity Indicator**:
  * `#ai-severity`: Badge element showing the threat severity (e.g., `"CRITICAL"`, `"HIGH"`, `"MEDIUM"`, `"LOW"`). Defaults to showing `"Loading..."` while fetching.
* **Remediation Plan**:
  * `#ai-remediation`: Contains step-by-step resolution tips.
* **Modal Controls**:
  * `#btn-close-explainer`: Button that closes/dismisses the modal overlay.

### 1.6 Error Boundary Banner (`#error-boundary-banner`)
* **Error Banner**: `#error-boundary-banner` (top screen banner, hidden by default).
* **Error Banner Text**: Must contain `"server error (500)"` if connection is lost or backend yields an HTTP 500 status on data retrieval.

---

## 2. Proposed React Frontend Project Design

### 2.1 File Structure
The project will reside under `/home/sarthak/Documents/netagent/frontend/`.

```
frontend/
├── package.json
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── index.html
├── src/
│   ├── main.jsx
│   ├── index.css
│   ├── App.jsx
│   ├── components/
│   │   ├── Header.jsx
│   │   ├── Dashboard.jsx
│   │   ├── Scanner.jsx
│   │   ├── Traffic.jsx
│   │   ├── AiExplainerModal.jsx
│   │   └── ErrorBoundaryBanner.jsx
│   └── utils/
│       └── api.js
```

### 2.2 Package Dependencies (`package.json`)
The dependencies ensure rapid loading, standard modern styling (Tailwind CSS), and consistent component icons (Lucide):

```json
{
  "name": "netagent-frontend",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "lint": "eslint . --ext js,jsx --report-unused-disable-directives --max-warnings 0",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.2.0",
    "react-dom": "^18.2.0",
    "lucide-react": "^0.294.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.43",
    "@types/react-dom": "^18.2.17",
    "@vitejs/plugin-react": "^4.2.1",
    "autoprefixer": "^10.4.16",
    "postcss": "^8.4.32",
    "tailwindcss": "^3.4.0",
    "vite": "^5.0.10"
  }
}
```

### 2.3 Styling Setup
* `postcss.config.js` and `tailwind.config.js` will configure standard Tailwind CSS processing.
* `src/index.css` will include directives for `@tailwind base;`, `@tailwind components;`, and `@tailwind utilities;` alongside the active tab override styling:
  ```css
  .active-tab {
    border-bottom-width: 2px;
    border-color: #3b82f6;
    color: #2563eb;
    font-weight: 600;
  }
  ```

---

## 3. Component Details & Naming Compliance

To fulfill the requirements checked by the Playwright E2E tests, the custom components are designed as follows:

### 3.1 App Root Component (`src/App.jsx`)
Coordinates tab routing state (`'dashboard' | 'scanner' | 'traffic'`), error status state (detects API 500), and global modals.

```jsx
import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import Scanner from './components/Scanner';
import Traffic from './components/Traffic';
import AiExplainerModal from './components/AiExplainerModal';
import ErrorBoundaryBanner from './components/ErrorBoundaryBanner';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [hasError500, setHasError500] = useState(false);
  const [scans, setScans] = useState([]);
  const [alerts, setAlerts] = useState([]);
  
  // Explainer Modal states
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [explainerSourceType, setExplainerSourceType] = useState('scan');
  const [explainerSourceId, setExplainerSourceId] = useState(null);

  // Fetch scans and alerts helper
  const fetchData = async () => {
    try {
      const scansRes = await fetch('/api/scans');
      if (scansRes.status === 500) throw new Error("500");
      const scansData = await scansRes.json();
      setScans(scansData);
      setHasError500(false);
    } catch (err) {
      if (err.message === "500") setHasError500(true);
    }

    try {
      const alertsRes = await fetch('/api/alerts');
      if (alertsRes.status === 500) throw new Error("500");
      const alertsData = await alertsRes.json();
      setAlerts(alertsData);
      setHasError500(false);
    } catch (err) {
      if (err.message === "500") setHasError500(true);
    }
  };

  useEffect(() => {
    fetchData();
    // Poll every 5 seconds for status updates
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  const triggerExplainModal = (type, id) => {
    setExplainerSourceType(type);
    setExplainerSourceId(id);
    setExplainerOpen(true);
  };

  return (
    <div className="bg-gray-100 text-gray-800 min-h-screen flex flex-col">
      <Header />
      <ErrorBoundaryBanner visible={hasError500} />
      
      {/* Navigation Tabs */}
      <nav className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 flex space-x-8">
          <button
            id="tab-dashboard-btn"
            className={`py-4 px-1 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 ${activeTab === 'dashboard' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard Overview
          </button>
          <button
            id="tab-scanner-btn"
            className={`py-4 px-1 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 ${activeTab === 'scanner' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('scanner')}
          >
            Active Scanner
          </button>
          <button
            id="tab-traffic-btn"
            className={`py-4 px-1 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300 ${activeTab === 'traffic' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('traffic')}
          >
            Traffic Analyzer & Alerts
          </button>
        </div>
      </nav>

      {/* Sections Wrapper */}
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 py-6">
        <div id="section-dashboard" className={activeTab === 'dashboard' ? 'space-y-6' : 'hidden'}>
          <Dashboard scans={scans} alerts={alerts} switchTab={setActiveTab} />
        </div>
        
        <div id="section-scanner" className={activeTab === 'scanner' ? 'space-y-6' : 'hidden'}>
          <Scanner 
            scans={scans} 
            refreshScans={fetchData} 
            triggerExplain={triggerExplainModal}
          />
        </div>

        <div id="section-traffic" className={activeTab === 'traffic' ? 'space-y-6' : 'hidden'}>
          <Traffic 
            alerts={alerts} 
            refreshAlerts={fetchData} 
            triggerExplain={triggerExplainModal}
          />
        </div>
      </main>

      <AiExplainerModal 
        visible={explainerOpen} 
        sourceType={explainerSourceType} 
        sourceId={explainerSourceId} 
        onClose={() => setExplainerOpen(false)}
      />

      <footer className="bg-slate-900 text-slate-400 text-xs py-4 text-center mt-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4">
          &copy; 2026 NetAgent SOC Dashboard.
        </div>
      </footer>
    </div>
  );
}
```

### 3.2 Dashboard Component (`src/components/Dashboard.jsx`)
Calculates System Health based on the severity of the alert database and renders metric updates.

```jsx
import React from 'react';

export default function Dashboard({ scans, alerts, switchTab }) {
  // System health logic matching mock_frontend.html
  const hasCritical = alerts.some(a => a.severity?.toLowerCase() === 'critical');
  const hasHigh = alerts.some(a => a.severity?.toLowerCase() === 'high');
  const hasMedium = alerts.some(a => a.severity?.toLowerCase() === 'medium');

  let healthStatus = 'Healthy';
  let healthCardClass = 'bg-white rounded-lg shadow p-6 border-l-4 border-emerald-500';
  let healthTextClass = 'mt-2 text-3xl font-semibold text-emerald-600';

  if (hasCritical) {
    healthStatus = 'Critical';
    healthCardClass = 'bg-white rounded-lg shadow p-6 border-l-4 border-red-500';
    healthTextClass = 'mt-2 text-3xl font-semibold text-red-600';
  } else if (hasHigh) {
    healthStatus = 'Warning';
    healthCardClass = 'bg-white rounded-lg shadow p-6 border-l-4 border-orange-500';
    healthTextClass = 'mt-2 text-3xl font-semibold text-orange-600';
  } else if (hasMedium) {
    healthStatus = 'Elevated Risk';
    healthCardClass = 'bg-white rounded-lg shadow p-6 border-l-4 border-amber-500';
    healthTextClass = 'mt-2 text-3xl font-semibold text-amber-600';
  }

  // Sort and display top 5 recent alerts
  const recentAlerts = [...alerts].sort((a, b) => b.id - a.id).slice(0, 5);

  const getSeverityBadgeClass = (severity) => {
    switch(severity?.toLowerCase()) {
      case 'critical': return 'bg-red-200 text-red-900 border border-red-300';
      case 'high': return 'bg-orange-200 text-orange-900 border border-orange-300';
      case 'medium': return 'bg-amber-200 text-amber-900 border border-amber-300';
      case 'low': return 'bg-blue-100 text-blue-800 border border-blue-200';
      default: return 'bg-gray-100 text-gray-800 border border-gray-200';
    }
  };

  return (
    <div className="space-y-6">
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className={healthCardClass} id="card-health">
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wider">System Health</h2>
          <p className={healthTextClass} id="metric-health">{healthStatus}</p>
          <p className="mt-1 text-xs text-gray-400">Calculated from active alerts</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-blue-500">
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wider">Scans Conducted</h2>
          <p className="mt-2 text-3xl font-semibold text-blue-600" id="metric-scans">{scans.length}</p>
          <p className="mt-1 text-xs text-gray-400">Active scanner history count</p>
        </div>

        <div className="bg-white rounded-lg shadow p-6 border-l-4 border-amber-500" id="card-alerts">
          <h2 className="text-sm font-medium text-gray-500 uppercase tracking-wider">Total Security Alerts</h2>
          <p className="mt-2 text-3xl font-semibold text-amber-600" id="metric-alerts">{alerts.length}</p>
          <p className="mt-1 text-xs text-gray-400">Captured and ingested threats</p>
        </div>
      </div>

      {/* Recent Alerts List */}
      <div className="bg-white shadow rounded-lg p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold text-gray-900">Recent Security Alerts</h2>
          <button 
            className="text-sm text-blue-600 hover:text-blue-800 font-medium" 
            onClick={() => switchTab('traffic')}
          >
            View All Alerts &rarr;
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Severity</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Alert Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Source IP</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200" id="dashboard-recent-alerts">
              {recentAlerts.length === 0 ? (
                <tr>
                  <td colSpan="4" className="px-6 py-4 text-center text-sm text-gray-500">No security alerts logged yet.</td>
                </tr>
              ) : (
                recentAlerts.map(alert => (
                  <tr key={alert.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full uppercase ${getSeverityBadgeClass(alert.severity)}`}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-bold">{alert.alert_type}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">{alert.source_ip}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono text-xs">{alert.timestamp}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
```

### 3.3 Active Scanner Component (`src/components/Scanner.jsx`)
Validates IP inputs client-side, triggers active scans, and reveals the detailed scan inspector panel.

```jsx
import React, { useState } from 'react';

export default function Scanner({ scans, refreshScans, triggerExplain }) {
  const [target, setTarget] = useState('');
  const [profile, setProfile] = useState('quick');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusClass, setStatusClass] = useState('hidden');
  const [selectedScanDetails, setSelectedScanDetails] = useState(null);

  const validateIP = (ip) => {
    const parts = ip.split('.');
    if (parts.length !== 4) return false;
    for (let part of parts) {
      if (!/^\d+$/.test(part)) return false;
      const num = parseInt(part, 10);
      if (num < 0 || num > 255) return false;
    }
    return true;
  };

  const handleStartScan = async () => {
    setStatusClass('mt-2 text-sm text-gray-500');
    setStatusMsg('Triggering scan...');

    const trimmedTarget = target.trim();

    // Custom Client-Side IP validation required by E2E test assertions
    if (!trimmedTarget || !validateIP(trimmedTarget)) {
      setStatusClass('mt-2 text-sm text-red-500');
      setStatusMsg('Invalid IP address format');
      return;
    }

    try {
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: trimmedTarget, profile })
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.detail || 'Error triggering scan.');
      }

      const scan = await response.json();
      setStatusClass('mt-2 text-sm text-green-600');
      setStatusMsg(`Scan #${scan.id} triggered successfully against ${scan.target}!`);
      refreshScans();
      
      // Auto-hide status banner after a few seconds
      setTimeout(() => setStatusClass('hidden'), 5000);
    } catch (err) {
      setStatusClass('mt-2 text-sm text-red-500');
      setStatusMsg(err.message || 'Error triggering scan.');
    }
  };

  const fetchDetails = async (scanId) => {
    try {
      const res = await fetch(`/api/scans/${scanId}`);
      const data = await res.json();
      setSelectedScanDetails(data);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Scan Config */}
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Configure & Start Active Scan</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
          <div>
            <label htmlFor="scan-target" className="block text-sm font-medium text-gray-700">Target IP Address / Range</label>
            <input 
              type="text" 
              id="scan-target" 
              placeholder="127.0.0.1" 
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border"
            />
          </div>
          <div>
            <label htmlFor="scan-profile" className="block text-sm font-medium text-gray-700">Scan Profile</label>
            <select 
              id="scan-profile"
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 p-2 border"
            >
              <option value="quick">Quick Scan (Common Ports)</option>
              <option value="full">Full Scan (Comprehensive)</option>
              <option value="targeted">Targeted Scan (Custom)</option>
            </select>
          </div>
          <div>
            <button 
              id="btn-trigger-scan" 
              onClick={handleStartScan}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-md shadow-sm transition duration-150 ease-in-out"
            >
              Start Scan
            </button>
          </div>
        </div>
        <div id="scan-trigger-status" className={statusClass}>{statusMsg}</div>
      </div>

      {/* History */}
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Scan History</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead class="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Target</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Profile</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Created At</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200" id="scan-list">
              {scans.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-4 text-center text-sm text-gray-500">No scans recorded yet.</td>
                </tr>
              ) : (
                scans.map(scan => {
                  const isRunning = scan.status === 'running';
                  return (
                    <tr key={scan.id}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-mono">{scan.id}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-semibold">{scan.target}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 capitalize">{scan.profile}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full uppercase ${isRunning ? 'bg-blue-100 text-blue-800 scan-status-running' : 'bg-emerald-100 text-emerald-800'}`}>
                          {scan.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">{scan.created_at}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        {!isRunning ? (
                          <>
                            <button 
                              className="btn-view-scan text-blue-600 hover:text-blue-900 mr-4 font-semibold"
                              onClick={() => fetchDetails(scan.id)}
                            >
                              Details
                            </button>
                            <button 
                              className="btn-explain-scan text-violet-600 hover:text-violet-900 font-semibold"
                              data-id={scan.id}
                              onClick={() => triggerExplain('scan', scan.id)}
                            >
                              Explain with AI
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-gray-400">Scanning in progress...</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Details panel */}
      {selectedScanDetails && (
        <div id="scan-details-panel" className="bg-slate-900 text-slate-100 shadow rounded-lg p-6">
          <div className="flex justify-between items-center mb-4 border-b border-slate-700 pb-2">
            <h3 className="text-md font-bold text-white" id="scan-details-title">
              Detailed Scan Report: Scan #{selectedScanDetails.id} ({selectedScanDetails.target})
            </h3>
            <button className="text-slate-400 hover:text-white" onClick={() => setSelectedScanDetails(null)}>Close Details</button>
          </div>
          <pre className="text-xs font-mono overflow-auto p-4 bg-slate-950 rounded max-h-96" id="scan-details-raw">
            {JSON.stringify(selectedScanDetails, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
```

### 3.4 Traffic Analyzer Component (`src/components/Traffic.jsx`)
Handles live sniffing interface state switches, implements PCAP Drag-and-Drop, and lists all system security alerts.

```jsx
import React, { useState, useRef } from 'react';

export default function Traffic({ alerts, refreshAlerts, triggerExplain }) {
  const [selectedInterface, setSelectedInterface] = useState('eth0');
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureStatusText, setCaptureStatusText] = useState('Stopped');
  const [captureStatusNotification, setCaptureStatusNotification] = useState('');
  
  // Drag and drop / upload state
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadLabel, setUploadLabel] = useState('Click to upload or drag & drop a PCAP file');
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadStatusClass, setUploadStatusClass] = useState('hidden');
  const [uploadDisabled, setUploadDisabled] = useState(true);
  
  const fileInputRef = useRef(null);

  // Toggle Sniffer
  const handleToggleCapture = async () => {
    setCaptureStatusNotification('');
    const nextAction = isCapturing ? 'stop' : 'start';
    
    try {
      const response = await fetch('/api/alerts/capture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: nextAction,
          interface: nextAction === 'start' ? selectedInterface : undefined
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Failed to toggle capture');
      }

      const statusObj = await response.json();
      if (nextAction === 'start') {
        setIsCapturing(true);
        setCaptureStatusText(`Capturing (${statusObj.interface || selectedInterface})...`);
      } else {
        setIsCapturing(false);
        setCaptureStatusText('Stopped');
      }
    } catch (err) {
      setCaptureStatusNotification(err.message || 'Failed to toggle capture');
    }
  };

  // Drag & Drop event handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      processFileSelection(files[0]);
    }
  };

  const handleFileChange = (e) => {
    const files = e.target.files;
    if (files.length > 0) {
      processFileSelection(files[0]);
    }
  };

  const processFileSelection = (file) => {
    const filename = file.name.toLowerCase();
    if (!(filename.endsWith('.pcap') || filename.endsWith('.pcapng'))) {
      setUploadStatus('Only .pcap and .pcapng files are supported');
      setUploadStatusClass('text-sm font-medium text-amber-600 text-center');
      setSelectedFile(null);
      setUploadDisabled(true);
      return;
    }

    setSelectedFile(file);
    setUploadLabel(`Selected File: ${file.name}`);
    setUploadDisabled(false);
    setUploadStatusClass('hidden');
  };

  const handleUpload = async () => {
    if (!selectedFile) return;

    setUploadStatus('Uploading & analyzing PCAP file. Please wait...');
    setUploadStatusClass('text-sm font-medium text-blue-600 text-center');
    setUploadDisabled(true);

    const formData = new FormData();
    formData.append('file', selectedFile);

    try {
      const response = await fetch('/api/alerts/analyze-pcap', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error('Error analyzing PCAP file.');
      }

      const result = await response.json();
      setUploadStatus(`PCAP Ingested! Generated ${result.alerts_generated} alerts.`);
      setUploadStatusClass('text-sm font-medium text-emerald-600 text-center');
      refreshAlerts();
      setSelectedFile(null);
      setUploadLabel('Click to upload or drag & drop a PCAP file');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setUploadStatus(err.message || 'Error analyzing PCAP file.');
      setUploadStatusClass('text-sm font-medium text-red-600 text-center');
      setUploadDisabled(false);
    }
  };

  const getSeverityClass = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical': return 'bg-red-200 text-red-900 border border-red-300';
      case 'high': return 'bg-orange-200 text-orange-900 border border-orange-300';
      case 'medium': return 'bg-amber-200 text-amber-900 border border-amber-300';
      case 'low': return 'bg-blue-100 text-blue-800 border border-blue-200';
      default: return 'bg-gray-100 text-gray-800 border border-gray-200';
    }
  };

  const sortedAlerts = [...alerts].sort((a, b) => b.id - a.id);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Live capture settings */}
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Live Packet Sniffing & Capture</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="capture-interface" className="block text-sm font-medium text-gray-700">Network Interface</label>
              <select 
                id="capture-interface"
                value={selectedInterface}
                onChange={(e) => setSelectedInterface(e.target.value)}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2 border"
              >
                <option value="eth0">eth0 (Standard Interface)</option>
                <option value="wlan0">wlan0 (Wireless Interface)</option>
                <option value="lo">lo (Loopback)</option>
              </select>
            </div>
            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="text-sm font-medium text-gray-500">Capture Status: </span>
                <span id="capture-status" className="text-sm font-bold text-gray-700 uppercase">{captureStatusText}</span>
              </div>
              <button 
                id="btn-capture-toggle"
                onClick={handleToggleCapture}
                className={`font-semibold py-2 px-6 rounded-md shadow-sm transition duration-150 ease-in-out text-white ${isCapturing ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}
              >
                {isCapturing ? 'Stop Capture' : 'Start Capture'}
              </button>
            </div>
            {captureStatusNotification && (
              <div id="capture-status-notification" className="text-xs text-red-500 mt-1">{captureStatusNotification}</div>
            )}
          </div>
        </div>

        {/* Drag and Drop Upload */}
        <div className="bg-white shadow rounded-lg p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Import Offline PCAP File</h2>
          <div className="space-y-4">
            <div 
              id="pcap-drop-area" 
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className="border-2 border-dashed border-gray-300 rounded-md p-6 text-center hover:border-blue-500 transition duration-150 ease-in-out cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <input 
                type="file" 
                id="file-pcap-upload" 
                ref={fileInputRef}
                accept=".pcap,.pcapng" 
                className="hidden" 
                onChange={handleFileChange}
              />
              <svg className="mx-auto h-12 w-12 text-gray-400" stroke="currentColor" fill="none" viewBox="0 0 48 48">
                <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-31-31m0 0l-12 12m12-12v12" strokeWidth="2" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <p className="mt-1 text-sm text-gray-600 font-semibold" id="upload-label-text">{uploadLabel}</p>
              <p className="mt-1 text-xs text-gray-400">Supports .pcap, .pcapng up to 50MB</p>
            </div>
            <div className="flex justify-end">
              <button 
                id="btn-pcap-upload" 
                onClick={handleUpload}
                disabled={uploadDisabled}
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-md shadow-sm transition duration-150 ease-in-out disabled:opacity-50"
              >
                Upload & Analyze
              </button>
            </div>
            <div id="pcap-upload-status" className={uploadStatusClass}>{uploadStatus}</div>
          </div>
        </div>
      </div>

      {/* Complete Log */}
      <div className="bg-white shadow rounded-lg p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Complete Alert Log</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">ID</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Severity</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Alert Type</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Source IP</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Destination IP</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Protocol</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200" id="alert-list">
              {sortedAlerts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="px-6 py-4 text-center text-sm text-gray-500">No security alerts logged yet.</td>
                </tr>
              ) : (
                sortedAlerts.map(alert => (
                  <tr key={alert.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-900">{alert.id}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`px-2.5 py-0.5 text-xs font-bold rounded-full uppercase ${getSeverityClass(alert.severity)}`}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-bold">{alert.alert_type}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">{alert.source_ip}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 font-mono">{alert.destination_ip}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{alert.protocol}</td>
                    <td className="px-6 py-4 text-sm text-gray-500 truncate max-w-xs">{alert.description}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <button 
                        className="btn-explain-alert text-violet-600 hover:text-violet-900 font-semibold"
                        data-id={alert.id}
                        onClick={() => triggerExplain('alert', alert.id)}
                      >
                        Explain with AI
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
```

### 3.5 AI Threat Explainer Modal Component (`src/components/AiExplainerModal.jsx`)

```jsx
import React, { useState, useEffect } from 'react';

export default function AiExplainerModal({ visible, sourceType, sourceId, onClose }) {
  const [explanation, setExplanation] = useState('Thinking...');
  const [severity, setSeverity] = useState('Loading...');
  const [remediation, setRemediation] = useState('');
  const [infoText, setInfoText] = useState('');

  useEffect(() => {
    if (!visible || !sourceId) return;

    setExplanation('Thinking...');
    setSeverity('Loading...');
    setRemediation('Retrieving threat remediation protocol...');
    setInfoText(`Generating AI explanation for ${sourceType.toUpperCase()} ID #${sourceId}...`);

    const fetchExplanation = async () => {
      try {
        const response = await fetch('/api/explain', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source_type: sourceType, source_id: sourceId })
        });

        if (!response.ok) throw new Error("Fallback failed");

        const data = await response.json();
        setExplanation(data.explanation);
        setSeverity(data.severity);
        setRemediation(data.remediation);
        setInfoText(`Source Context: ${sourceType.toUpperCase()} Record #${sourceId}`);
      } catch (err) {
        setInfoText("Error retrieving explanation.");
        setExplanation("The AI Threat Explainer module could not respond. Standard fallback error returned.");
        setSeverity("UNKNOWN");
        setRemediation("Inspect network connectivity or verify local Ollama mock-fallback is enabled.");
      }
    };

    fetchExplanation();
  }, [visible, sourceType, sourceId]);

  if (!visible) return null;

  const getSeverityBadgeClass = (sev) => {
    switch (sev?.toLowerCase()) {
      case 'critical': return 'bg-red-200 text-red-900 border border-red-300';
      case 'high': return 'bg-orange-200 text-orange-900 border border-orange-300';
      case 'medium': return 'bg-amber-200 text-amber-900 border border-amber-300';
      case 'low': return 'bg-blue-100 text-blue-800 border border-blue-200';
      default: return 'bg-gray-200 text-gray-800 border border-gray-300';
    }
  };

  return (
    <div id="ai-explainer-modal" className="fixed inset-0 bg-slate-900 bg-opacity-70 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full flex flex-col max-h-[90vh]">
        
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-6 py-4 flex justify-between items-center rounded-t-lg">
          <h3 className="text-lg font-bold">Threat Explanation & Remediation</h3>
          <button className="text-slate-400 hover:text-white text-xl font-bold" onClick={onClose}>&times;</button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          <div>
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Threat Context</span>
            <p id="ai-source-info" className="text-sm font-semibold text-slate-800 mt-1">{infoText}</p>
          </div>
          <hr className="border-gray-200" />
          
          <div>
            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">AI Security Assessment</span>
            <div className="mt-2 bg-blue-50 border border-blue-200 text-blue-900 rounded p-4 text-sm whitespace-pre-line" id="ai-explanation">
              {explanation}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">Severity Level</span>
              <div className="mt-1">
                <span id="ai-severity" className={`px-2.5 py-1 text-xs font-bold rounded uppercase ${getSeverityBadgeClass(severity)}`}>
                  {severity}
                </span>
              </div>
            </div>
            <div>
              <span className="text-xs font-bold text-gray-400 uppercase tracking-wider font-semibold">Remediation Steps</span>
              <div className="mt-1 text-sm text-gray-700 bg-emerald-50 border border-emerald-100 rounded p-3" id="ai-remediation">
                {remediation}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="bg-gray-50 px-6 py-4 flex justify-end rounded-b-lg border-t border-gray-200">
          <button id="btn-close-explainer" className="bg-slate-800 hover:bg-slate-700 text-white font-medium py-2 px-4 rounded" onClick={onClose}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
```

### 3.6 Error Boundary Banner Component (`src/components/ErrorBoundaryBanner.jsx`)

```jsx
import React from 'react';

export default function ErrorBoundaryBanner({ visible }) {
  if (!visible) return null;
  return (
    <div id="error-boundary-banner" className="bg-red-600 text-white text-center py-2 px-4 font-semibold w-full">
      Warning: Connection lost or server error (500). Please try again later.
    </div>
  );
}
```

---

## 4. Backend Integration Design

### 4.1 Frontend API Configuration (`vite.config.js`)
To avoid cross-origin resource sharing (CORS) complications and preserve identical base routing between local development and production serving, the React application references relative paths `/api/...`. 

In development mode, Vite's reverse-proxy maps API endpoints locally:

```javascript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        secure: false,
      }
    }
  }
});
```

When building for production (`npm run build`), the output assets are compiled into the `frontend/dist` directory.

### 4.2 FastAPI App Mounting Design (`backend/app/main.py`)
To serve the static built production files, FastAPI needs to mount directory resources. Because routing order matters in FastAPI, the static asset mounting must occur **after** registering all `/api/...` routers.

Add the following logic block to the end of `backend/app/main.py`:

```python
import os
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi import HTTPException

# Locate compiled React output build folder
# Path: backend/app/main.py -> ../../frontend/dist
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIST_PATH = os.path.abspath(os.path.join(BASE_DIR, "../../frontend/dist"))

if os.path.exists(FRONTEND_DIST_PATH):
    # Mount sub-assets (e.g. built script chunks, styling sheets, icons)
    app.mount(
        "/assets", 
        StaticFiles(directory=os.path.join(FRONTEND_DIST_PATH, "assets")), 
        name="assets"
    )

    # Route Root to serve index.html directly
    @app.get("/")
    async def serve_frontend_root():
        return FileResponse(os.path.join(FRONTEND_DIST_PATH, "index.html"))

    # Catch-all route to redirect paths (excluding API calls) to SPA index.html
    @app.get("/{catchall:path}")
    async def serve_frontend_catchall(catchall: str):
        if catchall.startswith("api"):
            raise HTTPException(status_code=404, detail="API route not found")
        
        # Verify if request matches an asset file directly present in dist root (e.g. favicon)
        local_file = os.path.join(FRONTEND_DIST_PATH, catchall)
        if os.path.exists(local_file) and os.path.isfile(local_file):
            return FileResponse(local_file)

        return FileResponse(os.path.join(FRONTEND_DIST_PATH, "index.html"))
else:
    # Fallback to prevent app crash if front-end builds aren't pre-generated
    @app.get("/")
    async def fallback_index():
        return {
            "status": "warning", 
            "detail": "Frontend distribution files not compiled. Run npm run build."
        }
```

---

## 5. Independent Verification Method

To verify the integration independently:

1. **Verify Backend Tests**:
   Ensure python dependencies are installed and database is seeded, then run:
   ```bash
   cd backend
   python run_tests.py
   ```
2. **Build the Frontend**:
   Run compiling sequence:
   ```bash
   cd frontend
   npm install
   npm run build
   ```
3. **Execute E2E Integration Suite**:
   Boot up the production integration backend server, which will serve the static files dynamically from `frontend/dist/`. Then, run playwright E2E validation:
   ```bash
   pytest tests_e2e/test_dashboard.py
   ```
   If all selector IDs match perfectly, Playwright will successfully locate and validate elements, complete interactive flows, and report success.
