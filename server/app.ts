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

function publicUser(u: any) {
  const settings = typeof u.settings === 'string' ? JSON.parse(u.settings) : u.settings;
  if (settings && typeof settings === 'object' && '__reset' in settings) {
    const { __reset: _, ...clean } = settings;
    return { id: u.id, email: u.email, name: u.name, settings: clean };
  }
  return { id: u.id, email: u.email, name: u.name, settings };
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
          text: 'insert into users (id, email, name, password_hash, settings) values ($1, $2, $3, $4, $5::jsonb)',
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
          text: 'insert into users (id, email, name, password_hash, settings) values ($1, $2, $3, $4, $5::jsonb)',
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
      await db.query('update users set password_hash = $2, token_version = $3, settings = $4::jsonb, updated_at = now() where id = $1', [
        u.id,
        newHash,
        nextVer,
        JSON.stringify(settings),
      ]);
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
