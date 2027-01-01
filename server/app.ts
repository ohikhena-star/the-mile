import { randomUUID } from 'node:crypto';
import { getDb, type Db, type Query } from './db.js';
import { DATA_TABLES, type DataTable } from './schema.js';
import { hashPassword, parseCookies, SESSION_COOKIE, sessionCookie, signSession, verifyPassword, verifySession } from './auth.js';
import { buildPublicSeed, buildSeed, defaultSettings } from './seed.js';
import { isSmtpConfigured, sendOtpEmail } from './email.js';

export interface ApiRequest {
  method: string;
  path: string; // e.g. "/auth/login" (without /api prefix)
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

function buildInsert(table: DataTable, meta: TableMeta, data: Record<string, unknown>, userId: string, upsert: boolean): Query {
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

function buildUpdate(table: DataTable, meta: TableMeta, id: string, data: Record<string, unknown>, userId: string): Query {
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
  const uid = verifySession(parseCookies(req.headers.cookie)[SESSION_COOKIE]);
  if (!uid || !UUID_RE.test(uid)) return null;
  const rows = await db.query<any>('select id, email, name, settings from users where id = $1', [uid]);
  return rows[0] ?? null;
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
      const user = (await db.query<any>('select id, email, name, settings from users where id = $1', [id]))[0];
      return json(200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(signSession(id), req.secure) });
    }
    if (action === 'register' && method === 'POST') {
      const { name, email, password } = req.body ?? {};
      if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'Name is required');
      if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'A valid email is required');
      if (typeof password !== 'string' || password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
      const normalizedEmail = email.toLowerCase().trim();
      const existing = await db.query<{ id: string }>('select id from users where email = $1', [normalizedEmail]);
      if (existing.length > 0) throw new HttpError(409, 'An account with this email already exists. Please sign in.');
      const id = randomUUID();
      const hash = await hashPassword(password);
      await db.batch([
        {
          text: 'insert into users (id, email, name, password_hash, settings) values ($1, $2, $3, $4, $5::jsonb)',
          params: [id, normalizedEmail, name.trim(), hash, JSON.stringify(defaultSettings(name.trim()))],
        },
        ...buildPublicSeed(id),
      ]);
      const user = (await db.query<any>('select id, email, name, settings from users where id = $1', [id]))[0];
      return json(200, { user: publicUser(user) }, { 'Set-Cookie': sessionCookie(signSession(id), req.secure) });
    }
    if (action === 'forgot-password' && method === 'POST') {
      const { email } = req.body ?? {};
      if (typeof email !== 'string' || !EMAIL_RE.test(email)) throw new HttpError(400, 'A valid email is required');
      const normalizedEmail = email.toLowerCase().trim();
      const rows = await db.query<any>('select id, name, settings from users where email = $1', [normalizedEmail]);
      if (!rows[0]) {
        await new Promise((r) => setTimeout(r, 300));
        throw new HttpError(404, 'No account found with that email');
      }
      const code = String(Math.floor(100000 + Math.random() * 900000));
      const codeHash = await hashPassword(code);
      const settings = parseJsonCol(rows[0].settings) ?? {};
      settings.__reset = { hash: codeHash, exp: Date.now() + 15 * 60 * 1000 };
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
      const rows = await db.query<any>('select * from users where email = $1', [normalizedEmail]);
      const u = rows[0];
      const settings = u ? parseJsonCol(u.settings) ?? {} : {};
      const reset = settings.__reset;
      if (!u || !reset || Date.now() > Number(reset.exp) || !(await verifyPassword(code.trim(), String(reset.hash)))) {
        await new Promise((r) => setTimeout(r, 300));
        throw new HttpError(400, 'Invalid or expired reset code');
      }
      delete settings.__reset;
      const newHash = await hashPassword(password);
      await db.query('update users set password_hash = $2, settings = $3::jsonb, updated_at = now() where id = $1', [
        u.id,
        newHash,
        JSON.stringify(settings),
      ]);
      return json(200, { user: publicUser({ ...u, settings }) }, { 'Set-Cookie': sessionCookie(signSession(u.id), req.secure) });
    }
    if (action === 'login' && method === 'POST') {
      const { email, password } = req.body ?? {};
      const rows = typeof email === 'string'
        ? await db.query<any>('select * from users where email = $1', [email.toLowerCase().trim()])
        : [];
      const ok = rows[0] && typeof password === 'string' && (await verifyPassword(password, rows[0].password_hash));
      if (!ok) {
        await new Promise((r) => setTimeout(r, 400));
        throw new HttpError(401, 'Incorrect email or password');
      }
      return json(200, { user: publicUser(rows[0]) }, { 'Set-Cookie': sessionCookie(signSession(rows[0].id), req.secure) });
    }
    if (action === 'logout' && method === 'POST') {
      return json(200, { ok: true }, { 'Set-Cookie': sessionCookie(null, req.secure) });
    }
    throw new HttpError(404, 'Not found');
  }

  // ---------------- everything below requires a session ----------------
  const user = await currentUser(db, req);
  if (!user) throw new HttpError(401, 'Not signed in');
  const uid: string = user.id;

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
      const row = (await db.query<any>('select password_hash from users where id = $1', [uid]))[0];
      if (typeof current !== 'string' || !(await verifyPassword(current, row.password_hash))) throw new HttpError(400, 'Current password is incorrect');
      if (typeof next !== 'string' || next.length < 8) throw new HttpError(400, 'New password must be at least 8 characters');
      await db.query('update users set password_hash = $2, updated_at = now() where id = $1', [uid, await hashPassword(next)]);
      return json(200, { ok: true });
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
