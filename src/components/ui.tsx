import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Check, Plus } from 'lucide-react';
import { AGENTS, type AgentId } from '../lib/agents';
import { REMEDY_KIND_META, REMEDY_MAP } from '../lib/remedies';

// ─── Agent avatar ───────────────────────────────────────────────────────

export function AgentAvatar({ agent, size = 32, live = false }: { agent: AgentId; size?: number; live?: boolean }) {
  const a = AGENTS[agent];
  return (
    <div
      className={`agent-avatar ${live ? 'live' : ''}`}
      style={{ width: size, height: size, background: a.soft, color: a.color, fontSize: size * 0.5, boxShadow: `inset 0 0 0 1.5px ${a.color}33` }}
      aria-hidden="true"
    >
      {a.emoji}
    </div>
  );
}

// ─── Tiny safe markdown (bold + bullet lists + paragraphs) ─────────────

function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <Fragment key={i}>{part}</Fragment>,
  );
}

export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const out: { type: 'p' | 'ul'; lines: string[] }[] = [];
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (!line) { out.push({ type: 'p', lines: [] }); continue; }
      const bullet = line.match(/^(?:[-*•]|\d+[.)])\s+(.*)$/);
      const last = out[out.length - 1];
      if (bullet) {
        if (last?.type === 'ul') last.lines.push(bullet[1]);
        else out.push({ type: 'ul', lines: [bullet[1]] });
      } else if (last?.type === 'p' && last.lines.length) {
        last.lines.push(line);
      } else {
        out.push({ type: 'p', lines: [line] });
      }
    }
    return out.filter(b => b.lines.length);
  }, [text]);

  return (
    <>
      {blocks.map((b, i) =>
        b.type === 'ul'
          ? <ul key={i}>{b.lines.map((l, j) => <li key={j}>{inline(l)}</li>)}</ul>
          : <p key={i}>{b.lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>,
      )}
    </>
  );
}

// ─── Confetti burst ─────────────────────────────────────────────────────

const CONFETTI_COLORS = ['#1F8A70', '#E8862A', '#7A5FC2', '#2F6FD0', '#F4C542', '#E2574C'];

export function Confetti({ burst }: { burst: number }) {
  const pieces = useMemo(
    () => Array.from({ length: 36 }, (_, i) => {
      const angle = (i / 36) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 140 + Math.random() * 220;
      return {
        x: `${Math.cos(angle) * dist}px`,
        y: `${Math.sin(angle) * dist + 160}px`,
        r: `${Math.random() * 720 - 360}deg`,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        delay: `${Math.random() * 0.15}s`,
      };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burst],
  );
  if (!burst) return null;
  return (
    <div className="confetti" key={burst} aria-hidden="true">
      {pieces.map((p, i) => (
        <i key={i} style={{ background: p.color, animationDelay: p.delay, ['--x' as string]: p.x, ['--y' as string]: p.y, ['--r' as string]: p.r }} />
      ))}
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="toast" role="status" aria-live="polite">{message}</div>;
}

// ─── Profile button (top bars) ─────────────────────────────────────────

export function ProfileButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <button className="icon-btn profile-btn" onClick={onClick} aria-label="Open profile">
      {name.trim()[0]?.toUpperCase() || '🙂'}
    </button>
  );
}

// ─── Inline remedy card (chat bubbles) ──────────────────────────────────

export function InlineRemedy({ id, added, onOpen, onAdd }: { id: string; added: boolean; onOpen: () => void; onAdd: () => void }) {
  const r = REMEDY_MAP[id];
  if (!r) return null;
  const kind = REMEDY_KIND_META[r.kind];
  return (
    <div className="inline-ex inline-remedy">
      <button className="mini remedy-mini" style={{ background: kind.soft }} onClick={onOpen} aria-label={`Open ${r.name}`}>{r.emoji}</button>
      <button className="flex-1 min-w-0 text-left" onClick={onOpen} style={{ background: 'none', border: 0, padding: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.25 }}>{r.name}</div>
        <div style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 700 }}><span className="hi">{r.nameHi}</span> · {kind.label}{r.doctorOk ? ' · doctor’s OK' : ''}</div>
      </button>
      {added
        ? <span className="chip" style={{ background: 'var(--color-primary-50)', color: 'var(--color-primary-700)' }}><Check size={11} /> In plan</span>
        : <button className="chip tap" onClick={onAdd} style={{ background: 'var(--color-primary)', color: '#fff', border: 0 }}><Plus size={11} /> Add</button>}
    </div>
  );
}

// ─── Typing reveal: new AI replies appear word by word, like real typing ──

export function TypeReveal({ text, animate, onDone }: { text: string; animate: boolean; onDone?: () => void }) {
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  const [n, setN] = useState(animate ? 0 : words.length);
  useEffect(() => {
    if (!animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(words.length); onDone?.(); return; }
    let i = 0;
    // ~1.2–2.4 s for a full reply, whatever its length
    const step = Math.max(1, Math.ceil(words.length / 90));
    const t = window.setInterval(() => {
      i = Math.min(words.length, i + step * 2);
      setN(i);
      if (i >= words.length) { window.clearInterval(t); onDone?.(); }
    }, 24);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, animate]);
  let shown = words.slice(0, n).join('');
  // never show a dangling "**" while bold text is still being revealed
  if ((shown.match(/\*\*/g) || []).length % 2 === 1) shown += '**';
  return <Markdown text={shown} />;
}
