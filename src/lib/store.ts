import { useSyncExternalStore } from 'react';
import { api, ApiError } from './api';
import { setActiveCategories } from './constants';
import { TABLES, type BatchOp, type Data, type Row, type Settings, type TableName, type User } from './types';
import { nowIso, uid } from './dates';

/* ------------------------------------------------------------------ */
/* Generic tiny store                                                   */
/* ------------------------------------------------------------------ */
function createStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set: (next: T | ((s: T) => T)) => {
      state = typeof next === 'function' ? (next as (s: T) => T)(state) : next;
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

/* ------------------------------------------------------------------ */
/* Toasts                                                               */
/* ------------------------------------------------------------------ */
export interface Toast {
  id: string;
  message: string;
  tone: 'default' | 'error' | 'success';
  action?: { label: string; run: () => void };
}
export const toastStore = createStore<Toast[]>([]);
export function toast(message: string, opts: Partial<Omit<Toast, 'id' | 'message'>> = {}) {
  const t: Toast = { id: uid(), message, tone: opts.tone ?? 'default', action: opts.action };
  toastStore.set((s) => [...s.slice(-3), t]);
  setTimeout(() => toastStore.set((s) => s.filter((x) => x.id !== t.id)), opts.action ? 7000 : 3800);
}
export const useToasts = () => useSyncExternalStore(toastStore.subscribe, toastStore.get);

/* ------------------------------------------------------------------ */
/* App data                                                             */
/* ------------------------------------------------------------------ */
interface AppState {
  status: 'loading' | 'anon' | 'ready' | 'error';
  needsSetup: boolean;
  error?: string;
  user: User | null;
  data: Data;
  saving: number;
}

const emptyData = () => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Data;

export const appStore = createStore<AppState>({ status: 'loading', needsSetup: false, user: null, data: emptyData(), saving: 0 });

export function useApp<T>(selector: (s: AppState) => T): T {
  return useSyncExternalStore(appStore.subscribe, () => selector(appStore.get()));
}
export const useData = () => useApp((s) => s.data);
export const useUser = () => useApp((s) => s.user);
export const useSettings = () => useApp((s) => s.user?.settings) as Settings;

const NATURAL_KEYS: Partial<Record<TableName, string[]>> = {
  task_occurrences: ['recurring_id', 'occurrence_date'],
  habit_logs: ['habit_id', 'log_date'],
  date_notes: ['note_date'],
};

function normalise(data: Partial<Data>): Data {
  const out = emptyData();
  for (const t of TABLES) out[t] = (data[t] ?? []).map((r) => ({ ...r }));
  return out;
}

const CACHE_KEY = 'os27_bootstrap_cache_v1';

function readBootstrapCache(): { user: User; data: Data } | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { user?: User; data?: Partial<Data> };
    if (!parsed?.user?.id || !parsed.data) return null;
    return { user: parsed.user, data: normalise(parsed.data) };
  } catch {
    return null;
  }
}

function writeBootstrapCache(user: User, data: Data) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(CACHE_KEY, JSON.stringify({ user, data, cachedAt: Date.now() }));
  } catch {
    /* ignore quota errors */
  }
}

function clearBootstrapCache() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}

export async function loadSession() {
  const cached = readBootstrapCache();
  if (cached) {
    setActiveCategories(cached.user?.settings?.customCategories);
    appStore.set((st) => ({ ...st, status: 'ready', user: cached.user, data: cached.data, error: undefined }));
  }
  try {
    const s = await api.status();
    if (!s.user) {
      clearBootstrapCache();
      appStore.set((st) => ({ ...st, status: 'anon', needsSetup: !s.hasUser, user: null, data: emptyData() }));
      return;
    }
    await refresh();
  } catch (e) {
    if (!cached) {
      appStore.set((st) => ({ ...st, status: 'error', error: (e as Error).message }));
    }
  }
}

export async function refresh() {
  const b = await api.bootstrap();
  const data = normalise(b.data);
  setActiveCategories(b.user?.settings?.customCategories);
  writeBootstrapCache(b.user, data);
  appStore.set((st) => ({ ...st, status: 'ready', user: b.user, data, error: undefined }));
}

export function signedIn(user: User) {
  setActiveCategories(user?.settings?.customCategories);
  appStore.set((st) => ({ ...st, user }));
  return refresh();
}

export async function signOut() {
  clearBootstrapCache();
  await api.logout().catch(() => undefined);
  setActiveCategories([]);
  appStore.set({ status: 'anon', needsSetup: false, user: null, data: emptyData(), saving: 0 });
}

/** Resolve the local id for an upsert (reuses an existing row with the same natural key). */
function findExisting(data: Data, table: TableName, row: Row): Row | undefined {
  const byId = data[table].find((r) => r.id === row.id);
  if (byId) return byId;
  const keys = NATURAL_KEYS[table];
  if (!keys) return undefined;
  return data[table].find((r) => keys.every((k) => r[k] === row[k]));
}

