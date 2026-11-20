import { useState } from 'react';
import type { Language, Profile } from '../../shared/types';

const LANGUAGES: Array<{ id: Language; label: string }> = [
  { id: 'hinglish', label: 'Hinglish (Hindi and English mixed)' },
  { id: 'english', label: 'English' },
  { id: 'hindi', label: 'Hindi' },
];

export default function Onboarding({ onDone }: { onDone: (p: Profile) => void }) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [language, setLanguage] = useState<Language>('hinglish');
  const ageNum = Number(age);
  const valid = name.trim().length > 0 && ageNum > 0 && ageNum < 121;

  return (
    <section className="mx-auto max-w-xl">
      <h1 className="text-4xl font-bold leading-tight">Hello, I am Medha.</h1>
      <p className="mt-3 text-lg text-muted">I will listen to how you feel and help you build a daily routine. First, tell me a little about you.</p>

      <div className="mt-8 space-y-6">
        <div>
          <label htmlFor="name" className="mb-2 block font-bold">Your name</label>
          <input id="name" className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
        </div>
        <div>
          <label htmlFor="age" className="mb-2 block font-bold">Your age</label>
          <input id="age" className="field" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </div>
        <div role="radiogroup" aria-label="Language">
          <p className="mb-2 font-bold">Which language should we speak?</p>
          <div className="space-y-2">
            {LANGUAGES.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={language === l.id} className="choice" onClick={() => setLanguage(l.id)}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <button className="btn w-full" disabled={!valid} onClick={() => onDone({ name: name.trim(), age: ageNum, language })}>
          Continue
        </button>
      </div>
    </section>
  );
}
