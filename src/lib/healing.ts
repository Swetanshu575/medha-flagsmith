// ─── Healing profile: dosha balance, lab trends, medicine ⇄ herb map ───
// Pure helpers used by the Profile page. Nothing here diagnoses — it only
// arranges what the patient already logged so they (and their doctor) can see it.

import { METRICS, inTarget, metricTarget, type MetricDef, type MetricKey, type MetricLog } from './carePlan';
import { REMEDY_MAP, remediesFor, type Dosha, type Remedy } from './remedies';
import type { CareAction } from './careActions';

// ─── Medicine classes the patient takes (no brand names, no doses) ──────

export interface MedicineClass {
  id: string;
  label: string;
  labelHi: string;
  emoji: string;
  /** matched against a remedy's `interactions` text */
  match: RegExp;
}

export const MEDICINE_CLASSES: MedicineClass[] = [
  { id: 'sugar', label: 'Sugar / insulin', labelHi: 'शुगर की दवा', emoji: '💉', match: /sugar|insulin|diabet/i },
  { id: 'bp', label: 'BP / heart', labelHi: 'बीपी / दिल', emoji: '❤️', match: /\bBP\b|blood pressure|heart/i },
  { id: 'thyroid', label: 'Thyroid', labelHi: 'थायरॉइड', emoji: '🦋', match: /thyro/i },
  { id: 'thinner', label: 'Blood thinner', labelHi: 'खून पतला', emoji: '🩸', match: /blood[- ]thin|warfarin|aspirin|clot/i },
  { id: 'statin', label: 'Cholesterol', labelHi: 'कोलेस्ट्रॉल', emoji: '🫀', match: /cholesterol|statin/i },
  { id: 'sleep', label: 'Sleep / anxiety', labelHi: 'नींद / घबराहट', emoji: '😴', match: /sleep|anxiety|sedat/i },
];

/** Remedies that mention "other medicines" in general (spacing advice). */
const ANY_MEDICINE = /medicines.{0,24}apart/i;

// ─── Vikriti: today's imbalance, inferred from conditions + readings ────

export type DoshaSplit = Record<Dosha, number>;

const CONDITION_DOSHA: Record<string, Partial<DoshaSplit>> = {
  diabetes: { kapha: 3, vata: 1 },
  weight: { kapha: 3 },
  cholesterol: { kapha: 3 },
  fatty_liver: { kapha: 2, pitta: 1 },
  thyroid: { kapha: 2, vata: 1 },
  stress: { vata: 3, pitta: 1 },
  sleep: { vata: 3 },
  joint_pain: { vata: 3 },
  skin: { pitta: 3 },
  digestion: { pitta: 2, vata: 1 },
  breathing: { kapha: 2, vata: 1 },
  habitual: { vata: 1, pitta: 1 },
};

const METRIC_DOSHA: Partial<Record<MetricKey, Partial<DoshaSplit>>> = {
  fasting_sugar: { kapha: 2 },
  post_meal_sugar: { kapha: 2 },
  hba1c: { kapha: 2 },
  ldl: { kapha: 2 },
  weight: { kapha: 1 },
  tsh: { kapha: 1 },
  bp_sys: { pitta: 2 },
  stress: { vata: 2 },
  pain: { vata: 2 },
  sleep_hours: { vata: 2 },
};

export interface Vikriti {
  split: DoshaSplit;
  dominant: Dosha;
  /** human reasons, e.g. "HbA1c above target" */
  reasons: string[];
}

/** Returns null when nothing is known yet (no conditions, no readings). */
export function vikritiFrom(conditions: string[], logs: MetricLog[]): Vikriti | null {
  const raw: DoshaSplit = { vata: 0, pitta: 0, kapha: 0 };
  const reasons: string[] = [];
  const add = (w: Partial<DoshaSplit>) => { for (const d of Object.keys(w) as Dosha[]) raw[d] += w[d] || 0; };

  for (const c of conditions) if (CONDITION_DOSHA[c]) add(CONDITION_DOSHA[c]);

  for (const key of Object.keys(METRIC_DOSHA) as MetricKey[]) {
    const latest = latestOf(logs, key);
    if (latest === undefined) continue;
    const target = metricTarget(key, logs);
    if (target.min === undefined && target.max === undefined) continue;
    if (inTarget(latest, target)) continue;
    add(METRIC_DOSHA[key]!);
    const low = target.min !== undefined && latest < target.min;
    reasons.push(`${METRICS[key].label} ${low ? 'below' : 'above'} target`);
  }

  const total = raw.vata + raw.pitta + raw.kapha;
  if (total === 0) return null;
  const split = toPercent(raw);
  const dominant = (Object.entries(split) as [Dosha, number][]).sort((a, b) => b[1] - a[1])[0][0];
  return { split, dominant, reasons };
}

