import { useSyncExternalStore } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'os27_theme';

function initial(): Theme {
  if (typeof window === 'undefined') return 'light';
  const saved = localStorage.getItem(KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let current: Theme = initial();
const listeners = new Set<() => void>();

export function applyTheme(t: Theme) {
  current = t;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', t === 'dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#111113' : '#fafafa');
  }
  if (typeof localStorage !== 'undefined') localStorage.setItem(KEY, t);
  listeners.forEach((l) => l());
}

export function toggleTheme() {
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

export const useTheme = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
