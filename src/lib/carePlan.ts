// ─── Care plan engine ──────────────────────────────────────────────────
// conditions → goals → daily plan → actions (exercise / log / chat) → progress.
// Shared by the client (UI) and the server (AI agent context + fallbacks).

import { eveningBreathSession, morningSession } from './exercises';

// ─── Health metrics the patient can log ───────────────────────────────

export type MetricKey =
  | 'fasting_sugar' | 'post_meal_sugar' | 'hba1c' | 'weight' | 'tsh'
  | 'bp_sys' | 'ldl' | 'sleep_hours' | 'stress' | 'pain';

export interface MetricDef {
  key: MetricKey;
  label: string;
  labelHi: string;
  unit: string;
  emoji: string;
  min: number;
  max: number;
  step: number;
  /** healthy target band; weight target is computed from the first reading */
  target: { min?: number; max?: number };
  better: 'lower' | 'higher' | 'range';
  placeholder: number;
}

export const METRICS: Record<MetricKey, MetricDef> = {
  fasting_sugar: { key: 'fasting_sugar', label: 'Fasting Sugar', labelHi: 'खाली पेट शुगर', unit: 'mg/dL', emoji: '🩸', min: 40, max: 450, step: 1, target: { min: 70, max: 100 }, better: 'lower', placeholder: 110 },
  post_meal_sugar: { key: 'post_meal_sugar', label: 'Post-meal Sugar', labelHi: 'खाने के बाद शुगर', unit: 'mg/dL', emoji: '🍽️', min: 60, max: 500, step: 1, target: { max: 140 }, better: 'lower', placeholder: 160 },
  hba1c: { key: 'hba1c', label: 'HbA1c', labelHi: 'एचबीए1सी', unit: '%', emoji: '🧪', min: 4, max: 15, step: 0.1, target: { max: 6.5 }, better: 'lower', placeholder: 7.2 },
  weight: { key: 'weight', label: 'Weight', labelHi: 'वज़न', unit: 'kg', emoji: '⚖️', min: 25, max: 250, step: 0.1, target: {}, better: 'lower', placeholder: 72 },
  tsh: { key: 'tsh', label: 'TSH', labelHi: 'टीएसएच', unit: 'mIU/L', emoji: '🦋', min: 0.01, max: 100, step: 0.01, target: { min: 0.5, max: 4.5 }, better: 'range', placeholder: 5.2 },
  bp_sys: { key: 'bp_sys', label: 'Blood Pressure (upper)', labelHi: 'बीपी (ऊपर)', unit: 'mmHg', emoji: '❤️', min: 70, max: 230, step: 1, target: { max: 130 }, better: 'lower', placeholder: 132 },
  ldl: { key: 'ldl', label: 'LDL Cholesterol', labelHi: 'एलडीएल', unit: 'mg/dL', emoji: '🫀', min: 30, max: 300, step: 1, target: { max: 100 }, better: 'lower', placeholder: 130 },
  sleep_hours: { key: 'sleep_hours', label: 'Sleep', labelHi: 'नींद', unit: 'hrs', emoji: '😴', min: 0, max: 14, step: 0.5, target: { min: 7, max: 9 }, better: 'higher', placeholder: 6.5 },
  stress: { key: 'stress', label: 'Stress Level', labelHi: 'तनाव स्तर', unit: '/10', emoji: '💆', min: 1, max: 10, step: 1, target: { max: 3 }, better: 'lower', placeholder: 6 },
  pain: { key: 'pain', label: 'Joint Pain', labelHi: 'जोड़ों का दर्द', unit: '/10', emoji: '🦴', min: 0, max: 10, step: 1, target: { max: 3 }, better: 'lower', placeholder: 6 },
};

export interface MetricLog {
  id: string;
  metric: MetricKey;
  value: number;
  at: string; // ISO
}

// ─── Goals ────────────────────────────────────────────────────────────

export type HabitTag = 'yoga' | 'walk' | 'postmeal' | 'breath' | 'diet' | 'sleep' | 'hydration' | 'med' | 'log' | 'plan';

export interface GoalDef {
  id: string;
  /** dedupe key – two conditions can share one goal */
  key: string;
  condition: string;
  title: string;
  titleHi: string;
  why: string;
  kind: 'metric' | 'habit';
  metric?: MetricKey;
  habit?: HabitTag;
  /** for habit goals: days per week */
  perWeek?: number;
  horizon: string;
}

const g = (condition: string, id: string, o: Omit<GoalDef, 'id' | 'condition' | 'key'> & { key?: string }): GoalDef => ({
  id, condition, key: o.key ?? (o.metric ? `metric:${o.metric}` : `habit:${o.habit}`), ...o,
});

