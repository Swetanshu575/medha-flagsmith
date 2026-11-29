// ─── Clean → organise → clinical record (runs before every Supabase sync) ──
// Pure functions: raw SQLite rows in, a tidy clinical dataset out. Every run
// also reports what it dropped or fixed, so data quality is visible.
import { METRICS, type MetricKey } from '../src/lib/carePlan.ts';
import { label as conditionLabel } from './diet.ts';
import { doshasFromPrakriti } from './diet.ts';

export interface RawInput {
  user: any;
  extras: { mode?: string; prakriti?: string; medicines?: string; auth_uid?: string };
  conditions: any[];
  metrics: any[];
  activity: any[];
  chats: any[];
  voiceReports: { id: string; startedAt: string; endedAt?: string | null; summary?: string; transcript: { role: string; text: string; createdAt: string }[]; status: string; mode?: string }[];
  charts: any[];
  history: { id: string; mode: string; createdAt: string; snapshot: any; changes: string[] }[];
}

// ─── coding tables ───────────────────────────────────────
export const ICD10: Record<string, { code: string; text: string }> = {
  diabetes: { code: 'E11.9', text: 'Type 2 diabetes mellitus without complications (self-reported; type to be confirmed)' },
  thyroid: { code: 'E07.9', text: 'Disorder of thyroid, unspecified (self-reported)' },
  fatty_liver: { code: 'K76.0', text: 'Fatty (change of) liver, not elsewhere classified' },
  cholesterol: { code: 'E78.5', text: 'Hyperlipidaemia, unspecified' },
  sleep: { code: 'G47.9', text: 'Sleep disorder, unspecified' },
  stress: { code: 'Z73.3', text: 'Stress, not elsewhere classified' },
  weight: { code: 'E66.9', text: 'Obesity / weight concern, unspecified (self-reported)' },
  digestion: { code: 'K30', text: 'Functional dyspepsia' },
  breathing: { code: 'R06.00', text: 'Dyspnoea, unspecified' },
  joint_pain: { code: 'M25.50', text: 'Pain in unspecified joint' },
  skin: { code: 'L98.9', text: 'Disorder of the skin, unspecified' },
  habitual: { code: 'Z72.89', text: 'Other problems related to lifestyle' },
};

export const LOINC: Partial<Record<MetricKey, string>> = {
  fasting_sugar: '1558-6', post_meal_sugar: '1521-4', hba1c: '4548-4', weight: '29463-7',
  tsh: '3016-3', bp_sys: '8480-6', ldl: '2089-1', sleep_hours: '93832-4', pain: '72514-3',
};

/** Values that need a doctor soon, regardless of the personal target. */
const CRITICAL: Partial<Record<MetricKey, { low?: number; high?: number }>> = {
  fasting_sugar: { low: 70, high: 250 }, post_meal_sugar: { low: 70, high: 300 }, hba1c: { high: 10 },
  bp_sys: { low: 90, high: 180 }, tsh: { high: 20 }, ldl: { high: 190 },
};

