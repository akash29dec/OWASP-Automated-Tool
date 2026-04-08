import React, { useState } from 'react';
import { Type, Cpu, ArrowRightLeft } from 'lucide-react';

export default function DecoderView() {
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');

  const processData = (operation) => {
    try {
      let result = '';
      switch (operation) {
        case 'b64_enc': result = btoa(input); break;
        case 'b64_dec': result = atob(input); break;
        case 'url_enc': result = encodeURIComponent(input); break;
        case 'url_dec': result = decodeURIComponent(input); break;
        case 'hex_enc': 
          result = Array.from(input).map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(''); 
          break;
        case 'hex_dec': 
          result = input.match(/.{1,2}/g)?.map(byte => String.fromCharCode(parseInt(byte, 16))).join('') || ''; 
          break;
        case 'html_enc': 
          result = input.replace(/[&<>"']/g, m => {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]
          });
          break;
        case 'html_dec': 
          result = input.replace(/&amp;|&lt;|&gt;|&quot;|&#39;/g, m => {
            return { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }[m]
          });
          break;
      }
      setOutput(result);
    } catch (e) {
      setOutput('Error: ' + e.message);
    }
  };

  return (
    <>
      <div className="top-header">
        <h2><Cpu size={24} style={{ marginRight: '8px', verticalAlign: 'middle' }}/> Decoder</h2>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', height: 'calc(100vh - 180px)' }}>
        
        {/* Input */}
        <div className="card glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <h3 style={{ color: 'var(--text-main)', fontSize: '1rem' }}><Type size={16} /> Input text</h3>
            <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem' }} onClick={() => setInput('')}>Clear</button>
          </div>
          <textarea 
            className="input-field" 
            style={{ flex: 1, resize: 'none', fontFamily: 'monospace', fontSize: '0.95rem' }}
            placeholder="Paste text here to encode or decode..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
        </div>

        {/* Controls */}
        <div className="card glass-panel" style={{ padding: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>Base64</span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-primary" onClick={() => processData('b64_enc')}>Encode</button>
              <button className="btn btn-outline" onClick={() => processData('b64_dec')}>Decode</button>
            </div>
          </div>
          <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 0.5rem' }}></div>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>URL</span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-primary" onClick={() => processData('url_enc')}>Encode</button>
              <button className="btn btn-outline" onClick={() => processData('url_dec')}>Decode</button>
            </div>
          </div>
          <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 0.5rem' }}></div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>Hex</span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-primary" onClick={() => processData('hex_enc')}>Encode</button>
              <button className="btn btn-outline" onClick={() => processData('hex_dec')}>Decode</button>
            </div>
          </div>
          <div style={{ width: '1px', background: 'var(--border-color)', margin: '0 0.5rem' }}></div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>HTML Entities</span>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="btn btn-primary" onClick={() => processData('html_enc')}>Encode</button>
              <button className="btn btn-outline" onClick={() => processData('html_dec')}>Decode</button>
            </div>
          </div>
        </div>

        {/* Output */}
        <div className="card glass-panel" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
            <h3 style={{ color: 'var(--accent)', fontSize: '1rem' }}><ArrowRightLeft size={16} /> Output</h3>
            <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem' }} onClick={() => { setInput(output); setOutput(''); }}>
              Move Output to Input
            </button>
          </div>
          <textarea 
            className="input-field" 
            readOnly 
            style={{ flex: 1, resize: 'none', fontFamily: 'monospace', fontSize: '0.95rem', backgroundColor: '#010409' }}
            value={output}
          />
        </div>

      </div>
    </>
  );
}
