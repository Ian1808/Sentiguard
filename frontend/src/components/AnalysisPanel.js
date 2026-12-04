import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import {
  Shield, AlertTriangle, CheckCircle, XCircle, Link,
  Info, Zap, AlertCircle, ThumbsUp, ThumbsDown, Brain,
  Calendar, ChevronDown, ChevronUp, Mail, Paperclip
} from 'lucide-react';

// ── Risk colours as plain hex (not CSS vars) for use in gradients ──
const RISK_HEX   = { HIGH:'#f87171', MEDIUM:'#fbbf24', LOW:'#4ade80' };
const RISK_BG    = { HIGH:'rgba(248,113,113,0.08)', MEDIUM:'rgba(251,191,36,0.08)', LOW:'rgba(74,222,128,0.08)' };
const RISK_BORDER= { HIGH:'rgba(248,113,113,0.3)',  MEDIUM:'rgba(251,191,36,0.3)',  LOW:'rgba(74,222,128,0.3)'  };
const RISK_ICONS = { HIGH:<XCircle size={20}/>, MEDIUM:<AlertTriangle size={20}/>, LOW:<CheckCircle size={20}/> };

function riskColor(score) {
  const s = Number(score);
  return s >= 70 ? RISK_HEX.HIGH : s >= 55 ? RISK_HEX.MEDIUM : RISK_HEX.LOW;
}

function RiskMeter({ score, riskLevel }) {
  const s   = Number(score) || 0;
  const col = riskColor(s);
  const [showHelp, setShowHelp] = useState(false);

  const PLAIN_EXPLAIN = {
    HIGH:   "Strong signs of a scam were found in this email. Avoid clicking any links or replying with personal information.",
    MEDIUM: "Some suspicious signs were found. It might be genuine, but verify the sender through a separate channel before acting.",
    LOW:    "No major warning signs were detected. Still, never share passwords or payment details through email links unless you're certain.",
  };

  return (
    <div style={{ marginBottom:16 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems: 'center', fontSize:12, color:'var(--text-muted)', marginBottom:8, position: 'relative' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          Risk Score
          <button onClick={() => setShowHelp(v => !v)} aria-label="What does this mean?"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex', padding: 0 }}>
            <Info size={12} />
          </button>
        </span>
        <span style={{ color:col, fontWeight:700, fontSize:15 }}>{s}/100</span>
        {showHelp && (
          <div className="popover fade-in" style={{ position: 'absolute', top: 22, left: 0, right: 0, zIndex: 5, fontSize: 12, lineHeight: 1.6 }}>
            {PLAIN_EXPLAIN[riskLevel] || PLAIN_EXPLAIN.LOW}
          </div>
        )}
      </div>
      {/* Track — position:relative so fill can be absolute */}
      <div style={{ height:10, background:'var(--bg-border)', borderRadius:99, position:'relative', overflow:'hidden' }}>
        <div style={{
          position:'absolute', top:0, left:0, bottom:0,
          width:`${Math.max(s, s > 0 ? 2 : 0)}%`,
          background:col,
          borderRadius:99,
          boxShadow:`0 0 8px ${col}66`,
        }}/>
      </div>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:10, color:'var(--text-muted)', marginTop:5 }}>
        <span>Safe</span><span>Suspicious</span><span>Dangerous</span>
      </div>
    </div>
  );
}

function MLBar({ label, value }) {
  const v   = Number(value) || 0;
  const col = v >= 70 ? RISK_HEX.HIGH : v >= 55 ? RISK_HEX.MEDIUM : RISK_HEX.LOW;
  return (
    <div style={{ marginBottom:12 }}>
      <div style={{ display:'flex', justifyContent:'space-between', fontSize:12, color:'var(--text-muted)', marginBottom:6 }}>
        <span>{label}</span>
        <span style={{ color:col, fontWeight:700 }}>{v.toFixed(1)}%</span>
      </div>
      <div style={{ height:6, background:'var(--bg-border)', borderRadius:99, position:'relative', overflow:'hidden' }}>
        <div style={{
          position:'absolute', top:0, left:0, bottom:0,
          width:`${Math.max(v, v > 0 ? 2 : 0)}%`,
          background:col, borderRadius:99,
        }}/>
      </div>
    </div>
  );
}

