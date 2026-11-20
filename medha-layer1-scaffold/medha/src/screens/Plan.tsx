import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Download, Leaf, Loader2, Pill } from 'lucide-react';
import type { ConsultationReport, TrackPlan } from '../../shared/types';

type Track = 'ayurveda' | 'allopathy';

function Section({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-5">
      <h3 className="text-lg font-bold">{title}</h3>
      <ul className="mt-2 list-disc space-y-1 pl-6">{items.map((i, n) => <li key={n}>{i}</li>)}</ul>
    </div>
  );
}

export default function Plan({ reportId, onRoutine }: { reportId: string; onRoutine: () => void }) {
  const [report, setReport] = useState<ConsultationReport | null>(null);
  const [error, setError] = useState('');
  const [track, setTrack] = useState<Track>('ayurveda');
  const [booking, setBooking] = useState('');

  const load = useCallback(async () => {
    setError('');
    setReport(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/plan`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load your plan.');
      setReport(data.report as ConsultationReport);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load your plan.');
    }
  }, [reportId]);

  useEffect(() => { void load(); }, [load]);

  const book = async () => {
    const res = await fetch('/api/appointments', { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    setBooking(data.error || 'Request sent.');
  };

  if (error) {
    return (
      <section className="mx-auto max-w-2xl">
        <p className="flex items-start gap-3 rounded-xl border-2 border-alert bg-alert-soft p-5" role="alert"><AlertCircle className="mt-1 h-5 w-5 shrink-0" /> {error}</p>
        <button className="btn mt-4" onClick={() => void load()}>Try again</button>
      </section>
    );
  }
  if (!report?.plan) {
    return <p className="mx-auto flex max-w-2xl items-center gap-3 text-lg"><Loader2 className="h-6 w-6 animate-spin" /> Building your plan...</p>;
  }

  const plan = report.plan;
  const active: TrackPlan = plan[track];
  const tone = track === 'ayurveda' ? 'border-turmeric bg-turmeric-soft' : 'border-steel bg-steel-soft';

  return (
    <section className="mx-auto max-w-2xl">
      {report.escalation.level === 'urgent' && (
        <div className="mb-6 rounded-xl border-2 border-alert bg-alert-soft p-5" role="alert">
          <h2 className="text-2xl font-bold text-alert">Please see a doctor today</h2>
          <p className="mt-2">You told me about: {report.escalation.reasons.join(', ')}. This is best checked in person, and soon.</p>
          <button className="btn btn-danger mt-4" onClick={() => void book()}>Help me book an appointment</button>
          {booking && <p className="mt-3 text-muted">{booking}</p>}
        </div>
      )}

      <h1 className="text-4xl font-bold leading-tight">Your plan, {report.profile.name}</h1>
      <p className="mt-3 text-lg">{plan.summary}</p>
      <div className="mt-5 rounded-xl border-2 border-line bg-white p-5">
        <h2 className="text-xl font-bold">How this works in your body</h2>
        <p className="mt-2">{plan.mechanism}</p>
        <p className="mt-3 font-bold">{plan.reassurance}</p>
      </div>

      <div className="mt-8 grid grid-cols-2 gap-3" role="tablist" aria-label="Choose a path">
        <button role="tab" aria-selected={track === 'ayurveda'} className="choice" aria-pressed={track === 'ayurveda'} onClick={() => setTrack('ayurveda')}><Leaf className="mr-2 h-5 w-5" /> Ayurveda and yoga</button>
        <button role="tab" aria-selected={track === 'allopathy'} className="choice" aria-pressed={track === 'allopathy'} onClick={() => setTrack('allopathy')}><Pill className="mr-2 h-5 w-5" /> Allopathy</button>
      </div>

      <div role="tabpanel" className={`mt-4 rounded-xl border-2 p-5 ${tone}`}>
        <p className="text-lg">{active.overview}</p>
        <Section title="What to eat" items={active.diet} />
        <Section title="Daily routine" items={active.routine} />
        <Section title="Exercise" items={active.exercise} />
        <Section title="Be careful about" items={active.cautions} />
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <a className="btn" href={`/api/reports/${report.id}/pdf`}><Download className="h-5 w-5" /> Download as PDF</a>
        <button className="btn btn-quiet" onClick={onRoutine}>Start my daily routine</button>
      </div>
      <p className="mt-6 text-sm text-muted">Medha is an AI companion. This is general guidance, not a medical diagnosis. Please check with a doctor before changing any treatment.</p>
    </section>
  );
}
