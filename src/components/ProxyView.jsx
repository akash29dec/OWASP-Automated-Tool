import React, { useState, useEffect, useRef } from 'react';
import { Network, PauseCircle, PlayCircle, EyeOff, Send, Trash2 } from 'lucide-react';
import { io } from 'socket.io-client';

let socket;

export default function ProxyView() {
  const [activeTab, setActiveTab] = useState('intercept'); // 'intercept' or 'history'
  const [isIntercepting, setIsIntercepting] = useState(false);
  const [proxyPort, setProxyPort] = useState(8080);
  const [history, setHistory] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [selectedInterceptId, setSelectedInterceptId] = useState(null);
  const [viewHistoryItem, setViewHistoryItem] = useState(null);
  const [historyFilter, setHistoryFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [editHeaders, setEditHeaders] = useState('');
  const [editBody, setEditBody] = useState('');
  const selectedInterceptIdRef = useRef(null);

  useEffect(() => {
    selectedInterceptIdRef.current = selectedInterceptId;
  }, [selectedInterceptId]);

  useEffect(() => {
    socket = io('http://localhost:3001');

    socket.on('proxy_status', (data) => {
      setIsIntercepting(data.isIntercepting);
      if (data.port) setProxyPort(data.port);
    });

    socket.on('history_item', (item) => {
      setHistory(prev => [item, ...prev].slice(0, 300));
    });

    socket.on('intercepted_request', (reqData) => {
      setPendingRequests(prev => {
        const next = [...prev, reqData];
        if (!selectedInterceptIdRef.current) {
          setSelectedInterceptId(reqData.id);
          setEditHeaders(JSON.stringify(reqData.headers || {}, null, 2));
          setEditBody(reqData.body || '');
        }
        return next;
      });
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const selectInterceptRequest = (req) => {
    setSelectedInterceptId(req.id);
    setEditHeaders(JSON.stringify(req.headers || {}, null, 2));
    setEditBody(req.body || '');
  };

  const selectedIntercept = pendingRequests.find(r => r.id === selectedInterceptId) || null;
  const filteredHistory = history.filter(item => {
    const methodOk = methodFilter === 'ALL' || (item.method || 'UNKNOWN').toUpperCase() === methodFilter;
    const text = `${item.host || ''} ${item.url || ''} ${item.method || ''}`.toLowerCase();
    const searchOk = !historyFilter || text.includes(historyFilter.toLowerCase());
    return methodOk && searchOk;
  });

  const toggleIntercept = async () => {
    const newState = !isIntercepting;
    try {
      await fetch('http://localhost:3001/api/proxy/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: newState })
      });
      setIsIntercepting(newState);
      if (!newState) {
        setPendingRequests([]);
        setSelectedInterceptId(null);
        setEditHeaders('');
        setEditBody('');
      }
    } catch (e) {
      console.error('Failed to toggle intercept:', e);
    }
  };

  const clearHistory = () => {
    setHistory([]);
    setViewHistoryItem(null);
  };

  const handleInterceptAction = async (action) => {
    if (!selectedIntercept) return;
    const currentReq = selectedIntercept;
    
    let parsedHeaders = currentReq.headers;
    if (action === 'forward') {
      try {
        parsedHeaders = JSON.parse(editHeaders);
      } catch {
        alert('Invalid JSON formatting in headers. Forwarding with original headers.');
      }
    }

    try {
      await fetch('http://localhost:3001/api/proxy/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: currentReq.id,
          action,
          modifiedHeaders: parsedHeaders,
          modifiedBody: editBody
        })
      });
      setPendingRequests(prev => {
        const next = prev.filter(r => r.id !== currentReq.id);
        if (next.length > 0) {
          const nextReq = next[0];
          setSelectedInterceptId(nextReq.id);
          setEditHeaders(JSON.stringify(nextReq.headers || {}, null, 2));
          setEditBody(nextReq.body || '');
        } else {
          setSelectedInterceptId(null);
          setEditHeaders('');
          setEditBody('');
        }
        return next;
      });
    } catch (e) {
      console.error('Action failed:', e);
    }
  };

  const handleBulkAction = async (action) => {
    if (pendingRequests.length === 0) return;
    for (const req of pendingRequests) {
      try {
        await fetch('http://localhost:3001/api/proxy/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: req.id,
            action,
            modifiedHeaders: req.headers,
            modifiedBody: req.body || ''
          })
        });
      } catch (e) {
        console.error(`Bulk ${action} failed for ${req.id}:`, e);
      }
    }
    setPendingRequests([]);
    setSelectedInterceptId(null);
    setEditHeaders('');
    setEditBody('');
  };

  const copySelectedAsRaw = async () => {
    if (!selectedIntercept) return;
    const startLine = `${selectedIntercept.method} ${selectedIntercept.url} HTTP/1.1`;
    const hostLine = `Host: ${selectedIntercept.host || ''}`;
    const headerLines = Object.entries(selectedIntercept.headers || {}).map(([k, v]) => `${k}: ${v}`);
    const raw = [startLine, hostLine, ...headerLines, '', editBody || ''].join('\n');
    try {
      await navigator.clipboard.writeText(raw);
      alert('Raw request copied to clipboard.');
    } catch {
      alert('Clipboard copy failed on this browser context.');
    }
  };

  return (
    <div style={{ height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div className="top-header" style={{ marginBottom: '1rem', gap: '0.8rem', flexWrap: 'wrap' }}>
        <h2><Network size={24} style={{ marginRight: '8px', verticalAlign: 'middle' }}/> Proxy Engine</h2>
        
        <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', minWidth: 0 }}>
          <button 
            className="btn btn-outline"
            style={{ fontSize: '0.8rem', padding: '0.3rem 0.6rem', color: 'var(--accent)', borderColor: 'var(--accent)' }}
            onClick={async () => {
              try {
                await fetch('http://localhost:3001/api/proxy/browser', { method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{}' });
              } catch (err) {
                console.error('Embedded browser launch failed:', err);
                alert('Launch failed. Check backend logs.');
              }
            }}
          >
            Launch Browser
          </button>
          
          <button 
            className="btn btn-outline"
            style={{ fontSize: '0.8rem', padding: '0.3rem 0.6rem' }}
            onClick={() => window.open('http://localhost:3001/api/proxy/cert', '_blank')}
          >
            CA Cert
          </button>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Port: {proxyPort}</span>
          
          <div style={{ height: '24px', width: '1px', background: 'var(--border-color)', margin: '0 0.5rem' }} />

          {activeTab === 'intercept' && (
            <>
              <button 
                className="btn btn-primary" 
                disabled={!selectedIntercept} 
                onClick={() => handleInterceptAction('forward')}
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}
              >
                <Send size={14} /> Forward
              </button>
              <button 
                className="btn btn-primary" 
                disabled={pendingRequests.length === 0} 
                onClick={() => handleBulkAction('forward')}
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}
              >
                <Send size={14} /> Forward All
              </button>
              <button 
                className="btn btn-danger" 
                disabled={!selectedIntercept} 
                onClick={() => handleInterceptAction('drop')}
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}
              >
                <EyeOff size={14} /> Drop
              </button>
              <button 
                className={`btn ${isIntercepting ? 'btn-danger' : 'btn-outline'}`}
                onClick={toggleIntercept}
                style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }}
              >
                {isIntercepting ? 'Intercept ON' : 'Intercept OFF'}
              </button>
            </>
          )}

          {activeTab === 'history' && (
            <button className="btn btn-outline" style={{ padding: '0.3rem 0.8rem', fontSize: '0.8rem' }} onClick={clearHistory}>
              <Trash2 size={14} /> Clear History
            </button>
          )}
        </div>
      </div>

      <div className="proxy-tabs">
        <div className={`proxy-tab ${activeTab === 'intercept' ? 'active' : ''}`} onClick={() => setActiveTab('intercept')}>Intercept</div>
        <div className={`proxy-tab ${activeTab === 'history' ? 'active' : ''}`} onClick={() => setActiveTab('history')}>HTTP History</div>
      </div>

      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        
        {activeTab === 'history' && (
          <div className="card glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem', margin: 0, overflow: 'hidden' }}>
            <div style={{ display: 'flex', gap: '0.8rem', marginBottom: '1rem' }}>
              <select
                className="input-field select-field"
                value={methodFilter}
                onChange={e => setMethodFilter(e.target.value)}
                style={{ width: '100px', padding: '0.4rem', fontSize: '0.8rem' }}
              >
                <option value="ALL">ALL</option>
                <option value="GET">GET</option>
                <option value="POST">POST</option>
                <option value="PUT">PUT</option>
                <option value="DELETE">DELETE</option>
              </select>
              <input
                className="input-field"
                value={historyFilter}
                onChange={e => setHistoryFilter(e.target.value)}
                placeholder="Filter history..."
                style={{ flex: 1, fontSize: '0.8rem', padding: '0.4rem 0.8rem' }}
              />
            </div>
            
            <div style={{ overflow: 'auto', flex: 1, border: '1px solid var(--border-color)', borderRadius: '4px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', tableLayout: 'fixed' }}>
                <thead style={{ position: 'sticky', top: 0, background: '#0d1117', zIndex: 1 }}>
                  <tr>
                    <th style={{ width: '25%', padding: '0.6rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Host</th>
                    <th style={{ width: '60%', padding: '0.6rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Method / URL</th>
                    <th style={{ width: '15%', padding: '0.6rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHistory.map((item, idx) => (
                    <tr 
                      key={idx} 
                      style={{ 
                        cursor: 'pointer', 
                        background: viewHistoryItem === item ? 'rgba(0, 255, 255, 0.1)' : 'transparent',
                        borderBottom: '1px solid rgba(0, 255, 255, 0.05)'
                      }}
                      onClick={() => setViewHistoryItem(item)}
                    >
                      <td style={{ padding: '0.5rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'monospace' }}>{item.host}</td>
                      <td style={{ padding: '0.5rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'monospace' }}>
                        <span style={{ color: item.method === 'POST' ? 'var(--warning)' : 'var(--accent)', fontWeight: 'bold', marginRight: '5px' }}>{item.method}</span>
                        {item.url}
                      </td>
                      <td style={{ padding: '0.5rem', color: item.status >= 400 ? 'var(--danger)' : item.status ? 'var(--success)' : 'var(--text-muted)' }}>
                        {item.status || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {viewHistoryItem && (
              <div style={{ height: '30%', marginTop: '1rem', background: 'rgba(0,0,0,0.4)', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.4rem 0.8rem', background: 'rgba(0,255,255,0.05)', fontSize: '0.75rem', borderBottom: '1px solid var(--border-color)' }}>
                  <span style={{color: 'var(--accent)'}}>DETAILS: {viewHistoryItem.method} {viewHistoryItem.host}</span>
                  <span style={{ cursor: 'pointer' }} onClick={() => setViewHistoryItem(null)}>CLOSE</span>
                </div>
                <div style={{ flex: 1, overflow: 'auto', padding: '1rem', fontFamily: 'monospace', fontSize: '0.8rem', whiteSpace: 'pre-wrap' }}>
                  <div style={{ color: 'var(--accent)', marginBottom: '0.5rem' }}>--- HEADERS ---</div>
                  {JSON.stringify(viewHistoryItem.headers, null, 2)}
                  <div style={{ color: 'var(--accent)', margin: '1rem 0 0.5rem' }}>--- BODY ---</div>
                  {viewHistoryItem.body || '[Empty Body]'}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'intercept' && (
          <div className="card glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem', margin: 0, overflow: 'hidden' }}>
            {pendingRequests.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                {/* Vertical Pending List - Burp Style */}
                <div style={{ flex: '0 0 150px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '4px', marginBottom: '1rem' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem', tableLayout: 'fixed' }}>
                    <thead style={{ position: 'sticky', top: 0, background: '#0d1117', zIndex: 1 }}>
                      <tr>
                        <th style={{ width: '80px', padding: '0.4rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Method</th>
                        <th style={{ padding: '0.4rem', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>Host / URL</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendingRequests.map(req => (
                        <tr 
                          key={req.id} 
                          style={{ 
                            cursor: 'pointer', 
                            background: selectedInterceptId === req.id ? 'rgba(0, 255, 255, 0.15)' : 'transparent',
                            borderBottom: '1px solid rgba(0, 255, 255, 0.05)'
                          }}
                          onClick={() => selectInterceptRequest(req)}
                        >
                          <td style={{ padding: '0.4rem', fontWeight: 'bold', color: req.method === 'POST' ? 'var(--warning)' : 'var(--accent)' }}>{req.method}</td>
                          <td style={{ padding: '0.4rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'monospace' }}>
                            {req.host}{req.url}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div style={{ 
                  padding: '0.5rem 0.8rem', 
                  background: 'rgba(0,0,0,0.3)', 
                  borderLeft: '3px solid var(--accent)', 
                  marginBottom: '1rem', 
                  fontSize: '0.85rem', 
                  lineHeight: '1.4',
                  fontFamily: 'monospace', 
                  whiteSpace: 'pre-wrap', 
                  wordBreak: 'break-all',
                  height: 'calc(1.4 * 0.85rem * 2 + 1rem)', 
                  overflowY: 'auto',
                  overflowX: 'hidden'
                }}>
                  <span style={{ color: 'var(--accent)', fontWeight: 'bold' }}>SELECTED: {selectedIntercept?.method}</span> {selectedIntercept?.host}{selectedIntercept?.url}
                </div>

                <div style={{ display: 'flex', gap: '1rem', flex: 1, minHeight: 0 }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <label className="input-label" style={{ marginBottom: '0.3rem', fontSize: '0.7rem' }}>Headers</label>
                    <textarea 
                      className="input-field" 
                      style={{ flex: 1, resize: 'none', fontFamily: 'monospace', fontSize: '0.8rem' }}
                      value={editHeaders}
                      onChange={(e) => setEditHeaders(e.target.value)}
                    />
                  </div>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <label className="input-label" style={{ marginBottom: '0.3rem', fontSize: '0.7rem' }}>Body</label>
                    <textarea 
                      className="input-field" 
                      style={{ flex: 1, resize: 'none', fontFamily: 'monospace', fontSize: '0.8rem' }}
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.8rem' }}>
                  <button className="btn btn-outline" style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }} onClick={copySelectedAsRaw}>
                    Copy Raw Request
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', textAlign: 'center' }}>
                <Network size={48} style={{ marginBottom: '1rem', opacity: 0.3 }} />
                <h3 style={{ textShadow: 'none', color: 'var(--text-muted)' }}>{isIntercepting ? 'Intercepting Traffic...' : 'Intercept is Passive'}</h3>
                <p style={{ maxWidth: '400px', fontSize: '0.9rem' }}>
                  {isIntercepting 
                    ? "Point your browser proxy to localhost:8080. Requests will appear here for modification." 
                    : "Requests will pass through without stopping. Toggle Intercept ON to catch them."}
                </p>
                {!isIntercepting && (
                  <button className="btn btn-primary" style={{ marginTop: '1.5rem' }} onClick={toggleIntercept}>
                    Enable Intercept
                  </button>
                )}
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}
