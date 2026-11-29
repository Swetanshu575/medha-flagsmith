// ─── Supabase sync: gather → clean (etl.ts) → upsert over PostgREST ────
// Server-side only. Uses SUPABASE_SERVICE_ROLE_KEY, which must never reach the browser.
import { getActivity, getMetricLogs, getUser, getUserConditions } from '../src/lib/database.ts';
import { allChatMessages, db, getProfileHistory, listRoutineCharts, logSync } from './db.ts';
import { cleanPatientData, type RawInput } from './etl.ts';

type VoiceReportSource = (userId: string) => RawInput['voiceReports'];
let voiceReportsFor: VoiceReportSource = () => [];
export function registerVoiceReports(fn: VoiceReportSource) { voiceReportsFor = fn; }

export function supabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function gatherRaw(userId: string): RawInput | null {
  const user = getUser(userId);
  if (!user) return null;
  const extras = db().prepare('SELECT * FROM users WHERE id = ?').get(userId) as any;
  return {
    user,
    extras: { mode: extras?.mode, prakriti: extras?.prakriti, medicines: extras?.medicines, auth_uid: extras?.auth_uid },
    conditions: getUserConditions(userId),
    metrics: getMetricLogs(userId, 5000),
    activity: getActivity(userId, '0000-00-00'),
    chats: allChatMessages(userId),
    voiceReports: voiceReportsFor(userId),
    charts: listRoutineCharts(userId, undefined, 100),
    history: getProfileHistory(userId, undefined, 200),
  };
}

export function cleanedFor(userId: string) {
  const raw = gatherRaw(userId);
  return raw ? cleanPatientData(raw) : null;
}

async function rest(method: 'POST' | 'DELETE', table: string, query: string, body?: unknown) {
  const base = process.env.SUPABASE_URL!.replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const res = await fetch(`${base}/rest/v1/${table}${query}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      Prefer: method === 'POST' ? 'resolution=merge-duplicates,return=minimal' : 'return=minimal',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${table}: ${res.status} ${(await res.text()).slice(0, 300)}`);
}

const upsert = (table: string, rows: unknown[], conflict: string) =>
  rows.length ? rest('POST', table, `?on_conflict=${conflict}`, rows) : Promise.resolve();

export async function syncUser(userId: string) {
  if (!supabaseConfigured()) {
    logSync(userId, 'skipped', 'SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
    return { ok: false, skipped: true, reason: 'Supabase is not configured yet' };
  }
  const data = cleanedFor(userId);
  if (!data) return { ok: false, reason: 'User not found' };
  try {
    const pid = encodeURIComponent(userId);
    await upsert('patients', [data.patient], 'patient_id');
    await rest('DELETE', 'patient_conditions', `?patient_id=eq.${pid}`);
    await upsert('patient_conditions', data.conditions, 'patient_id,condition_key');
    await upsert('observations', data.observations, 'id');
    await upsert('encounters', data.encounters.map(({ triage_rank, ...e }: any) => e), 'id');
    await upsert('daily_adherence', data.adherence, 'patient_id,day');
    await upsert('routine_charts', data.routineCharts, 'id');
    await upsert('profile_history', data.profileHistory, 'id');
    // snapshots are appended, never overwritten: the clinical picture builds up over time
    await rest('POST', 'clinical_snapshots', '', [data.snapshot]);
    const rows = 1 + data.conditions.length + data.observations.length + data.encounters.length + data.adherence.length + data.routineCharts.length + data.profileHistory.length + 1;
    logSync(userId, 'ok', JSON.stringify(data.quality), rows);
    return { ok: true, rows, quality: data.quality };
  } catch (err) {
    const msg = (err as Error).message;
    console.error('Supabase sync failed:', msg);
    logSync(userId, 'error', msg);
    return { ok: false, reason: msg };
  }
}

// debounce: many small changes in a minute become one sync
const timers = new Map<string, NodeJS.Timeout>();
export function scheduleSync(userId: string | undefined, delayMs = 20_000) {
  if (!userId || !supabaseConfigured()) return;
  clearTimeout(timers.get(userId));
  timers.set(userId, setTimeout(() => { timers.delete(userId); void syncUser(userId); }, delayMs));
}