export const CONDITION_GOALS: Record<string, GoalDef[]> = {
  diabetes: [
    g('diabetes', 'd_fasting', { kind: 'metric', metric: 'fasting_sugar', title: 'Fasting sugar under 100', titleHi: 'खाली पेट शुगर 100 से कम', why: 'A steady morning reading shows your body is handling sugar better overnight.', horizon: '8–12 weeks' }),
    g('diabetes', 'd_postmeal', { kind: 'habit', habit: 'postmeal', perWeek: 6, title: 'Walk 10 min after meals', titleHi: 'खाने के बाद 10 मिनट टहलें', why: 'Post-meal walks blunt sugar spikes — one of the fastest wins.', horizon: 'Daily habit' }),
    g('diabetes', 'd_hba1c', { kind: 'metric', metric: 'hba1c', title: 'HbA1c below 6.5%', titleHi: 'एचबीए1सी 6.5% से कम', why: 'HbA1c is your 3-month sugar average — the number that matters most long term.', horizon: '3 months' }),
    g('diabetes', 'd_yoga', { kind: 'habit', habit: 'yoga', perWeek: 6, title: 'Morning yoga 6 days a week', titleHi: 'हफ़्ते में 6 दिन सुबह योग', why: 'Muscle activity improves insulin sensitivity for up to 24 hours.', horizon: 'Daily habit' }),
  ],
  thyroid: [
    g('thyroid', 't_tsh', { kind: 'metric', metric: 'tsh', title: 'TSH in healthy range (0.5–4.5)', titleHi: 'टीएसएच सामान्य रेंज में', why: 'TSH tells how hard your body is pushing the thyroid — normal range means balance.', horizon: '6–8 weeks per test' }),
    g('thyroid', 't_med', { kind: 'habit', habit: 'med', perWeek: 7, title: 'Morning thyroid routine, daily', titleHi: 'रोज़ सुबह थायराइड रूटीन', why: 'Thyroid medicine works best taken the same way every day, on an empty stomach.', horizon: 'Daily habit' }),
    g('thyroid', 't_yoga', { kind: 'habit', habit: 'yoga', perWeek: 5, title: 'Thyroid yoga 5 days a week', titleHi: 'हफ़्ते में 5 दिन थायराइड योग', why: 'Bridge and legs-up poses improve circulation to the neck and lower stress.', horizon: 'Daily habit' }),
    g('thyroid', 't_sleep', { kind: 'metric', metric: 'sleep_hours', title: 'Sleep 7–8 hours', titleHi: '7–8 घंटे की नींद', why: 'Poor sleep disturbs hormones and worsens thyroid fatigue.', horizon: '2 weeks' }),
  ],
  fatty_liver: [
    g('fatty_liver', 'f_weight', { kind: 'metric', metric: 'weight', title: 'Lose 5% of body weight', titleHi: 'वज़न 5% कम करें', why: 'Losing just 5–7% of weight can reverse much of the fat in the liver.', horizon: '3–6 months' }),
    g('fatty_liver', 'f_walk', { kind: 'habit', habit: 'walk', perWeek: 5, title: 'Brisk walk 5 days a week', titleHi: 'हफ़्ते में 5 दिन तेज़ चाल', why: '150 minutes a week makes the liver burn its stored fat.', horizon: 'Daily habit' }),
    g('fatty_liver', 'f_diet', { kind: 'habit', habit: 'diet', perWeek: 6, title: 'No sugary drinks, light dinner', titleHi: 'मीठे पेय नहीं, हल्का खाना', why: 'Sugar and fructose are turned into liver fat first.', horizon: 'Daily habit' }),
  ],
  cholesterol: [
    g('cholesterol', 'c_ldl', { kind: 'metric', metric: 'ldl', title: 'LDL under 100 mg/dL', titleHi: 'एलडीएल 100 से कम', why: 'Lower LDL means less plaque building in your arteries.', horizon: '3 months' }),
    g('cholesterol', 'c_bp', { kind: 'metric', metric: 'bp_sys', title: 'BP under 130', titleHi: 'बीपी 130 से कम', why: 'Heart health is cholesterol and blood pressure together.', horizon: '4–8 weeks' }),
    g('cholesterol', 'c_walk', { kind: 'habit', habit: 'walk', perWeek: 5, title: 'Brisk walk 5 days a week', titleHi: 'हफ़्ते में 5 दिन तेज़ चाल', why: 'Regular cardio raises good HDL and lowers triglycerides.', horizon: 'Daily habit' }),
  ],
  sleep: [
    g('sleep', 's_hours', { kind: 'metric', metric: 'sleep_hours', title: 'Sleep 7–8 hours', titleHi: '7–8 घंटे की नींद', why: 'Deep sleep is when the body repairs, balances sugar and resets hormones.', horizon: '2 weeks' }),
    g('sleep', 's_wind', { kind: 'habit', habit: 'sleep', perWeek: 6, title: 'Wind-down routine before bed', titleHi: 'सोने से पहले शांत रूटीन', why: 'A fixed routine tells the brain it is time to switch off.', horizon: 'Daily habit' }),
  ],
  stress: [
    g('stress', 'st_level', { kind: 'metric', metric: 'stress', title: 'Stress at 3/10 or lower', titleHi: 'तनाव 3/10 या कम', why: 'Lower stress hormones help sugar, BP, sleep and digestion all at once.', horizon: '3–4 weeks' }),
    g('stress', 'st_breath', { kind: 'habit', habit: 'breath', perWeek: 6, title: 'Pranayama 10 min daily', titleHi: 'रोज़ 10 मिनट प्राणायाम', why: 'Slow breathing switches the body from “fight” to “heal” mode.', horizon: 'Daily habit' }),
  ],
  weight: [
    g('weight', 'w_weight', { kind: 'metric', metric: 'weight', title: 'Lose 5% of body weight', titleHi: 'वज़न 5% कम करें', why: 'A steady 0.5 kg a week is safe and keeps the weight off.', horizon: '3 months' }),
    g('weight', 'w_walk', { kind: 'habit', habit: 'walk', perWeek: 5, title: 'Brisk walk 5 days a week', titleHi: 'हफ़्ते में 5 दिन तेज़ चाल', why: 'Daily movement protects muscle while you lose fat.', horizon: 'Daily habit' }),
    g('weight', 'w_diet', { kind: 'habit', habit: 'diet', perWeek: 6, title: 'Early, portion-controlled dinner', titleHi: 'जल्दी और कम खाना', why: 'Eating earlier gives the body a longer overnight fat-burning window.', horizon: 'Daily habit' }),
  ],
  digestion: [
    g('digestion', 'dg_post', { kind: 'habit', habit: 'postmeal', perWeek: 6, title: 'Vajrasana or short walk after meals', titleHi: 'खाने के बाद वज्रासन या टहलना', why: 'Helps food move down and reduces acidity and gas.', horizon: 'Daily habit' }),
    g('digestion', 'dg_diet', { kind: 'habit', habit: 'diet', perWeek: 6, title: 'Light dinner before 8 PM', titleHi: '8 बजे से पहले हल्का खाना', why: 'Late heavy meals are the most common cause of acidity and bloating.', horizon: 'Daily habit' }),
    g('digestion', 'dg_water', { kind: 'habit', habit: 'hydration', perWeek: 6, title: 'Warm water through the day', titleHi: 'दिन भर गुनगुना पानी', why: 'Warm water supports digestion and regular bowels.', horizon: 'Daily habit' }),
  ],
  breathing: [
    g('breathing', 'b_breath', { kind: 'habit', habit: 'breath', perWeek: 6, title: 'Breathing practice 10 min daily', titleHi: 'रोज़ 10 मिनट साँस अभ्यास', why: 'Trains the lungs and breathing muscles for easier breaths.', horizon: 'Daily habit' }),
    g('breathing', 'b_walk', { kind: 'habit', habit: 'walk', perWeek: 5, title: 'Gentle walk 5 days a week', titleHi: 'हफ़्ते में 5 दिन हल्की सैर', why: 'Gradual activity builds stamina without overloading the lungs.', horizon: 'Daily habit' }),
  ],
  joint_pain: [
    g('joint_pain', 'j_pain', { kind: 'metric', metric: 'pain', title: 'Pain at 3/10 or lower', titleHi: 'दर्द 3/10 या कम', why: 'Tracking pain shows which habits truly help your joints.', horizon: '4–6 weeks' }),
    g('joint_pain', 'j_strength', { kind: 'habit', habit: 'yoga', perWeek: 5, title: 'Knee-strengthening 5 days a week', titleHi: 'हफ़्ते में 5 दिन घुटना व्यायाम', why: 'Stronger thigh muscles take pressure off painful joints.', horizon: 'Daily habit' }),
  ],
  skin: [
    g('skin', 'sk_water', { kind: 'habit', habit: 'hydration', perWeek: 7, title: '8 glasses of water daily', titleHi: 'रोज़ 8 गिलास पानी', why: 'Hydration keeps the skin barrier healthy.', horizon: 'Daily habit' }),
    g('skin', 'sk_sleep', { kind: 'metric', metric: 'sleep_hours', title: 'Sleep 7–8 hours', titleHi: '7–8 घंटे की नींद', why: 'Skin repairs itself during deep sleep.', horizon: '2 weeks' }),
  ],
  habitual: [
    g('habitual', 'h_plan', { kind: 'habit', habit: 'plan', perWeek: 6, title: 'Follow your plan 6 days a week', titleHi: 'हफ़्ते में 6 दिन प्लान पूरा करें', why: 'New habits replace old ones through daily repetition.', horizon: '21 days' }),
    g('habitual', 'h_breath', { kind: 'habit', habit: 'breath', perWeek: 6, title: 'Breathing when cravings hit', titleHi: 'तलब आने पर साँस अभ्यास', why: 'A 2-minute breath break lets the craving wave pass.', horizon: 'Daily habit' }),
  ],
  other: [
    g('other', 'o_plan', { kind: 'habit', habit: 'plan', perWeek: 5, title: 'Follow your plan 5 days a week', titleHi: 'हफ़्ते में 5 दिन प्लान पूरा करें', why: 'Consistency is the foundation of every recovery.', horizon: 'Daily habit' }),
    g('other', 'o_sleep', { kind: 'metric', metric: 'sleep_hours', title: 'Sleep 7–8 hours', titleHi: '7–8 घंटे की नींद', why: 'Good sleep supports every system in the body.', horizon: '2 weeks' }),
  ],
};

