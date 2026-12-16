import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { DATA_DIR, BACKUP_DIR, DEFAULT_SETTINGS } from './config.js';

const DB_PATH = path.join(DATA_DIR, 'fada-hq.db');
export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, title_en TEXT, dept TEXT, importance INTEGER DEFAULT 3, phase INTEGER DEFAULT 1,
  enabled INTEGER DEFAULT 1, model TEXT, effort TEXT, role TEXT, tools TEXT, extra TEXT DEFAULT '', custom INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT, agent_id TEXT NOT NULL, title TEXT NOT NULL, input TEXT, status TEXT DEFAULT 'queued',
  parent_id INTEGER, created_by TEXT DEFAULT 'ceo', priority INTEGER DEFAULT 5, result TEXT, error TEXT, attachments TEXT,
  thread TEXT, attempts INTEGER DEFAULT 0, cost REAL DEFAULT 0, not_before TEXT,
  created_at TEXT DEFAULT (datetime('now')), started_at TEXT, finished_at TEXT
);
CREATE INDEX IF NOT EXISTS tasks_status ON tasks(status, priority, id);
CREATE TABLE IF NOT EXISTS steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL, kind TEXT, name TEXT, text TEXT, data TEXT,
  ts TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS steps_task ON steps(task_id);
CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, agent_id TEXT, task_id INTEGER, title TEXT, summary TEXT,
  payload TEXT, preview TEXT, status TEXT DEFAULT 'pending', review_note TEXT, ceo_note TEXT, result TEXT,
  created_at TEXT DEFAULT (datetime('now')), decided_at TEXT
);
CREATE INDEX IF NOT EXISTS approvals_status ON approvals(status, id);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT DEFAULT (datetime('now')), agent_id TEXT, type TEXT, text TEXT, ref TEXT
);
CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT DEFAULT (datetime('now')), agent_id TEXT, task_id INTEGER, model TEXT,
  input_tokens INTEGER, output_tokens INTEGER, cache_read INTEGER, cache_write INTEGER, web_searches INTEGER, cost REAL
);
CREATE TABLE IF NOT EXISTS push_subs (endpoint TEXT PRIMARY KEY, sub TEXT NOT NULL, ua TEXT, created_at TEXT DEFAULT (datetime('now')));
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, created_at TEXT DEFAULT (datetime('now')), expires_at TEXT, ua TEXT, ip TEXT);
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, topic TEXT, text TEXT NOT NULL, created_by TEXT, created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS chat (
  id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, peer TEXT DEFAULT '', role TEXT NOT NULL, text TEXT,
  attachments TEXT, agent_id TEXT, meta TEXT, ts TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS chat_peer ON chat(channel, peer, id);
CREATE TABLE IF NOT EXISTS contacts (
  channel TEXT NOT NULL, peer TEXT NOT NULL, name TEXT, tags TEXT DEFAULT '', notes TEXT DEFAULT '', last_in TEXT, last_out TEXT,
  takeover INTEGER DEFAULT 0, unread INTEGER DEFAULT 0, PRIMARY KEY(channel, peer)
);
CREATE TABLE IF NOT EXISTS content (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, platforms TEXT, caption TEXT, media TEXT, scheduled_at TEXT,
  status TEXT DEFAULT 'draft', approval_id INTEGER, created_by TEXT, result TEXT, created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS files (
  id TEXT PRIMARY KEY, name TEXT, path TEXT NOT NULL, mime TEXT, size INTEGER, kind TEXT, origin TEXT, note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT DEFAULT (datetime('now')), kind TEXT NOT NULL, amount REAL NOT NULL,
  category TEXT, note TEXT, ref TEXT UNIQUE
);
CREATE TABLE IF NOT EXISTS inventory (
  sku TEXT PRIMARY KEY, name TEXT, qty INTEGER DEFAULT 0, low_at INTEGER DEFAULT 2, note TEXT, updated_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS prices (id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT DEFAULT (datetime('now')), metal TEXT, karat TEXT, egp_per_gram REAL, source TEXT);
CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS orders_seen (id TEXT PRIMARY KEY, status TEXT, seen_at TEXT DEFAULT (datetime('now')));
`);

/* ── tiny helpers ── */
export const all = (sql, ...p) => db.prepare(sql).all(...p);
export const get = (sql, ...p) => db.prepare(sql).get(...p);
export const run = (sql, ...p) => db.prepare(sql).run(...p);
export const j = (s, d = null) => { if (s == null || s === '') return d; try { return JSON.parse(s); } catch { return d; } };

export function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/* ── settings: deep-merged over defaults ── */
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
function merge(base, over) {
  if (!isObj(base) || !isObj(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const k of Object.keys(over)) out[k] = merge(base[k], over[k]);
  return out;
}
let cache = null;
export function settings() {
  if (cache) return cache;
  const row = get(`SELECT value FROM settings WHERE key='main'`);
  cache = merge(DEFAULT_SETTINGS, j(row?.value, {}));
  return cache;
}
export function saveSettings(patch) {
  const row = get(`SELECT value FROM settings WHERE key='main'`);
  const next = merge(j(row?.value, {}), patch);
  run(`INSERT INTO settings(key,value) VALUES('main',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value`, JSON.stringify(next));
  cache = null;
  return settings();
}

export const kvGet = (k, d = null) => j(get('SELECT value FROM kv WHERE key=?', k)?.value, d);
export const kvSet = (k, v) => run('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, JSON.stringify(v));

/* ── activity feed ── */
const listeners = new Set();
export const onEvent = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export function logEvent(agent_id, type, text, ref = null) {
  const r = run('INSERT INTO events(agent_id,type,text,ref) VALUES(?,?,?,?)', agent_id, type, String(text).slice(0, 2000), ref == null ? null : String(ref));
  const ev = { id: Number(r.lastInsertRowid), ts: new Date().toISOString(), agent_id, type, text, ref };
  for (const fn of listeners) { try { fn(ev); } catch {} }
  return ev;
}

/* ── daily backup, keeps 14 ── */
export function backup() {
  const day = new Date().toISOString().slice(0, 10);
  const dest = path.join(BACKUP_DIR, `fada-hq-${day}.db`);
  if (fs.existsSync(dest)) return dest;
  db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
  const old = fs.readdirSync(BACKUP_DIR).filter(f => f.endsWith('.db')).sort();
  while (old.length > 14) fs.rmSync(path.join(BACKUP_DIR, old.shift()));
  return dest;
}
