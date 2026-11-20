import { useEffect, useMemo, useRef } from 'react';
import { CATEGORY_META, type Exercise } from '../lib/exercises';
import { GROUND_Y, cycleLength, ptsAttr, sample, type Breath, type Sample } from '../lib/pose';

export interface FigureTick {
  index: number;
  breath: Breath;
  say?: string;
  loops: number;
}

interface Props {
  exercise: Exercise;
  playing?: boolean;
  /** speed multiplier */
  speed?: number;
  /** compact = thumbnail styling (no props detail, lighter ground) */
  compact?: boolean;
  /** changes reset the animation clock */
  resetKey?: string | number;
  onTick?: (tick: FigureTick) => void;
  className?: string;
}

const prefersReduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Side-profile animated figure. Updates SVG attributes directly in a rAF loop
 * (no React re-render per frame) and pauses itself when scrolled off-screen.
 */
export default function AnimatedFigure({ exercise, playing = true, speed = 1, compact = false, resetKey, onTick, className }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const els = useRef<Record<string, SVGElement | null>>({});
  const timeRef = useRef(0);
  const visibleRef = useRef(true);
  const lastTick = useRef<string>('');
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  const meta = CATEGORY_META[exercise.category];
  const color = meta.color;
  const hasBreath = useMemo(() => exercise.frames.some(f => f.breath === 'in' || f.breath === 'out'), [exercise]);
  const total = useMemo(() => cycleLength(exercise.frames), [exercise]);

  const draw = (s: Sample) => {
    const k = s.skeleton;
    const set = (key: string, attr: string, value: string) => els.current[key]?.setAttribute(attr, value);
    set('arm2', 'points', ptsAttr(k.arm2));
    set('leg2', 'points', ptsAttr(k.leg2));
    const torso = ptsAttr([k.hip, k.shoulder, k.neck]);
    const leg1 = ptsAttr(k.leg1);
    const arm1 = ptsAttr(k.arm1);
    set('torso', 'points', torso);
    set('leg1', 'points', leg1);
    set('arm1', 'points', arm1);
    // soft highlight strokes give the limbs a rounded, 3-D look
    set('torsoHi', 'points', torso);
    set('leg1Hi', 'points', leg1);
    set('arm1Hi', 'points', arm1);
    // the chest gently expands with the breath
    set('chest', 'cx', (k.hip[0] + (k.shoulder[0] - k.hip[0]) * 0.72).toFixed(1));
    set('chest', 'cy', (k.hip[1] + (k.shoulder[1] - k.hip[1]) * 0.72).toFixed(1));
    set('chest', 'r', (7 + 1.6 * k.breath).toFixed(2));
    set('head', 'cx', k.head[0].toFixed(1));
    set('head', 'cy', k.head[1].toFixed(1));
    set('headHi', 'cx', (k.head[0] - 3).toFixed(1));
    set('headHi', 'cy', (k.head[1] - 3.5).toFixed(1));
    // eye: a small dot toward the facing direction of the head
    const dx = k.head[0] - k.neck[0];
    const dy = k.head[1] - k.neck[1];
    const len = Math.hypot(dx, dy) || 1;
    const ex = k.head[0] + (dy / len) * -4 + (dx / len) * 1.5;
    const ey = k.head[1] + (dx / len) * 4 + (dy / len) * 1.5;
    set('eye', 'cx', ex.toFixed(1));
    set('eye', 'cy', ey.toFixed(1));
    set('shadow', 'cx', ((k.hip[0] + k.leg1[2][0]) / 2).toFixed(1));
    set('shadow', 'rx', (22 + Math.abs(k.leg1[3][0] - k.shoulder[0]) * 0.35).toFixed(1));
    if (hasBreath) {
      const cx = k.hip[0] + (k.shoulder[0] - k.hip[0]) * 0.62;
      const cy = k.hip[1] + (k.shoulder[1] - k.hip[1]) * 0.62;
      set('orb', 'cx', cx.toFixed(1));
      set('orb', 'cy', cy.toFixed(1));
      set('orb', 'r', (12 + 22 * k.breath).toFixed(1));
      set('orb', 'opacity', (0.1 + 0.22 * k.breath).toFixed(2));
    }
    const hum = els.current.hum;
    if (hum) {
      hum.setAttribute('transform', `translate(${(k.head[0] + 12).toFixed(1)} ${k.head[1].toFixed(1)})`);
      hum.setAttribute('opacity', s.fx === 'hum' ? '1' : '0');
    }
    const tickKey = `${s.index}|${s.loops}`;
    if (tickKey !== lastTick.current) {
      lastTick.current = tickKey;
      onTickRef.current?.({ index: s.index, breath: s.breath, say: s.say, loops: s.loops });
    }
  };

  // reset clock
  useEffect(() => {
    timeRef.current = 0;
    lastTick.current = '';
    draw(sample(exercise.frames, compact ? total * 0.35 : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercise, resetKey]);

  // pause when off-screen
  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => { visibleRef.current = entry.isIntersecting; }, { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // animation loop
  useEffect(() => {
    if (!playing || (compact && prefersReduced())) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (visibleRef.current) {
        timeRef.current += dt * speed;
        draw(sample(exercise.frames, timeRef.current));
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, speed, exercise, compact]);

  const ref = (key: string) => (el: SVGElement | null) => { els.current[key] = el; };

  return (
    <svg ref={svgRef} viewBox="0 0 200 200" className={className} role="img" aria-label={`${exercise.name} animation`}>
      <defs>
        <radialGradient id={`stage-${exercise.id}`} cx="50%" cy="45%" r="65%">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor={meta.soft} />
        </radialGradient>
        <radialGradient id={`head-${exercise.id}`} cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.45" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`shadow-${exercise.id}`}>
          <stop offset="0" stopColor="#17312B" stopOpacity="0.22" />
          <stop offset="1" stopColor="#17312B" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="200" fill={`url(#stage-${exercise.id})`} />
      {!compact && (
        <g opacity="0.5">
          <circle cx="170" cy="34" r="14" fill={meta.soft} />
          <circle cx="30" cy="52" r="8" fill={meta.soft} />
        </g>
      )}
      <rect x="0" y={GROUND_Y + 2} width="200" height={200 - GROUND_Y} fill={meta.soft} opacity="0.9" />
      <line x1="0" y1={GROUND_Y + 2} x2="200" y2={GROUND_Y + 2} stroke={color} strokeOpacity="0.18" strokeWidth="1.5" />

      {exercise.props.map((p, i) => {
        if (p.type === 'mat') return <rect key={i} x="12" y={GROUND_Y} width="176" height="5" rx="2.5" fill="#E9C99B" />;
        if (p.type === 'wall') return <rect key={i} x={p.x} y="34" width="12" height={GROUND_Y - 32} rx="3" fill="#D9D3C4" />;
        return (
          <g key={i} stroke="#B48A64" strokeWidth="4.5" strokeLinecap="round" fill="none">
            <path d={`M${p.x} ${p.seatY - 46} V${p.seatY} H${p.x + p.w}`} />
            <path d={`M${p.x + 3} ${p.seatY} V${GROUND_Y + 2} M${p.x + p.w - 3} ${p.seatY} V${GROUND_Y + 2}`} />
          </g>
        );
      })}

      <ellipse ref={ref('shadow')} cx="100" cy={GROUND_Y + 4} rx="26" ry="5" fill={`url(#shadow-${exercise.id})`} />
      {hasBreath && <circle ref={ref('orb')} cx="100" cy="100" r="12" fill={color} opacity="0.12" />}

      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <polyline ref={ref('arm2')} stroke={color} strokeOpacity="0.38" strokeWidth="7" />
        <polyline ref={ref('leg2')} stroke={color} strokeOpacity="0.38" strokeWidth="8" />
        <polyline ref={ref('torso')} stroke={color} strokeWidth="11.5" />
        <circle ref={ref('chest')} cx="100" cy="80" r="7" fill={color} stroke="none" />
        <polyline ref={ref('leg1')} stroke={color} strokeWidth="8.5" />
        <polyline ref={ref('arm1')} stroke={color} strokeWidth="7" />
        {!compact && (
          <g stroke="#fff" strokeOpacity="0.28">
            <polyline ref={ref('torsoHi')} strokeWidth="3" transform="translate(-1.2 -1.2)" />
            <polyline ref={ref('leg1Hi')} strokeWidth="2.2" transform="translate(-1 -1)" />
            <polyline ref={ref('arm1Hi')} strokeWidth="2" transform="translate(-0.8 -0.8)" />
          </g>
        )}
      </g>
      <circle ref={ref('head')} cx="100" cy="40" r="10.5" fill={color} />
      <circle ref={ref('headHi')} cx="97" cy="36.5" r="9" fill={`url(#head-${exercise.id})`} pointerEvents="none" />
      <circle ref={ref('eye')} cx="104" cy="40" r="1.6" fill="#fff" />
      <g ref={ref('hum')} opacity="0" stroke={color} strokeWidth="2" fill="none" strokeLinecap="round">
        <path className="hum-arc" d="M0 -6 Q5 0 0 6" />
        <path className="hum-arc" d="M5 -10 Q13 0 5 10" />
      </g>
    </svg>
  );
}
