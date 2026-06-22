import React from 'react';
import { Bell, Clock, ListFilter, User, Trash2, Mail, Server, Shield } from 'lucide-react';

export const DEFAULT_SETTINGS = {
  pollIntervalMs: 45000,
  notificationsEnabled: true,
  defaultPageSize: 50,
};

export const POLL_OPTIONS = [
  { value: 15000, label: 'Every 15 seconds' },
  { value: 30000, label: 'Every 30 seconds' },
  { value: 45000, label: 'Every 45 seconds (default)' },
  { value: 60000, label: 'Every 1 minute' },
  { value: 120000, label: 'Every 2 minutes' },
  { value: 0, label: 'Off — check manually only' },
];

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

function Row({ icon, title, desc, children }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '14px 0', borderBottom: '1px solid var(--bg-border)' }}>
      <div style={{ marginTop: 2, flexShrink: 0, color: 'var(--accent-light)' }}>{icon}</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{title}</div>
        {desc && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{desc}</div>}
      </div>
      <div style={{ flexShrink: 0 }}>{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange }) {
  return (
    <button onClick={() => onChange(!checked)}
      style={{
        width: 38, height: 22, borderRadius: 99, border: 'none', cursor: 'pointer', position: 'relative',
        background: checked ? 'var(--accent)' : 'var(--bg-border)', transition: 'background 0.15s',
      }}>
      <span style={{
        position: 'absolute', top: 2, left: checked ? 18 : 2, width: 18, height: 18, borderRadius: '50%',
        background: '#fff', transition: 'left 0.15s', boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
      }} />
    </button>
  );
}

export default function SettingsPage({ settings, onChange, user, mode, onClearCache, onClearHistory, historyCount }) {
  const modeLabel = { user: 'Gmail (OAuth)', outlook: 'Microsoft (OAuth)', imap: 'IMAP', guest: 'Guest' }[mode] || mode;
  const ModeIcon = mode === 'imap' ? Server : Mail;

  const update = (patch) => onChange({ ...settings, ...patch });

  return (
    <div style={{ flex: 1, overflowY: 'auto', width: '100%' }}>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: 'clamp(16px,4vw,32px)' }}>

        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4, color: 'var(--text-primary)' }}>Settings</h1>
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 24 }}>
          Preferences are saved on this device for your account.
        </p>

        {/* Account */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>Account</h2>
          <Row icon={<User size={15} />} title={user?.name || 'Account'} desc={user?.email}>
            <span className="badge badge-accent" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <ModeIcon size={11} /> {modeLabel}
            </span>
          </Row>
        </div>

        {/* New email checking */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>New Email Checking</h2>
          <Row icon={<Clock size={15} />} title="Check frequency"
            desc="How often SentiGuard checks your mailbox for new messages in the background.">
            <select value={settings.pollIntervalMs} onChange={e => update({ pollIntervalMs: Number(e.target.value) })}
              style={{ width: 'auto', fontSize: 12, padding: '6px 10px' }}>
              {POLL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Row>
          <Row icon={<Bell size={15} />} title="New email notifications"
            desc="Show a toast and highlight new emails when they arrive automatically.">
            <Toggle checked={settings.notificationsEnabled} onChange={v => update({ notificationsEnabled: v })} />
          </Row>
        </div>

        {/* Inbox display */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>Inbox Display</h2>
          <Row icon={<ListFilter size={15} />} title="Default emails shown"
            desc="How many emails load by default when you open the inbox. You can still adjust the slider per session.">
            <select value={settings.defaultPageSize} onChange={e => update({ defaultPageSize: Number(e.target.value) })}
              style={{ width: 'auto', fontSize: 12, padding: '6px 10px' }}>
              {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n} emails</option>)}
            </select>
          </Row>
        </div>

        {/* Data & privacy */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>Data on This Device</h2>
          <Row icon={<Trash2 size={15} />} title="Clear cached inbox"
            desc="Removes the locally cached email list used to make the inbox open instantly. Your scan history on the server is not affected.">
            <button className="btn btn-secondary" style={{ fontSize: 11.5 }} onClick={onClearCache}>
              Clear cache
            </button>
          </Row>
          {onClearHistory && (
            <Row icon={<Trash2 size={15} color="var(--red)" />} title="Clear all scan history"
              desc={`Permanently deletes all saved scan results${historyCount ? ` (${historyCount} scans)` : ''}. This cannot be undone.`}>
              <button className="btn btn-secondary" style={{ fontSize: 11.5, color: 'var(--red)' }}
                disabled={!historyCount} onClick={onClearHistory}>
                Clear history
              </button>
            </Row>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '12px 14px', borderRadius: 10, background: 'var(--accent-glow)', border: '1px solid var(--accent-border)' }}>
          <Shield size={14} color="var(--accent-light)" style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.6, margin: 0 }}>
            These preferences only affect how SentiGuard behaves in your browser on this device. They don't change
            how emails are scanned or scored — risk detection always uses the same model for everyone.
          </p>
        </div>
      </div>
    </div>
  );
}
