import React from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import { ShieldOff } from 'lucide-react';

export default function BlockedScreen({ reason, onLogout }) {
  const handleLogout = async () => {
    try { await axios.get(`${API}/auth/logout`); } catch (_) {}
    onLogout();
  };

  return (
    <div className="app-shell" style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-base)', padding: 20,
    }}>
      <div className="card" style={{ maxWidth: 420, width: '100%', textAlign: 'center', padding: 32 }}>
        <div style={{
          width: 56, height: 56, borderRadius: '50%', margin: '0 auto 18px',
          background: 'rgba(248,113,113,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <ShieldOff size={26} color="var(--red)" />
        </div>
        <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 10 }}>
          Account Temporarily Blocked
        </h2>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, marginBottom: reason ? 10 : 22 }}>
          Your account has been temporarily blocked by an administrator. If you believe this is a mistake, please contact support.
        </p>
        {reason && (
          <p style={{ fontSize: 12, color: 'var(--text-muted)', background: 'var(--bg-base)', border: '1px solid var(--bg-border)', borderRadius: 8, padding: '8px 12px', marginBottom: 22 }}>
            Reason given: {reason}
          </p>
        )}
        <button className="btn btn-secondary" style={{ width: '100%', justifyContent: 'center' }} onClick={handleLogout}>
          Log out
        </button>
      </div>
    </div>
  );
}
