import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import { Bell, Clock, ListFilter, User, Trash2, Mail, Server, Shield, Plus, RefreshCw, X, Loader, Sun, Moon, HelpCircle, Globe } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import { useLanguage } from '../i18n/LanguageContext';

export const DEFAULT_SETTINGS = {
  pollIntervalMs: 45000,
  notificationsEnabled: true,
  defaultPageSize: 50,
  theme: 'dark',
};

export const POLL_OPTIONS = [
  { value: 15000, label: '15 seconds' },
  { value: 30000, label: '30 seconds' },
  { value: 45000, label: '45 seconds (default)' },
  { value: 60000, label: '1 minute' },
  { value: 120000, label: '2 minutes' },
  { value: 0, label: 'Off — manual only' },
];

const PAGE_SIZE_OPTIONS = [25, 50, 100, 200];

function Row({ icon, title, desc, children }) {
  return (
    <div style={{
      display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 10,
      padding: '14px 0', borderBottom: '1px solid var(--bg-border)',
    }}>
      <div style={{ marginTop: 2, flexShrink: 0, color: 'var(--accent-light)' }}>{icon}</div>
      <div style={{ flex: '1 1 200px', minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 2 }}>{title}</div>
        {desc && <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>{desc}</div>}
      </div>
      <div style={{ flexShrink: 0, maxWidth: '100%' }}>{children}</div>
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

export default function SettingsPage({ settings, onChange, user, mode, onClearCache, onClearHistory, historyCount, setUser, onReplayTour }) {
  const { t, language, setLanguage } = useLanguage();
  const modeLabel = { user: 'Gmail (OAuth)', outlook: 'Microsoft (OAuth)', imap: 'IMAP', guest: 'Guest' }[mode] || mode;
  const ModeIcon = mode === 'imap' ? Server : Mail;
  const ICON_FOR_MODE = { user: Mail, outlook: Mail, imap: Server };

  const update = (patch) => onChange({ ...settings, ...patch });

  // ── Linked accounts ───────────────────────────────────────────
  const [accounts, setAccounts] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [switching, setSwitching] = useState(null); // account id being switched to
  const [removing, setRemoving] = useState(null);
  const [imapLinkOpen, setImapLinkOpen] = useState(false);
  const [imapEmail, setImapEmail] = useState('');
  const [imapPassword, setImapPassword] = useState('');
  const [imapError, setImapError] = useState('');
  const [imapBusy, setImapBusy] = useState(false);

  const loadAccounts = useCallback(async () => {
    setAccountsLoading(true);
    try {
      const r = await axios.get(`${API}/accounts`);
      setAccounts(r.data.accounts || []);
      setActiveId(r.data.active_id || null);
    } catch (e) { console.error(e); }
    finally { setAccountsLoading(false); }
  }, []);

  useEffect(() => { if (mode !== 'guest') loadAccounts(); }, [loadAccounts, mode]);

  const handleAddGmail = async () => {
    const r = await axios.get(`${API}/auth/login?link=1`);
    window.location.href = r.data.auth_url;
  };
  const handleAddOutlook = async () => {
    try {
      const r = await axios.get(`${API}/auth/microsoft/login?link=1`);
      window.location.href = r.data.auth_url;
    } catch (e) {
      alert(e.response?.data?.error || 'Could not start Microsoft sign-in.');
    }
  };
  const handleAddImap = async (e) => {
    e.preventDefault();
    setImapError(''); setImapBusy(true);
    try {
      await axios.post(`${API}/auth/imap`, { email: imapEmail, password: imapPassword, link: true });
      setImapLinkOpen(false); setImapEmail(''); setImapPassword('');
      loadAccounts();
    } catch (e) {
      setImapError(e.response?.data?.error || 'Could not link this account.');
    } finally { setImapBusy(false); }
  };

  const handleSwitch = async (accountId) => {
    setSwitching(accountId);
    try {
      await axios.post(`${API}/accounts/switch`, { account_id: accountId });
      // Full reload so every part of the app (inbox cache, polling, mode
      // flags) starts fresh for the newly-active account, rather than
      // trying to live-patch a dozen pieces of state mid-session.
      window.location.reload();
    } catch (e) {
      alert(e.response?.data?.error || 'Could not switch accounts.');
      setSwitching(null);
    }
  };

  const [removeTarget, setRemoveTarget] = useState(null); // account being confirmed for removal
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const handleDeleteAccount = async () => {
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await axios.post(`${API}/account/delete`);
      setDeleteConfirmOpen(false);
      if (setUser) setUser(null);
      window.location.href = '/';
    } catch (e) {
      setDeleteError(e.response?.data?.error || 'Failed to delete account. Please try again.');
      setDeleteBusy(false);
    }
  };

  const handleRemove = async (accountId) => {
    setRemoveTarget(null);
    setRemoving(accountId);
    try {
      await axios.delete(`${API}/accounts/${accountId}`);
      loadAccounts();
    } catch (e) {
      alert(e.response?.data?.error || 'Could not remove this account.');
    } finally { setRemoving(null); }
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', width: '100%' }}>
      <div style={{ maxWidth: 680, margin: '0 auto', padding: 'clamp(16px,4vw,32px)' }}>

        <h1 style={{ fontSize: 22, fontWeight: 800, marginBottom: 4, color: 'var(--text-primary)' }}>{t('settings_title')}</h1>
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 24 }}>
          Preferences are saved on this device for your account.
        </p>

        {/* Linked Accounts */}
        {mode !== 'guest' && (
          <div className="card" style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
              <h2 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)' }}>Linked Accounts</h2>
              <button onClick={loadAccounts} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}>
                <RefreshCw size={13} />
              </button>
            </div>
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.5 }}>
              Manage and switch between multiple mailboxes without logging out.
            </p>

            {accountsLoading ? (
              <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} />
              </div>
            ) : (
              accounts.map(acc => {
                const isActive = acc.id === activeId;
                const AccIcon = ICON_FOR_MODE[acc.mode] || Mail;
                return (
                  <Row key={acc.id} icon={<AccIcon size={15} />} title={acc.name || acc.email}
                    desc={`${acc.email}${isActive ? ' · Active now' : ''}`}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {!isActive && (
                        <button className="btn btn-secondary" style={{ fontSize: 11 }}
                          disabled={switching === acc.id} onClick={() => handleSwitch(acc.id)}>
                          {switching === acc.id ? 'Switching…' : 'Switch to'}
                        </button>
                      )}
                      {!isActive && (
                        <button onClick={() => setRemoveTarget(acc)} disabled={removing === acc.id}
                          style={{ background: 'none', border: '1px solid var(--bg-border)', borderRadius: 6, padding: '0 8px', cursor: 'pointer', color: 'var(--text-muted)' }}
                          title="Remove this account">
                          <X size={13} />
                        </button>
                      )}
                      {isActive && <span className="badge badge-accent">Active</span>}
                    </div>
                  </Row>
                );
              })
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-secondary" style={{ fontSize: 11.5 }} onClick={handleAddGmail}>
                <Plus size={12} /> Add Gmail
              </button>
              <button className="btn btn-secondary" style={{ fontSize: 11.5 }} onClick={handleAddOutlook}>
                <Plus size={12} /> Add Outlook
              </button>
              <button className="btn btn-secondary" style={{ fontSize: 11.5 }} onClick={() => setImapLinkOpen(v => !v)}>
                <Plus size={12} /> Add IMAP account
              </button>
            </div>
          </div>
        )}

        {removeTarget && (
          <ConfirmDialog
            title="Remove this account?"
            message={`"${removeTarget.email}" will be unlinked. You can add it again later with the same login.`}
            confirmLabel="Remove"
            onConfirm={() => handleRemove(removeTarget.id)}
            onCancel={() => setRemoveTarget(null)}
          />
        )}

        {imapLinkOpen && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => { if (e.target === e.currentTarget) setImapLinkOpen(false); }}>
            <div className="card fade-in" style={{ maxWidth: 380, width: '100%', padding: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>Add IMAP Account</h3>
                <button onClick={() => setImapLinkOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}>
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleAddImap}>
                <input value={imapEmail} onChange={e => setImapEmail(e.target.value)} placeholder="Email address"
                  style={{ marginBottom: 10, fontSize: 13 }} required autoFocus />
                <input value={imapPassword} onChange={e => setImapPassword(e.target.value)} type="password" placeholder="Password / app password"
                  style={{ marginBottom: 10, fontSize: 13 }} required />
                {imapError && <div style={{ fontSize: 11.5, color: 'var(--red)', marginBottom: 10 }}>{imapError}</div>}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setImapLinkOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" style={{ flex: 1, justifyContent: 'center' }} disabled={imapBusy}>
                    {imapBusy ? 'Linking…' : 'Link account'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Account (guest mode, or as a fallback) */}
        {mode === 'guest' && (
          <div className="card" style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>Account</h2>
            <Row icon={<User size={15} />} title={user?.name || 'Account'} desc={user?.email}>
              <span className="badge badge-accent" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ModeIcon size={11} /> {modeLabel}
              </span>
            </Row>
          </div>
        )}

        {/* New email checking */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>New Email Checking</h2>
          <Row icon={<Clock size={15} />} title="Check frequency"
            desc="How often SentiGuard checks your mailbox for new messages in the background.">
            <select value={settings.pollIntervalMs} onChange={e => update({ pollIntervalMs: Number(e.target.value) })}
              style={{ width: 'auto', maxWidth: '100%', fontSize: 12, padding: '6px 10px' }}>
              {POLL_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </Row>
          <Row icon={<Bell size={15} />} title="New email notifications"
            desc="Show a toast and highlight new emails when they arrive automatically.">
            <Toggle checked={settings.notificationsEnabled} onChange={v => update({ notificationsEnabled: v })} />
          </Row>
        </div>

        {/* Appearance */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>{t('appearance')}</h2>
          <Row icon={<Sun size={15} />} title="Theme"
            desc="Switch between dark and light mode for the app.">
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { id: 'dark', label: 'Dark', icon: <Moon size={12} /> },
                { id: 'light', label: 'Light', icon: <Sun size={12} /> },
              ].map(t => (
                <button key={t.id} onClick={() => update({ theme: t.id })}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600,
                    padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
                    border: settings.theme === t.id ? '1px solid var(--accent)' : '1px solid var(--bg-border)',
                    background: settings.theme === t.id ? 'var(--accent-glow)' : 'var(--bg-elevated)',
                    color: settings.theme === t.id ? 'var(--accent-light)' : 'var(--text-secondary)',
                  }}>
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </Row>
          <Row icon={<Globe size={15} />} title={t('language')}
            desc="Switches navigation and page titles. Some text — descriptions, error messages, etc. — is still English-only for now.">
            <div style={{ display: 'flex', gap: 6 }}>
              {[
                { id: 'en', label: 'English' },
                { id: 'ms', label: 'Bahasa Malaysia' },
              ].map(opt => (
                <button key={opt.id} onClick={() => setLanguage(opt.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 600,
                    padding: '6px 12px', borderRadius: 8, cursor: 'pointer',
                    border: language === opt.id ? '1px solid var(--accent)' : '1px solid var(--bg-border)',
                    background: language === opt.id ? 'var(--accent-glow)' : 'var(--bg-elevated)',
                    color: language === opt.id ? 'var(--accent-light)' : 'var(--text-secondary)',
                  }}>
                  {opt.label}
                </button>
              ))}
            </div>
          </Row>
        </div>

        {/* Inbox display */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>Inbox Display</h2>
          <Row icon={<ListFilter size={15} />} title="Default emails shown"
            desc="How many emails load by default when you open the inbox. You can still adjust the slider per session.">
            <select value={settings.defaultPageSize} onChange={e => update({ defaultPageSize: Number(e.target.value) })}
              style={{ width: 'auto', maxWidth: '100%', fontSize: 12, padding: '6px 10px' }}>
              {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n} emails</option>)}
            </select>
          </Row>
        </div>

        {/* Help */}
        {onReplayTour && (
          <div className="card" style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>{t('help')}</h2>
            <Row icon={<HelpCircle size={15} />} title="Replay the welcome tour"
              desc="Walk through how Inbox Scanner, Dashboard, and Settings work again.">
              <button className="btn btn-secondary" style={{ fontSize: 11.5 }} onClick={onReplayTour}>
                Replay tour
              </button>
            </Row>
          </div>
        )}

        {/* Data & privacy */}
        <div className="card" style={{ marginBottom: 18 }}>
          <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--accent-light)' }}>{t('data_on_device')}</h2>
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

        {mode !== 'guest' && (
          <div className="card" style={{ marginBottom: 18, borderColor: 'var(--red)' }}>
            <h2 style={{ fontSize: 13, fontWeight: 700, marginBottom: 4, color: 'var(--red)' }}>{t('danger_zone')}</h2>
            <Row icon={<Trash2 size={15} color="var(--red)" />} title="Delete your account"
              desc="Permanently deletes your account, scan history, and any linked accounts. This cannot be undone — there is no recovery period.">
              <button className="btn btn-secondary" style={{ fontSize: 11.5, color: 'var(--red)' }}
                onClick={() => setDeleteConfirmOpen(true)}>
                {t('delete_account')}
              </button>
            </Row>
            {deleteError && <div style={{ fontSize: 11.5, color: 'var(--red)', marginTop: 6 }}>{deleteError}</div>}
          </div>
        )}

        {deleteConfirmOpen && (
          <ConfirmDialog
            title="Delete your account permanently?"
            message="This deletes your account, all scan history, and any linked accounts. This cannot be undone."
            confirmLabel={deleteBusy ? 'Deleting…' : 'Delete permanently'}
            onConfirm={handleDeleteAccount}
            onCancel={() => !deleteBusy && setDeleteConfirmOpen(false)}
          />
        )}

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
