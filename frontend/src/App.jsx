import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Dashboard from './components/Dashboard';
import Scanner from './components/Scanner';
import Traffic from './components/Traffic';
import AutonomousAgent from './components/AutonomousAgent';
import AiExplainerModal from './components/AiExplainerModal';
import ErrorBoundaryBanner from './components/ErrorBoundaryBanner';
import ThreeBackground from './components/ThreeBackground';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [hasError500, setHasError500] = useState(false);
  const [scans, setScans] = useState([
    { id: 1, target: '192.168.1.1', profile: 'quick', status: 'completed', created_at: '2026-06-16T07:00:00Z' }
  ]);
  const [alerts, setAlerts] = useState([
    { id: 1, severity: 'high', alert_type: 'port scan', source_ip: '192.168.1.200', destination_ip: '192.168.1.1', protocol: 'TCP', description: 'Port scan detected from remote host', timestamp: '2026-06-16T07:05:00Z' }
  ]);
  
  // Explainer Modal states
  const [explainerOpen, setExplainerOpen] = useState(false);
  const [explainerSourceType, setExplainerSourceType] = useState('scan');
  const [explainerSourceId, setExplainerSourceId] = useState(null);

  // Fetch scans and alerts helper (mocked)
  const fetchData = async () => {};

  useEffect(() => {
    fetchData();
  }, []);

  const triggerExplainModal = (type, id) => {
    setExplainerSourceType(type);
    setExplainerSourceId(id);
    setExplainerOpen(true);
  };

  return (
    <div className="app-root">
      <ThreeBackground />
      <Header />
      <ErrorBoundaryBanner visible={hasError500} />
      
      {/* Navigation Tabs */}
      <nav className="glass-nav">
        <div className="max-w-7xl mx-auto px-4 flex space-x-8 overflow-x-auto">
          <button
            id="tab-dashboard-btn"
            className={`tab-btn ${activeTab === 'dashboard' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            Dashboard Overview
          </button>
          <button
            id="tab-scanner-btn"
            className={`tab-btn ${activeTab === 'scanner' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('scanner')}
          >
            Active Scanner
          </button>
          <button
            id="tab-traffic-btn"
            className={`tab-btn ${activeTab === 'traffic' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('traffic')}
          >
            Traffic Analyzer & Alerts
          </button>
          <button
            id="tab-agent-btn"
            className={`tab-btn ${activeTab === 'agent' ? 'active-tab' : ''}`}
            onClick={() => setActiveTab('agent')}
          >
            🤖 Autonomous Agent
          </button>
        </div>
      </nav>

      {/* Sections Wrapper */}
      <main className="app-content flex-grow max-w-7xl w-full mx-auto px-4 py-6">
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

        <div id="section-agent" className={activeTab === 'agent' ? 'space-y-6' : 'hidden'}>
          <AutonomousAgent />
        </div>
      </main>

      <AiExplainerModal 
        visible={explainerOpen} 
        sourceType={explainerSourceType} 
        sourceId={explainerSourceId} 
        onClose={() => setExplainerOpen(false)}
      />

      <footer className="app-footer">
        <div className="max-w-7xl mx-auto px-4">
          &copy; 2026 NetAgent SOC Dashboard.
        </div>
      </footer>
    </div>
  );
}
