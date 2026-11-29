// The consultation report, shown in one of two styles chosen by Flagsmith.
// plain     = the report as it always was.
// Explained = the SAME medical content, plus "why the AI flagged this" and an
//             estimated confidence for each risk signal. Nothing medical is added.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarCheck, Siren, X } from 'lucide-react';
import { EVENT_DOCTOR_BOOKED, EVENT_URGENT_CARE, STYLE_EXPLAINED, type ReportStyle } from './constants';
import { getReportStyle, track } from './flagsmith';

export interface ReportTwin {
  clinicalSnapshot?: { chiefConcerns?: string[]; reportedMetrics?: string[]; lifestyleSignals?: string[]; riskSignals?: string[] };
  carePlan?: string[];
}

// Placeholder lines such as "No numeric vitals captured" are not evidence.
const isPlaceholder = (s: string) => /^no\b|not yet captured|not captured/i.test(s.trim());
const STOP = new Set(['the', 'and', 'with', 'for', 'from', 'that', 'this', 'have', 'has', 'are', 'was', 'not', 'any', 'into', 'your', 'patient']);
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9ऀ-ॿ]+/).filter(w => w.length > 3 && !STOP.has(w)));

// Fallback explanation, built only from what this report already contains:
// the patient's own concerns/metrics/lifestyle lines that share keywords with the risk
// signal, and how long the conversation was. Confidence reflects how much evidence the
// AI had, not how serious anything is.
export function details(twin: ReportTwin) {
  const s = twin.clinicalSnapshot || {};
  return [...(s.chiefConcerns || []), ...(s.reportedMetrics || []), ...(s.lifestyleSignals || [])].filter(x => !isPlaceholder(x) && !/^general health consultation$/i.test(x.trim()));
}
export function explainRisk(risk: string, twin: ReportTwin, turns: number) {
  const pool = details(twin);
  const rw = words(risk);
  const support = isPlaceholder(risk) ? pool : pool.filter(item => [...words(item)].some(w => rw.has(w)));
  const score = support.length + (turns >= 8 ? 2 : turns >= 4 ? 1 : 0);
  const confidence = score >= 3 ? 'High' : score >= 1 ? 'Medium' : 'Low';
  const why = isPlaceholder(risk)
    ? `the AI found none of the warning signs (such as chest pain, breathing trouble or fainting) in your ${turns}-turn conversation${support.length ? `, which covered ${support.slice(0, 2).map(x => `"${x}"`).join(' and ')}` : ''}.`
    : support.length ? `you mentioned ${support.slice(0, 2).map(x => `"${x}"`).join(' and ')}.` : `it came from the conversation as a whole (${turns} turns); no single detail you gave supports it strongly.`;
  return { support, confidence, why } as const;
}

const badgeColor = { High: '#1d7a46', Medium: '#b4530a', Low: '#5b6472' } as const;

