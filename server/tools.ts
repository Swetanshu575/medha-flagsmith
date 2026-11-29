// ─── Agent tools: what Medha can DO, not just say ──────────────────────
// Used three ways: Gemini Live function calls (voice), intent detection in
// text chat, and plain REST endpoints. All deterministic and local, so a
// busy model never turns into "a system error has occurred".
import { randomUUID } from 'node:crypto';
import { Type, type FunctionDeclaration } from '@google/genai';
import { EXERCISE_MAP, exercisesFor, morningSession, eveningBreathSession, CATEGORY_META, type Exercise } from '../src/lib/exercises.ts';
import { REMEDIES, remediesFor, HEAL_GUIDES, type Remedy } from '../src/lib/remedies.ts';
import { getUser, getUserConditions, getMetricLogs } from '../src/lib/database.ts';
import { METRICS } from '../src/lib/carePlan.ts';
import { buildDietPlan, label, type DietPlan, type Mode } from './diet.ts';
import { asMode, db, listRoutineCharts, saveRoutineChart } from './db.ts';

export type RowCategory = 'wake' | 'hygiene' | 'hydration' | 'monitor' | 'medicine' | 'yoga' | 'breath' | 'walk' | 'meal' | 'remedy' | 'mind' | 'sleep';

export interface RoutineRow {
  time: string;
  title: string;
  detail: string;
  category: RowCategory;
  minutes?: number;
  refIds?: string[];
}

export interface RoutineChart {
  id: string;
  userId: string;
  mode: Mode;
  title: string;
  focus: string;
  createdAt: string;
  conditions: string[];
  prakriti?: string;
  wake: string;
  sleep: string;
  rows: RoutineRow[];
  weekly: { day: string; plan: string }[];
  principles: string[];
  avoid: string[];
  disclaimer: string;
}

export interface PatientProfile {
  id: string;
  name: string;
  age?: number;
  gender?: string;
  mode: Mode;
  conditions: string[];
  prakriti?: string;
  medicines: string[];
  treatmentPreference: string;
}

export function loadProfile(userId: string): PatientProfile | null {
  const u = getUser(userId);
  if (!u) return null;
  db();
  const fresh = db().prepare('SELECT mode, prakriti, medicines FROM users WHERE id = ?').get(userId) as any;
  let medicines: string[] = [];
  try { medicines = JSON.parse(fresh?.medicines || '[]'); } catch { /* ignore */ }
  return {
    id: u.id,
    name: u.name || '',
    age: u.age || undefined,
    gender: u.gender || undefined,
    mode: asMode(fresh?.mode),
    conditions: getUserConditions(userId).map((c: any) => c.condition_key as string),
    prakriti: fresh?.prakriti || undefined,
    medicines,
    treatmentPreference: u.treatment_preference || 'both',
  };
}

// ─── time helpers ────────────────────────────────────────
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); };
const toTime = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const validTime = (t: unknown, fallback: string) => (typeof t === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(t.trim()) ? t.trim().padStart(5, '0') : fallback);

function sessionLine(ids: string[]) {
  const ex = ids.map(id => EXERCISE_MAP[id]).filter(Boolean) as Exercise[];
  return { names: ex.map(e => (e.sanskrit ? `${e.name} (${e.sanskrit})` : e.name)).join(', '), minutes: ex.reduce((s, e) => s + e.minutes, 0), ids: ex.map(e => e.id) };
}

