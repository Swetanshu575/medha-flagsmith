import { useState } from 'react';
import { motion } from 'motion/react';
import { CalendarClock, ChevronDown, Download, FileText, Leaf, Play, Salad, Stethoscope } from 'lucide-react';
import { authedUrl } from '../lib/auth';
import type { ToolUi } from '../lib/store';

type Chart = Extract<ToolUi, { type: 'routineChart' }>['chart'];
type Diet = Extract<ToolUi, { type: 'dietPlan' }>['plan'];
type Yoga = Extract<ToolUi, { type: 'yogaPlan' }>['plan'];

const CAT: Record<string, { label: string; color: string; soft: string }> = {
  wake: { label: 'Wake', color: '#B8860B', soft: '#FBF3DF' },
  hygiene: { label: 'Self-care', color: '#8B5E3C', soft: '#F6ECE2' },
  hydration: { label: 'Water', color: '#2F6FD0', soft: '#E6EFFC' },
  monitor: { label: 'Check', color: '#C93B3B', soft: '#FDECEC' },
  medicine: { label: 'Medicine', color: '#C93B3B', soft: '#FDECEC' },
  yoga: { label: 'Yoga', color: '#E07A2E', soft: '#FFF0E2' },
  breath: { label: 'Pranayama', color: '#3F7FD6', soft: '#E7F0FC' },
  walk: { label: 'Walk', color: '#1F8A70', soft: '#E2F4EE' },
  meal: { label: 'Meal', color: '#C26A1B', soft: '#FFF0E2' },
  remedy: { label: 'Remedy', color: '#6B7F2A', soft: '#F1F5E1' },
  mind: { label: 'Mind', color: '#7A5FC2', soft: '#EFEAFB' },
  sleep: { label: 'Sleep', color: '#4B5B8A', soft: '#E9ECF6' },
};

const PART = (time: string) => {
  const h = Number(time.slice(0, 2));
  return h < 12 ? 'Morning · सुबह' : h < 17 ? 'Afternoon · दोपहर' : h < 21 ? 'Evening · शाम' : 'Night · रात';
};

function ModeChip({ mode }: { mode: string }) {
  const ayur = mode === 'ayurveda';
  return (
    <span className="tool-chip" style={{ background: ayur ? '#FFF0E2' : '#E2F4EE', color: ayur ? '#A4531A' : '#0F5A46' }}>
      {ayur ? <Leaf size={11} /> : <Stethoscope size={11} />} {ayur ? 'Ayurveda' : 'Medical'}
    </span>
  );
}

function PdfLink({ kind, mode, label }: { kind: 'health' | 'yoga'; mode: string; label: string }) {
  return (
    <a className="btn btn-sm btn-ghost" href={authedUrl(`/api/report-pdf/${kind}?mode=${mode}`)} download style={{ textDecoration: 'none' }} onClick={e => e.stopPropagation()}>
      <Download size={14} /> {label}
    </a>
  );
}