const SYMPTOMS: [string, RegExp][] = [
  ['excessive thirst', /thirst|pyaas|pyas/i],
  ['frequent urination', /frequent urin|baar baar (peshab|toilet|bathroom)|urinat/i],
  ['fatigue', /tired|fatigue|thakan|thakaan|kamzori|weakness|no energy/i],
  ['blurred vision', /blur|dhundh|vision/i],
  ['numbness or tingling', /numb|tingl|jhunjhun|sunn/i],
  ['slow wound healing', /wound|ghav|not heal/i],
  ['headache', /headache|sir ?dard|sar ?dard/i],
  ['dizziness', /dizz|chakkar|giddi/i],
  ['chest pain', /chest pain|seene? (me|mein) dard|chhati/i],
  ['breathlessness', /breathless|short(ness)? of breath|saans (phool|nahi)/i],
  ['constipation', /constipat|kabz|qabz/i],
  ['acidity or heartburn', /acidity|heartburn|jalan|khatti dakar/i],
  ['bloating or gas', /bloat|gas|afara|pet phool/i],
  ['poor sleep', /insomnia|can'?t sleep|neend (nahi|kam)|sleepless/i],
  ['anxiety or stress', /anxi|stress|tension|ghabra|chinta/i],
  ['low mood', /depress|sad|udaas|low mood/i],
  ['joint pain', /joint|jodon|ghutne|knee|arthrit|back ?pain|kamar/i],
  ['hair fall', /hair ?fall|baal (gir|jhad)/i],
  ['weight gain', /weight gain|motapa|wazan badh/i],
  ['weight loss', /weight loss|wazan (kam|ghat)/i],
  ['fever', /fever|bukhar/i],
  ['cough', /cough|khansi|khaansi/i],
  ['low sugar symptoms', /hypo|low sugar|sweating and shak|kaanp/i],
];

const TRIAGE_RANK: Record<string, number> = { self_care: 0, next_checkup: 1, doctor_today: 2, emergency: 3 };

// ─── helpers ─────────────────────────────────────────────
const titleCase = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s'-])\p{L}/gu, m => m.toUpperCase());
const iso = (v: unknown) => { const d = new Date(String(v).includes('T') || String(v).endsWith('Z') ? String(v) : `${String(v).replace(' ', 'T')}Z`); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
const cleanText = (s: unknown) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/\s+/g, ' ').trim();
const roundTo = (v: number, step: number) => { const p = Math.max(0, (String(step).split('.')[1] || '').length); return Number((Math.round(v / step) * step).toFixed(p)); };
const gender = (g: unknown) => { const t = String(g || '').toLowerCase(); return /^(m|male|man|purush)/.test(t) ? 'male' : /^(f|female|woman|mahila|stri)/.test(t) ? 'female' : t ? 'other' : 'unknown'; };
const ageBand = (a?: number) => (!a ? null : a < 18 ? '<18' : a < 30 ? '18-29' : a < 45 ? '30-44' : a < 60 ? '45-59' : a < 75 ? '60-74' : '75+');
const safeJson = <T,>(s: unknown, fb: T): T => { try { return s ? JSON.parse(String(s)) : fb; } catch { return fb; } };
/** strip phone numbers and emails that patients type into chat */
const redact = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/(?<!\d)(\+?\d[\d\s-]{8,}\d)(?!\d)/g, '[phone]');

function slopePerWeek(points: { t: number; v: number }[]) {
  if (points.length < 2) return null;
  const n = points.length;
  const mt = points.reduce((s, p) => s + p.t, 0) / n;
  const mv = points.reduce((s, p) => s + p.v, 0) / n;
  const num = points.reduce((s, p) => s + (p.t - mt) * (p.v - mv), 0);
  const den = points.reduce((s, p) => s + (p.t - mt) ** 2, 0);
  return den ? (num / den) * 7 * 86_400_000 : null;
}