export default function ReportView({ reportId, twin, turns = 0 }: { reportId: string; twin: ReportTwin; turns?: number }) {
  const [style, setStyle] = useState<ReportStyle | null>(null);
  const [booking, setBooking] = useState<'closed' | 'form' | 'done'>('closed');
  const [urgent, setUrgent] = useState(false);
  const exposed = useRef(false);

  // Exposure fires once, when the report is actually shown. The ref guard stops
  // React StrictMode's double mount from counting the patient twice.
  useEffect(() => {
    if (exposed.current) return;
    exposed.current = true;
    getReportStyle().then(setStyle);
  }, []);

  if (!style) return <div style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600, marginTop: 10 }}>Loading report…</div>;
  const explained = style === STYLE_EXPLAINED;
  const snap = twin.clinicalSnapshot || {};

  const section = (label: string, items?: string[], risk = false) => items?.length ? (
    <div className="mt-2">
      <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--color-muted)', letterSpacing: '0.05em' }}>{label.toUpperCase()}</div>
      {items.slice(0, 4).map((it, i) => {
        if (!(risk && explained)) return <div key={i} style={{ fontSize: 13, fontWeight: 600 }}>• {it}</div>;
        const { confidence, why } = explainRisk(it, twin, turns);
        return (
          <div key={i} style={{ fontSize: 13, fontWeight: 600, margin: '4px 0' }}>
            • {it}{' '}
            <span title="AI confidence (estimate)" style={{ fontSize: 11, fontWeight: 800, color: '#fff', background: badgeColor[confidence], borderRadius: 10, padding: '1px 7px', whiteSpace: 'nowrap', display: 'inline-block', marginTop: 2 }}>
              AI confidence (estimate): {confidence}
            </span>
            <div style={{ fontSize: 12, color: 'var(--color-ink-2)', fontWeight: 600, marginLeft: 12 }}>
              Why the AI says this: {why}
            </div>
          </div>
        );
      })}
    </div>
  ) : null;

  return (
    <div style={{ marginTop: 10 }} onClick={e => e.stopPropagation()} data-report-style={style}>
      {explained && (
        <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 10, background: 'var(--color-primary-50, #eef7f3)', fontSize: 12.5, fontWeight: 600 }}>
          <b>How Dr. AI reached this report:</b> {turns} conversation turn{turns === 1 ? '' : 's'}; {details(twin).length ? <>details you gave: {details(twin).slice(0, 3).map(x => `"${x}"`).join(', ')}.</> : <>few specific details were captured, so treat this report as a starting point for a doctor.</>}
        </div>
      )}
      {section('Concerns', snap.chiefConcerns)}
      {section('Risk signals', snap.riskSignals, true)}
      {section('Care plan', twin.carePlan)}

      <div className="flex flex-wrap gap-2 mt-3">
        <button className="btn btn-primary btn-sm" onClick={() => setBooking('form')}><CalendarCheck size={15} /> Book a doctor</button>
        <button className="btn btn-ghost btn-sm" onClick={() => { setUrgent(true); void track(EVENT_URGENT_CARE, reportId); }}><Siren size={15} /> When to seek urgent care</button>
      </div>
      <p style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 700, margin: '8px 0 0' }}>Health guidance, not a diagnosis.</p>

      {urgent && (
        <div className="card" style={{ marginTop: 10, padding: 12, borderColor: '#b4530a' }}>
          <div className="flex items-center"><b style={{ flex: 1, fontSize: 13.5 }}>Seek urgent care now if you have:</b><button className="icon-btn" aria-label="Close" onClick={() => setUrgent(false)}><X size={16} /></button></div>
          <div style={{ fontSize: 13, fontWeight: 600 }}>• Chest pain or pressure<br />• Trouble breathing<br />• Fainting or confusion<br />• Sudden weakness, numbness or slurred speech</div>
          <div style={{ fontSize: 13, fontWeight: 800, marginTop: 6 }}>Call local emergency services (112 in India).</div>
        </div>
      )}

      {/* Portal: the report card is animated, which would trap a fixed overlay inside it. */}
      {booking !== 'closed' && createPortal(
        <div className="sheet-backdrop" onClick={() => setBooking('closed')}>
          <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="Book a doctor">
            {booking === 'form' ? (
              <form onSubmit={async e => { e.preventDefault(); await track(EVENT_DOCTOR_BOOKED, reportId, true); setBooking('done'); }}>
                <div className="font-display" style={{ fontSize: 18, fontWeight: 800 }}>Book a doctor</div>
                <p style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 700 }}>Demo booking. No real appointment is made and nothing is stored.</p>
                <div className="field"><label htmlFor="b-name">Name</label><input id="b-name" className="input" required /></div>
                <div className="field"><label htmlFor="b-phone">Phone</label><input id="b-phone" className="input" type="tel" required /></div>
                <div className="field"><label htmlFor="b-time">Preferred time</label><input id="b-time" className="input" type="datetime-local" /></div>
                <button className="btn btn-primary" type="submit" style={{ width: '100%' }}>Request appointment</button>
              </form>
            ) : (
              <div className="text-center" style={{ padding: 10 }}>
                <CalendarCheck size={36} color="var(--color-primary)" className="mx-auto" />
                <div style={{ fontSize: 16, fontWeight: 800, marginTop: 6 }}>Request received. A doctor will contact you.</div>
                <button className="btn btn-ghost btn-sm mt-3" onClick={() => setBooking('closed')}>Close</button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
