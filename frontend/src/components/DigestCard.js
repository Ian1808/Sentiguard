import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import { ShieldCheck, AlertTriangle } from 'lucide-react';

// Self-contained — fetches its own data so it can be dropped into any
// view without threading extra props through Dashboard.js's already
// large state tree. Silently renders nothing on error/guest mode rather
// than showing a broken card.
export default function DigestCard() {
  const [digest, setDigest] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    axios.get(`${API}/digest`)
      .then(r => setDigest(r.data))
      .catch(() => setError(true));
  }, []);

  if (error || !digest || digest.total_scanned === 0) return null;

  return (
    <div className="card fade-in" style={{
      marginBottom: 16, display: 'flex', alignItems: 'center', gap: 14,
      padding: '14px 18px', flexWrap: 'wrap',
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 10, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: digest.high_risk > 0 ? 'rgba(248,113,113,0.12)' : 'rgba(74,222,128,0.12)',
      }}>
        {digest.high_risk > 0
          ? <AlertTriangle size={18} color="var(--red)" />
          : <ShieldCheck size={18} color="var(--green)" />}
      </div>
      <div style={{ flex: '1 1 240px', minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 2 }}>
          This week: {digest.total_scanned} email{digest.total_scanned === 1 ? '' : 's'} scanned
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
          {digest.high_risk > 0
            ? `SentiGuard caught ${digest.high_risk} high-risk threat${digest.high_risk === 1 ? '' : 's'}`
            : 'No high-risk threats detected'}
          {digest.medium_risk > 0 && ` · ${digest.medium_risk} medium-risk`}
          {digest.top_category && ` · most common: ${digest.top_category}`}
        </div>
      </div>
    </div>
  );
}
