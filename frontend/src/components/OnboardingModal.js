import React, { useState } from 'react';
import { Mail, BarChart3, Settings as SettingsIcon, ShieldCheck, X, ArrowRight } from 'lucide-react';

const STEPS = [
  {
    icon: <ShieldCheck size={28} />,
    title: 'Welcome to SentiGuard',
    body: "SentiGuard scans your inbox for scams and phishing using machine learning, and explains exactly why an email looks risky — not just a yes/no flag. Let's take a quick look around.",
  },
  {
    icon: <Mail size={28} />,
    title: 'Scan your inbox',
    body: "Open Inbox Scanner to load your mailbox. Click any email to analyse it — you'll get a risk score, the specific red flags or safe signals found, and plain-language advice on what to do next.",
  },
  {
    icon: <BarChart3 size={28} />,
    title: 'Track patterns over time',
    body: 'The Dashboard shows your weekly digest, risk distribution, and threat categories. Click "Customise" there to reorder or hide any of these cards to fit how you actually use it.',
  },
  {
    icon: <SettingsIcon size={28} />,
    title: 'Make it yours',
    body: 'In Settings, you can link multiple accounts, adjust notification/poll behaviour, switch theme, and manage your data — including exporting or permanently deleting it whenever you want.',
  },
];

export default function OnboardingModal({ onClose }) {
  const [step, setStep] = useState(0);
  const isLast = step === STEPS.length - 1;
  const current = STEPS[step];

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1200,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
    }}>
      <div className="card fade-in" style={{ maxWidth: 420, width: '100%', padding: 28, position: 'relative' }}>
        <button onClick={onClose} aria-label="Skip onboarding"
          style={{
            position: 'absolute', top: 14, right: 14, background: 'none', border: 'none',
            color: 'var(--text-muted)', cursor: 'pointer', padding: 4,
          }}>
          <X size={16} />
        </button>

        <div style={{
          width: 56, height: 56, borderRadius: 14, margin: '0 auto 16px',
          background: 'var(--accent-glow)', border: '1px solid var(--accent-border)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-light)',
        }}>
          {current.icon}
        </div>

        <h3 style={{ fontSize: 16, fontWeight: 700, textAlign: 'center', marginBottom: 10, color: 'var(--text-primary)' }}>
          {current.title}
        </h3>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.7, textAlign: 'center', marginBottom: 22, minHeight: 66 }}>
          {current.body}
        </p>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 20 }}>
          {STEPS.map((_, i) => (
            <div key={i} style={{
              width: i === step ? 18 : 6, height: 6, borderRadius: 99,
              background: i === step ? 'var(--accent)' : 'var(--bg-border)',
              transition: 'all 0.2s',
            }} />
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {step > 0 && (
            <button className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }}
              onClick={() => setStep(s => s - 1)}>
              Back
            </button>
          )}
          <button className="btn btn-primary" style={{ flex: 2, justifyContent: 'center' }}
            onClick={() => isLast ? onClose() : setStep(s => s + 1)}>
            {isLast ? 'Get Started' : 'Next'} {!isLast && <ArrowRight size={13} />}
          </button>
        </div>

        {!isLast && (
          <button onClick={onClose}
            style={{
              display: 'block', margin: '14px auto 0', background: 'none', border: 'none',
              color: 'var(--text-muted)', fontSize: 11.5, cursor: 'pointer', textDecoration: 'underline',
            }}>
            Skip tour
          </button>
        )}
      </div>
    </div>
  );
}