export function RoutineChartCard({ chart, onPlay }: { chart: Chart; onPlay?: (ids: string[]) => void }) {
  const [all, setAll] = useState(false);
  const rows = all ? chart.rows : chart.rows.slice(0, 7);
  let lastPart = '';
  return (
    <motion.div className="tool-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="tool-head">
        <span className="tool-icon"><CalendarClock size={18} /></span>
        <div className="flex-1 min-w-0">
          <div className="tool-title">{chart.title}</div>
          <div className="tool-sub">Wake {chart.wake} · sleep {chart.sleep} · {chart.rows.length} steps · saved</div>
        </div>
        <ModeChip mode={chart.mode} />
      </div>
      <ol className="routine-list">
        {rows.map((r, i) => {
          const part = PART(r.time);
          const showPart = part !== lastPart;
          lastPart = part;
          const c = CAT[r.category] || CAT.mind;
          return (
            <li key={`${r.time}-${i}`}>
              {showPart && <div className="routine-part">{part}</div>}
              <div className="routine-row">
                <span className="routine-time">{r.time}</span>
                <span className="routine-dot" style={{ background: c.color, boxShadow: `0 0 0 4px ${c.soft}` }} />
                <div className="flex-1 min-w-0">
                  <div className="routine-name">{r.title}{r.minutes ? <small> · {r.minutes} min</small> : null}</div>
                  <div className="routine-detail">{r.detail}</div>
                </div>
                {onPlay && r.refIds?.length && (r.category === 'yoga' || r.category === 'breath') ? (
                  <button className="icon-btn" style={{ width: 32, height: 32, borderRadius: 10 }} onClick={() => onPlay(r.refIds!)} aria-label={`Start ${r.title}`}><Play size={14} /></button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {chart.rows.length > 7 && (
        <button className="tool-more" onClick={() => setAll(a => !a)}>
          {all ? 'Show less' : `Show all ${chart.rows.length} steps`} <ChevronDown size={14} style={{ transform: all ? 'rotate(180deg)' : undefined }} />
        </button>
      )}
      {all && (
        <div className="week-strip">
          {chart.weekly.map(w => <div key={w.day}><b>{w.day}</b><span>{w.plan}</span></div>)}
        </div>
      )}
      <div className="flex flex-wrap gap-2 mt-2">
        <PdfLink kind="health" mode={chart.mode} label="Full report PDF" />
        <PdfLink kind="yoga" mode={chart.mode} label="Yoga PDF" />
      </div>
      <p className="tool-note">{chart.disclaimer}</p>
    </motion.div>
  );
}

export function DietPlanCard({ plan }: { plan: Diet }) {
  return (
    <motion.div className="tool-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="tool-head">
        <span className="tool-icon"><Salad size={18} /></span>
        <div className="flex-1 min-w-0">
          <div className="tool-title">{plan.title}</div>
          <div className="tool-sub">{plan.mode === 'ayurveda' ? 'Ayurvedic dietitian · by dosha and agni' : 'Clinical dietitian · portions and timing'}</div>
        </div>
        <ModeChip mode={plan.mode} />
      </div>
      <div className="meal-grid">
        {plan.meals.map(m => (
          <div key={m.meal} className="meal-row">
            <span className="routine-time">{m.time}</span>
            <div className="flex-1 min-w-0">
              <div className="routine-name">{m.meal}</div>
              <div className="routine-detail">{m.options.join(' · ')}</div>
            </div>
          </div>
        ))}
      </div>
      <div className="chip-cols">
        <div><div className="chip-head good">Favour</div>{plan.favour.slice(0, 6).map(f => <span key={f} className="food-chip good">{f}</span>)}</div>
        <div><div className="chip-head bad">Limit</div>{plan.limit.slice(0, 6).map(f => <span key={f} className="food-chip bad">{f}</span>)}</div>
      </div>
      <ul className="tool-bullets">{plan.targets.slice(0, 4).map(t => <li key={t}>{t}</li>)}</ul>
      <p className="tool-note">{plan.notes[plan.notes.length - 1]}</p>
    </motion.div>
  );
}

export function YogaPlanCard({ plan, mode, onPlay }: { plan: Yoga; mode: string; onPlay?: (ids: string[]) => void }) {
  return (
    <motion.div className="tool-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="tool-head">
        <span className="tool-icon" style={{ background: '#FFF0E2', color: '#C2601A' }}>🧘</span>
        <div className="flex-1 min-w-0">
          <div className="tool-title">{plan.title}</div>
          <div className="tool-sub">{plan.items.length} practices · about {plan.totalMinutes} min a day</div>
        </div>
      </div>
      {plan.items.map(it => (
        <div key={it.id} className="yoga-row">
          <div className="flex-1 min-w-0">
            <div className="routine-name">{it.name}{it.sanskrit ? <small> · {it.sanskrit}</small> : null}</div>
            <div className="routine-detail">{it.category} · {it.minutes} min · {it.why}</div>
          </div>
          {onPlay && <button className="icon-btn" style={{ width: 34, height: 34, borderRadius: 10 }} onClick={() => onPlay([it.id])} aria-label={`Start ${it.name}`}><Play size={14} /></button>}
        </div>
      ))}
      <div className="flex flex-wrap gap-2 mt-2">
        {onPlay && <button className="btn btn-sm btn-primary" onClick={() => onPlay(plan.items.map(i => i.id))}><Play size={14} /> Start session</button>}
        <PdfLink kind="yoga" mode={mode} label="Yoga & exercise PDF" />
      </div>
    </motion.div>
  );
}

export function ReportCard({ kind, mode }: { kind: 'health' | 'yoga'; mode: string }) {
  return (
    <motion.div className="tool-card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
      <div className="tool-head">
        <span className="tool-icon"><FileText size={18} /></span>
        <div className="flex-1 min-w-0">
          <div className="tool-title">{kind === 'yoga' ? 'Yoga & exercise report' : 'Health report'} is ready</div>
          <div className="tool-sub">{kind === 'yoga' ? 'Asanas, steps, cautions and your practice charts' : 'Charts, trends, adherence, routine and diet plan'}</div>
        </div>
      </div>
      <a className="btn btn-primary btn-sm mt-2" href={authedUrl(`/api/report-pdf/${kind}?mode=${mode}`)} download style={{ textDecoration: 'none' }}>
        <Download size={14} /> Download PDF
      </a>
    </motion.div>
  );
}

export function ToolCard({ ui, mode, onPlay }: { ui: ToolUi; mode: string; onPlay?: (ids: string[]) => void }) {
  if (ui.type === 'routineChart') return <RoutineChartCard chart={ui.chart} onPlay={onPlay} />;
  if (ui.type === 'dietPlan') return <DietPlanCard plan={ui.plan} />;
  if (ui.type === 'yogaPlan') return <YogaPlanCard plan={ui.plan} mode={mode} onPlay={onPlay} />;
  return <ReportCard kind={ui.kind} mode={mode} />;
}
