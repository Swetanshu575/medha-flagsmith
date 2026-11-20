import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight, BadgeCheck, Check, ChevronRight, Copy, ExternalLink, Leaf, MessageCircle, Mic, Play, Plus, RotateCcw, Search, Share2, Sparkles,
} from 'lucide-react';
import AnimatedFigure from '../components/AnimatedFigure';
import { AgentAvatar, ProfileButton } from '../components/ui';
import { AGENTS, type AgentId, type PatientContext } from '../lib/agents';
import type { CareActionKind } from '../lib/careActions';
import { CATEGORY_META, EXERCISE_MAP, exercisesFor } from '../lib/exercises';
import { CONDITIONS_CATALOG } from '../lib/medicalData';
import {
  DOSHA_META, HEAL_GUIDES, PRAKRITI_QUIZ, REMEDIES, REMEDY_KIND_META, describePrakriti, remediesFor, remedyOfTheDay, scorePrakriti,
  type Dosha, type PrakritiResult, type Remedy, type RemedyKind,
} from '../lib/remedies';
import type { UserProfile } from '../lib/store';

export type HealTab = 'plan' | 'remedies' | 'yoga' | 'prakriti' | 'consult';

interface Props {
  profile: UserProfile;
  context: PatientContext;
  initialTab?: HealTab;
  isInPlan: (kind: CareActionKind, refId: string) => boolean;
  onAdd: (kind: CareActionKind, refId: string) => void;
  onOpenRemedy: (id: string) => void;
  onPlay: (ids: string[], title?: string) => void;
  onAsk: (agent: AgentId, question?: string) => void;
  onVoice: (focus: 'general' | 'ayurveda') => void;
  onSavePrakriti: (p: PrakritiResult | null) => void;
  onOpenProfile: () => void;
  notify: (msg: string) => void;
}

const TABS: { id: HealTab; label: string; hi: string }[] = [
  { id: 'plan', label: 'For you', hi: 'आपके लिए' },
  { id: 'remedies', label: 'Remedies', hi: 'नुस्खे' },
  { id: 'yoga', label: 'Yoga', hi: 'योग चिकित्सा' },
  { id: 'prakriti', label: 'Prakriti', hi: 'प्रकृति' },
  { id: 'consult', label: 'Consult', hi: 'परामर्श' },
];

const condInfo = (k: string) => CONDITIONS_CATALOG.find(c => c.key === k);

const fade = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] as const } },
  exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
};

export default function Heal(props: Props) {
  const { profile, initialTab = 'plan', onOpenProfile } = props;
  const [tab, setTab] = useState<HealTab>(initialTab);
  const today = useMemo(() => remedyOfTheDay(profile.conditions), [profile.conditions]);

  return (
    <div className="page heal-page">
      <div className="topbar" style={{ paddingTop: 8 }}>
        <div className="flex-1">
          <h1 className="page-title">Ayurveda & Yoga Healing</h1>
          <p className="page-sub hi">आयुर्वेद और योग से उपचार</p>
        </div>
        <ProfileButton name={profile.name} onClick={onOpenProfile} />
      </div>

      {/* hero: breathing lotus + remedy of the day */}
      <div className="hero heal-hero">
        <div className="lotus-breath" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map(i => <span key={i} style={{ ['--i' as string]: i }} />)}
          <b />
        </div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: '0.08em', opacity: 0.85 }}>NUSKHA OF THE DAY · आज का नुस्खा</div>
          <div className="font-display" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.15, marginTop: 2, maxWidth: '72%' }}>{today.emoji} {today.name}</div>
          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.92, marginTop: 4, maxWidth: '78%' }}>{today.why}</div>
          <div className="flex gap-2 mt-3">
            <button className="btn btn-sm btn-light" onClick={() => props.onOpenRemedy(today.id)}>How to make <ArrowRight size={14} /></button>
            {props.isInPlan('remedy', today.id)
              ? <span className="chip" style={{ background: 'rgba(255,255,255,0.22)', color: '#fff', padding: '8px 12px' }}><Check size={13} /> In your plan</span>
              : <button className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }} onClick={() => props.onAdd('remedy', today.id)}><Plus size={14} /> Add</button>}
          </div>
        </div>
      </div>

      {/* tabs with a sliding indicator */}
      <div className="seg-tabs" role="tablist" aria-label="Healing sections">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`seg-tab ${tab === t.id ? 'on' : ''}`} onClick={() => setTab(t.id)}>
            {tab === t.id && <motion.span layoutId="heal-tab" className="seg-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
            <span className="seg-label">{t.label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={tab} {...fade}>
          {tab === 'plan' && <PlanTab {...props} goTo={setTab} />}
          {tab === 'remedies' && <RemediesTab {...props} />}
          {tab === 'yoga' && <YogaTab {...props} />}
          {tab === 'prakriti' && <PrakritiTab {...props} />}
          {tab === 'consult' && <ConsultTab {...props} />}
        </motion.div>
      </AnimatePresence>

      <p style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, margin: '22px 0 0' }}>
        Ayurveda and yoga support your treatment — never stop a prescribed medicine without your doctor.
      </p>
    </div>
  );
}

