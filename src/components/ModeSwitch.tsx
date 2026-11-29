import { motion } from 'motion/react';
import { FileText, Leaf, Stethoscope } from 'lucide-react';
import type { Mode } from '../lib/auth';

const OPTIONS: { id: Mode; label: string; hi: string; Icon: typeof Leaf }[] = [
  { id: 'medical', label: 'Medical', hi: 'एलोपैथी', Icon: Stethoscope },
  { id: 'ayurveda', label: 'Ayurveda', hi: 'आयुर्वेद', Icon: Leaf },
];

/** The two sides of the app. Each keeps its own chats, profile history and plans. */
export default function ModeSwitch({ mode, onChange, compact = false }: { mode: Mode; onChange: (m: Mode) => void; compact?: boolean }) {
  return (
    <div className={`mode-switch ${compact ? 'compact' : ''}`} role="tablist" aria-label="Care mode">
      {OPTIONS.map(({ id, label, hi, Icon }) => {
        const on = mode === id;
        return (
          <button key={id} role="tab" aria-selected={on} className={`mode-opt ${on ? 'on' : ''} ${id}`} onClick={() => !on && onChange(id)}>
            {on && <motion.span layoutId={compact ? 'mode-pill-c' : 'mode-pill'} className="mode-pill" transition={{ type: 'spring', stiffness: 460, damping: 34 }} />}
            <span className="mode-label"><Icon size={compact ? 13 : 15} /> {label}{!compact && <small className="hi"> · {hi}</small>}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ModeBar({ mode, onChange, onReports }: { mode: Mode; onChange: (m: Mode) => void; onReports?: () => void }) {
  return (
    <div className="mode-bar">
      <ModeSwitch mode={mode} onChange={onChange} />
      {onReports && <button className="icon-btn" onClick={onReports} aria-label="Reports, routine chart and PDFs" title="Reports & PDFs"><FileText size={18} /></button>}
    </div>
  );
}