// ─── main ────────────────────────────────────────────────
export function cleanPatientData(raw: RawInput) {
  const quality = { readings_in: raw.metrics.length, readings_dropped_invalid: 0, readings_duplicates_removed: 0, messages_in: raw.chats.length, messages_dropped_empty: 0, conditions_unknown: 0 };
  const pid = raw.user.id as string;
  const mode = raw.extras.mode === 'ayurveda' ? 'ayurveda' : 'medical';
  const prakriti = cleanText(raw.extras.prakriti) || null;
  const age = Number(raw.user.age);

  const patient = {
    patient_id: pid,
    auth_uid: raw.extras.auth_uid || null,
    phone_e164: cleanText(raw.user.phone) || null,
    full_name: raw.user.name ? titleCase(raw.user.name) : null,
    age: Number.isFinite(age) && age > 0 && age < 120 ? Math.round(age) : null,
    age_band: ageBand(Number.isFinite(age) ? age : undefined),
    gender: gender(raw.user.gender),
    language: cleanText(raw.user.language).toLowerCase() || 'hinglish',
    care_mode: mode,
    treatment_preference: cleanText(raw.user.treatment_preference) || 'both',
    prakriti,
    dominant_doshas: doshasFromPrakriti(prakriti || undefined),
    medicines: safeJson<string[]>(raw.extras.medicines, []).map(cleanText).filter(Boolean),
    onboarding_complete: Boolean(raw.user.onboarding_complete),
    created_at: iso(raw.user.created_at),
    updated_at: iso(raw.user.updated_at),
  };

  // conditions → deduped, coded problem list
  const seen = new Set<string>();
  const conditions = raw.conditions
    .map(c => cleanText(c.condition_key).toLowerCase())
    .filter(k => k && !seen.has(k) && seen.add(k))
    .map(k => {
      const icd = ICD10[k];
      if (!icd) quality.conditions_unknown++;
      return { patient_id: pid, condition_key: k, label: conditionLabel(k), icd10_code: icd?.code ?? null, icd10_text: icd?.text ?? null, verification: 'self_reported' };
    });

  // observations → valid range, rounded, deduped (same metric within 2 minutes = duplicate)
  const sorted = [...raw.metrics].sort((a, b) => String(a.logged_at).localeCompare(String(b.logged_at)));
  const observations: any[] = [];
  const lastAt = new Map<string, { t: number; v: number }>();
  for (const m of sorted) {
    const def = METRICS[m.metric as MetricKey];
    const at = iso(m.logged_at);
    const v = Number(m.value);
    if (!def || !at || !Number.isFinite(v) || v < def.min || v > def.max) { quality.readings_dropped_invalid++; continue; }
    const value = roundTo(v, def.step);
    const t = Date.parse(at);
    const prev = lastAt.get(m.metric);
    if (prev && t - prev.t < 120_000 && prev.v === value) { quality.readings_duplicates_removed++; continue; }
    lastAt.set(m.metric, { t, v: value });
    const { min: lo, max: hi } = def.target;
    const status = hi !== undefined && value > hi ? 'above_target' : lo !== undefined && value < lo ? 'below_target' : 'in_target';
    const crit = CRITICAL[m.metric as MetricKey];
    const flag = crit && ((crit.high !== undefined && value >= crit.high) || (crit.low !== undefined && value < crit.low)) ? 'critical' : status === 'in_target' ? 'normal' : 'abnormal';
    observations.push({
      id: m.id, patient_id: pid, metric: m.metric, loinc: LOINC[m.metric as MetricKey] ?? null, label: def.label,
      value, unit: def.unit, target_low: lo ?? null, target_high: hi ?? null, status, flag, observed_at: at, source: 'self_report',
    });
  }

  // encounters: one per chat session and one per voice consult
  const bySession = new Map<string, any[]>();
  for (const m of raw.chats) {
    const text = cleanText(m.content);
    if (!text) { quality.messages_dropped_empty++; continue; }
    (bySession.get(m.session_id) || bySession.set(m.session_id, []).get(m.session_id)!).push({ ...m, text });
  }
  const encounter = (id: string, channel: 'chat' | 'voice', encMode: string, turns: { role: 'patient' | 'medha'; text: string; at: string | null; agent?: string }[], summary?: string) => {
    const patientText = turns.filter(t => t.role === 'patient').map(t => t.text).join(' ');
    const symptoms = SYMPTOMS.filter(([, re]) => re.test(patientText)).map(([s]) => s);
    const firstAsk = turns.find(t => t.role === 'patient')?.text || '';
    const risk = /chest pain|faint|unconscious|behosh|suicid|blood in|vomiting blood|very high sugar|sugar 4\d\d|sugar 5\d\d/i.test(patientText);
    return {
      id, patient_id: pid, channel, care_mode: encMode === 'ayurveda' ? 'ayurveda' : 'medical',
      started_at: turns[0]?.at ?? null, ended_at: turns[turns.length - 1]?.at ?? null,
      message_count: turns.length,
      chief_complaint: firstAsk ? redact(firstAsk).slice(0, 240) : null,
      symptoms,
      agents: [...new Set(turns.map(t => t.agent).filter(Boolean))],
      triage: risk ? 'doctor_today' : symptoms.length ? 'next_checkup' : 'self_care',
      clinical_summary: summary ? redact(cleanText(summary)).slice(0, 2000) : buildSummary(firstAsk, symptoms, turns),
      transcript: turns.map(t => ({ role: t.role, text: redact(t.text), at: t.at })),
    };
  };
  const encounters = [
    ...[...bySession.entries()].map(([sid, msgs]) => encounter(sid, 'chat', msgs[msgs.length - 1].mode || 'medical',
      msgs.map(m => ({ role: m.role === 'user' ? 'patient' as const : 'medha' as const, text: m.text, at: iso(m.created_at), agent: m.agent || undefined })))),
    ...raw.voiceReports.filter(r => r.transcript?.length).map(r => encounter(r.id, 'voice', r.mode || 'medical',
      r.transcript.map(t => ({ role: t.role === 'patient' ? 'patient' as const : 'medha' as const, text: cleanText(t.text), at: iso(t.createdAt) })).filter(t => t.text), r.summary)),
  ].sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)));
  for (const e of encounters) (e as any).triage_rank = TRIAGE_RANK[e.triage];

  // adherence per day
  const dayMap = new Map<string, { plan_items_done: number; exercises_done: number; exercise_minutes: number }>();
  for (const a of raw.activity) {
    const d = dayMap.get(a.day) || { plan_items_done: 0, exercises_done: 0, exercise_minutes: 0 };
    if (a.kind === 'plan') d.plan_items_done++;
    if (a.kind === 'exercise') { d.exercises_done++; d.exercise_minutes += Math.round((Number(a.seconds) || 0) / 60); }
    dayMap.set(a.day, d);
  }
  const adherence = [...dayMap.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, d]) => ({ patient_id: pid, day, ...d }));

  const routineCharts = raw.charts.map(c => ({ id: c.id, patient_id: pid, care_mode: c.mode, title: c.title, focus: c.focus, created_at: c.createdAt, rows: c.rows, chart: c }));
  const profileHistory = raw.history.map(h => ({ id: h.id, patient_id: pid, care_mode: h.mode, changed_fields: h.changes, snapshot: h.snapshot, recorded_at: iso(h.createdAt) }));

  // snapshot: the clinical "state of the patient" right now
  const latest: Record<string, any> = {};
  const trends: Record<string, { per_week: number; direction: string; readings: number }> = {};
  for (const key of new Set(observations.map(o => o.metric))) {
    const series = observations.filter(o => o.metric === key);
    const last = series[series.length - 1];
    latest[key] = { value: last.value, unit: last.unit, status: last.status, flag: last.flag, at: last.observed_at };
    const s = slopePerWeek(series.map(o => ({ t: Date.parse(o.observed_at), v: o.value })));
    if (s !== null) {
      const better = METRICS[key as MetricKey].better;
      const improving = better === 'lower' ? s < 0 : better === 'higher' ? s > 0 : Math.abs(s) < 0.01;
      trends[key] = { per_week: Number(s.toFixed(3)), direction: Math.abs(s) < 1e-6 ? 'stable' : improving ? 'improving' : 'worsening', readings: series.length };
    }
  }
  const riskFlags = [
    ...observations.filter(o => o.flag === 'critical').slice(-5).map(o => `${o.label} ${o.value} ${o.unit} on ${o.observed_at.slice(0, 10)} is in the critical range`),
    ...Object.entries(trends).filter(([, t]) => t.direction === 'worsening' && t.readings >= 3).map(([k]) => `${METRICS[k as MetricKey].label} is trending the wrong way`),
    ...encounters.filter(e => e.triage === 'doctor_today').slice(-3).map(e => `Red-flag words in ${e.channel} on ${String(e.started_at).slice(0, 10)}: needs clinician review`),
  ];
  const last30 = adherence.filter(a => Date.parse(a.day) >= Date.now() - 30 * 86_400_000);
  const snapshot = {
    patient_id: pid,
    generated_at: new Date().toISOString(),
    care_mode: mode,
    problem_list: conditions.map(c => `${c.label}${c.icd10_code ? ` (${c.icd10_code})` : ''}`),
    latest_vitals: latest,
    trends,
    risk_flags: riskFlags,
    active_days_30d: last30.length,
    exercise_minutes_30d: last30.reduce((s, a) => s + a.exercise_minutes, 0),
    encounters_total: encounters.length,
    recurring_symptoms: topSymptoms(encounters),
    data_quality: quality,
  };

  return { patient, conditions, observations, encounters, adherence, routineCharts, profileHistory, snapshot, quality };
}

function topSymptoms(encs: { symptoms: string[] }[]) {
  const count = new Map<string, number>();
  encs.forEach(e => e.symptoms.forEach(s => count.set(s, (count.get(s) || 0) + 1)));
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([symptom, times]) => ({ symptom, times }));
}

function buildSummary(firstAsk: string, symptoms: string[], turns: { role: string; text: string }[]) {
  const advice = turns.filter(t => t.role === 'medha').map(t => t.text).slice(-1)[0] || '';
  const parts = [
    firstAsk && `Presenting concern: ${redact(firstAsk).slice(0, 200)}.`,
    symptoms.length && `Symptoms mentioned: ${symptoms.join(', ')}.`,
    advice && `Last advice given: ${redact(advice).slice(0, 400)}`,
  ].filter(Boolean);
  return parts.join(' ') || null;
}

export type CleanDataset = ReturnType<typeof cleanPatientData>;