// ─── For you: a healing path per condition ─────────────────────────────

function PlanTab(p: Props & { goTo: (t: HealTab) => void }) {
  const conds = p.profile.conditions.filter(c => HEAL_GUIDES[c]);
  const list = conds.length ? conds : ['other'];
  const [active, setActive] = useState(list[0]);
  const guide = HEAL_GUIDES[active] || HEAL_GUIDES.other;
  const info = condInfo(active);
  const yoga = useMemo(() => exercisesFor([active], { exclude: ['cardio'] }).slice(0, 4), [active]);
  const remedies = useMemo(() => remediesFor([active]).slice(0, 3), [active]);

  return (
    <>
      {list.length > 1 && (
        <div className="h-scroll" style={{ paddingTop: 4 }}>
          {list.map(k => {
            const c = condInfo(k);
            const on = k === active;
            return (
              <button key={k} className="cond-pill" onClick={() => setActive(k)} aria-pressed={on}
                style={on ? { background: c?.color, color: '#fff', borderColor: c?.color } : { color: c?.color }}>
                {c?.emoji} {c?.label}
              </button>
            );
          })}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={active} {...fade}>
          <div className="card heal-card mt-2" style={{ borderTop: `4px solid ${info?.color || 'var(--color-primary)'}` }}>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display" style={{ fontSize: 18, fontWeight: 800 }}>{info?.emoji} {info?.label || 'Healthy living'}</span>
              {guide.dosha.map(d => <span key={d} className="chip" style={{ background: DOSHA_META[d].soft, color: DOSHA_META[d].color }}>{DOSHA_META[d].emoji} {DOSHA_META[d].name}</span>)}
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--color-muted)', marginTop: 2 }}>Ayurveda calls it <em>{guide.ayurvedaName}</em></div>

            <div className="why-box mt-3">
              <div className="why-label">How it works in your body · शरीर में क्या होता है</div>
              {guide.mechanism}
            </div>
            <div className="mt-3" style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-ink-2)' }}>
              <strong style={{ color: 'var(--color-ink)' }}>The Ayurvedic approach: </strong>{guide.approach}
            </div>
            <div className="hope-box mt-3"><Sparkles size={16} className="shrink-0" /> {guide.hope}</div>
          </div>

          {/* yoga therapy sequence */}
          <div className="section-head">
            <h2 className="section-title">Yoga therapy <small>योग चिकित्सा</small></h2>
            <button className="link-btn" onClick={() => p.goTo('yoga')}>More <ChevronRight size={15} /></button>
          </div>
          <div className="card" style={{ padding: 12 }}>
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {yoga.map((ex, i) => (
                <button key={ex.id} className="seq-step tap" onClick={() => p.onPlay([ex.id])}>
                  <div className="seq-thumb"><AnimatedFigure exercise={ex} compact /></div>
                  <div className="seq-num">{i + 1}</div>
                  <div style={{ fontSize: 12, fontWeight: 800, lineHeight: 1.2 }}>{ex.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--color-muted)', fontWeight: 700 }}>{ex.minutes} min</div>
                </button>
              ))}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--color-ink-2)', fontWeight: 600, margin: '8px 2px 10px' }}>
              {yoga[0]?.benefits[active] || yoga[0]?.summary}
            </div>
            <button className="btn btn-saffron btn-block" onClick={() => p.onPlay(yoga.map(e => e.id), `${info?.label || 'Healing'} yoga therapy`)}>
              <Play size={16} fill="currentColor" /> Start healing session · {yoga.reduce((s, e) => s + e.minutes, 0)} min
            </button>
          </div>

          {/* remedies */}
          <div className="section-head">
            <h2 className="section-title">Home remedies <small>घरेलू नुस्खे</small></h2>
            <button className="link-btn" onClick={() => p.goTo('remedies')}>All <ChevronRight size={15} /></button>
          </div>
          <div className="flex flex-col gap-2">
            {remedies.map(r => <RemedyRow key={r.id} r={r} {...p} />)}
          </div>

          {/* daily routine */}
          <div className="section-head"><h2 className="section-title">Daily routine <small>दिनचर्या</small></h2></div>
          <div className="card" style={{ padding: 6 }}>
            {guide.dinacharya.map((d, i) => (
              <motion.div key={d} className="routine-row" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0, transition: { delay: 0.05 * i } }}>
                <span className="routine-dot">{i + 1}</span> {d}
              </motion.div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2 mt-4">
            <button className="btn btn-ghost btn-sm" style={{ minHeight: 48 }} onClick={() => p.onAsk('vaidya', `Make me an Ayurvedic healing plan for my ${info?.label || 'health'}`)}>
              <AgentAvatar agent="vaidya" size={22} /> Ask Vaidya Ji
            </button>
            <button className="btn btn-primary btn-sm" style={{ minHeight: 48 }} onClick={() => p.onVoice('ayurveda')}>
              <Mic size={16} /> Voice consult
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    </>
  );
}

