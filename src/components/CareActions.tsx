import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Check, Play, Plus, X } from 'lucide-react';
import AnimatedFigure from './AnimatedFigure';
import { AgentAvatar } from './ui';
import { MedhaMark } from './MedhaLogo';
import { AGENTS } from '../lib/agents';
import type { CareAction } from '../lib/careActions';
import { CATEGORY_META, EXERCISE_MAP } from '../lib/exercises';
import { REMEDY_KIND_META, REMEDY_MAP } from '../lib/remedies';

export interface CareHandlers {
  onAdd: (a: CareAction) => void;
  onRemove: (a: CareAction) => void;
  onDismiss: (a: CareAction) => void;
  onPlay: (exerciseId: string) => void;
  onOpenRemedy: (remedyId: string) => void;
  /** true when the item is already part of today's plan (core plan included) */
  isInPlan?: (kind: CareAction['kind'], refId: string) => boolean;
}

function SourceBadge({ source }: { source: CareAction['source'] }) {
  if (source === 'voice') return <span className="care-source"><MedhaMark size={16} /> Voice call</span>;
  if (source === 'self') return <span className="care-source">You picked</span>;
  const a = AGENTS[source];
  return <span className="care-source" style={{ color: a.color }}><AgentAvatar agent={source} size={16} /> {a.name}</span>;
}

/** One suggested exercise or remedy with one-tap actions. */
export function CareActionCard({ action, h, compact = false }: { action: CareAction; h: CareHandlers; compact?: boolean }) {
  const added = action.status === 'added' || Boolean(h.isInPlan?.(action.kind, action.refId));
  if (action.kind === 'exercise') {
    const ex = EXERCISE_MAP[action.refId];
    if (!ex) return null;
    const meta = CATEGORY_META[ex.category];
    return (
      <div className={`care-card ${compact ? 'compact' : ''}`}>
        <button className="care-thumb" onClick={() => h.onPlay(ex.id)} aria-label={`Start ${ex.name}`} style={{ background: meta.soft }}>
          <AnimatedFigure exercise={ex} compact />
        </button>
        <div className="flex-1 min-w-0">
          <SourceBadge source={action.source} />
          <div className="care-title truncate">{ex.name}</div>
          <div className="care-sub"><span className="hi">{ex.nameHi}</span> · {ex.minutes} min · <span style={{ color: meta.color }}>{meta.label}</span></div>
          <div className="flex gap-1.5 mt-1.5">
            <button className="btn btn-sm btn-primary care-btn" onClick={() => h.onPlay(ex.id)}><Play size={12} fill="currentColor" /> Start</button>
            {added
              ? <button className="btn btn-sm care-btn care-added" onClick={() => h.onRemove(action)}><Check size={13} /> In plan</button>
              : <button className="btn btn-sm btn-ghost care-btn" onClick={() => h.onAdd(action)}><Plus size={13} /> Add to plan</button>}
          </div>
        </div>
        {!added && <button className="care-x" onClick={() => h.onDismiss(action)} aria-label="Dismiss suggestion"><X size={14} /></button>}
      </div>
    );
  }
  const r = REMEDY_MAP[action.refId];
  if (!r) return null;
  const kind = REMEDY_KIND_META[r.kind];
  return (
    <div className={`care-card ${compact ? 'compact' : ''}`}>
      <button className="care-thumb care-emoji" onClick={() => h.onOpenRemedy(r.id)} style={{ background: kind.soft }} aria-label={`Open ${r.name}`}>{r.emoji}</button>
      <div className="flex-1 min-w-0">
        <SourceBadge source={action.source} />
        <div className="care-title truncate">{r.name}</div>
        <div className="care-sub"><span className="hi">{r.nameHi}</span> · <span style={{ color: kind.color }}>{kind.label}</span></div>
        <div className="flex gap-1.5 mt-1.5">
          <button className="btn btn-sm btn-ghost care-btn" onClick={() => h.onOpenRemedy(r.id)}><BookOpen size={13} /> How to</button>
          {added
            ? <button className="btn btn-sm care-btn care-added" onClick={() => h.onRemove(action)}><Check size={13} /> In plan</button>
            : <button className="btn btn-sm btn-primary care-btn" onClick={() => h.onAdd(action)}><Plus size={13} /> Add to plan</button>}
        </div>
      </div>
      {!added && <button className="care-x" onClick={() => h.onDismiss(action)} aria-label="Dismiss suggestion"><X size={14} /></button>}
    </div>
  );
}

/** Animated list of care actions; cards slide out when dismissed. */
export function CareActionList({ actions, h, compact }: { actions: CareAction[]; h: CareHandlers; compact?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <AnimatePresence initial={false}>
        {actions.map((a, i) => (
          <motion.div
            key={a.id}
            layout
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { delay: i * 0.05, type: 'spring', stiffness: 320, damping: 26 } }}
            exit={{ opacity: 0, x: 60, height: 0, marginTop: -8, transition: { duration: 0.28 } }}
          >
            <CareActionCard action={a} h={h} compact={compact} />
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