function FeedbackButtons({ emailId }) {
  const [given, setGiven] = useState(null);
  const handle = async (label) => {
    setGiven(label);
    try { await axios.post(`${API}/feedback`, { email_id: emailId, label }); }
    catch (e) { console.error(e); }
  };
  if (given) return (
    <div className="card" style={{ display:'flex', alignItems:'center', gap:8, fontSize:12, color:'var(--text-muted)' }}>
      <CheckCircle size={13} color="#4ade80"/> Feedback saved — model will improve. Thank you!
    </div>
  );
  return (
    <div className="card">
      <p style={{ fontSize:12, color:'var(--text-muted)', marginBottom:10 }}>
        Was this analysis correct? Your feedback retrains the ML model.
      </p>
      <div style={{ display:'flex', gap:8 }}>
        <button onClick={() => handle('safe')} style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:6, padding:'9px', borderRadius:8, border:'1px solid rgba(74,222,128,0.35)', background:'rgba(74,222,128,0.07)', color:'#4ade80', fontSize:12, cursor:'pointer', fontWeight:500 }}>
          <ThumbsUp size={13}/> Mark as Safe
        </button>
        <button onClick={() => handle('scam')} style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', gap:6, padding:'9px', borderRadius:8, border:'1px solid rgba(248,113,113,0.35)', background:'rgba(248,113,113,0.07)', color:'#f87171', fontSize:12, cursor:'pointer', fontWeight:500 }}>
          <ThumbsDown size={13}/> Confirm Scam
        </button>
      </div>
    </div>
  );
}

// Wraps occurrences of any term from `terms` in `text` with a highlighted
// <mark>, case-insensitive, whole-word-ish matching. Lets someone see
// exactly WHERE a red flag like "verify your email" actually appears in
// the email, instead of just reading a list disconnected from the text.
function highlightText(text, terms) {
  if (!terms?.length) return text;
  const escaped = terms
    .filter(Boolean)
    .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length); // longer phrases first, avoids partial overlaps
  if (!escaped.length) return text;
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);
  // String.split() with a single capturing group reliably alternates
  // [non-match, match, non-match, match, ...] — odd indices are matches.
  return parts.map((part, i) =>
    i % 2 === 1
      ? <mark key={i} style={{
          background: 'rgba(248,113,113,0.28)', color: '#fca5a5', borderRadius: 3,
          padding: '0 2px', fontWeight: 600,
        }}>{part}</mark>
      : <React.Fragment key={i}>{part}</React.Fragment>
  );
}

function EmailBodySection({ email, analysis }) {
  const [expanded, setExpanded] = useState(false);
  const bodyText = analysis?.body || email?.body || email?.snippet || '';
  if (!bodyText) return null;
  const isLong    = bodyText.length > 300;
  const displayed = expanded || !isLong ? bodyText : bodyText.slice(0, 300);
  const highlightTerms = analysis?.highlight_terms || [];
  return (
    <div className="card" style={{ marginBottom:14 }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:10, flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, fontSize:13, fontWeight:600, color:'var(--text-secondary)' }}>
          <Mail size={14}/> Email Content
        </div>
        {highlightTerms.length > 0 && (
          <span style={{ fontSize: 10.5, color: '#fca5a5', display: 'flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 10, height: 10, borderRadius: 2, background: 'rgba(248,113,113,0.45)', display: 'inline-block' }} />
            Highlighted = flagged wording
          </span>
        )}
        {isLong && (
          <button onClick={() => setExpanded(e => !e)} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:11, display:'flex', alignItems:'center', gap:4 }}>
            {expanded ? <><ChevronUp size={12}/> Show less</> : <><ChevronDown size={12}/> Show more</>}
          </button>
        )}
      </div>
      <div style={{ position:'relative' }}>
        <div style={{ fontSize:12, color:'var(--text-secondary)', lineHeight:1.8, whiteSpace:'pre-wrap', wordBreak:'break-word', background:'var(--bg-base)', borderRadius:8, padding:'12px 14px', border:'1px solid var(--bg-border)', maxHeight: expanded ? 'none' : 200, overflow:'hidden' }}>
          {highlightTerms.length ? highlightText(displayed, highlightTerms) : displayed}
          {!expanded && isLong && <span style={{ color:'var(--text-muted)' }}>…</span>}
        </div>
        {!expanded && isLong && (
          <div style={{ position:'absolute', bottom:0, left:0, right:0, height:50, background:'linear-gradient(rgba(15,17,23,0), rgba(15,17,23,1))', borderRadius:'0 0 8px 8px', pointerEvents:'none' }}/>
        )}
      </div>
    </div>
  );
}