function RemedyRow({ r, isInPlan, onAdd, onOpenRemedy }: { r: Remedy } & Pick<Props, 'isInPlan' | 'onAdd' | 'onOpenRemedy'>) {
  const kind = REMEDY_KIND_META[r.kind];
  const inPlan = isInPlan('remedy', r.id);
  return (
    <div className="remedy-row">
      <button className="remedy-icon sm" style={{ background: kind.soft }} onClick={() => onOpenRemedy(r.id)} aria-label={`Open ${r.name}`}>{r.emoji}</button>
      <button className="flex-1 min-w-0 text-left" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => onOpenRemedy(r.id)}>
        <div style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.25 }}>{r.name}</div>
        <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 700 }}>
          <span className="hi">{r.nameHi}</span> · <span style={{ color: kind.color }}>{kind.label}</span>{r.interactions ? ' · ⚠️ medicine note' : ''}
        </div>
      </button>
      {inPlan
        ? <span className="chip" style={{ background: 'var(--color-primary-50)', color: 'var(--color-primary-700)' }}><Check size={12} /> Plan</span>
        : <button className="icon-btn add-btn" onClick={() => onAdd('remedy', r.id)} aria-label={`Add ${r.name} to plan`}><Plus size={18} /></button>}
    </div>
  );
}

// ─── Remedies library ─────────────────────────────────────────────────

