import { useState } from 'react';
import { Camera, Droplets, Minus, Plus } from 'lucide-react';
import { loadCheckinTime, loadLog, saveCheckinTime, saveLog, todayKey, type DayLog } from '../lib/storage';

export default function Dashboard() {
  const date = todayKey();
  const [log, setLog] = useState<DayLog>(() => loadLog(date));
  const [time, setTime] = useState(loadCheckinTime());

  const update = (patch: Partial<DayLog>) => {
    const next = { ...log, ...patch };
    setLog(next);
    saveLog(date, next);
  };
  const pick = <K extends 'feeling' | 'bowel'>(key: K, options: Array<[NonNullable<DayLog[K]>, string]>) => (
    <div className="grid gap-2 sm:grid-cols-3">
      {options.map(([value, label]) => (
        <button key={value} type="button" className="choice" aria-pressed={log[key] === value} onClick={() => update({ [key]: value } as Partial<DayLog>)}>{label}</button>
      ))}
    </div>
  );

  return (
    <section className="mx-auto max-w-2xl space-y-8">
      <h1 className="text-4xl font-bold leading-tight">Today</h1>

      <div>
        <h2 className="mb-3 text-xl font-bold">Glasses of water</h2>
        <div className="flex items-center gap-4">
          <button className="btn btn-quiet" aria-label="One less glass" onClick={() => update({ water: Math.max(0, log.water - 1) })}><Minus className="h-6 w-6" /></button>
          <p className="flex min-w-24 items-center justify-center gap-2 text-4xl font-bold" aria-live="polite"><Droplets className="h-8 w-8 text-steel" /> {log.water}</p>
          <button className="btn" aria-label="One more glass" onClick={() => update({ water: log.water + 1 })}><Plus className="h-6 w-6" /></button>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-xl font-bold">How do you feel today?</h2>
        {pick('feeling', [['better', 'Better'], ['same', 'The same'], ['worse', 'Worse']])}
      </div>

      <div>
        <h2 className="mb-3 text-xl font-bold">Was your stomach comfortable today?</h2>
        {pick('bowel', [['normal', 'Yes, normal'], ['not-normal', 'No, not normal']])}
      </div>

      <div>
        <label htmlFor="note" className="mb-2 block text-xl font-bold">Anything else to note?</label>
        <textarea id="note" className="field" rows={3} value={log.note || ''} onChange={(e) => update({ note: e.target.value })} />
      </div>

      <div className="rounded-xl border-2 border-line bg-white p-5">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Camera className="h-6 w-6" /> Meal photos</h2>
        <p className="mt-1 text-muted">Soon you will be able to photograph a meal and see its calories, with a lighter option. Not built yet.</p>
      </div>

      <div>
        <label htmlFor="checkin" className="mb-2 block text-xl font-bold">When should Medha check in with you?</label>
        <input id="checkin" type="time" className="field max-w-48" value={time} onChange={(e) => { setTime(e.target.value); saveCheckinTime(e.target.value); }} />
        <p className="mt-2 text-sm text-muted">The time is saved. Reminders are not switched on yet.</p>
      </div>
    </section>
  );
}
