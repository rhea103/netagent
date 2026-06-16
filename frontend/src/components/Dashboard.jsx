import React from 'react';

export default function Dashboard({ scans, alerts, switchTab }) {
  // System health logic matching mock_frontend.html
  const hasCritical = alerts.some(a => a.severity?.toLowerCase() === 'critical');
  const hasHigh = alerts.some(a => a.severity?.toLowerCase() === 'high');
  const hasMedium = alerts.some(a => a.severity?.toLowerCase() === 'medium');

  let healthStatus = 'Healthy';
  let healthTextClass = 'metric-value';

  if (hasCritical) {
    healthStatus = 'Critical';
    healthTextClass = 'metric-value';
  } else if (hasHigh) {
    healthStatus = 'Warning';
    healthTextClass = 'metric-value';
  } else if (hasMedium) {
    healthStatus = 'Elevated Risk';
    healthTextClass = 'metric-value';
  }

  // Sort and display top 5 recent alerts
  const recentAlerts = [...alerts].sort((a, b) => b.id - a.id).slice(0, 5);

  const getSeverityBadgeClass = (severity) => {
    switch(severity?.toLowerCase()) {
      case 'critical': return 'badge-severity badge-critical';
      case 'high': return 'badge-severity badge-high';
      case 'medium': return 'badge-severity badge-medium';
      case 'low': return 'badge-severity badge-low';
      default: return 'badge-severity badge-default';
    }
  };

  const getAlertTypeClass = (alertType) => {
    const t = (alertType || '').toLowerCase();
    if (t.includes('ddos')) return 'alert-type-ddos';
    if (t.includes('brute force')) return 'alert-type-brute';
    if (t.includes('port scan')) return 'alert-type-port';
    if (t.includes('suspicious traffic')) return 'alert-type-suspicious';
    if (t.includes('dns query')) return 'alert-type-dns';
    return '';
  };

  return (
    <div className="space-y-6">
      <div className="alert-banner">
        <p className="alert-banner-text">Warning: Elevated threat telemetry detected in active monitoring streams.</p>
        <span className="alert-banner-badge">Production</span>
      </div>
      {/* Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="metric-card" id="card-health">
          <h2 className="metric-label">System Health</h2>
          <p className={healthTextClass} id="metric-health">{healthStatus}</p>
          <p className="metric-sub">Calculated from active alerts</p>
        </div>

        <div className="metric-card">
          <h2 className="metric-label">Scans Conducted</h2>
          <p className="metric-value" id="metric-scans">{scans.length}</p>
          <p className="metric-sub">Active scanner history count</p>
        </div>

        <div className="metric-card" id="card-alerts">
          <h2 className="metric-label">Total Security Alerts</h2>
          <p className="metric-value" id="metric-alerts">{alerts.length}</p>
          <p className="metric-sub">Captured and ingested threats</p>
        </div>
      </div>

      {/* Recent Alerts List */}
      <div className="glass-panel p-6">
        <div className="flex justify-between items-center mb-4">
          <h2 className="section-title-lg">Recent Security Alerts</h2>
          <button 
            className="btn-link"
            onClick={() => switchTab('traffic')}
          >
            View All Alerts &rarr;
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="table-glass min-w-full">
            <thead>
              <tr>
                <th>Severity</th>
                <th>Alert Type</th>
                <th>Source IP</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody id="dashboard-recent-alerts">
              {recentAlerts.length === 0 ? (
                <tr>
                  <td colSpan="4" className="table-empty">No security alerts logged yet.</td>
                </tr>
              ) : (
                recentAlerts.map(alert => (
                  <tr key={alert.id}>
                    <td>
                      <span className={getSeverityBadgeClass(alert.severity)}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className={getAlertTypeClass(alert.alert_type)}>{alert.alert_type}</td>
                    <td className="text-mono">{alert.source_ip}</td>
                    <td className="text-mono-xs">{alert.timestamp}</td>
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
