import React, { useState } from 'react';

export default function Scanner({ scans, refreshScans, triggerExplain }) {
  const [target, setTarget] = useState('');
  const [profile, setProfile] = useState('quick');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusClass, setStatusClass] = useState('hidden');
  const [selectedScanDetails, setSelectedScanDetails] = useState(null);
  const [inputInvalid, setInputInvalid] = useState(false);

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
    setStatusClass('status-msg');
    setStatusMsg('Triggering scan...');
    setInputInvalid(false);

    const trimmedTarget = target.trim();

    // Custom Client-Side IP validation required by E2E test assertions
    if (!trimmedTarget || !validateIP(trimmedTarget)) {
      setInputInvalid(true);
      setStatusClass('status-msg status-msg-error');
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
      setStatusClass('status-msg status-msg-success');
      setStatusMsg(`Scan #${scan.id} triggered successfully against ${scan.target}!`);
      refreshScans();
      
      // Auto-hide status banner after a few seconds
      setTimeout(() => setStatusClass('hidden'), 5000);
    } catch (err) {
      setStatusClass('status-msg status-msg-error');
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
      <div className="glass-panel p-6">
        <h2 className="section-title-lg mb-4">Configure & Start Active Scan</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
          <div>
            <label htmlFor="scan-target" className="form-label">Target IP Address / Range</label>
            <input 
              type="text" 
              id="scan-target" 
              placeholder="127.0.0.1" 
              value={target}
              onChange={(e) => { setTarget(e.target.value); setInputInvalid(false); }}
              className={`input-glass${inputInvalid ? ' input-invalid' : ''}`}
            />
          </div>
          <div>
            <label htmlFor="scan-profile" className="form-label">Scan Profile</label>
            <select 
              id="scan-profile"
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              className="select-glass"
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
              className="btn-glass btn-glass-full"
            >
              Start Scan
            </button>
          </div>
        </div>
        <div id="scan-trigger-status" className={statusClass}>{statusMsg}</div>
      </div>

      {/* History */}
      <div className="glass-panel p-6">
        <h2 className="section-title-lg mb-4">Scan History</h2>
        <div className="overflow-x-auto">
          <table className="table-glass min-w-full">
            <thead>
              <tr>
                <th>ID</th>
                <th>Target</th>
                <th>Profile</th>
                <th>Status</th>
                <th>Created At</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="scan-list">
              {scans.length === 0 ? (
                <tr>
                  <td colSpan="6" className="table-empty">No scans recorded yet.</td>
                </tr>
              ) : (
                scans.map(scan => {
                  const isRunning = scan.status === 'running';
                  return (
                    <tr key={scan.id}>
                      <td className="text-mono text-bold">{scan.id}</td>
                      <td className="text-bold">{scan.target}</td>
                      <td className="capitalize">{scan.profile}</td>
                      <td>
                        <span className={`${isRunning ? 'badge-severity badge-running scan-status-running' : 'badge-severity badge-completed'}`}>
                          {scan.status}
                        </span>
                      </td>
                      <td className="text-mono">{scan.created_at}</td>
                      <td>
                        {!isRunning ? (
                          <>
                            <button 
                              className="btn-view-scan btn-link-muted"
                              onClick={() => fetchDetails(scan.id)}
                            >
                              Details
                            </button>
                            <button 
                              className="btn-explain-scan btn-link"
                              data-id={scan.id}
                              onClick={() => triggerExplain('scan', scan.id)}
                            >
                              Explain with AI
                            </button>
                          </>
                        ) : (
                          <span className="metric-sub">Scanning in progress...</span>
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
        <div id="scan-details-panel" className="details-panel">
          <div className="flex justify-between items-center mb-4 border-b border-white/10 pb-2">
            <h3 className="section-title-lg" id="scan-details-title">
              Detailed Scan Report: Scan #{selectedScanDetails.id} ({selectedScanDetails.target})
            </h3>
            <button className="btn-link" onClick={() => setSelectedScanDetails(null)}>Close Details</button>
          </div>
          <pre id="scan-details-raw">
            {JSON.stringify(selectedScanDetails, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
