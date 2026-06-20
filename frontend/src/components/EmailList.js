import React from 'react';
import { Mail, Loader, Zap } from 'lucide-react';

const RISK = {
  HIGH:   { bg:'rgba(248,113,113,0.08)', border:'rgba(248,113,113,0.4)', text:'#f87171', dot:'🔴', lbl:'HIGH'   },
  MEDIUM: { bg:'rgba(251,191,36,0.08)',  border:'rgba(251,191,36,0.4)',  text:'#fbbf24', dot:'🟡', lbl:'MEDIUM' },
  LOW:    { bg:'rgba(74,222,128,0.08)',   border:'rgba(74,222,128,0.4)',  text:'#4ade80', dot:'🟢', lbl:'LOW'    },
};

export default function EmailList({ emails, loading, selected, onSelect, riskBadges, bulkScanning, bulkProgress, totalIds, emailsLoading }) {
  if (loading) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:300, gap:12, color:'var(--text-muted)' }}>
      <Loader size={24} style={{ animation:'spin 1s linear infinite', color:'var(--accent)' }}/>
      <span style={{ fontSize:13 }}>Loading inbox…</span>
    </div>
  );

  if (!emails.length) return (
    <div style={{ padding:32, textAlign:'center', color:'var(--text-muted)' }}>
      <Mail size={32} style={{ marginBottom:12, opacity:0.3, color:'var(--accent)' }}/>
      <p style={{ fontSize:13 }}>No emails to show</p>
      {totalIds>0 && <p style={{ fontSize:11, marginTop:6 }}>Adjust the slider to load emails</p>}
    </div>
  );

  return (
    <div>
      {/* Header */}
      <div style={{ padding:'9px 14px', display:'flex', justifyContent:'space-between', alignItems:'center', borderBottom:'1px solid var(--bg-border)', background:'var(--bg-surface)' }}>
        <span className="section-label">Inbox</span>
        <span style={{ fontSize:11, color:'var(--text-muted)', display:'flex', alignItems:'center', gap:5 }}>
          {emailsLoading && <Loader size={10} style={{ animation:'spin 1s linear infinite', color:'var(--accent)' }}/>}
          {emails.length}{totalIds > emails.length ? ` of ${totalIds.toLocaleString()}` : ''}
        </span>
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

      {emails.map(email => {
        const risk  = riskBadges[email.id];
        const rc    = risk ? RISK[risk] : null;
        const isSel = selected?.id === email.id;
        return (
          <div key={email.id} onClick={() => onSelect(email)}
            style={{
              padding:'12px 14px', borderBottom:'1px solid var(--bg-border)',
              borderLeft: isSel ? '3px solid var(--accent)' : rc ? `3px solid ${rc.border}` : '3px solid transparent',
              cursor:'pointer', transition:'background 0.1s',
              background: isSel ? 'var(--accent-glow)' : rc ? rc.bg : 'transparent',
            }}
            onMouseEnter={e => { if (!isSel) e.currentTarget.style.background='var(--bg-hover)'; }}
            onMouseLeave={e => { if (!isSel) e.currentTarget.style.background=rc ? rc.bg : 'transparent'; }}>
            <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:3 }}>
              <span style={{ fontSize:13, fontWeight:600, flex:1, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', color: isSel ? 'var(--accent-light)' : 'var(--text-primary)' }}>
                {email.subject || '(No Subject)'}
              </span>
              {rc && <span className={`badge badge-${risk.toLowerCase()}`}>{rc.dot} {rc.lbl}</span>}
            </div>
            <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:2, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{email.from}</div>
            <div style={{ fontSize:11, color:'var(--text-muted)', opacity:0.7, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis', marginBottom:2 }}>{email.snippet}</div>
            {email.date && (
              <div style={{ fontSize:10, color:'var(--bg-border)' }}>
                {(() => { try { return new Date(email.date).toLocaleDateString('en-MY',{day:'numeric',month:'short',year:'numeric'}); } catch { return email.date.slice(0,16); } })()}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
