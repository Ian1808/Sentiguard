import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Landing   from './pages/Landing';
import Dashboard from './pages/Dashboard';
import GuestDash from './pages/GuestDash';
import axios from 'axios';
import { API } from './utils/api';

axios.defaults.withCredentials = true;

export default function App() {
  const [user,    setUser]    = useState(null);
  const [mode,    setMode]    = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API}/auth/user`)
      .then(r => {
        if (r.data.logged_in) {
          setUser(r.data.user);
          setMode(r.data.mode);
          setIsAdmin(!!r.data.is_admin);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSetUser = (u) => {
    setUser(u);
    // Mode is tracked via session, reload to sync
    if (u) {
      axios.get(`${API}/auth/user`).then(r => {
        if (r.data.logged_in) {
          setMode(r.data.mode);
          setIsAdmin(!!r.data.is_admin);
        }
      });
    } else {
      setIsAdmin(false);
    }
  };

  if (loading) return (
    <div className="app-shell" style={{ display:'flex', alignItems:'center', justifyContent:'center', background:'var(--bg-base)' }}>
      <div className="spinner"/>
    </div>
  );

  const isGuest = user?.is_guest;

  return (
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
  );
}
