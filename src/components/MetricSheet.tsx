import { useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { METRICS, describeTarget, inTarget, type MetricKey, type MetricLog } from '../lib/carePlan';

interface Props {
  metric: MetricKey;
  logs: MetricLog[];
  target: { min?: number; max?: number };
  onSave: (value: number) => void;
  onClose: () => void;
}

export default function MetricSheet({ metric, logs, target, onSave, onClose }: Props) {
  const def = METRICS[metric];
  const history = logs.filter(l => l.metric === metric).sort((a, b) => a.at.localeCompare(b.at));
  const last = history[history.length - 1];
  const [value, setValue] = useState<string>(String(last?.value ?? def.placeholder));
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.select();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const num = Number(value);
  const valid = value.trim() !== '' && Number.isFinite(num) && num >= def.min && num <= def.max;
  const decimals = def.step < 1 ? String(def.step).split('.')[1].length : 0;
  const bump = (dir: 1 | -1) => {
    const base = Number.isFinite(num) ? num : def.placeholder;
    const next = Math.min(def.max, Math.max(def.min, base + dir * def.step));
    setValue(next.toFixed(decimals));
  };
  const good = valid && inTarget(num, target);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`Log ${def.label}`} onClick={e => e.stopPropagation()}>
        <div className="sheet-grip" />
        <div className="flex items-center gap-3">
          <div className="plan-emoji" style={{ background: 'var(--color-primary-50)' }}>{def.emoji}</div>
          <div>
            <div className="font-display" style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.1 }}>Log {def.label}</div>
            <div className="hi" style={{ fontSize: 13, color: 'var(--color-muted)', fontWeight: 600 }}>{def.labelHi} दर्ज करें</div>
          </div>
        </div>

        <div className="flex items-center gap-3 mt-5">
          <button className="stepper" onClick={() => bump(-1)} aria-label="Decrease">−</button>
          <div className="flex-1 text-center">
            <input
              ref={inputRef}
              className="num-input"
              type="number"
              inputMode="decimal"
              step={def.step}
              min={def.min}
              max={def.max}
              value={value}
              onChange={e => setValue(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && valid) onSave(num); }}
              aria-label={`${def.label} in ${def.unit}`}
            />
            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--color-muted)', marginTop: -6 }}>{def.unit}</div>
          </div>
          <button className="stepper" onClick={() => bump(1)} aria-label="Increase">+</button>
        </div>

        <div className="flex justify-center mt-3">
          {valid ? (
            <span className={`status ${good ? 'status-achieved' : 'status-attention'}`}>
              {good ? '✓ In your target' : '↗ Outside target'} · target {describeTarget(target, def.unit)}
            </span>
          ) : (
            <span className="status status-attention">Enter a value between {def.min} and {def.max}</span>
          )}
        </div>
        {last && (
          <p style={{ textAlign: 'center', fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 700, margin: '10px 0 0' }}>
            Last: {last.value} {def.unit} on {new Date(last.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
          </p>
        )}

        <button className="btn btn-primary btn-block mt-5" disabled={!valid} onClick={() => onSave(num)}>
          <Check size={18} /> Save reading
        </button>
      </div>
    </div>
  );
}
