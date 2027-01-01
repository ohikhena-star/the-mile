import { randomUUID } from 'node:crypto';
import { getDb, type Db, type Query } from './db.js';
import { DATA_TABLES, type DataTable } from './schema.js';
import { hashPassword, parseCookies, SESSION_COOKIE, sessionCookie, signSession, verifyPassword, verifySession } from './auth.js';
import { buildPublicSeed, buildSeed, defaultSettings } from './seed.js';
import { isSmtpConfigured, sendOtpEmail } from './email.js';
import { buildOAuthUrl, callbackUrl, handleOAuthCallback, isProviderConfigured, syncSocialMetrics, type SocialProvider } from './social.js';

export interface ApiRequest {
  method: string;
  path: string; // e.g. "/auth/login" (without /api prefix)
  query?: Record<string, string>;
  body: any;
  headers: Record<string, string | undefined>;
  secure: boolean;
}
export interface ApiResponse {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const READONLY_COLS = new Set(['user_id', 'created_at', 'updated_at']);

const rateBuckets = new Map<string, number[]>();
function checkRateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const prev = (rateBuckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (prev.length >= max) throw new HttpError(429, 'Too many requests. Please try again later.');
  prev.push(now);
  rateBuckets.set(key, prev);
}

function clientIp(req: ApiRequest): string {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.trim()) return xf.split(',')[0].trim();
  return String(req.headers['x-real-ip'] ?? 'local');
}

function sanitizeServerHtml(html: string): string {
  return html
    .replace(/<(script|style|iframe|object|embed|form)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form)[^>]*\/?>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/\son\w+\s*=\s*[^\s>]+/gi, '')
    .replace(/javascript:/gi, '');
}

const SAFE_MEDIA_RE = /^data:(image\/(png|jpeg|jpg|webp|gif)|video\/(mp4|webm|quicktime)|audio\/(webm|mpeg|mp3|wav|ogg|mp4|aac));base64,[a-z0-9+/=]+$/i;
function sanitizeDataForTable(table: DataTable, data: Record<string, unknown>) {
  if (table !== 'journal_entries' && table !== 'reflections') return data;
  const out = { ...data };
  if (typeof out.body === 'string') out.body = sanitizeServerHtml(out.body);
  if (typeof out.note === 'string') out.note = sanitizeServerHtml(out.note);
  if (out.answers && typeof out.answers === 'object' && !Array.isArray(out.answers)) {
    const ans = { ...(out.answers as Record<string, unknown>) };
    if (Array.isArray(ans.__media)) {
      ans.__media = ans.__media.filter(
        (m: any) => m && typeof m.dataUrl === 'string' && SAFE_MEDIA_RE.test(m.dataUrl),
      );
    }
    out.answers = ans;
  }
  return out;
}

/** Natural keys used for idempotent upserts (prevents duplicates). */
const UPSERT_KEYS: Partial<Record<DataTable, string[]>> = {
  task_occurrences: ['recurring_id', 'occurrence_date'],
  habit_logs: ['habit_id', 'log_date'],
  date_notes: ['user_id', 'note_date'],
  quarters: ['user_id', 'year', 'quarter'],
};

interface ColumnMeta {
  type: string;
  fk?: string; // referenced table
}
type TableMeta = Record<string, ColumnMeta>;
let metaCache: Record<string, TableMeta> | null = null;

async function loadMeta(db: Db): Promise<Record<string, TableMeta>> {
  if (metaCache) return metaCache;
  const cols = await db.query<{ table_name: string; column_name: string; data_type: string }>(
    `select table_name, column_name, data_type from information_schema.columns where table_schema = 'public'`,
  );
  const fks = await db.query<{ table_name: string; column_name: string; ref_table: string }>(
    `select tc.table_name, kcu.column_name, ccu.table_name as ref_table
       from information_schema.table_constraints tc
       join information_schema.key_column_usage kcu on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
       join information_schema.constraint_column_usage ccu on tc.constraint_name = ccu.constraint_name and tc.table_schema = ccu.table_schema
      where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`,
  );
  const meta: Record<string, TableMeta> = {};
  for (const c of cols) (meta[c.table_name] ??= {})[c.column_name] = { type: c.data_type };
  for (const f of fks) {
    if (f.column_name === 'user_id') continue;
    const col = meta[f.table_name]?.[f.column_name];
    if (col) col.fk = f.ref_table;
  }
  metaCache = meta;
  return meta;
}

function assertTable(name: string): DataTable {
  if (!(DATA_TABLES as readonly string[]).includes(name)) throw new HttpError(404, `Unknown collection: ${name}`);
  return name as DataTable;
}

/** Builds a value expression; FK values are resolved through an ownership check. */
function valueExpr(col: string, meta: ColumnMeta, value: unknown, params: unknown[], userParam: number): string {
  let v = value;
  if (v === '' && meta.type !== 'text') v = null;
  if (v !== null && v !== undefined && meta.type === 'jsonb') v = JSON.stringify(v);
  if (v === undefined) v = null;
  params.push(v);
  const p = `$${params.length}`;
  if (meta.type === 'jsonb') return `${p}::jsonb`;
  if (meta.fk && v !== null) {
    if (typeof v !== 'string' || !UUID_RE.test(v)) throw new HttpError(400, `Invalid reference for ${col}`);
    return `(select id from "${meta.fk}" where id = ${p}::uuid and user_id = $${userParam})`;
  }
  return p;
}

