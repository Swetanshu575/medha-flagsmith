import { useEffect } from 'react';
import { motion, useDragControls } from 'motion/react';
import { AlertTriangle, Check, Clock, FlaskConical, MessageCircle, Plus, ShieldAlert, X } from 'lucide-react';
import { DOSHA_META, EVIDENCE_LABEL, REMEDY_KIND_META, REMEDY_MAP } from '../lib/remedies';
import { CONDITIONS_CATALOG } from '../lib/medicalData';

interface Props {
  remedyId: string;
  inPlan: boolean;
  onAdd: () => void;
  onRemove: () => void;
  onAsk: (question: string) => void;
  onClose: () => void;
}

export default function RemedySheet({ remedyId, inPlan, onAdd, onRemove, onAsk, onClose }: Props) {
  const r = REMEDY_MAP[remedyId];
  const drag = useDragControls();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!r) return null;
  const kind = REMEDY_KIND_META[r.kind];

  return (
    <motion.div className="sheet-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        className="sheet remedy-sheet" role="dialog" aria-modal="true" aria-label={r.name}
        onClick={e => e.stopPropagation()}
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 30, stiffness: 300 }}
        drag="y" dragListener={false} dragControls={drag} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, info) => { if (info.offset.y > 120 || info.velocity.y > 600) onClose(); }}
      >
        <div className="sheet-grip-zone" onPointerDown={e => drag.start(e)}><div className="sheet-grip" /></div>
        <div className="flex items-start gap-3">
          <motion.div className="remedy-icon" style={{ background: kind.soft }} initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}>
            {r.emoji}
          </motion.div>
          <div className="flex-1 min-w-0">
            <div className="font-display" style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.15 }}>{r.name}</div>
            <div className="hi" style={{ fontSize: 14, color: 'var(--color-muted)', fontWeight: 600 }}>{r.nameHi}</div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <span className="chip" style={{ background: kind.soft, color: kind.color }}>{kind.label}</span>
              <span className="chip" style={{ background: 'var(--color-line-2)', color: 'var(--color-ink-2)' }}><FlaskConical size={11} /> {EVIDENCE_LABEL[r.evidence]}</span>
              {r.balances.map(d => <span key={d} className="chip" style={{ background: DOSHA_META[d].soft, color: DOSHA_META[d].color }}>{DOSHA_META[d].emoji} {DOSHA_META[d].name}</span>)}
            </div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>

        <div className="remedy-scroll">
          {r.doctorOk && (
            <div className="safety-card urgent mt-3 flex gap-2"><ShieldAlert size={18} className="shrink-0" /> <span>Strong herb — take only with your doctor’s or registered vaidya’s OK.</span></div>
          )}

          <div className="why-box mt-3">
            <div className="why-label">Why it helps · यह कैसे काम करता है</div>
            <div>{r.why}</div>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3">
            <div className="mini-card">
              <div className="mini-label">You need</div>
              <ul className="dot-list">{r.ingredients.map(i => <li key={i}>{i}</li>)}</ul>
            </div>
            <div className="mini-card">
              <div className="mini-label"><Clock size={12} /> When</div>
              <div style={{ fontSize: 13.5, fontWeight: 700 }}>{r.when}</div>
            </div>
          </div>

          <div className="mini-label mt-4">How to make it · बनाने का तरीका</div>
          <ol className="step-list">{r.prepare.map(p => <li key={p}>{p}</li>)}</ol>

          <div className="caution-box mt-3">
            <div className="flex items-center gap-1.5" style={{ fontWeight: 800 }}><AlertTriangle size={15} /> Take care</div>
            <div>{r.caution}</div>
            {r.interactions && <div className="mt-1.5"><strong>With medicines:</strong> {r.interactions}</div>}
          </div>

          <div className="flex flex-wrap gap-1.5 mt-3">
            {r.conditions.map(c => {
              const info = CONDITIONS_CATALOG.find(x => x.key === c);
              return info ? <span key={c} className="chip" style={{ background: info.colorLight, color: info.color }}>{info.emoji} {info.label}</span> : null;
            })}
          </div>
          <p style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, marginTop: 12 }}>
            Home remedies support your treatment — they never replace medicines your doctor prescribed.
          </p>
        </div>

        <div className="flex gap-2 mt-3">
          <button className="btn btn-ghost btn-sm" style={{ minHeight: 48, flexShrink: 0, whiteSpace: 'nowrap' }} onClick={() => onAsk(`Tell me more about ${r.name} for my condition — is it safe with my medicines?`)}>
            <MessageCircle size={16} /> Ask Vaidya Ji
          </button>
          {inPlan ? (
            <button className="btn btn-block" style={{ minHeight: 48, background: 'var(--color-primary-50)', color: 'var(--color-primary-700)' }} onClick={onRemove}>
              <Check size={17} /> In your daily plan
            </button>
          ) : (
            <button className="btn btn-primary btn-block" style={{ minHeight: 48 }} onClick={onAdd}>
              <Plus size={17} /> Add to daily plan
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
