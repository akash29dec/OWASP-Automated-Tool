import React from 'react';
import { HelpCircle, CheckSquare } from 'lucide-react';

export default function ManualVerificationAssistant({ notes }) {
  if (!notes) return null;

  return (
    <div className="test-item" style={{ background: 'rgba(210, 153, 34, 0.05)', borderColor: 'rgba(210, 153, 34, 0.3)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', marginBottom: '1rem' }}>
        <HelpCircle size={20} color="var(--warning)" />
        <h4 style={{ margin: 0, color: 'var(--text-main)' }}>Manual Verification Assistant</h4>
      </div>
      
      <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
        Automated checks indicate a potential misconfiguration. Human verification is required to confirm.
      </p>

      <div style={{ padding: '1rem', background: '#010409', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
        <h5 style={{ color: 'var(--text-main)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <CheckSquare size={14} color="var(--accent)" />
          Verification Checklist
        </h5>
        <ul style={{ paddingLeft: '1.5rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          {notes.map((note, idx) => (
            <li key={idx} style={{ marginBottom: '0.4rem' }}>{note}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