export function goalsFor(conditions: string[]): GoalDef[] {
  const seen = new Set<string>();
  const out: GoalDef[] = [];
  for (const c of conditions.length ? conditions : ['other']) {
    for (const goal of CONDITION_GOALS[c] || []) {
      if (seen.has(goal.key)) continue;
      seen.add(goal.key);
      out.push(goal);
    }
  }
  return out;
}

// ─── Daily plan ───────────────────────────────────────────────────────

export type PlanAction =
  | { type: 'session'; ids: string[] }
  | { type: 'log'; metric: MetricKey }
  | { type: 'chat'; agent: string; prompt: string }
  | { type: 'remedy'; id: string };

export interface PlanItem {
  id: string;
  time: string; // 24h HH:MM
  title: string;
  titleHi: string;
  emoji: string;
  tags: HabitTag[];
  detail?: string;
  action?: PlanAction;
}

export function buildDailyPlan(conditions: string[], preference: string): PlanItem[] {
  const c = new Set(conditions);
  const has = (...keys: string[]) => keys.some(k => c.has(k));
  const herbal = preference !== 'allopathy';
  const items: PlanItem[] = [];
  const push = (item: PlanItem) => { if (!items.some(i => i.id === item.id)) items.push(item); };

  push({ id: 'wake_water', time: '06:00', title: 'Warm water + 5 deep breaths', titleHi: 'गुनगुना पानी + 5 गहरी साँसें', emoji: '🫗', tags: ['hydration'] });

  if (has('thyroid')) {
    push({ id: 'thyroid_med', time: '06:10', title: 'Thyroid tablet on empty stomach (if prescribed)', titleHi: 'खाली पेट थायराइड दवा', emoji: '💊', tags: ['med'], detail: 'Wait 30–60 min before tea or breakfast. Never stop it without your doctor.' });
  }

  const morning = morningSession(conditions);
  push({ id: 'morning_yoga', time: '06:30', title: `Morning yoga session (${morning.length} poses)`, titleHi: 'सुबह का योग सत्र', emoji: '🧘', tags: ['yoga'], action: { type: 'session', ids: morning } });

  if (has('diabetes')) {
    push({ id: 'log_fasting', time: '07:00', title: 'Check & log fasting sugar', titleHi: 'खाली पेट शुगर जाँचें', emoji: '🩸', tags: ['log'], action: { type: 'log', metric: 'fasting_sugar' } });
    if (herbal) push({ id: 'methi_water', time: '07:10', title: 'Soaked methi (fenugreek) water', titleHi: 'भीगी मेथी का पानी', emoji: '🌱', tags: ['diet'], detail: 'Soak 1 tsp overnight. Check with your doctor if you take sugar medicines — it adds to their effect.', action: { type: 'remedy', id: 'methi_water' } });
  }
  if (has('weight', 'fatty_liver')) {
    push({ id: 'log_weight', time: '07:15', title: 'Log your weight (after toilet, before food)', titleHi: 'वज़न दर्ज करें', emoji: '⚖️', tags: ['log'], action: { type: 'log', metric: 'weight' } });
  }

  push({
    id: 'breakfast', time: '08:00',
    title: has('diabetes', 'weight', 'fatty_liver') ? 'Protein breakfast — besan chilla / sprouts / eggs' : 'Wholesome breakfast with protein',
    titleHi: 'प्रोटीन वाला नाश्ता', emoji: '🥣', tags: ['diet'],
    detail: has('diabetes') ? 'Skip sugary tea and biscuits; fibre + protein keep sugar steady.' : undefined,
  });
  push({ id: 'water_midday', time: '11:00', title: '2 glasses of water', titleHi: '2 गिलास पानी', emoji: '💧', tags: ['hydration'] });

  if (has('digestion')) {
    push({ id: 'lunch_vajra', time: '13:30', title: 'Vajrasana 5 min after lunch', titleHi: 'खाने के बाद 5 मिनट वज्रासन', emoji: '🪷', tags: ['postmeal'], action: { type: 'session', ids: ['vajrasana'] } });
  }
  if (has('diabetes', 'fatty_liver', 'weight', 'cholesterol')) {
    push({ id: 'lunch_walk', time: '13:45', title: '10-minute walk after lunch', titleHi: 'खाने के बाद 10 मिनट टहलें', emoji: '🚶', tags: ['postmeal', 'walk'] });
  }
  if (has('diabetes')) {
    push({ id: 'log_postmeal', time: '14:00', title: 'Log post-meal sugar (2 hrs after lunch)', titleHi: 'खाने के बाद शुगर', emoji: '🍽️', tags: ['log'], action: { type: 'log', metric: 'post_meal_sugar' } });
  }

  if (has('joint_pain')) {
    push({ id: 'knee_work', time: '17:00', title: 'Knee-strengthening (10 per leg)', titleHi: 'घुटना मज़बूती व्यायाम', emoji: '🦵', tags: ['yoga'], action: { type: 'session', ids: ['knee_extension', 'arm_circles'] } });
    push({ id: 'evening_walk', time: '17:30', title: 'Gentle walk 15–20 min', titleHi: 'शाम की हल्की सैर', emoji: '🌇', tags: ['walk'], action: { type: 'session', ids: ['brisk_walk'] } });
  } else {
    push({ id: 'evening_walk', time: '17:30', title: 'Brisk walk 30 min', titleHi: '30 मिनट तेज़ सैर', emoji: '🌇', tags: ['walk'], action: { type: 'session', ids: ['brisk_walk'] } });
  }

  if (has('stress', 'sleep', 'breathing', 'thyroid', 'cholesterol', 'habitual')) {
    push({ id: 'evening_breath', time: '18:30', title: 'Pranayama 10 min', titleHi: '10 मिनट प्राणायाम', emoji: '🌬️', tags: ['breath'], action: { type: 'session', ids: eveningBreathSession(conditions) } });
  }

  push({
    id: 'dinner', time: '19:30', title: 'Light, early dinner', titleHi: 'हल्का और जल्दी खाना', emoji: '🍲', tags: ['diet'],
    detail: has('diabetes', 'weight', 'fatty_liver') ? 'Half plate vegetables, a quarter dal/protein, a quarter roti or rice.' : undefined,
  });

  if (has('digestion') && herbal) {
    push({ id: 'triphala', time: '21:00', title: 'Triphala with warm water (if it suits you)', titleHi: 'त्रिफला गुनगुने पानी के साथ', emoji: '🌿', tags: ['diet'], action: { type: 'remedy', id: 'triphala' } });
  }
  if (has('stress')) push({ id: 'log_stress', time: '21:10', title: 'Rate today’s stress (1–10)', titleHi: 'आज का तनाव दर्ज करें', emoji: '💆', tags: ['log'], action: { type: 'log', metric: 'stress' } });
  if (has('joint_pain')) push({ id: 'log_pain', time: '21:15', title: 'Rate today’s joint pain', titleHi: 'आज का दर्द दर्ज करें', emoji: '🦴', tags: ['log'], action: { type: 'log', metric: 'pain' } });

  if (has('sleep', 'stress', 'thyroid')) {
    push({ id: 'wind_down', time: '21:30', title: 'Screens off · Legs-up-the-wall 5 min', titleHi: 'स्क्रीन बंद · विपरीत करणी', emoji: '🌙', tags: ['sleep'], action: { type: 'session', ids: ['viparita_karani'] } });
  }
  push({ id: 'sleep', time: '22:00', title: 'Lights out by 10 PM', titleHi: '10 बजे तक सो जाएँ', emoji: '😴', tags: ['sleep'] });
  if (has('sleep', 'thyroid', 'skin', 'other')) {
    push({ id: 'log_sleep', time: '22:05', title: 'Log last night’s sleep hours (next morning)', titleHi: 'नींद के घंटे दर्ज करें', emoji: '🛏️', tags: ['log'], action: { type: 'log', metric: 'sleep_hours' } });
  }

  return items.sort((a, b) => a.time.localeCompare(b.time));
}

