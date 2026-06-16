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
      setUploadStatusClass('status-msg text-center');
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
    setUploadStatusClass('status-msg text-center');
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
      setUploadStatusClass('status-msg status-msg-success text-center');
      refreshAlerts();
      setSelectedFile(null);
      setUploadLabel('Click to upload or drag & drop a PCAP file');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err) {
      setUploadStatus(err.message || 'Error analyzing PCAP file.');
      setUploadStatusClass('status-msg status-msg-error text-center');
      setUploadDisabled(false);
    }
  };

  const getSeverityClass = (severity) => {
    switch (severity?.toLowerCase()) {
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

  const sortedAlerts = [...alerts].sort((a, b) => b.id - a.id);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Live capture settings */}
        <div className="glass-panel p-6">
          <h2 className="section-title-lg mb-4">Live Packet Sniffing & Capture</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="capture-interface" className="form-label">Network Interface</label>
              <select 
                id="capture-interface"
                value={selectedInterface}
                onChange={(e) => setSelectedInterface(e.target.value)}
                className="select-glass"
              >
                <option value="eth0">eth0 (Standard Interface)</option>
                <option value="wlan0">wlan0 (Wireless Interface)</option>
                <option value="lo">lo (Loopback)</option>
              </select>
            </div>
            <div className="flex items-center justify-between pt-2">
              <div>
                <span className="form-label">Capture Status: </span>
                <span id="capture-status" className="section-title">{captureStatusText}</span>
              </div>
              <button 
                id="btn-capture-toggle"
                onClick={handleToggleCapture}
                className="btn-glass"
              >
                {isCapturing ? 'Stop Capture' : 'Start Capture'}
              </button>
            </div>
            {captureStatusNotification && (
              <div id="capture-status-notification" className="status-msg status-msg-error">{captureStatusNotification}</div>
            )}
          </div>
        </div>

        {/* Drag and Drop Upload */}
        <div className="glass-panel p-6">
          <h2 className="section-title-lg mb-4">Import Offline PCAP File</h2>
          <div className="space-y-4">
            <div 
              id="pcap-drop-area" 
              onDragOver={handleDragOver}
              onDrop={handleDrop}
              className="drop-zone"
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
              <svg className="mx-auto h-12 w-12 drop-zone-icon" stroke="currentColor" fill="none" viewBox="0 0 48 48">
                <path d="M28 8H12a4 4 0 00-4 4v20m32-12v8m0 0v8a4 4 0 01-4 4H12a4 4 0 01-4-4v-4m32-4l-31-31m0 0l-12 12m12-12v12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <p className="mt-1 text-sm text-body font-light" id="upload-label-text">{uploadLabel}</p>
              <p className="mt-1 text-xs drop-zone-hint">Supports .pcap, .pcapng up to 50MB</p>
            </div>
            <div className="flex justify-end">
              <button 
                id="btn-pcap-upload" 
                onClick={handleUpload}
                disabled={uploadDisabled}
                className="btn-glass"
              >
                Upload & Analyze
              </button>
            </div>
            <div id="pcap-upload-status" className={uploadStatusClass}>{uploadStatus}</div>
          </div>
        </div>
      </div>

      {/* Complete Log */}
      <div className="glass-panel p-6">
        <h2 className="section-title-lg mb-4">Complete Alert Log</h2>
        <div className="overflow-x-auto">
          <table className="table-glass min-w-full">
            <thead>
              <tr>
                <th>ID</th>
                <th>Severity</th>
                <th>Alert Type</th>
                <th>Source IP</th>
                <th>Destination IP</th>
                <th>Protocol</th>
                <th>Description</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="alert-list">
              {sortedAlerts.length === 0 ? (
                <tr>
                  <td colSpan="8" className="table-empty">No security alerts logged yet.</td>
                </tr>
              ) : (
                sortedAlerts.map(alert => (
                  <tr key={alert.id}>
                    <td className="text-mono text-bold">{alert.id}</td>
                    <td>
                      <span className={getSeverityClass(alert.severity)}>
                        {alert.severity}
                      </span>
                    </td>
                    <td className={getAlertTypeClass(alert.alert_type)}>{alert.alert_type}</td>
                    <td className="text-mono">{alert.source_ip}</td>
                    <td className="text-mono">{alert.destination_ip}</td>
                    <td>{alert.protocol}</td>
                    <td className="text-truncate">{alert.description}</td>
                    <td>
                      <button 
                        className="btn-explain-alert btn-link"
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
