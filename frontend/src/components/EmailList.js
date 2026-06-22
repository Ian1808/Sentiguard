import React, { useState, useMemo } from 'react';
import { Mail, Loader, Zap, ScanLine, ThumbsUp, Flag, ChevronDown, CheckSquare, Square } from 'lucide-react';

const RISK = {
  HIGH:   { bg:'rgba(248,113,113,0.08)', border:'rgba(248,113,113,0.4)', text:'#f87171', dot:'🔴', lbl:'HIGH'   },
  MEDIUM: { bg:'rgba(251,191,36,0.08)',  border:'rgba(251,191,36,0.4)',  text:'#fbbf24', dot:'🟡', lbl:'MEDIUM' },
  LOW:    { bg:'rgba(74,222,128,0.08)',   border:'rgba(74,222,128,0.4)',  text:'#4ade80', dot:'🟢', lbl:'LOW'    },
};
const RISK_RANK = { HIGH: 3, MEDIUM: 2, LOW: 1 };

const SORT_OPTIONS = [
  { id: 'inbox',     label: 'Inbox order' },
  { id: 'risk_desc', label: 'Riskiest first' },
  { id: 'unscanned', label: 'Unscanned first' },
];

export default function EmailList({
  emails, loading, selected, onSelect, riskBadges, bulkScanning, bulkProgress,
  totalIds, emailsLoading, newIds, onQuickFeedback,
  selectMode, selectedIds, onToggleSelect,
}) {
  const [sortMode, setSortMode] = useState('inbox');

  const sorted = useMemo(() => {
    if (sortMode === 'inbox') return emails;
    const arr = [...emails];
    if (sortMode === 'risk_desc') {
      arr.sort((a, b) => (RISK_RANK[riskBadges[b.id]] || 0) - (RISK_RANK[riskBadges[a.id]] || 0));
    } else if (sortMode === 'unscanned') {
      arr.sort((a, b) => (riskBadges[a.id] ? 1 : 0) - (riskBadges[b.id] ? 1 : 0));
    }
    return arr;
  }, [emails, sortMode, riskBadges]);

  if (loading) return (
    <div>
      {Array.from({ length: 7 }).map((_, i) => (
        <div key={i} style={{ padding: '12px 14px', borderBottom: '1px solid var(--bg-border)' }}>
          <div className="skeleton" style={{ height: 13, width: `${60 + (i % 3) * 10}%`, marginBottom: 8 }} />
          <div className="skeleton" style={{ height: 10, width: '40%', marginBottom: 6 }} />
          <div className="skeleton" style={{ height: 10, width: '70%' }} />
        </div>
      ))}
    </div>
  );

  if (!emails.length) return (
    <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
      <div style={{
        width: 56, height: 56, borderRadius: 16, background: 'var(--accent-glow)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px',
      }}>
        <Mail size={26} color="var(--accent-light)" style={{ opacity: 0.8 }} />
      </div>
      <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>No emails to show</p>
      {totalIds > 0
        ? <p style={{ fontSize: 12, marginTop: 6 }}>Adjust the slider below to load more of your inbox</p>
        : <p style={{ fontSize: 12, marginTop: 6 }}>Your inbox is empty, or still loading</p>}
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div style={{ padding:'9px 14px', display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid var(--bg-border)', background:'var(--bg-surface)', gap: 10 }}>
        <span className="section-label">Inbox</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize:11, color:'var(--text-muted)', display:'flex', alignItems:'center', gap:5 }}>
            {emailsLoading && <Loader size={10} style={{ animation:'spin 1s linear infinite', color:'var(--accent)' }}/>}
            {emails.length}{totalIds > emails.length ? ` of ${totalIds.toLocaleString()}` : ''}
          </span>
          <div style={{ position: 'relative' }}>
            <select value={sortMode} onChange={e => setSortMode(e.target.value)}
              style={{
                appearance: 'none', WebkitAppearance: 'none', width: 'auto', padding: '3px 22px 3px 8px',
                fontSize: 10.5, fontWeight: 600, background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)',
                borderRadius: 99, color: 'var(--text-secondary)', cursor: 'pointer',
              }}>
              {SORT_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <ChevronDown size={11} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--text-muted)' }} />
          </div>
        </div>
      </div>

      {/* Bulk progress */}
      {bulkScanning && (
        <div style={{ padding:'8px 14px', background:'rgba(251,191,36,0.06)', borderBottom:'1px solid rgba(251,191,36,0.2)', display:'flex', alignItems:'center', gap:8 }}>
          <Zap size={12} color="var(--yellow)"/>
          <span style={{ fontSize:11, color:'var(--yellow)', fontWeight:600 }}>Scanning {bulkProgress.done}/{bulkProgress.total}</span>
          <div style={{ flex:1, height:3, background:'var(--bg-border)', borderRadius:99, overflow:'hidden' }}>
            <div style={{ height:'100%', width:`${(bulkProgress.done/bulkProgress.total)*100}%`, background:'var(--yellow)', transition:'width 0.2s' }}/>
          </div>
        </div>
      )}

      {sorted.map((email, idx) => {
        const risk    = riskBadges[email.id];
        const rc      = risk ? RISK[risk] : null;
        const isSel   = selected?.id === email.id;
        const isNew   = newIds?.has?.(email.id);
        const scanned = !!risk;
        const isPicked = selectMode && selectedIds?.has?.(email.id);
        return (
          <div key={email.id} onClick={() => selectMode ? onToggleSelect(email.id) : onSelect(email)}
            className={`fade-in${isNew ? ' email-row-new' : ''}`}
            style={{
              padding:'12px 14px', borderBottom:'1px solid var(--bg-border)',
              borderLeft: isPicked ? '3px solid var(--accent-light)' : isSel ? '3px solid var(--accent)' : rc ? `3px solid ${rc.border}` : '3px solid transparent',
              cursor:'pointer', transition:'background 0.15s ease, border-left-color 0.15s ease',
              background: isPicked ? 'var(--accent-glow)' : isSel ? 'var(--accent-glow)' : rc ? rc.bg : 'transparent',
              animationDelay: `${Math.min(idx, 12) * 18}ms`,
              position: 'relative', display: 'flex', gap: 10,
            }}
            onMouseEnter={e => { if (!isSel && !isPicked) e.currentTarget.style.background='var(--bg-hover)'; }}
            onMouseLeave={e => { if (!isSel && !isPicked) e.currentTarget.style.background=rc ? rc.bg : 'transparent'; }}>
            {selectMode && (
              <div style={{ flexShrink: 0, paddingTop: 2 }}>
                {isPicked
                  ? <CheckSquare size={16} color="var(--accent-light)" />
                  : <Square size={16} color="var(--text-muted)" />}
              </div>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:3 }}>
              <span style={{ fontSize:13, fontWeight:600, flex:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', color: isSel ? 'var(--accent-light)' : 'var(--text-primary)' }}>
                {email.subject || '(No Subject)'}
              </span>
              {rc
                ? <span className={`badge badge-${risk.toLowerCase()}`}>{rc.dot} {rc.lbl}</span>
                : <span style={{ fontSize: 9.5, color: 'var(--text-muted)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 3, flexShrink: 0 }}>
                    <ScanLine size={10} /> Not scanned
                  </span>}
            </div>
            <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:2, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{email.from}</div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8 }}>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize:11, color:'var(--text-muted)', opacity:0.7, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', marginBottom:2 }}>{email.snippet}</div>
                {email.date && (
                  <div style={{ fontSize:10, color:'var(--bg-border)' }}>
                    {(() => { try { return new Date(email.date).toLocaleDateString('en-MY',{day:'numeric',month:'short',year:'numeric'}); } catch { return email.date.slice(0,16); } })()}
                  </div>
                )}
              </div>
              {/* Quick actions — only on already-scanned emails, no need to open the full panel */}
              {scanned && onQuickFeedback && (
                <div style={{ display: 'flex', gap: 4, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
                  <button title="Mark as safe" onClick={() => onQuickFeedback(email.id, 'safe')}
                    style={{ background: 'none', border: '1px solid var(--bg-border)', borderRadius: 6, padding: 4, cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                    onMouseEnter={e => { e.currentTarget.style.color = 'var(--green)'; e.currentTarget.style.borderColor = 'rgba(74,222,128,0.4)'; }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--bg-border)'; }}>
                    <ThumbsUp size={11} />
                  </button>
                  <button title="Report as phishing" onClick={() => onQuickFeedback(email.id, 'scam')}
                    style={{ background: 'none', border: '1px solid var(--bg-border)', borderRadius: 6, padding: 4, cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                    onMouseEnter={e => { e.currentTarget.style.color = 'var(--red)'; e.currentTarget.style.borderColor = 'rgba(248,113,113,0.4)'; }}
                    onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--bg-border)'; }}>
                    <Flag size={11} />
                  </button>
                </div>
              )}
            </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
