// ─── Care actions: what the care team suggested → what shows up in the app ──
// Every exercise or remedy an agent recommends (in text chat or on a voice
// call) becomes a "care action". The patient can add it to the daily plan
// (it then counts toward streaks, goals and the health score) or dismiss it.

import type { AgentId } from './agents';
import type { HabitTag, PlanItem } from './carePlan';
import { EXERCISES, EXERCISE_MAP, type ExerciseCategory } from './exercises';
import { REMEDIES, REMEDY_MAP } from './remedies';

export type CareActionKind = 'exercise' | 'remedy';

export interface CareAction {
  /** `${kind}:${refId}` — one entry per exercise/remedy */
  id: string;
  kind: CareActionKind;
  refId: string;
  source: AgentId | 'voice' | 'self';
  threadId?: string;
  suggestedAt: string;
  status: 'suggested' | 'added' | 'dismissed';
  addedAt?: string;
}

export const careActionId = (kind: CareActionKind, refId: string) => `${kind}:${refId}`;

const EXERCISE_SLOT: Record<ExerciseCategory, { time: string; tag: HabitTag }> = {
  yoga: { time: '06:45', tag: 'yoga' },
  strength: { time: '17:15', tag: 'yoga' },
  cardio: { time: '17:40', tag: 'walk' },
  breathing: { time: '18:45', tag: 'breath' },
  relax: { time: '21:25', tag: 'sleep' },
};

/** Merge new suggestions in. Re-suggesting a dismissed item brings it back. */
export function mergeSuggestions(
  current: CareAction[],
  items: { kind: CareActionKind; refId: string }[],
  source: CareAction['source'],
  threadId?: string,
): CareAction[] {
  if (!items.length) return current;
  const now = new Date().toISOString();
  const byId = new Map(current.map(a => [a.id, a]));
  for (const it of items) {
    const valid = it.kind === 'exercise' ? EXERCISE_MAP[it.refId] : REMEDY_MAP[it.refId];
    if (!valid) continue;
    const id = careActionId(it.kind, it.refId);
    const prev = byId.get(id);
    if (prev?.status === 'added') continue;
    byId.set(id, { id, kind: it.kind, refId: it.refId, source, threadId, suggestedAt: now, status: 'suggested' });
  }
  return [...byId.values()].sort((a, b) => b.suggestedAt.localeCompare(a.suggestedAt)).slice(0, 60);
}

/** Plan items for every care action the patient chose to add. */
export function careActionPlanItems(actions: CareAction[]): PlanItem[] {
  const items: PlanItem[] = [];
  for (const a of actions) {
    if (a.status !== 'added') continue;
    if (a.kind === 'exercise') {
      const ex = EXERCISE_MAP[a.refId];
      if (!ex) continue;
      const slot = EXERCISE_SLOT[ex.category];
      items.push({
        id: `care:${a.id}`, time: slot.time, title: `${ex.name} · ${ex.minutes} min`, titleHi: ex.nameHi,
        emoji: '🧘', tags: [slot.tag], detail: 'Suggested by your care team', action: { type: 'session', ids: [ex.id] },
      });
    } else {
      const r = REMEDY_MAP[a.refId];
      if (!r) continue;
      items.push({
        id: `care:${a.id}`, time: r.time, title: r.name, titleHi: r.nameHi, emoji: r.emoji, tags: [r.tag],
        detail: r.when, action: { type: 'remedy', id: r.id },
      });
    }
  }
  return items;
}

// ─── Recognise exercises & remedies mentioned in free text (voice calls) ──

const norm = (s: string) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

interface Matcher { kind: CareActionKind; refId: string; terms: string[] }

const MATCHERS: Matcher[] = [
  ...EXERCISES.map(e => ({
    kind: 'exercise' as const,
    refId: e.id,
    terms: [e.name, e.nameHi, e.sanskrit || '', e.id.replace(/_/g, ' '), e.id.replace(/_/g, '')]
      .map(norm).filter(t => t.length >= 4),
  })),
  ...REMEDIES.filter(r => !r.doctorOk).map(r => ({
    kind: 'remedy' as const,
    refId: r.id,
    terms: [r.nameHi, ...(r.aliases || [])].map(norm).filter(t => t.length >= 4),
  })),
];

/** Exercises and remedies that the given text talks about. */
export function findMentions(text: string): { kind: CareActionKind; refId: string }[] {
  const hay = ` ${norm(text)} `;
  const found: { kind: CareActionKind; refId: string }[] = [];
  for (const m of MATCHERS) {
    if (m.terms.some(t => hay.includes(` ${t} `) || hay.includes(` ${t}`))) found.push({ kind: m.kind, refId: m.refId });
  }
  return found.slice(0, 8);
}
