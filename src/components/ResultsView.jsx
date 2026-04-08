import React from 'react';
import ManualVerificationAssistant from './ManualVerificationAssistant';
import { AlertTriangle, CheckCircle, Info } from 'lucide-react';

export default function ResultsView({ results }) {
  if (!results) return null;

  const { status, riskLevel, evidence, notes, observations, metadata } = results;
  const endpoints = metadata?.targetsScanned || [];
  const crawlInfo = metadata?.crawlOptions || {};

  const endpointRows = endpoints.map(endpoint => {
    const attackSurface = evidence?.[endpoint]?.Attack_Surface || {};
    const reqCount = (attackSurface.requests || []).length;
    const formCount = (attackSurface.forms || []).length;
    const qpCount = (attackSurface.queryParams || []).length;
    return { endpoint, reqCount, formCount, qpCount };
  });

  const getRiskBadge = (level) => {
    switch(level) {
      case 'Critical':
      case 'High': return 'badge-danger';
      case 'Medium': return 'badge-warning';
      case 'Low': 
      case 'Informational': return 'badge-info';
      default: return 'badge-success';
    }
  };

  const getStatusIcon = (s) => {
    if (s === 'Pass') return <CheckCircle size={20} color="var(--success)" />;
    if (s === 'Potential Risk') return <AlertTriangle size={20} color="var(--warning)" />;
    if (s === 'Needs Manual Review') return <Info size={20} color="var(--accent)" />;
    return <AlertTriangle size={20} color="var(--danger)" />;
  };

  return (
    <div style={{ marginTop: '2rem' }}>
      <h3 style={{ marginBottom: '1rem' }}>Assessment Results</h3>
      
      <div className="card glass-panel" style={{ borderLeft: `4px solid ${riskLevel === 'Pass' ? 'var(--success)' : 'var(--warning)'}` }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem' }}>
            {getStatusIcon(status)}
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>{status}</h2>
          </div>
          <span className={`badge ${getRiskBadge(riskLevel)}`}>{riskLevel}</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(120px, 1fr))', gap: '0.75rem', marginBottom: '1.4rem' }}>
          <div className="test-item" style={{ marginBottom: 0, padding: '0.8rem' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Targets</div>
            <div style={{ fontSize: '1.1rem', color: 'var(--accent)', fontWeight: 700 }}>{endpoints.length}</div>
          </div>
          <div className="test-item" style={{ marginBottom: 0, padding: '0.8rem' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Scan Type</div>
            <div style={{ fontSize: '1.1rem', color: 'var(--accent)', fontWeight: 700 }}>{metadata?.scanType || 'active'}</div>
          </div>
          <div className="test-item" style={{ marginBottom: 0, padding: '0.8rem' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Profile</div>
            <div style={{ fontSize: '1.1rem', color: 'var(--accent)', fontWeight: 700 }}>{metadata?.crawlProfile || 'aggressive'}</div>
          </div>
          <div className="test-item" style={{ marginBottom: 0, padding: '0.8rem' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Max Depth</div>
            <div style={{ fontSize: '1.1rem', color: 'var(--accent)', fontWeight: 700 }}>{crawlInfo.maxDepth || '-'}</div>
          </div>
        </div>

        {endpointRows.length > 0 && (
          <div style={{ marginBottom: '1.5rem' }}>
            <h4 style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
              Site Map + Attack Surface Inventory
            </h4>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead style={{ background: '#090e16' }}>
                  <tr>
                    <th style={{ padding: '0.45rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Endpoint</th>
                    <th style={{ padding: '0.45rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Requests</th>
                    <th style={{ padding: '0.45rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Forms</th>
                    <th style={{ padding: '0.45rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Query Params</th>
                  </tr>
                </thead>
                <tbody>
                  {endpointRows.map((row) => (
                    <tr key={row.endpoint} style={{ borderBottom: '1px solid rgba(48, 54, 61, 0.4)' }}>
                      <td style={{ padding: '0.4rem 0.45rem', fontFamily: 'monospace', maxWidth: '420px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.endpoint}</td>
                      <td style={{ padding: '0.4rem 0.45rem' }}>{row.reqCount}</td>
                      <td style={{ padding: '0.4rem 0.45rem' }}>{row.formCount}</td>
                      <td style={{ padding: '0.4rem 0.45rem' }}>{row.qpCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div style={{ marginBottom: '1.5rem' }}>
          <h4 style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Observations</h4>
          <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-main)', fontSize: '0.95rem' }}>
            {observations?.map((obs, idx) => <li key={idx} style={{ marginBottom: '0.3rem' }}>{obs}</li>) || <li>No irregular observations found.</li>}
          </ul>
        </div>

        {evidence && Object.keys(evidence).length > 0 && (
          <div style={{ marginBottom: '1.5rem' }}>
            <h4 style={{ color: 'var(--text-muted)', fontSize: '0.85rem', textTransform: 'uppercase', marginBottom: '0.5rem' }}>Evidence (Raw Data)</h4>
            <div className="evidence-block">
              {JSON.stringify(evidence, null, 2)}
            </div>
          </div>
        )}

        {results.remediation && results.remediation.length > 0 && (
          <div style={{ marginBottom: '1.5rem', marginTop: '1.5rem', background: 'rgba(40, 167, 69, 0.05)', padding: '1rem', borderRadius: '8px', borderLeft: '4px solid var(--success)' }}>
            <h4 style={{ color: 'var(--success)', fontSize: '0.9rem', textTransform: 'uppercase', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle size={16} /> Developer Remediation
            </h4>
            <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-main)', fontSize: '0.95rem', margin: 0 }}>
              {results.remediation.map((r, idx) => <li key={idx} style={{ marginBottom: '0.4rem' }}>{r}</li>)}
            </ul>
          </div>
        )}

        {results.verificationSteps && results.verificationSteps.length > 0 && (
          <div style={{ marginBottom: '1.5rem', marginTop: '1.5rem', background: 'rgba(23, 162, 184, 0.05)', padding: '1rem', borderRadius: '8px', borderLeft: '4px solid var(--info)' }}>
            <h4 style={{ color: 'var(--info)', fontSize: '0.9rem', textTransform: 'uppercase', marginBottom: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Info size={16} /> Manual Verification Steps
            </h4>
            <ol style={{ paddingLeft: '1.5rem', color: 'var(--text-main)', fontSize: '0.95rem', margin: 0 }}>
              {results.verificationSteps.map((step, idx) => <li key={idx} style={{ marginBottom: '0.4rem' }}>{step}</li>)}
            </ol>
          </div>
        )}

        {notes && notes.length > 0 && (
          <ManualVerificationAssistant notes={notes} />
        )}
      </div>
    </div>
  );
}
