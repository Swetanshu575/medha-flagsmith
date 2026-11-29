// ─── Client state: persistence (localStorage) + server sync ────────────

import type { AgentId, AgentReply, PatientContext, SafetyResult, TriageLevel } from './agents';
import { describePrakriti, type PrakritiResult } from './remedies';
import {
  METRICS, dateKey, describeTarget,
  type DayLog, type GoalProgress, type HealthScore, type MetricLog, type PlanItem,
} from './carePlan';
import { MEDICINE_CLASSES } from './healing';
import { authHeaders, type Mode } from './auth';
import type { ToolOutcome } from '../../server/tools';

export type ToolUi = NonNullable<ToolOutcome['ui']>;

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  gender: string;
  phone: string;
  language: string;
  treatment_preference: string;
  conditions: string[];
  onboarding_complete: boolean;
  prakriti?: PrakritiResult | null;
  /** ISO date the profile was created on this device */
  joinedAt?: string;
  /** medicine classes the patient takes (see MEDICINE_CLASSES), for herb-interaction checks */
  medicines?: string[];
  /** modern medicine or Ayurveda side of the app */
  mode?: Mode;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  content: string;
  createdAt: string;
  agent?: AgentId;
  routedBy?: AgentReply['routedBy'];
  exercises?: string[];
  remedies?: string[];
  quickReplies?: string[];
  handoff?: AgentId | null;
  safety?: SafetyResult;
  offline?: boolean;
  triage?: TriageLevel;
  checkupNote?: string;
  /** something the app made for this reply: routine chart, diet plan, yoga plan, PDF */
  ui?: ToolUi;
}

export const KEYS = {
  profile: 'medha_profile',
  days: 'medha_days',
  exDays: 'medha_exercise_days',
  metrics: 'medha_metrics',
  chat: 'medha_chat', // legacy flat chat (migrated into threads)
  threads: 'medha_threads',
  activeThread: 'medha_active_thread',
  careActions: 'medha_care_actions',
  settings: 'medha_settings',
  voiceGuide: 'medha_voice_guide',
  checkupNotes: 'medha_checkup_notes',
};

// ─── Questions for the next doctor visit (from "next_checkup" triage) ──

export interface CheckupNote {
  id: string;
  text: string;
  agent?: AgentId;
  createdAt: string;
  done: boolean;
}

export function loadCheckupNotes(): CheckupNote[] {
  return load<CheckupNote[]>(KEYS.checkupNotes, []);
}

export function saveCheckupNotes(notes: CheckupNote[]) {
  save(KEYS.checkupNotes, notes.slice(0, 50));
}

/** Adds a note unless the same question is already open. Returns true when added. */
export function addCheckupNote(text: string, agent?: AgentId): boolean {
  const notes = loadCheckupNotes();
  const key = text.trim().toLowerCase();
  if (!key || notes.some(n => !n.done && n.text.trim().toLowerCase() === key)) return false;
  saveCheckupNotes([{ id: genId(), text: text.trim(), agent, createdAt: new Date().toISOString(), done: false }, ...notes]);
  return true;
}

// ─── Conversations (one thread per chat; server session_id = thread id) ──

export interface ChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  /** restored from the server (text only) */
  restored?: boolean;
  /** which mode this conversation belongs to (history is kept per mode) */
  mode?: Mode;
}

