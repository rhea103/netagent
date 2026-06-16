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
      case 'critical': return 'badge-severity badge-critical';
      case 'high': return 'badge-severity badge-high';
      case 'medium': return 'badge-severity badge-medium';
      case 'low': return 'badge-severity badge-low';
      default: return 'badge-severity badge-default';
    }
  };

  return (
    <div id="ai-explainer-modal" className="modal-overlay">
      <div className="modal-glass">
        
        {/* Modal Header */}
        <div className="modal-header">
          <h3 className="section-title-lg">Threat Explanation & Remediation</h3>
          <button className="btn-link" onClick={onClose}>&times;</button>
        </div>

        {/* Modal Body */}
        <div className="modal-body space-y-4">
          <div>
            <span className="form-label">Threat Context</span>
            <p id="ai-source-info" className="text-sm font-light text-body mt-1">{infoText}</p>
          </div>
          <hr className="modal-divider" />
          
          <div>
            <span className="form-label">AI Security Assessment</span>
            <div className="info-box mt-2" id="ai-explanation">
              {explanation}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="form-label">Severity Level</span>
              <div className="mt-1">
                <span id="ai-severity" className={getSeverityBadgeClass(severity)}>
                  {severity}
                </span>
              </div>
            </div>
            <div>
              <span className="form-label">Remediation Steps</span>
              <div className="info-box mt-1" id="ai-remediation">
                {remediation}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-footer">
          <button id="btn-close-explainer" className="btn-glass" onClick={onClose}>
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
