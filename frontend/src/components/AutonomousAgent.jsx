import React, { useState, useEffect, useRef, useCallback } from 'react';

const ACTION_ICONS = {
  initialize: '🚀',
  scan: '🔍',
  analyze: '🔬',
  explain: '🧠',
  investigate: '🔬',
  remediate: '🛡️',
  execute: '⚡',
  summary: '✅',
  error: '❌',
};

const STATUS_STYLES = {
  running: {
    card: 'timeline-step-card',
    badge: 'badge-severity badge-running',
    dot: 'timeline-dot',
  },
  completed: {
    card: 'timeline-step-card',
    badge: 'badge-severity badge-completed',
    dot: 'timeline-dot',
  },
  pending_approval: {
    card: 'timeline-step-card',
    badge: 'badge-severity badge-high',
    dot: 'timeline-dot',
  },
  approved: {
    card: 'timeline-step-card',
    badge: 'badge-severity badge-completed',
    dot: 'timeline-dot',
  },
  failed: {
    card: 'timeline-step-card',
    badge: 'badge-severity badge-critical',
    dot: 'timeline-dot',
  },
  rejected: {
    card: 'timeline-step-card',
    badge: 'badge-severity badge-default',
    dot: 'timeline-dot',
  },
};

const SESSION_STATUS_CONFIG = {
  running: {
    label: 'RUNNING',
    className: '',
    icon: '⏳',
    showSpinner: true,
  },
  awaiting_approval: {
    label: 'AWAITING APPROVAL',
    className: '',
    icon: '⚠️',
    showSpinner: false,
  },
  completed: {
    label: 'COMPLETED',
    className: '',
    icon: '✅',
    showSpinner: false,
  },
  failed: {
    label: 'FAILED',
    className: '',
    icon: '❌',
    showSpinner: false,
  },
};

function getStepStyle(status) {
  return STATUS_STYLES[status] || STATUS_STYLES.running;
}

function parseResultData(resultData) {
  if (!resultData) return null;
  try {
    return typeof resultData === 'string' ? JSON.parse(resultData) : resultData;
  } catch {
    return null;
  }
}

function getRiskBadgeClass(risk) {
  switch (risk?.toLowerCase()) {
    case 'critical': return 'badge-severity badge-critical';
    case 'high': return 'badge-severity badge-high';
    case 'medium': return 'badge-severity badge-medium';
    case 'low': return 'badge-severity badge-low';
    default: return 'badge-severity badge-default';
  }
}

// ─── Sub-components ──────────────────────────────────────────────────