// ─── routine chart ───────────────────────────────────────
export function buildRoutineChart(opts: {
  userId: string; mode: Mode; conditions: string[]; prakriti?: string; medicines?: string[];
  focus?: string; wake?: string; sleep?: string; vegetarian?: boolean;
}): RoutineChart {
  const mode = opts.mode;
  const focusKey = opts.focus && (HEAL_GUIDES[opts.focus] || METRICS[opts.focus as keyof typeof METRICS]) ? opts.focus : undefined;
  const conditions = [...new Set([...(focusKey ? [focusKey] : []), ...opts.conditions])].filter(c => c !== 'other');
  const has = (c: string) => conditions.includes(c);
  const wake = validTime(opts.wake, mode === 'ayurveda' ? '05:45' : '06:30');
  const sleep = validTime(opts.sleep, '22:30');
  const w = toMin(wake);
  const diet = buildDietPlan({ mode, conditions, prakriti: opts.prakriti, vegetarian: opts.vegetarian });
  const rows: RoutineRow[] = [];
  const add = (offset: number, r: Omit<RoutineRow, 'time'>) => rows.push({ time: toTime(w + offset), ...r });
  const at = (time: string, r: Omit<RoutineRow, 'time'>) => rows.push({ time, ...r });

  const morning = sessionLine(morningSession(conditions));
  const breath = sessionLine(eveningBreathSession(conditions));
  const meds = opts.medicines?.length ? opts.medicines.join(', ') : '';

  if (mode === 'ayurveda') {
    add(0, { category: 'wake', title: 'Wake up (Brahma muhurta if possible)', detail: 'Sit up slowly, a minute of gratitude, look at the morning light.' });
    add(5, { category: 'hygiene', title: 'Dinacharya: jihva nirlekhana and gandusha', detail: 'Scrape the tongue, rinse the mouth; oil pulling with sesame or coconut oil for 3 to 5 minutes.' });
    add(15, { category: 'hydration', title: 'Ushapan: warm water', detail: has('diabetes') ? '1 to 2 glasses of warm water; soaked methi seed water on alternate days.' : '1 to 2 glasses of warm water, sipped slowly.' });
    if (has('thyroid')) add(20, { category: 'medicine', title: 'Thyroid tablet (empty stomach)', detail: 'Keep herbs, tea and breakfast at least 30 to 60 minutes away.' });
    add(25, { category: 'yoga', title: 'Surya namaskar and asanas', detail: `${morning.names}. Go gently; stop if anything hurts.`, minutes: morning.minutes + 6, refIds: morning.ids });
    add(25 + morning.minutes + 6, { category: 'breath', title: 'Pranayama', detail: `${breath.names}${has('stress') || has('sleep') ? ', then 5 minutes of silent sitting' : ''}.`, minutes: breath.minutes + 3, refIds: breath.ids });
    add(70, { category: 'hygiene', title: 'Abhyanga and warm bath', detail: 'Self-massage with warm sesame oil (coconut oil in summer or for Pitta), then a warm (not hot) bath.' });
  } else {
    add(0, { category: 'wake', title: 'Wake up', detail: 'Same time every day, including weekends. Open the curtains for daylight.' });
    add(5, { category: 'hydration', title: 'Glass of water', detail: '1 glass of plain water.' });
    if (has('thyroid')) add(10, { category: 'medicine', title: 'Levothyroxine', detail: 'Empty stomach with water; breakfast and tea after 30 to 60 minutes.' });
    if (has('diabetes')) add(15, { category: 'monitor', title: 'Fasting blood sugar', detail: 'Check before food and log it in the app. Target 80 to 130 mg/dL unless your doctor set another range.' });
    add(25, { category: 'yoga', title: 'Morning exercise: mobility and yoga', detail: `${morning.names}.`, minutes: morning.minutes + 5, refIds: morning.ids });
    add(25 + morning.minutes + 5, { category: 'breath', title: 'Breathing practice', detail: `${breath.names}.`, minutes: breath.minutes + 2, refIds: breath.ids });
  }

  for (const m of diet.meals) {
    if (/waking|before bed/i.test(m.meal)) continue;
    const isMain = /lunch|dinner|breakfast/i.test(m.meal);
    at(m.time, { category: 'meal', title: m.meal, detail: `Pick one: ${m.options.join(' / ')}` });
    if (isMain && !/breakfast/i.test(m.meal)) {
      at(toTime(toMin(m.time) + 30), { category: 'walk', title: mode === 'ayurveda' ? 'Shatapavali: slow walk after the meal' : 'Post-meal walk', detail: has('diabetes') ? '10 to 15 minutes; this lowers the after-meal sugar spike.' : '10 minutes at an easy pace.', minutes: has('diabetes') ? 15 : 10 });
    }
  }

  if (mode === 'medical') {
    if (meds) at('08:00', { category: 'medicine', title: 'Medicines as prescribed', detail: `${meds}. Take exactly as your doctor prescribed; this chart does not change any dose.` });
    else if (has('diabetes') || has('cholesterol')) at('08:00', { category: 'medicine', title: 'Medicines as prescribed', detail: 'Take your prescribed tablets at the times your doctor set. Do not skip or change doses on your own.' });
    if (has('diabetes')) at('15:15', { category: 'monitor', title: 'Post-meal sugar (2 hours after lunch)', detail: 'Check 2 or 3 times a week and log it. Target under 180 mg/dL.' });
    if (has('cholesterol') || has('weight') || has('diabetes')) at('18:00', { category: 'walk', title: 'Brisk walk or cycling', detail: '30 minutes at a pace where you can talk but not sing. Aim for 150 minutes a week.', minutes: 30 });
  } else {
    const remedies = remediesFor(conditions).slice(0, 2);
    remedies.forEach(r => at(r.time, { category: 'remedy', title: `Home remedy: ${r.name}`, detail: `${r.when}. ${r.caution}`, refIds: [r.id] }));
    at('17:30', { category: 'walk', title: 'Evening walk or light yoga', detail: 'Around sunset, 20 to 30 minutes. Kapha time (6 to 10 PM) needs gentle movement.', minutes: 25 });
  }

  const s = toMin(sleep);
  at(toTime(s - 60), { category: 'mind', title: mode === 'ayurveda' ? 'Wind down: screens off, padabhyanga' : 'Wind down: screens off', detail: mode === 'ayurveda' ? 'Massage the soles with warm oil, read or chant, dim lights.' : 'Dim lights, no phone, light reading or a short gratitude note.' });
  if (mode === 'ayurveda' && (has('sleep') || has('stress'))) at(toTime(s - 40), { category: 'breath', title: 'Bhramari and yoga nidra', detail: '5 rounds of bhramari, then 10 minutes of yoga nidra in bed.', minutes: 15, refIds: ['bhramari'].filter(id => EXERCISE_MAP[id]) });
  if (has('diabetes') && mode === 'medical') at(toTime(s - 30), { category: 'monitor', title: 'Check feet and log the day', detail: 'Look for cuts or blisters; note any low-sugar symptoms in the app.' });
  at(sleep, { category: 'sleep', title: 'Sleep', detail: mode === 'ayurveda' ? 'Sleep before 10:30 PM; Pitta time after that keeps the mind active.' : 'Aim for 7 to 8 hours.' });

  rows.sort((a, b) => toMin(a.time) - toMin(b.time));

  const weekly = mode === 'ayurveda'
    ? [
      { day: 'Mon', plan: 'Full morning routine; bitter vegetable at lunch' },
      { day: 'Tue', plan: 'Surya namaskar 6 rounds; moong dal day' },
      { day: 'Wed', plan: 'Long evening walk; early light dinner' },
      { day: 'Thu', plan: 'Abhyanga day; khichdi dinner for agni' },
      { day: 'Fri', plan: 'Pranayama 15 minutes; millet roti day' },
      { day: 'Sat', plan: 'Nature walk; try a new seasonal vegetable' },
      { day: 'Sun', plan: 'Rest and reflect; plan meals for the week' },
    ]
    : [
      { day: 'Mon', plan: 'Yoga 20 min + brisk walk 30 min' },
      { day: 'Tue', plan: 'Strength: chair squats, wall push-ups (2 sets)' },
      { day: 'Wed', plan: 'Brisk walk 30 to 40 min' },
      { day: 'Thu', plan: 'Yoga + breathing; review your readings' },
      { day: 'Fri', plan: 'Strength (2 sets) + walk 20 min' },
      { day: 'Sat', plan: 'Longer walk or cycling 45 min' },
      { day: 'Sun', plan: 'Rest, stretching, grocery planning' },
    ];

  const focusName = focusKey ? label(focusKey) : conditions.length ? conditions.slice(0, 2).map(label).join(' + ') : 'overall health';
  return {
    id: randomUUID(),
    userId: opts.userId,
    mode,
    title: mode === 'ayurveda' ? `Ayurvedic dinacharya for ${focusName}` : `Daily care routine for ${focusName}`,
    focus: focusName,
    createdAt: new Date().toISOString(),
    conditions,
    prakriti: opts.prakriti,
    wake,
    sleep,
    rows,
    weekly,
    principles: diet.principles.slice(0, 5),
    avoid: diet.limit.slice(0, 6),
    disclaimer: 'This routine supports, and does not replace, your doctor\'s treatment. Do not stop or change prescribed medicines. Seek care urgently for chest pain, fainting, very high or very low sugar, or breathlessness.',
  };
}

