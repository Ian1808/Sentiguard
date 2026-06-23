import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing   from './pages/Landing';
import Dashboard from './pages/Dashboard';
import GuestDash from './pages/GuestDash';
import BlockedScreen from './components/BlockedScreen';
import axios from 'axios';
import { API, ensureCsrfToken, setCsrfToken } from './utils/api';
import { LanguageProvider } from './i18n/LanguageContext';

axios.defaults.withCredentials = true;

export default function App() {
  const [user,    setUser]    = useState(null);
  const [mode,    setMode]    = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [blocked, setBlocked] = useState(null); // null = not blocked, string = block reason (or '')
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    ensureCsrfToken().then(() =>
      axios.get(`${API}/auth/user`)
        .then(r => {
          setCsrfToken(r.data.csrf_token);
          if (r.data.logged_in) {
            setUser(r.data.user);
            setMode(r.data.mode);
            setIsAdmin(!!r.data.is_admin);
            setBlocked(r.data.is_blocked ? (r.data.blocked_reason || '') : null);
          }
        })
        .catch(() => {})
        .finally(() => setLoading(false))
    );
  }, []);

  // If account gets blocked mid-session (not just at login), any
  // subsequent request — inbox polling, dashboard widgets, admin
  // panels, etc. — comes back 403 "blocked". Previously this forced a
  // full page reload to re-fetch state, but if several requests were
  // already in flight when the block happened, EACH one independently
  // triggered its own reload — interrupting each other and making the
  // page appear stuck in a reload loop. Fixed by updating state
  // directly instead of reloading, with a guard so only the first of
  // any simultaneous 403s does the (single) follow-up fetch.
  useEffect(() => {
    let handledBlock = false;
    const interceptorId = axios.interceptors.response.use(
      res => res,
      err => {
        if (!handledBlock && err.response?.status === 403 && err.response?.data?.error === 'blocked') {
          handledBlock = true;
          axios.get(`${API}/auth/user`)
            .then(r => setBlocked(r.data.is_blocked ? (r.data.blocked_reason || '') : ''))
            .catch(() => setBlocked(''));
        }
        return Promise.reject(err);
      }
    );
    return () => axios.interceptors.response.eject(interceptorId);
  }, []);

  const handleSetUser = (u) => {
    setUser(u);
    // Mode is tracked via session, reload to sync
    if (u) {
      axios.get(`${API}/auth/user`).then(r => {
        setCsrfToken(r.data.csrf_token);
        if (r.data.logged_in) {
          setMode(r.data.mode);
          setIsAdmin(!!r.data.is_admin);
          setBlocked(r.data.is_blocked ? (r.data.blocked_reason || '') : null);
        }
      });
    } else {
      setIsAdmin(false);
      setBlocked(null);
    }
  };

  if (loading) return (
    <div className="app-shell" style={{ display:'flex', alignItems:'center', justifyContent:'center', background:'var(--bg-base)' }}>
      <div className="spinner"/>
    </div>
  );

  if (user && blocked !== null) {
    return <BlockedScreen reason={blocked} onLogout={() => { setUser(null); setBlocked(null); }} />;
  }

  const isGuest = user?.is_guest;

  return (
    <LanguageProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={
            user ? <Navigate to="/dashboard"/> : <Landing setUser={handleSetUser}/>
          }/>
          <Route path="/dashboard" element={
            !user ? <Navigate to="/"/> :
            isGuest ? <GuestDash user={user} setUser={handleSetUser}/> :
            <Dashboard user={user} setUser={handleSetUser} mode={mode} isAdmin={isAdmin}/>
          }/>
        </Routes>
      </BrowserRouter>
    </LanguageProvider>
  );
}
