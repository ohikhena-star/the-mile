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
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