// ─── yoga & exercise plan ────────────────────────────────
export interface YogaPlanItem {
  id: string; name: string; sanskrit?: string; category: string; level: string; minutes: number;
  reps?: number; summary: string; why: string; steps: string[]; caution: string;
}

export function buildYogaPlan(conditions: string[], minutes = 30) {
  const pool = exercisesFor(conditions);
  const picks: YogaPlanItem[] = [];
  let total = 0;
  const cats = ['yoga', 'breathing', 'strength', 'cardio', 'relax'];
  for (const cat of cats) {
    for (const e of pool.filter(x => x.category === cat).slice(0, cat === 'yoga' ? 4 : 2)) {
      if (total + e.minutes > minutes + 10 && picks.length >= 4) break;
      const why = conditions.map(c => e.benefits[c]).find(Boolean) || e.summary;
      picks.push({ id: e.id, name: e.name, sanskrit: e.sanskrit, category: CATEGORY_META[e.category].label, level: e.level, minutes: e.minutes, reps: e.reps, summary: e.summary, why, steps: e.steps, caution: e.caution });
      total += e.minutes;
    }
  }
  return { totalMinutes: total, items: picks };
}

export function remedyBrief(r: Remedy) {
  return { id: r.id, name: r.name, nameHi: r.nameHi, ingredients: r.ingredients, prepare: r.prepare, when: r.when, why: r.why, caution: r.caution, interactions: r.interactions, evidence: r.evidence };
}