function cleanData(meta: TableMeta, data: Record<string, unknown>, table: string) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new HttpError(400, 'Body must be an object');
  const out: [string, ColumnMeta, unknown][] = [];
  for (const [k, v] of Object.entries(data)) {
    if (READONLY_COLS.has(k)) continue;
    const m = meta[k];
    if (!m) continue; // ignore unknown/computed client fields
    if (k === 'id' && (typeof v !== 'string' || !UUID_RE.test(v))) throw new HttpError(400, 'Invalid id');
    out.push([k, m, v]);
  }
  return out;
}

function buildInsert(table: DataTable, meta: TableMeta, rawData: Record<string, unknown>, userId: string, upsert: boolean): Query {
  const data = sanitizeDataForTable(table, rawData);
  const params: unknown[] = [userId];
  const fields = cleanData(meta, data, table);
  if (!fields.some(([k]) => k === 'id')) fields.unshift(['id', meta.id, randomUUID()]);
  const cols = ['user_id', ...fields.map(([k]) => k)];
  const vals = ['$1', ...fields.map(([k, m, v]) => valueExpr(k, m, v, params, 1))];
  let text = `insert into "${table}" (${cols.map((c) => `"${c}"`).join(',')}) values (${vals.join(',')})`;
  const keys = UPSERT_KEYS[table];
  if (upsert && keys) {
    const updatable = fields.map(([k]) => k).filter((k) => k !== 'id' && !keys.includes(k));
    const sets = [...updatable.map((k) => `"${k}" = excluded."${k}"`), 'updated_at = now()'];
    text += ` on conflict (${keys.map((k) => `"${k}"`).join(',')}) do update set ${sets.join(', ')} where "${table}".user_id = $1`;
  } else if (upsert) {
    text += ` on conflict (id) do update set ${fields.filter(([k]) => k !== 'id').map(([k]) => `"${k}" = excluded."${k}"`).concat('updated_at = now()').join(', ')} where "${table}".user_id = $1`;
  }
  return { text, params };
}

function buildUpdate(table: DataTable, meta: TableMeta, id: string, rawData: Record<string, unknown>, userId: string): Query {
  const data = sanitizeDataForTable(table, rawData);
  if (!UUID_RE.test(id)) throw new HttpError(400, 'Invalid id');
  const params: unknown[] = [userId, id];
  const fields = cleanData(meta, data, table).filter(([k]) => k !== 'id');
  const sets = fields.map(([k, m, v]) => `"${k}" = ${valueExpr(k, m, v, params, 1)}`);
  sets.push('updated_at = now()');
  return { text: `update "${table}" set ${sets.join(', ')} where id = $2 and user_id = $1`, params };
}

function buildDelete(table: DataTable, id: string, userId: string): Query {
  if (!UUID_RE.test(id)) throw new HttpError(400, 'Invalid id');
  return { text: `delete from "${table}" where id = $2 and user_id = $1`, params: [userId, id] };
}

const withRow = (q: Query, table: string): Query => ({
  text: `with r as (${q.text} returning *) select row_to_json(r) as row from r`,
  params: q.params,
});

function isAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const raw = process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '';
  const list = raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

function publicUser(u: any) {
  const settings = typeof u.settings === 'string' ? JSON.parse(u.settings) : u.settings;
  const isAdmin = isAdminEmail(u.email);
  if (settings && typeof settings === 'object' && '__reset' in settings) {
    const { __reset: _, ...clean } = settings;
    return { id: u.id, email: u.email, name: u.name, settings: clean, isAdmin };
  }
  return { id: u.id, email: u.email, name: u.name, settings, isAdmin };
}

async function currentUser(db: Db, req: ApiRequest) {
  const session = verifySession(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
  if (!session || !UUID_RE.test(session.sub)) return null;
  const rows = await db.query<any>('select id, email, name, settings, token_version from users where id = $1', [session.sub]);
  const u = rows[0];
  if (!u || Number(u.token_version ?? 1) !== session.ver) return null;
  return u;
}

function json(status: number, body: unknown, headers?: Record<string, string>): ApiResponse {
  return { status, body, headers };
}

const parseJsonCol = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);

export async function handle(req: ApiRequest): Promise<ApiResponse> {
  try {
    return await route(req);
  } catch (err: any) {
    if (err instanceof HttpError) return json(err.status, { error: err.message });
    const pgMsg = err?.message ?? 'Unexpected error';
    // Postgres constraint/validation errors -> 400 with the DB message
    if (err?.code && /^(22|23)/.test(String(err.code))) return json(400, { error: pgMsg });
    console.error('[api]', err);
    return json(500, { error: 'Server error: ' + pgMsg });
  }
}

