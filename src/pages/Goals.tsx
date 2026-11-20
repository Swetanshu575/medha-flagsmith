import { useMemo, useState } from 'react';
import { Flame, Loader2, Plus, Sparkles, Trash2, MessageCircle } from 'lucide-react';
import { ProgressRing, Sparkline, WeekBars } from '../components/Charts';
import { AgentAvatar, ProfileButton } from '../components/ui';
import type { AgentId, PatientContext } from '../lib/agents';
import {
  METRICS, dayCompletion, lastNDays,
  type DayLog, type GoalProgress, type HealthScore, type MetricKey, type MetricLog, type PlanItem,
} from '../lib/carePlan';
import { CONDITIONS_CATALOG } from '../lib/medicalData';
import { post, type UserProfile } from '../lib/store';

interface Insight { headline: string; wins: string[]; focus: string[]; offline?: boolean }

interface Props {
  profile: UserProfile;
  plan: PlanItem[];
  days: DayLog;
  goals: GoalProgress[];
  score: HealthScore;
  streak: number;
  logs: MetricLog[];
  context: PatientContext;
  onLog: (m: MetricKey) => void;
  onDeleteLog: (id: string) => void;
  onOpenAgent: (a: AgentId) => void;
  onOpenProfile: () => void;
}

const STATUS_TEXT = {
  achieved: '✓ Achieved',
  on_track: '↗ On track',
  attention: '! Needs focus',
  not_started: '○ Not started',
} as const;

