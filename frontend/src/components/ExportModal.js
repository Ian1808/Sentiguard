import React, { useState, useMemo } from 'react';
import { X, FileText, FileSpreadsheet, Download } from 'lucide-react';

const RISK_COLORS = { HIGH: '#f87171', MEDIUM: '#fbbf24', LOW: '#4ade80' };

const SORT_OPTIONS = [
  { id: 'risk_desc', label: 'Risk: High → Low' },
  { id: 'risk_asc', label: 'Risk: Low → High' },
  { id: 'date_desc', label: 'Date: Newest first' },
  { id: 'date_asc', label: 'Date: Oldest first' },
];

const RISK_RANK = { HIGH: 3, MEDIUM: 2, LOW: 1 };

function sortScans(scans, sortId) {
  const arr = [...scans];
  switch (sortId) {
    case 'risk_desc':
      return arr.sort((a, b) => (RISK_RANK[b.risk_level] || 0) - (RISK_RANK[a.risk_level] || 0) || (b.risk_score - a.risk_score));
    case 'risk_asc':
      return arr.sort((a, b) => (RISK_RANK[a.risk_level] || 0) - (RISK_RANK[b.risk_level] || 0) || (a.risk_score - b.risk_score));
    case 'date_asc':
      return arr.sort((a, b) => (a.ts || 0) - (b.ts || 0));
    default: // date_desc
      return arr.sort((a, b) => (b.ts || 0) - (a.ts || 0));
  }
}

export default function ExportModal({ scanHistory, onClose, onExport }) {
  const [format, setFormat] = useState('pdf');
  const [sortId, setSortId] = useState('risk_desc');
  const [riskFilter, setRiskFilter] = useState({ HIGH: true, MEDIUM: true, LOW: true });
  // Individual overrides on top of the risk filter — lets someone uncheck
  // one specific email without losing the rest of that risk tier.
  const [excluded, setExcluded] = useState(new Set());

  const filtered = useMemo(
    () => scanHistory.filter(s => riskFilter[s.risk_level] && !excluded.has(s.ts)),
    [scanHistory, riskFilter, excluded]
  );
  const sorted = useMemo(() => sortScans(filtered, sortId), [filtered, sortId]);

  const counts = {
    HIGH: scanHistory.filter(s => s.risk_level === 'HIGH').length,
    MEDIUM: scanHistory.filter(s => s.risk_level === 'MEDIUM').length,
    LOW: scanHistory.filter(s => s.risk_level === 'LOW').length,
  };

  const toggleRisk = (level) => setRiskFilter(prev => ({ ...prev, [level]: !prev[level] }));
  const toggleOne = (ts) => setExcluded(prev => {
    const next = new Set(prev);
    next.has(ts) ? next.delete(ts) : next.add(ts);
    return next;
  });

  const handleExport = () => {
    if (!sorted.length) return;
    onExport(format, sorted);
    onClose();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--bg-border)', borderRadius: 14, width: '100%', maxWidth: 560, maxHeight: '88vh', margin: '0 10px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>

        {/* Header */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--bg-border)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)' }}>Export Report</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{sorted.length} of {scanHistory.length} scans selected</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>

          {/* Format */}
          <div style={{ marginBottom: 18 }}>
            <div className="section-label" style={{ marginBottom: 8 }}>Format</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {[
                { id: 'pdf', label: 'PDF', icon: <FileText size={14} /> },
                { id: 'csv', label: 'CSV', icon: <FileSpreadsheet size={14} /> },
              ].map(f => (
                <button key={f.id} onClick={() => setFormat(f.id)}
                  style={{
                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                    padding: '9px 12px', borderRadius: 8, cursor: 'pointer', fontSize: 12, fontWeight: 600,
                    border: format === f.id ? '1px solid var(--accent)' : '1px solid var(--bg-border)',
                    background: format === f.id ? 'var(--accent-glow)' : 'var(--bg-elevated)',
                    color: format === f.id ? 'var(--accent-light)' : 'var(--text-secondary)',
                  }}>
                  {f.icon} {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Sort */}
          <div style={{ marginBottom: 18 }}>
            <div className="section-label" style={{ marginBottom: 8 }}>Sort Order</div>
            <select value={sortId} onChange={e => setSortId(e.target.value)}
              style={{
                width: '100%', padding: '9px 12px', borderRadius: 8, fontSize: 12,
                background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', color: 'var(--text-secondary)',
              }}>
              {SORT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>

          {/* Risk filter */}
          <div style={{ marginBottom: 14 }}>
            <div className="section-label" style={{ marginBottom: 8 }}>Include Risk Levels</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {['HIGH', 'MEDIUM', 'LOW'].map(level => (
                <button key={level} onClick={() => toggleRisk(level)}
                  style={{
                    flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                    padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                    border: riskFilter[level] ? `1px solid ${RISK_COLORS[level]}55` : '1px solid var(--bg-border)',
                    background: riskFilter[level] ? `${RISK_COLORS[level]}14` : 'var(--bg-elevated)',
                    opacity: counts[level] ? 1 : 0.4,
                  }}
                  disabled={!counts[level]}>
                  <span style={{ fontSize: 11, fontWeight: 700, color: riskFilter[level] ? RISK_COLORS[level] : 'var(--text-muted)' }}>{level}</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{counts[level]} scans</span>
                </button>
              ))}
            </div>
          </div>

          {/* Individual selection list */}
          <div>
            <div className="section-label" style={{ marginBottom: 8 }}>
              Fine-tune Selection ({sorted.length} included)
            </div>
            <div style={{ border: '1px solid var(--bg-border)', borderRadius: 8, maxHeight: 220, overflowY: 'auto' }}>
              {sortScans(scanHistory.filter(s => riskFilter[s.risk_level]), sortId).map((s, i) => {
                const isExcluded = excluded.has(s.ts);
                return (
                  <label key={s.ts || i} style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', fontSize: 11,
                    borderBottom: '1px solid var(--bg-border)', cursor: 'pointer',
                    opacity: isExcluded ? 0.45 : 1,
                  }}>
                    <input type="checkbox" checked={!isExcluded} onChange={() => toggleOne(s.ts)} style={{ flexShrink: 0 }} />
                    <span style={{
                      fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 99, flexShrink: 0,
                      color: RISK_COLORS[s.risk_level], background: `${RISK_COLORS[s.risk_level]}1a`,
                    }}>{s.risk_level}</span>
                    <span style={{ flex: 1, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.subject || '(No Subject)'}
                    </span>
                  </label>
                );
              })}
              {!scanHistory.filter(s => riskFilter[s.risk_level]).length && (
                <div style={{ padding: 16, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                  No scans match the selected risk levels.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid var(--bg-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn btn-secondary" onClick={onClose} style={{ fontSize: 12 }}>Cancel</button>
          <button className="btn btn-primary" onClick={handleExport} disabled={!sorted.length}
            style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Download size={13} /> Export {sorted.length ? `(${sorted.length})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
