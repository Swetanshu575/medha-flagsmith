import { useState } from 'react';
import { CONDITIONS } from '../../shared/conditions';
import type { Profile } from '../../shared/types';

export default function Conditions({ profile, onPick }: { profile: Profile; onPick: (condition: string) => void }) {
  const [selected, setSelected] = useState('');
  const [custom, setCustom] = useState('');
  const chosen = custom.trim() || selected;
  const group = (g: 'routine' | 'chronic') => CONDITIONS.filter((c) => c.group === g);

  const renderGroup = (title: string, g: 'routine' | 'chronic') => (
    <div>
      <h2 className="mb-3 text-xl font-bold">{title}</h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {group(g).map((c) => (
          <button key={c.id} type="button" className="choice" aria-pressed={selected === c.label && !custom} onClick={() => { setSelected(c.label); setCustom(''); }}>
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-4xl font-bold leading-tight">{profile.name}, what would you like help with?</h1>
      <p className="mt-3 text-lg text-muted">Pick one. You can talk about anything else during the call.</p>
      <div className="mt-8 space-y-8">
        {renderGroup('Everyday conditions', 'routine')}
        {renderGroup('Long-term conditions', 'chronic')}
        <div>
          <label htmlFor="custom" className="mb-2 block text-xl font-bold">Something else</label>
          <input id="custom" className="field" placeholder="Describe it in your own words" value={custom} onChange={(e) => setCustom(e.target.value)} />
        </div>
        <button className="btn w-full" disabled={!chosen} onClick={() => onPick(chosen)}>Start talking with Medha</button>
      </div>
    </section>
  );
}
