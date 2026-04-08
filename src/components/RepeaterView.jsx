import React, { useState } from 'react';
import { Send, Repeat, Plus, Trash2 } from 'lucide-react';

export default function RepeaterView() {
  const [method, setMethod] = useState('GET');
  const [url, setUrl] = useState('');
  const [headers, setHeaders] = useState([{ key: 'User-Agent', value: 'Defensive-VAPT-Requester/1.0' }]);
  const [body, setBody] = useState('');
  
  const [response, setResponse] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const addHeader = () => setHeaders([...headers, { key: '', value: '' }]);
  const updateHeader = (index, field, val) => {
    const newHeaders = [...headers];
    newHeaders[index][field] = val;
    setHeaders(newHeaders);
  };
  const removeHeader = (index) => {
    setHeaders(headers.filter((_, i) => i !== index));
  };

  const handleSend = async () => {
    if (!url) return alert('Enter target URL');
    setIsLoading(true);
    setResponse(null);

    // Convert headers array to object
    const headersObj = {};
    headers.forEach(h => {
      if (h.key.trim() !== '') {
        headersObj[h.key] = h.value;
      }
    });

    try {
      const resp = await fetch('http://localhost:3001/api/repeater', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method, url, headers: headersObj, body })
      });
      const data = await resp.json();
      setResponse(data);
    } catch (e) {
      setResponse({ status: 500, statusText: 'Connection Error', headers: {}, data: e.message });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <div className="top-header">
        <h2><Repeat size={24} style={{ marginRight: '8px', verticalAlign: 'middle' }}/> Repeater</h2>
      </div>

      <div style={{ display: 'flex', gap: '2rem', height: 'calc(100vh - 180px)' }}>
        {/* Request Pane */}
        <div className="card glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem', overflowY: 'auto' }}>
          <h3 style={{ marginBottom: '1rem', color: 'var(--accent)' }}>Request</h3>
          
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
            <select 
              className="input-field select-field" 
              style={{ width: '120px' }}
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              <option>GET</option>
              <option>POST</option>
              <option>PUT</option>
              <option>DELETE</option>
              <option>PATCH</option>
              <option>OPTIONS</option>
              <option>HEAD</option>
            </select>
            <input 
              type="url" 
              className="input-field" 
              style={{ flex: 1 }}
              placeholder="https://example.com/api"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
            <button className="btn btn-primary" onClick={handleSend} disabled={isLoading || !url}>
              <Send size={16} /> {isLoading ? '...' : 'Send'}
            </button>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
              <span className="input-label">Headers</span>
              <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={addHeader}>
                <Plus size={12} /> Add
              </button>
            </div>
            {headers.map((h, i) => (
              <div key={i} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="Header-Name" 
                  style={{ flex: 1, padding: '0.4rem' }}
                  value={h.key}
                  onChange={(e) => updateHeader(i, 'key', e.target.value)}
                />
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="Value" 
                  style={{ flex: 2, padding: '0.4rem' }}
                  value={h.value}
                  onChange={(e) => updateHeader(i, 'value', e.target.value)}
                />
                <button className="btn btn-danger" style={{ padding: '0.4rem' }} onClick={() => removeHeader(i)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <span className="input-label" style={{ marginBottom: '0.5rem' }}>Body</span>
            <textarea 
              className="input-field" 
              style={{ flex: 1, resize: 'none', fontFamily: 'monospace' }}
              placeholder="Request body (usually for POST/PUT)..."
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
        </div>

        {/* Response Pane */}
        <div className="card glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem', overflowY: 'auto' }}>
          <h3 style={{ marginBottom: '1rem', color: 'var(--success)' }}>Response</h3>
          
          {response ? (
            <>
              <div style={{ padding: '1rem', background: '#010409', borderRadius: '6px', marginBottom: '1rem', border: '1px solid var(--border-color)' }}>
                <div style={{ fontWeight: 'bold', color: response.status < 400 ? 'var(--success)' : 'var(--danger)', marginBottom: '0.5rem' }}>
                  HTTP/1.1 {response.status} {response.statusText}
                </div>
                {Object.entries(response.headers).map(([k, v]) => (
                  <div key={k} style={{ fontFamily: 'monospace', fontSize: '0.85rem' }}>
                    <span style={{ color: 'var(--accent)' }}>{k}:</span> {v}
                  </div>
                ))}
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <span className="input-label" style={{ marginBottom: '0.5rem' }}>Body</span>
                <textarea 
                  className="input-field" 
                  readOnly 
                  style={{ flex: 1, resize: 'none', fontFamily: 'monospace', backgroundColor: '#010409' }}
                  value={typeof response.data === 'string' ? response.data : JSON.stringify(response.data, null, 2)}
                />
              </div>
            </>
          ) : (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
              Send a request to see the response...
            </div>
          )}
        </div>
      </div>
    </>
  );
}
