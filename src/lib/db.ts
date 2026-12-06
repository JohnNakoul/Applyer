import { DatabaseSync } from "node:sqlite";
import { DB_PATH } from "./paths";
import { COMPANY_SEED } from "./companySeed";

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  ats TEXT NOT NULL,              -- greenhouse | lever | ashby | workday | custom
  board TEXT,                     -- board token / company slug (greenhouse, lever, ashby)
  workday_host TEXT,              -- e.g. nvidia.wd5.myworkdayjobs.com
  workday_tenant TEXT,
  workday_site TEXT,
  careers_url TEXT,
  enabled INTEGER NOT NULL DEFAULT 1,
  limit_count INTEGER,            -- max applications per window (e.g. Google: 3)
  limit_window_days INTEGER,      -- window length (e.g. 30)
  require_confirmation INTEGER NOT NULL DEFAULT 0,
  aliases TEXT,                   -- JSON array of alternate names (for matching aggregator listings)
  verified INTEGER NOT NULL DEFAULT 0,
  last_fetched_at TEXT,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,            -- source:externalId
  source TEXT NOT NULL,           -- simplify-intern | simplify-newgrad | greenhouse | lever | ashby | workday
  company_id INTEGER,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  location TEXT,
  url TEXT NOT NULL,
  ats TEXT,
  job_type TEXT,                  -- intern | new_grad | other
  description TEXT,
  sponsorship TEXT,
  posted_at TEXT,
  discovered_at TEXT NOT NULL DEFAULT (datetime('now')),
  status TEXT NOT NULL DEFAULT 'new',   -- new | matched | ignored
  match_reason TEXT
);
CREATE INDEX IF NOT EXISTS jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS jobs_url ON jobs(url);

CREATE TABLE IF NOT EXISTS applications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id TEXT NOT NULL UNIQUE,
  company_id INTEGER,
  company_name TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL,
  -- awaiting_confirmation | queued | processing | applied | dry_run | ready_manual
  -- | manual_required | failed | declined | skipped
  resume_pdf TEXT,
  resume_tex TEXT,
  resume_json TEXT,
  ats_score INTEGER,
  ats_report TEXT,
  answers TEXT,
  error TEXT,
  screenshot TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  applied_at TEXT
);
CREATE INDEX IF NOT EXISTS apps_status ON applications(status);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,             -- confirm | manual | applied | failed | info
  title TEXT NOT NULL,
  body TEXT,
  link TEXT,
  application_id INTEGER,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,             -- run_cycle | process_application | verify_company
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

const g = globalThis as unknown as { __applyerDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__applyerDb) {
    const d = new DatabaseSync(DB_PATH);
    d.exec(SCHEMA);
    // Additive migrations for databases created by earlier versions.
    for (const sql of [
      "ALTER TABLE applications ADD COLUMN approved INTEGER NOT NULL DEFAULT 0",
      "ALTER TABLE applications ADD COLUMN cover_letter TEXT",
    ]) {
      try {
        d.exec(sql);
      } catch {
        /* column already exists */
      }
    }
    // Config fixes learned from live checks (Dec 2026).
    d.exec(`UPDATE companies SET ats = 'custom', workday_host = NULL, workday_tenant = NULL, workday_site = NULL,
              careers_url = 'https://careers.amd.com/careers-home/jobs', last_error = NULL WHERE name = 'AMD' AND ats = 'workday'`);
    d.exec("UPDATE companies SET verified = 1 WHERE name = 'NVIDIA' AND ats = 'workday'");
    g.__applyerDb = d;
    seedCompaniesIfEmpty(d);
  }
  return g.__applyerDb;
}

function seedCompaniesIfEmpty(d: DatabaseSync) {
  const n = d.prepare("SELECT COUNT(*) AS n FROM companies").get() as { n: number };
  if (n.n > 0) return;
  const ins = d.prepare(
    `INSERT INTO companies(name, ats, board, workday_host, workday_tenant, workday_site, careers_url,
       enabled, limit_count, limit_window_days, require_confirmation, aliases, verified)
     VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  );
  for (const c of COMPANY_SEED) {
    ins.run(
      c.name,
      c.ats,
      c.board ?? null,
      c.workday?.host ?? null,
      c.workday?.tenant ?? null,
      c.workday?.site ?? null,
      c.careersUrl ?? null,
      c.enabled === false ? 0 : 1,
      c.limit?.count ?? null,
      c.limit?.windowDays ?? null,
      c.requireConfirmation ? 1 : 0,
      JSON.stringify(c.aliases ?? []),
      c.verified ? 1 : 0,
    );
  }
}

type Row = Record<string, unknown>;

export function all<T = Row>(sql: string, ...params: unknown[]): T[] {
  return db().prepare(sql).all(...(params as never[])) as T[];
}
export function get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
  return db().prepare(sql).get(...(params as never[])) as T | undefined;
}
export function run(sql: string, ...params: unknown[]) {
  return db().prepare(sql).run(...(params as never[]));
}

export function kvGet<T>(key: string, fallback: T): T {
  const r = get<{ value: string }>("SELECT value FROM kv WHERE key = ?", key);
  if (!r) return fallback;
  try {
    return JSON.parse(r.value) as T;
  } catch {
    return fallback;
  }
}
export function kvSet(key: string, value: unknown) {
  run(
    "INSERT INTO kv(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    JSON.stringify(value),
  );
}

export function log(level: "info" | "warn" | "error", message: string) {
  try {
    run("INSERT INTO logs(level, message) VALUES(?, ?)", level, message.slice(0, 2000));
    run("DELETE FROM logs WHERE id < (SELECT MAX(id) - 2000 FROM logs)");
  } catch {
    /* logging must never throw */
  }
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}`;
  if (level === "error") console.error(line);
  else console.log(line);
}