function StatusHeader({ session }) {
  if (!session) return null;
  const config = SESSION_STATUS_CONFIG[session.status] || SESSION_STATUS_CONFIG.running;

  return (
    <div className={`status-header ${config.className}`}>
      <div className="flex items-center gap-3">
        <span className="text-xl">{config.icon}</span>
        <div>
          <span className="section-title">{config.label}</span>
          <p className="metric-sub mt-0.5">
            Target: <span className="font-mono text-heading">{session.target}</span> · Profile: <span className="capitalize text-heading">{session.profile}</span>
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {config.showSpinner && (
          <svg className="spinner h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        )}
        <span className="text-xs font-mono text-id">Session #{session.id}</span>
      </div>
    </div>
  );
}

function ApprovalActions({ step, sessionId, onApprove, onReject, isSubmitting }) {
  const parsed = parseResultData(step.result_data);
  const actions = parsed?.actions || parsed?.proposed_actions || [];

  return (
    <div className="mt-4 space-y-3">
      {actions.length > 0 && (
        <div className="space-y-2">
          <p className="section-title">Proposed Remediation Actions:</p>
          {actions.map((action, idx) => (
            <div key={idx} className="approval-action-card">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-bold text-heading">{action.title || `Action ${idx + 1}`}</span>
                {action.risk && (
                  <span className={`px-2 py-0.5 text-xs font-bold rounded-full uppercase ${getRiskBadgeClass(action.risk)}`}>
                    {action.risk} risk
                  </span>
                )}
              </div>
              {action.description && (
                <p className="text-xs text-muted mb-2">{action.description}</p>
              )}
              {action.command && (
                <pre className="command-pre">
                  {action.command}
                </pre>
              )}
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-3 pt-2">
        <button
          onClick={() => onApprove(sessionId, step.id)}
          disabled={isSubmitting}
          className="flex-1 btn-glass"
        >
          {isSubmitting ? 'Processing...' : '✅ Approve & Execute'}
        </button>
        <button
          onClick={() => onReject(sessionId, step.id)}
          disabled={isSubmitting}
          className="flex-1 btn-glass"
        >
          {isSubmitting ? 'Processing...' : '❌ Reject Actions'}
        </button>
      </div>
    </div>
  );
}

function TimelineStep({ step, sessionId, onApprove, onReject, isSubmitting }) {
  const [expanded, setExpanded] = useState(false);
  const style = getStepStyle(step.status);
  const icon = ACTION_ICONS[step.action_type] || '📋';
  const parsed = parseResultData(step.result_data);
  const isPendingRemediation = step.status === 'pending_approval' && step.action_type === 'remediate';

  return (
    <div className="relative pl-8 pb-6 last:pb-0">
      {/* Timeline vertical line */}
      <div className="timeline-line" />
      {/* Timeline dot */}
      <div className={style.dot} />

      <div className={`p-4 ${style.card}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <span className="text-lg flex-shrink-0 mt-0.5">{icon}</span>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-heading leading-tight">{step.title}</h4>
              <p className="text-xs text-muted mt-1">{step.description}</p>
            </div>
          </div>
          <span className={`flex-shrink-0 whitespace-nowrap ${style.badge}`}>
            {step.status?.replace('_', ' ')}
          </span>
        </div>

        {/* Expandable result details */}
        {parsed && !isPendingRemediation && (
          <div className="mt-3">
            <button
              onClick={() => setExpanded(!expanded)}
              className="btn-link"
            >
              {expanded ? '▼ Hide Details' : '▶ Show Details'}
            </button>
            {expanded && (
              <pre className="command-pre mt-2 max-h-64">
                {JSON.stringify(parsed, null, 2)}
              </pre>
            )}
          </div>
        )}

        {/* Approval section for remediation steps */}
        {isPendingRemediation && (
          <ApprovalActions
            step={step}
            sessionId={sessionId}
            onApprove={onApprove}
            onReject={onReject}
            isSubmitting={isSubmitting}
          />
        )}
      </div>
    </div>
  );
}

function SessionCard({ session, isSelected, onClick }) {
  const statusConfig = SESSION_STATUS_CONFIG[session.status] || SESSION_STATUS_CONFIG.running;

  return (
    <button
      onClick={onClick}
      className={`session-card ${
        isSelected ? 'session-card-selected' : ''
      }`}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-bold text-heading font-mono">{session.target}</span>
        <span className="badge-severity badge-default">
          {session.status?.replace('_', ' ')}
        </span>
      </div>
      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="capitalize">{session.profile}</span>
        <span>·</span>
        <span>{session.steps?.length || 0} steps</span>
        <span>·</span>
        <span className="font-mono">{session.created_at ? new Date(session.created_at).toLocaleString() : '—'}</span>
      </div>
    </button>
  );
}

// ─── Main Component ──────────────────────────────────────────────────

export default function AutonomousAgent() {
  const [target, setTarget] = useState('');
  const [profile, setProfile] = useState('quick');
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [selectedSession, setSelectedSession] = useState(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [error, setError] = useState('');
  const [loadingSession, setLoadingSession] = useState(false);
  const pollRef = useRef(null);

  // ── Fetch all sessions ──
  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/agent/sessions');
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
      }
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
    }
  }, []);

  // ── Fetch single session detail ──
  const fetchSessionDetail = useCallback(async (id) => {
    try {
      const res = await fetch(`/api/agent/sessions/${id}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedSession(data);
        return data;
      }
    } catch (err) {
      console.error('Failed to fetch session detail:', err);
    }
    return null;
  }, []);

  // ── Polling logic ──
  const startPolling = useCallback((sessionId) => {
    // Clear any existing poll
    if (pollRef.current) clearInterval(pollRef.current);

    pollRef.current = setInterval(async () => {
      const data = await fetchSessionDetail(sessionId);
      if (data && (data.status === 'completed' || data.status === 'failed')) {
        clearInterval(pollRef.current);
        pollRef.current = null;
        fetchSessions(); // refresh the session list too
      }
    }, 2000);
  }, [fetchSessionDetail, fetchSessions]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // Initial load
  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // ── Select a session ──
  const handleSelectSession = async (session) => {
    setSelectedSessionId(session.id);
    setLoadingSession(true);
    const data = await fetchSessionDetail(session.id);
    setLoadingSession(false);

    if (data && (data.status === 'running' || data.status === 'awaiting_approval')) {
      startPolling(session.id);
    }
  };

  // ── Start investigation ──
  const handleStartInvestigation = async () => {
    const trimmedTarget = target.trim();
    if (!trimmedTarget) {
      setError('Please enter a target IP or hostname.');
      return;
    }

    setError('');
    setIsStarting(true);

    try {
      const res = await fetch('/api/agent/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: trimmedTarget, profile }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Failed to start investigation.');
      }

      const session = await res.json();
      setSelectedSessionId(session.id);
      setSelectedSession(session);
      setTarget('');
      await fetchSessions();
      startPolling(session.id);
    } catch (err) {
      setError(err.message || 'Error starting investigation.');
    } finally {
      setIsStarting(false);
    }
  };

  // ── Approve actions ──
  const handleApprove = async (sessionId, stepId) => {
    setIsApproving(true);
    try {
      const res = await fetch(`/api/agent/sessions/${sessionId}/approve/${stepId}`, {
        method: 'POST',
      });
      if (res.ok) {
        await fetchSessionDetail(sessionId);
        startPolling(sessionId);
      }
    } catch (err) {
      console.error('Approval failed:', err);
    } finally {
      setIsApproving(false);
    }
  };

  // ── Reject actions ──
  const handleReject = async (sessionId, stepId) => {
    setIsApproving(true);
    try {
      const res = await fetch(`/api/agent/sessions/${sessionId}/reject/${stepId}`, {
        method: 'POST',
      });
      if (res.ok) {
        await fetchSessionDetail(sessionId);
        fetchSessions();
        if (pollRef.current) {
          clearInterval(pollRef.current);
          pollRef.current = null;
        }
      }
    } catch (err) {
      console.error('Rejection failed:', err);
    } finally {
      setIsApproving(false);
    }
  };

  const sortedSteps = selectedSession?.steps
    ? [...selectedSession.steps].sort((a, b) => a.step_number - b.step_number)
    : [];

  return (
    <div className="space-y-6">
      {/* ── Investigation Launcher ── */}
      <div className="agent-hero">
        <div className="agent-hero-header">
          <h2 className="section-title-lg flex items-center gap-2">
            🤖 Autonomous Investigation Agent
          </h2>
          <p className="agent-hero-desc mt-1">
            Launch an AI-driven investigation that scans, analyzes, and proposes remediations.
          </p>
        </div>
        <div className="agent-hero-body">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
            <div>
              <label htmlFor="agent-target" className="form-label">
                Target IP / Hostname
              </label>
              <input
                type="text"
                id="agent-target"
                placeholder="192.168.1.10"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleStartInvestigation()}
                className="input-glass font-mono"
              />
            </div>
            <div>
              <label htmlFor="agent-profile" className="form-label">
                Investigation Profile
              </label>
              <select
                id="agent-profile"
                value={profile}
                onChange={(e) => setProfile(e.target.value)}
                className="select-glass"
              >
                <option value="quick">Quick (Common Ports)</option>
                <option value="full">Full (Comprehensive)</option>
                <option value="targeted">Targeted (Custom)</option>
              </select>
            </div>
            <div>
              <button
                id="btn-start-investigation"
                onClick={handleStartInvestigation}
                disabled={isStarting}
                className="w-full btn-glass flex items-center justify-center gap-2"
              >
                {isStarting ? (
                  <>
                    <svg className="spinner h-4 w-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Starting...
                  </>
                ) : (
                  <>🧠 Start Investigation</>
                )}
              </button>
            </div>
          </div>
          {error && (
            <div className="agent-error">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* ── Two-column layout: Session History + Investigation Timeline ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Session History (left sidebar) */}
        <div className="lg:col-span-1">
          <div className="glass-panel p-6">
            <h2 className="section-title-lg mb-4">Session History</h2>
            {sessions.length === 0 ? (
              <p className="text-sm text-muted text-center py-6 font-light">
                No investigation sessions yet. Start one above.
              </p>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto">
                {[...sessions].sort((a, b) => b.id - a.id).map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    isSelected={selectedSessionId === session.id}
                    onClick={() => handleSelectSession(session)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Investigation Timeline (main panel) */}
        <div className="lg:col-span-2">
          <div className="glass-panel p-6">
            {!selectedSessionId ? (
              <div className="text-center py-12">
                <span className="empty-state-icon">🤖</span>
                <h3 className="empty-state-title">No Session Selected</h3>
                <p className="empty-state-text">
                  Start a new investigation or select an existing session to view its timeline.
                </p>
              </div>
            ) : loadingSession ? (
              <div className="text-center py-12">
                <svg className="spinner h-8 w-8 mx-auto mb-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <p className="empty-state-text">Loading session...</p>
              </div>
            ) : selectedSession ? (
              <div className="space-y-4">
                {/* Status Header */}
                <StatusHeader session={selectedSession} />

                {/* Timeline */}
                <div className="pt-2">
                  <h3 className="section-title mb-4">
                    Investigation Timeline
                  </h3>
                  {sortedSteps.length === 0 ? (
                    <div className="text-center py-8">
                      <svg className="spinner h-6 w-6 mx-auto mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      <p className="empty-state-text">Waiting for the agent to begin...</p>
                    </div>
                  ) : (
                    <div className="relative">
                      {sortedSteps.map((step) => (
                        <TimelineStep
                          key={step.id}
                          step={step}
                          sessionId={selectedSession.id}
                          onApprove={handleApprove}
                          onReject={handleReject}
                          isSubmitting={isApproving}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-center py-12">
                <span className="empty-state-icon">⚠️</span>
                <p className="empty-state-text">Failed to load session details.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