export interface AppSettings {
  /** read new AI replies aloud automatically */
  autoSpeak: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = { autoSpeak: false };

export function newThread(messages: ChatMessage[] = [], mode: Mode = 'medical'): ChatThread {
  const now = new Date().toISOString();
  return { id: genId(), title: 'New conversation', createdAt: now, updatedAt: now, messages, mode };
}

/** A short, readable title from the first thing the patient asked. */
export function threadTitle(messages: ChatMessage[]): string {
  const first = messages.find(m => m.role === 'user')?.content.trim();
  if (!first) return 'New conversation';
  const clean = first.replace(/\s+/g, ' ');
  return clean.length > 48 ? `${clean.slice(0, 46).trimEnd()}…` : clean;
}

export function threadAgents(t: ChatThread): AgentId[] {
  const seen: AgentId[] = [];
  for (const m of t.messages) if (m.role === 'ai' && m.agent && !seen.includes(m.agent)) seen.push(m.agent);
  return seen;
}

export function hasUserMessages(t: ChatThread) {
  return t.messages.some(m => m.role === 'user');
}

export type ThreadGroup = { label: string; labelHi: string; threads: ChatThread[] };

/** Group conversations by recency: Today, Yesterday, This week, Earlier. */
export function groupThreads(threads: ChatThread[], now = new Date()): ThreadGroup[] {
  const start = new Date(now); start.setHours(0, 0, 0, 0);
  const day = 86_400_000;
  const groups: ThreadGroup[] = [
    { label: 'Today', labelHi: 'आज', threads: [] },
    { label: 'Yesterday', labelHi: 'कल', threads: [] },
    { label: 'This week', labelHi: 'इस हफ़्ते', threads: [] },
    { label: 'Earlier', labelHi: 'पहले', threads: [] },
  ];
  for (const t of [...threads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    const at = new Date(t.updatedAt).getTime();
    const idx = at >= start.getTime() ? 0 : at >= start.getTime() - day ? 1 : at >= start.getTime() - 6 * day ? 2 : 3;
    groups[idx].threads.push(t);
  }
  return groups.filter(g => g.threads.length);
}

/** Load threads, migrating the old single flat chat into one thread. */
export function loadThreads(): ChatThread[] {
  const threads = load<ChatThread[] | null>(KEYS.threads, null);
  if (Array.isArray(threads)) return threads.filter(t => t && Array.isArray(t.messages));
  const legacy = load<ChatMessage[]>(KEYS.chat, []);
  if (!legacy.some(m => m.role === 'user')) return [];
  const t = newThread(legacy);
  t.title = threadTitle(legacy);
  t.createdAt = legacy[0]?.createdAt || t.createdAt;
  t.updatedAt = legacy[legacy.length - 1]?.createdAt || t.updatedAt;
  return [t];
}

/** Keep storage bounded: 60 conversations, 200 messages each. */
export function trimThreads(threads: ChatThread[]): ChatThread[] {
  return [...threads]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 60)
    .map(t => (t.messages.length > 200 ? { ...t, messages: t.messages.slice(-200) } : t));
}

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or unavailable — state still lives in memory */
  }
}

export function genId() {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** fire-and-forget JSON POST; failures never block the UI */
export async function post<T = unknown>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(body) });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export function syncProfile(p: UserProfile) {
  return post('/api/users', { ...p, mode: p.mode || 'medical', prakriti_text: describePrakriti(p.prakriti) || '' });
}

export const modeOf = (p?: { mode?: Mode } | null): Mode => (p?.mode === 'ayurveda' ? 'ayurveda' : 'medical');
/** Older conversations have no mode: they belong to the medical side. */
export const threadMode = (t: ChatThread): Mode => (t.mode === 'ayurveda' ? 'ayurveda' : 'medical');

export function syncMetric(userId: string, log: MetricLog) {
  return post('/api/metrics', { userId, id: log.id, metric: log.metric, value: log.value, at: log.at });
}

export function syncActivity(userId: string, kind: 'plan' | 'exercise', refId: string, done: boolean, seconds = 0) {
  return post('/api/activity', { userId, kind, refId, day: dateKey(), done, seconds });
}

/** Snapshot of the patient's state that every AI agent reads. */
export function buildContext(
  profile: UserProfile,
  plan: PlanItem[],
  days: DayLog,
  goals: GoalProgress[],
  logs: MetricLog[],
  score: HealthScore,
  streakDays: number,
): PatientContext {
  const done = new Set(days[dateKey()] || []);
  const metricKeys = [...new Set(logs.map(l => l.metric))];
  const metrics = metricKeys.map(key => {
    const series = logs.filter(l => l.metric === key).sort((a, b) => a.at.localeCompare(b.at));
    const latest = series[series.length - 1].value;
    const prev = series[series.length - 2]?.value;
    const goal = goals.find(g => g.goal.metric === key);
    const def = METRICS[key];
    return {
      label: def.label,
      latest,
      unit: def.unit,
      target: describeTarget(goal?.target ?? def.target, def.unit),
      trend: prev === undefined ? 'first reading' : latest < prev ? 'falling' : latest > prev ? 'rising' : 'steady',
    };
  });
  return {
    name: profile.name,
    age: profile.age || undefined,
    gender: profile.gender || undefined,
    conditions: profile.conditions,
    treatmentPreference: profile.treatment_preference,
    todayDone: plan.filter(p => done.has(p.id)).length,
    todayTotal: plan.length,
    weekAdherencePct: Math.round(score.week * 100),
    streakDays,
    healthScore: score.score,
    goals: goals.map(g => ({ title: g.goal.title, status: g.status, label: g.label })),
    metrics,
    pendingToday: plan.filter(p => !done.has(p.id)).map(p => p.title),
    prakriti: describePrakriti(profile.prakriti) || undefined,
    mode: modeOf(profile),
    medicines: profile.medicines?.length
      ? MEDICINE_CLASSES.filter(m => profile.medicines!.includes(m.id)).map(m => m.label)
      : undefined,
  };
}
