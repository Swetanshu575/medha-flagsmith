import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, Check, ChevronRight, Flame, Leaf, Mic, Play, Plus, MessageCircle } from 'lucide-react';
import { CareActionList, type CareHandlers } from '../components/CareActions';
import type { CareAction } from '../lib/careActions';
import { remedyOfTheDay } from '../lib/remedies';
import type { HealTab } from './Heal';
import { MedhaMark } from '../components/MedhaLogo';
import AnimatedFigure from '../components/AnimatedFigure';
import { ProgressRing } from '../components/Charts';
import { AgentAvatar } from '../components/ui';
import { AGENT_LIST, type AgentId } from '../lib/agents';
import { formatTime, type GoalProgress, type HealthScore, type PlanItem } from '../lib/carePlan';
import { CATEGORY_META, EXERCISE_MAP, exercisesFor } from '../lib/exercises';
import type { UserProfile } from '../lib/store';
import type { Page } from '../App';

interface Props {
  profile: UserProfile;
  plan: PlanItem[];
  done: string[];
  score: HealthScore;
  streak: number;
  goals: GoalProgress[];
  exercisesDone: string[];
  onToggle: (id: string) => void;
  onAction: (item: PlanItem) => void;
  onOpenAgent: (agent: AgentId | null) => void;
  onPlay: (ids: string[], title?: string) => void;
  onNavigate: (p: Page) => void;
  actions: CareAction[];
  care: CareHandlers;
  onOpenHeal: (tab?: HealTab) => void;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return { en: 'Good morning', hi: 'सुप्रभात' };
  if (h < 17) return { en: 'Good afternoon', hi: 'नमस्ते' };
  return { en: 'Good evening', hi: 'शुभ संध्या' };
}

export function actionLabel(item: PlanItem) {
  if (!item.action) return null;
  if (item.action.type === 'session') return item.action.ids.length > 1 ? 'Start session' : 'Start';
  if (item.action.type === 'log') return 'Log';
  if (item.action.type === 'remedy') return 'How to';
  return 'Ask';
}

export function PlanRow({ item, done, isNext, onToggle, onAction }: { item: PlanItem; done: boolean; isNext?: boolean; onToggle: () => void; onAction: () => void }) {
  const label = actionLabel(item);
  const firstEx = item.action?.type === 'session' ? EXERCISE_MAP[item.action.ids[0]] : null;
  return (
    <div className={`plan-item ${done ? 'done' : ''} ${isNext && !done ? 'next' : ''}`}>
      <button className={`check ${done ? 'on' : ''}`} onClick={onToggle} aria-pressed={done} aria-label={`${done ? 'Unmark' : 'Mark'} ${item.title} as done`}>
        {done && <Check size={16} strokeWidth={3} />}
      </button>
      {firstEx ? (
        <div className="plan-emoji" style={{ overflow: 'hidden', padding: 0 }}>
          <AnimatedFigure exercise={firstEx} compact playing={!done} />
        </div>
      ) : (
        <div className="plan-emoji">{item.emoji}</div>
      )}
      <div className="flex-1 min-w-0" onClick={onToggle} style={{ cursor: 'pointer' }}>
        <div className="plan-title">{item.title}</div>
        <div className="plan-meta">
          <span>{formatTime(item.time)}</span>
          <span className="hi" style={{ fontWeight: 600 }}>· {item.titleHi}</span>
        </div>
        {item.detail && !done && <div style={{ fontSize: 12, color: 'var(--color-ink-2)', fontWeight: 600, marginTop: 3 }}>{item.detail}</div>}
      </div>
      {label && !done && (
        <button className="btn btn-sm btn-ghost" onClick={onAction} style={{ flexShrink: 0 }}>
          {item.action?.type === 'session' ? <Play size={13} fill="currentColor" /> : item.action?.type === 'remedy' ? <BookOpen size={13} /> : <Plus size={14} />} {label}
        </button>
      )}
    </div>
  );
}

