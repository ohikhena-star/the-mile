import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource-variable/inter';
import './lib/solar-icons';
import { applyTheme, useTheme } from './lib/theme';
import './index.css';
import { App } from './App';

if (typeof window !== 'undefined') {
  const saved = localStorage.getItem('os27_theme');
  applyTheme(saved === 'dark' || saved === 'light' ? saved : window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    let hadController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) window.location.reload();
      hadController = true;
    });

    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        const check = () => reg.update().catch(() => undefined);
        window.addEventListener('focus', check);
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
        setInterval(check, 3 * 60_000);
      })
      .catch(() => undefined);
  });
}

if (import.meta.env.PROD) {
  const currentEntry = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  let lastCheck = 0;
  const checkNewDeploy = async () => {
    if (!currentEntry || Date.now() - lastCheck < 90_000) return;
    lastCheck = Date.now();
    try {
      const res = await fetch('/index.html', { cache: 'no-store' });
      if (!res.ok) return;
      const html = await res.text();
      const match = html.match(/src="(\/assets\/index-[^"]+\.js)"/);
      if (match?.[1] && match[1] !== currentEntry) {
        window.location.reload();
      }
    } catch {
      /* ignore */
    }
  };
  window.addEventListener('focus', checkNewDeploy);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkNewDeploy();
  });
  setInterval(checkNewDeploy, 2 * 60_000);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
