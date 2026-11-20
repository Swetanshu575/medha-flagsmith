import { useState, type ReactNode } from 'react';

// ─── Progress ring ──────────────────────────────────────────────────────

export function ProgressRing({
  value, size = 120, stroke = 10, color = 'var(--color-primary)', track = 'var(--color-line-2)', children,
}: { value: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)}
          style={{ transition: 'stroke-dashoffset 1.1s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>{children}</div>
    </div>
  );
}

// ─── Sparkline with target band ─────────────────────────────────────────

export function Sparkline({
  values, target, color = 'var(--color-primary)', width = 132, height = 44, unit = '',
}: { values: number[]; target?: { min?: number; max?: number }; color?: string; width?: number; height?: number; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (values.length === 0) return null;
  const pad = 6;
  const all = [...values];
  if (target?.min !== undefined) all.push(target.min);
  if (target?.max !== undefined) all.push(target.max);
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  if (hi - lo < 1e-6) { lo -= 1; hi += 1; }
  const span = hi - lo;
  lo -= span * 0.1;
  hi += span * 0.1;
  const x = (i: number) => (values.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (values.length - 1));
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - pad * 2);
  const bandTop = y(target?.max ?? hi);
  const bandBottom = y(target?.min ?? lo);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
  const last = values.length - 1;
  const shown = hover ?? last;

  return (
    <div style={{ position: 'relative', width, height }}>
      <svg
        width={width} height={height} role="img"
        aria-label={`Trend: ${values.join(', ')} ${unit}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={e => {
          const rect = e.currentTarget.getBoundingClientRect();
          const px = e.clientX - rect.left;
          let best = 0;
          values.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
          setHover(best);
        }}
      >
        {target && (target.min !== undefined || target.max !== undefined) && (
          <rect x={0} y={bandTop} width={width} height={Math.max(2, bandBottom - bandTop)} fill="var(--color-good)" opacity="0.1" rx="4" />
        )}
        <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {values.map((v, i) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={i === shown ? 4.5 : 2.5} fill={i === shown ? color : '#fff'} stroke={color} strokeWidth="1.5" />
        ))}
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: x(hover), top: y(values[hover]) - 6 }}>
          {values[hover]} {unit}
        </div>
      )}
    </div>
  );
}

// ─── Weekly adherence bars ──────────────────────────────────────────────

export interface WeekDatum { label: string; value: number; isToday: boolean; date: string }

export function WeekBars({ data, height = 120 }: { data: WeekDatum[]; height?: number }) {
  const [active, setActive] = useState<number | null>(null);
  const plot = height - 22;
  return (
    <div style={{ position: 'relative' }}>
      <div role="list" aria-label="Plan completion for the last 7 days" style={{ display: 'grid', gridTemplateColumns: `repeat(${data.length}, 1fr)`, gap: 8, alignItems: 'end', height }}>
        {data.map((d, i) => {
          const pct = Math.round(d.value * 100);
          const h = Math.max(4, d.value * plot);
          return (
            <button
              key={d.date}
              role="listitem"
              aria-label={`${d.label}: ${pct}% of plan done`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(active === i ? null : i)}
              style={{ border: 0, background: 'none', padding: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, height: '100%', justifyContent: 'flex-end', position: 'relative' }}
            >
              <div style={{ width: '100%', maxWidth: 26, height: plot, display: 'flex', alignItems: 'flex-end', borderRadius: 6, background: 'var(--color-line-2)' }}>
                <div
                  style={{
                    width: '100%',
                    height: h,
                    borderRadius: '6px 6px 4px 4px',
                    background: d.isToday ? 'var(--color-saffron)' : 'var(--color-primary)',
                    opacity: active === null || active === i ? 1 : 0.5,
                    transition: 'height 0.9s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s',
                  }}
                />
              </div>
              <span style={{ fontSize: 11, fontWeight: 800, color: d.isToday ? 'var(--color-ink)' : 'var(--color-muted)' }}>{d.label}</span>
              {active === i && (
                <span className="chart-tip" style={{ left: '50%', top: plot - h - 4 }}>{pct}% done</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