// ─── patient summary (for voice) ─────────────────────────
export function patientSummary(userId: string) {
  const p = loadProfile(userId);
  if (!p) return { known: false };
  const latest: Record<string, string> = {};
  for (const l of getMetricLogs(userId)) {
    const def = METRICS[l.metric as keyof typeof METRICS];
    if (def) latest[def.label] = `${l.value} ${def.unit} on ${String(l.logged_at).slice(0, 10)}`;
  }
  return { known: true, name: p.name, age: p.age, gender: p.gender, mode: p.mode, conditions: p.conditions.map(label), prakriti: p.prakriti, medicines: p.medicines, latestReadings: latest };
}

// ─── Live API function declarations ──────────────────────
export const LIVE_FUNCTIONS: FunctionDeclaration[] = [
  {
    name: 'get_patient_summary',
    description: 'Get the patient\'s saved profile: conditions, prakriti, medicines and latest readings. Call this before giving personalised advice if you are unsure of their details.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'create_routine_chart',
    description: 'Create and save a personalised daily routine chart (timetable) for the patient and show it on their screen. Use whenever they ask for a routine, schedule, timetable, dinacharya or daily plan.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        focus: { type: Type.STRING, description: 'Main condition to focus on, e.g. diabetes, thyroid, sleep, stress, weight, fatty_liver, cholesterol, digestion' },
        wake_time: { type: Type.STRING, description: 'Wake-up time HH:MM in 24h, if the patient said it' },
        sleep_time: { type: Type.STRING, description: 'Bed time HH:MM in 24h, if the patient said it' },
        vegetarian: { type: Type.BOOLEAN, description: 'True if the patient is vegetarian' },
      },
    },
  },
  {
    name: 'get_diet_plan',
    description: 'Get a structured diet plan for the current mode (clinical dietitian in medical mode, Ayurvedic ahara by dosha in Ayurveda mode). Shows it on the patient\'s screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        condition: { type: Type.STRING, description: 'Condition key to focus on, e.g. diabetes' },
        vegetarian: { type: Type.BOOLEAN },
      },
    },
  },
  {
    name: 'get_yoga_plan',
    description: 'Get a yoga, pranayama and exercise plan with named asanas, steps, benefits and cautions for the patient\'s conditions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        condition: { type: Type.STRING, description: 'Condition key, e.g. diabetes, back pain uses joint_pain' },
        minutes: { type: Type.NUMBER, description: 'Time available per day in minutes' },
      },
    },
  },
  {
    name: 'lookup_remedies',
    description: 'Look up vetted Ayurvedic home remedies (with preparation, timing, cautions and drug interactions) for a condition.',
    parameters: { type: Type.OBJECT, properties: { condition: { type: Type.STRING } } },
  },
  {
    name: 'prepare_report',
    description: 'Prepare a downloadable PDF for the patient: a full health report with charts, or a yoga and exercise report. Use when they ask for a report, PDF or summary to show their doctor.',
    parameters: {
      type: Type.OBJECT,
      properties: { kind: { type: Type.STRING, enum: ['health', 'yoga'], description: 'health = analytics report, yoga = yoga and exercise report' } },
      required: ['kind'],
    },
  },
];

