import { AsyncLocalStorage } from "node:async_hooks";
import postgres from "postgres";
import { COMPANY_SEED, type CompanySeed } from "./companySeed";

/**
 * Postgres data layer (Neon in production; a local embedded Postgres in development).
 *
 * Everything per-person is keyed by user_id. The current user is carried implicitly with
 * AsyncLocalStorage: API routes run inside `runAs(userId, …)` after checking the session,
 * and the worker does the same for each user it processes.
 */

const SCHEMA_VERSION = "6";
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject)
);
CREATE TABLE IF NOT EXISTS user_kv (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE TABLE IF NOT EXISTS system_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS companies (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  ats TEXT NOT NULL,
  board TEXT, workday_host TEXT, workday_tenant TEXT, workday_site TEXT, careers_url TEXT,
  enabled INT NOT NULL DEFAULT 1,
  limit_count INT, limit_window_days INT,
  require_confirmation INT NOT NULL DEFAULT 0,
  aliases TEXT,
  verified INT NOT NULL DEFAULT 0,
  last_fetched_at TIMESTAMPTZ, last_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS companies_user ON companies(user_id);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  location TEXT,
  url TEXT NOT NULL,
  ats TEXT,
  job_type TEXT,
  description TEXT,
  sponsorship TEXT,
  posted_at TIMESTAMPTZ,
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_url ON jobs(url);
CREATE TABLE IF NOT EXISTS user_jobs (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  company_id INT,
  status TEXT NOT NULL DEFAULT 'new',
  match_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);
CREATE INDEX IF NOT EXISTS user_jobs_status ON user_jobs(user_id, status);
CREATE INDEX IF NOT EXISTS user_jobs_job ON user_jobs(job_id);
CREATE INDEX IF NOT EXISTS jobs_discovered ON jobs(discovered_at);
CREATE TABLE IF NOT EXISTS applications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id TEXT NOT NULL,
  company_id INT,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL,
  resume_pdf TEXT, resume_tex TEXT, resume_json TEXT,
  ats_score INT, ats_report TEXT,
  answers TEXT, error TEXT, screenshot TEXT,
  attempts INT NOT NULL DEFAULT 0,
  approved INT NOT NULL DEFAULT 0,
  cover_letter TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  applied_at TIMESTAMPTZ,
  UNIQUE (user_id, job_id)
);
CREATE INDEX IF NOT EXISTS apps_user_status ON applications(user_id, status);
CREATE INDEX IF NOT EXISTS apps_job ON applications(job_id);
-- Answers to the form's open questions, written before you approve (Ask me first) and editable on the review page.
ALTER TABLE applications ADD COLUMN IF NOT EXISTS prepared_answers TEXT;
CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, link TEXT,
  application_id INT,
  read INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS logs (
  id SERIAL PRIMARY KEY,
  user_id INT,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS logs_user ON logs(user_id, id);
CREATE INDEX IF NOT EXISTS logs_created ON logs(created_at);
CREATE TABLE IF NOT EXISTS commands (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS files (
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  mime TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, path)
);
CREATE TABLE IF NOT EXISTS extension_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);
`;

type Sql = ReturnType<typeof postgres>;
const g = globalThis as unknown as { __sql?: Sql; __schema?: Promise<void> };

function client(): Sql {
  if (!g.__sql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set. See README → Setup.");
    // The embedded dev database (npm run db) handles one connection at a time, so share it politely.
    const embedded = /@(localhost|127\.0\.0\.1):5433\//.test(url);
    g.__sql = postgres(url, {
      max: process.env.VERCEL || embedded ? 1 : 5,
      idle_timeout: embedded ? 1 : 20,
      prepare: false, // works with connection poolers (Neon) and the local dev server
      onnotice: () => {},
      types: {
        // COUNT(*) and other int8 / numeric results come back as plain numbers.
        bigint: { to: 20, from: [20, 1700], serialize: (x: number) => String(x), parse: (x: string) => Number(x) },
      },
    });
  }
  return g.__sql;
}

async function ensureSchema() {
  if (!g.__schema) {
    g.__schema = (async () => {
      const sql = client();
      try {
        const r = await sql.unsafe("SELECT value FROM system_kv WHERE key = 'schema'");
        if (r[0]?.value === SCHEMA_VERSION) return;
      } catch {
        /* first run */
      }
      await sql.unsafe(SCHEMA);
      await sql.unsafe("INSERT INTO system_kv(key, value) VALUES('schema', $1) ON CONFLICT (key) DO UPDATE SET value = excluded.value", [SCHEMA_VERSION]);
    })().catch((e) => {
      g.__schema = undefined;
      throw e;
    });
  }
  return g.__schema;
}

/** Queries are written with `?` placeholders; they become $1, $2… for Postgres. */
function toPg(text: string) {
  let i = 0;
  return text.replace(/\?/g, () => `$${++i}`);
}
const norm = (params: unknown[]) => params.map((p) => (p === undefined ? null : p)) as never[];

export async function all<T = Record<string, unknown>>(text: string, ...params: unknown[]): Promise<T[]> {
  await ensureSchema();
  return (await client().unsafe(toPg(text), norm(params))) as unknown as T[];
}
export async function get<T = Record<string, unknown>>(text: string, ...params: unknown[]): Promise<T | undefined> {
  return (await all<T>(text, ...params))[0];
}
export async function run(text: string, ...params: unknown[]): Promise<{ count: number; rows: Record<string, unknown>[] }> {
  await ensureSchema();
  const r = await client().unsafe(toPg(text), norm(params));
  return { count: r.count, rows: r as unknown as Record<string, unknown>[] };
}

// ---------------------------------------------------------------- current user

const als = new AsyncLocalStorage<{ userId: number }>();

export function runAs<T>(userId: number, fn: () => Promise<T>): Promise<T> {
  return als.run({ userId }, fn);
}
export function uid(): number {
  const s = als.getStore();
  if (!s) throw new Error("No signed-in user for this operation.");
  return s.userId;
}
export const currentUid = () => als.getStore()?.userId ?? null;

// ---------------------------------------------------------------- key/value

export async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const r = await get<{ value: string }>("SELECT value FROM user_kv WHERE user_id = ? AND key = ?", uid(), key);
  if (!r) return fallback;
  try {
    return JSON.parse(r.value) as T;
  } catch {
    return fallback;
  }
}
export async function kvSet(key: string, value: unknown) {
  await run(
    "INSERT INTO user_kv(user_id, key, value) VALUES(?, ?, ?) ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value",
    uid(),
    key,
    JSON.stringify(value),
  );
}
export async function sysGet<T>(key: string, fallback: T): Promise<T> {
  const r = await get<{ value: string }>("SELECT value FROM system_kv WHERE key = ?", key);
  return r ? (JSON.parse(r.value) as T) : fallback;
}
export async function sysSet(key: string, value: unknown) {
  await run("INSERT INTO system_kv(key, value) VALUES(?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", key, JSON.stringify(value));
}

// ---------------------------------------------------------------- files (stored in the database)

export async function saveFile(path: string, data: Buffer | Uint8Array, mime: string) {
  await run(
    "INSERT INTO files(user_id, path, mime, data) VALUES(?, ?, ?, ?) ON CONFLICT (user_id, path) DO UPDATE SET mime = excluded.mime, data = excluded.data, created_at = now()",
    uid(),
    path,
    mime,
    Buffer.from(data),
  );
}
export async function readFile(path: string): Promise<{ data: Buffer; mime: string } | undefined> {
  return get<{ data: Buffer; mime: string }>("SELECT data, mime FROM files WHERE user_id = ? AND path = ?", uid(), path);
}

// ---------------------------------------------------------------- logging

export async function log(level: "info" | "warn" | "error", message: string) {
  // GitHub Actions logs are public when the repo is public, so users' activity (companies, errors with their
  // answers…) is only written to the database there. Everywhere else it's also printed for debugging.
  if (!process.env.GITHUB_ACTIONS) {
    const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}`;
    if (level === "error") console.error(line);
    else console.log(line);
  }
  try {
    await run("INSERT INTO logs(user_id, level, message) VALUES(?, ?, ?)", currentUid(), level, message.slice(0, 2000));
  } catch {
    /* logging must never throw */
  }
}