export default function AnalysisPanel({ email, analysis, analysing, error }) {
  if (!email) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:14, color:'var(--text-muted)' }}>
      <div style={{ width:72, height:72, borderRadius:'50%', background:'var(--accent-glow)', border:'1px solid var(--accent-border)', display:'flex', alignItems:'center', justifyContent:'center' }}>
        <Shield size={34} color="var(--accent)" style={{ opacity:0.6 }}/>
      </div>
      <div style={{ textAlign:'center' }}>
        <p style={{ fontSize:15, fontWeight:600, marginBottom:6, color:'var(--text-secondary)' }}>Select an email to analyse</p>
        <p style={{ fontSize:13 }}>SentiGuard will scan it for threats in real time</p>
      </div>
    </div>
  );

  if (analysing) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:16 }}>
      <div style={{ position:'relative', width:80, height:80 }}>
        <svg width="80" height="80" viewBox="0 0 80 80" style={{ position: 'absolute' }}>
          <circle cx="40" cy="40" r="37" stroke="var(--bg-border)" strokeWidth="1.5" fill="none" />
          <circle cx="40" cy="40" r="28" stroke="var(--bg-border)" strokeWidth="1" fill="none" strokeDasharray="2 5" />
          <g style={{ transformOrigin: '40px 40px', animation: 'radarSpin 1.6s linear infinite' }}>
            <path d="M40 40 L40 4 A36 36 0 0 1 72 24 Z" fill="url(#radarGradient)" opacity="0.7" />
          </g>
          <defs>
            <linearGradient id="radarGradient" x1="40" y1="4" x2="72" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--accent-light)" stopOpacity="0.9" />
              <stop offset="100%" stopColor="var(--accent-light)" stopOpacity="0" />
            </linearGradient>
          </defs>
        </svg>
        <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center' }}>
          <Shield size={22} color="var(--accent)"/>
        </div>
      </div>
      <div style={{ textAlign:'center' }}>
        <p style={{ fontWeight:600, fontSize:15, color:'var(--accent-light)', marginBottom:6 }}>Scanning email…</p>
        <p style={{ fontSize:13, color:'var(--text-muted)' }}>Checking content, URLs and threat intelligence</p>
      </div>
    </div>
  );

  if (error) return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', height:'100%', gap:12, color:'#f87171' }}>
      <AlertCircle size={40}/>
      <p style={{ fontWeight:600, fontSize:15 }}>Analysis Failed</p>
      <p style={{ fontSize:13, color:'var(--text-muted)', maxWidth:360, textAlign:'center' }}>{error}</p>
    </div>
  );

  if (!analysis) return null;

  const rc        = analysis.risk_level || 'LOW';
  const ml        = analysis.ml_details || {};
  const emailProb = Number(ml.email_scam_probability) || 0;
  const urlProb   = Number(ml.url_phishing_probability) || 0;
  const col       = RISK_HEX[rc] || RISK_HEX.LOW;

  return (
    <div className="fade-in" style={{ padding:'clamp(12px,3vw,22px)', maxWidth:700, margin:'0 auto', width:'100%', boxSizing:'border-box' }}>

      {/* Email header */}
      <div style={{ marginBottom:18 }}>
        <h2 style={{ fontSize:16, fontWeight:700, marginBottom:5, color:'var(--text-primary)', lineHeight:1.3 }}>
          {email.subject || '(No Subject)'}
        </h2>
        <div style={{ display:'flex', alignItems:'center', gap:14, fontSize:12, color:'var(--text-muted)', flexWrap:'wrap' }}>
          <span>From: {email.from || email.sender || '—'}</span>
          {email.date && (
            <span style={{ display:'flex', alignItems:'center', gap:4 }}>
              <Calendar size={11}/>
              {(() => { try { return new Date(email.date).toLocaleDateString('en-MY',{day:'numeric',month:'short',year:'numeric'}); } catch { return email.date.slice(0,16); } })()}
            </span>
          )}
        </div>
      </div>

      {/* Risk card */}
      <div style={{ background:RISK_BG[rc], border:`1px solid ${RISK_BORDER[rc]}`, borderRadius:12, padding:18, marginBottom:14 }}>
        <div style={{ display:'flex', alignItems:'center', gap:10, marginBottom:14 }}>
          <span style={{ color:col }}>{RISK_ICONS[rc]}</span>
          <span style={{ fontSize:17, fontWeight:700, color:col }}>
            {rc === 'HIGH' ? 'High Risk' : rc === 'MEDIUM' ? 'Medium Risk' : 'Low Risk'}
          </span>
          <span style={{ marginLeft:'auto', fontSize:11, color:'var(--text-muted)', background:'rgba(0,0,0,0.25)', padding:'3px 10px', borderRadius:99 }}>
            {analysis.category}
          </span>
        </div>
        <RiskMeter score={analysis.risk_score} riskLevel={analysis.risk_level}/>
        <p style={{ fontSize:13, color:'var(--text-secondary)', lineHeight:1.6 }}>{analysis.verdict}</p>
      </div>

      {/* Email content */}
      <EmailBodySection email={email} analysis={analysis}/>

      {/* ML Breakdown + Score Calculation */}
      <div className="card" style={{ marginBottom:14 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12, fontSize:13, fontWeight:600, color:'var(--accent-light)' }}>
          <Brain size={14}/> ML Model Breakdown
        </div>
        <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:12 }}>
          {ml.model || 'TF-IDF + Logistic Regression (Email) / Random Forest (URL)'}
        </div>
        <MLBar label="Email content scam probability" value={emailProb}/>
        <MLBar label="URL phishing probability"        value={urlProb}/>

        {/* Score calculation breakdown */}
        {ml.score_breakdown && (
          <div style={{ marginTop:14, padding:'12px 14px', background:'var(--bg-base)', borderRadius:8, border:'1px solid var(--bg-border)' }}>
            <div style={{ fontSize:11, fontWeight:600, color:'var(--text-secondary)', marginBottom:10 }}>
              📊 How the Risk Score is Calculated
            </div>

            {/* Formula */}
            <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:10, padding:'7px 10px',
              background:'var(--bg-elevated)', borderRadius:6, fontFamily:'monospace', letterSpacing:0.2 }}>
              {ml.score_breakdown.formula}
            </div>

            {/* Calculation rows */}
            <div style={{ display:'flex', flexDirection:'column', gap:6, marginBottom:10 }}>
              {/* Email row */}
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', fontSize:11 }}>
                <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <span style={{ width:8, height:8, borderRadius:'50%', background:'var(--accent)', display:'inline-block', flexShrink:0 }}/>
                  <span style={{ color:'var(--text-muted)' }}>
                    Email ML score&nbsp;
                    <span style={{ color:'var(--accent-light)', fontWeight:600 }}>{ml.score_breakdown.email_score}%</span>
                    &nbsp;×&nbsp;
                    <span style={{ color:'var(--accent-light)', fontWeight:600 }}>{ml.score_breakdown.email_weight}%</span>
                    &nbsp;weight
                  </span>
                </div>
                <span style={{ color:'var(--accent-light)', fontWeight:700, fontFamily:'monospace' }}>
                  = {ml.score_breakdown.email_contribution}
                </span>
              </div>

              {/* URL row — only if URLs present */}
              {ml.score_breakdown.has_urls && (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', fontSize:11 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <span style={{ width:8, height:8, borderRadius:'50%', background:'#2dd4bf', display:'inline-block', flexShrink:0 }}/>
                    <span style={{ color:'var(--text-muted)' }}>
                      URL ML score&nbsp;
                      <span style={{ color:'#5eead4', fontWeight:600 }}>{ml.score_breakdown.url_score}%</span>
                      &nbsp;×&nbsp;
                      <span style={{ color:'#5eead4', fontWeight:600 }}>{ml.score_breakdown.url_weight}%</span>
                      &nbsp;weight
                    </span>
                  </div>
                  <span style={{ color:'#5eead4', fontWeight:700, fontFamily:'monospace' }}>
                    = {ml.score_breakdown.url_contribution}
                  </span>
                </div>
              )}

              {/* VirusTotal override */}
              {(ml.score_breakdown.vt_malicious > 0 || ml.score_breakdown.vt_suspicious > 0) && (
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', fontSize:11 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:6 }}>
                    <span style={{ width:8, height:8, borderRadius:'50%', background:'#f87171', display:'inline-block', flexShrink:0 }}/>
                    <span style={{ color:'var(--text-muted)' }}>
                      VirusTotal&nbsp;
                      <span style={{ color:'#fca5a5', fontWeight:600 }}>
                        {ml.score_breakdown.vt_malicious > 0
                          ? `${ml.score_breakdown.vt_malicious} malicious detections`
                          : `${ml.score_breakdown.vt_suspicious} suspicious detections`}
                      </span>
                      &nbsp;→ boosted to 95%
                    </span>
                  </div>
                  <span style={{ color:'#f87171', fontWeight:700, fontFamily:'monospace' }}>override</span>
                </div>
              )}

              {/* Divider + total */}
              <div style={{ borderTop:'1px solid var(--bg-border)', paddingTop:8, display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <span style={{ fontSize:12, fontWeight:700, color:'var(--text-secondary)' }}>Final Risk Score</span>
                <span style={{ fontSize:15, fontWeight:800, color:col, fontFamily:'monospace' }}>
                  {ml.score_breakdown.final_score} / 100
                </span>
              </div>
            </div>

            {/* Threshold legend */}
            <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
              {[
                { label:`≥ ${ml.score_breakdown.threshold_high} = HIGH`,   color:'#f87171', bg:'rgba(248,113,113,0.1)' },
                { label:`≥ ${ml.score_breakdown.threshold_medium} = MEDIUM`, color:'#fbbf24', bg:'rgba(251,191,36,0.1)'  },
                { label:`< ${ml.score_breakdown.threshold_medium} = LOW`,    color:'#4ade80', bg:'rgba(74,222,128,0.1)'  },
              ].map((t,i) => (
                <span key={i} style={{ fontSize:10, fontWeight:600, color:t.color,
                  background:t.bg, padding:'2px 8px', borderRadius:99 }}>{t.label}</span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Explanation */}
      <div className="card" style={{ marginBottom:14 }}>
        <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:10, fontSize:13, fontWeight:600, color:'var(--text-secondary)' }}>
          <Info size={14}/> Explanation
        </div>
        <p style={{ fontSize:13, color:'var(--text-secondary)', lineHeight:1.7 }}>{analysis.explanation}</p>
      </div>

      {/* Flags grid */}
      {(analysis.red_flags?.length > 0 || analysis.safe_indicators?.length > 0) && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))', gap:12, marginBottom:14 }}>
          {analysis.red_flags?.length > 0 && (
            <div className="card">
              <div style={{ fontSize:12, fontWeight:600, color:'#f87171', marginBottom:10, display:'flex', alignItems:'center', gap:6 }}>
                <XCircle size={13}/> Red Flags ({analysis.red_flags.length})
              </div>
              {analysis.red_flags.map((f,i) => (
                <div key={i} style={{ fontSize:12, color:'#fca5a5', marginBottom:6, display:'flex', gap:6, lineHeight:1.5 }}>
                  <span style={{ color:'#f87171', flexShrink:0 }}>•</span>{f}
                </div>
              ))}
            </div>
          )}
          {analysis.safe_indicators?.length > 0 && (
            <div className="card">
              <div style={{ fontSize:12, fontWeight:600, color:'#4ade80', marginBottom:10, display:'flex', alignItems:'center', gap:6 }}>
                <CheckCircle size={13}/> {analysis.risk_level === 'LOW' ? 'Why This Looks Safe' : 'Safe Signals'} ({analysis.safe_indicators.length})
              </div>
              {analysis.safe_indicators.map((s,i) => (
                <div key={i} style={{ fontSize:12, color:'#86efac', marginBottom:6, display:'flex', gap:6, lineHeight:1.5 }}>
                  <span style={{ color:'#4ade80', flexShrink:0 }}>•</span>{s}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mitigation */}
      {analysis.mitigation?.length > 0 && (
        <div className="card" style={{ marginBottom:14 }}>
          <div style={{ fontSize:13, fontWeight:600, color:'var(--accent-light)', marginBottom:12, display:'flex', alignItems:'center', gap:6 }}>
            <Zap size={14}/> What To Do
          </div>
          {analysis.mitigation.map((m,i) => (
            <div key={i} style={{ display:'flex', gap:10, marginBottom:10, alignItems:'flex-start' }}>
              <span style={{ background:'var(--accent)', color:'#fff', borderRadius:'50%', width:20, height:20, display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:700, flexShrink:0 }}>
                {i+1}
              </span>
              <span style={{ fontSize:13, color:'var(--text-secondary)', lineHeight:1.6 }}>{m}</span>
            </div>
          ))}
        </div>
      )}

      {/* URL results */}
      {analysis.url_results?.length > 0 && (
        <div className="card" style={{ marginBottom:14 }}>
          <div style={{ fontSize:13, fontWeight:600, color:'var(--accent-light)', marginBottom:12, display:'flex', alignItems:'center', gap:6 }}>
            <Link size={13}/> URL Scan Results (VirusTotal)
          </div>
          {analysis.url_results.map((u,i) => {
            const bad  = (u.malicious || 0) > 0;
            const warn = (u.suspicious || 0) > 0 && !bad;
            const ucol = bad ? '#f87171' : warn ? '#fbbf24' : '#4ade80';
            const ubg  = bad ? 'rgba(248,113,113,0.08)' : warn ? 'rgba(251,191,36,0.08)' : 'rgba(74,222,128,0.08)';
            return (
              <div key={i} style={{ marginBottom:10, padding:'10px 12px', background:ubg, borderRadius:8, border:`1px solid ${ucol}33` }}>
                <div style={{ fontSize:11, color:'var(--text-muted)', marginBottom:4, wordBreak:'break-all' }}>{u.url}</div>
                {u.status === 'checked'
                  ? <div style={{ fontSize:12, color:ucol, fontWeight:600 }}>
                      {bad ? `⛔ ${u.malicious} malicious detections` : warn ? `⚠️ ${u.suspicious} suspicious` : `✅ Clean (${u.harmless} clean scanners)`}
                    </div>
                  : <div style={{ fontSize:12, color:'var(--text-muted)' }}>Could not be verified</div>
                }
              </div>
            );
          })}
        </div>
      )}

      {/* Attachments */}
      {analysis.attachments?.length > 0 && (
        <div className="card" style={{ marginBottom:14 }}>
          <div style={{ fontSize:13, fontWeight:600, color:'var(--accent-light)', marginBottom:12, display:'flex', alignItems:'center', gap:6 }}>
            <Paperclip size={13}/> Attachments ({analysis.attachments.length})
          </div>
          {analysis.attachments.map((a, i) => {
            const flagged = analysis.red_flags?.some(f => f.includes(`"${a.filename}"`));
            const acol = flagged ? '#f87171' : '#4ade80';
            const abg  = flagged ? 'rgba(248,113,113,0.08)' : 'rgba(74,222,128,0.08)';
            const sizeKb = a.size ? `${(a.size / 1024).toFixed(1)} KB` : '';
            return (
              <div key={i} style={{ marginBottom:8, padding:'10px 12px', background:abg, borderRadius:8, border:`1px solid ${acol}33`, display:'flex', justifyContent:'space-between', gap:10, alignItems:'center' }}>
                <div style={{ minWidth:0 }}>
                  <div style={{ fontSize:12, color:'var(--text-primary)', fontWeight:600, wordBreak:'break-all' }}>{a.filename || '(unnamed)'}</div>
                  <div style={{ fontSize:10.5, color:'var(--text-muted)', marginTop:2 }}>{a.mimeType}{sizeKb && ` · ${sizeKb}`}</div>
                </div>
                <span style={{ fontSize:11, fontWeight:600, color:acol, flexShrink:0 }}>
                  {flagged ? '⚠️ Risky' : '✓ OK'}
                </span>
              </div>
            );
          })}
          <div style={{ fontSize:10.5, color:'var(--text-muted)', marginTop:6, lineHeight:1.5 }}>
            Attachment checks are based on file type and naming patterns only — they don't scan file
            contents for malware.
          </div>
        </div>
      )}

      {/* Feedback */}
      <FeedbackButtons emailId={analysis.email_id}/>
    </div>
  );
}
