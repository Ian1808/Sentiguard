import React, { useState } from 'react';
import { Brain, Link, Mail, CheckCircle, Globe, Zap, Database, BarChart2 } from 'lucide-react';

function Tabs({ tabs, active, onChange }) {
  return (
    <div id="ml-tabs" style={{ display: 'flex', gap: 0, borderBottom: '1px solid var(--bg-border)', marginBottom: 20, overflowX: 'auto', overflowY: 'hidden', scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
      <style>{`#ml-tabs::-webkit-scrollbar { display: none; }`}</style>
      {tabs.map(tab => (
        <button key={tab.id} onClick={() => onChange(tab.id)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: '10px 16px',
            fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0,
            color: active === tab.id ? 'var(--accent-light)' : 'var(--text-muted)',
            borderBottom: active === tab.id ? '2px solid var(--accent)' : '2px solid transparent',
            marginBottom: -1, display: 'flex', alignItems: 'center', gap: 6, transition: 'color 0.15s',
          }}>
          {tab.icon} {tab.label}
        </button>
      ))}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 6, gap: 12 }}>
      <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{label}</span>
      <span style={{ color: 'var(--text-secondary)', textAlign: 'right', lineHeight: 1.4 }}>{value}</span>
    </div>
  );
}

function MiniGrid({ items }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(120px,1fr))', gap: 6, marginBottom: 12 }}>
      {items.map(([k, v], i) => (
        <div key={i} style={{ background: 'var(--bg-base)', borderRadius: 7, padding: '8px 10px' }}>
          <div style={{ fontSize: 9, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 3 }}>{k}</div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500, lineHeight: 1.4 }}>{v}</div>
        </div>
      ))}
    </div>
  );
}

