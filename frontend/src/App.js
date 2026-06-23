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

// If any request comes back blocked (account blocked mid-session, not just
// at login), force a full reload — App's mount effect will then pick up
// the blocked state fresh from /auth/user and show BlockedScreen.
axios.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 403 && err.response?.data?.error === 'blocked') {
      window.location.reload();
    }
    return Promise.reject(err);
  }
);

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
