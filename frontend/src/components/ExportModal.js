import React, { useState, useMemo } from 'react';
import { X, FileText, FileSpreadsheet, Download, CheckSquare, Square } from 'lucide-react';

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

// Give every scan a stable, unique key — `ts` alone isn't guaranteed unique
// (two scans could land in the same millisecond), which was causing the
// selection state to behave unpredictably when toggling individual rows.
function withKeys(scans) {
  return scans.map((s, i) => ({ ...s, _key: `${s.email_id || 'x'}_${s.ts || 0}_${i}` }));
}

export default function ExportModal({ scanHistory, onClose, onExport }) {
  const [format, setFormat] = useState('pdf');
  const [sortId, setSortId] = useState('risk_desc');
  const [charts, setCharts] = useState(new Set(['risk_pie']));

  const toggleChart = (id) => setCharts(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const keyedHistory = useMemo(() => withKeys(scanHistory), [scanHistory]);

  // Single source of truth: which scans are selected, by their stable key.
  // Starts with everything selected — exporting "everything by default,
  // narrow down if you want" is the expected behavior.
  const [selected, setSelected] = useState(() => new Set(keyedHistory.map(s => s._key)));

  const sortedAll = useMemo(() => sortScans(keyedHistory, sortId), [keyedHistory, sortId]);
  const sortedSelected = useMemo(() => sortedAll.filter(s => selected.has(s._key)), [sortedAll, selected]);

  const counts = {
    HIGH: keyedHistory.filter(s => s.risk_level === 'HIGH').length,
    MEDIUM: keyedHistory.filter(s => s.risk_level === 'MEDIUM').length,
    LOW: keyedHistory.filter(s => s.risk_level === 'LOW').length,
  };
  const selectedCounts = {
    HIGH: sortedSelected.filter(s => s.risk_level === 'HIGH').length,
    MEDIUM: sortedSelected.filter(s => s.risk_level === 'MEDIUM').length,
    LOW: sortedSelected.filter(s => s.risk_level === 'LOW').length,
  };

  const toggleOne = (key) => setSelected(prev => {
    const next = new Set(prev);
    next.has(key) ? next.delete(key) : next.add(key);
    return next;
  });

  // Risk-tier buttons are bulk-select shortcuts that act on the SAME
  // selection set the checkboxes use — not a separate filter layer. Clicking
  // a tier that's fully selected deselects it; otherwise selects all of it.
  const toggleTier = (level) => {
    const tierKeys = keyedHistory.filter(s => s.risk_level === level).map(s => s._key);
    const allSelected = tierKeys.length > 0 && tierKeys.every(k => selected.has(k));
    setSelected(prev => {
      const next = new Set(prev);
      tierKeys.forEach(k => allSelected ? next.delete(k) : next.add(k));
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(keyedHistory.map(s => s._key)));
  const selectNone = () => setSelected(new Set());

  const handleExport = () => {
    if (!sortedSelected.length) return;
    onExport(format, sortedSelected, format === 'pdf' ? Array.from(charts) : []);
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
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{sortedSelected.length} of {scanHistory.length} scans selected</div>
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

          {/* Charts — PDF only, since CSV is plain tabular data */}
          {format === 'pdf' && (
            <div style={{ marginBottom: 18 }}>
              <div className="section-label" style={{ marginBottom: 8 }}>Include Charts</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {[
                  { id: 'risk_pie', label: 'Risk Distribution (Pie)' },
                  { id: 'risk_bar', label: 'Risk Level Breakdown (Bar)' },
                  { id: 'category_bar', label: 'Category Breakdown (Bar)' },
                ].map(c => (
                  <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                    <input type="checkbox" checked={charts.has(c.id)} onChange={() => toggleChart(c.id)} />
                    {c.label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Risk tier quick-select — these directly toggle the same
              selection used by the checkboxes below, not a separate filter */}
          <div style={{ marginBottom: 14 }}>
            <div className="section-label" style={{ marginBottom: 8 }}>Select by Risk Level</div>
            <div style={{ display: 'flex', gap: 8 }}>
              {['HIGH', 'MEDIUM', 'LOW'].map(level => {
                const allOn = counts[level] > 0 && selectedCounts[level] === counts[level];
                return (
                  <button key={level} onClick={() => toggleTier(level)}
                    style={{
                      flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                      padding: '8px 10px', borderRadius: 8, cursor: 'pointer',
                      border: allOn ? `1px solid ${RISK_COLORS[level]}55` : '1px solid var(--bg-border)',
                      background: allOn ? `${RISK_COLORS[level]}14` : 'var(--bg-elevated)',
                      opacity: counts[level] ? 1 : 0.4,
                    }}
                    disabled={!counts[level]}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: allOn ? RISK_COLORS[level] : 'var(--text-muted)' }}>{level}</span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{selectedCounts[level]}/{counts[level]} selected</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Individual selection list */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span className="section-label">Fine-tune Selection</span>
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={selectAll} style={{ background: 'none', border: 'none', color: 'var(--accent-light)', fontSize: 10.5, cursor: 'pointer', textDecoration: 'underline' }}>
                  Select all
                </button>
                <button onClick={selectNone} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 10.5, cursor: 'pointer', textDecoration: 'underline' }}>
                  Select none
                </button>
              </div>
            </div>
            <div style={{ border: '1px solid var(--bg-border)', borderRadius: 8, maxHeight: 220, overflowY: 'auto' }}>
              {sortedAll.map(s => {
                const isOn = selected.has(s._key);
                return (
                  <label key={s._key} onClick={() => toggleOne(s._key)} style={{
                    display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', fontSize: 11,
                    borderBottom: '1px solid var(--bg-border)', cursor: 'pointer',
                    opacity: isOn ? 1 : 0.45,
                  }}>
                    {isOn ? <CheckSquare size={14} color="var(--accent-light)" style={{ flexShrink: 0 }} />
                          : <Square size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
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
              {!sortedAll.length && (
                <div style={{ padding: 16, textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                  No scan history to export yet.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ padding: '14px 20px', borderTop: '1px solid var(--bg-border)', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn btn-secondary" onClick={onClose} style={{ fontSize: 12 }}>Cancel</button>
          <button className="btn btn-primary" onClick={handleExport} disabled={!sortedSelected.length}
            style={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Download size={13} /> Export {sortedSelected.length ? `(${sortedSelected.length})` : ''}
          </button>
        </div>
      </div>
    </div>
  );
}
