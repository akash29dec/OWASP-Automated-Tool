import React, { useState } from 'react';
import { Shield, Lock, Unlock, Play, FileText, Activity, Eye, Key, Hash } from 'lucide-react';
import ResultsView from './ResultsView';

const CATEGORIES = [
  { id: 'FULL', name: 'RUN FULL OWASP TOP 10 SUITE (ALL MODULES)' },
  { id: 'A01', name: 'Broken Access Control' },
  { id: 'A02', name: 'Cryptographic Failures' },
  { id: 'A03', name: 'Injection (Heuristics)' },
  { id: 'A04', name: 'Insecure Design' },
  { id: 'A05', name: 'Security Misconfiguration' },
  { id: 'A06', name: 'Vulnerable and Outdated Components' },
  { id: 'A07', name: 'Identification and Authentication Failures' },
  { id: 'A08', name: 'Software and Data Integrity Failures' },
  { id: 'A09', name: 'Security Logging and Monitoring Failures' },
  { id: 'A10', name: 'Server-Side Request Forgery (SSRF)' },
];

export default function ScannerView() {
  const [selectedCategory, setSelectedCategory] = useState(CATEGORIES[0]);
  const [targetUrl, setTargetUrl] = useState('');
  const [scanType, setScanType] = useState('active'); // 'active' | 'passive'
  const [crawlProfile, setCrawlProfile] = useState('aggressive');
  const [customCrawl, setCustomCrawl] = useState(false);
  const [crawlOverrides, setCrawlOverrides] = useState({
    maxDepth: 4,
    maxPages: 80,
    maxInteractionPasses: 7,
    maxClicks: 220,
    clickDelayMs: 260,
    pageSettlingDelayMs: 1700
  });
  
  // Auth Modes: 'unAuth', 'credentials', 'token'
  const [authMode, setAuthMode] = useState('unAuth');
  
  // Token state
  const [authMethodType, setAuthMethodType] = useState('JWT');
  const [authToken, setAuthToken] = useState('');

  // Credentials state (Admin / High-Privilege user — used for crawl)
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // BAC Low-Privilege user (used by A01 to test privilege escalation)
  const [lowPrivUsername, setLowPrivUsername] = useState('');
  const [lowPrivPassword, setLowPrivPassword] = useState('');
  
  const [results, setResults] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [scanError, setScanError] = useState(null);

  const profileDefaults = {
    safe: { maxDepth: 2, maxPages: 20, maxInteractionPasses: 3, maxClicks: 60, clickDelayMs: 300, pageSettlingDelayMs: 1200 },
    balanced: { maxDepth: 3, maxPages: 40, maxInteractionPasses: 5, maxClicks: 120, clickDelayMs: 280, pageSettlingDelayMs: 1400 },
    aggressive: { maxDepth: 4, maxPages: 80, maxInteractionPasses: 7, maxClicks: 220, clickDelayMs: 260, pageSettlingDelayMs: 1700 },
    extreme: { maxDepth: 5, maxPages: 140, maxInteractionPasses: 10, maxClicks: 350, clickDelayMs: 220, pageSettlingDelayMs: 2000 }
  };

  const handleProfileChange = (profile) => {
    setCrawlProfile(profile);
    setCrawlOverrides(profileDefaults[profile] || profileDefaults.aggressive);
  };

  const handleRunAssessment = async () => {
    if (!targetUrl) return alert('Enter target URL');
    setIsRunning(true);
    setResults(null);
    setScanError(null);

    // ── Quick backend health check before starting ──────────────────────
    try {
      await fetch('http://localhost:3001/api/health', { method: 'GET', signal: AbortSignal.timeout(3000) });
    } catch {
      setIsRunning(false);
      setScanError('Cannot reach the backend server on port 3001. Please restart the server (run: npm run dev) and try again.');
      return;
    }

    let authMetadata = null;
    if (authMode === 'token') {
      authMetadata = { method: authMethodType, token: authToken };
    } else if (authMode === 'credentials') {
      const basicToken = btoa(`${username}:${password}`);
      authMetadata = { method: 'Basic', token: basicToken };
    }

    // Attach low-priv BAC user if provided (only meaningful for A01/FULL)
    let lowPrivMetadata = null;
    const isA01Scan = selectedCategory.id === 'A01' || selectedCategory.id === 'FULL';
    if (isA01Scan && lowPrivUsername && lowPrivPassword) {
      lowPrivMetadata = { method: 'Basic', token: btoa(`${lowPrivUsername}:${lowPrivPassword}`) };
    }

    try {
      const resp = await fetch('http://localhost:3001/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: scanType === 'passive' ? 'Passive' : selectedCategory.id,
          targetUrl,
          scanType,
          authMode: authMode !== 'unAuth' ? 'Authenticated' : 'Unauthenticated',
          authMetadata,
          lowPrivMetadata,
          crawlProfile,
          crawlOverrides: customCrawl ? crawlOverrides : {}
        })
      });
      const data = await resp.json();
      setResults(data);
    } catch (e) {
      console.error(e);
      setScanError(`Scan failed: ${e.message}. The target may be unreachable or the backend crashed mid-scan.`);
    } finally {
      setIsRunning(false);
    }
  };

  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  const handleGenerateReport = async () => {
    if (!results) return;
    setIsGeneratingReport(true);
    try {
      const resp = await fetch('http://localhost:3001/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(results)
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(errText);
      }
      const blob = await resp.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = downloadUrl;
      a.download = `vapt-report-${new Date().toISOString().replace(/[:.]/g, '-')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (e) {
      alert(`Report generation failed: ${e.message}`);
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <>
      <div className="top-header">
        <h2>Scanner Configuration</h2>
      </div>

      <div className="card glass-panel" style={{ maxWidth: '800px', marginBottom: '2rem' }}>
        <div className="input-group">
          <label className="input-label">Target URL (Root node for Site Mapping)</label>
          <input 
            type="url" 
            className="input-field" 
            placeholder="https://target.example.com"
            value={targetUrl}
            onChange={e => setTargetUrl(e.target.value)}
          />
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            The target mapper will safely extract up to 5 same-domain endpoints from this root URL.
          </span>
        </div>

        {/* Scan Type Toggle */}
        <div style={{ display: 'flex', gap: '2rem', margin: '1.5rem 0', flexWrap: 'wrap' }}>
          <div>
            <span className="input-label" style={{ display: 'block', marginBottom: '0.5rem' }}>Scan Type:</span>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <button 
                className={`btn ${scanType === 'passive' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setScanType('passive')}
              >
                <Eye size={16} /> Passive Recon
              </button>
              <button 
                className={`btn ${scanType === 'active' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setScanType('active')}
              >
                <Activity size={16} /> Active Heuristics
              </button>
            </div>
          </div>
          
          {scanType === 'active' && (
            <div>
              <span className="input-label" style={{ display: 'block', marginBottom: '0.5rem' }}>Target OWASP Module:</span>
              <select 
                className="input-field select-field"
                value={selectedCategory.id}
                onChange={e => setSelectedCategory(CATEGORIES.find(c => c.id === e.target.value))}
                style={{ width: '300px' }}
              >
                {CATEGORIES.map(cat => (
                  <option key={cat.id} value={cat.id}>{cat.id} - {cat.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="card test-item" style={{ marginTop: '1rem' }}>
          <div className="input-group">
            <label className="input-label">Crawl Strength Profile</label>
            <select
              className="input-field select-field"
              value={crawlProfile}
              onChange={e => handleProfileChange(e.target.value)}
              style={{ width: '320px' }}
            >
              <option value="safe">Safe (light crawl)</option>
              <option value="balanced">Balanced</option>
              <option value="aggressive">Aggressive (recommended)</option>
              <option value="extreme">Extreme (maximum coverage)</option>
            </select>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
              Extreme mode explores many nested menus/options and may take longer.
            </span>
          </div>

          <div style={{ marginTop: '1rem', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <input
              id="custom-crawl-options"
              type="checkbox"
              checked={customCrawl}
              onChange={e => setCustomCrawl(e.target.checked)}
            />
            <label htmlFor="custom-crawl-options" className="input-label" style={{ margin: 0 }}>
              Enable custom crawl controls
            </label>
          </div>

          {customCrawl && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(160px, 1fr))', gap: '0.8rem', marginTop: '1rem' }}>
              {[
                ['maxDepth', 'Max depth'],
                ['maxPages', 'Max pages'],
                ['maxInteractionPasses', 'Interaction passes'],
                ['maxClicks', 'Max clicks'],
                ['clickDelayMs', 'Click delay (ms)'],
                ['pageSettlingDelayMs', 'Page settle delay (ms)']
              ].map(([key, label]) => (
                <div key={key} className="input-group" style={{ marginBottom: 0 }}>
                  <label className="input-label">{label}</label>
                  <input
                    type="number"
                    min="1"
                    className="input-field"
                    value={crawlOverrides[key]}
                    onChange={e => {
                      const value = Number(e.target.value);
                      setCrawlOverrides(prev => ({ ...prev, [key]: Number.isFinite(value) && value > 0 ? value : 1 }));
                    }}
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Auth Mode Toggle */}
        <div style={{ margin: '1.5rem 0' }}>
          <span className="input-label" style={{ display: 'block', marginBottom: '0.5rem' }}>Authentication Context:</span>
          <div style={{ display: 'flex', gap: '1rem' }}>
             <button 
                className={`btn ${authMode === 'unAuth' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setAuthMode('unAuth')}
              >
                <Unlock size={16} /> Unauthenticated
              </button>
              <button 
                className={`btn ${authMode === 'credentials' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setAuthMode('credentials')}
              >
                <Key size={16} /> Username/Password
              </button>
              <button 
                className={`btn ${authMode === 'token' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setAuthMode('token')}
              >
                <Hash size={16} /> API Token / Cookie
              </button>
          </div>
        </div>

        {/* Auth Inputs */}
        {authMode === 'credentials' && (
          <div className="card test-item" style={{ marginTop: '1rem' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 600, marginBottom: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              🔑 Admin / Privileged Account (used for crawling)
            </div>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <div className="input-group" style={{ flex: 1 }}>
                <label className="input-label">Username</label>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="admin@example.com"
                  value={username}
                  onChange={e => setUsername(e.target.value)}
                />
              </div>
              <div className="input-group" style={{ flex: 1 }}>
                <label className="input-label">Password</label>
                <input 
                  type="password" 
                  className="input-field" 
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
              </div>
            </div>

            {(selectedCategory.id === 'A01' || selectedCategory.id === 'FULL' || scanType === 'passive') && (
              <>
                <div style={{ margin: '1.2rem 0 0.75rem', borderTop: '1px solid var(--border)', paddingTop: '1rem', fontSize: '0.75rem', color: '#f59e0b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  ⚠️ BAC Test: Low-Privilege Account (optional but recommended)
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                  The engine will crawl as Admin, then replay access to those endpoints as this low-privilege user to check for vertical privilege escalation.
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                  <div className="input-group" style={{ flex: 1 }}>
                    <label className="input-label">Low-Priv Username</label>
                    <input 
                      type="text" 
                      className="input-field"
                      placeholder="user@example.com"
                      value={lowPrivUsername}
                      onChange={e => setLowPrivUsername(e.target.value)}
                    />
                  </div>
                  <div className="input-group" style={{ flex: 1 }}>
                    <label className="input-label">Low-Priv Password</label>
                    <input 
                      type="password" 
                      className="input-field"
                      value={lowPrivPassword}
                      onChange={e => setLowPrivPassword(e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {authMode === 'token' && (
          <div className="card test-item" style={{ marginTop: '1rem', display: 'flex', gap: '1rem' }}>
            <div className="input-group" style={{ flex: 1 }}>
              <label className="input-label">Authentication Method</label>
              <select 
                className="input-field select-field"
                value={authMethodType}
                onChange={e => setAuthMethodType(e.target.value)}
              >
                <option value="JWT">JWT Header (Bearer)</option>
                <option value="Session_Cookie">Session Cookie</option>
                <option value="OAuth">OAuth Token</option>
              </select>
            </div>
            <div className="input-group" style={{ flex: 2 }}>
              <label className="input-label">Token Value</label>
              <input 
                type="password" 
                className="input-field" 
                placeholder="Enter short-lived token..."
                value={authToken}
                onChange={e => setAuthToken(e.target.value)}
              />
            </div>
          </div>
        )}

        <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <button 
            className="btn btn-primary" 
            onClick={handleRunAssessment}
            disabled={isRunning || !targetUrl}
            style={{ flex: '1', minWidth: '200px' }}
          >
            {isRunning ? 'Running Map & Scan...' : <><Play size={16} /> Run Full Suite Map & Scan</>}
          </button>

          {/* PDF only enabled when scan produced REAL results (not an error state) */}
          {(() => {
            const hasRealResults = results && results.status !== 'Error';
            return (
              <button 
                className="btn"
                onClick={handleGenerateReport}
                disabled={!hasRealResults || isGeneratingReport}
                title={
                  !results ? 'Run a scan first' :
                  results.status === 'Error' ? 'Scan encountered an error — no valid results to report' :
                  'Download PDF report of latest scan'
                }
                style={{
                  flex: '1',
                  minWidth: '200px',
                  background: hasRealResults 
                    ? 'linear-gradient(135deg, #dc2626, #b91c1c)'
                    : 'var(--surface)',
                  color: hasRealResults ? '#fff' : 'var(--text-muted)',
                  border: hasRealResults ? 'none' : '1px solid var(--border)',
                  cursor: (hasRealResults && !isGeneratingReport) ? 'pointer' : 'not-allowed',
                  opacity: hasRealResults ? 1 : 0.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  padding: '0.75rem 1.5rem',
                  borderRadius: '8px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  transition: 'all 0.2s ease'
                }}
              >
                <FileText size={16} />
                {isGeneratingReport ? 'Generating PDF...' : hasRealResults ? 'Download PDF Report' : 'PDF Report (Scan First)'}
              </button>
            );
          })()}
        </div>
      </div>

      {/* Scan Error Banner */}
      {scanError && (
        <div style={{
          marginTop: '1.5rem',
          padding: '1rem 1.25rem',
          background: 'rgba(220,38,38,0.12)',
          border: '1px solid #dc2626',
          borderRadius: '10px',
          color: '#fca5a5',
          fontWeight: 500,
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem'
        }}>
          <span style={{ fontSize: '1.2rem', flexShrink: 0 }}>&#9888;</span>
          <div>
            <div style={{ fontWeight: 700, marginBottom: '0.25rem', color: '#f87171' }}>Backend Error</div>
            {scanError}
          </div>
          <button
            onClick={() => setScanError(null)}
            style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#f87171', cursor: 'pointer', fontSize: '1rem', flexShrink: 0 }}
          >&times;</button>
        </div>
      )}

      {results && results.status !== 'Error' && <ResultsView results={results} />}
    </>
  );
}
