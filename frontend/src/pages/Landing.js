import React, { useState } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import { useLanguage } from '../i18n/LanguageContext';
import {
  Shield, Mail, User, Eye, EyeOff, Server,
  ChevronDown, ChevronUp, CheckCircle, XCircle,
  Zap, Lock, Globe
} from 'lucide-react';

function Logo({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" fill="none">
      <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="#4f46e5" opacity="0.18" />
      <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="none" stroke="#818cf8" strokeWidth="1.6" />
      <path d="M14.5 21.5 L20 27 L30.5 14.5" stroke="#34d399" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export default function Landing({ setUser }) {
  const { t } = useLanguage();
  const [mode,     setMode]     = useState('choice');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showAdv,  setShowAdv]  = useState(false);

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState('993');

  const handleGmailLogin = async () => {
    setLoading(true);
    const r = await axios.get(`${API}/auth/login`);
    window.location.href = r.data.auth_url;
  };

  const handleMicrosoftLogin = async () => {
    setLoading(true); setError('');
    try {
      const r = await axios.get(`${API}/auth/microsoft/login`);
      window.location.href = r.data.auth_url;
    } catch (e) {
      setError(e.response?.data?.error || 'Could not start Microsoft sign-in.');
      setLoading(false);
    }
  };

  const handleImapLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) { setError('Please enter your email and password.'); return; }
    if (getProvider(email) === 'Outlook') {
      setError('Outlook/Hotmail/Live accounts require Microsoft sign-in — use the button above.');
      return;
    }
    setLoading(true); setError('');
    try {
      const r = await axios.post(`${API}/auth/imap`, {
        email, password,
        imap_server: imapHost || undefined,
        imap_port:   imapPort ? parseInt(imapPort) : 993,
      });
      setUser({ ...r.data.user, is_guest: false });
    } catch (e) {
      setError(e.response?.data?.error || 'Connection failed. Check credentials.');
    } finally { setLoading(false); }
  };

  const handleGuestLogin = async () => {
    setLoading(true);
    const r = await axios.post(`${API}/auth/guest`);
    setUser({ ...r.data.user, is_guest: true });
  };

  const getProvider = (em) => {
    const d = em.split('@')[1] || '';
    if (d.includes('gmail') || d.includes('google')) return 'Gmail';
    if (d.includes('outlook') || d.includes('hotmail') || d.includes('live')) return 'Outlook';
    if (d.includes('yahoo')) return 'Yahoo';
    if (d.includes('icloud') || d.includes('me.com')) return 'iCloud';
    if (d) return 'Custom';
    return null;
  };
  const provider = getProvider(email);
  const isOutlookDomain = provider === 'Outlook';

  return (
    <div style={{ minHeight:'100vh', background:'var(--bg-base)', display:'flex', flexDirection:'column' }}>

      {/* Nav */}
      <nav style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'14px 20px', borderBottom:'1px solid var(--bg-border)' }}>
        <div style={{ display:'flex', alignItems:'center', gap:9 }}>
          <div style={{ width:32, height:32, background:'var(--accent-glow)', border:'1px solid var(--accent-border)', borderRadius:9, display:'flex', alignItems:'center', justifyContent:'center' }}>
            <Logo size={18}/>
          </div>
          <span style={{ fontSize:16, fontWeight:700 }}>SentiGuard</span>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:6, fontSize:11, color:'var(--text-muted)' }}>
          <div style={{ width:6, height:6, borderRadius:'50%', background:'var(--accent)', boxShadow:'0 0 6px var(--accent)' }}/>
          AI Email Security
        </div>
      </nav>

      {/* Hero */}
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'32px 16px' }}>

        {/* Title */}
        <div style={{ textAlign:'center', marginBottom:36, maxWidth:560, width:'100%' }}>
          <div style={{ display:'inline-flex', alignItems:'center', gap:7, background:'var(--accent-glow)', border:'1px solid var(--accent-border)', borderRadius:99, padding:'4px 12px', marginBottom:16, fontSize:11, color:'var(--accent-light)', fontWeight:600 }}>
            <Zap size={11}/> Real-Time Scam & Phishing Detection
          </div>
          <h1 style={{ fontSize:'clamp(24px,5vw,46px)', fontWeight:800, lineHeight:1.15, marginBottom:14, color:'var(--text-primary)' }}>
            Protect Your Inbox<br/>
            <span style={{ background:'linear-gradient(90deg,#818cf8,#a78bfa)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
              With AI Intelligence
            </span>
          </h1>
          <p style={{ fontSize:'clamp(13px,2vw,15px)', color:'var(--text-secondary)', lineHeight:1.7, margin:'0 auto' }}>
            Detect phishing emails, scam messages and malicious links — with plain-English explanations.
          </p>
        </div>

        {/* Login cards */}
        {mode === 'choice' && (
          <div style={{ display:'flex', gap:12, flexWrap:'wrap', justifyContent:'center', width:'100%', maxWidth:700 }}>
            {[
              {
                id:'gmail', icon:<Mail size={22} color="var(--accent)"/>,
                iconBg:'var(--accent-glow)', iconBorder:'var(--accent-border)',
                title:'Gmail', titleColor:'var(--text-primary)',
                desc:'Connect via Google OAuth. Full inbox access.',
                features:[['Full inbox access',true],['Persistent history',true],['Dashboard & charts',true]],
                border:'var(--accent-border)',
              },
              {
                id:'microsoft', icon:<Mail size={22} color="#60a5fa"/>,
                iconBg:'rgba(96,165,250,0.1)', iconBorder:'rgba(96,165,250,0.25)',
                title:'Outlook', titleColor:'#93c5fd',
                desc:'Connect via Microsoft OAuth. Outlook, Hotmail & Live.',
                features:[['Full inbox access',true],['Persistent history',true],['Dashboard & charts',true]],
                border:'var(--bg-border)',
              },
              {
                id:'imap', icon:<Server size={22} color="#818cf8"/>,
                iconBg:'rgba(129,140,248,0.1)', iconBorder:'rgba(129,140,248,0.2)',
                title:'Any Email', titleColor:'#a5b4fc',
                desc:'IMAP login for Yahoo, corporate, or custom domains.',
                features:[['Yahoo, iCloud, custom',true],['Custom domain',true],['App password login',true]],
                border:'var(--bg-border)',
              },
              {
                id:'guest', icon:<User size={22} color="var(--text-muted)"/>,
                iconBg:'var(--bg-border)', iconBorder:'var(--bg-border)',
                title:'Guest', titleColor:'var(--text-secondary)',
                desc:'No login needed. Paste any email to analyse.',
                features:[['Paste & analyse',true],['No history saved',false],['No inbox access',false]],
                border:'var(--bg-border)',
              },
            ].map(card => (
              <div key={card.id} onClick={() => setMode(card.id)}
                style={{ width:'clamp(160px,28vw,210px)', background:'var(--bg-elevated)', border:`1px solid ${card.border}`, borderRadius:12, padding:16, cursor:'pointer', transition:'box-shadow 0.2s, border-color 0.2s, transform 0.15s', flex:'1 1 160px', maxWidth:210 }}
                onMouseEnter={e => { e.currentTarget.style.boxShadow='0 8px 24px var(--accent-glow)'; e.currentTarget.style.borderColor='var(--accent-border)'; e.currentTarget.style.transform='translateY(-3px)'; }}
                onMouseLeave={e => { e.currentTarget.style.boxShadow='none'; e.currentTarget.style.borderColor=card.border; e.currentTarget.style.transform='translateY(0)'; }}>
                <div style={{ width:42, height:42, background:card.iconBg, border:`1px solid ${card.iconBorder}`, borderRadius:11, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:12 }}>
                  {card.icon}
                </div>
                <h3 style={{ fontSize:14, fontWeight:700, marginBottom:5, color:card.titleColor }}>{card.title}</h3>
                <p style={{ fontSize:11, color:'var(--text-muted)', lineHeight:1.5, marginBottom:12 }}>{card.desc}</p>
                <div style={{ fontSize:10, color:'var(--text-muted)' }}>
                  {card.features.map(([f,ok],i) => (
                    <div key={i} style={{ display:'flex', alignItems:'center', gap:5, marginBottom:3, opacity:ok?1:0.5 }}>
                      {ok ? <CheckCircle size={9} color="var(--accent)"/> : <XCircle size={9} color="var(--red)"/>} {f}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Gmail */}
        {mode === 'gmail' && (
          <div className="card" style={{ width:'min(360px, 92vw)', border:'1px solid var(--accent-border)' }}>
            <button onClick={() => setMode('choice')} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:12, marginBottom:14, padding:0 }}>← Back</button>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <Mail size={28} color="var(--accent)" style={{ marginBottom:10 }}/>
              <h2 style={{ fontSize:16, fontWeight:700 }}>Connect Gmail</h2>
              <p style={{ fontSize:12, color:'var(--text-secondary)', marginTop:5 }}>Sign in with Google to access your inbox</p>
            </div>
            <button className="btn btn-primary" onClick={handleGmailLogin} disabled={loading}
              style={{ width:'100%', justifyContent:'center', padding:'12px', fontSize:14 }}>
              <Mail size={15}/> {loading ? 'Connecting…' : t('sign_in_google')}
            </button>
            <p style={{ fontSize:11, color:'var(--text-muted)', textAlign:'center', marginTop:10 }}>
              Read-only access · Scan results saved to your history
            </p>
          </div>
        )}

        {/* Microsoft */}
        {mode === 'microsoft' && (
          <div className="card" style={{ width:'min(360px, 92vw)', border:'1px solid rgba(96,165,250,0.3)' }}>
            <button onClick={() => setMode('choice')} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:12, marginBottom:14, padding:0 }}>← Back</button>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <Mail size={28} color="#60a5fa" style={{ marginBottom:10 }}/>
              <h2 style={{ fontSize:16, fontWeight:700, color:'#93c5fd' }}>Connect Outlook</h2>
              <p style={{ fontSize:12, color:'var(--text-secondary)', marginTop:5 }}>Sign in with Microsoft to access your inbox</p>
            </div>
            {error && (
              <div style={{ background:'rgba(248,113,113,0.1)', border:'1px solid rgba(248,113,113,0.3)', borderRadius:8, padding:'9px 12px', marginBottom:12, fontSize:12, color:'var(--red)', display:'flex', gap:7 }}>
                <XCircle size={13} style={{ flexShrink:0, marginTop:1 }}/> {error}
              </div>
            )}
            <button className="btn btn-primary" onClick={handleMicrosoftLogin} disabled={loading}
              style={{ width:'100%', justifyContent:'center', padding:'12px', fontSize:14, background:'#2563eb' }}>
              <Mail size={15}/> {loading ? 'Connecting…' : 'Sign in with Microsoft'}
            </button>
            <p style={{ fontSize:11, color:'var(--text-muted)', textAlign:'center', marginTop:10 }}>
              Read-only · Outlook, Hotmail & Live accounts
            </p>
          </div>
        )}

        {/* IMAP */}
        {mode === 'imap' && (
          <div className="card" style={{ width:'min(400px, 92vw)', border:'1px solid rgba(129,140,248,0.3)' }}>
            <button onClick={() => setMode('choice')} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:12, marginBottom:14, padding:0 }}>← Back</button>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <Server size={26} color="#818cf8" style={{ marginBottom:10 }}/>
              <h2 style={{ fontSize:16, fontWeight:700, color:'#a5b4fc' }}>IMAP Email Login</h2>
              <p style={{ fontSize:12, color:'var(--text-secondary)', marginTop:5 }}>Gmail, Yahoo, iCloud, or any IMAP server</p>
            </div>
            {error && (
              <div style={{ background:'rgba(248,113,113,0.1)', border:'1px solid rgba(248,113,113,0.3)', borderRadius:8, padding:'9px 12px', marginBottom:12, fontSize:12, color:'var(--red)', display:'flex', gap:7 }}>
                <XCircle size={13} style={{ flexShrink:0, marginTop:1 }}/> {error}
              </div>
            )}
            {isOutlookDomain && (
              <div style={{ background:'rgba(96,165,250,0.1)', border:'1px solid rgba(96,165,250,0.3)', borderRadius:8, padding:'10px 12px', marginBottom:12, fontSize:12, color:'#93c5fd' }}>
                Microsoft no longer allows password-based IMAP login for Outlook/Hotmail/Live accounts.
                <button type="button" onClick={handleMicrosoftLogin} disabled={loading}
                  style={{ display:'block', width:'100%', marginTop:8, background:'#2563eb', border:'none', borderRadius:6, color:'#fff', padding:'8px', fontSize:12, fontWeight:600, cursor:'pointer' }}>
                  {loading ? 'Connecting…' : 'Sign in with Microsoft instead'}
                </button>
              </div>
            )}
            <form onSubmit={handleImapLogin}>
              <div style={{ marginBottom:10 }}>
                <label style={{ fontSize:10, fontWeight:600, color:'var(--text-muted)', display:'block', marginBottom:4, textTransform:'uppercase', letterSpacing:0.5 }}>
                  Email {provider && <span style={{ color:'var(--accent)', fontWeight:500, textTransform:'none' }}>— {provider}</span>}
                </label>
                <input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" required/>
              </div>
              <div style={{ marginBottom:10 }}>
                <label style={{ fontSize:10, fontWeight:600, color:'var(--text-muted)', display:'block', marginBottom:4, textTransform:'uppercase', letterSpacing:0.5 }}>App Password</label>
                <div style={{ position:'relative' }}>
                  <input type={showPass?'text':'password'} value={password} onChange={e=>setPassword(e.target.value)}
                    placeholder="Use app password, not main password" required style={{ paddingRight:38 }}/>
                  <button type="button" onClick={() => setShowPass(p=>!p)}
                    style={{ position:'absolute', right:10, top:'50%', transform:'translateY(-50%)', background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer' }}>
                    {showPass ? <EyeOff size={14}/> : <Eye size={14}/>}
                  </button>
                </div>
              </div>
              <button type="button" onClick={() => setShowAdv(a=>!a)}
                style={{ background:'none', border:'none', color:'var(--text-muted)', fontSize:11, cursor:'pointer', display:'flex', alignItems:'center', gap:4, marginBottom: showAdv ? 10 : 14 }}>
                {showAdv ? <ChevronUp size={12}/> : <ChevronDown size={12}/>} Advanced settings
              </button>
              {showAdv && (
                <div style={{ background:'var(--bg-surface)', borderRadius:8, padding:10, marginBottom:12 }}>
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 72px', gap:8 }}>
                    <div>
                      <label style={{ fontSize:9, color:'var(--text-muted)', fontWeight:600, display:'block', marginBottom:3, textTransform:'uppercase' }}>IMAP Server</label>
                      <input value={imapHost} onChange={e=>setImapHost(e.target.value)} placeholder="mail.yourdomain.com"/>
                    </div>
                    <div>
                      <label style={{ fontSize:9, color:'var(--text-muted)', fontWeight:600, display:'block', marginBottom:3, textTransform:'uppercase' }}>Port</label>
                      <input value={imapPort} onChange={e=>setImapPort(e.target.value)} placeholder="993"/>
                    </div>
                  </div>
                </div>
              )}
              <button type="submit" className="btn btn-primary" disabled={loading}
                style={{ width:'100%', justifyContent:'center', padding:'12px', fontSize:14 }}>
                <Lock size={14}/> {loading ? 'Connecting…' : t('connect_mailbox')}
              </button>
            </form>
            <div style={{ marginTop:12, padding:'9px 11px', background:'var(--bg-surface)', borderRadius:7, fontSize:10, color:'var(--text-muted)', lineHeight:1.7 }}>
              <strong style={{ color:'var(--text-secondary)' }}>Gmail:</strong> Enable IMAP in Settings, use App Password from myaccount.google.com<br/>
              <strong style={{ color:'var(--text-secondary)' }}>Outlook:</strong> Password IMAP is no longer supported by Microsoft — use Sign in with Microsoft instead
            </div>
          </div>
        )}

        {/* Guest */}
        {mode === 'guest' && (
          <div className="card" style={{ width:'min(340px, 92vw)' }}>
            <button onClick={() => setMode('choice')} style={{ background:'none', border:'none', color:'var(--text-muted)', cursor:'pointer', fontSize:12, marginBottom:14, padding:0 }}>← Back</button>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <User size={26} color="var(--text-muted)" style={{ marginBottom:10 }}/>
              <h2 style={{ fontSize:16, fontWeight:700 }}>Guest Mode</h2>
              <p style={{ fontSize:12, color:'var(--text-secondary)', marginTop:5 }}>Paste any email for instant analysis. No account needed.</p>
            </div>
            <button className="btn btn-secondary" onClick={handleGuestLogin} disabled={loading}
              style={{ width:'100%', justifyContent:'center', padding:'12px', fontSize:14 }}>
              <User size={14}/> {loading ? 'Loading…' : t('continue_guest')}
            </button>
          </div>
        )}

        {/* Feature strip */}
        {mode === 'choice' && (
          <div style={{ display:'flex', gap:16, marginTop:36, flexWrap:'wrap', justifyContent:'center' }}>
            {[
              [<Shield size={13}/>, '98.93% ML accuracy'],
              [<Zap size={13}/>,    'Real-time scanning'],
              [<Lock size={13}/>,   'Read-only access'],
              [<Globe size={13}/>,  'VirusTotal checks'],
              [<Globe size={13}/>,  'English + Bahasa Malaysia'],
            ].map(([icon, text], i) => (
              <div key={i} style={{ display:'flex', alignItems:'center', gap:5, fontSize:12, color:'var(--text-muted)' }}>
                <span style={{ color:'var(--accent)' }}>{icon}</span> {text}
              </div>
            ))}
          </div>
        )}
      </div>

      <footer style={{ textAlign:'center', padding:'16px 16px 20px', fontSize:11, color:'var(--text-muted)' }}>
        © {new Date().getFullYear()} SentiGuard. All rights reserved.
      </footer>
    </div>
  );
}
