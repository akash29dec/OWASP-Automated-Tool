import React, { useState } from 'react';
import { Shield, Activity, Repeat, Cpu, Network } from 'lucide-react';
import ScannerView from './ScannerView';
import RepeaterView from './RepeaterView';
import DecoderView from './DecoderView';

import ProxyView from './ProxyView';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('scanner'); // 'scanner', 'repeater', 'decoder', 'proxy'

  const renderContent = () => {
    switch (activeTab) {
      case 'scanner': return <ScannerView />;
      case 'repeater': return <RepeaterView />;
      case 'decoder': return <DecoderView />;
      case 'proxy': return <ProxyView />;
      default: return <ScannerView />;
    }
  };

  return (
    <div className="app-container">
      <div className="sidebar" style={{ width: '260px' }}>
        <div className="sidebar-header">
          <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent)', fontSize: '1.2rem' }}>
            <Shield size={24} />
            Defensive Prox
          </h1>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>
            VAPT Utility Engine
          </p>
        </div>
        
        <div className="sidebar-nav">
          <div style={{ padding: '0 1.5rem 0.5rem', fontSize: '0.75rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 600 }}>
            Tools
          </div>
          
          <div 
            className={`nav-item ${activeTab === 'scanner' ? 'active' : ''}`}
            onClick={() => setActiveTab('scanner')}
          >
            <Activity size={16} /> Scanner (Active/Passive)
          </div>
          
          <div 
            className={`nav-item ${activeTab === 'repeater' ? 'active' : ''}`}
            onClick={() => setActiveTab('repeater')}
          >
            <Repeat size={16} /> Repeater
          </div>
          
          <div 
            className={`nav-item ${activeTab === 'decoder' ? 'active' : ''}`}
            onClick={() => setActiveTab('decoder')}
          >
            <Cpu size={16} /> Decoder
          </div>

          <div 
            className={`nav-item ${activeTab === 'proxy' ? 'active' : ''}`}
            onClick={() => setActiveTab('proxy')}
          >
            <Network size={16} /> Proxy (Intercept)
          </div>
        </div>
      </div>

      <div className="main-content">
        {renderContent()}
      </div>
    </div>
  );
}
