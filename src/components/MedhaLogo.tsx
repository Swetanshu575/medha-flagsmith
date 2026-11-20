// Medha brand mark: a lotus (healing, Ayurveda & yoga) blooming over a
// heartbeat line (modern medicine), with a saffron bindu for wisdom (मेधा).

import { useId } from 'react';

export function MedhaMark({ size = 40, animated = false, rounded = true }: { size?: number; animated?: boolean; rounded?: boolean }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="Medha logo"
      className={animated ? 'logo-anim' : undefined}
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0F5A46" />
          <stop offset="0.6" stopColor="#1F8A70" />
          <stop offset="1" stopColor="#3BB08A" />
        </linearGradient>
        <linearGradient id={`pt${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#DDF3EA" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx={rounded ? 18 : 0} fill={`url(#bg${id})`} />
      <path className="petal petal-l" d="M29.5 41 C21 40 14.5 33.5 13.5 24.5 C21.5 25.5 28 31.5 29.5 41 Z" fill={`url(#pt${id})`} opacity="0.92" />
      <path className="petal petal-r" d="M34.5 41 C43 40 49.5 33.5 50.5 24.5 C42.5 25.5 36 31.5 34.5 41 Z" fill={`url(#pt${id})`} opacity="0.92" />
      <path className="petal" d="M32 15.5 C38.5 23 39.5 32.5 32 42 C24.5 32.5 25.5 23 32 15.5 Z" fill={`url(#pt${id})`} />
      <path
        className="pulse"
        d="M10 49 H23 L26.5 44 L30.5 54 L34.5 46 L37 49 H54"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle className="bindu" cx="32" cy="10" r="2.6" fill="#F4A340" />
    </svg>
  );
}

export function MedhaWordmark({ size = 36, animated = false, light = false, tagline = true }: { size?: number; animated?: boolean; light?: boolean; tagline?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <MedhaMark size={size} animated={animated} />
      <div className="leading-none">
        <div
          className="font-display"
          style={{ fontSize: size * 0.62, fontWeight: 800, color: light ? '#fff' : 'var(--color-ink)', letterSpacing: '-0.01em' }}
        >
          Medha <span className="hi" style={{ fontSize: size * 0.42, fontWeight: 700, color: light ? 'rgba(255,255,255,.8)' : 'var(--color-primary)' }}>मेधा</span>
        </div>
        {tagline && (
          <div style={{ fontSize: Math.max(10, size * 0.28), fontWeight: 700, color: light ? 'rgba(255,255,255,.75)' : 'var(--color-muted)', marginTop: 3 }}>
            AI Health Companion
          </div>
        )}
      </div>
    </div>
  );
}