function applyOps(data: Data, ops: BatchOp[]): Data {
  const next = { ...data };
  const touched = new Set<TableName>();
  const tbl = (t: TableName) => {
    if (!touched.has(t)) {
      next[t] = [...next[t]];
      touched.add(t);
    }
    return next[t];
  };
  for (const op of ops) {
    const rows = tbl(op.table);
    if (op.op === 'insert') rows.push({ created_at: nowIso(), updated_at: nowIso(), ...op.data });
    else if (op.op === 'upsert') {
      const ex = findExisting(next, op.table, op.data);
      if (ex) {
        const i = rows.findIndex((r) => r.id === ex.id);
        rows[i] = { ...ex, ...op.data, id: ex.id, updated_at: nowIso() };
      } else rows.push({ created_at: nowIso(), updated_at: nowIso(), ...op.data });
    } else if (op.op === 'update') {
      const i = rows.findIndex((r) => r.id === op.id);
      if (i >= 0) rows[i] = { ...rows[i], ...op.data, updated_at: nowIso() };
    } else if (op.op === 'delete') {
      const i = rows.findIndex((r) => r.id === op.id);
      if (i >= 0) rows.splice(i, 1);
    }
  }
  return next;
}

/** Fix upsert ids so the server receives the same id the client already uses. */
function prepareOps(ops: BatchOp[]): BatchOp[] {
  let data = appStore.get().data;
  return ops.map((op) => {
    let out = op;
    if (op.op === 'upsert') {
      const ex = findExisting(data, op.table, op.data);
      out = { ...op, data: { ...op.data, id: ex?.id ?? op.data.id ?? uid() } };
    } else if (op.op === 'insert' && !op.data.id) {
      out = { ...op, data: { ...op.data, id: uid() } };
    }
    data = applyOps(data, [out]);
    return out;
  });
}

/** Optimistic, atomic write. Rolls back local state on failure. */
export async function commit(rawOps: BatchOp[], opts: { silent?: boolean } = {}): Promise<boolean> {
  if (!rawOps.length) return true;
  const ops = prepareOps(rawOps);
  const snapshot = appStore.get().data;
  appStore.set((st) => ({ ...st, data: applyOps(st.data, ops), saving: st.saving + 1 }));
  try {
    await api.batch(ops);
    appStore.set((st) => ({ ...st, saving: st.saving - 1 }));
    return true;
  } catch (e) {
    appStore.set((st) => ({ ...st, data: snapshot, saving: st.saving - 1 }));
    if (e instanceof ApiError && e.status === 401) {
      appStore.set((st) => ({ ...st, status: 'anon', user: null, data: emptyData() }));
    }
    if (!opts.silent) toast(`Couldn't save: ${(e as Error).message}`, { tone: 'error' });
    return false;
  }
}

export const db = {
  insert: (table: TableName, data: Partial<Row>) => {
    const row = { id: uid(), ...data } as Row;
    return commit([{ op: 'insert', table, data: row }]).then((ok) => (ok ? row : null));
  },
  update: (table: TableName, id: string, data: Partial<Row>) => commit([{ op: 'update', table, id, data }]),
  remove: (table: TableName, id: string) => commit([{ op: 'delete', table, id }]),
  upsert: (table: TableName, data: Partial<Row>) => commit([{ op: 'upsert', table, data: { id: uid(), ...data } as Row }]),
};

export async function saveSettings(patch: Partial<Settings>) {
  const user = appStore.get().user;
  if (!user) return;
  const settings = { ...user.settings, ...patch };
  setActiveCategories(settings.customCategories);
  appStore.set((st) => ({ ...st, user: { ...user, settings } }));
  try {
    const r = await api.updateProfile({ settings });
    setActiveCategories(r.user?.settings?.customCategories);
    appStore.set((st) => ({ ...st, user: r.user }));
  } catch (e) {
    setActiveCategories(user.settings?.customCategories);
    appStore.set((st) => ({ ...st, user }));
    if (e instanceof ApiError && e.status === 401) {
      appStore.set((st) => ({ ...st, status: 'anon', user: null, data: emptyData() }));
    }
    toast(`Couldn't save settings: ${(e as Error).message}`, { tone: 'error' });
  }
}

export async function saveName(name: string) {
  try {
    const r = await api.updateProfile({ name, settings: { ...appStore.get().user!.settings, name } });
    appStore.set((st) => ({ ...st, user: r.user }));
    toast('Profile updated', { tone: 'success' });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      appStore.set((st) => ({ ...st, status: 'anon', user: null, data: emptyData() }));
    }
    toast((e as Error).message, { tone: 'error' });
  }
}
