import { useEffect, useRef, type MutableRefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MedhaMark } from './MedhaLogo';

export type VoiceState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking';

interface Props {
  state: VoiceState;
  /** live audio level 0..1 for whoever is talking (updated every frame, no re-render) */
  levelRef: MutableRefObject<number>;
  /** increments whenever Medha laughs — shows a little floating smile */
  laughKey?: number;
  size?: number;
}

const BARS = 40;

const STATE_COLORS: Record<VoiceState, [string, string, string]> = {
  idle: ['#4FC3A1', '#1F8A70', '#0F5A46'],
  connecting: ['#8FD3BF', '#1F8A70', '#0F5A46'],
  listening: ['#7DB5FF', '#2F6FD0', '#1B4C99'],
  thinking: ['#C4B2F2', '#7A5FC2', '#4E3A8C'],
  speaking: ['#FFC28A', '#E8862A', '#B4561A'],
};

/**
 * A soft, living voice avatar: breathing glow when idle, ripples while the
 * patient speaks, and a waveform halo that follows Medha's real voice level.
 */
export default function VoiceAvatar({ state, levelRef, laughKey = 0, size = 220 }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const bars = useRef<(SVGLineElement | null)[]>([]);
  const smooth = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    let raf = 0;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const loop = (t: number) => {
      const s = stateRef.current;
      const target = s === 'speaking' || s === 'listening' ? Math.min(1, levelRef.current * 3.2) : 0;
      // fast attack, slower release — feels like a real voice meter
      smooth.current += (target - smooth.current) * (target > smooth.current ? 0.45 : 0.12);
      const lvl = smooth.current;
      const breathe = s === 'idle' || s === 'connecting' ? (Math.sin(t / 900) + 1) / 2 : 0;
      root.current?.style.setProperty('--lvl', lvl.toFixed(3));
      root.current?.style.setProperty('--breathe', breathe.toFixed(3));
      if (!reduce) {
        for (let i = 0; i < BARS; i++) {
          const el = bars.current[i];
          if (!el) continue;
          const a = (i / BARS) * Math.PI * 2;
          const wobble = s === 'thinking'
            ? 0.25 + 0.25 * Math.sin(t / 220 + i * 0.6)
            : (Math.sin(t / 140 + i * 1.7) * 0.5 + 0.5) * 0.6 + (Math.sin(t / 90 + i * 0.9) * 0.5 + 0.5) * 0.4;
          const len = 4 + (s === 'thinking' ? 10 * wobble : 34 * lvl * wobble) + 3 * breathe;
          const r0 = 78;
          el.setAttribute('x1', (100 + Math.cos(a) * r0).toFixed(1));
          el.setAttribute('y1', (100 + Math.sin(a) * r0).toFixed(1));
          el.setAttribute('x2', (100 + Math.cos(a) * (r0 + len)).toFixed(1));
          el.setAttribute('y2', (100 + Math.sin(a) * (r0 + len)).toFixed(1));
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [levelRef]);

  const [c1, c2, c3] = STATE_COLORS[state];

  return (
    <div ref={root} className={`voice-avatar va-${state}`} style={{ width: size, height: size, ['--c1' as string]: c1, ['--c2' as string]: c2, ['--c3' as string]: c3 }}>
      <div className="va-blob va-blob-1" />
      <div className="va-blob va-blob-2" />
      <div className="va-blob va-blob-3" />
      <svg className="va-bars" viewBox="0 0 200 200" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <line key={i} ref={el => { bars.current[i] = el; }} stroke={c1} strokeWidth="3" strokeLinecap="round" opacity="0.75" />
        ))}
      </svg>
      {state === 'listening' && <><span className="va-ripple" /><span className="va-ripple" style={{ animationDelay: '0.7s' }} /></>}
      <div className="va-core">
        <div className="va-face">
          <MedhaMark size={size * 0.34} />
        </div>
      </div>
      <AnimatePresence>
        {laughKey > 0 && (
          <motion.span
            key={laughKey}
            className="va-laugh"
            initial={{ opacity: 0, y: 10, scale: 0.6, rotate: -10 }}
            animate={{ opacity: [0, 1, 1, 0], y: -60, scale: 1.15, rotate: 8 }}
            transition={{ duration: 1.8, ease: 'easeOut' }}
            aria-hidden="true"
          >😄</motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