export interface ToolOutcome {
  /** compact JSON the model reads */
  result: Record<string, unknown>;
  /** what the client app should render */
  ui?: { type: 'routineChart'; chart: RoutineChart } | { type: 'dietPlan'; plan: DietPlan } | { type: 'yogaPlan'; plan: ReturnType<typeof buildYogaPlan> & { title: string } } | { type: 'report'; kind: 'health' | 'yoga'; url: string };
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().toLowerCase().replace(/\s+/g, '_') : undefined);

export function runTool(name: string, args: Record<string, unknown>, ctx: { userId?: string; mode: Mode; prakriti?: string; conditions?: string[] }): ToolOutcome {
  const profile = ctx.userId ? loadProfile(ctx.userId) : null;
  const conditions = profile?.conditions ?? ctx.conditions ?? [];
  const prakriti = ctx.prakriti || profile?.prakriti;
  switch (name) {
    case 'get_patient_summary':
      return { result: ctx.userId ? patientSummary(ctx.userId) : { known: false } };
    case 'create_routine_chart': {
      const chart = buildRoutineChart({
        userId: ctx.userId || 'guest', mode: ctx.mode, conditions, prakriti, medicines: profile?.medicines,
        focus: str(args.focus), wake: args.wake_time as string, sleep: args.sleep_time as string, vegetarian: args.vegetarian === true,
      });
      if (ctx.userId) saveRoutineChart(ctx.userId, ctx.mode, 'voice', chart);
      return {
        result: { saved: true, title: chart.title, wake: chart.wake, sleep: chart.sleep, items: chart.rows.map(r => `${r.time} ${r.title}`), note: 'The chart is now on the patient\'s screen and saved in their Routine section. Summarise the key times briefly; do not read every row.' },
        ui: { type: 'routineChart', chart },
      };
    }
    case 'get_diet_plan': {
      const plan = buildDietPlan({ mode: ctx.mode, conditions, prakriti, condition: str(args.condition), vegetarian: args.vegetarian === true });
      return { result: { ...plan, note: 'Shown on screen. Speak only the 3 most useful points.' }, ui: { type: 'dietPlan', plan } };
    }
    case 'get_yoga_plan': {
      const c = str(args.condition);
      const plan = buildYogaPlan(c ? [c, ...conditions] : conditions, Number(args.minutes) || 30);
      return {
        result: { totalMinutes: plan.totalMinutes, items: plan.items.map(i => ({ name: i.name, sanskrit: i.sanskrit, minutes: i.minutes, why: i.why, caution: i.caution })) },
        ui: { type: 'yogaPlan', plan: { ...plan, title: `Yoga plan${c ? ` for ${label(c)}` : ''}` } },
      };
    }
    case 'lookup_remedies': {
      const c = str(args.condition);
      const list = (c ? remediesFor([c]) : remediesFor(conditions)).slice(0, 4);
      return { result: { remedies: (list.length ? list : REMEDIES.slice(0, 3)).map(remedyBrief), rule: 'Remedies support treatment; never advise stopping prescribed medicine.' } };
    }
    case 'prepare_report': {
      const kind = args.kind === 'yoga' ? 'yoga' : 'health';
      if (!ctx.userId) return { result: { ok: false, reason: 'No saved profile for this caller.' } };
      const url = `/api/report-pdf/${kind}?mode=${ctx.mode}`;
      return { result: { ok: true, note: 'A download button is now on the patient\'s screen.' }, ui: { type: 'report', kind, url } };
    }
    default:
      return { result: { error: `Unknown tool ${name}` } };
  }
}

