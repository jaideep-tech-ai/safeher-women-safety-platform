import React, { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { subscribeToEvents } from './api/client.js';
import AuthView from './components/AuthView.jsx';
import Navbar from './components/Navbar.jsx';
import UserDashboard from './components/UserDashboard.jsx';
import VolunteerDashboard from './components/VolunteerDashboard.jsx';
import AdminDashboard from './components/AdminDashboard.jsx';

function PlatformShell() {
  const { user, token, loading } = useAuth();
  const [sseConnected, setSseConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);

  useEffect(() => {
    if (!token || !user) {
      setSseConnected(false);
      return;
    }

    const unsubscribe = subscribeToEvents(token, {
      onConnected: () => setSseConnected(true),
      onSosCreated: (payload) => setLastEvent({ type: 'sos_created', payload, at: Date.now() }),
      onAlertUpdated: (payload) => setLastEvent({ type: 'alert_updated', payload, at: Date.now() }),
      onVolunteerUpdated: (payload) => setLastEvent({ type: 'volunteer_updated', payload, at: Date.now() }),
      onError: () => setSseConnected(false)
    });

    // Periodic background sync ensures real-time consistency on serverless hosts (e.g. Vercel)
    const syncTimer = setInterval(() => {
      setLastEvent({ type: 'periodic_sync', at: Date.now() });
    }, 5000);

    return () => {
      clearInterval(syncTimer);
      setSseConnected(false);
      unsubscribe();
    };
  }, [token, user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm font-medium">
        Initializing SafeHer Emergency Platform...
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar sseConnected={sseConnected} />
      <main className="flex-1">
        {user.role === 'user' && <UserDashboard lastEvent={lastEvent} />}
        {user.role === 'volunteer' && <VolunteerDashboard lastEvent={lastEvent} />}
        {user.role === 'admin' && <AdminDashboard lastEvent={lastEvent} />}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <PlatformShell />
    </AuthProvider>
  );
}
