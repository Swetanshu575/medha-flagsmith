// ─── Extra tables: auth (phone OTP), modes, routine charts, profile history, sync log ──
import { randomUUID } from 'node:crypto';
import { getDb } from '../src/lib/database.ts';

let ready = false;

function addColumn(table: string, column: string, ddl: string) {
  const d = getDb();
  const cols = d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some(c => c.name === column)) d.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}

export function db() {
  const d = getDb();
  if (ready) return d;
  ready = true;
  addColumn('users', 'mode', "mode TEXT DEFAULT 'medical'");
  addColumn('users', 'prakriti', "prakriti TEXT DEFAULT ''");
  addColumn('users', 'medicines', "medicines TEXT DEFAULT '[]'");
  addColumn('chat_messages', 'mode', "mode TEXT DEFAULT 'medical'");
  d.exec(`
    CREATE TABLE IF NOT EXISTS otp_codes (
      phone TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      sent_count INTEGER NOT NULL DEFAULT 1,
      window_start INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_auth_user ON auth_sessions(user_id);
    CREATE TABLE IF NOT EXISTS routine_charts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      source TEXT NOT NULL,
      chart TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_charts_user ON routine_charts(user_id, created_at);
    CREATE TABLE IF NOT EXISTS profile_history (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      snapshot TEXT NOT NULL,
      changes TEXT NOT NULL DEFAULT '[]',
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_profile_hist ON profile_history(user_id, mode, created_at);
    CREATE TABLE IF NOT EXISTS sync_log (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      status TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT '',
      rows INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
  return d;
}

// ─── users / mode ────────────────────────────────────────
export type Mode = 'medical' | 'ayurveda';
export const asMode = (m: unknown): Mode => (m === 'ayurveda' ? 'ayurveda' : 'medical');

export function findUserByPhone(phone: string) {
  return db().prepare('SELECT * FROM users WHERE phone = ? ORDER BY created_at ASC LIMIT 1').get(phone) as any;
}

export function createUserWithPhone(phone: string) {
  const id = randomUUID();
  db().prepare("INSERT INTO users (id, name, phone, onboarding_complete) VALUES (?, '', ?, 0)").run(id, phone);
  return db().prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
}

export function setUserExtras(userId: string, extras: { mode?: Mode; prakriti?: string; medicines?: string[] }) {
  const d = db();
  if (extras.mode) d.prepare('UPDATE users SET mode = ? WHERE id = ?').run(extras.mode, userId);
  if (extras.prakriti !== undefined) d.prepare('UPDATE users SET prakriti = ? WHERE id = ?').run(extras.prakriti || '', userId);
  if (extras.medicines) d.prepare('UPDATE users SET medicines = ? WHERE id = ?').run(JSON.stringify(extras.medicines), userId);
}

export function setChatMode(userId: string, sessionId: string, mode: Mode) {
  db().prepare('UPDATE chat_messages SET mode = ? WHERE user_id = ? AND session_id = ?').run(mode, userId, sessionId);
}

// ─── routine charts ──────────────────────────────────────
export function saveRoutineChart(userId: string, mode: Mode, source: string, chart: { id: string }) {
  db().prepare('INSERT OR REPLACE INTO routine_charts (id, user_id, mode, source, chart) VALUES (?, ?, ?, ?, ?)')
    .run(chart.id, userId, mode, source, JSON.stringify(chart));
}

export function listRoutineCharts(userId: string, mode?: Mode, limit = 20) {
  const rows = (mode
    ? db().prepare('SELECT chart FROM routine_charts WHERE user_id = ? AND mode = ? ORDER BY created_at DESC LIMIT ?').all(userId, mode, limit)
    : db().prepare('SELECT chart FROM routine_charts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?').all(userId, limit)) as { chart: string }[];
  return rows.map(r => JSON.parse(r.chart));
}

// ─── profile history (one timeline per mode) ─────────────
export function addProfileSnapshot(userId: string, mode: Mode, snapshot: Record<string, unknown>) {
  const d = db();
  const last = d.prepare('SELECT snapshot FROM profile_history WHERE user_id = ? AND mode = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(userId, mode) as { snapshot: string } | undefined;
  const prev = last ? JSON.parse(last.snapshot) : {};
  const changes = Object.keys(snapshot).filter(k => JSON.stringify(prev[k]) !== JSON.stringify(snapshot[k]));
  if (last && !changes.length) return null;
  const id = randomUUID();
  d.prepare('INSERT INTO profile_history (id, user_id, mode, snapshot, changes) VALUES (?, ?, ?, ?, ?)')
    .run(id, userId, mode, JSON.stringify(snapshot), JSON.stringify(changes));
  return id;
}

export function getProfileHistory(userId: string, mode?: Mode, limit = 50) {
  const rows = (mode
    ? db().prepare('SELECT * FROM profile_history WHERE user_id = ? AND mode = ? ORDER BY created_at DESC, rowid DESC LIMIT ?').all(userId, mode, limit)
    : db().prepare('SELECT * FROM profile_history WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?').all(userId, limit)) as any[];
  return rows.map(r => ({ id: r.id, mode: r.mode, createdAt: r.created_at, snapshot: JSON.parse(r.snapshot), changes: JSON.parse(r.changes) }));
}

// ─── sync log ────────────────────────────────────────────
export function logSync(userId: string, status: 'ok' | 'error' | 'skipped', detail: string, rows = 0) {
  db().prepare('INSERT INTO sync_log (id, user_id, status, detail, rows) VALUES (?, ?, ?, ?, ?)').run(randomUUID(), userId, status, detail.slice(0, 500), rows);
}

export function lastSync(userId: string) {
  return db().prepare('SELECT status, detail, rows, created_at FROM sync_log WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').get(userId) as any;
}

// ─── raw reads for ETL / reports ─────────────────────────
export function allChatMessages(userId: string) {
  return db().prepare('SELECT * FROM chat_messages WHERE user_id = ? ORDER BY created_at ASC').all(userId) as any[];
}
