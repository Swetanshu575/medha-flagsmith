import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Keyboard, Loader2, Mic, Send } from 'lucide-react';
import { useLiveConsult } from '../lib/useLiveConsult';
import type { Profile } from '../../shared/types';

export default function Consult({ profile, condition, onDone }: { profile: Profile; condition: string; onDone: (reportId: string) => void }) {
  const c = useLiveConsult(profile, condition);
  const [text, setText] = useState('');
  const started = useRef(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void c.connect('voice');
  }, [c]);

  useEffect(() => {
    if (c.status === 'done' && c.reportId) onDone(c.reportId);
  }, [c.status, c.reportId, onDone]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [c.messages, c.drafts]);

  const live = c.status === 'live';
  const drafts = (['patient', 'doctor'] as const).filter((r) => c.drafts[r].trim()).map((r) => ({ role: r, text: c.drafts[r] }));
  const statusText =
    c.status === 'connecting' ? 'Connecting...' :
    c.status === 'ending' ? 'Preparing your plan...' :
    live && c.mode === 'voice' ? 'Medha is listening. Just speak normally.' :
    live ? 'You are typing. Medha will answer in writing.' : '';

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-3xl font-bold">Talking about: {condition}</h1>

      <div className="mt-8 flex flex-col items-center gap-4">
        <div className="orb" data-live={live && c.mode === 'voice'} aria-hidden="true">
          {c.status === 'connecting' || c.status === 'ending' ? <Loader2 className="h-12 w-12 animate-spin" /> : <Mic className="h-12 w-12" />}
        </div>
        <p className="text-lg font-bold" role="status">{statusText}</p>
      </div>

      {c.notice && (
        <p className="mt-4 flex items-start gap-3 rounded-xl border-2 border-steel bg-steel-soft p-4" role="alert">
          <AlertCircle className="mt-1 h-5 w-5 shrink-0" /> {c.notice}
        </p>
      )}

      {c.status === 'dropped' && (
        <div className="mt-6 rounded-xl border-2 border-turmeric bg-turmeric-soft p-5">
          <p className="text-lg font-bold">The call stopped. Was that on purpose?</p>
          <p className="mt-1">If not, we can carry on from where we left off.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button className="btn" onClick={() => void c.connect('voice')}>Call again</button>
            <button className="btn btn-quiet" onClick={() => void c.connect('chat')}>Continue by typing</button>
            <button className="btn btn-quiet" onClick={() => void c.end()}>Finish and see my plan</button>
          </div>
        </div>
      )}

      <div className="mt-6 max-h-[24rem] space-y-3 overflow-y-auto rounded-xl border-2 border-line bg-white p-4" aria-live="polite">
        {c.messages.length === 0 && drafts.length === 0 && <p className="text-muted">Your conversation will appear here.</p>}
        {[...c.messages, ...drafts.map((d, i) => ({ id: `d${i}`, ...d, draft: true }))].map((m) => (
          <p key={m.id} className={`rounded-xl p-3 ${m.role === 'patient' ? 'ml-8 bg-[#e4f1ec]' : 'mr-8 bg-steel-soft'} ${'draft' in m ? 'opacity-60' : ''}`}>
            <span className="block text-sm font-bold text-muted">{m.role === 'patient' ? 'You' : 'Medha'}</span>
            {m.text}
          </p>
        ))}
        <div ref={endRef} />
      </div>

      {live && (
        <div className="mt-4 space-y-3">
          {c.mode === 'chat' && (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); c.sendText(text); setText(''); }}>
              <input className="field" aria-label="Type your message" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type here" />
              <button className="btn" type="submit" disabled={!text.trim()}><Send className="h-5 w-5" /> Send</button>
            </form>
          )}
          <div className="flex flex-wrap gap-3">
            {c.mode === 'voice' ? (
              <button className="btn btn-quiet" onClick={() => void c.switchMode('chat')}><Keyboard className="h-5 w-5" /> Type instead</button>
            ) : (
              <button className="btn btn-quiet" onClick={() => void c.switchMode('voice')}><Mic className="h-5 w-5" /> Use voice</button>
            )}
            <button className="btn" onClick={() => void c.end()}>I am done, show my plan</button>
          </div>
        </div>
      )}
    </section>
  );
}