// ---------------------------------------------------------------- new users

export async function insertCompany(c: CompanySeed, enabled = true) {
  await run(
    `INSERT INTO companies(user_id, name, ats, board, workday_host, workday_tenant, workday_site, careers_url, enabled, limit_count, limit_window_days, require_confirmation, aliases, verified)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    uid(),
    c.name,
    c.ats,
    c.board ?? null,
    c.workday?.host ?? null,
    c.workday?.tenant ?? null,
    c.workday?.site ?? null,
    c.careersUrl ?? null,
    enabled && c.enabled !== false ? 1 : 0,
    c.limit?.count ?? null,
    c.limit?.windowDays ?? null,
    c.requireConfirmation ? 1 : 0,
    JSON.stringify(c.aliases ?? []),
    c.verified ? 1 : 0,
  );
}

/** Give a brand-new account the default company list. */
export async function seedCompaniesIfEmpty() {
  const n = await get<{ n: number }>("SELECT COUNT(*) AS n FROM companies WHERE user_id = ?", uid());
  if ((n?.n ?? 0) > 0) return;
  for (const c of COMPANY_SEED) await insertCompany(c);
}

/** Multi-row INSERT in chunks. `suffix` is e.g. "ON CONFLICT DO NOTHING RETURNING id". */
export async function insertMany(table: string, cols: string[], rows: unknown[][], suffix = "ON CONFLICT DO NOTHING"): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const values = chunk.map((r) => `(${r.map(() => "?").join(",")})`).join(",");
    const res = await run(`INSERT INTO ${table}(${cols.join(",")}) VALUES ${values} ${suffix}`, ...chunk.flat());
    out.push(...res.rows);
  }
  return out;
}
