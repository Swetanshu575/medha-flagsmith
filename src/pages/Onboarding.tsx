import { useMemo, useState } from 'react';
import { ArrowRight, Check, ChevronLeft } from 'lucide-react';
import { MedhaMark } from '../components/MedhaLogo';
import AnimatedFigure from '../components/AnimatedFigure';
import { AgentAvatar } from '../components/ui';
import { AGENT_LIST } from '../lib/agents';
import { buildDailyPlan, goalsFor } from '../lib/carePlan';
import { EXERCISE_MAP } from '../lib/exercises';
import { CONDITIONS_CATALOG, TREATMENT_TRACKS } from '../lib/medicalData';
import { genId, type UserProfile } from '../lib/store';

export default function Onboarding({ onComplete, account }: { onComplete: (p: UserProfile) => void; account?: { id: string; phone: string } }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [phone, setPhone] = useState(account?.phone || '');
  const [conditions, setConditions] = useState<string[]>([]);
  const [pref, setPref] = useState('both');

  const goals = useMemo(() => goalsFor(conditions), [conditions]);
  const plan = useMemo(() => buildDailyPlan(conditions, pref), [conditions, pref]);

  const toggle = (k: string) => setConditions(prev => (prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k]));

  const finish = () => onComplete({
    id: account?.id || genId(),
    name: name.trim(),
    age: parseInt(age) || 0,
    gender,
    phone,
    language: 'hinglish',
    treatment_preference: pref,
    conditions,
    onboarding_complete: true,
  });

  const Back = () => (
    <button className="icon-btn" onClick={() => setStep(s => s - 1)} aria-label="Back" style={{ width: 52, height: 52, borderRadius: 16 }}>
      <ChevronLeft size={22} />
    </button>
  );

  return (
    <div className="onboard">
      <div className="steps" aria-label={`Step ${step + 1} of 5`}>
        {[0, 1, 2, 3, 4].map(i => <span key={i} className={i === step ? 'on' : i < step ? 'done' : ''} />)}
      </div>

      {step === 0 && (
        <div className="flex-1 flex flex-col items-center text-center stagger" key="s0">
          <div style={{ marginTop: 12 }}><MedhaMark size={96} animated /></div>
          <h1 className="font-display" style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.1, margin: '18px 0 4px' }}>
            Medha <span className="hi" style={{ color: 'var(--color-primary)' }}>मेधा</span>
          </h1>
          <p className="hi" style={{ fontSize: 17, fontWeight: 700, color: 'var(--color-ink-2)', margin: 0 }}>आपकी सेहत, आपकी जीत</p>
          <p style={{ fontSize: 15, color: 'var(--color-muted)', fontWeight: 600, maxWidth: 320, margin: '8px auto 20px' }}>
            Your AI health companion for diabetes, thyroid, stress and more — healing with Ayurveda, yoga & modern medicine.
          </p>
          <div className="w-full flex flex-col gap-2.5" style={{ maxWidth: 360 }}>
            <div className="feature-row">
              <div className="flex -space-x-2">{AGENT_LIST.slice(0, 3).map(a => <AgentAvatar key={a.id} agent={a.id} size={30} />)}</div>
              <div><b style={{ fontSize: 14 }}>A care team of 5 AI experts</b><div style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>Doctor, Vaidya, Yoga Guru, Mind & Goals coach</div></div>
            </div>
            <div className="feature-row">
              <div style={{ width: 44, height: 44, borderRadius: 12, overflow: 'hidden', flexShrink: 0 }}>
                <AnimatedFigure exercise={EXERCISE_MAP.tadasana} compact />
              </div>
              <div><b style={{ fontSize: 14 }}>Animated yoga & exercise guides</b><div style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>Chosen for your condition, with breath cues</div></div>
            </div>
            <div className="feature-row">
              <div className="plan-emoji" style={{ background: 'var(--color-gold-50)' }}>🎯</div>
              <div><b style={{ fontSize: 14 }}>Clear goals you can achieve</b><div style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>Daily plan → habits → better numbers</div></div>
            </div>
          </div>
          <div className="w-full mt-auto pt-6" style={{ maxWidth: 360 }}>
            <button className="btn btn-primary btn-block" onClick={() => setStep(1)}>
              Let's begin · शुरू करें <ArrowRight size={19} />
            </button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="flex-1 flex flex-col" key="s1" style={{ animation: 'pageIn .45s var(--ease-out) both' }}>
          <h2 className="page-title hi">अपने बारे में बताएं</h2>
          <p className="page-sub mb-5">Tell us about yourself</p>
          <div className="field">
            <label htmlFor="ob-name">Your name · आपका नाम</label>
            <input id="ob-name" className="input" placeholder="e.g. Rajesh Kumar" value={name} onChange={e => setName(e.target.value)} autoFocus />
          </div>
          <div className="field">
            <label htmlFor="ob-age">Age · उम्र</label>
            <input id="ob-age" className="input" type="number" inputMode="numeric" placeholder="e.g. 45" min={1} max={120} value={age} onChange={e => setAge(e.target.value)} />
          </div>
          <div className="field">
            <label>Gender · लिंग</label>
            <div className="grid grid-cols-3 gap-2.5">
              {[{ k: 'male', l: 'Male', h: 'पुरुष', e: '👨' }, { k: 'female', l: 'Female', h: 'महिला', e: '👩' }, { k: 'other', l: 'Other', h: 'अन्य', e: '🧑' }].map(g => (
                <button key={g.k} className={`select-card ${gender === g.k ? 'on' : ''}`} onClick={() => setGender(g.k)} aria-pressed={gender === g.k}>
                  <span style={{ fontSize: 24 }}>{g.e}</span>
                  <span style={{ fontSize: 13, fontWeight: 800 }}>{g.l}</span>
                  <span className="hi" style={{ fontSize: 11.5, color: 'var(--color-muted)' }}>{g.h}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="field">
            <label htmlFor="ob-phone">{account ? 'Verified mobile · फ़ोन' : 'Phone (optional) · फ़ोन'}</label>
            <input id="ob-phone" className="input" type="tel" placeholder="+91 98765 43210" value={phone} readOnly={Boolean(account)} onChange={e => setPhone(e.target.value)} />
          </div>
          <div className="flex gap-3 mt-auto pt-4">
            <Back />
            <button className="btn btn-primary flex-1" disabled={!name.trim()} onClick={() => setStep(2)}>Next · आगे <ArrowRight size={19} /></button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="flex-1 flex flex-col" key="s2" style={{ animation: 'pageIn .45s var(--ease-out) both' }}>
          <h2 className="page-title hi">किस समस्या में मदद चाहिए?</h2>
          <p className="page-sub mb-4">Pick everything that applies — your goals & plan are built from this</p>
          <div className="grid grid-cols-3 gap-2.5">
            {CONDITIONS_CATALOG.map(c => {
              const on = conditions.includes(c.key);
              return (
                <button key={c.key} className={`select-card ${on ? 'on' : ''}`} onClick={() => toggle(c.key)} aria-pressed={on} style={{ minHeight: 104 }}>
                  {on && <span className="tick"><Check size={13} /></span>}
                  <span style={{ fontSize: 28, lineHeight: 1.1 }}>{c.emoji}</span>
                  <span style={{ fontSize: 12.5, fontWeight: 800, lineHeight: 1.2 }}>{c.label}</span>
                  <span className="hi" style={{ fontSize: 11, color: 'var(--color-muted)' }}>{c.labelHi}</span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-3 mt-auto pt-5">
            <Back />
            <button className="btn btn-primary flex-1" disabled={!conditions.length} onClick={() => setStep(3)}>
              Next {conditions.length > 0 && `(${conditions.length})`} <ArrowRight size={19} />
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="flex-1 flex flex-col" key="s3" style={{ animation: 'pageIn .45s var(--ease-out) both' }}>
          <h2 className="page-title hi">आप कौनसा इलाज पसंद करेंगे?</h2>
          <p className="page-sub mb-5">Choose your treatment approach — you can change it later</p>
          <div className="flex flex-col gap-3">
            {Object.values(TREATMENT_TRACKS).map(t => (
              <button key={t.key} className={`select-card ${pref === t.key ? 'on' : ''}`} onClick={() => setPref(t.key)} aria-pressed={pref === t.key}
                style={{ flexDirection: 'row', justifyContent: 'flex-start', gap: 14, padding: 16, textAlign: 'left' }}>
                <span style={{ fontSize: 32 }}>{t.emoji}</span>
                <span className="flex-1">
                  <span style={{ display: 'block', fontSize: 16, fontWeight: 800 }}>{t.label}</span>
                  <span style={{ display: 'block', fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}><span className="hi">{t.labelHi}</span> — {t.description}</span>
                </span>
                {pref === t.key && <Check size={22} color="var(--color-primary)" />}
              </button>
            ))}
          </div>
          <div className="flex gap-3 mt-auto pt-5">
            <Back />
            <button className="btn btn-primary flex-1" onClick={() => setStep(4)}>Build my plan ✨</button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="flex-1 flex flex-col" key="s4" style={{ animation: 'pageIn .45s var(--ease-out) both' }}>
          <div className="text-center">
            <div style={{ fontSize: 46, animation: 'pop .6s var(--ease-spring)' }}>🌱</div>
            <h2 className="page-title">{name.split(' ')[0]}, your plan is ready!</h2>
            <p className="page-sub hi">आपकी सेहत की योजना तैयार है</p>
          </div>

          <div className="section-head" style={{ marginTop: 20 }}><h3 className="section-title">Your goals <small>आपके लक्ष्य</small></h3></div>
          <div className="flex flex-col gap-2 stagger">
            {goals.slice(0, 5).map(g => {
              const c = CONDITIONS_CATALOG.find(x => x.key === g.condition);
              return (
                <div key={g.id} className="card flex items-center gap-3" style={{ padding: 12 }}>
                  <div className="plan-emoji" style={{ background: c?.colorLight }}>{c?.emoji}</div>
                  <div className="min-w-0">
                    <div style={{ fontSize: 14, fontWeight: 800 }}>{g.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 700 }}>{g.horizon}</div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="card mt-3 flex items-center gap-3" style={{ padding: 12 }}>
            <div className="plan-emoji">📅</div>
            <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--color-ink-2)' }}>
              <b style={{ color: 'var(--color-ink)' }}>{plan.length} daily actions</b> — yoga, walks, meals, breathing & check-ins, timed for your day.
            </div>
          </div>

          <div className="flex items-center gap-2 mt-4 justify-center">
            {AGENT_LIST.map(a => <AgentAvatar key={a.id} agent={a.id} size={38} />)}
          </div>
          <p style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 700, margin: '6px 0 0' }}>Your care team is ready to help</p>

          <div className="flex gap-3 mt-auto pt-5">
            <Back />
            <button className="btn btn-primary flex-1" onClick={finish}>Start healing · शुरू करें 🌿</button>
          </div>
        </div>
      )}
    </div>
  );
}