// ─── Text chat: detect what the patient wants the app to DO ─────
export type ChatIntent = 'routine' | 'diet' | 'yoga' | 'health_report' | 'yoga_report' | null;

export function detectIntent(message: string): ChatIntent {
  const t = message.toLowerCase();
  const wantsMake = /(make|create|build|give|prepare|generate|bana|banao|banaiye|chahiye|send|show|download|need|want)/.test(t);
  if (/(pdf|report)/.test(t) && /(yoga|exercise|asana|vyayam)/.test(t)) return 'yoga_report';
  if (/(pdf|health report|full report|report)/.test(t) && wantsMake) return 'health_report';
  if (/(routine|schedule|time ?table|dinacharya|daily plan|day plan|din ?charya|chart)/.test(t)) return 'routine';
  if (/(diet|meal plan|food plan|khana|aahar|ahara|what (should|to) i eat|kya khana|dietitian|diet chart)/.test(t) && wantsMake) return 'diet';
  if (/(yoga|asana|exercise|workout|pranayama)/.test(t) && /(plan|routine|which|kaun|konsa|best|suggest)/.test(t)) return 'yoga';
  return null;
}

export function runIntent(intent: Exclude<ChatIntent, null>, ctx: { userId?: string; mode: Mode; conditions: string[]; prakriti?: string; message: string }): ToolOutcome {
  const wake = ctx.message.match(/(?:wake|get up|uth|utht)[a-z ]*?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?/i)
    || ctx.message.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|baje|bje)?\s*(?:ko\s*)?(?:uth|wake|get up)/i);
  const toHHMM = (m: RegExpMatchArray | null) => {
    if (!m) return undefined;
    let h = Number(m[1]);
    if (m[3]?.toLowerCase() === 'pm' && h < 12) h += 12;
    if (h > 23) return undefined;
    return `${String(h).padStart(2, '0')}:${m[2] || '00'}`;
  };
  const focus = Object.keys(HEAL_GUIDES).find(k => ctx.message.toLowerCase().includes(k.replace('_', ' '))) || (/sugar|madhumeh|diabet/i.test(ctx.message) ? 'diabetes' : undefined);
  const veg = /vegetarian|veg only|shakahari|no egg|no meat/i.test(ctx.message);
  const base = { userId: ctx.userId, mode: ctx.mode, prakriti: ctx.prakriti, conditions: ctx.conditions };
  switch (intent) {
    case 'routine': {
      const out = runTool('create_routine_chart', { focus, wake_time: toHHMM(wake), vegetarian: veg }, base);
      if (ctx.userId && out.ui?.type === 'routineChart') saveRoutineChart(ctx.userId, ctx.mode, 'chat', out.ui.chart);
      return out;
    }
    case 'diet': return runTool('get_diet_plan', { condition: focus, vegetarian: veg }, base);
    case 'yoga': return runTool('get_yoga_plan', { condition: focus }, base);
    case 'health_report': return runTool('prepare_report', { kind: 'health' }, base);
    case 'yoga_report': return runTool('prepare_report', { kind: 'yoga' }, base);
  }
}

export { listRoutineCharts };
