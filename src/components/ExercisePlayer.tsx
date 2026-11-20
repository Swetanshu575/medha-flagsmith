import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronRight, Pause, Play, RotateCcw, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import AnimatedFigure, { type FigureTick } from './AnimatedFigure';
import { ProgressRing } from './Charts';
import { Confetti } from './ui';
import { CATEGORY_META, EXERCISE_MAP } from '../lib/exercises';
import { cycleLength } from '../lib/pose';
import { CONDITIONS_CATALOG } from '../lib/medicalData';
import { KEYS, load, save } from '../lib/store';

interface Props {
  queue: string[];
  title?: string;
  conditions: string[];
  onExerciseDone: (id: string, seconds: number) => void;
  onSessionDone?: () => void;
  onClose: () => void;
}

type Phase = 'ready' | 'countdown' | 'playing' | 'paused' | 'done';

const CUE_TEXT = {
  in: { en: 'Breathe in', hi: 'साँस लें', speak: 'साँस लीजिए' },
  out: { en: 'Breathe out', hi: 'साँस छोड़ें', speak: 'साँस छोड़िए' },
  hold: { en: 'Hold', hi: 'रोकें', speak: 'रोकिए' },
} as const;

function speak(text: string) {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voice = synth.getVoices().find(v => v.lang?.toLowerCase().startsWith('hi'));
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'hi-IN';
    u.rate = 0.9;
    synth.speak(u);
  } catch { /* speech unavailable */ }
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function ExercisePlayer({ queue, title, conditions, onExerciseDone, onSessionDone, onClose }: Props) {
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>('ready');
  const [count, setCount] = useState(3);
  const [elapsed, setElapsed] = useState(0);
  const [tick, setTick] = useState<FigureTick | null>(null);
  const [reset, setReset] = useState(0);
  const [voiceOn, setVoiceOn] = useState(() => load(KEYS.voiceGuide, true));
  const [burst, setBurst] = useState(0);
  const [nextIn, setNextIn] = useState<number | null>(null);
  const lastSpoken = useRef('');

  const ex = EXERCISE_MAP[queue[idx]];
  const meta = CATEGORY_META[ex.category];
  const fast = cycleLength(ex.frames) < 1.5;
  const target = ex.reps ?? 0;
  const rounds = tick?.loops ?? 0;
  const timeTarget = ex.minutes * 60;
  const progress = target ? Math.min(1, rounds / target) : Math.min(1, elapsed / timeTarget);
  const isLast = idx === queue.length - 1;

  useEffect(() => save(KEYS.voiceGuide, voiceOn), [voiceOn]);

  // countdown 3-2-1
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (count === 0) { setPhase('playing'); return; }
    if (voiceOn) speak(String(count));
    const t = setTimeout(() => setCount(c => c - 1), 900);
    return () => clearTimeout(t);
  }, [phase, count, voiceOn]);

  // timer
  useEffect(() => {
    if (phase !== 'playing') return;
    const t = setInterval(() => setElapsed(e => e + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  const complete = useCallback(() => {
    setPhase('done');
    setBurst(b => b + 1);
    onExerciseDone(ex.id, elapsed);
    if (voiceOn) speak('शाबाश! बहुत बढ़िया');
    if (!isLast) setNextIn(6);
    else onSessionDone?.();
  }, [ex.id, elapsed, isLast, onExerciseDone, onSessionDone, voiceOn]);

  // auto-complete on reaching reps / time
  useEffect(() => {
    if (phase === 'playing' && progress >= 1) complete();
  }, [phase, progress, complete]);

  // spoken breath cues
  useEffect(() => {
    if (!voiceOn || phase !== 'playing' || !tick || fast) return;
    const key = `${tick.index}-${tick.loops}`;
    if (key === lastSpoken.current) return;
    lastSpoken.current = key;
    if (tick.breath !== 'none') speak(CUE_TEXT[tick.breath].speak);
  }, [tick, voiceOn, phase, fast]);

  // auto-advance to next exercise
  useEffect(() => {
    if (nextIn === null) return;
    if (nextIn === 0) { goTo(idx + 1, true); return; }
    const t = setTimeout(() => setNextIn(n => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextIn]);

  const goTo = (i: number, autoStart = false) => {
    setIdx(i);
    setElapsed(0);
    setTick(null);
    setNextIn(null);
    setReset(r => r + 1);
    lastSpoken.current = '';
    if (autoStart) { setCount(3); setPhase('countdown'); } else setPhase('ready');
  };

  const toggle = () => {
    if (phase === 'ready') { setCount(3); setPhase('countdown'); if (voiceOn) speak(ex.nameHi); return; }
    if (phase === 'playing') setPhase('paused');
    else if (phase === 'paused') setPhase('playing');
  };

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); window.speechSynthesis?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const breath = tick?.breath ?? 'none';
  const cueClass = phase === 'playing' || phase === 'paused' ? `cue-${breath}` : 'cue-none';
  const relevant = conditions.filter(c => ex.benefits[c]);

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={`${ex.name} guided exercise`}>
      <div className="overlay-panel">
        <div style={{ padding: '14px 16px 32px' }}>
          {/* header */}
          <div className="flex items-center gap-3 mb-3">
            <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 12, fontWeight: 800, color: meta.color, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {title || meta.label} {queue.length > 1 && `· ${idx + 1} of ${queue.length}`}
              </div>
              <div className="font-display truncate" style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.15 }}>
                {ex.name} <span className="hi" style={{ fontSize: 15, color: 'var(--color-muted)' }}>{ex.nameHi}</span>
              </div>
            </div>
            <button className="icon-btn" onClick={() => setVoiceOn(v => !v)} aria-label={voiceOn ? 'Turn voice guide off' : 'Turn voice guide on'} title="Voice guide">
              {voiceOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
            </button>
          </div>

          {queue.length > 1 && (
            <div className="queue-bar mb-3" aria-hidden="true">
              {queue.map((id, i) => (
                <span key={id + i} className={i < idx ? 'done' : i === idx ? 'current' : ''} style={i === idx ? ({ ['--p' as string]: `${progress * 100}%` }) : undefined} />
              ))}
            </div>
          )}

          {/* stage */}
          <div className="stage" style={{ background: meta.soft }}>
            <AnimatedFigure exercise={ex} playing={phase === 'playing'} resetKey={`${idx}-${reset}`} onTick={setTick} />
            {phase === 'countdown' && (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(2px)' }}>
                <div key={count} className="font-display" style={{ fontSize: 96, fontWeight: 800, color: meta.color, animation: 'pop 0.6s var(--ease-spring)' }}>{count || 'Go!'}</div>
              </div>
            )}
            {phase === 'done' && (
              <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.8)', backdropFilter: 'blur(3px)', textAlign: 'center', padding: 20 }}>
                <div style={{ animation: 'pop 0.6s var(--ease-spring)' }}>
                  <div style={{ fontSize: 54 }}>{isLast ? '🏆' : '🎉'}</div>
                  <div className="font-display" style={{ fontSize: 24, fontWeight: 800 }}>{isLast ? 'Session complete!' : 'Shabash! बहुत बढ़िया'}</div>
                  <div style={{ fontSize: 14, color: 'var(--color-ink-2)', fontWeight: 700, marginTop: 4 }}>
                    {isLast ? 'Your goal progress has been updated.' : `Next: ${EXERCISE_MAP[queue[idx + 1]].name} in ${nextIn ?? 0}s`}
                  </div>
                </div>
              </div>
            )}
            {(phase === 'playing' || phase === 'paused') && (
              <div className="chip" style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(255,255,255,0.9)', color: 'var(--color-ink)' }}>
                {target ? `Round ${Math.min(rounds + 1, target)} / ${target}` : `${fmt(Math.max(0, timeTarget - elapsed))} left`}
              </div>
            )}
          </div>

          {/* cue */}
          <div className={`cue ${cueClass} mt-3`} aria-live="polite">
            {phase === 'ready' && <span>Press play — follow the figure 🙏</span>}
            {phase === 'countdown' && <span>Get ready · तैयार हो जाइए</span>}
            {phase === 'done' && <span>Well done · शाबाश!</span>}
            {(phase === 'playing' || phase === 'paused') && (
              fast ? <span style={{ fontSize: 15 }}>{ex.tempo}</span> : (
                <div>
                  {breath !== 'none'
                    ? <div>{CUE_TEXT[breath].en} · <span className="hi">{CUE_TEXT[breath].hi}</span></div>
                    : <div>{tick?.say}</div>}
                  {breath !== 'none' && tick?.say && <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.8 }}>{tick.say}</div>}
                </div>
              )
            )}
          </div>

          {/* controls */}
          <div className="flex items-center justify-center gap-5 mt-4">
            <button className="icon-btn" onClick={() => goTo(idx)} aria-label="Restart exercise"><RotateCcw size={19} /></button>
            {phase === 'done' ? (
              isLast
                ? <button className="btn btn-primary" onClick={onClose}><Check size={18} /> Finish</button>
                : <button className="btn btn-primary" onClick={() => goTo(idx + 1, true)}>Next exercise <ChevronRight size={18} /></button>
            ) : (
              <ProgressRing value={progress} size={88} stroke={6} color={meta.color}>
                <button className="play-btn" onClick={toggle} aria-label={phase === 'playing' ? 'Pause' : 'Play'} style={{ background: meta.color }}>
                  {phase === 'playing' ? <Pause size={28} fill="#fff" /> : <Play size={28} fill="#fff" style={{ marginLeft: 3 }} />}
                </button>
              </ProgressRing>
            )}
            <button
              className="icon-btn"
              onClick={() => (phase === 'done' ? (isLast ? onClose() : goTo(idx + 1)) : complete())}
              aria-label="Mark done"
              title="Mark as done"
            >
              {phase === 'done' ? <SkipForward size={19} /> : <Check size={19} />}
            </button>
          </div>
          {phase !== 'done' && (
            <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--color-muted)', fontWeight: 700, marginTop: 8 }}>
              {target ? `${target} rounds` : `${ex.minutes} minutes`} · tap ✓ when you finish on your own
            </p>
          )}

          {/* why it helps */}
          <div className="card mt-4">
            <div className="section-title" style={{ fontSize: 17 }}>Why this helps you</div>
            {relevant.length ? relevant.map(c => {
              const cond = CONDITIONS_CATALOG.find(x => x.key === c);
              return (
                <div key={c} className="flex gap-2.5 mt-2.5">
                  <span className="chip" style={{ background: cond?.colorLight, color: cond?.color, alignSelf: 'flex-start' }}>{cond?.emoji} {cond?.label}</span>
                  <span style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-ink-2)' }}>{ex.benefits[c]}</span>
                </div>
              );
            }) : <p style={{ fontSize: 14, color: 'var(--color-ink-2)', fontWeight: 600, margin: '8px 0 0' }}>{ex.summary}</p>}
          </div>

          <div className="card mt-3">
            <div className="section-title mb-2" style={{ fontSize: 17 }}>How to do it</div>
            <ol className="step-list">{ex.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </div>

          <div className="card mt-3 flex gap-3" style={{ background: '#FFF8EA', borderColor: '#F2DDB0' }}>
            <AlertTriangle size={20} color="#B87900" style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: 13.5, fontWeight: 700, color: '#6E4E0A' }}>{ex.caution}</div>
          </div>
        </div>
      </div>
      <Confetti burst={burst} />
    </div>
  );
}
