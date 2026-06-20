import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import { Shield, LogOut, User, AlertCircle, Send, Info, X } from 'lucide-react';
import AnalysisPanel from '../components/AnalysisPanel';

export default function GuestDash({ user, setUser }) {
  const [subject,   setSubject]   = useState('');
  const [sender,    setSender]    = useState('');
  const [body,      setBody]      = useState('');
  const [analysis,  setAnalysis]  = useState(null);
  const [analysing, setAnalysing] = useState(false);
  const [error,     setError]     = useState(null);
  const [submitted, setSubmitted] = useState(false);
  // Mobile: toggle between input and results
  const [mobileTab, setMobileTab] = useState('input');

  const handleLogout = async () => {
    await axios.get(`${API}/auth/logout`);
    setUser(null); window.location.href = '/';
  };

  const handleLoginRedirect = async () => {
    const r = await axios.get(`${API}/auth/login`);
    window.location.href = r.data.auth_url;
  };

  const handleAnalyse = async () => {
    if (!body.trim()) return;
    setAnalysing(true); setAnalysis(null); setError(null); setSubmitted(true);
    if (window.innerWidth < 768) setMobileTab('results');
    try {
      const r = await axios.post(`${API}/analyse/text`, { subject, sender, body });
      if (r.data.error) setError(r.data.error);
      else setAnalysis(r.data);
    } catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setAnalysing(false); }
  };

  const handleClear = () => {
    setSubject(''); setSender(''); setBody('');
    setAnalysis(null); setError(null); setSubmitted(false);
    setMobileTab('input');
  };

  const SAMPLES = [
    { label:'🔴 Phishing Example', subject:'URGENT: Your account suspended', sender:'security@maybank-alert.xyz',
      body:'Dear Customer,\n\nYour Maybank account has been temporarily suspended due to suspicious activity.\n\nPlease verify your details immediately at: http://maybank-secure-verify.xyz\n\nFailure to verify within 24 hours will result in permanent account closure.\n\nMaybank Security Team' },
    { label:'🟢 Legitimate Example', subject:'Team lunch this Friday', sender:'manager@company.com',
      body:'Hi everyone,\n\nJust a reminder that our team lunch is this Friday at 12:30pm at the usual place.\n\nPlease let me know if you can make it.\n\nThanks,\nSarah' },
  ];

  const isMobile = window.innerWidth < 768;

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg-base)', display:'flex', flexDirection:'column' }}>

      {/* Header */}
      <header style={{ display:'flex', alignItems:'center', gap:9, padding:'11px 16px', borderBottom:'1px solid var(--bg-border)', background:'var(--bg-surface)', flexShrink:0 }}>
        <div style={{ width:28, height:28, background:'var(--accent-glow)', border:'1px solid var(--accent-border)', borderRadius:7, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <Shield size={14} color="var(--accent)"/>
        </div>
        <span style={{ fontWeight:700, fontSize:13 }}>SentiGuard</span>
        <span style={{ background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', color:'var(--text-muted)', fontSize:9, padding:'2px 7px', borderRadius:99, fontWeight:600 }}>GUEST</span>
        <div style={{ marginLeft:'auto', display:'flex', gap:6 }}>
          <button onClick={handleLoginRedirect}
            style={{ background:'var(--accent-glow)', border:'1px solid var(--accent-border)', color:'var(--accent-light)', borderRadius:7, padding:'5px 10px', fontSize:11, cursor:'pointer', display:'flex', alignItems:'center', gap:4 }}>
            <User size={11}/> <span style={{ display: isMobile ? 'none' : 'inline' }}>Sign in</span>
          </button>
          <button onClick={handleLogout}
            style={{ background:'none', border:'1px solid var(--bg-border)', color:'var(--text-muted)', borderRadius:7, padding:'5px 10px', fontSize:11, cursor:'pointer', display:'flex', alignItems:'center', gap:4 }}>
            <LogOut size={11}/>
          </button>
        </div>
      </header>

      {/* Notice */}
      <div style={{ padding:'7px 16px', borderBottom:'1px solid var(--bg-border)', background:'rgba(251,191,36,0.05)', display:'flex', alignItems:'center', gap:7 }}>
        <AlertCircle size={12} color="var(--yellow)"/>
        <span style={{ fontSize:11, color:'var(--text-secondary)' }}>
          <strong style={{ color:'var(--yellow)' }}>Guest:</strong> Results not saved.{' '}
          <button onClick={handleLoginRedirect} style={{ background:'none', border:'none', color:'var(--accent-light)', cursor:'pointer', fontSize:11, padding:0, textDecoration:'underline' }}>
            Sign in
          </button>{' '}to unlock full features.
        </span>
      </div>

      {/* Mobile tab bar */}
      {isMobile && submitted && (
        <div style={{ display:'flex', borderBottom:'1px solid var(--bg-border)', background:'var(--bg-surface)', flexShrink:0 }}>
          {[['input','✏️ Input'],['results','📊 Results']].map(([tab,label]) => (
            <button key={tab} onClick={() => setMobileTab(tab)}
              style={{ flex:1, padding:'10px', background:'none', border:'none', cursor:'pointer', fontSize:12, fontWeight:600,
                color: mobileTab===tab ? 'var(--accent-light)' : 'var(--text-muted)',
                borderBottom: mobileTab===tab ? '2px solid var(--accent)' : '2px solid transparent' }}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Main */}
      <div style={{ flex:1, display:'flex', overflow:'hidden' }}>

        {/* Input panel — full width on mobile */}
        {(!isMobile || mobileTab === 'input') && (
          <div style={{ width: isMobile ? '100%' : 390, borderRight: isMobile ? 'none' : '1px solid var(--bg-border)', padding:16, overflowY:'auto', flexShrink:0, background:'var(--bg-surface)' }}>
            <h2 style={{ fontSize:14, fontWeight:700, marginBottom:5 }}>Paste Email to Analyse</h2>
            <p style={{ fontSize:11, color:'var(--text-muted)', marginBottom:14, lineHeight:1.6 }}>
              Copy any suspicious email content below for instant threat analysis.
            </p>
            <div style={{ marginBottom:10 }}>
              <label style={{ fontSize:10, color:'var(--text-muted)', fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, display:'block', marginBottom:4 }}>Sender</label>
              <input value={sender} onChange={e=>setSender(e.target.value)} placeholder="e.g. support@paypal-verify.xyz"/>
            </div>
            <div style={{ marginBottom:10 }}>
              <label style={{ fontSize:10, color:'var(--text-muted)', fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, display:'block', marginBottom:4 }}>Subject</label>
              <input value={subject} onChange={e=>setSubject(e.target.value)} placeholder="e.g. URGENT: Account suspended"/>
            </div>
            <div style={{ marginBottom:14 }}>
              <label style={{ fontSize:10, color:'var(--text-muted)', fontWeight:600, textTransform:'uppercase', letterSpacing:0.5, display:'block', marginBottom:4 }}>
                Body <span style={{ color:'var(--red)' }}>*</span>
              </label>
              <textarea value={body} onChange={e=>setBody(e.target.value)} rows={isMobile ? 6 : 10}
                placeholder="Paste the full email body here…" style={{ resize:'vertical', lineHeight:1.6 }}/>
            </div>
            <div style={{ display:'flex', gap:8 }}>
              <button className="btn btn-primary" onClick={handleAnalyse}
                disabled={!body.trim() || analysing}
                style={{ flex:1, justifyContent:'center', opacity:(!body.trim()||analysing)?0.5:1 }}>
                <Send size={12}/> {analysing ? 'Analysing…' : 'Analyse'}
              </button>
              {submitted && (
                <button className="btn btn-secondary" onClick={handleClear} style={{ flexShrink:0 }}>
                  <X size={12}/>
                </button>
              )}
            </div>

            {/* Sample emails */}
            <div style={{ marginTop:18, paddingTop:16, borderTop:'1px solid var(--bg-border)' }}>
              <div className="section-label" style={{ marginBottom:8 }}>Try a Sample</div>
              {SAMPLES.map((s,i) => (
                <button key={i} onClick={() => { setSubject(s.subject); setSender(s.sender); setBody(s.body); if(isMobile) setMobileTab('input'); }}
                  style={{ width:'100%', background:'var(--bg-elevated)', border:'1px solid var(--bg-border)', color:'var(--text-secondary)', borderRadius:7, padding:'8px 11px', fontSize:12, cursor:'pointer', textAlign:'left', marginBottom:5, transition:'all 0.15s' }}
                  onMouseEnter={e=>e.currentTarget.style.borderColor='var(--accent-border)'}
                  onMouseLeave={e=>e.currentTarget.style.borderColor='var(--bg-border)'}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results panel */}
        {(!isMobile || mobileTab === 'results') && (
          <div style={{ flex:1, overflowY:'auto', minWidth:0 }}>
            {!submitted ? (
              <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:12, color:'var(--text-muted)' }}>
                <div style={{ width:64, height:64, borderRadius:'50%', background:'var(--accent-glow)', border:'1px solid var(--accent-border)', display:'flex', alignItems:'center', justifyContent:'center' }}>
                  <Shield size={28} color="var(--accent)" style={{ opacity:0.5 }}/>
                </div>
                <div style={{ textAlign:'center' }}>
                  <p style={{ fontSize:14, fontWeight:600, marginBottom:5, color:'var(--text-secondary)' }}>Paste an email to get started</p>
                  <p style={{ fontSize:12 }}>Results will appear here</p>
                </div>
              </div>
            ) : (
              <>
                {analysis && (
                  <div style={{ margin:'14px 16px 0', padding:'9px 12px', background:'rgba(251,191,36,0.06)', border:'1px solid rgba(251,191,36,0.2)', borderRadius:7, display:'flex', alignItems:'center', gap:7 }}>
                    <Info size={12} color="var(--yellow)"/>
                    <span style={{ fontSize:11, color:'var(--text-secondary)' }}>
                      Guest mode — result not saved.{' '}
                      <button onClick={handleLoginRedirect} style={{ background:'none', border:'none', color:'var(--accent-light)', cursor:'pointer', fontSize:11, padding:0, textDecoration:'underline' }}>Sign in</button>{' '}to save.
                    </span>
                  </div>
                )}
                <AnalysisPanel email={{ subject, from: sender }} analysis={analysis} analysing={analysing} error={error}/>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
