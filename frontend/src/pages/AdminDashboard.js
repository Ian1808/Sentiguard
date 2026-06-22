import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API } from '../utils/api';
import {
  PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
} from 'recharts';
import { Users, ScanLine, ShieldAlert, Cpu, RefreshCw, Loader } from 'lucide-react';

const RISK_COLORS = { HIGH: '#f87171', MEDIUM: '#fbbf24', LOW: '#4ade80', UNKNOWN: '#6b7280' };
const MODE_LABELS = { user: 'Gmail', outlook: 'Outlook', imap: 'IMAP', guest: 'Guest', unknown: 'Unknown' };

function StatCard({ icon, label, value, sub, color }) {
  return (
    <div className="card" style={{ flex: '1 1 160px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div style={{ color: color || 'var(--accent-light)' }}>{icon}</div>
        <span className="section-label">{label}</span>
      </div>
      <div style={{ fontSize: 26, fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{sub}</div>}
    </div>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [statsRes, usersRes] = await Promise.all([
        axios.get(`${API}/admin/stats`),
        axios.get(`${API}/admin/users?limit=25`),
      ]);
      setStats(statsRes.data);
      setUsers(usersRes.data.users || []);
    } catch (e) {
      setError(e.response?.data?.error || 'Could not load admin data.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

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

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>Admin Dashboard</h1>
          <button onClick={load} className="btn btn-secondary" style={{ fontSize: 11.5 }}>
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 22 }}>
          Site-wide usage across every account — only visible to admins.
        </p>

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
        </div>

        {/* Charts */}
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
          <div className="card" style={{ flex: '1 1 300px' }}>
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

          <div className="card" style={{ flex: '1 1 300px' }}>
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

        {/* Recent users table */}
        <div className="card">
          <h3 style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-light)', marginBottom: 12 }}>Recent Signups</h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--bg-border)' }}>
                  {['Email', 'Mode', 'Scans', 'Joined'].map(h => (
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
                    <td style={{ padding: '8px 10px', color: 'var(--text-secondary)' }}>{u.scan_count ?? '—'}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
                {!users.length && (
                  <tr><td colSpan={4} style={{ padding: 16, textAlign: 'center', color: 'var(--text-muted)' }}>No users yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
