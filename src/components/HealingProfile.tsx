import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Check, Clock, Leaf, ShieldCheck } from 'lucide-react';
import { Sparkline } from './Charts';
import { describeTarget, type MetricLog } from '../lib/carePlan';
import type { CareAction } from '../lib/careActions';
import { CONDITIONS_CATALOG } from '../lib/medicalData';
import { DOSHA_META, type Dosha } from '../lib/remedies';
import {
  MEDICINE_CLASSES, effectMap, labTrends, myRemedies, spacingNotes, vikritiFrom, type LabTrend,
} from '../lib/healing';
import type { UserProfile } from '../lib/store';

interface Props {
  profile: UserProfile;
  logs: MetricLog[];
  actions: CareAction[];
  onUpdate: (p: UserProfile) => void;
  onTakeQuiz: () => void;
  onLogReading: () => void;
}

const DOSHAS: Dosha[] = ['vata', 'pitta', 'kapha'];
const sub = { fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 } as const;
const title = { fontSize: 14.5, fontWeight: 800 } as const;

export function HealingProfile({ profile, logs, actions, onUpdate, onTakeQuiz, onLogReading }: Props) {
  const pk = profile.prakriti;
  const vk = vikritiFrom(profile.conditions, logs);
  const trends = labTrends(logs);
  const meds = profile.medicines ?? [];
  const { remedies, fromPlan } = myRemedies(actions, profile.conditions);
  const warnings = effectMap(meds, remedies);
  const spacing = spacingNotes(remedies, meds);

  const toggleMed = (id: string) =>
    onUpdate({ ...profile, medicines: meds.includes(id) ? meds.filter(m => m !== id) : [...meds, id] });

  return (
    <>
      {/* ── 1. Prakriti (born with) vs Vikriti (right now) ── */}
      <div className="card">
        <div style={title}>Dosha balance · दोष संतुलन</div>
        <div style={sub}>Prakriti is the body type you were born with. Vikriti is where your body is right now.</div>

        {!pk && !vk ? (
          <button className="btn btn-sm btn-block mt-3" onClick={onTakeQuiz}><Leaf size={15} /> Take the Prakriti quiz</button>
        ) : (
          <>
            <div className="flex gap-3 mt-3" style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--color-muted)' }}>
              <span className="flex items-center gap-1"><Swatch solid /> Prakriti</span>
              <span className="flex items-center gap-1"><Swatch /> Vikriti (now)</span>
            </div>
            <div className="flex flex-col gap-2.5 mt-2">
              {DOSHAS.map(d => (
                <DoshaRow key={d} dosha={d} prakriti={pk?.[d]} vikriti={vk?.split[d]} />
              ))}
            </div>
            {vk && pk && (
              <p style={{ ...sub, marginTop: 10, marginBottom: 0 }}>
                {imbalanceLine(pk, vk.split)}
                {vk.reasons.length > 0 && <> Based on: {vk.reasons.slice(0, 3).join(', ')}.</>}
              </p>
            )}
            {!pk && <button className="link-btn mt-2" onClick={onTakeQuiz}>Take the Prakriti quiz to compare →</button>}
          </>
        )}
      </div>

      {/* ── 2. Lab & vitals trends with target bands ── */}
      <div className="card mt-3" style={{ padding: 6 }}>
        <div style={{ ...title, padding: '8px 10px 2px' }}>Reports & vitals · रिपोर्ट</div>
        <div style={{ ...sub, padding: '0 10px 6px' }}>The green band is the healthy target.</div>
        {trends.length === 0 ? (
          <button className="row-btn" onClick={onLogReading}>
            <div className="row-icon">🧪</div>
            <div className="flex-1" style={sub}>No readings yet. Log your sugar, BP or a lab value to start your graph.</div>
            <ArrowRight size={17} color="var(--color-muted)" />
          </button>
        ) : (
          trends.map(t => <TrendRow key={t.def.key} t={t} />)
        )}
      </div>

      {/* ── 3. Medicines ⇄ herbs ── */}
      <div className="card mt-3">
        <div style={title}>Medicines & herbs · दवा और जड़ी-बूटी</div>
        <div style={sub}>Tap the kinds of medicine you take. We check them against your remedies.</div>
        <div className="flex flex-wrap gap-1.5 mt-2.5">
          {MEDICINE_CLASSES.map(m => (
            <button key={m.id} className={`filter-chip ${meds.includes(m.id) ? 'on' : ''}`} onClick={() => toggleMed(m.id)} aria-pressed={meds.includes(m.id)}>
              {m.emoji} {m.label}
            </button>
          ))}
        </div>

        <div className="divider" />
        <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--color-muted)', marginBottom: 6 }}>
          {fromPlan ? 'Remedies in your plan' : 'Remedies suggested for you'}
        </div>

        {meds.length === 0 ? (
          <p style={{ ...sub, margin: 0 }}>Pick your medicines above to see which remedies need care.</p>
        ) : warnings.length === 0 && spacing.length === 0 ? (
          <div className="flex items-center gap-2" style={{ fontSize: 13, fontWeight: 700, color: 'var(--color-good)' }}>
            <ShieldCheck size={17} /> No known clashes between these remedies and your medicines.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {warnings.map(w => (
              <div key={`${w.medicine.id}:${w.remedy.id}`} className="flex gap-2.5" style={{ padding: 10, borderRadius: 12, background: w.strong ? '#FDECEA' : '#FFF6E5' }}>
                <AlertTriangle size={17} color={w.strong ? '#C0392B' : '#B8860B'} style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 }}>
                  <b>{w.remedy.emoji} {w.remedy.name}</b> + <b>{w.medicine.label}</b>
                  {w.remedy.doctorOk && <span className="chip" style={{ marginLeft: 6, fontSize: 10.5, padding: '2px 7px', background: '#C0392B', color: '#fff' }}>Doctor’s OK</span>}
                  <div>{w.text}</div>
                </div>
              </div>
            ))}
            {spacing.map(r => (
              <div key={`gap:${r.id}`} className="flex gap-2.5" style={{ padding: 10, borderRadius: 12, background: 'var(--color-primary-50)' }}>
                <Clock size={16} color="var(--color-primary)" style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.45 }}><b>{r.emoji} {r.name}</b> — {r.interactions}</div>
              </div>
            ))}
          </div>
        )}

        {remedies.length > 0 && (
          <div className="flex flex-col gap-1.5 mt-3">
            {remedies.slice(0, 6).map(r => {
              const helps = r.conditions.filter(c => profile.conditions.includes(c))
                .map(c => CONDITIONS_CATALOG.find(x => x.key === c)?.label).filter(Boolean);
              const flagged = warnings.some(w => w.remedy.id === r.id);
              return (
                <div key={r.id} className="flex items-center gap-2" style={{ fontSize: 12.5, fontWeight: 700 }}>
                  <span style={{ fontSize: 17 }}>{r.emoji}</span>
                  <span className="flex-1 min-w-0 truncate">{r.name} <span style={{ color: 'var(--color-muted)', fontWeight: 600 }}>{helps.length ? `→ ${helps.join(', ')}` : ''}</span></span>
                  {flagged ? <AlertTriangle size={14} color="#B8860B" /> : meds.length > 0 && <Check size={14} color="var(--color-good)" />}
                </div>
              );
            })}
          </div>
        )}
        <p style={{ ...sub, fontSize: 11.5, marginTop: 10, marginBottom: 0 }}>Never stop or change a medicine on your own — show this to your doctor.</p>
      </div>
    </>
  );
}