export default function AboutPage() {
  const [mlTab, setMlTab] = useState('models');

  return (
    <div style={{ flex: 1, overflowY: 'auto', width: '100%' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: 'clamp(16px,4vw,32px) clamp(16px,4vw,32px) 40px', boxSizing: 'border-box' }}>

        {/* Hero */}
        <div style={{ textAlign: 'center', marginBottom: 30, paddingTop: 4 }}>
          <div style={{
            width: 70, height: 70, borderRadius: 18, background: '#1e1b4b',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 14px', boxShadow: '0 0 0 1px rgba(99,102,241,0.4)'
          }}>
            <svg width="42" height="42" viewBox="0 0 44 44" fill="none">
              <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="#4f46e5" opacity="0.18" />
              <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="none" stroke="#818cf8" strokeWidth="1.6" />
              <path d="M14.5 21.5 L20 27 L30.5 14.5" stroke="#34d399" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </div>
          <h1 style={{
            fontSize: 'clamp(22px,5vw,28px)', fontWeight: 800, marginBottom: 8,
            color: 'var(--text-primary)', letterSpacing: -0.5
          }}>SentiGuard <span style={{
            fontSize: '0.5em', fontWeight: 700, color: 'var(--accent-light)',
            background: 'var(--accent-glow)', border: '1px solid var(--accent-border)',
            borderRadius: 99, padding: '3px 10px', verticalAlign: 'middle', marginLeft: 6,
          }}>v2.3</span></h1>
          <p style={{
            fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7,
            maxWidth: 520, margin: '0 auto 14px'
          }}>
            AI-powered scam and phishing detection for your inbox — built for Malaysia, useful everywhere.
          </p>
          <span className="badge badge-accent" style={{ fontSize: 11, padding: '4px 14px' }}>
            Trained on real phishing data, English + Bahasa Malaysia
          </span>
        </div>

        {/* Info chips */}
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))', gap:10, marginBottom:20 }}>
          {[
            { label: 'Version', value: 'SentiGuard v2.2' },
            { label: 'Model accuracy', value: '98.93% on held-out test data' },
            { label: 'Languages', value: 'English & Bahasa Malaysia' },
            { label: 'Threat intelligence', value: 'VirusTotal (90+ scanners)' },
          ].map((item, i) => (
            <div key={i} className="card" style={{ padding: '11px 14px' }}>
              <div className="section-label" style={{ marginBottom: 4 }}>{item.label}</div>
              <div style={{ fontSize: 12, color: 'var(--text-primary)', lineHeight: 1.4 }}>{item.value}</div>
            </div>
          ))}
        </div>

        {/* Two-column grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(290px,1fr))', gap: 14, marginBottom: 20 }}>
          {/* Objectives */}
          <div className="card">
            <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, color: 'var(--accent-light)' }}>What SentiGuard Does</h2>
            {[
              {
                icon: <Brain size={13} color="var(--accent)" />, title: 'Scam & Phishing Detection',
                desc: 'Ensemble (LR+CNB+SVC) for emails; Random Forest for URLs across 3 datasets with 100k+ emails and 651k URLs.'
              },
              {
                icon: <Globe size={13} color="#818cf8" />, title: 'Multi-Provider Inbox Scanning',
                desc: 'Gmail OAuth, Microsoft OAuth (Outlook/Hotmail/Live), IMAP (any provider) and Guest modes. Mobile-responsive with customisable security dashboard.'
              },
              {
                icon: <Link size={13} color="var(--green)" />, title: 'Real-Time Threat Intelligence',
                desc: 'VirusTotal API (90+ scanners) cross-checks URLs extracted from emails. Results session-cached.'
              },
              {
                icon: <Zap size={13} color="var(--yellow)" />, title: 'Plain-Language Explanations',
                desc: 'Plain-English verdicts, red flags, safe indicators and step-by-step mitigation advice per email.'
              },
              {
                icon: <CheckCircle size={13} color="var(--green)" />, title: 'Reliability & Security',
                desc: 'AES-128-CBC credential encryption, automated weekly model retraining with a hard bias/accuracy safety gate before any deploy.'
              },
            ].map((obj, i, a) => (
              <div key={i} style={{
                display: 'flex', gap: 10, paddingBottom: i < a.length - 1 ? 12 : 0,
                borderBottom: i < a.length - 1 ? '1px solid var(--bg-border)' : 'none',
                marginBottom: i < a.length - 1 ? 12 : 0
              }}>
                <div style={{ marginTop: 2, flexShrink: 0 }}>{obj.icon}</div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 3, color: 'var(--text-primary)' }}>{obj.title}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>{obj.desc}</div>
                </div>
              </div>
            ))}
          </div>
          {/* Tech stack */}
          <div className="card">
            <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 14, color: 'var(--accent-light)' }}>Technology Stack</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[
                { cat: 'Frontend', items: ['React.js 18', 'Recharts', 'Axios', 'Vercel'] },
                { cat: 'Backend', items: ['Python Flask', 'Render', 'Supabase (Postgres)', 'AES-128-CBC'] },
                { cat: 'ML / NLP', items: ['TF-IDF + LR', 'Complement NB', 'LinearSVC', 'Random Forest'] },
                { cat: 'APIs', items: ['Gmail OAuth 2.0', 'Microsoft Graph API', 'VirusTotal v3', 'IMAP SSL'] },
              ].map((t, i) => (
                <div key={i} style={{ background: 'var(--bg-elevated)', borderRadius: 8, padding: '10px 12px', border: '1px solid var(--bg-border)' }}>
                  <div className="section-label" style={{ marginBottom: 7 }}>{t.cat}</div>
                  {t.items.map((item, j) => (
                    <div key={j} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      <CheckCircle size={9} color="var(--accent)" /> {item}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ML Model Specifications */}
        <div className="card" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
            <Brain size={16} color="var(--accent)" />
            <h2 style={{ fontSize: 14, fontWeight: 700, color: 'var(--accent-light)' }}>ML Model Specifications</h2>
          </div>
          <Tabs
            tabs={[
              { id: 'models', label: 'Model Details', icon: <BarChart2 size={12} /> },
              { id: 'datasets', label: 'Datasets Used', icon: <Database size={12} /> },
              { id: 'features', label: 'URL Features (33)', icon: <Link size={12} /> },
            ]}
            active={mlTab}
            onChange={setMlTab}
          />

          {mlTab === 'models' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12 }}>
              {[
                {
                  icon: <Mail size={14} color="var(--accent)" />,
                  title: 'Email Scam Classifier',
                  rows: [
                    ['Algorithm', 'Ensemble: LR (50%) + CNB (25%) + LinearSVC (25%)'],
                    ['Training set', '~13,800 samples — real phishing/scam corpora + capped supplementary sources + synthetic English & Malay'],
                    ['Vocabulary', '30,000 TF-IDF features, trigrams (1–3)'],
                    ['Test accuracy', '98.93% on held-out split'],
                    ['CV Accuracy', '~98.3% (5-fold)'],
                    ['Bias audit', 'Diagnosed & fixed: v1 trained "legit" almost entirely on 2001 Enron corporate jargon — see ml/README.md'],
                    ['Languages', 'English + Bahasa Malaysia'],
                    ['Thresholds', 'HIGH ≥70 · MEDIUM ≥60 · LOW <60'],
                    ['Safety gate', 'Automated weekly retrain blocked from deploying unless it passes a bias smoke-test + accuracy floor'],
                  ],
                  badge: '98.93% ensemble accuracy',
                },
                {
                  icon: <Link size={14} color="#818cf8" />,
                  title: 'URL Phishing Classifier',
                  rows: [
                    ['Algorithm', 'Random Forest (300 trees, max_depth=12)'],
                    ['Training set', '15,000 URLs (6k benign + 9k malicious)'],
                    ['Features', '33 hand-engineered URL features'],
                    ['Classes', 'Benign vs Malicious (phishing+malware+defacement)'],
                    ['Test accuracy', '89.43% on 3,000-sample holdout'],
                    ['CV Accuracy', '88.62% ± 0.91% (5-fold)'],
                    ['CV F1', '0.9020 ± 0.0080'],
                    ['Confusion', 'TN=1,096  FP=104  |  FN=213  TP=1,587'],
                    ['Top features', 'domain_token_count, num_slashes, num_dots'],
                    ['Extra', 'VirusTotal API (90+ scanners) authoritative check'],
                  ],
                  badge: '89.43% accuracy · 88.6% CV',
                },
              ].map((m, mi) => (
                <div key={mi} style={{ background: 'var(--bg-elevated)', borderRadius: 10, padding: 16, border: '1px solid var(--bg-border)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    {m.icon}
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{m.title}</span>
                  </div>
                  {m.rows.map(([k, v], i) => <InfoRow key={i} label={k} value={v} />)}
                  <div style={{
                    marginTop: 12, padding: '7px 12px',
                    background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.25)',
                    borderRadius: 8, fontSize: 11, color: 'var(--green)', fontWeight: 700, textAlign: 'center'
                  }}>
                    ✅ {m.badge}
                  </div>
                </div>
              ))}
            </div>
          )}

          {mlTab === 'datasets' && (
            <div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
                {[
                  { val: '13,800', label: 'Total training emails', color: 'var(--accent-light)' },
                  { val: '651,191', label: 'URL samples available', color: '#818cf8' },
                  { val: '2', label: 'Languages (English + Malay)', color: 'var(--green)' },
                ].map((s, i) => (
                  <div key={i} style={{ flex: 1, minWidth: 100, background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', borderRadius: 10, padding: '10px 14px', textAlign: 'center' }}>
                    <div style={{ fontSize: 20, fontWeight: 800, color: s.color, lineHeight: 1 }}>{s.val}</div>
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 5 }}>{s.label}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {[
                  {
                    name: 'Nazario + Nigerian Fraud Corpora (Kaggle)', badge: 'Email Model — Primary',
                    bc: 'var(--accent-light)', bb: 'var(--accent-glow)', bbd: 'var(--accent-border)',
                    hb: 'var(--accent-glow)', hbd: 'var(--accent-border)', nc: 'var(--accent-light)',
                    items: [['Source', 'naserabdullahalam (six-corpus)'], ['Nazario', '1,564 real phishing'], ['Nigerian Fraud', '3,331 real 419 scam'], ['Quality', 'Genuine, unmixed scam/phishing — not generic spam']],
                    desc: 'Used as the primary positive (scam/phishing) class — these are real, individually-verified phishing/fraud corpora, unlike the generic commercial spam that dominated v1\'s training data.',
                  },
                  {
                    name: 'Enron + CEAS_08 (Kaggle)', badge: 'Email Model — Capped, supplementary',
                    bc: '#a5b4fc', bb: 'rgba(129,140,248,0.12)', bbd: 'rgba(129,140,248,0.3)',
                    hb: 'rgba(129,140,248,0.07)', hbd: 'rgba(129,140,248,0.2)', nc: '#a5b4fc',
                    items: [['Enron used as', 'legit-tone only (its "phish" label is injected spam, excluded)'], ['Cap', '3,000 rows each, capped'], ['Why capped', 'v1 trained "legit" almost entirely on this 2001 corporate jargon — now a minority supplementary signal, not the backbone']],
                    desc: 'Bias root cause from v1: see ml/README.md for the full diagnosis and before/after test results.',
                  },
                  {
                    name: 'Synthetic Full-Structure Emails (English + Malay)', badge: 'Email Model — Modern coverage',
                    bc: 'var(--yellow)', bb: 'rgba(251,191,36,0.1)', bbd: 'rgba(251,191,36,0.3)',
                    hb: 'rgba(251,191,36,0.06)', hbd: 'rgba(251,191,36,0.2)', nc: '#fde68a',
                    items: [['English legit', '575 templates'], ['English scam', '425 templates'], ['Malay legit', '275 templates'], ['Malay scam', '350 templates'], ['Generation', 'Slot-filled for genuine variety, not fixed repeated phrases']],
                    desc: 'Shopee/Grab/Lazada orders · Maybank/CIMB statements · Unifi bills · LHDN/KWSP/JPJ notices and scams — covers modern marketing-style legit email and politely-worded phishing the older datasets missed entirely.',
                  },
                  {
                    name: 'Malicious URLs Dataset (Kaggle)', badge: 'URL Model',
                    bc: 'var(--green)', bb: 'rgba(74,222,128,0.1)', bbd: 'rgba(74,222,128,0.3)',
                    hb: 'rgba(74,222,128,0.06)', hbd: 'rgba(74,222,128,0.2)', nc: '#86efac',
                    items: [['Source', 'sid321axn'], ['Total', '651,191 URLs'], ['Benign', '428,103'], ['Phishing', '94,111'], ['Malware', '32,520'], ['Used', '15,000 balanced']],
                    desc: 'Defacement and malware URLs treated as malicious alongside phishing, exposing the model to wider threat patterns.',
                  },
                ].map((d, i) => (
                  <div key={i} style={{ background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', borderRadius: 12, overflow: 'hidden' }}>
                    <div style={{
                      padding: '10px 16px', background: d.hb, borderBottom: `1px solid ${d.hbd}`,
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap'
                    }}>
                      <span style={{ fontSize: 13, fontWeight: 700, color: d.nc }}>📦 {d.name}</span>
                      <span style={{
                        fontSize: 10, fontWeight: 700, padding: '3px 10px', borderRadius: 99,
                        background: d.bb, color: d.bc, border: `1px solid ${d.bbd}`, whiteSpace: 'nowrap'
                      }}>{d.badge}</span>
                    </div>
                    <div style={{ padding: 16 }}>
                      <MiniGrid items={d.items} />
                      <p style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.7, margin: 0 }}>{d.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {mlTab === 'features' && (
            <div>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 14, lineHeight: 1.6 }}>
                The URL classifier uses <strong style={{ color: 'var(--text-secondary)' }}>33 hand-engineered features</strong> extracted
                deterministically from each URL — no embeddings, fast and fully interpretable.
              </p>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--bg-border)', borderRadius: 8 }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, minWidth: 440 }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-elevated)' }}>
                      {['Feature', 'Description', 'Signal'].map(h => (
                        <th key={h} style={{
                          padding: '9px 12px', textAlign: 'left', color: 'var(--text-muted)',
                          fontWeight: 600, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5,
                          whiteSpace: 'nowrap', borderBottom: '1px solid var(--bg-border)'
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ['url_length', 'Total character length of the URL', 'Medium'],
                      ['domain_length', 'Length of the domain portion only', 'Medium'],
                      ['path_length', 'Length of the path after domain', 'Low'],
                      ['num_dots', 'Count of dots in the URL', 'Medium'],
                      ['num_hyphens', 'Count of hyphens in the URL', 'Medium'],
                      ['num_underscores', 'Count of underscores', 'Low'],
                      ['num_slashes', 'Count of forward slashes', 'High'],
                      ['num_digits', 'Total digit characters', 'Medium'],
                      ['num_special', 'Special chars (@?=&%#~+) count', 'High'],
                      ['has_ip', '1 if domain is a raw IP address', 'Very high'],
                      ['has_at_symbol', '1 if @ present — tricks browsers into ignoring real domain', 'Very high'],
                      ['has_double_slash', '1 if // in path (outside protocol)', 'High'],
                      ['has_https', '1 if URL uses HTTPS (many phishing URLs also use HTTPS)', 'Low'],
                      ['num_subdomains', 'Subdomain count beyond www', 'High'],
                      ['suspicious_words', 'Count of phishing keywords in URL', 'Very high'],
                      ['suspicious_tld', '1 if TLD is suspicious (.xyz .top .tk etc.)', 'Very high'],
                      ['domain_digit_ratio', 'Ratio of digit chars in domain', 'High'],
                      ['has_port', '1 if non-standard port specified', 'High'],
                      ['path_depth', 'Slash count in path', 'Medium'],
                      ['has_redirect', '1 if URL has redirect params (url= goto= redir=)', 'Very high'],
                      ['is_trusted_domain', '1 if registrable domain is in safe whitelist', 'Very high'],
                      ['subdomain_length', 'Length of first subdomain label', 'High'],
                      ['very_long_subdomain', '1 if subdomain has 20+ consecutive chars', 'High'],
                      ['long_domain_parts', 'Count of domain parts > 15 chars', 'High'],
                      ['brand_in_domain', '1 if brand name in domain but NOT a trusted site', 'Very high'],
                      ['hyphen_count_domain', 'Hyphens in domain name only', 'High'],
                      ['domain_token_count', 'Tokens when splitting domain on - and .', 'High'],
                      ['path_has_login', '1 if path has login/verify/secure/password', 'High'],
                      ['suspicious_numbers', '1 if domain has 3+ consecutive digits', 'Medium'],
                      ['path_segments', 'Directory segments in path (cap 10)', 'Medium'],
                      ['query_length', 'Query string length after ? (cap 200)', 'Medium'],
                      ['has_hex', '1 if URL contains % hex encoding', 'High'],
                      ['brand_brand_combo', '1 if domain has brand-hyphen pattern (apple-support.xyz)', 'Very high'],
                    ].map(([feat, desc, signal], i) => {
                      const c = signal === 'Very high' ? '#f87171' : signal === 'High' ? '#fbbf24' : signal === 'Low' ? '#94a3b8' : 'var(--text-muted)';
                      return (
                        <tr key={i} style={{ borderBottom: '1px solid var(--bg-border)' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-hover)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                          <td style={{ padding: '7px 12px', fontFamily: 'monospace', fontSize: 10, color: 'var(--accent-light)', whiteSpace: 'nowrap' }}>{feat}</td>
                          <td style={{ padding: '7px 12px', color: 'var(--text-secondary)', lineHeight: 1.5 }}>{desc}</td>
                          <td style={{ padding: '7px 12px', whiteSpace: 'nowrap' }}>
                            <span style={{ fontSize: 10, fontWeight: 600, color: c }}>{signal}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Mission */}
        <div className="card" style={{ borderColor: 'var(--accent-border)', background: 'var(--accent-glow)' }}>
          <h2 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8, color: 'var(--accent-light)' }}>
            Our Mission
          </h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, margin: 0 }}>
            Scams and phishing attacks are getting harder to spot, and the people most at risk are often the
            least equipped to recognise the warning signs. SentiGuard exists to close that gap — combining an
            ensemble of machine learning models, real-time threat intelligence, and plain-language explanations
            so that anyone, regardless of technical background, can understand exactly why an email looks
            dangerous and what to do about it. Built with bilingual coverage for English and Bahasa Malaysia,
            and continuously improved through an automated, safety-gated retraining pipeline.
          </p>
        </div>

      </div>

      <footer style={{ textAlign: 'center', padding: '20px 16px', fontSize: 11, color: 'var(--text-muted)' }}>
        © {new Date().getFullYear()} SentiGuard. All rights reserved.
      </footer>
    </div>
  );
}