async function route(req: ApiRequest): Promise<ApiResponse> {
  const method = req.method.toUpperCase();
  const parts = req.path.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);

  if (method !== 'GET' && req.headers['x-os27'] !== '1') throw new HttpError(403, 'Missing request header');

  if (parts[0] === 'health') return json(200, { ok: true });

  const db = await getDb();

  // ---------------- auth ----------------
  if (parts[0] === 'auth') {
    const action = parts[1];
    if (action === 'status' && method === 'GET') {
      const count = await db.query<{ n: number }>('select count(*)::int as n from users');
      const user = await currentUser(db, req);
      return json(200, { hasUser: count[0].n > 0, user: user ? publicUser(user) : null, db: db.kind });
    }
    if (action === 'setup' && method === 'POST') {
      const { name, email, password } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'Name is required');
      if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'A valid email is required');
      if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
      const count = await db.query<{ n: number }>('select count(*)::int as n from users');
      if (count[0].n > 0) throw new HttpError(409, 'This workspace already has an owner. Please sign in.');
      const id = randomUUID();
      const hash = await hashPassword(password);
      await db.batch([
        {
          text: 'insert into users (id, email, name, password_hash, settings, last_login_at, last_seen_at, login_count) values ($1, $2, $3, $4, $5::jsonb, now(), now(), 1)',
          params: [id, email.toLowerCase().trim(), name.trim(), hash, JSON.stringify(defaultSettings(name.trim()))],
        },
        ...buildSeed(id),
      ]);
      const user = (await db.query<any>('select id, email, name, settings, token_version from users where id = $1', [id]))[0];
      return json(200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(signSession(id, user.token_version ?? 1), req.secure) });
    }
    if (action === 'register' && method === 'POST') {
      const { name, email, password } = req.body ?? {};
      checkRateLimit(`reg:${clientIp(req)}`, 15, 15 * 60 * 1000);
      if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'Name is required');
      if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'A valid email is required');
      if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
      const normalizedEmail = email.toLowerCase().trim();
      const existing = await db.query<{ id: string }>('select id from users where email = $1', [normalizedEmail]);
      if (existing.length > 0) throw new HttpError(409, 'An account with this email already exists. Please sign in.');
      const id = randomUUID();
      const hash = await hashPassword(password);
      const publicSettings = { ...defaultSettings(name.trim()), savings: { monthly: 0, annual: 0, currency: 'NGN' } };
      await db.batch([
        {
          text: 'insert into users (id, email, name, password_hash, settings, last_login_at, last_seen_at, login_count) values ($1, $2, $3, $4, $5::jsonb, now(), now(), 1)',
          params: [id, normalizedEmail, name.trim(), hash, JSON.stringify(publicSettings)],
        },
        ...buildPublicSeed(id),
      ]);
      const user = (await db.query<any>('select id, email, name, settings, token_version from users where id = $1', [id]))[0];
      return json(200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(signSession(id, user.token_version ?? 1), req.secure) });
    }
    if (action === 'forgot-password' && method === 'POST') {
      const { email } = req.body ?? {};
      if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'A valid email is required');
      const normalizedEmail = email.toLowerCase().trim();
      checkRateLimit(`fp:${clientIp(req)}:${normalizedEmail}`, 8, 15 * 60 * 1000);
      const rows = await db.query<any>('select id, name, settings from users where email = $1', [normalizedEmail]);
      if (!rows[0]) {
        await new Promise((r) => setTimeout(r, 300));
        return json(200, { ok: true, delivered: 'email' });
      }
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const codeHash = await hashPassword(code);
      const settings = parseJsonCol(rows[0].settings) ?? {};
      settings.__reset = { hash: codeHash, exp: Date.now() + 15 * 60 * 1000, attempts: 0 };
      await db.query('update users set settings = $2::jsonb, updated_at = now() where id = $1', [rows[0].id, JSON.stringify(settings)]);
      if (isSmtpConfigured()) {
        await sendOtpEmail(normalizedEmail, rows[0].name, code);
        return json(200, { ok: true, delivered: 'email' });
      }
      if (process.env.VERCEL || (process.env.NODE_ENV === 'production' && !process.env.VITEST)) {
        throw new HttpError(503, 'Password reset email is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.');
      }
      return json(200, { ok: true, delivered: 'local', resetCode: code });
    }
    if (action === 'reset-password' && method === 'POST') {
      const { email, code, password } = req.body ?? {};
      if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'A valid email is required');
      if (typeof code !== 'string' || !code.trim()) throw new HttpError(400, 'Reset code is required');
      if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
      const normalizedEmail = email.toLowerCase().trim();
      checkRateLimit(`rp:${clientIp(req)}:${normalizedEmail}`, 12, 15 * 60 * 1000);
      const rows = await db.query<any>('select * from users where email = $1', [normalizedEmail]);
      const u = rows[0];
      const settings = u ? parseJsonCol(u.settings) ?? {} : {};
      const reset = settings.__reset;
      if (!u || !reset || Date.now() > Number(reset.exp)) {
        await new Promise((r) => setTimeout(r, 300));
        throw new HttpError(400, 'Invalid or expired reset code');
      }
      const ok = await verifyPassword(code.trim(), String(reset.hash));
      if (!ok) {
        const attempts = Number(reset.attempts ?? 0) + 1;
        if (attempts >= 5) {
          delete settings.__reset;
          await db.query('update users set settings = $2::jsonb, updated_at = now() where id = $1', [u.id, JSON.stringify(settings)]);
          throw new HttpError(429, 'Too many failed reset attempts. Please request a new code.');
        }
        settings.__reset = { ...reset, attempts };
        await db.query('update users set settings = $2::jsonb, updated_at = now() where id = $1', [u.id, JSON.stringify(settings)]);
        await new Promise((r) => setTimeout(r, 300));
        throw new HttpError(400, 'Invalid or expired reset code');
      }
      delete settings.__reset;
      const newHash = await hashPassword(password);
      const nextVer = Number(u.token_version ?? 1) + 1;
      await db.query(
        'update users set password_hash = $2, token_version = $3, settings = $4::jsonb, last_login_at = now(), last_seen_at = now(), login_count = coalesce(login_count, 0) + 1, updated_at = now() where id = $1',
        [u.id, newHash, nextVer, JSON.stringify(settings)],
      );
      return json(200, { user: publicUser({ ...u, settings }) }, { 'Set-Cookie': sessionCookie(signSession(u.id, nextVer), req.secure) });
    }
    if (action === 'login' && method === 'POST') {
      const { email, password } = req.body ?? {};
      const normEmail = typeof email === 'string' ? email.toLowerCase().trim() : '';
      checkRateLimit(`login:${clientIp(req)}:${normEmail}`, 20, 15 * 60 * 1000);
      const rows = normEmail
        ? await db.query<any>('select * from users where email = $1', [normEmail])
        : [];
      const ok = rows[0] && typeof password === 'string' && (await verifyPassword(password, rows[0].password_hash));
      if (!ok) {
        await new Promise((r) => setTimeout(r, 400));
        throw new HttpError(401, 'Incorrect email or password');
      }
      await db.query('update users set last_login_at = now(), last_seen_at = now(), login_count = coalesce(login_count, 0) + 1 where id = $1', [rows[0].id]);
      return json(200, { user: publicUser(rows[0]) }, { 'Set-Cookie': sessionCookie(signSession(rows[0].id, rows[0].token_version ?? 1), req.secure) });
    }
    if (action === 'logout' && method === 'POST') {
      const session = verifySession(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
      if (session && UUID_RE.test(session.sub)) {
        await db.query('update users set token_version = token_version + 1 where id = $1', [session.sub]);
      }
      return json(200, { ok: true }, { 'Set-Cookie': sessionCookie(null, req.secure) });
    }
    throw new HttpError(404, 'Not found');
  }

  // OAuth callback (authenticated via HMAC-signed state)
  if (parts[0] === 'social' && parts[1] === 'callback' && parts[2] && method === 'GET') {
    const provider = parts[2] as SocialProvider;
    if (provider !== 'youtube' && provider !== 'instagram') throw new HttpError(404, 'Unknown provider');
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5273';
    const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
    const baseUrl = process.env.APP_URL || `${proto}://${host}`;
    const q = req.query ?? {};
    if (q.error) {
      return { status: 302, body: null, headers: { Location: `/omeu?tab=content&social=error&message=${encodeURIComponent(q.error_description || q.error)}` } };
    }
    try {
      await handleOAuthCallback(db, provider, String(q.code ?? ''), String(q.state ?? ''), baseUrl);
      return { status: 302, body: null, headers: { Location: `/omeu?tab=content&social=connected&provider=${provider}` } };
    } catch (err: any) {
      return { status: 302, body: null, headers: { Location: `/omeu?tab=content&social=error&message=${encodeURIComponent(err?.message || 'Connection failed')}` } };
    }
  }

  // ---------------- everything below requires a session ----------------
  const user = await currentUser(db, req);
  if (!user) throw new HttpError(401, 'Not signed in');
  const uid: string = user.id;

  if (parts[0] === 'social') {
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5273';
    const proto = req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
    const baseUrl = process.env.APP_URL || `${proto}://${host}`;

    if (parts[1] === 'status' && method === 'GET') {
      const rows = await db.query<any>(
        'select provider, account_name, last_synced_at from social_connections where user_id = $1',
        [uid],
      );
      const byProv = Object.fromEntries(rows.map((r) => [r.provider, r]));
      const info = (p: SocialProvider) => ({
        configured: isProviderConfigured(p),
        connected: Boolean(byProv[p]),
        accountName: byProv[p]?.account_name ?? null,
        lastSyncedAt: byProv[p]?.last_synced_at ?? null,
        callbackUrl: callbackUrl(baseUrl, p),
      });
      return json(200, { providers: { youtube: info('youtube'), instagram: info('instagram') } });
    }
    if (parts[1] === 'connect' && parts[2] && method === 'POST') {
      const provider = parts[2] as SocialProvider;
      if (provider !== 'youtube' && provider !== 'instagram') throw new HttpError(404, 'Unknown provider');
      if (!isProviderConfigured(provider)) {
        const needed = provider === 'youtube' ? 'GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET' : 'META_APP_ID & META_APP_SECRET';
        throw new HttpError(400, `${provider === 'youtube' ? 'YouTube' : 'Instagram'} sync is not configured on the server yet (add ${needed} in Vercel).`);
      }
      return json(200, { url: buildOAuthUrl(provider, uid, baseUrl) });
    }
    if (parts[1] === 'sync' && method === 'POST') {
      const provider = req.body?.provider as SocialProvider | undefined;
      if (provider && provider !== 'youtube' && provider !== 'instagram') throw new HttpError(400, 'Unknown provider');
      const result = await syncSocialMetrics(db, uid, provider);
      return json(200, { ok: true, ...result });
    }
    if (parts[1] && !parts[2] && method === 'DELETE') {
      const provider = parts[1] as SocialProvider;
      if (provider !== 'youtube' && provider !== 'instagram') throw new HttpError(404, 'Unknown provider');
      await db.query('delete from social_connections where user_id = $1 and provider = $2', [uid, provider]);
      return json(200, { ok: true });
    }
  }

  if (parts[0] === 'demo') {
    if (parts[1] === 'load' && method === 'POST') {
      const counts = await db.query<{ g: number; t: number; c: number; s: number; r: number }>(
        `select
          (select count(*)::int from goals where user_id = $1) as g,
          (select count(*)::int from tasks where user_id = $1) as t,
          (select count(*)::int from calendar_events where user_id = $1) as c,
          (select count(*)::int from savings_transactions where user_id = $1) as s,
          (select count(*)::int from revenue_entries where user_id = $1) as r`,
        [uid],
      );
      const c = counts[0];
      if (c && (c.g > 0 || c.t > 0 || c.c > 0 || c.s > 0 || c.r > 0)) {
        throw new HttpError(400, 'Demo data can only be loaded when goals, tasks, calendar, and finance are empty.');
      }

      const qRows = await db.query<{ id: string; quarter: number }>(
        'select id, quarter from quarters where user_id = $1 order by quarter asc',
        [uid],
      );
      const qMap = new Map(qRows.map((r) => [Number(r.quarter), r.id]));
      const accRows = await db.query<{ id: string }>('select id from financial_accounts where user_id = $1 limit 1', [uid]);

      const queries: Query[] = [];
      const addDays = (base: Date, days: number) => {
        const d = new Date(base);
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().slice(0, 10);
      };
      const now = new Date();
      const d0 = addDays(now, 0);
      const d1 = addDays(now, 1);
      const d2 = addDays(now, 2);

      let q1 = qMap.get(1);
      if (!q1) {
        q1 = randomUUID();
        queries.push({
          text: `insert into quarters (id, user_id, year, quarter, title, focus, start_date, end_date) values ($1, $2, 2027, 1, 'Q1 · January–March', 'Foundation', '2027-01-01', '2027-03-31')`,
          params: [q1, uid],
        });
      }
      const q2 = qMap.get(2) ?? q1;
      const q3 = qMap.get(3) ?? q1;

      let accId = accRows[0]?.id;
      if (!accId) {
        accId = randomUUID();
        queries.push({
          text: `insert into financial_accounts (id, user_id, name, kind) values ($1, $2, 'Primary account', 'savings')`,
          params: [accId, uid],
        });
      }

      const g1 = randomUUID();
      const g2 = randomUUID();
      const g3 = randomUUID();

      queries.push(
        {
          text: `insert into goals (id, user_id, title, description, category, start_date, target_date, priority, status, progress_mode, progress, is_main, is_demo)
                 values ($1, $2, 'Launch & grow core product', 'Build steady recurring revenue and onboard early clients.', 'business', '2027-01-01', '2027-12-31', 'high', 'active', 'milestones', 0, true, true)`,
          params: [g1, uid],
        },
        {
          text: `insert into goals (id, user_id, title, description, category, start_date, target_date, priority, status, progress_mode, progress, is_main, is_demo)
                 values ($1, $2, 'Stay consistent with fitness', 'Train 3x a week and hit daily movement targets.', 'fitness', '2027-01-01', '2027-12-31', 'medium', 'active', 'milestones', 0, false, true)`,
          params: [g2, uid],
        },
        {
          text: `insert into goals (id, user_id, title, description, category, start_date, target_date, priority, status, progress_mode, progress, is_main, is_demo)
                 values ($1, $2, 'Build 6-month emergency reserve', 'Automate monthly transfers and track cash flow.', 'finance', '2027-01-01', '2027-12-31', 'high', 'active', 'milestones', 0, false, true)`,
          params: [g3, uid],
        },
        {
          text: `insert into goal_milestones (id, user_id, goal_id, quarter_id, title, due_date, done, sort, is_demo)
                 values ($1, $2, $3, $4, 'Close first 5 paying clients', $5, false, 1, true)`,
          params: [randomUUID(), uid, g1, q1, '2027-03-31'],
        },
        {
          text: `insert into goal_milestones (id, user_id, goal_id, quarter_id, title, due_date, done, sort, is_demo)
                 values ($1, $2, $3, $4, 'Complete 36 strength & cardio sessions', $5, false, 1, true)`,
          params: [randomUUID(), uid, g2, q2, '2027-06-30'],
        },
        {
          text: `insert into goal_milestones (id, user_id, goal_id, quarter_id, title, due_date, done, sort, is_demo)
                 values ($1, $2, $3, $4, 'Reach 50% of reserve target', $5, false, 1, true)`,
          params: [randomUUID(), uid, g3, q3, '2027-09-30'],
        },
      );

      const demoTasks = [
        { title: 'Review weekly priorities & top 3 outcomes', cat: 'personal', prio: 'high', date: d0, goal: g1 },
        { title: 'Send 5 client follow-up messages', cat: 'business', prio: 'high', date: d0, goal: g1 },
        { title: '45-minute strength & mobility workout', cat: 'fitness', prio: 'medium', date: d1, goal: g2 },
        { title: 'Review monthly budget & savings transfer', cat: 'finance', prio: 'medium', date: d1, goal: g3 },
        { title: 'Draft product update & customer notes', cat: 'business', prio: 'medium', date: d2, goal: g1 },
        { title: 'Evening walk & weekly reflection', cat: 'personal', prio: 'low', date: d2, goal: null },
      ];
      for (const tk of demoTasks) {
        queries.push({
          text: `insert into tasks (id, user_id, goal_id, title, category, priority, status, due_date, is_demo)
                 values ($1, $2, $3, $4, $5, $6, 'not_started', $7::date, true)`,
          params: [randomUUID(), uid, tk.goal, tk.title, tk.cat, tk.prio, tk.date],
        });
      }

      queries.push({
        text: `insert into habits (id, user_id, name, icon, category, target_days, start_date, archived, is_demo)
               values ($1, $2, 'Daily deep work block (60m)', '🎯', 'business', '[1,2,3,4,5]'::jsonb, $3::date, false, true)`,
        params: [randomUUID(), uid, d0],
      });

      const txItems = [
        { type: 'deposit', amount: 250000, date: d0, note: 'Client retainer (Demo)' },
        { type: 'deposit', amount: 120000, date: d1, note: 'Consulting session (Demo)' },
        { type: 'withdrawal', amount: 45000, date: d0, note: 'Software & tools (Demo)' },
        { type: 'withdrawal', amount: 28000, date: d2, note: 'Groceries & essentials (Demo)' },
      ];
      for (const tx of txItems) {
        queries.push({
          text: `insert into savings_transactions (id, user_id, account_id, tx_date, type, amount, note, is_demo)
                 values ($1, $2, $3, $4::date, $5, $6, $7, true)`,
          params: [randomUUID(), uid, accId, tx.date, tx.type, tx.amount, tx.note],
        });
      }

      await db.batch(queries);
      return json(200, { ok: true });
    }

    if (parts[1] === 'clear' && method === 'POST') {
      await db.batch([
        { text: 'delete from tasks where user_id = $1 and is_demo = true', params: [uid] },
        { text: 'delete from goal_milestones where user_id = $1 and is_demo = true', params: [uid] },
        { text: 'delete from goals where user_id = $1 and is_demo = true', params: [uid] },
        { text: 'delete from habits where user_id = $1 and is_demo = true', params: [uid] },
        { text: 'delete from savings_transactions where user_id = $1 and is_demo = true', params: [uid] },
      ]);
      return json(200, { ok: true });
    }
  }

  if (parts[0] === 'goals' && parts[1] === 'ai-plan' && method === 'POST') {
    checkRateLimit(`ai_plan:${uid}`, 20, 60 * 60_000);
    const { title, description, milestones, weeks, daysPerWeek, dailyFocus } = req.body ?? {};
    if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'Goal title is required');

    const safeWeeks = Math.max(1, Math.min(12, Number(weeks) || 4));
    const safeDays = Math.max(1, Math.min(7, Number(daysPerWeek) || 5));

    const apiKey = process.env.AI_GATEWAY_API_KEY || process.env.OPENAI_API_KEY || process.env.NEON_AI_GATEWAY_TOKEN;
    if (!apiKey) {
      return json(200, { ok: false, configured: false, error: 'Add AI_GATEWAY_API_KEY or OPENAI_API_KEY in Vercel to enable AI step generation.' });
    }

    const baseUrl = process.env.AI_GATEWAY_API_KEY
      ? 'https://ai-gateway.vercel.sh/v1'
      : process.env.OPENAI_API_KEY
        ? 'https://api.openai.com/v1'
        : (process.env.NEON_AI_GATEWAY_BASE_URL || 'https://ai-gateway.vercel.sh/v1').replace(/\/$/, '');
    const model = process.env.AI_MODEL || (process.env.AI_GATEWAY_API_KEY ? 'openai/gpt-4o-mini' : 'gpt-4o-mini');

    const prompt = [
      `Break down this annual goal into ${safeWeeks} weekly milestones and ${safeWeeks * safeDays} concrete daily tasks.`,
      `Goal: ${title.trim()}`,
      description ? `Description: ${String(description).slice(0, 300)}` : '',
      Array.isArray(milestones) && milestones.length > 0 ? `Existing milestones: ${milestones.slice(0, 8).join('; ')}` : '',
      dailyFocus ? `User focus note: ${String(dailyFocus).slice(0, 200)}` : '',
      `Return ONLY valid JSON with this exact shape: {"weekly": ["Week 1: ...", ...], "daily": ["Actionable task 1", ...]} where weekly has ${safeWeeks} items and daily has ${safeWeeks * safeDays} short, specific, actionable items.`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.5,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: 'You are a concise productivity planner. Reply only with valid JSON.' },
            { role: 'user', content: prompt },
          ],
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return json(200, { ok: false, configured: true, error: data?.error?.message || `AI request failed (${resp.status})` });
      }
      const raw = data?.choices?.[0]?.message?.content ?? '{}';
      const parsed = JSON.parse(raw);
      const weekly = Array.isArray(parsed.weekly) ? parsed.weekly.map((s: unknown) => String(s).trim()).filter(Boolean) : [];
      const daily = Array.isArray(parsed.daily) ? parsed.daily.map((s: unknown) => String(s).trim()).filter(Boolean) : [];
      return json(200, { ok: true, configured: true, weekly, daily });
    } catch (err: any) {
      return json(200, { ok: false, configured: true, error: err?.message || 'Could not parse AI response' });
    }
  }

  if (parts[0] === 'track' && method === 'POST') {
    const eventName = typeof req.body?.event === 'string' ? req.body.event.slice(0, 64) : 'page_view';
    const path = typeof req.body?.path === 'string' ? req.body.path.slice(0, 120) : null;
    await db.batch([
      {
        text: 'insert into analytics_events (user_id, event_name, path) values ($1, $2, $3)',
        params: [uid, eventName, path],
      },
      {
        text: 'update users set last_seen_at = now() where id = $1',
        params: [uid],
      },
    ]);
    return json(200, { ok: true });
  }

  if (parts[0] === 'admin' && parts[1] === 'overview' && method === 'GET') {
    if (!isAdminEmail(user.email)) {
      throw new HttpError(403, 'Admin access required. Set ADMIN_EMAIL in Vercel environment variables.');
    }
    const userRows = await db.query<any>(`
      select
        u.id,
        u.name,
        u.email,
        u.created_at,
        u.last_login_at,
        u.last_seen_at,
        coalesce(u.login_count, 0)::int as login_count,
        (select count(*)::int from goals g where g.user_id = u.id and g.is_demo = false) as goals_count,
        (select count(*)::int from tasks t where t.user_id = u.id and t.is_demo = false) as tasks_count,
        (select count(*)::int from tasks t where t.user_id = u.id and t.status = 'completed' and t.is_demo = false) as completed_tasks,
        (select count(*)::int from habit_logs h where h.user_id = u.id) as habit_logs_count,
        (select e.path from analytics_events e where e.user_id = u.id and e.event_name = 'page_view' order by e.created_at desc limit 1) as last_path
      from users u
      order by coalesce(u.last_seen_at, u.last_login_at, u.created_at) desc
    `);

    const screenViews = await db.query<{ path: string; views: number; users: number }>(`
      select
        coalesce(path, '/') as path,
        count(*)::int as views,
        count(distinct user_id)::int as users
      from analytics_events
      where event_name = 'page_view' and created_at >= now() - interval '30 days'
      group by coalesce(path, '/')
      order by views desc
      limit 12
    `);

    const nowMs = Date.now();
    const dayMs = 86_400_000;
    const enriched = userRows.map((r) => {
      const createdAtMs = r.created_at ? new Date(r.created_at).getTime() : nowMs;
      const lastSeenMs = r.last_seen_at ? new Date(r.last_seen_at).getTime() : (r.last_login_at ? new Date(r.last_login_at).getTime() : createdAtMs);
      const daysSinceSeen = (nowMs - lastSeenMs) / dayMs;
      const activityStatus = daysSinceSeen <= 7 ? 'active' : daysSinceSeen <= 30 ? 'cooling' : 'inactive';
      const isNew7d = (nowMs - createdAtMs) / dayMs <= 7;
      const returnedLater = lastSeenMs - createdAtMs >= dayMs || Number(r.login_count ?? 0) > 1;
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        created_at: r.created_at,
        last_login_at: r.last_login_at,
        last_seen_at: r.last_seen_at,
        login_count: Number(r.login_count ?? 0),
        goals_count: Number(r.goals_count ?? 0),
        tasks_count: Number(r.tasks_count ?? 0),
        completed_count: Number(r.completed_tasks ?? 0) + Number(r.habit_logs_count ?? 0),
        last_path: r.last_path ?? null,
        activity_status: activityStatus as 'active' | 'cooling' | 'inactive',
        is_new_7d: isNew7d,
        returned_later: returnedLater,
      };
    });

    const totalUsers = enriched.length;
    const newSignups7d = enriched.filter((u) => u.is_new_7d).length;
    const newLogins7d = enriched.filter((u) => u.last_login_at && (nowMs - new Date(u.last_login_at).getTime()) / dayMs <= 7).length;
    const activeUsers = enriched.filter((u) => u.activity_status === 'active').length;
    const coolingUsers = enriched.filter((u) => u.activity_status === 'cooling').length;
    const inactiveUsers = enriched.filter((u) => u.activity_status === 'inactive').length;

    const funnel = [
      { stage: 'Signed up', count: totalUsers },
      { stage: 'Created a goal', count: enriched.filter((u) => u.goals_count > 0).length },
      { stage: 'Created a task', count: enriched.filter((u) => u.tasks_count > 0).length },
      { stage: 'Completed a task or habit', count: enriched.filter((u) => u.completed_count > 0).length },
      { stage: 'Returned on another day', count: enriched.filter((u) => u.returned_later).length },
    ];

    const dropOffMap = new Map<string, number>();
    for (const u of enriched) {
      if (u.activity_status !== 'active' || u.goals_count === 0) {
        const key = u.last_path || 'No page recorded';
        dropOffMap.set(key, (dropOffMap.get(key) ?? 0) + 1);
      }
    }
    const dropOffScreens = [...dropOffMap.entries()]
      .map(([path, count]) => ({ path, count }))
      .sort((a, b) => b.count - a.count);

    return json(200, {
      summary: { totalUsers, newSignups7d, newLogins7d, activeUsers, coolingUsers, inactiveUsers },
      funnel,
      dropOffScreens,
      screenViews,
      users: enriched,
    });
  }

  if (parts[0] === 'admin' && parts[1] === 'users' && parts[2] && method === 'DELETE') {
    if (!isAdminEmail(user.email)) {
      throw new HttpError(403, 'Admin access required.');
    }
    const targetId = parts[2];
    if (!UUID_RE.test(targetId)) throw new HttpError(400, 'Invalid user id');
    if (targetId === uid) throw new HttpError(400, 'You cannot remove your own admin account here.');
    const rows = await db.query<{ id: string }>('delete from users where id = $1 returning id', [targetId]);
    if (!rows[0]) throw new HttpError(404, 'User not found');
    return json(200, { ok: true });
  }

  if (parts[0] === 'profile') {
    if (method === 'PATCH') {
      const { name, settings } = req.body ?? {};
      if (name !== undefined && (typeof name !== 'string' || !name.trim())) throw new HttpError(400, 'Name cannot be empty');
      if (settings !== undefined && (typeof settings !== 'object' || Array.isArray(settings))) throw new HttpError(400, 'Invalid settings');
      const rows = await db.query<any>(
        `update users set name = coalesce($2, name), settings = coalesce($3::jsonb, settings), updated_at = now()
          where id = $1 returning id, email, name, settings`,
        [uid, name?.trim() ?? null, settings ? JSON.stringify(settings) : null],
      );
      return json(200, { user: publicUser(rows[0]) });
    }
    if (parts[1] === 'password' && method === 'POST') {
      const { current, next } = req.body ?? {};
      const row = (await db.query<any>('select password_hash, token_version from users where id = $1', [uid]))[0];
      if (typeof current !== 'string' || !(await verifyPassword(current, row.password_hash))) throw new HttpError(400, 'Current password is incorrect');
      if (typeof next !== 'string' || next.length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
      const nextVer = Number(row.token_version ?? 1) + 1;
      await db.query('update users set password_hash = $2, token_version = $3, updated_at = now() where id = $1', [uid, await hashPassword(next), nextVer]);
      return json(200, { ok: true }, { 'Set-Cookie': sessionCookie(signSession(uid, nextVer), req.secure) });
    }
    if (method === 'DELETE' && !parts[1]) {
      const { password } = req.body ?? {};
      const row = (await db.query<any>('select password_hash from users where id = $1', [uid]))[0];
      if (typeof password !== 'string' || !(await verifyPassword(password, row.password_hash))) throw new HttpError(400, 'Password is incorrect');
      await db.query('delete from users where id = $1', [uid]);
      return json(200, { ok: true }, { 'Set-Cookie': sessionCookie(null, req.secure) });
    }
  }

  if ((parts[0] === 'bootstrap' || parts[0] === 'export') && method === 'GET') {
    const sel = DATA_TABLES.map(
      (t) => `'${t}', (select coalesce(json_agg(row_to_json(x) order by x.created_at), '[]'::json) from "${t}" x where x.user_id = $1)`,
    ).join(',\n');
    const rows = await db.query<{ data: any }>(`select json_build_object(${sel}) as data`, [uid]);
    const data = parseJsonCol(rows[0].data);
    const payload = { user: publicUser(user), data, exportedAt: new Date().toISOString() };
    const headers: Record<string, string> = parts[0] === 'export'
      ? { 'Content-Disposition': `attachment; filename="2027-os-backup-${new Date().toISOString().slice(0, 10)}.json"` }
      : {};
    return json(200, payload, headers);
  }

  if (parts[0] === 'data' && parts[1]) {
    const table = assertTable(parts[1]);
    const meta = (await loadMeta(db))[table];
    if (!meta) throw new HttpError(500, `Table ${table} is missing`);
    const id = parts[2];
    if (method === 'POST' && !id) {
      const upsert = req.body?.__upsert === true;
      const rows = await db.query<{ row: any }>(withRow(buildInsert(table, meta, req.body, uid, upsert), table).text, withRow(buildInsert(table, meta, req.body, uid, upsert), table).params);
      return json(201, { row: parseJsonCol(rows[0]?.row) ?? null });
    }
    if (method === 'PATCH' && id) {
      const q = withRow(buildUpdate(table, meta, id, req.body, uid), table);
      const rows = await db.query<{ row: any }>(q.text, q.params);
      if (!rows[0]) throw new HttpError(404, 'Record not found');
      return json(200, { row: parseJsonCol(rows[0].row) });
    }
    if (method === 'DELETE' && id) {
      const q = buildDelete(table, id, uid);
      const rows = await db.query<{ id: string }>(`${q.text} returning id`, q.params);
      if (!rows[0]) throw new HttpError(404, 'Record not found');
      return json(200, { ok: true });
    }
  }

  if (parts[0] === 'batch' && method === 'POST') {
    const ops = req.body?.ops;
    if (!Array.isArray(ops) || ops.length === 0 || ops.length > 500) throw new HttpError(400, 'ops must be a non-empty array (max 500)');
    const allMeta = await loadMeta(db);
    const queries: Query[] = ops.map((op: any) => {
      const table = assertTable(String(op?.table));
      const meta = allMeta[table];
      switch (op.op) {
        case 'insert': return buildInsert(table, meta, op.data, uid, false);
        case 'upsert': return buildInsert(table, meta, op.data, uid, true);
        case 'update': return buildUpdate(table, meta, String(op.id), op.data, uid);
        case 'delete': return buildDelete(table, String(op.id), uid);
        default: throw new HttpError(400, `Unknown op: ${op?.op}`);
      }
    });
    await db.batch(queries);
    return json(200, { ok: true });
  }

  throw new HttpError(404, 'Not found');
}
