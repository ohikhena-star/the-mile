import { SCHEMA_SQL, SCHEMA_VERSION } from './schema.js';

export interface Query {
  text: string;
  params: unknown[];
}

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs all queries atomically in one transaction. */
  batch(queries: Query[]): Promise<void>;
  kind: 'neon' | 'pglite';
}

let dbPromise: Promise<Db> | null = null;

async function createNeon(url: string): Promise<Db> {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(url);
  return {
    kind: 'neon',
    async query<T>(text: string, params: unknown[] = []) {
      return (await sql.query(text, params as any[])) as T[];
    },
    async batch(queries) {
      if (!queries.length) return;
      await sql.transaction(queries.map((q) => sql.query(q.text, q.params as any[])));
    },
  };
}

async function createPg(url: string): Promise<Db> {
  const { Pool } = await import('pg');
  const isLocal = url.includes('localhost') || url.includes('127.0.0.1');
  const cleanUrl = url.replace(/([?&])sslmode=[^&]*(&?)/gi, (_, p1, p2) => (p2 ? p1 : '')).replace(/[?&]$/, '');
  const pool = new Pool({
    connectionString: cleanUrl,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
  return {
    kind: 'neon',
    async query<T>(text: string, params: unknown[] = []) {
      const res = await pool.query(text, params as any[]);
      return res.rows as T[];
    },
    async batch(queries) {
      if (!queries.length) return;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (const q of queries) await client.query(q.text, q.params as any[]);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
  };
}

async function createPglite(): Promise<Db> {
  // Embedded Postgres for local development only (no DATABASE_URL set).
  const { PGlite } = await import('@electric-sql/pglite');
  const { mkdirSync } = await import('node:fs');
  const dir = process.env.PGLITE_DIR || './.data/pglite';
  if (dir !== 'memory') mkdirSync(dir, { recursive: true });
  const pg = dir === 'memory' ? new PGlite() : new PGlite(dir);
  await pg.waitReady;
  return {
    kind: 'pglite',
    async query<T>(text: string, params: unknown[] = []) {
      const res = await pg.query(text, params as any[]);
      return res.rows as T[];
    },
    async batch(queries) {
      await pg.transaction(async (tx) => {
        for (const q of queries) await tx.query(q.text, q.params as any[]);
      });
    },
  };
}

async function ensureSchema(db: Db) {
  try {
    const rows = await db.query<{ version: number }>('select version from schema_meta where id = 1');
    if (rows[0]?.version >= SCHEMA_VERSION) return;
  } catch {
    /* table missing -> fresh database */
  }
  const statements = SCHEMA_SQL.split(/;\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text) => ({ text, params: [] as unknown[] }));
  statements.push({
    text: 'alter table users add column if not exists token_version int not null default 1',
    params: [],
  });
  statements.push({
    text: 'insert into schema_meta (id, version) values (1, $1) on conflict (id) do update set version = excluded.version, applied_at = now()',
    params: [SCHEMA_VERSION],
  });
  await db.batch(statements);
}

export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_URL_NON_POOLING;
      if (!url && (process.env.VERCEL || process.env.NODE_ENV === 'production')) {
        throw new Error('DATABASE_URL is not configured.');
      }
      const db = url
        ? url.includes('neon.tech')
          ? await createNeon(url)
          : await createPg(url)
        : await createPglite();
      await ensureSchema(db);
      return db;
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

/** For tests: inject a database instance. */
export function setDbForTests(db: Promise<Db> | null) {
  dbPromise = db;
}

export { ensureSchema };
