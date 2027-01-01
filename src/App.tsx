import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { Layout } from './components/Layout';
import { loadSession, useApp } from './lib/store';
import { Analytics } from './pages/Analytics';
import { CalendarPage } from './pages/CalendarPage';
import { Dashboard } from './pages/Dashboard';
import { Finance } from './pages/Finance';
import { Goals } from './pages/Goals';
import { Habits } from './pages/Habits';
import { Journal } from './pages/Journal';
import { OmeuHQ } from './pages/OmeuHQ';
import { Settings } from './pages/Settings';
import { Tasks } from './pages/Tasks';

export function App() {
  const status = useApp((s) => s.status);
  const error = useApp((s) => s.error);
  const [splashDone, setSplashDone] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    loadSession();
    const timer = setTimeout(() => setSplashDone(true), 950);
    return () => clearTimeout(timer);
  }, []);

  if (status === 'loading' || !splashDone) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-14 h-14 rounded-3xl bg-ink text-surface flex items-center justify-center text-xl font-bold mx-auto shadow-float">
            M
          </div>
          <div className="space-y-1">
            <p className="text-lg font-semibold tracking-tight text-ink">The Mile</p>
            <p className="text-xs text-sub">Plan · Execute · Reflect</p>
          </div>
          <div className="w-24 h-1 rounded-full bg-muted overflow-hidden mx-auto mt-2">
            <div className="h-full w-1/2 rounded-full bg-ink animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="card p-6 max-w-md text-center space-y-3">
          <h1 className="text-base font-semibold">Connection issue</h1>
          <p className="text-xs text-sub">{error || 'Unable to connect to the server.'}</p>
          <button
            type="button"
            disabled={retrying}
            onClick={async () => {
              setRetrying(true);
              try {
                await loadSession();
              } finally {
                setRetrying(false);
              }
            }}
            className="btn-primary text-xs"
          >
            {retrying && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {retrying ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      </div>
    );
  }

  if (status === 'anon') return <AuthGate />;

  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/habits" element={<Habits />} />
          <Route path="/omeu" element={<OmeuHQ />} />
          <Route path="/finance" element={<Finance />} />
          <Route path="/journal" element={<Journal />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
export default App;