function RemediesTab(p: Props) {
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<'mine' | 'all'>(p.profile.conditions.length ? 'mine' : 'all');
  const [kind, setKind] = useState<RemedyKind | 'any'>('any');
  const [strong, setStrong] = useState(false);

  const list = useMemo(() => {
    const base = scope === 'mine' ? remediesFor(p.profile.conditions, { includeDoctorOk: strong }) : REMEDIES.filter(r => strong || !r.doctorOk);
    const needle = q.trim().toLowerCase();
    return base.filter(r => (kind === 'any' || r.kind === kind) && (!needle || [r.name, r.nameHi, ...r.conditions, ...(r.aliases || [])].join(' ').toLowerCase().includes(needle)));
  }, [scope, kind, q, strong, p.profile.conditions]);

  return (
    <>
      <div className="search-box mt-1">
        <Search size={17} color="var(--color-muted)" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search: methi, haldi, acidity, sleep…" aria-label="Search remedies" />
      </div>
      <div className="flex gap-1.5 flex-wrap mt-3">
        {(['mine', 'all'] as const).map(s => (
          <button key={s} className={`filter-chip ${scope === s ? 'on' : ''}`} onClick={() => setScope(s)}>{s === 'mine' ? '⭐ For my conditions' : 'All remedies'}</button>
        ))}
      </div>
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-2" style={{ margin: '8px -16px 0', padding: '0 16px' }}>
        <button className={`filter-chip ${kind === 'any' ? 'on' : ''}`} onClick={() => setKind('any')}>All types</button>
        {(Object.keys(REMEDY_KIND_META) as RemedyKind[]).map(k => (
          <button key={k} className={`filter-chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)} style={kind === k ? { background: REMEDY_KIND_META[k].color, borderColor: REMEDY_KIND_META[k].color } : undefined}>
            {REMEDY_KIND_META[k].label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-2 mt-3">
        <AnimatePresence initial={false}>
          {list.map((r, i) => (
            <motion.div key={r.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: Math.min(i, 8) * 0.03 } }} exit={{ opacity: 0, scale: 0.96 }}>
              <RemedyRow r={r} {...p} />
            </motion.div>
          ))}
        </AnimatePresence>
        {!list.length && <div className="card text-center" style={{ color: 'var(--color-muted)', fontWeight: 700 }}>No remedy matches “{q}”. Try Vaidya Ji in chat 🌿</div>}
      </div>

      <label className="toggle-row mt-4">
        <input type="checkbox" checked={strong} onChange={e => setStrong(e.target.checked)} />
        <span>Show strong herbs that need a doctor’s OK (ashwagandha, arjuna)</span>
      </label>
    </>
  );
}

// ─── Yoga therapy programmes per condition ────────────────────────────

function YogaTab(p: Props) {
  const conds = p.profile.conditions.filter(c => HEAL_GUIDES[c] && c !== 'other');
  const programmes = (conds.length ? conds : ['stress', 'joint_pain', 'diabetes']).map(c => ({
    key: c, info: condInfo(c), ids: exercisesFor([c], { exclude: ['cardio'] }).slice(0, 4).map(e => e.id),
  }));
  return (
    <div className="flex flex-col gap-3 mt-1">
      {programmes.map((prog, i) => {
        const minutes = prog.ids.reduce((s, id) => s + EXERCISE_MAP[id].minutes, 0);
        const lead = EXERCISE_MAP[prog.ids[0]];
        return (
          <motion.div key={prog.key} className="card yoga-prog" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.06 } }}>
            <div className="flex gap-3 items-center">
              <div className="yoga-prog-thumb" style={{ background: CATEGORY_META[lead.category].soft }}><AnimatedFigure exercise={lead} compact /></div>
              <div className="flex-1 min-w-0">
                <div style={{ fontSize: 11.5, fontWeight: 800, color: prog.info?.color, letterSpacing: '0.04em' }}>{prog.info?.emoji} {prog.info?.label?.toUpperCase()}</div>
                <div className="font-display" style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.15 }}>{prog.ids.length} practices · {minutes} min</div>
                <div style={{ fontSize: 12.5, color: 'var(--color-ink-2)', fontWeight: 600 }} className="line-clamp-2">{lead.benefits[prog.key] || lead.summary}</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-3">
              {prog.ids.map(id => (
                <button key={id} className="chip tap" style={{ background: CATEGORY_META[EXERCISE_MAP[id].category].soft, color: CATEGORY_META[EXERCISE_MAP[id].category].color, border: 0 }} onClick={() => p.onPlay([id])}>
                  {p.isInPlan('exercise', id) && <Check size={11} />} {EXERCISE_MAP[id].name}
                </button>
              ))}
            </div>
            <div className="flex gap-2 mt-3">
              <button className="btn btn-sm btn-saffron flex-1" onClick={() => p.onPlay(prog.ids, `${prog.info?.label} yoga therapy`)}><Play size={14} fill="currentColor" /> Start</button>
              <button className="btn btn-sm btn-ghost flex-1" onClick={() => { prog.ids.forEach(id => { if (!p.isInPlan('exercise', id)) p.onAdd('exercise', id); }); p.notify(`🧘 ${prog.info?.label} yoga added to your daily plan`); }}>
                <Plus size={14} /> Add all to plan
              </button>
            </div>
          </motion.div>
        );
      })}
      <button className="btn btn-ghost btn-block" onClick={() => p.onAsk('yoga', 'Make me a yoga routine for my conditions and my age')}>
        <AgentAvatar agent="yoga" size={22} /> Ask Yoga Guru for a custom routine
      </button>
    </div>
  );
}

// ─── Prakriti quiz & result ───────────────────────────────────────────

function PrakritiTab(p: Props) {
  const result = p.profile.prakriti;
  const [answers, setAnswers] = useState<Record<string, Dosha>>({});
  const [step, setStep] = useState(0);
  const [retake, setRetake] = useState(false);

  if (result && !retake) return <PrakritiResultView result={result} onRetake={() => { setAnswers({}); setStep(0); setRetake(true); }} {...p} />;

  const q = PRAKRITI_QUIZ[step];
  const choose = (d: Dosha) => {
    const next = { ...answers, [q.id]: d };
    setAnswers(next);
    if (step < PRAKRITI_QUIZ.length - 1) setTimeout(() => setStep(s => s + 1), 180);
    else {
      const r = scorePrakriti(next);
      p.onSavePrakriti(r);
      setRetake(false);
      p.notify(`🌿 Your Prakriti: ${r.dominant.map(x => DOSHA_META[x].name).join('-')}`);
    }
  };

  return (
    <div className="card quiz-card mt-1">
      <div className="flex items-center justify-between">
        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-muted)', letterSpacing: '0.05em' }}>DISCOVER YOUR PRAKRITI · {step + 1}/{PRAKRITI_QUIZ.length}</div>
        {step > 0 && <button className="link-btn" onClick={() => setStep(s => s - 1)}>Back</button>}
      </div>
      <div className="progress-track mt-2"><motion.div className="progress-fill" style={{ background: 'var(--color-primary)' }} animate={{ width: `${((step + 1) / PRAKRITI_QUIZ.length) * 100}%` }} /></div>
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.22 }}>
          <div className="font-display" style={{ fontSize: 21, fontWeight: 800, marginTop: 14 }}>{q.q}</div>
          <div className="hi" style={{ fontSize: 13.5, color: 'var(--color-muted)', fontWeight: 600 }}>{q.qHi}</div>
          <div className="flex flex-col gap-2 mt-3">
            {(Object.keys(q.options) as Dosha[]).map(d => (
              <motion.button key={d} whileTap={{ scale: 0.97 }} className={`quiz-opt ${answers[q.id] === d ? 'on' : ''}`} onClick={() => choose(d)}>
                <span className="quiz-emoji" style={{ background: DOSHA_META[d].soft }}>{DOSHA_META[d].emoji}</span>
                <span className="flex-1">{q.options[d]}</span>
              </motion.button>
            ))}
          </div>
        </motion.div>
      </AnimatePresence>
      <p style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, marginTop: 12, marginBottom: 0 }}>
        A quick self-check, not a diagnosis. A registered vaidya can assess your Prakriti in detail (pulse, tongue, history).
      </p>
    </div>
  );
}

function PrakritiResultView({ result, onRetake, onAsk }: { result: PrakritiResult; onRetake: () => void } & Pick<Props, 'onAsk'>) {
  const main = result.dominant[0];
  const meta = DOSHA_META[main];
  return (
    <div className="mt-1">
      <div className="card prakriti-card" style={{ background: `linear-gradient(160deg, ${meta.soft}, #fff 70%)` }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-muted)', letterSpacing: '0.05em' }}>YOUR PRAKRITI · आपकी प्रकृति</div>
        <div className="font-display" style={{ fontSize: 28, fontWeight: 800, color: meta.color, lineHeight: 1.1, marginTop: 4 }}>
          {result.dominant.map(d => `${DOSHA_META[d].emoji} ${DOSHA_META[d].name}`).join(' – ')}
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-ink-2)' }}>{meta.elements} · <span className="hi">{result.dominant.map(d => DOSHA_META[d].nameHi).join('-')}</span></div>
        <div className="flex flex-col gap-2 mt-4">
          {(['vata', 'pitta', 'kapha'] as Dosha[]).map((d, i) => (
            <div key={d} className="flex items-center gap-2">
              <span style={{ width: 62, fontSize: 13, fontWeight: 800 }}>{DOSHA_META[d].emoji} {DOSHA_META[d].name}</span>
              <div className="progress-track flex-1" style={{ height: 10 }}>
                <motion.div className="progress-fill" style={{ background: DOSHA_META[d].color }} initial={{ width: 0 }} animate={{ width: `${Math.max(3, result[d])}%` }} transition={{ delay: 0.15 * i, duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
              </div>
              <span style={{ width: 36, textAlign: 'right', fontSize: 12.5, fontWeight: 800, color: 'var(--color-muted)' }}>{result[d]}%</span>
            </div>
          ))}
        </div>
        <p style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-ink-2)', margin: '14px 0 0' }}>{meta.nature}</p>
      </div>

      <div className="section-head"><h2 className="section-title">Stay in balance <small>संतुलन कैसे रखें</small></h2></div>
      <div className="card" style={{ padding: 6 }}>
        {meta.balance.map((b, i) => <div key={b} className="routine-row"><span className="routine-dot" style={{ background: meta.soft, color: meta.color }}>{i + 1}</span> {b}</div>)}
      </div>
      <div className="grid grid-cols-1 gap-2 mt-3">
        <div className="mini-card"><div className="mini-label">🍲 Foods that suit you</div><div style={{ fontSize: 13.5, fontWeight: 600 }}>{meta.foods}</div></div>
        <div className="mini-card"><div className="mini-label">🧘 Yoga that suits you</div><div style={{ fontSize: 13.5, fontWeight: 600 }}>{meta.yoga}</div></div>
      </div>
      <div className="flex gap-2 mt-4">
        <button className="btn btn-ghost btn-sm flex-1" style={{ minHeight: 46 }} onClick={onRetake}><RotateCcw size={15} /> Retake</button>
        <button className="btn btn-primary btn-sm flex-1" style={{ minHeight: 46 }} onClick={() => onAsk('vaidya', `My Prakriti is ${describePrakriti(result)}. Give me a diet and daily routine for my body type and conditions.`)}>
          <MessageCircle size={15} /> Plan for my type
        </button>
      </div>
    </div>
  );
}

// ─── Consultants: AI care team + certified practitioners ──────────────

function ConsultTab(p: Props) {
  const [copied, setCopied] = useState(false);
  const consultants: { agent: AgentId; tag: string; ask: string }[] = [
    { agent: 'vaidya', tag: 'Ayurveda · Diet · Nuskhe', ask: 'I want an Ayurvedic consultation for my conditions' },
    { agent: 'yoga', tag: 'Yoga therapy · Pranayama', ask: 'I want a yoga therapy plan for my conditions' },
    { agent: 'mind', tag: 'Meditation · Sleep · Stress', ask: 'Teach me a calming meditation for today' },
  ];

  const summary = useMemo(() => {
    const ctx = p.context;
    const conds = p.profile.conditions.map(c => condInfo(c)?.label || c).join(', ') || 'General wellness';
    const lines = [
      `Health summary for my Ayurveda / yoga consultation — ${p.profile.name}${p.profile.age ? `, ${p.profile.age} yrs` : ''}${p.profile.gender ? `, ${p.profile.gender}` : ''}`,
      `Conditions: ${conds}`,
      ctx.prakriti ? `Prakriti (self-assessed): ${ctx.prakriti}` : '',
      ctx.metrics.length ? `Latest readings: ${ctx.metrics.map(m => `${m.label} ${m.latest} ${m.unit}`).join('; ')}` : '',
      `Plan adherence this week: ${ctx.weekAdherencePct}% · streak ${ctx.streakDays} days`,
      'Questions: Which remedies are safe with my current medicines? What should I change first?',
      '(Prepared with Medha — guidance, not a diagnosis.)',
    ];
    return lines.filter(Boolean).join('\n');
  }, [p.context, p.profile]);

  const share = async () => {
    try {
      if (navigator.share) { await navigator.share({ title: 'My health summary', text: summary }); return; }
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch { /* cancelled */ }
  };

  return (
    <div className="mt-1">
      <div className="section-head" style={{ marginTop: 6 }}><h2 className="section-title">AI healing consultants <small>AI परामर्शदाता · 24×7</small></h2></div>
      <div className="flex flex-col gap-2">
        {consultants.map((c, i) => {
          const a = AGENTS[c.agent];
          return (
            <motion.div key={c.agent} className="consultant-card" style={{ ['--ac' as string]: a.color, ['--as' as string]: a.soft }}
              initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { delay: i * 0.06 } }}>
              <AgentAvatar agent={c.agent} size={50} live />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5"><span style={{ fontSize: 15.5, fontWeight: 800 }}>{a.name}</span><span className="hi" style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>{a.nameHi}</span></div>
                <div style={{ fontSize: 12, fontWeight: 800, color: a.color }}>{c.tag}</div>
                <div className="online-dot">Available now</div>
              </div>
              <button className="btn btn-sm" style={{ background: a.color, color: '#fff' }} onClick={() => p.onAsk(c.agent, c.ask)}><MessageCircle size={14} /> Chat</button>
            </motion.div>
          );
        })}
      </div>

      <button className="voice-consult-card tap mt-3" onClick={() => p.onVoice('ayurveda')}>
        <div className="vc-orb"><Mic size={24} /></div>
        <div className="flex-1 text-left">
          <div style={{ fontSize: 15.5, fontWeight: 800 }}>Ayurveda & yoga voice consult</div>
          <div style={{ fontSize: 12.5, fontWeight: 600, opacity: 0.9 }}>Talk in Hinglish — remedies and yoga you discuss appear as cards to add to your plan.</div>
        </div>
        <ChevronRight size={20} />
      </button>

      <div className="section-head"><h2 className="section-title">Certified practitioners <small>प्रमाणित वैद्य और योग चिकित्सक</small></h2></div>
      <div className="card">
        <div className="flex gap-2"><BadgeCheck size={20} color="var(--color-primary)" className="shrink-0" /><div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-ink-2)' }}>
          For herbs, Panchakarma or long-term treatment, see a <strong>registered Ayurvedic doctor (BAMS / MD Ayurveda)</strong> registered with NCISM or your State Board, and a yoga therapist certified by the <strong>Yoga Certification Board (Ministry of AYUSH)</strong>.
        </div></div>
        <div className="flex gap-2 mt-3"><Leaf size={20} color="var(--color-primary)" className="shrink-0" /><div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-ink-2)' }}>
          Free government tele-consultation is available on <strong>eSanjeevani</strong>.
        </div></div>
        <a className="btn btn-ghost btn-sm btn-block mt-3" href="https://esanjeevani.mohfw.gov.in" target="_blank" rel="noreferrer">Open eSanjeevani <ExternalLink size={14} /></a>
      </div>

      <div className="card mt-3" style={{ background: 'var(--color-primary-50)', borderColor: 'var(--color-primary-100)' }}>
        <div style={{ fontSize: 14.5, fontWeight: 800 }}>Take your health summary to the consult</div>
        <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--color-ink-2)', marginTop: 2 }}>Conditions, Prakriti, latest readings and your questions, ready to share on WhatsApp or show your vaidya.</div>
        <pre className="summary-pre">{summary}</pre>
        <button className="btn btn-primary btn-sm btn-block" onClick={share}>
          {copied ? <><Check size={15} /> Copied</> : typeof navigator !== 'undefined' && 'share' in navigator ? <><Share2 size={15} /> Share summary</> : <><Copy size={15} /> Copy summary</>}
        </button>
      </div>
    </div>
  );
}