export default function Goals({ profile, plan, days, goals, score, streak, logs, context, onLog, onDeleteLog, onOpenAgent, onOpenProfile }: Props) {
  const [insight, setInsight] = useState<Insight | null>(null);
  const [loading, setLoading] = useState(false);

  const week = useMemo(() => lastNDays(7).map((d, i, arr) => ({
    date: d,
    label: i === arr.length - 1 ? 'Today' : new Date(d + 'T00:00').toLocaleDateString(undefined, { weekday: 'short' }),
    value: dayCompletion(plan, days[d]),
    isToday: i === arr.length - 1,
  })), [plan, days]);

  const grouped = useMemo(() => {
    const map = new Map<string, GoalProgress[]>();
    for (const g of goals) {
      const list = map.get(g.goal.condition) || [];
      list.push(g);
      map.set(g.goal.condition, list);
    }
    return [...map.entries()];
  }, [goals]);

  const recent = useMemo(() => [...logs].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6), [logs]);
  const achieved = goals.filter(g => g.status === 'achieved').length;

  const getInsight = async () => {
    setLoading(true);
    const data = await post<Insight>('/api/agents/insight', { context });
    setInsight(data || { headline: 'Could not reach your coach right now — try again in a moment.', wins: [], focus: [] });
    setLoading(false);
  };

  const parts = [
    { label: 'Today’s plan', value: score.today, color: 'var(--color-primary)' },
    { label: '7-day consistency', value: score.week, color: 'var(--color-saffron)' },
    { label: 'Health markers', value: score.markers, color: 'var(--color-sky)' },
  ];

  return (
    <div className="page">
      <div className="topbar" style={{ paddingTop: 8 }}>
        <div className="flex-1">
          <h1 className="page-title">My Goals</h1>
          <p className="page-sub hi">मेरे लक्ष्य और प्रगति</p>
        </div>
        <span className="chip" style={{ background: 'var(--color-saffron-50)', color: '#A65A14', padding: '8px 12px' }}>
          <Flame size={15} fill="#E8862A" color="#E8862A" /> {streak}-day streak
        </span>
        <ProfileButton name={profile.name} onClick={onOpenProfile} />
      </div>

      {/* score */}
      <div className="card flex items-center gap-4">
        <ProgressRing value={score.score / 100} size={112} stroke={10}>
          <div>
            <div className="font-display" style={{ fontSize: 34, fontWeight: 800, lineHeight: 1 }}>{score.score}</div>
            <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--color-muted)', letterSpacing: '0.08em' }}>HEALTH SCORE</div>
          </div>
        </ProgressRing>
        <div className="flex-1 min-w-0">
          {parts.map(p => (
            <div key={p.label} className="mb-2.5 last:mb-0">
              <div className="flex justify-between" style={{ fontSize: 12.5, fontWeight: 800 }}>
                <span style={{ color: 'var(--color-ink-2)' }}>{p.label}</span>
                <span>{Math.round(p.value * 100)}%</span>
              </div>
              <div className="progress-track mt-1"><div className="progress-fill" style={{ width: `${Math.max(3, p.value * 100)}%`, background: p.color }} /></div>
            </div>
          ))}
        </div>
      </div>

      {/* week */}
      <div className="section-head">
        <h2 className="section-title">This week <small>इस हफ़्ते का प्लान</small></h2>
        <span className="chip badge-soft">{Math.round(score.week * 100)}% avg</span>
      </div>
      <div className="card" style={{ paddingTop: 22 }}>
        <WeekBars data={week} />
      </div>

      {/* AI insight */}
      <div className="card mt-3" style={{ background: 'linear-gradient(160deg, #FFFBF0, #FBF3DF)', borderColor: '#F0E2BC' }}>
        <div className="flex items-center gap-2.5">
          <AgentAvatar agent="coach" size={38} live={loading} />
          <div className="flex-1">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>Lakshya Coach</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#8C6A0A' }}>Weekly AI insight · साप्ताहिक विश्लेषण</div>
          </div>
        </div>
        {insight ? (
          <div className="mt-3" style={{ animation: 'pageIn .4s var(--ease-out) both' }}>
            <div className="font-display" style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.3 }}>{insight.headline}</div>
            {insight.wins.length > 0 && (
              <div className="mt-2.5">
                <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--color-good)', letterSpacing: '0.05em' }}>WINS</div>
                {insight.wins.map((w, i) => <div key={i} style={{ fontSize: 13.5, fontWeight: 600, marginTop: 3 }}>✅ {w}</div>)}
              </div>
            )}
            {insight.focus.length > 0 && (
              <div className="mt-2.5">
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#A65A14', letterSpacing: '0.05em' }}>FOCUS FOR NEXT 7 DAYS</div>
                {insight.focus.map((f, i) => <div key={i} style={{ fontSize: 13.5, fontWeight: 600, marginTop: 3 }}>🎯 {f}</div>)}
              </div>
            )}
            <div className="flex gap-2 mt-3">
              <button className="btn btn-sm btn-ghost" onClick={getInsight} disabled={loading}>{loading ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Refresh</button>
              <button className="btn btn-sm btn-ghost" onClick={() => onOpenAgent('coach')}><MessageCircle size={14} /> Discuss</button>
            </div>
          </div>
        ) : (
          <button className="btn btn-block mt-3" onClick={getInsight} disabled={loading} style={{ background: '#B8860B', color: '#fff' }}>
            {loading ? <><Loader2 size={17} className="spin" /> Analysing your week…</> : <><Sparkles size={17} /> Get my weekly insight</>}
          </button>
        )}
      </div>

      {/* goals by condition */}
      <div className="section-head">
        <h2 className="section-title">Your goals <small>{achieved} of {goals.length} achieved</small></h2>
      </div>
      <div className="flex flex-col gap-4">
        {grouped.map(([cond, list]) => {
          const c = CONDITIONS_CATALOG.find(x => x.key === cond);
          return (
            <div key={cond}>
              <div className="flex items-center gap-2 mb-2">
                <span className="chip" style={{ background: c?.colorLight, color: c?.color }}>{c?.emoji} {c?.label}</span>
                <span className="hi" style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>{c?.labelHi}</span>
              </div>
              <div className="flex flex-col gap-2.5">
                {list.map(gp => <GoalCard key={gp.goal.id} gp={gp} onLog={onLog} />)}
              </div>
            </div>
          );
        })}
      </div>

      {/* recent readings */}
      <div className="section-head">
        <h2 className="section-title">Recent readings <small>हाल की रीडिंग</small></h2>
      </div>
      {recent.length === 0 ? (
        <div className="card text-center" style={{ fontSize: 13.5, color: 'var(--color-muted)', fontWeight: 700 }}>
          No readings yet. Tap “Log” on any goal above to add your first one.
        </div>
      ) : (
        <div className="card" style={{ padding: '6px 14px' }}>
          {recent.map((l, i) => {
            const def = METRICS[l.metric];
            return (
              <div key={l.id} className="flex items-center gap-3" style={{ padding: '10px 0', borderTop: i ? '1px solid var(--color-line-2)' : 0 }}>
                <span style={{ fontSize: 20 }}>{def.emoji}</span>
                <div className="flex-1">
                  <div style={{ fontSize: 14, fontWeight: 800 }}>{l.value} {def.unit} <span style={{ fontWeight: 700, color: 'var(--color-muted)', fontSize: 12.5 }}>· {def.label}</span></div>
                  <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>{new Date(l.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</div>
                </div>
                <button className="icon-btn" style={{ width: 34, height: 34 }} onClick={() => { if (confirm('Delete this reading?')) onDeleteLog(l.id); }} aria-label={`Delete ${def.label} reading`}>
                  <Trash2 size={15} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <p style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, marginTop: 18 }}>
        Targets are general guidelines for {profile.name.split(' ')[0] || 'you'} — your doctor may set personal targets.
      </p>
    </div>
  );
}

function GoalCard({ gp, onLog }: { gp: GoalProgress; onLog: (m: MetricKey) => void }) {
  const { goal } = gp;
  const color = gp.status === 'achieved' ? 'var(--color-good)' : gp.status === 'attention' ? 'var(--color-saffron)' : 'var(--color-primary)';
  const def = goal.metric ? METRICS[goal.metric] : null;
  const days = lastNDays(7);
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div style={{ fontSize: 14.5, fontWeight: 800, lineHeight: 1.3 }}>{goal.title}</div>
          <div className="hi" style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>{goal.titleHi}</div>
        </div>
        <span className={`status status-${gp.status}`}>{STATUS_TEXT[gp.status]}</span>
      </div>

      <div style={{ fontSize: 12.5, color: 'var(--color-ink-2)', fontWeight: 600, margin: '6px 0 10px' }}>{goal.why}</div>

      {goal.kind === 'habit' && gp.week && (
        <div className="flex items-center justify-between gap-2">
          <div className="week-dots" aria-label={gp.label}>
            {gp.week.map((on, i) => (
              <span key={i} className={on ? 'on' : ''} title={days[i]}>
                {new Date(days[i] + 'T00:00').toLocaleDateString(undefined, { weekday: 'narrow' })}
              </span>
            ))}
          </div>
          <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--color-muted)' }}>{gp.label}</span>
        </div>
      )}

      {goal.kind === 'metric' && def && (
        <div className="flex items-center gap-3">
          <div className="flex-1 min-w-0">
            {gp.latest !== undefined ? (
              <>
                <div className="font-display" style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>
                  {gp.latest} <span style={{ fontSize: 13, color: 'var(--color-muted)' }}>{def.unit}</span>
                </div>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--color-muted)', marginTop: 3 }}>{gp.label.split('·')[1]?.trim()}</div>
              </>
            ) : (
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-muted)' }}>{gp.label}</div>
            )}
          </div>
          {gp.series && gp.series.length > 0 && <Sparkline values={gp.series.slice(-10)} target={gp.target} color={color} unit={def.unit} width={110} />}
          <button className="btn btn-sm btn-ghost" onClick={() => onLog(goal.metric!)}><Plus size={14} /> Log</button>
        </div>
      )}

      <div className="progress-track mt-3"><div className="progress-fill" style={{ width: `${Math.max(3, gp.progress * 100)}%`, background: color }} /></div>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--color-muted)', marginTop: 4 }}>Horizon: {goal.horizon}</div>
    </div>
  );
}
