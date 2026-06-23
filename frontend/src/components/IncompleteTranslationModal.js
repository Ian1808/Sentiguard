import React from 'react';
import { Globe } from 'lucide-react';

export default function IncompleteTranslationModal({ onClose }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="card fade-in" style={{ maxWidth: 380, width: '100%', textAlign: 'center', padding: 24 }}>
        <div style={{
          width: 48, height: 48, borderRadius: '50%', margin: '0 auto 14px',
          background: 'var(--accent-glow)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Globe size={22} color="var(--accent-light)" />
        </div>
        <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>
          Bahasa Malaysia masih tidak lengkap
        </h3>
        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 20 }}>
          Navigasi utama dan tajuk halaman kini dalam Bahasa Malaysia, tetapi sebahagian teks
          (penerangan, mesej ralat, dll.) masih dalam Bahasa Inggeris buat masa ini.
          <br /><br />
          <span style={{ color: 'var(--text-muted)', fontSize: 11.5 }}>
            (Main navigation and page titles are now in Bahasa Malaysia, but some text —
            descriptions, error messages, etc. — is still in English for now.)
          </span>
        </p>
        <button className="btn btn-primary" style={{ width: '100%', justifyContent: 'center' }} onClick={onClose}>
          Faham / Got it
        </button>
      </div>
    </div>
  );
}
