import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  AreaChart, Area,
} from 'recharts';
import {
  Users, ScanLine, ShieldAlert, Cpu, RefreshCw, Loader, Search, Trash2,
  Activity, ShieldOff, ShieldCheck, Download, Sparkles, ExternalLink,
  CheckCircle, XCircle, AlertTriangle, Database, Brain, ShieldHalf,
} from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';

const RISK_COLORS = { HIGH: '#f87171', MEDIUM: '#fbbf24', LOW: '#4ade80', UNKNOWN: '#6b7280' };
const MODE_LABELS = { user: 'Gmail', outlook: 'Outlook', imap: 'IMAP', guest: 'Guest', unknown: 'Unknown' };
const RANGE_OPTIONS = [
  { value: 7, label: '7 days' },
  { value: 14, label: '14 days' },
  { value: 30, label: '1 month' },
  { value: 90, label: '3 months' },
  { value: 180, label: '6 months' },
  { value: 365, label: '1 year' },
];

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div className="card" style={{ flex: '1 1 160px', minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ color: color || 'var(--accent-light)' }}>{icon}</div>
        <span className="section-label">{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

function formatUptime(seconds) {
  if (!seconds) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function csvEscape(value) {
  const str = String(value ?? '');
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function StatusTile({ icon, label, ok, warn, detail }) {
  const color = !ok ? 'var(--red)' : warn ? 'var(--yellow)' : 'var(--green)';
  const StatusIcon = !ok ? XCircle : warn ? AlertTriangle : CheckCircle;
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
      borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)',
    }}>
      <div style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</div>
        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 1 }}>{detail}</div>
      </div>
      <StatusIcon size={14} color={color} style={{ flexShrink: 0 }} />
    </div>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [rangeDays, setRangeDays] = useState(30);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockReason, setBlockReason] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [retrainBusy, setRetrainBusy] = useState(false);
  const [retrainStatus, setRetrainStatus] = useState(null);
  const [retrainConfirmOpen, setRetrainConfirmOpen] = useState(false);
  const [auditLog, setAuditLog] = useState([]);
  const [auditLoading, setAuditLoading] = useState(true);
  const [systemStatus, setSystemStatus] = useState(null);
  const [statusLoading, setStatusLoading] = useState(true);

  const loadSystemStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const r = await axios.get(`${API}/admin/status`);
      setSystemStatus(r.data);
    } catch (_) { /* non-critical — section just shows as unavailable */ }
    setStatusLoading(false);
  }, []);

  const loadAuditLog = useCallback(async () => {
    setAuditLoading(true);
    try {
      const r = await axios.get(`${API}/admin/audit-log`, { params: { limit: 100 } });
      setAuditLog(r.data.log || []);
    } catch (_) { /* non-critical — section just shows empty */ }
    setAuditLoading(false);
  }, []);

  const loadUsers = useCallback(async (q) => {
    try {
      const r = await axios.get(`${API}/admin/users`, { params: { limit: 25, q: q || undefined } });
      setUsers(r.data.users || []);
    } catch (e) { /* surfaced via the main error state on initial load */ }
  }, []);

  const load = useCallback(async (days) => {
    setLoading(true); setError('');
    try {
      const [statsRes, usersRes] = await Promise.all([
        axios.get(`${API}/admin/stats`, { params: { days: days || rangeDays } }),
        axios.get(`${API}/admin/users?limit=25`),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users || []);
    } catch (e) {
      setError(e.response?.data?.error || 'Could not load admin data.');
    } finally { setLoading(false); }
  }, []);

  const loadRetrainStatus = useCallback(async () => {
    try {
      const r = await axios.get(`${API}/admin/retrain/status`);
      setRetrainStatus(r.data);
    } catch (e) { /* non-critical, just skip showing it */ }
  }, []);

  useEffect(() => { load(rangeDays); loadRetrainStatus(); loadAuditLog(); loadSystemStatus(); }, [load, loadRetrainStatus, loadAuditLog, loadSystemStatus]);

  // Re-fetch just the time-windowed stats when the range changes (after initial load)
  useEffect(() => {
    if (!loading && stats) {
      axios.get(`${API}/admin/stats`, { params: { days: rangeDays } })
        .then(r => setStats(r.data)).catch(() => {});
    }
  }, [rangeDays]);

  // Debounced search-as-you-type against the backend
  useEffect(() => {
    const t = setTimeout(() => { if (!loading) loadUsers(search); }, 350);
    return () => clearTimeout(t);
  }, [search, loading, loadUsers]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await axios.delete(`${API}/admin/users/${deleteTarget.id}`);
      setDeleteTarget(null);
      loadUsers(search);
      load(rangeDays);
      loadAuditLog();
    } catch (e) {
      alert(e.response?.data?.error || 'Could not delete this user.');
    } finally { setBusyId(null); }
  };

  const handleBlock = async () => {
    if (!blockTarget) return;
    setBusyId(blockTarget.id);
    try {
      await axios.post(`${API}/admin/users/${blockTarget.id}/block`, { reason: blockReason || undefined });
      setBlockTarget(null); setBlockReason('');
      loadUsers(search);
      loadAuditLog();
    } catch (e) {
      alert(e.response?.data?.error || 'Could not block this user.');
    } finally { setBusyId(null); }
  };

  const handleUnblock = async (u) => {
    setBusyId(u.id);
    try {
      await axios.post(`${API}/admin/users/${u.id}/unblock`);
      loadUsers(search);
      loadAuditLog();
    } catch (e) {
      alert(e.response?.data?.error || 'Could not unblock this user.');
    } finally { setBusyId(null); }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const r = await axios.get(`${API}/admin/export`);
      const rows = r.data.rows || [];
      const headers = ['Email', 'Name', 'Mode', 'Blocked', 'Joined', 'Total Scans', 'High Risk', 'Medium Risk', 'Low Risk'];
      const lines = [headers.join(',')];
      rows.forEach(row => {
        lines.push([
          csvEscape(row.email), csvEscape(row.name), csvEscape(row.mode),
          csvEscape(row.is_blocked ? 'Yes' : 'No'),
          csvEscape(row.created_at ? new Date(row.created_at).toLocaleDateString() : ''),
          csvEscape(row.total_scans), csvEscape(row.high_risk), csvEscape(row.medium_risk), csvEscape(row.low_risk),
        ].join(','));
      });
      const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `sentiguard-admin-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (e) {
      alert(e.response?.data?.error || 'Could not generate the export.');
    } finally { setExporting(false); }
  };

  const handleRetrain = async () => {
    setRetrainConfirmOpen(false);
    setRetrainBusy(true);
    try {
      const r = await axios.post(`${API}/admin/retrain`);
      alert(r.data.message || 'Retrain triggered.');
      setTimeout(loadRetrainStatus, 2000);
      loadAuditLog();
    } catch (e) {
      alert(e.response?.data?.error || 'Could not trigger retraining.');
    } finally { setRetrainBusy(false); }
  };

  if (loading) return (
    <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
      <Loader size={20} style={{ animation: 'spin 1s linear infinite' }} />
    </div>
  );

  if (error) return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, color: 'var(--text-muted)' }}>
      <ShieldAlert size={28} color="var(--red)" />
      <p style={{ fontSize: 13 }}>{error}</p>
    </div>
  );

  const riskData = Object.entries(stats.risk_counts)
    .filter(([, v]) => v > 0)
    .map(([level, value]) => ({ name: level, value, color: RISK_COLORS[level] || '#6b7280' }));

  const modeData = Object.entries(stats.mode_counts).map(([mode, value]) => ({
    name: MODE_LABELS[mode] || mode, value,
  }));

  return (
    <div style={{ flex: 1, overflowY: 'auto', width: '100%' }}>
      <div style={{ maxWidth: 1000, margin: '0 auto', padding: 'clamp(16px,4vw,32px)' }}>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4, flexWrap: 'wrap', gap: 8 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Admin Dashboard</h1>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={handleExport} disabled={exporting} className="btn btn-secondary" style={{ fontSize: 11.5 }}>
              <Download size={12} /> {exporting ? 'Exporting…' : 'Export Report'}
            </button>
            <button onClick={() => load(rangeDays)} className="btn btn-secondary" style={{ fontSize: 11.5 }}>
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 16 }}>
          Site-wide usage across every account — only visible to admins.
        </p>

        {/* System status */}
        <div className="card" style={{ marginBottom: 22 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Activity size={14} /> System Status
            </h3>
            <button onClick={loadSystemStatus} className="btn btn-secondary" style={{ fontSize: 11 }}>
              <RefreshCw size={11} /> Refresh
            </button>
          </div>
          {statusLoading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 12.5, padding: '8px 0' }}>
              <Loader size={13} style={{ animation: 'spin 1s linear infinite' }} /> Checking system status…
            </div>
          ) : !systemStatus ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>Could not load system status.</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 10 }}>
              <StatusTile
                icon={<ShieldHalf size={15} />}
                label="Backend"
                ok={systemStatus.backend.status === 'ok'}
                detail={`Up ${formatUptime(systemStatus.backend.uptime_seconds)}`}
              />
              <StatusTile
                icon={<Database size={15} />}
                label="Database"
                ok={systemStatus.supabase.status === 'ok'}
                detail={systemStatus.supabase.status === 'ok'
                  ? `${systemStatus.supabase.latency_ms}ms latency`
                  : (systemStatus.supabase.error || 'Connection failed')}
              />
              <StatusTile
                icon={<ShieldAlert size={15} />}
                label="VirusTotal"
                ok={systemStatus.virustotal.configured}
                warn={systemStatus.virustotal.configured && systemStatus.virustotal.cache_size >= systemStatus.virustotal.cache_max}
                detail={systemStatus.virustotal.configured
                  ? `Cache: ${systemStatus.virustotal.cache_size}/${systemStatus.virustotal.cache_max}`
                  : 'Not configured'}
              />
              <StatusTile
                icon={<Brain size={15} />}
                label="ML Model"
                ok={systemStatus.ml_model.loaded}
                detail={systemStatus.ml_model.trained_at
                  ? `Trained ${new Date(systemStatus.ml_model.trained_at).toLocaleDateString()}`
                  : 'Trained date unknown'}
              />
              <StatusTile
                icon={<Sparkles size={15} />}
                label="Retrain Pipeline"
                ok={systemStatus.retrain_pipeline.configured}
                detail={systemStatus.retrain_pipeline.configured ? 'Configured' : 'Not configured'}
              />
            </div>
          )}

          {systemStatus?.ml_model?.eval_report && (
            <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--bg-border)' }}>
              <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 }}>
                Model Evaluation (held-out test set, n={systemStatus.ml_model.eval_report.test_set_size})
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))', gap: 10, marginBottom: 10 }}>
                {[
                  { label: 'Accuracy', value: systemStatus.ml_model.eval_report.overall?.accuracy },
                  { label: 'Precision', value: systemStatus.ml_model.eval_report.overall?.precision },
                  { label: 'Recall', value: systemStatus.ml_model.eval_report.overall?.recall },
                  { label: 'F1 Score', value: systemStatus.ml_model.eval_report.overall?.f1 },
                ].map(m => (
                  <div key={m.label} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)' }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{m.label}</div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>
                      {m.value != null ? `${(m.value * 100).toFixed(1)}%` : '—'}
                    </div>
                  </div>
                ))}
              </div>
              {systemStatus.ml_model.eval_report.by_language && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  {Object.entries(systemStatus.ml_model.eval_report.by_language).map(([lang, m]) => (
                    <div key={lang} style={{ flex: '1 1 140px', padding: '8px 10px', borderRadius: 8, background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)' }}>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textTransform: 'uppercase' }}>{lang} (n={m.count})</div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{(m.accuracy * 100).toFixed(1)}% acc</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>P={m.precision.toFixed(2)} R={m.recall.toFixed(2)} F1={m.f1.toFixed(2)}</div>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                Sanity check: {systemStatus.ml_model.eval_report.sanity_check?.passed}/{systemStatus.ml_model.eval_report.sanity_check?.total} passed
                {systemStatus.ml_model.eval_report.cross_validation && (
                  <> · CV accuracy {(systemStatus.ml_model.eval_report.cross_validation.accuracy_mean * 100).toFixed(1)}%
                  {' '}±{(systemStatus.ml_model.eval_report.cross_validation.accuracy_std * 100).toFixed(1)}pp</>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Time range selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 22, flexWrap: 'wrap' }}>
          <span className="section-label">Activity window</span>
          {RANGE_OPTIONS.map(o => (
            <button key={o.value} onClick={() => setRangeDays(o.value)}
              style={{
                fontSize: 11.5, fontWeight: 600, padding: '5px 12px', borderRadius: 99, cursor: 'pointer',
                border: rangeDays === o.value ? '1px solid var(--accent)' : '1px solid var(--bg-border)',
                background: rangeDays === o.value ? 'var(--accent-glow)' : 'var(--bg-elevated)',
                color: rangeDays === o.value ? 'var(--accent-light)' : 'var(--text-secondary)',
              }}>
              {o.label}
            </button>
          ))}
        </div>

        {/* Stat cards */}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
          <StatCard icon={<Users size={15} />} label="Total Users" value={stats.total_users}
            sub={`+${stats.signups_7d} in last 7 days`} />
          <StatCard icon={<ScanLine size={15} />} label="Total Scans" value={stats.total_scans}
            sub={`+${stats.scans_7d} in last 7 days`} color="#818cf8" />
          <StatCard icon={<ShieldAlert size={15} />} label="High Risk Caught" value={stats.risk_counts.HIGH || 0}
            sub={`out of ${stats.total_scans} scans`} color="var(--red)" />
          <StatCard icon={<Cpu size={15} />} label="Model Accuracy" value={
            stats.model?.ensemble_accuracy ? `${(stats.model.ensemble_accuracy * 100).toFixed(1)}%` : 'N/A'
          } sub={stats.model?.trained_at ? `Trained ${new Date(stats.model.trained_at).toLocaleDateString()}` : ''} color="var(--green)" />
          <StatCard icon={<Activity size={15} />} label="Backend Uptime" value={formatUptime(stats.system?.uptime_seconds)}
            sub={`VT cache: ${stats.system?.virustotal_cache_size ?? 0}/${stats.system?.virustotal_cache_max ?? '—'}`} color="#fbbf24" />
        </div>

        {/* Charts */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
          <div className="card" style={{ flex: '1 1 300px', minWidth: 0 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 10 }}>Risk Distribution (All Users)</h3>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={riskData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {riskData.map((e, i) => <Cell key={i} fill={e.color} stroke="var(--bg-base)" strokeWidth={2} />)}
                </Pie>
                <Tooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="card" style={{ flex: '1 1 300px', minWidth: 0 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 10 }}>Users by Login Method</h3>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={modeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} allowDecimals={false} />
                <Tooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', fontSize: 12 }} />
                <Bar dataKey="value" fill="#818cf8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Scan trend (site-wide) */}
        <div className="card" style={{ marginBottom: 22 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 10 }}>
            Scan Activity (Last {RANGE_OPTIONS.find(o => o.value === rangeDays)?.label}, All Users)
          </h3>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={stats.scan_trend || []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--bg-border)" />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                tickFormatter={d => new Date(d).toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}
                interval={Math.ceil((stats.scan_trend?.length || 30) / 8)} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} allowDecimals={false} />
              <Tooltip contentStyle={{ background: 'var(--bg-elevated)', border: '1px solid var(--bg-border)', fontSize: 12 }}
                labelFormatter={d => new Date(d).toLocaleDateString()} />
              <Area type="monotone" dataKey="total" name="All scans" stroke="#818cf8" fill="rgba(129,140,248,0.15)" strokeWidth={2} />
              <Area type="monotone" dataKey="high" name="High risk" stroke="#f87171" fill="rgba(248,113,113,0.15)" strokeWidth={2} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Most targeted accounts — privacy note: this shows which of OUR
            accounts receives the most high-risk mail, never the external
            scam sender addresses (that would leak inbox content metadata
            across users). */}
        <div className="card" style={{ marginBottom: 22 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 4 }}>Most Targeted Accounts</h3>
          <p style={{ fontSize: 10.5, color: 'var(--text-muted)', marginBottom: 10 }}>
            Which of your users receive the most high-risk emails — sender addresses are never shown here.
          </p>
          {stats.most_targeted_accounts?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {stats.most_targeted_accounts.map((s, i) => {
                const max = stats.most_targeted_accounts[0].count;
                return (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-secondary)', width: 220, flexShrink: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.email}</span>
                    <div style={{ flex: 1, height: 8, background: 'var(--bg-border)', borderRadius: 99, overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${(s.count / max) * 100}%`, background: 'var(--red)', borderRadius: 99 }} />
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--red)', width: 24, textAlign: 'right' }}>{s.count}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>No high-risk emails detected yet.</p>
          )}
        </div>

        {/* Model retraining */}
        <div className="card" style={{ marginBottom: 22 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 4 }}>Model Retraining</h3>
          <p style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 12, lineHeight: 1.6 }}>
            Triggers the automated retraining pipeline. A new model only deploys if it passes the bias/accuracy safety gate — a failed retrain never replaces the live model.
          </p>
          {retrainStatus?.configured === false ? (
            <p style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              Not configured — set GITHUB_REPO and GITHUB_TOKEN on the backend to enable this.
            </p>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" disabled={retrainBusy} onClick={() => setRetrainConfirmOpen(true)}>
                <Sparkles size={13} /> {retrainBusy ? 'Triggering…' : 'Retrain Model Now'}
              </button>
              {retrainStatus?.run && (
                <a href={retrainStatus.run.html_url} target="_blank" rel="noreferrer"
                  style={{ fontSize: 11.5, color: 'var(--accent-light)', display: 'flex', alignItems: 'center', gap: 4 }}>
                  Last run: {retrainStatus.run.status} {retrainStatus.run.conclusion ? `(${retrainStatus.run.conclusion})` : ''} <ExternalLink size={11} />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Recent users table */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)' }}>
              {search ? 'Search Results' : 'Recent Signups'}
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-base)', border: '1px solid var(--bg-border)', borderRadius: 8, padding: '5px 10px' }}>
              <Search size={12} color="var(--text-muted)" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by email…"
                style={{ background: 'transparent', border: 'none', fontSize: 12, padding: 0, width: 160 }} />
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--bg-border)' }}>
                  {['Email', 'Mode', 'Status', 'Scans', 'Joined', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map(u => (
                  <tr key={u.id} style={{ borderBottom: '1px solid var(--bg-border)' }}>
                    <td style={{ padding: '8px 10px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{u.email}</td>
                    <td style={{ padding: '8px 10px' }}>
                      <span className="badge badge-accent">{MODE_LABELS[u.is_guest ? 'guest' : u.mode] || u.mode}</span>
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      {u.is_blocked
                        ? <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--red)', display: 'flex', alignItems: 'center', gap: 4 }}><ShieldOff size={11} /> Blocked</span>
                        : <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Active</span>}
                    </td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{u.scan_count ?? '—'}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                    </td>
                    <td style={{ padding: '8px 10px' }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {u.is_blocked ? (
                          <button onClick={() => handleUnblock(u)} disabled={busyId === u.id} title="Unblock this account"
                            style={{ background: 'none', border: '1px solid var(--bg-border)', borderRadius: 6, padding: 5, cursor: 'pointer', color: 'var(--green)', display: 'flex' }}>
                            <ShieldCheck size={12} />
                          </button>
                        ) : (
                          <button onClick={() => setBlockTarget(u)} disabled={busyId === u.id} title="Temporarily block this account"
                            style={{ background: 'none', border: '1px solid var(--bg-border)', borderRadius: 6, padding: 5, cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                            onMouseEnter={e => { e.currentTarget.style.color = 'var(--yellow)'; e.currentTarget.style.borderColor = 'rgba(251,191,36,0.4)'; }}
                            onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--bg-border)'; }}>
                            <ShieldOff size={12} />
                          </button>
                        )}
                        <button onClick={() => setDeleteTarget(u)} disabled={busyId === u.id} title="Permanently delete this account"
                          style={{ background: 'none', border: '1px solid var(--bg-border)', borderRadius: 6, padding: 5, cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                          onMouseEnter={e => { e.currentTarget.style.color = 'var(--red)'; e.currentTarget.style.borderColor = 'rgba(248,113,113,0.4)'; }}
                          onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.borderColor = 'var(--bg-border)'; }}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!users.length && (
                  <tr><td colSpan={6} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>
                    {search ? `No users matching "${search}".` : 'No users yet.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Admin audit log */}
        <div className="card" style={{ marginTop: 18 }}>
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 12 }}>
            Admin Audit Log
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--bg-border)' }}>
                  {['When', 'Admin', 'Action', 'Target', 'Details'].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.4 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {auditLog.map(entry => (
                  <tr key={entry.id} style={{ borderBottom: '1px solid var(--bg-border)' }}>
                    <td style={{ padding: '8px 10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {entry.created_at ? new Date(entry.created_at).toLocaleString() : '—'}
                    </td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{entry.admin_email}</td>
                    <td style={{ padding: '8px 10px' }}>
                      <span className="badge badge-accent" style={{ textTransform: 'capitalize' }}>
                        {(entry.action || '').replace('_', ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{entry.target_email || '—'}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-muted)' }}>
                      {entry.details?.reason ? `Reason: ${entry.details.reason}` : '—'}
                    </td>
                  </tr>
                ))}
                {!auditLoading && !auditLog.length && (
                  <tr><td colSpan={5} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>
                    No admin actions logged yet.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {deleteTarget && (
          <ConfirmDialog
            title="Permanently delete this account?"
            message={`"${deleteTarget.email}" and all of their scan history will be permanently deleted. Consider blocking instead if you just want to suspend access. This cannot be undone.`}
            confirmLabel="Delete permanently"
            onConfirm={handleDelete}
            onCancel={() => setDeleteTarget(null)}
          />
        )}

        {blockTarget && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
            onClick={e => { if (e.target === e.currentTarget) setBlockTarget(null); }}>
            <div className="card fade-in" style={{ maxWidth: 400, width: '100%', padding: 22 }}>
              <h3 style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 8 }}>Block "{blockTarget.email}"?</h3>
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 12 }}>
                They'll be signed out of all access immediately and shown a notice until you unblock them. Their data is kept, nothing is deleted.
              </p>
              <textarea value={blockReason} onChange={e => setBlockReason(e.target.value)}
                placeholder="Reason (shown to the user, optional)" rows={3}
                style={{ width: '100%', fontSize: 12, marginBottom: 12, resize: 'vertical' }} />
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => { setBlockTarget(null); setBlockReason(''); }}>
                  Cancel
                </button>
                <button className="btn" style={{ flex: 1, justifyContent: 'center', background: 'var(--yellow)', color: '#1a1306' }}
                  disabled={busyId === blockTarget.id} onClick={handleBlock}>
                  {busyId === blockTarget.id ? 'Blocking…' : 'Block account'}
                </button>
              </div>
            </div>
          </div>
        )}

        {retrainConfirmOpen && (
          <ConfirmDialog
            title="Trigger model retraining?"
            message="This kicks off the automated retraining pipeline on GitHub Actions. It downloads fresh source data, retrains, runs a bias/accuracy safety gate, and only deploys if it passes. This can take several minutes."
            confirmLabel="Trigger retrain"
            danger={false}
            onConfirm={handleRetrain}
            onCancel={() => setRetrainConfirmOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