function toPercent(raw: DoshaSplit): DoshaSplit {
  const total = raw.vata + raw.pitta + raw.kapha;
  const vata = Math.round((raw.vata / total) * 100);
  const pitta = Math.round((raw.pitta / total) * 100);
  return { vata, pitta, kapha: 100 - vata - pitta };
}

function latestOf(logs: MetricLog[], key: MetricKey) {
  let best: MetricLog | undefined;
  for (const l of logs) if (l.metric === key && (!best || l.at > best.at)) best = l;
  return best?.value;
}

// ─── Lab & vitals trends ────────────────────────────────────────────────

/** Order shown on the profile: labs first, then vitals. */
export const TREND_METRICS: MetricKey[] = ['hba1c', 'fasting_sugar', 'post_meal_sugar', 'bp_sys', 'ldl', 'tsh', 'weight'];

export interface LabTrend {
  def: MetricDef;
  values: number[];
  dates: string[];
  latest: number;
  first: number;
  target: { min?: number; max?: number };
  ok: boolean;
  /** 'better' | 'worse' | 'same' vs the first reading, or null with one reading */
  direction: 'better' | 'worse' | 'same' | null;
}

export function labTrends(logs: MetricLog[]): LabTrend[] {
  const out: LabTrend[] = [];
  for (const key of TREND_METRICS) {
    const series = logs.filter(l => l.metric === key).sort((a, b) => a.at.localeCompare(b.at)).slice(-12);
    if (!series.length) continue;
    const def = METRICS[key];
    const values = series.map(s => s.value);
    const latest = values[values.length - 1];
    const first = values[0];
    const target = metricTarget(key, logs);
    let direction: LabTrend['direction'] = null;
    if (values.length > 1) {
      if (latest === first) direction = 'same';
      else if (def.better === 'higher') direction = latest > first ? 'better' : 'worse';
      else if (def.better === 'range') {
        const mid = ((target.min ?? latest) + (target.max ?? latest)) / 2;
        direction = Math.abs(latest - mid) < Math.abs(first - mid) ? 'better' : 'worse';
      } else direction = latest < first ? 'better' : 'worse';
    }
    out.push({ def, values, dates: series.map(s => s.at), latest, first, target, ok: inTarget(latest, target), direction });
  }
  return out;
}

// ─── Medicine ⇄ herb effect map ─────────────────────────────────────────

/** Remedies the patient actually uses (added care actions), else the best fits. */
export function myRemedies(actions: CareAction[], conditions: string[]): { remedies: Remedy[]; fromPlan: boolean } {
  const used = actions
    .filter(a => a.kind === 'remedy' && a.status === 'added')
    .map(a => REMEDY_MAP[a.refId])
    .filter((r): r is Remedy => !!r);
  if (used.length) return { remedies: [...new Map(used.map(r => [r.id, r])).values()], fromPlan: true };
  return { remedies: remediesFor(conditions).slice(0, 8), fromPlan: false };
}

export interface EffectWarning {
  medicine: MedicineClass;
  remedy: Remedy;
  text: string;
  strong: boolean;
}

export function effectMap(medicineIds: string[], remedies: Remedy[]): EffectWarning[] {
  const meds = MEDICINE_CLASSES.filter(m => medicineIds.includes(m.id));
  const out: EffectWarning[] = [];
  for (const r of remedies) {
    if (!r.interactions) continue;
    for (const m of meds) {
      if (m.match.test(r.interactions)) out.push({ medicine: m, remedy: r, text: r.interactions, strong: !!r.doctorOk || /strongly/i.test(r.interactions) });
    }
  }
  return out.sort((a, b) => Number(b.strong) - Number(a.strong));
}

/** Remedies that need a time gap from any tablet, whatever the medicine. */
export function spacingNotes(remedies: Remedy[], medicineIds: string[]): Remedy[] {
  if (!medicineIds.length) return [];
  return remedies.filter(r => r.interactions && ANY_MEDICINE.test(r.interactions));
}