export function formatTime(t: string) {
  const [h, m] = t.split(':').map(Number);
  const hh = ((h + 11) % 12) + 1;
  return `${hh}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

// ─── Progress calculations ────────────────────────────────────────────

/** completed plan item ids by local date (YYYY-MM-DD) */
export type DayLog = Record<string, string[]>;

export function dateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function lastNDays(n: number, from = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(from);
    d.setDate(d.getDate() - i);
    out.push(dateKey(d));
  }
  return out;
}

export function dayCompletion(plan: PlanItem[], done: string[] = []) {
  if (!plan.length) return 0;
  const ids = new Set(plan.map(p => p.id));
  return done.filter(id => ids.has(id)).length / plan.length;
}

/** consecutive days (ending today or yesterday) with ≥50% of the plan done */
export function streak(plan: PlanItem[], days: DayLog) {
  let count = 0;
  const d = new Date();
  if (dayCompletion(plan, days[dateKey(d)]) < 0.5) d.setDate(d.getDate() - 1);
  for (;;) {
    if (dayCompletion(plan, days[dateKey(d)]) >= 0.5) {
      count++;
      d.setDate(d.getDate() - 1);
    } else break;
  }
  return count;
}

export function weekAdherence(plan: PlanItem[], days: DayLog) {
  const keys = lastNDays(7);
  return keys.reduce((s, k) => s + dayCompletion(plan, days[k]), 0) / keys.length;
}

export function metricTarget(metric: MetricKey, logs: MetricLog[]): { min?: number; max?: number } {
  if (metric !== 'weight') return METRICS[metric].target;
  const first = logs.filter(l => l.metric === 'weight').sort((a, b) => a.at.localeCompare(b.at))[0];
  return first ? { max: Math.round(first.value * 0.95 * 10) / 10 } : {};
}

export function inTarget(value: number, target: { min?: number; max?: number }) {
  if (target.min !== undefined && value < target.min) return false;
  if (target.max !== undefined && value > target.max) return false;
  return target.min !== undefined || target.max !== undefined;
}

export type GoalStatus = 'achieved' | 'on_track' | 'attention' | 'not_started';

export interface GoalProgress {
  goal: GoalDef;
  /** 0..1 */
  progress: number;
  status: GoalStatus;
  label: string;
  /** habit: last 7 days done flags; metric: series of values */
  week?: boolean[];
  series?: number[];
  latest?: number;
  target?: { min?: number; max?: number };
}

export function goalProgress(goal: GoalDef, plan: PlanItem[], days: DayLog, logs: MetricLog[]): GoalProgress {
  if (goal.kind === 'habit') {
    const keys = lastNDays(7);
    const week = keys.map(k => {
      const done = days[k] || [];
      if (goal.habit === 'plan') return dayCompletion(plan, done) >= 0.7;
      return plan.some(p => p.tags.includes(goal.habit!) && done.includes(p.id));
    });
    const count = week.filter(Boolean).length;
    const per = goal.perWeek ?? 7;
    const progress = Math.min(1, count / per);
    const status: GoalStatus = count === 0 ? 'not_started' : progress >= 1 ? 'achieved' : progress >= 0.5 ? 'on_track' : 'attention';
    return { goal, progress, status, label: `${count}/${per} days this week`, week };
  }

  const metric = goal.metric!;
  const series = logs.filter(l => l.metric === metric).sort((a, b) => a.at.localeCompare(b.at));
  const target = metricTarget(metric, logs);
  if (!series.length) {
    return { goal, progress: 0, status: 'not_started', label: 'Log your first reading', series: [], target };
  }
  const values = series.map(s => s.value);
  const latest = values[values.length - 1];
  const first = values[0];
  const def = METRICS[metric];
  if (inTarget(latest, target)) {
    return { goal, progress: 1, status: 'achieved', label: `${latest} ${def.unit} · in target`, series: values, latest, target };
  }
  let progress = 0;
  const goalValue = def.better === 'higher' ? target.min : target.max;
  if (goalValue !== undefined && first !== goalValue) {
    if (def.better === 'higher') progress = (latest - first) / (goalValue - first);
    else if (def.better === 'range' && target.min !== undefined && latest < target.min) progress = (latest - first) / (target.min - first);
    else progress = (first - latest) / (first - goalValue);
  }
  progress = Math.max(0.05, Math.min(0.95, progress));
  const improving = values.length > 1 && progress > 0.05;
  return {
    goal, progress, status: improving ? 'on_track' : 'attention',
    label: `${latest} ${def.unit} · target ${describeTarget(target, def.unit)}`,
    series: values, latest, target,
  };
}

export function describeTarget(t: { min?: number; max?: number }, unit: string) {
  if (t.min !== undefined && t.max !== undefined) return `${t.min}–${t.max} ${unit}`;
  if (t.max !== undefined) return `≤ ${t.max} ${unit}`;
  if (t.min !== undefined) return `≥ ${t.min} ${unit}`;
  return 'set after first reading';
}

export interface HealthScore {
  score: number;
  today: number;
  week: number;
  markers: number;
}

export function healthScore(plan: PlanItem[], days: DayLog, goals: GoalProgress[]): HealthScore {
  const today = dayCompletion(plan, days[dateKey()]);
  const week = weekAdherence(plan, days);
  const metricGoals = goals.filter(g => g.goal.kind === 'metric' && g.status !== 'not_started');
  const markers = metricGoals.length ? metricGoals.reduce((s, g) => s + g.progress, 0) / metricGoals.length : 0.5;
  const score = Math.round(100 * (0.45 * today + 0.35 * week + 0.2 * markers));
  return { score, today, week, markers };
}

// ─── Condition guides (used by agents & offline fallbacks) ─────────────

export interface ConditionGuide {
  diet: string[];
  ayurveda: string[];
  questions: string[];
  mind: string;
}

export const CONDITION_GUIDES: Record<string, ConditionGuide> = {
  diabetes: {
    diet: ['Plate rule: ½ sabzi, ¼ dal/paneer/egg, ¼ roti or rice', 'Swap white rice for millets (jowar, bajra, ragi) a few times a week', 'No sugary chai, juices or biscuits — choose buttermilk or lemon water', 'Eat dinner by 7:30 PM and walk 10 min after'],
    ayurveda: ['Soaked methi seeds in the morning', 'A pinch of cinnamon (dalchini) in food', 'Jamun and karela in season'],
    questions: ['What was your last fasting sugar and HbA1c?', 'When did you first find out, and are you on any medicine or insulin?', 'What does a usual day of meals look like for you?', 'Does anyone in your family have diabetes?'],
    mind: 'Stress hormones raise sugar directly — calming the mind is part of the treatment.',
  },
  thyroid: {
    diet: ['Include protein at every meal', 'Use iodised salt in moderation', 'Brazil nut or sunflower seeds for selenium', 'Keep soy and raw cabbage-family vegetables moderate'],
    ayurveda: ['Ashwagandha is sometimes used for hypothyroid fatigue — only with your doctor’s OK, as it can change thyroid levels', 'Coriander (dhaniya) water in the morning'],
    questions: ['Do you know your latest TSH, T3 and T4 values?', 'Is it underactive (hypo) or overactive (hyper), and are you on thyroxine?', 'How are your energy, weight, hair and sleep lately?'],
    mind: 'Thyroid and stress are closely linked — slow breathing and good sleep calm both.',
  },
  fatty_liver: {
    diet: ['Cut sugar, maida and fried snacks first', 'No alcohol and no packaged juices', 'More fibre: sabzi, dal, salad, whole fruits', 'Black coffee without sugar can be liver-friendly'],
    ayurveda: ['Amla daily', 'Haldi (turmeric) in cooking', 'Bhumi amla is traditionally used — check with a doctor first'],
    questions: ['Was it found on an ultrasound — what grade was it?', 'Do you drink alcohol, and how often?', 'What are your recent liver enzymes (SGPT/SGOT)?'],
    mind: 'The liver heals remarkably well — small consistent changes add up fast.',
  },
  cholesterol: {
    diet: ['Oats, flaxseed and dal for soluble fibre', 'Use mustard or groundnut oil in moderation, avoid vanaspati', 'Handful of walnuts or almonds daily', 'Limit red meat, fried food and bakery items'],
    ayurveda: ['Garlic (lahsun) with meals', 'Arjuna bark is traditionally used for heart health — ask your doctor if you take BP medicine'],
    questions: ['What were your LDL, HDL and triglyceride numbers?', 'Do you know your blood pressure?', 'Is there heart disease in your family?'],
    mind: 'Calm breathing lowers blood pressure — your heart benefits from peace of mind.',
  },
  sleep: {
    diet: ['No tea or coffee after 3 PM', 'Light dinner 2–3 hours before bed', 'Warm haldi milk or chamomile at night'],
    ayurveda: ['Warm oil massage of the feet before bed', 'Jaiphal (nutmeg) pinch in warm milk'],
    questions: ['How many hours do you sleep, and what time do you go to bed?', 'Is it difficulty falling asleep or waking up at night?', 'Do you use your phone in bed?'],
    mind: 'Sleep comes when the mind feels safe — a fixed wind-down routine teaches it that.',
  },
  stress: {
    diet: ['Regular meal times keep mood steady', 'Less caffeine, more water', 'Banana, nuts and dark leafy greens for magnesium'],
    ayurveda: ['Brahmi or ashwagandha are traditionally used — check with your doctor if on other medicines', 'Tulsi tea in the evening'],
    questions: ['What is weighing on you most right now?', 'How is your sleep?', 'Do you get physical signs like a racing heart or headaches?'],
    mind: 'Your feelings are valid. Small daily practices genuinely rewire the stress response.',
  },
  weight: {
    diet: ['Protein at every meal keeps hunger away', 'Fill half the plate with sabzi or salad', 'Swap fried snacks for roasted chana or fruit', 'Stop eating 3 hours before bed'],
    ayurveda: ['Warm water with lemon in the morning', 'Triphala at night for regular digestion'],
    questions: ['What is your current weight and height?', 'What does a usual day of eating look like?', 'How active are you during the day?'],
    mind: 'Be kind to yourself — sustainable change beats strict dieting every time.',
  },
  digestion: {
    diet: ['Eat slowly and chew well', 'Jeera-ajwain-saunf water after meals', 'Avoid lying down within 2 hours of eating', 'Curd at lunch, not at night'],
    ayurveda: ['Triphala at night', 'Ginger before meals to kindle agni (digestive fire)'],
    questions: ['Is it acidity, gas, bloating, constipation or loose motions?', 'When do symptoms usually come — after which foods?', 'Any weight loss, blood in stool or difficulty swallowing?'],
    mind: 'The gut and brain are deeply connected — stress shows up in the stomach.',
  },
  breathing: {
    diet: ['Warm fluids through the day', 'Avoid cold drinks and very oily food', 'Haldi and ginger in cooking'],
    ayurveda: ['Steam inhalation with ajwain', 'Tulsi-ginger kadha'],
    questions: ['Do you have asthma or any lung condition diagnosed?', 'Does breathlessness come with activity, at night, or at rest?', 'Do you use an inhaler?'],
    mind: 'Slow, calm breathing practice makes each breath feel easier over time.',
  },
  joint_pain: {
    diet: ['Haldi with a pinch of black pepper daily', 'Omega-3s: walnuts, flaxseed, fish', 'Enough protein to support muscles', 'Reduce sugar and maida which fuel inflammation'],
    ayurveda: ['Warm sesame or mahanarayan oil massage', 'Methi seeds and ginger for stiffness'],
    questions: ['Which joints hurt, and is it worse in the morning or after activity?', 'Any swelling, redness or recent injury?', 'Have you had an X-ray or been told it is arthritis?'],
    mind: 'Pain improves with gentle movement — every small exercise strengthens your support.',
  },
  skin: {
    diet: ['8 glasses of water', 'Fruits and vegetables of many colours', 'Less sugar, dairy and fried food if acne-prone'],
    ayurveda: ['Neem and haldi externally', 'Aloe vera gel for soothing'],
    questions: ['What does the skin problem look like and where is it?', 'Is it itchy, painful or spreading?', 'Any new soap, food or medicine recently?'],
    mind: 'Stress often triggers skin flare-ups — calm routines show on the skin too.',
  },
  habitual: {
    diet: ['Keep healthy snacks ready for craving times', 'Regular meals reduce impulsive eating', 'Stay hydrated — thirst can feel like a craving'],
    ayurveda: ['Saunf (fennel) to chew instead of tobacco or sweets', 'Tulsi tea as a calming ritual'],
    questions: ['Which habit would you most like to change?', 'When and where does the urge usually come?', 'Have you tried to change it before — what helped?'],
    mind: 'You are not your habit. Every time you pause, the new path gets stronger.',
  },
  other: {
    diet: ['Regular, home-cooked meals', 'Plenty of vegetables and water', 'Limit sugar, maida and fried foods'],
    ayurveda: ['Warm water through the day', 'Seasonal fruits'],
    questions: ['What is troubling you most right now?', 'Since when have you noticed it?', 'Are you taking any medicines?'],
    mind: 'Your body has a deep capacity to heal — let us support it step by step.',
  },
};
