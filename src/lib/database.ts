import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const DB_PATH = path.join(process.cwd(), 'data', 'medha.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  const d = getDb();

  d.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL DEFAULT '',
      age INTEGER,
      gender TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      language TEXT DEFAULT 'hinglish',
      treatment_preference TEXT DEFAULT 'both',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      onboarding_complete INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS health_conditions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      condition_key TEXT NOT NULL,
      condition_label TEXT NOT NULL,
      condition_label_hi TEXT DEFAULT '',
      severity TEXT DEFAULT 'unknown',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chat_messages (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      image_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS routines (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      title_hi TEXT DEFAULT '',
      category TEXT DEFAULT 'general',
      time_slot TEXT DEFAULT 'morning',
      completed INTEGER DEFAULT 0,
      date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS digital_twins (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      snapshot_data TEXT NOT NULL DEFAULT '{}',
      predictions TEXT DEFAULT '{}',
      last_analysis TEXT DEFAULT '',
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS metric_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      metric TEXT NOT NULL,
      value REAL NOT NULL,
      logged_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      day TEXT NOT NULL,
      seconds INTEGER DEFAULT 0,
      logged_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_metrics_user ON metric_logs(user_id, metric);
    CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_logs(user_id, day);
    CREATE INDEX IF NOT EXISTS idx_conditions_user ON health_conditions(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_user ON chat_messages(user_id);
    CREATE INDEX IF NOT EXISTS idx_messages_session ON chat_messages(session_id);
    CREATE INDEX IF NOT EXISTS idx_routines_user_date ON routines(user_id, date);
    CREATE INDEX IF NOT EXISTS idx_twins_user ON digital_twins(user_id);
  `);

  // migration: remember which care-team agent wrote each AI message
  const cols = d.prepare(`PRAGMA table_info(chat_messages)`).all() as { name: string }[];
  if (!cols.some(c => c.name === 'agent')) {
    d.exec(`ALTER TABLE chat_messages ADD COLUMN agent TEXT DEFAULT ''`);
  }
}

// ─── Metric & Activity Logs ────────────────────────────

export function addMetricLog(data: { id?: string; user_id: string; metric: string; value: number; logged_at?: string }) {
  const d = getDb();
  const id = data.id || randomUUID();
  d.prepare(`
    INSERT OR REPLACE INTO metric_logs (id, user_id, metric, value, logged_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, data.user_id, data.metric, data.value, data.logged_at || new Date().toISOString());
  return id;
}

export function getMetricLogs(userId: string, limit = 500) {
  const d = getDb();
  return d.prepare('SELECT * FROM metric_logs WHERE user_id = ? ORDER BY logged_at ASC LIMIT ?').all(userId, limit) as any[];
}

export function deleteMetricLog(userId: string, id: string) {
  getDb().prepare('DELETE FROM metric_logs WHERE user_id = ? AND id = ?').run(userId, id);
}

export function setActivity(data: { user_id: string; kind: string; ref_id: string; day: string; seconds?: number; done: boolean }) {
  const d = getDb();
  d.prepare('DELETE FROM activity_logs WHERE user_id = ? AND kind = ? AND ref_id = ? AND day = ?')
    .run(data.user_id, data.kind, data.ref_id, data.day);
  if (data.done) {
    d.prepare(`
      INSERT INTO activity_logs (id, user_id, kind, ref_id, day, seconds)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), data.user_id, data.kind, data.ref_id, data.day, data.seconds || 0);
  }
}

export function getActivity(userId: string, sinceDay: string) {
  const d = getDb();
  return d.prepare('SELECT * FROM activity_logs WHERE user_id = ? AND day >= ? ORDER BY day ASC').all(userId, sinceDay) as any[];
}

export function upsertUser(data: {
  id?: string;
  name: string;
  age?: number;
  gender?: string;
  phone?: string;
  language?: string;
  treatment_preference?: string;
  onboarding_complete?: boolean | number;
}) {
  const d = getDb();
  const id = data.id || randomUUID();
  d.prepare(`
    INSERT INTO users (id, name, age, gender, phone, language, treatment_preference, onboarding_complete)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      age = excluded.age,
      gender = excluded.gender,
      phone = excluded.phone,
      language = excluded.language,
      treatment_preference = excluded.treatment_preference,
      onboarding_complete = excluded.onboarding_complete,
      updated_at = datetime('now')
  `).run(
    id,
    data.name,
    data.age || null,
    data.gender || '',
    data.phone || '',
    data.language || 'hinglish',
    data.treatment_preference || 'both',
    data.onboarding_complete ? 1 : 0
  );
  return getUser(id);
}

export function createUser(data: {
  name: string;
  age?: number;
  gender?: string;
  phone?: string;
  language?: string;
  treatment_preference?: string;
}) {
  const d = getDb();
  const id = randomUUID();
  d.prepare(`
    INSERT INTO users (id, name, age, gender, phone, language, treatment_preference)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.name,
    data.age || null,
    data.gender || '',
    data.phone || '',
    data.language || 'hinglish',
    data.treatment_preference || 'both'
  );
  return getUser(id);
}

export function getUser(id: string) {
  const d = getDb();
  return d.prepare('SELECT * FROM users WHERE id = ?').get(id) as any;
}

export function updateUser(id: string, data: Record<string, any>) {
  const d = getDb();
  const fields = Object.keys(data).map(k => `${k} = ?`).join(', ');
  const values = Object.values(data);
  d.prepare(`UPDATE users SET ${fields}, updated_at = datetime('now') WHERE id = ?`).run(...values, id);
  return getUser(id);
}

export function completeOnboarding(userId: string) {
  return updateUser(userId, { onboarding_complete: 1 });
}

// ─── Health Conditions ─────────────────────────────────

export function addCondition(userId: string, condition: {
  condition_key: string;
  condition_label: string;
  condition_label_hi?: string;
  severity?: string;
  notes?: string;
}) {
  const d = getDb();
  const id = randomUUID();
  d.prepare(`
    INSERT INTO health_conditions (id, user_id, condition_key, condition_label, condition_label_hi, severity, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    userId,
    condition.condition_key,
    condition.condition_label,
    condition.condition_label_hi || '',
    condition.severity || 'unknown',
    condition.notes || ''
  );
  return id;
}

export function getUserConditions(userId: string) {
  const d = getDb();
  return d.prepare('SELECT * FROM health_conditions WHERE user_id = ? ORDER BY created_at DESC').all(userId) as any[];
}

export function clearUserConditions(userId: string) {
  const d = getDb();
  d.prepare('DELETE FROM health_conditions WHERE user_id = ?').run(userId);
}

// ─── Chat Messages ─────────────────────────────────────

export function addChatMessage(data: {
  user_id: string;
  session_id: string;
  role: string;
  content: string;
  image_url?: string;
  agent?: string;
}) {
  const d = getDb();
  const id = randomUUID();
  d.prepare(`
    INSERT INTO chat_messages (id, user_id, session_id, role, content, image_url, agent)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.user_id, data.session_id, data.role, data.content, data.image_url || '', data.agent || '');
  return d.prepare('SELECT * FROM chat_messages WHERE id = ?').get(id) as any;
}

export function getChatHistory(userId: string, sessionId?: string, limit = 50) {
  const d = getDb();
  if (sessionId) {
    return d.prepare(
      'SELECT * FROM chat_messages WHERE user_id = ? AND session_id = ? ORDER BY created_at ASC LIMIT ?'
    ).all(userId, sessionId, limit) as any[];
  }
  return d.prepare(
    'SELECT * FROM chat_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT ?'
  ).all(userId, limit) as any[];
}

export function deleteChatSession(userId: string, sessionId: string) {
  const d = getDb();
  return d.prepare('DELETE FROM chat_messages WHERE user_id = ? AND session_id = ?').run(userId, sessionId).changes;
}

export function getChatSessions(userId: string) {
  const d = getDb();
  return d.prepare(`
    SELECT session_id, MIN(created_at) as started_at, MAX(created_at) as last_message,
           COUNT(*) as message_count
    FROM chat_messages WHERE user_id = ?
    GROUP BY session_id
    ORDER BY last_message DESC
  `).all(userId) as any[];
}

// ─── Routines ──────────────────────────────────────────

export function addRoutine(data: {
  user_id: string;
  title: string;
  title_hi?: string;
  category?: string;
  time_slot?: string;
  date: string;
}) {
  const d = getDb();
  const id = randomUUID();
  d.prepare(`
    INSERT INTO routines (id, user_id, title, title_hi, category, time_slot, date)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, data.user_id, data.title, data.title_hi || '', data.category || 'general', data.time_slot || 'morning', data.date);
  return id;
}

export function getRoutines(userId: string, date: string) {
  const d = getDb();
  return d.prepare('SELECT * FROM routines WHERE user_id = ? AND date = ? ORDER BY time_slot ASC').all(userId, date) as any[];
}

export function toggleRoutine(id: string) {
  const d = getDb();
  d.prepare('UPDATE routines SET completed = CASE WHEN completed = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
}

// ─── Digital Twin ──────────────────────────────────────

export function upsertDigitalTwin(userId: string, snapshot: any, predictions?: any, analysis?: string) {
  const d = getDb();
  const existing = d.prepare('SELECT id FROM digital_twins WHERE user_id = ?').get(userId) as any;
  if (existing) {
    d.prepare(`
      UPDATE digital_twins SET snapshot_data = ?, predictions = ?, last_analysis = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(JSON.stringify(snapshot), JSON.stringify(predictions || {}), analysis || '', userId);
  } else {
    const id = randomUUID();
    d.prepare(`
      INSERT INTO digital_twins (id, user_id, snapshot_data, predictions, last_analysis)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, userId, JSON.stringify(snapshot), JSON.stringify(predictions || {}), analysis || '');
  }
}

export function getDigitalTwin(userId: string) {
  const d = getDb();
  const row = d.prepare('SELECT * FROM digital_twins WHERE user_id = ?').get(userId) as any;
  if (!row) return null;
  return {
    ...row,
    snapshot_data: JSON.parse(row.snapshot_data),
    predictions: JSON.parse(row.predictions),
  };
}