function Swatch({ solid }: { solid?: boolean }) {
  return <span style={{ width: 14, height: 8, borderRadius: 3, background: solid ? 'var(--color-ink)' : 'transparent', border: '2px solid var(--color-ink)', opacity: solid ? 0.75 : 0.6 }} />;
}

function DoshaRow({ dosha, prakriti, vikriti }: { dosha: Dosha; prakriti?: number; vikriti?: number }) {
  const m = DOSHA_META[dosha];
  const bar = (v: number | undefined, solid: boolean) => (
    <div style={{ height: 9, borderRadius: 5, background: 'var(--color-line-2)', overflow: 'hidden' }}>
      {v !== undefined && (
        <div style={{
          width: `${Math.max(2, v)}%`, height: '100%', borderRadius: 5,
          background: solid ? m.color : `repeating-linear-gradient(135deg, ${m.color} 0 4px, ${m.color}88 4px 8px)`,
          transition: 'width 0.9s cubic-bezier(0.22, 1, 0.36, 1)',
        }} />
      )}
    </div>
  );
  return (
    <div className="flex items-center gap-2.5">
      <span style={{ width: 62, fontSize: 12.5, fontWeight: 800, color: m.color }}>{m.emoji} {m.name}</span>
      <div className="flex-1 flex flex-col gap-1">
        {bar(prakriti, true)}
        {bar(vikriti, false)}
      </div>
      <span style={{ width: 54, textAlign: 'right', fontSize: 11.5, fontWeight: 800, color: 'var(--color-muted)' }}>
        {prakriti ?? '–'} / {vikriti ?? '–'}%
      </span>
    </div>
  );
}

function imbalanceLine(pk: Record<Dosha, number>, vk: Record<Dosha, number>) {
  const [d, gap] = DOSHAS.map(x => [x, vk[x] - pk[x]] as const).sort((a, b) => b[1] - a[1])[0];
  if (gap < 10) return 'Your body is close to its natural balance. 🌿';
  return `${DOSHA_META[d].name} is ${gap}% higher than your nature — your healing plan focuses on calming it.`;
}

function TrendRow({ t }: { t: LabTrend }) {
  const Dir = t.latest < t.first ? ArrowDownRight : t.latest > t.first ? ArrowUpRight : ArrowRight;
  const status = t.ok ? 'In target' : t.target.min !== undefined && t.latest < t.target.min ? 'Below target' : 'Above target';
  const dirColor = t.direction === 'better' ? 'var(--color-good)' : t.direction === 'worse' ? '#C0392B' : 'var(--color-muted)';
  const since = new Date(t.dates[0]).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  return (
    <div className="row-btn" style={{ cursor: 'default', alignItems: 'center' }}>
      <div className="flex-1 min-w-0">
        <div style={{ fontSize: 13.5, fontWeight: 800 }}>{t.def.emoji} {t.def.label}</div>
        <div className="flex items-baseline gap-1.5 mt-0.5">
          <b className="font-display" style={{ fontSize: 19 }}>{t.latest}</b>
          <span style={sub}>{t.def.unit}</span>
          {t.direction && <Dir size={15} color={dirColor} aria-label={`getting ${t.direction}`} />}
        </div>
        <div style={{ ...sub, fontSize: 11 }}>
          <span style={{ color: t.ok ? 'var(--color-good)' : '#B8860B', fontWeight: 800 }}>{status}</span>
          {' · '}target {describeTarget(t.target, t.def.unit)}
          {t.values.length > 1 && <> · since {since}</>}
        </div>
      </div>
      <Sparkline values={t.values} target={t.target} color={t.ok ? 'var(--color-good)' : 'var(--color-primary)'} width={128} height={52} unit={t.def.unit} />
    </div>
  );
}
