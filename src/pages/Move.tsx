import { useMemo, useState } from 'react';
import { Check, Play } from 'lucide-react';
import AnimatedFigure from '../components/AnimatedFigure';
import { ProfileButton } from '../components/ui';
import { CATEGORY_META, EXERCISES, exercisesFor, morningSession, EXERCISE_MAP, type ExerciseCategory } from '../lib/exercises';
import { CONDITIONS_CATALOG } from '../lib/medicalData';
import type { UserProfile } from '../lib/store';

type Filter = 'for_you' | 'all' | ExerciseCategory;

export default function Move({ profile, exercisesDone, onPlay, onOpenProfile }: { profile: UserProfile; exercisesDone: string[]; onPlay: (ids: string[], title?: string) => void; onOpenProfile: () => void }) {
  const [filter, setFilter] = useState<Filter>('for_you');
  const forYou = useMemo(() => exercisesFor(profile.conditions), [profile.conditions]);
  const session = useMemo(() => morningSession(profile.conditions), [profile.conditions]);
  const list = filter === 'for_you' ? forYou : filter === 'all' ? EXERCISES : EXERCISES.filter(e => e.category === filter);
  const sessionMinutes = session.reduce((s, id) => s + EXERCISE_MAP[id].minutes, 0);
  const doneCount = session.filter(id => exercisesDone.includes(id)).length;

  const filters: { key: Filter; label: string }[] = [
    { key: 'for_you', label: '⭐ For you' },
    { key: 'all', label: 'All' },
    ...(Object.keys(CATEGORY_META) as ExerciseCategory[]).map(k => ({ key: k as Filter, label: CATEGORY_META[k].label })),
  ];

  return (
    <div className="page">
      <div className="topbar" style={{ paddingTop: 8 }}>
        <div className="flex-1">
          <h1 className="page-title">Move & Breathe</h1>
          <p className="page-sub hi">योग, व्यायाम और प्राणायाम</p>
        </div>
        <ProfileButton name={profile.name} onClick={onOpenProfile} />
      </div>

      {/* today's session */}
      <div className="hero" style={{ background: 'linear-gradient(140deg, #B4561A 0%, #E8862A 60%, #F2A65A 100%)', boxShadow: '0 16px 40px rgba(180, 86, 26, 0.28)' }}>
        <div className="flex items-center gap-3" style={{ position: 'relative', zIndex: 1 }}>
          <div className="flex-1 min-w-0">
            <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', opacity: 0.85 }}>TODAY’S YOGA SESSION</div>
            <div className="font-display" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.15 }}>{session.length} poses · {sessionMinutes} min</div>
            <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.92, marginTop: 4 }}>
              Picked for {profile.conditions.map(c => CONDITIONS_CATALOG.find(x => x.key === c)?.label).filter(Boolean).slice(0, 2).join(' & ') || 'you'}
            </div>
          </div>
          <div style={{ width: 84, height: 84, borderRadius: 20, overflow: 'hidden', flexShrink: 0, boxShadow: '0 6px 18px rgba(0,0,0,0.15)' }}>
            <AnimatedFigure exercise={EXERCISE_MAP[session[1] || session[0]]} compact />
          </div>
        </div>
        <div className="flex gap-1.5 mt-3" style={{ position: 'relative', zIndex: 1 }}>
          {session.map(id => (
            <span key={id} className="chip" style={{ background: exercisesDone.includes(id) ? '#fff' : 'rgba(255,255,255,0.2)', color: exercisesDone.includes(id) ? '#B4561A' : '#fff', fontSize: 11 }}>
              {exercisesDone.includes(id) && <Check size={11} strokeWidth={3} />} {EXERCISE_MAP[id].nameHi}
            </span>
          ))}
        </div>
        <button className="btn btn-light btn-block mt-3" style={{ position: 'relative', zIndex: 1, color: '#B4561A' }} onClick={() => onPlay(session, 'Morning yoga')}>
          <Play size={17} fill="currentColor" /> {doneCount === session.length ? 'Practice again' : doneCount ? 'Continue session' : 'Start session'}
        </button>
      </div>

      {/* filters */}
      <div className="agent-tabs" style={{ margin: '18px -16px 12px', padding: '0 16px' }} role="tablist">
        {filters.map(f => {
          const on = filter === f.key;
          const color = f.key in CATEGORY_META ? CATEGORY_META[f.key as ExerciseCategory].color : 'var(--color-primary)';
          return (
            <button key={f.key} role="tab" aria-selected={on} className="agent-tab" onClick={() => setFilter(f.key)}
              style={{ padding: '7px 14px', ...(on ? { borderColor: color, color, background: '#fff', boxShadow: `inset 0 0 0 1px ${color}` } : {}) }}>
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 stagger">
        {list.map(ex => {
          const meta = CATEGORY_META[ex.category];
          const tags = ex.conditions.filter(c => profile.conditions.includes(c)).slice(0, 2);
          const done = exercisesDone.includes(ex.id);
          return (
            <button key={ex.id} className="ex-card tap" onClick={() => onPlay([ex.id])} aria-label={`${ex.name}, ${ex.minutes} minutes`}>
              <div className="ex-thumb">
                <AnimatedFigure exercise={ex} compact />
                {done && <span className="chip" style={{ position: 'absolute', top: 8, right: 8, background: 'var(--color-good)', color: '#fff' }}><Check size={11} strokeWidth={3} /> Today</span>}
                <span className="chip" style={{ position: 'absolute', top: 8, left: 8, background: 'rgba(255,255,255,0.9)', color: meta.color, fontSize: 10.5 }}>{meta.label}</span>
              </div>
              <div className="ex-body">
                <div className="ex-name">{ex.name}</div>
                <div className="ex-hi">{ex.nameHi}</div>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--color-muted)', marginTop: 4 }}>
                  {ex.minutes} min · {ex.level === 'easy' ? 'Easy' : 'Moderate'}
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {tags.map(t => {
                      const c = CONDITIONS_CATALOG.find(x => x.key === t);
                      return <span key={t} className="chip" style={{ background: c?.colorLight, color: c?.color, fontSize: 10, padding: '2px 7px' }}>{c?.emoji} {c?.label}</span>;
                    })}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