export default function Home({ profile, plan, done, score, streak, goals, exercisesDone, onToggle, onAction, onOpenAgent, onPlay, onNavigate, actions, care, onOpenHeal }: Props) {
  const inbox = actions.filter(a => a.status === 'suggested' && !care.isInPlan?.(a.kind, a.refId));
  const suggested = inbox.slice(0, 3);
  const pendingCount = inbox.length;
  const nuskha = useMemo(() => remedyOfTheDay(profile.conditions), [profile.conditions]);
  const [showAll, setShowAll] = useState(false);
  const g = greeting();
  const doneSet = new Set(done);
  const completed = plan.filter(p => doneSet.has(p.id)).length;

  const next = useMemo(() => {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const pending = plan.filter(p => !doneSet.has(p.id));
    const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    return pending.find(p => toMin(p.time) >= mins - 90) || pending[0] || null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, done]);

  const recommended = useMemo(() => exercisesFor(profile.conditions).slice(0, 6), [profile.conditions]);
  const visible = showAll ? plan : plan.filter(p => !doneSet.has(p.id)).slice(0, 4);
  const firstName = profile.name.split(' ')[0] || 'Friend';
  const encouragement = score.today >= 1 ? 'Perfect day! 🌟' : score.today >= 0.6 ? 'Almost there — keep going!' : score.today > 0 ? 'Great start — one more step!' : 'Let’s start with one small step';

  return (
    <div className="page">
      {/* top bar */}
      <div className="topbar">
        <MedhaMark size={38} />
        <div className="flex-1 min-w-0">
          <div className="font-display" style={{ fontSize: 20, fontWeight: 800, lineHeight: 1 }}>Medha</div>
          <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 700 }}>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}
          </div>
        </div>
        <button className="chip tap" onClick={() => onNavigate('goals')} style={{ background: 'var(--color-saffron-50)', color: '#A65A14', border: 0, padding: '8px 12px' }} aria-label={`${streak} day streak`}>
          <Flame size={15} fill="#E8862A" color="#E8862A" /> {streak}
        </button>
        <button className="icon-btn" onClick={() => onNavigate('profile')} aria-label="Profile" style={{ borderRadius: '50%', fontWeight: 800, color: 'var(--color-primary-700)', background: 'var(--color-primary-50)' }}>
          {firstName[0]?.toUpperCase()}
        </button>
      </div>

      {/* hero */}
      <div className="hero stagger">
        <div className="flex items-center gap-4" style={{ position: 'relative', zIndex: 1 }}>
          <div className="flex-1 min-w-0">
            <div className="hi" style={{ fontSize: 14, fontWeight: 700, opacity: 0.85 }}>{g.hi} 🙏</div>
            <div className="font-display" style={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>{g.en}, {firstName}</div>
            <div style={{ fontSize: 13.5, fontWeight: 700, opacity: 0.9, marginTop: 6 }}>{completed} of {plan.length} done · {encouragement}</div>
          </div>
          <button onClick={() => onNavigate('goals')} style={{ border: 0, background: 'none', padding: 0, color: '#fff' }} aria-label={`Health score ${score.score}`}>
            <ProgressRing value={score.score / 100} size={92} stroke={8} color="#FFFFFF" track="rgba(255,255,255,0.22)">
              <div>
                <div className="font-display" style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{score.score}</div>
                <div style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: '0.08em', opacity: 0.85 }}>SCORE</div>
              </div>
            </ProgressRing>
          </button>
        </div>

        {next && (
          <div style={{ position: 'relative', zIndex: 1, marginTop: 14, background: 'rgba(255,255,255,0.14)', borderRadius: 18, padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,0.18)', display: 'grid', placeItems: 'center', fontSize: 20 }}>{next.emoji}</div>
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', opacity: 0.8 }}>NEXT UP · {formatTime(next.time)}</div>
              <div style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.25 }} className="truncate">{next.title}</div>
            </div>
            <button className="btn btn-sm btn-light" onClick={() => (next.action ? onAction(next) : onToggle(next.id))}>
              {next.action ? actionLabel(next) : <><Check size={15} /> Done</>}
            </button>
          </div>
        )}
      </div>

      {/* what the care team suggested in chats & calls */}
      {suggested.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="section-title">From your care team <small>आपकी टीम के सुझाव</small></h2>
            {pendingCount > suggested.length && <span className="chip badge-soft">+{pendingCount - suggested.length} more</span>}
          </div>
          <CareActionList actions={suggested} h={care} />
        </>
      )}

      {/* care team */}
      <div className="section-head">
        <h2 className="section-title">Your care team <small>आपकी केयर टीम</small></h2>
        <button className="link-btn" onClick={() => onNavigate('voice')}><Mic size={14} /> Voice call</button>
      </div>
      <div className="h-scroll">
        {AGENT_LIST.map(a => (
          <button key={a.id} className="agent-card tap" onClick={() => onOpenAgent(a.id)}>
            <div className="flex items-center justify-between">
              <AgentAvatar agent={a.id} size={42} />
              <MessageCircle size={16} color={a.color} />
            </div>
            <div>
              <div style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.2 }}>{a.name}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: a.color }}>{a.role}</div>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, lineHeight: 1.35 }}>“{a.starters[0]}”</div>
          </button>
        ))}
      </div>

      {/* today's plan */}
      <div className="section-head">
        <h2 className="section-title">Today’s plan <small>आज की योजना</small></h2>
        <span className="chip badge-soft">{completed}/{plan.length}</span>
      </div>
      {visible.length === 0 && !showAll ? (
        <div className="card text-center" style={{ padding: 22 }}>
          <div style={{ fontSize: 40 }}>🎉</div>
          <div className="font-display" style={{ fontSize: 19, fontWeight: 800 }}>बहुत बढ़िया! All done today</div>
          <div style={{ fontSize: 13.5, color: 'var(--color-muted)', fontWeight: 600 }}>You moved closer to every goal today.</div>
        </div>
      ) : (
        <div className="stagger">
          {visible.map(item => (
            <PlanRow key={item.id} item={item} done={doneSet.has(item.id)} isNext={item.id === next?.id} onToggle={() => onToggle(item.id)} onAction={() => onAction(item)} />
          ))}
        </div>
      )}
      <button className="link-btn mt-2" onClick={() => setShowAll(s => !s)}>
        {showAll ? 'Show pending only' : `See full day (${plan.length})`} <ChevronRight size={15} />
      </button>

      {/* Ayurveda & yoga healing */}
      <motion.button className="heal-promo tap mt-6" onClick={() => onOpenHeal('plan')} whileTap={{ scale: 0.98 }}>
        <div className="heal-promo-art" aria-hidden="true"><Leaf size={26} /></div>
        <div className="flex-1 min-w-0 text-left">
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.07em', opacity: 0.85 }}>AYURVEDA & YOGA HEALING</div>
          <div className="font-display" style={{ fontSize: 17.5, fontWeight: 800, lineHeight: 1.2 }}>Today’s nuskha: {nuskha.emoji} {nuskha.name}</div>
          <div style={{ fontSize: 12.5, fontWeight: 600, opacity: 0.9 }} className="truncate">Remedies, yoga therapy, Prakriti & consultants</div>
        </div>
        <ChevronRight size={20} />
      </motion.button>

      {/* recommended exercises */}
      <div className="section-head">
        <h2 className="section-title">Exercises for you <small>आपके लिए व्यायाम</small></h2>
        <button className="link-btn" onClick={() => onNavigate('move')}>All <ChevronRight size={15} /></button>
      </div>
      <div className="h-scroll">
        {recommended.map(ex => {
          const meta = CATEGORY_META[ex.category];
          return (
            <button key={ex.id} className="ex-card tap" style={{ minWidth: 150, maxWidth: 150, scrollSnapAlign: 'start' }} onClick={() => onPlay([ex.id])}>
              <div className="ex-thumb"><AnimatedFigure exercise={ex} compact /></div>
              <div className="ex-body">
                <div className="ex-name truncate">{ex.name}</div>
                <div className="flex items-center justify-between mt-1">
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: meta.color }}>{meta.label} · {ex.minutes}m</span>
                  {exercisesDone.includes(ex.id) && <Check size={15} color="var(--color-good)" strokeWidth={3} />}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* goals snapshot */}
      <div className="section-head">
        <h2 className="section-title">Goal progress <small>लक्ष्य की प्रगति</small></h2>
        <button className="link-btn" onClick={() => onNavigate('goals')}>Details <ChevronRight size={15} /></button>
      </div>
      <div className="card" style={{ padding: 14 }}>
        {goals.slice(0, 4).map((gp, i) => (
          <button key={gp.goal.id} onClick={() => onNavigate('goals')} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 0, padding: 0, marginTop: i ? 14 : 0 }}>
            <div className="flex justify-between items-baseline gap-2">
              <span style={{ fontSize: 13.5, fontWeight: 800 }}>{gp.goal.title}</span>
              <span style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--color-muted)', whiteSpace: 'nowrap' }}>{Math.round(gp.progress * 100)}%</span>
            </div>
            <div className="progress-track mt-1.5">
              <div className="progress-fill" style={{ width: `${Math.max(3, gp.progress * 100)}%`, background: gp.status === 'achieved' ? 'var(--color-good)' : 'var(--color-primary)' }} />
            </div>
          </button>
        ))}
      </div>

      <p className="hi" style={{ textAlign: 'center', fontSize: 14, fontWeight: 700, color: 'var(--color-primary-600)', margin: '24px 0 0' }}>हर कदम सेहत की ओर 🌿</p>
      <p style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, margin: '4px 0 0' }}>
        Medha is an AI companion and does not replace your doctor.
      </p>
    </div>
  );
}
