import React from 'react';
import { AlertOctagon, CheckCircle2 } from 'lucide-react';

export default function DisclaimerModal({ onAccept }) {
  return (
    <div className="modal-overlay">
      <div className="modal-content glass-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '1rem' }}>
          <AlertOctagon size={32} color="var(--danger)" />
          <h2 style={{ color: 'var(--danger)' }}>Authorization Notice</h2>
        </div>

        <p style={{ marginBottom: '1.5rem' }}>
          This VAPT utility is intended <strong>ONLY for authorized security assessments</strong> of owned or permitted applications. 
          Execution of any module against infrastructure or applications you do not explicitly own or have written permission to test is strictly prohibited.
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '2rem' }}>
          <button 
            className="btn btn-primary" 
            onClick={onAccept}
          >
            <CheckCircle2 size={18} />
            I Agree
          </button>
        </div>
      </div>
    </div>
  );
}
