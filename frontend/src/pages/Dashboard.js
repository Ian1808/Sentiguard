import React, { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import {
  Mail, BarChart2, LogOut, RefreshCw, Menu, X,
  Search, Zap, Download, Trash2, Loader, Info, Server, CheckCircle, CheckSquare, Square, Settings, ArrowLeft, ShieldAlert
} from 'lucide-react';
import EmailList from '../components/EmailList';
import AnalysisPanel from '../components/AnalysisPanel';
import DashboardStats from '../components/DashboardStats';
import ExportModal from '../components/ExportModal';
import ConfirmDialog from '../components/ConfirmDialog';
import AboutPage from './AboutPage';
import SettingsPage, { DEFAULT_SETTINGS } from './SettingsPage';
import OnboardingModal from '../components/OnboardingModal';
import { useLanguage } from '../i18n/LanguageContext';
import AdminDashboard from './AdminDashboard';
import { exportPDF } from '../utils/exportPDF';
import { exportCSV } from '../utils/exportCSV';

function formatRelativeTime(ts) {
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 10000) return 'just now';
  if (diff < 60000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}

// ── Simple hook to detect mobile ──────────────────────────────
function useIsMobile() {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, []);
  return isMobile;
}

export default function Dashboard({ user, setUser, mode, isAdmin }) {
  const { t } = useLanguage();
  const isMobile = useIsMobile();
  const isImap = mode === 'imap';
  const isGmail = mode === 'user';
  const isOutlook = mode === 'outlook';

  // In-session cache of already-fetched email details, keyed by email id.
  // Prevents re-fetching emails that are already loaded when "load more"
  // increases showCount, or when the slider moves back and forth.
  const emailCacheMapRef = useRef(new Map());
  // localStorage key for persisting the inbox across page reloads/tab
  // reopens — scoped per user + login mode so different accounts don't
  // collide.
  const cacheKey = user?.email ? `sentiguard_inbox_${mode}_${user.email}` : null;
  const CACHE_MAX_AGE_MS = 30 * 60 * 1000; // 30 min — stale cache is ignored entirely

  // ── First-time onboarding tour ──────────────────────────────────
  const onboardingKey = user?.email ? `sentiguard_onboarding_seen_${user.email}` : null;
  const [showOnboarding, setShowOnboarding] = useState(() => {
    if (!onboardingKey) return false;
    try { return !localStorage.getItem(onboardingKey); } catch { return false; }
  });
  const dismissOnboarding = () => {
    setShowOnboarding(false);
    if (onboardingKey) { try { localStorage.setItem(onboardingKey, '1'); } catch {} }
  };

  // ── User preferences (per-account, saved on this device) ──────
  const settingsKey = user?.email ? `sentiguard_settings_${user.email}` : null;
  const [settings, setSettings] = useState(() => {
    if (!settingsKey) return DEFAULT_SETTINGS;
    try {
      const raw = localStorage.getItem(settingsKey);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : DEFAULT_SETTINGS;
    } catch (_) { return DEFAULT_SETTINGS; }
  });
  const updateSettings = (next) => {
    setSettings(next);
    if (settingsKey) {
      try { localStorage.setItem(settingsKey, JSON.stringify(next)); } catch (_) { /* ignore */ }
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'dark');
    return () => document.documentElement.setAttribute('data-theme', 'dark');
  }, [settings.theme]);
  const clearInboxCache = () => {
    if (cacheKey) { try { localStorage.removeItem(cacheKey); } catch (_) {} }
    showToast('Cached inbox cleared');
  };

  const [allIds, setAllIds] = useState([]);
  const [totalIds, setTotalIds] = useState(0);
  const [idsTruncated, setIdsTruncated] = useState(false);
  const [idsLoading, setIdsLoading] = useState(true);
  const [emails, setEmails] = useState([]);
  const [emailsLoading, setEmailsLoading] = useState(false);
  const [showCount, setShowCount] = useState(settings.defaultPageSize || 50);
  const sliderTimer = useRef(null);

  const [filterQuery, setFilterQuery] = useState('');
  

  const [selected, setSelected] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analysing, setAnalysing] = useState(false);
  const [error, setError] = useState(null);
  const [scanHistory, setScanHistory] = useState([]);
  const [riskBadges, setRiskBadges] = useState({});
  const [totalScans, setTotalScans] = useState(0);

  const [bulkScanning, setBulkScanning] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const bulkCancelRef = useRef(false);
  const bulkAbortControllerRef = useRef(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const [view, setView] = useState('stats');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [newIds, setNewIds] = useState(new Set());
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const [, setTick] = useState(0); // forces re-render so "Xs ago" stays live

  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 5000);
    return () => clearInterval(t);
  }, []);

  const showToast = useCallback((message) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile); // closed by default on mobile
  // On mobile: show analysis panel when email selected
  const [mobilePanel, setMobilePanel] = useState('list'); // 'list' | 'analysis'

  useEffect(() => {
    // Wait until `mode` is actually known. On IMAP/guest logins, App.js sets
    // `user` first (triggering navigation here) and fetches `mode` slightly
    // later in a separate async call — so on the very first render after an
    // IMAP login, `mode` can still be null. Running the initial fetch with
    // the wrong/unknown mode (and never retrying, since this effect used to
    // have empty [] deps) was why IMAP inboxes needed a manual Refresh to
    // ever load anything.
    if (!mode) return;
    let hadCache = false;
    if (cacheKey) {
      try {
        const raw = localStorage.getItem(cacheKey);
        if (raw) {
          const cached = JSON.parse(raw);
          const fresh = cached.ts && (Date.now() - cached.ts) < CACHE_MAX_AGE_MS;
          if (fresh && cached.allIds?.length) {
            hadCache = true;
            (cached.emails || []).forEach(e => emailCacheMapRef.current.set(e.id, e));
            setAllIds(cached.allIds);
            setTotalIds(cached.totalIds || cached.allIds.length);
            const sc = Math.min(cached.showCount || 50, cached.allIds.length);
            setShowCount(sc);
            if (isImap) {
              setEmails(cached.allIds.slice(0, sc).map(id => emailCacheMapRef.current.get(id)).filter(Boolean));
            }
            setIdsLoading(false);
            // Inbox renders instantly from cache above. We still kick off a
            // silent background refresh below so data doesn't go stale —
            // it just doesn't show a loading spinner or clear the screen
            // while doing so.
          }
        }
      } catch (_) { /* corrupt cache, ignore and fetch fresh */ }
    }
    fetchAllIds('', { silent: hadCache });
    loadHistory();
    if (new URLSearchParams(window.location.search).get('linked') === '1') {
      showToast('Account linked! Switch to it anytime in Settings.');
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [mode]);
  // Close sidebar when switching to mobile
  useEffect(() => { if (isMobile) setSidebarOpen(false); }, [isMobile]);

  const persistCache = useCallback((idsOverride, totalOverride, showCountOverride) => {
    if (!cacheKey) return;
    try {
      const payload = {
        ts: Date.now(),
        allIds: idsOverride !== undefined ? idsOverride : allIds,
        totalIds: totalOverride !== undefined ? totalOverride : totalIds,
        showCount: showCountOverride !== undefined ? showCountOverride : showCount,
        // Cap stored emails to keep localStorage size reasonable
        emails: Array.from(emailCacheMapRef.current.values()).slice(0, 1000),
      };
      localStorage.setItem(cacheKey, JSON.stringify(payload));
    } catch (_) { /* storage full or unavailable — non-fatal, just skip caching */ }
  }, [cacheKey, allIds, totalIds, showCount]);

  const fetchAllIds = async (gmailQ = '', { silent = false, full = false } = {}) => {
    if (!silent) { setIdsLoading(true); setEmails([]); setAllIds([]); setShowCount(settings.defaultPageSize); }
    try {
      setLastCheckedAt(Date.now());
      if (isImap) {
        const r = await axios.get(`${API}/imap/emails?limit=500`);
        const fetched = r.data.emails || [];
        fetched.forEach(e => emailCacheMapRef.current.set(e.id, e));
        const ids = fetched.map(e => e.id);
        const total = r.data.total || fetched.length;
        const sc = silent ? Math.min(Math.max(showCount, settings.defaultPageSize), ids.length) : Math.min(settings.defaultPageSize, ids.length);
        setAllIds(ids);
        setTotalIds(total);
        setEmails(fetched);
        setShowCount(sc);
        persistCache(ids, total, sc);
      } else {
        const base = gmailQ
          ? `${API}/emails/search?q=${encodeURIComponent(gmailQ)}`
          : `${API}/emails/ids`;
        const endpoint = full ? `${base}${gmailQ ? '&' : '?'}full=1` : base;
        const r = await axios.get(endpoint);
        const ids = r.data.ids || [];
        const sc = silent ? Math.min(Math.max(showCount, settings.defaultPageSize), ids.length || showCount) : Math.min(settings.defaultPageSize, ids.length);
        setAllIds(ids);
        setTotalIds(ids.length);
        setIdsTruncated(!!r.data.truncated);
        setShowCount(sc);
        persistCache(ids, ids.length, sc);
      }
    } catch (e) { console.error(e); }
    finally { if (!silent) setIdsLoading(false); }
  };

  const loadFullInbox = () => fetchAllIds(filterQuery, { full: true });

  const fetchEmailDetails = useCallback(async (ids, count) => {
    if (isImap) return;
    const slice = ids.slice(0, count);
    if (!slice.length) { setEmails([]); return; }

    // Only fetch ids we don't already have cached — this is what makes
    // "load more" / the slider fast on the 2nd+ time: increasing showCount
    // from 50 to 100 only fetches the new 50, not all 100 again.
    const missing = slice.filter(id => !emailCacheMapRef.current.has(id));
    if (missing.length) {
      setEmailsLoading(true);
      try {
        const r = await axios.post(`${API}/emails/details`, { ids: missing });
        (r.data.emails || []).forEach(e => emailCacheMapRef.current.set(e.id, e));
      } catch (e) { console.error(e); }
      finally { setEmailsLoading(false); }
    }

    const ordered = slice.map(id => emailCacheMapRef.current.get(id)).filter(Boolean);
    setEmails(ordered);
    persistCache(undefined, undefined, count);
  }, [isImap, persistCache]);

  useEffect(() => {
    if (idsLoading || !allIds.length || isImap) return;
    if (sliderTimer.current) clearTimeout(sliderTimer.current);
    sliderTimer.current = setTimeout(() => fetchEmailDetails(allIds, showCount), 300);
    return () => clearTimeout(sliderTimer.current);
  }, [showCount, allIds, idsLoading, fetchEmailDetails, isImap]);

  // ── New-email polling ───────────────────────────────────────────
  // Checks for new messages every 45s and merges them in at the top
  // automatically — no manual refresh needed. Only fetches the ID list
  // (cheap) on each tick; full details are only fetched for genuinely
  // new ids, same incremental-fetch path used elsewhere.
  const NEW_EMAIL_POLL_MS = settings.pollIntervalMs;
  const checkForNewEmails = useCallback(async () => {
    try {
      setLastCheckedAt(Date.now());
      if (isImap) {
        const r = await axios.get(`${API}/imap/emails?limit=500`);
        const fetched = r.data.emails || [];
        const newOnes = fetched.filter(e => !emailCacheMapRef.current.has(e.id));
        if (!newOnes.length) return;
        newOnes.forEach(e => emailCacheMapRef.current.set(e.id, e));
        setAllIds(prevIds => {
          const merged = [...newOnes.map(e => e.id), ...prevIds];
          setTotalIds(r.data.total || merged.length);
          setEmails(prevEmails => [...newOnes, ...prevEmails]);
          persistCache(merged, r.data.total || merged.length, undefined);
          return merged;
        });
        if (settings.notificationsEnabled) {
          showToast(`${newOnes.length} new email${newOnes.length > 1 ? 's' : ''} arrived`);
          setNewIds(new Set(newOnes.map(e => e.id)));
          setTimeout(() => setNewIds(new Set()), 3000);
        }
      } else {
        const r = await axios.get(`${API}/emails/ids`);
        const freshIds = r.data.ids || [];
        setAllIds(prevIds => {
          const prevSet = new Set(prevIds);
          const newIds = freshIds.filter(id => !prevSet.has(id));
          if (!newIds.length) return prevIds;

          // Fetch details only for the new ones, then prepend.
          axios.post(`${API}/emails/details`, { ids: newIds })
            .then(res => {
              const newEmails = res.data.emails || [];
              newEmails.forEach(e => emailCacheMapRef.current.set(e.id, e));
              // Keep new ones in the same id order as freshIds (newest first)
              const ordered = newIds.map(id => emailCacheMapRef.current.get(id)).filter(Boolean);
              setEmails(prevEmails => [...ordered, ...prevEmails]);
              setShowCount(prevCount => prevCount + ordered.length);
              persistCache(freshIds, freshIds.length, undefined);
              if (settings.notificationsEnabled) {
                showToast(`${ordered.length} new email${ordered.length > 1 ? 's' : ''} arrived`);
                setNewIds(new Set(newIds));
                setTimeout(() => setNewIds(new Set()), 3000);
              }
            })
            .catch(err => console.error(err));

          setTotalIds(freshIds.length);
          return freshIds;
        });
      }
    } catch (e) { console.error(e); }
  }, [isImap, persistCache, showToast, settings.notificationsEnabled]);

  useEffect(() => {
    if (idsLoading || !NEW_EMAIL_POLL_MS) return; // 0 = polling disabled in settings
    const interval = setInterval(checkForNewEmails, NEW_EMAIL_POLL_MS);
    return () => clearInterval(interval);
  }, [idsLoading, checkForNewEmails, NEW_EMAIL_POLL_MS]);

  const loadHistory = async () => {
    try {
      const r = await axios.get(`${API}/history`);
      const hist = r.data.history || [];
      setScanHistory(hist);
      setTotalScans(hist.length);
      const badges = {};
      hist.forEach(h => { if (h.email_id) badges[h.email_id] = h.risk_level; });
      setRiskBadges(badges);
    } catch (e) { console.error(e); }
  };

  const imapVisible = isImap ? emails.slice(0, showCount) : null;
  const visibleEmails = filterQuery
    ? (isImap ? imapVisible : emails).filter(e => {
      const q = filterQuery.toLowerCase();
      return e.subject?.toLowerCase().includes(q) || e.from?.toLowerCase().includes(q) || e.snippet?.toLowerCase().includes(q);
    })
    : (isImap ? imapVisible : emails);

  const handleSelect = async (email) => {
    setSelected(email);
    setError(null);
    if (isMobile) setMobilePanel('analysis');

    // Show cached result immediately if already scanned
    const cached = scanHistory.find(h => h.email_id === email.id);
    if (cached) {
      setAnalysis(cached);
      setAnalysing(false);
      return;
    }

    // Not yet scanned — clear panel, show spinner, fetch
    setAnalysis(null);
    setAnalysing(true);
    try {
      const r = await axios.post(`${API}/analyse/${email.id}`);
      if (r.data.error) { setError(r.data.error); return; }
      setAnalysis(r.data);
      setRiskBadges(prev => ({ ...prev, [email.id]: r.data.risk_level }));
      setScanHistory(prev => {
        const entry = { ...r.data, subject: email.subject, sender: email.from, ts: Date.now() };
        const updated = [entry, ...prev.filter(h => h.email_id !== email.id)].slice(0, 500);
        setTotalScans(updated.length);
        return updated;
      });
    } catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setAnalysing(false); }
  };

  const handleBulkScan = async () => {
    const pool = selectMode && selectedIds.size
      ? (visibleEmails || []).filter(e => selectedIds.has(e.id))
      : (visibleEmails || []);
    const unscanned = pool.filter(e => !riskBadges[e.id]);
    if (!unscanned.length) {
      showToast(selectMode ? 'Selected emails are already scanned' : 'All visible emails already scanned');
      return;
    }
    bulkCancelRef.current = false;
    setBulkScanning(true);
    setBulkProgress({ done: 0, total: unscanned.length });
    for (let i = 0; i < unscanned.length; i++) {
      if (bulkCancelRef.current) break;
      const controller = new AbortController();
      bulkAbortControllerRef.current = controller;
      try {
        const r = await axios.post(`${API}/analyse/${unscanned[i].id}`, null, { signal: controller.signal });
        if (!r.data.error) {
          setRiskBadges(prev => ({ ...prev, [unscanned[i].id]: r.data.risk_level }));
          setScanHistory(prev => {
            const entry = { ...r.data, subject: unscanned[i].subject, sender: unscanned[i].from, ts: Date.now() };
            const updated = [entry, ...prev.filter(h => h.email_id !== unscanned[i].id)].slice(0, 500);
            setTotalScans(updated.length);
            return updated;
          });
        }
      } catch (_) { /* aborted or failed — either way, move on (or stop, if cancelled) */ }
      if (bulkCancelRef.current) break; // stop immediately if cancelled mid-request, don't count this one as "done"
      setBulkProgress({ done: i + 1, total: unscanned.length });
    }
    bulkAbortControllerRef.current = null;
    setBulkScanning(false);
    if (selectMode) { setSelectMode(false); setSelectedIds(new Set()); }
  };

  const handleExport = (format, sortedSelection, charts) => {
    if (format === 'csv') exportCSV(sortedSelection, user);
    else exportPDF(sortedSelection, user, { charts });
  };

  const handleQuickFeedback = async (emailId, label) => {
    try {
      await axios.post(`${API}/feedback`, { email_id: emailId, label });
      showToast(label === 'safe' ? 'Marked as safe — thanks for the feedback' : 'Reported as phishing — thanks for the feedback');
    } catch (e) {
      showToast('Could not submit feedback, please try again');
    }
  };

  const toggleEmailSelection = (id) => setSelectedIds(prev => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  const [confirmDialog, setConfirmDialog] = useState(null); // 'logout' | 'clearHistory' | null

  const handleClearHistory = async () => {
    await axios.delete(`${API}/history/clear`);
    setScanHistory([]); setRiskBadges({}); setTotalScans(0);
  };

  const handleDeleteItems = async (ids, timestamps) => {
    try {
      await axios.delete(`${API}/history/delete`, {
        data: { ids: ids || [], timestamps: timestamps || [] }
      });
      setScanHistory(prev => prev.filter(h =>
        !ids?.includes(h.email_id) && !timestamps?.includes(h.ts)
      ));
    } catch (err) {
      console.error('Delete items error:', err);
    }
  };

  const handleLogout = async () => {
    await axios.get(`${API}/auth/logout`);
    setUser(null); window.location.href = '/';
  };

  const scanPool = selectMode && selectedIds.size
    ? (visibleEmails || []).filter(e => selectedIds.has(e.id))
    : (visibleEmails || []);
  const unscannedCount = scanPool.filter(e => !riskBadges[e.id]).length;
  const maxSlider = isImap ? emails.length : totalIds;
  const ModeIcon = isImap ? Server : Mail;

  return (
    <div className="app-shell" style={{ display: 'flex', overflow: 'hidden', background: 'var(--bg-base)' }}>

      {/* ── Toast notifications ── */}
      {toasts.length > 0 && (
        <div style={{
          position: 'fixed', top: 16, right: 16, zIndex: 2000,
          display: 'flex', flexDirection: 'column', gap: 8, maxWidth: 320,
        }}>
          {toasts.map(t => (
            <div key={t.id} className="toast">
              <Mail size={14} color="var(--accent-light)" style={{ flexShrink: 0 }} />
              <span>{t.message}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── Mobile sidebar overlay ── */}
      {isMobile && sidebarOpen && (
        <div onClick={() => setSidebarOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 199 }} />
      )}

      {/* ── Sidebar ── */}
      <aside style={{
        width: sidebarOpen ? 260 : 0,
        minWidth: sidebarOpen ? 260 : 0,
        position: isMobile ? 'fixed' : 'relative',
        top: isMobile ? 0 : 'auto',
        bottom: isMobile ? 0 : 'auto',
        left: isMobile ? 0 : 'auto',
        zIndex: isMobile ? 200 : 'auto',
        background: 'var(--bg-surface)', borderRight: '1px solid var(--bg-border)',
        display: 'flex', flexDirection: 'column', transition: 'all 0.25s', overflow: 'hidden',
        boxShadow: isMobile && sidebarOpen ? '4px 0 24px rgba(0,0,0,0.5)' : 'none',
      }}>
        {/* Logo + close */}
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--bg-border)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 30, height: 30, background: '#131c2e', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 0 0 1px rgba(45,212,191,0.35)' }}>
            <svg width="18" height="18" viewBox="0 0 44 44" fill="none">
              <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="#2dd4bf" opacity="0.18" />
              <path d="M22 3.5 L37 9.5 V20.5 C37 30.5 30.5 37.5 22 40.5 C13.5 37.5 7 30.5 7 20.5 V9.5 Z" fill="none" stroke="#2dd4bf" strokeWidth="1.6" />
              <path d="M14.5 21.5 L20 27 L30.5 14.5" stroke="#34d399" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </svg>
          </div>
          <span style={{ fontWeight: 700, fontSize: 14, color: 'var(--text-primary)', flex: 1 }}>SentiGuard</span>
          {isMobile && (
            <button onClick={() => setSidebarOpen(false)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
              <X size={18} />
            </button>
          )}
        </div>

        {/* User */}
        <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--bg-border)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: 'var(--accent-glow)', border: '1px solid var(--accent-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {user.picture ? <img src={user.picture} alt="" style={{ width: 32, height: 32, borderRadius: 9 }} /> : <ModeIcon size={15} color="var(--accent)" />}
          </div>
          <div style={{ overflow: 'hidden' }}>
            <div style={{ fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-primary)' }}>{user.name}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user.email}</div>
          </div>
        </div>

        {/* Mailbox stats */}
        <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--bg-border)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <span className="section-label">{t('mailbox')}</span>
            <button onClick={() => fetchAllIds(filterQuery)}
              style={{ background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', color: 'var(--accent-light)', cursor: 'pointer', fontSize: 11, display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 6, fontWeight: 500 }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent-border)'; e.currentTarget.style.background = 'var(--accent-glow)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--bg-border)'; e.currentTarget.style.background = 'var(--bg-elevated)'; }}>
              <RefreshCw size={12} /> {t('refresh')}
            </button>
          </div>
          {lastCheckedAt && (
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', flexShrink: 0, boxShadow: '0 0 4px var(--green)' }} />
              Checked {formatRelativeTime(lastCheckedAt)}
            </div>
          )}
          {idsLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text-muted)' }}>
              <Loader size={11} style={{ animation: 'spin 1s linear infinite' }} /> Loading…
            </div>
          ) : (
            <div className="stat-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              {[
                { label: 'Total', val: totalIds.toLocaleString(), color: 'var(--text-primary)' },
                { label: 'Showing', val: Math.min(showCount, maxSlider), color: 'var(--accent-light)' },
                { label: 'Scanned', val: Object.keys(riskBadges).length, color: 'var(--green)' },
                { label: 'Saved', val: totalScans, color: 'var(--accent-light)' },
              ].map(({ label, val, color }) => (
                <div key={label} style={{ background: 'var(--bg-elevated)', borderRadius: 6, padding: '6px 8px', border: '1px solid var(--bg-border)' }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color, lineHeight: 1 }}>{val}</div>
                  <div style={{ fontSize: 9, color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Slider */}
        {!idsLoading && idsTruncated && !isImap && (
          <div style={{
            padding: '8px 14px', borderBottom: '1px solid var(--bg-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap',
            background: 'rgba(251,191,36,0.06)',
          }}>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              Showing your {totalIds.toLocaleString()} most recent emails for faster loading.
            </span>
            <button onClick={loadFullInbox} disabled={idsLoading}
              style={{
                fontSize: 11, fontWeight: 600, color: 'var(--accent-light)', background: 'none',
                border: '1px solid var(--accent-border)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', flexShrink: 0,
              }}>
              {t('load_full_inbox')}
            </button>
          </div>
        )}
        {!idsLoading && maxSlider > 0 && (
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--bg-border)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="section-label">{t('show_emails')}</span>
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent-light)' }}>{Math.min(showCount, maxSlider)}/{maxSlider.toLocaleString()}</span>
            </div>
            <input type="range" min={1} max={maxSlider} value={Math.min(showCount, maxSlider)}
              onChange={e => setShowCount(Number(e.target.value))}
              style={{ width: '100%', marginBottom: 6 }} />
            {/* ─ + buttons */}
            <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
              <button onClick={() => setShowCount(c => Math.max(1, c - 10))}
                style={{ flex: '0 0 28px', height: 26, borderRadius: 5, border: '1px solid var(--bg-border)', background: 'var(--bg-elevated)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>−</button>
              <input type="number" min={1} max={maxSlider} value={Math.min(showCount, maxSlider)}
                onChange={e => { const v = parseInt(e.target.value) || 1; setShowCount(Math.max(1, Math.min(v, maxSlider))); }}
                style={{ flex: 1, textAlign: 'center', padding: '3px 6px', fontSize: 12, fontWeight: 600, color: 'var(--accent-light)', background: 'var(--bg-elevated)', border: '1px solid var(--accent-border)', borderRadius: 5 }} />
              <button onClick={() => setShowCount(c => Math.min(maxSlider, c + 10))}
                style={{ flex: '0 0 28px', height: 26, borderRadius: 5, border: '1px solid var(--bg-border)', background: 'var(--bg-elevated)', color: 'var(--text-secondary)', cursor: 'pointer', fontSize: 14, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
            </div>
            {/* Dynamic quick-select buttons based on mailbox size */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(() => {
                // Generate up to 5 sensible breakpoints for this mailbox size
                const steps = [];
                if (maxSlider <= 50) { /* just use All */ }
                else if (maxSlider <= 200) { steps.push(25, 50, 100); }
                else if (maxSlider <= 500) { steps.push(50, 100, 250); }
                else if (maxSlider <= 1000) { steps.push(50, 100, 250, 500); }
                else if (maxSlider <= 2000) { steps.push(100, 250, 500, 1000); }
                else { steps.push(100, 500, 1000, Math.round(maxSlider / 2)); }
                // Filter to only those <= maxSlider, dedupe, add All
                const btns = [...new Set(steps.filter(n => n < maxSlider))];
                btns.push(maxSlider); // always include All
                return btns.map(n => (
                  <button key={n} onClick={() => setShowCount(n)}
                    style={{
                      flex: 1, minWidth: 30, padding: '4px 2px', borderRadius: 5, cursor: 'pointer',
                      border: `1px solid ${showCount === n ? 'var(--accent)' : 'var(--bg-border)'}`,
                      background: showCount === n ? 'var(--accent-glow)' : 'transparent',
                      color: showCount === n ? 'var(--accent-light)' : 'var(--text-muted)',
                      fontSize: 9, fontWeight: 600
                    }}>
                    {n === maxSlider ? 'All' : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : n}
                  </button>
                ));
              })()}
            </div>
          </div>
        )}

        {/* Nav */}
        <nav style={{ flex: 1, padding: '6px' }}>
          {[
            { id: 'inbox', label: t('nav_inbox'), icon: <Mail size={14} /> },
            { id: 'stats', label: t('nav_dashboard'), icon: <BarChart2 size={14} /> },
            { id: 'settings', label: t('nav_settings'), icon: <Settings size={14} /> },
            ...(isAdmin ? [{ id: 'admin', label: t('nav_admin'), icon: <ShieldAlert size={14} /> }] : []),
            { id: 'about', label: t('nav_about'), icon: <Info size={14} /> },
          ].map(item => (
            <button key={item.id} onClick={() => { setView(item.id); if (isMobile) setSidebarOpen(false); }}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', gap: 9, padding: '9px 10px', borderRadius: 7, border: 'none', cursor: 'pointer', marginBottom: 2,
                background: view === item.id ? 'var(--accent-glow)' : 'transparent',
                color: view === item.id ? 'var(--accent-light)' : 'var(--text-muted)',
                fontSize: 13, fontWeight: view === item.id ? 600 : 400,
                borderLeft: view === item.id ? '2px solid var(--accent)' : '2px solid transparent',
              }}>
              {item.icon} {item.label}
              {item.id === 'stats' && totalScans > 0 && (
                <span style={{ marginLeft: 'auto', background: 'var(--accent-glow)', color: 'var(--accent-light)', borderRadius: 99, fontSize: 9, padding: '1px 6px', fontWeight: 700, border: '1px solid var(--accent-border)' }}>{totalScans}</span>
              )}
            </button>
          ))}
        </nav>

        {/* Actions */}
        <div style={{ padding: '6px', borderTop: '1px solid var(--bg-border)', display: 'flex', flexDirection: 'column', gap: 4 }}>
          <button className="btn btn-secondary" onClick={() => setExportModalOpen(true)} disabled={!scanHistory.length}
            style={{ width: '100%', justifyContent: 'center', fontSize: 11, color: 'var(--accent-light)', opacity: scanHistory.length ? 1 : 0.4 }}>
            <Download size={12} /> {t('export_report')}
          </button>
          <button className="btn btn-secondary" onClick={() => setConfirmDialog('logout')}
            style={{ width: '100%', justifyContent: 'center', fontSize: 11, color: 'var(--red)' }}>
            <LogOut size={12} /> {t('sign_out')}
          </button>
        </div>
      </aside>

      {/* ── Main ── */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 0 }}>

        {/* Top bar */}
        <header style={{ padding: '0 12px', height: 50, display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid var(--bg-border)', background: 'var(--bg-surface)', flexShrink: 0 }}>
          {!(isMobile && view === 'inbox' && mobilePanel === 'analysis') && (
            <button onClick={() => setSidebarOpen(o => !o)} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0 }}>
              <Menu size={18} />
            </button>
          )}

          {/* Mobile: prominent back button replaces the hamburger when viewing analysis */}
          {isMobile && view === 'inbox' && mobilePanel === 'analysis' && (
            <button onClick={() => setMobilePanel('list')}
              style={{ background: 'none', border: 'none', color: 'var(--accent-light)', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0, padding: '6px 4px 6px 0' }}>
              <ArrowLeft size={18} /> Back
            </button>
          )}

          <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1 }}>
            {view === 'inbox' ? (isMobile && mobilePanel === 'analysis' ? (selected?.subject || 'Analysis') : '📬 Inbox') : view === 'stats' ? '📊 Dashboard' : view === 'settings' ? '⚙️ Settings' : view === 'admin' ? '🛡️ Admin' : 'ℹ️ About'}
          </span>

          {totalScans > 0 && view === 'inbox' && !isMobile && (
            <span className="badge badge-accent">{totalScans} scanned</span>
          )}

          {/* Mobile: quick access to actions that would otherwise require
              opening the sidebar drawer */}
          {isMobile && !(view === 'inbox' && mobilePanel === 'analysis') && (
            <button onClick={() => setConfirmDialog('logout')} title="Log out"
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0, display: 'flex', padding: 6 }}>
              <LogOut size={17} />
            </button>
          )}
        </header>

        {/* Filter bar */}
        {view === 'inbox' && (!isMobile || mobilePanel === 'list') && !idsLoading && (
          <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--bg-border)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {!bulkScanning && (
              <button onClick={() => { setSelectMode(m => !m); setSelectedIds(new Set()); }}
                className="btn btn-secondary"
                style={{ fontSize: 13, padding: '10px 18px', color: selectMode ? 'var(--accent-light)' : 'var(--text-secondary)', borderColor: selectMode ? 'var(--accent-border)' : undefined, fontWeight: 600 }}>
                {selectMode ? <><X size={15} /> Cancel</> : <><CheckCircle size={15} /> Select</>}
              </button>
            )}
            {bulkScanning ? (
              <button onClick={() => { bulkCancelRef.current = true; bulkAbortControllerRef.current?.abort(); }} className="btn btn-secondary"
                style={{ fontSize: 13, padding: '10px 18px', color: 'var(--red)', fontWeight: 600 }}>
                ✕ Stop ({bulkProgress.done}/{bulkProgress.total})
              </button>
            ) : (
              <button onClick={handleBulkScan} disabled={idsLoading || unscannedCount === 0} className="btn btn-secondary"
                style={{ fontSize: 13, padding: '10px 18px', color: 'var(--yellow)', opacity: unscannedCount ? 1 : 0.4, fontWeight: 600 }}>
                <Zap size={15} /> Scan {selectMode && selectedIds.size ? 'Selected ' : ''}({unscannedCount})
              </button>
            )}
          </div>
        )}

        {view === 'inbox' && (!isMobile || mobilePanel === 'list') && (
          <div style={{ padding: '6px 12px', borderBottom: '1px solid var(--bg-border)', background: 'var(--bg-base)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Search size={11} color="var(--text-muted)" />
            <input value={filterQuery} onChange={e => setFilterQuery(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (isGmail || isOutlook)) fetchAllIds(filterQuery); }}
              placeholder={isMobile ? "Search emails…" : (isGmail || isOutlook) ? "Filter loaded emails — press Enter to search your whole inbox" : "Filter by subject, sender…"}
              style={{ flex: 1, minWidth: 0, background: 'transparent', border: 'none', padding: '0', fontSize: 12, outline: 'none' }} />
            {filterQuery && (isGmail || isOutlook) && !isMobile && (
              <span style={{ fontSize: 9.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 3 }}>
                <kbd style={{ background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', borderRadius: 4, padding: '1px 5px', fontSize: 9 }}>↵</kbd> search inbox
              </span>
            )}
            {filterQuery && <button onClick={() => { setFilterQuery(''); }} style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: 11 }}>✕</button>}
            {bulkScanning && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <div style={{ width: 60, height: 3, background: 'var(--bg-border)', borderRadius: 99, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${(bulkProgress.done / bulkProgress.total) * 100}%`, background: 'var(--yellow)' }} />
                </div>
                <span style={{ fontSize: 10, color: 'var(--yellow)' }}>{bulkProgress.done}/{bulkProgress.total}</span>
              </div>
            )}
            {!isMobile && (
              <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap', marginLeft: 'auto' }}>
                {(visibleEmails || []).length} shown · {totalIds.toLocaleString()} total
              </span>
            )}
          </div>
        )}

        {selectMode && (
          <div style={{ padding: '6px 14px', borderBottom: '1px solid var(--accent-border)', background: 'var(--accent-glow)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent-light)' }}>
              {selectedIds.size} selected
            </span>
            <button onClick={() => setSelectedIds(new Set((visibleEmails || []).map(e => e.id)))}
              style={{ background: 'none', border: 'none', color: 'var(--accent-light)', fontSize: 11, cursor: 'pointer', textDecoration: 'underline' }}>
              Select all visible
            </button>
            <button onClick={() => setSelectedIds(new Set())}
              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: 11, cursor: 'pointer', textDecoration: 'underline' }}>
              Clear
            </button>
          </div>
        )}

        {/* Content */}
        <div style={{ flex: 1, overflow: 'hidden', display: 'flex', minWidth: 0 }}>
          {view === 'about' ? <AboutPage /> : view === 'admin' ? (
            isAdmin ? <AdminDashboard /> : <div style={{ padding: 24, color: 'var(--text-muted)' }}>Not authorized.</div>
          ) : view === 'settings' ? (
            <SettingsPage settings={settings} onChange={updateSettings} user={user} mode={mode}
              onClearCache={clearInboxCache} onClearHistory={() => setConfirmDialog('clearHistory')}
              historyCount={scanHistory.length} setUser={setUser}
              onReplayTour={() => setShowOnboarding(true)} />
          ) : view === 'stats' ? (
            <DashboardStats scanHistory={scanHistory} onDeleteItems={handleDeleteItems} />
          ) : (
            <>
              {/* Email list — hidden on mobile when viewing analysis */}
              {(!isMobile || mobilePanel === 'list') && (
                <div style={{
                  width: isMobile ? '100%' : 330,
                  borderRight: isMobile ? 'none' : '1px solid var(--bg-border)',
                  borderBottom: isMobile ? '1px solid var(--bg-border)' : 'none',
                  overflowY: 'auto', background: 'var(--bg-base)', flexShrink: 0,
                }}>
                  <EmailList emails={visibleEmails || []} loading={idsLoading || (emailsLoading && emails.length === 0)}
                    selected={selected} onSelect={handleSelect} riskBadges={riskBadges}
                    bulkScanning={bulkScanning} bulkProgress={bulkProgress}
                    totalIds={totalIds} emailsLoading={emailsLoading} newIds={newIds}
                    onQuickFeedback={handleQuickFeedback}
                    selectMode={selectMode} selectedIds={selectedIds} onToggleSelect={toggleEmailSelection} />
                </div>
              )}
              {/* Analysis panel — full screen on mobile when selected */}
              {(!isMobile || mobilePanel === 'analysis') && (
                <div style={{ flex: 1, overflowY: 'auto', background: 'var(--bg-base)', minWidth: 0 }}>
                  <AnalysisPanel email={selected} analysis={analysis} analysing={analysing} error={error}
                    onFeedback={(id, label) => console.log('Feedback:', id, label)} />
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Mobile bottom nav ── */}
        {isMobile && (
          <nav style={{ display: 'flex', borderTop: '1px solid var(--bg-border)', background: 'var(--bg-surface)', flexShrink: 0 }}>
            {[
              { id: 'inbox', label: 'Inbox', icon: <Mail size={18} /> },
              { id: 'stats', label: 'Dashboard', icon: <BarChart2 size={18} /> },
              { id: 'settings', label: 'Settings', icon: <Settings size={18} /> },
              ...(isAdmin ? [{ id: 'admin', label: 'Admin', icon: <ShieldAlert size={18} /> }] : []),
              { id: 'about', label: 'About', icon: <Info size={18} /> },
            ].map(item => (
              <button key={item.id} onClick={() => { setView(item.id); setMobilePanel('list'); }}
                style={{
                  flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, padding: '10px 0', background: 'none', border: 'none', cursor: 'pointer',
                  color: view === item.id ? 'var(--accent-light)' : 'var(--text-muted)',
                  borderTop: view === item.id ? '2px solid var(--accent)' : '2px solid transparent',
                }}>
                {item.icon}
                <span style={{ fontSize: 10, fontWeight: view === item.id ? 600 : 400 }}>{item.label}</span>
              </button>
            ))}
          </nav>
        )}
      </div>

      {exportModalOpen && (
        <ExportModal
          scanHistory={scanHistory}
          onClose={() => setExportModalOpen(false)}
          onExport={handleExport}
        />
      )}

      {confirmDialog === 'logout' && (
        <ConfirmDialog
          title="Log out?"
          message="You'll need to sign in again to access your inbox and scan history."
          confirmLabel="Log out"
          onConfirm={() => { setConfirmDialog(null); handleLogout(); }}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
      {confirmDialog === 'clearHistory' && (
        <ConfirmDialog
          title="Clear all scan history?"
          message="This permanently deletes all saved scan results. This cannot be undone."
          confirmLabel="Clear history"
          onConfirm={() => { setConfirmDialog(null); handleClearHistory(); }}
          onCancel={() => setConfirmDialog(null)}
        />
      )}
      {showOnboarding && <OnboardingModal onClose={dismissOnboarding} />}
    </div>
  );
}
