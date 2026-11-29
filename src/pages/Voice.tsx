import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, FileText, Leaf, Loader2, Mic, MicOff, Pause, Phone, PhoneOff } from 'lucide-react';
import { MedhaMark } from '../components/MedhaLogo';
import VoiceAvatar, { type VoiceState } from '../components/VoiceAvatar';
import { CareActionList, type CareHandlers } from '../components/CareActions';
import { base64ToPcm, pcmToBase64 } from '../lib/audio';
import { STOP_WORDS, StreamPlayer, TurnDetector, rmsOf } from '../lib/voicePlayer';
import { careActionId, findMentions, type CareAction, type CareActionKind } from '../lib/careActions';
import { describePrakriti } from '../lib/remedies';
import type { ToolUi, UserProfile } from '../lib/store';
import { ToolCard } from '../components/ToolCards';
import { getToken } from '../lib/auth';
import type { Page } from '../App';

interface Entry { id: string; role: string; text: string; createdAt: string }
interface ServerMessage { type?: string; audio?: string; interrupted?: boolean; report?: unknown; entry?: Entry; role?: string; text?: string; message?: string; ui?: ToolUi; fallback?: string }

interface Props {
  profile: UserProfile;
  focus: 'general' | 'ayurveda';
  setFocus: (f: 'general' | 'ayurveda') => void;
  actions: CareAction[];
  care: CareHandlers;
  onSuggest: (items: { kind: CareActionKind; refId: string }[]) => void;
  onNavigate: (p: Page) => void;
  onPlay: (ids: string[]) => void;
}

const STATE_LABEL: Record<VoiceState, { en: string; hi: string }> = {
  idle: { en: 'I’m listening', hi: 'मैं सुन रही हूँ' },
  connecting: { en: 'Calling Medha…', hi: 'कॉल लग रही है…' },
  listening: { en: 'Listening to you', hi: 'आपको सुन रही हूँ' },
  thinking: { en: 'Thinking…', hi: 'सोच रही हूँ…' },
  speaking: { en: 'Medha is speaking', hi: 'मेधा बोल रही है' },
};

const LAUGH = /\b(ha){2,}h?\b|\bhehe\b|😄|😂|हा ?हा/gi;

// Mic is sent in 128 ms chunks (2048 samples at 16 kHz): small enough to pause Medha within ~¼ s.
const CHUNK = 2048;
const CHUNK_MS = (CHUNK / 16000) * 1000;
const SILENCE_B64 = pcmToBase64(new Float32Array(CHUNK));

/** A short "ruko / bas / stop" means stop talking, not just pause. */
function isStopRequest(text: string) {
  const t = text.trim();
  return t.length > 0 && t.split(/\s+/).length <= 4 && STOP_WORDS.test(t);
}

function rms(analyser: AnalyserNode, buf: Float32Array<ArrayBuffer>) {
  analyser.getFloatTimeDomainData(buf);
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / buf.length);
}

export default function Voice({ profile, focus, setFocus, actions, care, onSuggest, onNavigate, onPlay }: Props) {
  const [active, setActive] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [transcript, setTranscript] = useState<Entry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({ patient: '', doctor: '' });
  const [error, setError] = useState('');
  const [tools, setTools] = useState<ToolUi[]>([]);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [vstate, setVstate] = useState<VoiceState>('idle');
  const [laughKey, setLaughKey] = useState(0);
  const [summary, setSummary] = useState<{ seconds: number; ids: string[]; turns: number; report: boolean } | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inCtx = useRef<AudioContext | null>(null);
  const outCtx = useRef<AudioContext | null>(null);
  const outBus = useRef<GainNode | null>(null);
  const inAnalyser = useRef<AnalyserNode | null>(null);
  const outAnalyser = useRef<AnalyserNode | null>(null);
  const player = useRef<StreamPlayer | null>(null);
  const detector = useRef<TurnDetector | null>(null);
  const pausedAt = useRef(0);
  const pausedOverMedha = useRef(false);
  const heardSincePause = useRef(false);
  const lastPlayingAt = useRef(0);
  const modelTurnOpen = useRef(false);
  const dropTurn = useRef(false);
  const [held, setHeld] = useState(0);
  const processor = useRef<ScriptProcessorNode | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const levelRef = useRef(0);
  const mutedRef = useRef(false);
  const lastPatientAt = useRef(0);
  const laughCount = useRef(0);
  const transcriptRef = useRef<Entry[]>([]);
  const secondsRef = useRef(0);
  mutedRef.current = muted;
  transcriptRef.current = transcript;
  secondsRef.current = seconds;

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [transcript, drafts]);

  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [active]);

  // live audio meter → avatar state (listening / thinking / speaking)
  useEffect(() => {
    if (!active) { setVstate(connecting ? 'connecting' : 'idle'); levelRef.current = 0; return; }
    let raf = 0;
    let lastVoiceAt = 0;
    const bufIn = new Float32Array(1024);
    const bufOut = new Float32Array(1024);
    let current: VoiceState = 'idle';
    const loop = () => {
      const now = performance.now();
      const out = outAnalyser.current ? rms(outAnalyser.current, bufOut) : 0;
      const mic = inAnalyser.current && !mutedRef.current ? rms(inAnalyser.current, bufIn) : 0;
      const playing = Boolean(player.current?.isPlaying);
      const patientTalking = Boolean(detector.current?.speaking);
      if (mic > 0.035 || patientTalking) lastVoiceAt = now;
      let next: VoiceState;
      if (playing) { next = 'speaking'; levelRef.current = out; }
      else if (patientTalking || now - lastVoiceAt < 450) { next = 'listening'; levelRef.current = mic; }
      else if (now - lastPatientAt.current < 4000 && lastPatientAt.current > 0) { next = 'thinking'; levelRef.current = 0; }
      else { next = 'idle'; levelRef.current = 0; }
      if (next !== current) { current = next; setVstate(next); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [active, connecting]);

  /** Patient started talking: Medha pauses (fades out) and keeps what she hadn't said yet. */
  const patientStarted = (overMedha: boolean) => {
    const p = player.current;
    if (!p) return;
    pausedAt.current = performance.now();
    pausedOverMedha.current = overMedha;
    heardSincePause.current = false;
    p.pause();
    setHeld(p.queuedSeconds);
  };

  /** Patient finished: Medha picks up where she stopped; her reply to the new words is queued after. */
  const patientFinished = () => {
    const p = player.current;
    if (!p) return;
    const blip = performance.now() - pausedAt.current < 1200 && !heardSincePause.current;
    if (blip && pausedOverMedha.current) detector.current?.falseStart();
    p.resume();
    setHeld(0);
  };

  /** "Ruko / bas / stop": drop what Medha was going to say and just listen. */
  const stopMedha = () => {
    const p = player.current;
    if (!p || (!p.isPaused && !p.isPlaying && p.queuedSeconds < 0.1)) return;
    p.clear();
    if (detector.current?.speaking) p.pause();
    if (modelTurnOpen.current) dropTurn.current = true;
    setHeld(0);
  };

  // muting while the patient was mid-sentence must not leave Medha paused forever
  useEffect(() => {
    const d = detector.current;
    if (muted && d?.speaking) { d.speaking = false; patientFinished(); }
  }, [muted]);

  const cleanupMedia = () => {
    player.current?.clear();
    player.current = null;
    detector.current = null;
    setHeld(0);
    processor.current?.disconnect();
    processor.current = null;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
    if (inCtx.current && inCtx.current.state !== 'closed') inCtx.current.close().catch(() => {});
    inCtx.current = null;
    if (outCtx.current && outCtx.current.state !== 'closed') outCtx.current.close().catch(() => {});
    outCtx.current = null;
    inAnalyser.current = null;
    outAnalyser.current = null;
    outBus.current = null;
  };

  /** Turn what Medha talked about into care-action cards. */
  const collectSuggestions = (report: boolean) => {
    const medhaText = transcriptRef.current.filter(e => e.role !== 'patient').map(e => e.text).join(' ');
    const found = findMentions(medhaText);
    if (found.length) onSuggest(found);
    const turns = transcriptRef.current.filter(e => e.role === 'patient').length;
    if (turns > 0 || found.length) setSummary({ seconds: secondsRef.current, ids: found.map(f => careActionId(f.kind, f.refId)), turns, report });
  };

  const stop = (requestReport = false) => {
    setActive(false);
    setConnecting(false);
    cleanupMedia();
    const ws = wsRef.current;
    if (ws && requestReport && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'endSession' }));
      setTimeout(() => { if (ws.readyState === WebSocket.OPEN) ws.close(); }, 3000);
    } else ws?.close();
    wsRef.current = null;
    if (requestReport) collectSuggestions(false);
  };

  const start = async () => {
    if (active || connecting) return;
    try {
      setError('');
      setSummary(null);
      setConnecting(true);
      setTranscript([]);
      setTools([]);
      setDrafts({ patient: '', doctor: '' });
      setSeconds(0);
      setMuted(false);
      laughCount.current = 0;
      lastPatientAt.current = 0;

      const input = new AudioContext({ sampleRate: 16000 });
      const output = new AudioContext({ sampleRate: 24000 });
      inCtx.current = input;
      outCtx.current = output;
      await output.resume();
      const bus = output.createGain();
      const outMeter = output.createAnalyser();
      outMeter.fftSize = 1024;
      bus.connect(outMeter);
      outMeter.connect(output.destination);
      outBus.current = bus;
      outAnalyser.current = outMeter;
      player.current = new StreamPlayer(output, bus, 24000);
      detector.current = new TurnDetector();
      modelTurnOpen.current = false;
      dropTurn.current = false;

      const media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.current = media;

      const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({ userId: profile.id, focus, hour: String(new Date().getHours()), token: getToken() });
      const prak = describePrakriti(profile.prakriti);
      if (prak) params.set('prakriti', prak);
      const ws = new WebSocket(`${protocol}//${location.host}/live?${params}`);
      wsRef.current = ws;

      ws.onopen = () => {
        const source = input.createMediaStreamSource(media);
        const meter = input.createAnalyser();
        meter.fftSize = 1024;
        source.connect(meter);
        inAnalyser.current = meter;
        const proc = input.createScriptProcessor(CHUNK, 1, 1);
        processor.current = proc;
        source.connect(proc);
        proc.connect(input.destination);
        const outBuf = new Float32Array(1024);
        const preroll: Float32Array[] = [];
        const send = (audio: string) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'audio', audio })); };
        proc.onaudioprocess = e => {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (mutedRef.current) { preroll.length = 0; return; }
          const det = detector.current;
          const raw = new Float32Array(e.inputBuffer.getChannelData(0));
          if (!det) { send(pcmToBase64(raw)); return; }
          const now = performance.now();
          if (player.current?.isPlaying) lastPlayingAt.current = now;
          // a short tail after Medha stops, so the room's echo doesn't count as the patient
          const medhaAudible = now - lastPlayingAt.current < 300;
          const outLvl = outAnalyser.current ? rms(outAnalyser.current, outBuf) : 0;
          const micLvl = rmsOf(raw);
          const turn = det.update(micLvl, outLvl, medhaAudible, CHUNK_MS);
          if (turn === 'start') patientStarted(medhaAudible);
          else if (turn === 'end') patientFinished();
          // steady noise (fan, TV) mistaken for talking: learn it and let Medha continue
          if (det.speaking && now - pausedAt.current > 7000 && now - lastPatientAt.current > 4000) {
            det.noise = Math.min(0.05, micLvl);
            det.speaking = false;
            patientFinished();
          }
          // Echo guard: while Medha is audible, her own voice must never reach the AI.
          if (medhaAudible && !det.speaking) {
            preroll.push(raw);
            if (preroll.length > 3) preroll.shift();
            send(SILENCE_B64);
            return;
          }
          // the first words that triggered the barge-in are sent too, so nothing the patient says is lost
          if (preroll.length) { preroll.forEach(chunk => send(pcmToBase64(chunk))); preroll.length = 0; }
          send(pcmToBase64(raw));
        };
        setActive(true);
        setConnecting(false);
      };

      ws.onmessage = event => {
        try {
          const msg = JSON.parse(event.data) as ServerMessage;
          if (msg.type === 'error') { setError(msg.message || 'The voice line dropped. Please try again.'); stop(false); return; }
          if (msg.type === 'tool' && msg.ui) { setTools(prev => [...prev, msg.ui!]); return; }
          if (msg.type === 'transcript' && msg.entry) {
            const entry = msg.entry;
            if (entry.role === 'patient') {
              lastPatientAt.current = performance.now();
              heardSincePause.current = true;
              if (isStopRequest(entry.text)) stopMedha();
            }
            setTranscript(prev => (prev.some(e => e.id === entry.id) ? prev : [...prev, entry]));
            setDrafts(prev => ({ ...prev, [entry.role]: '' }));
            if (entry.role !== 'patient') laughCount.current = 0;
            return;
          }
          if (msg.type === 'transcriptDraft' && msg.role) {
            const text = msg.text || '';
            if (msg.role === 'patient') {
              lastPatientAt.current = performance.now();
              heardSincePause.current = true;
              if (isStopRequest(text)) stopMedha();
            } else {
              const laughs = (text.match(LAUGH) || []).length;
              if (laughs > laughCount.current) { laughCount.current = laughs; setLaughKey(k => k + 1); }
            }
            setDrafts(prev => ({ ...prev, [msg.role!]: text }));
            return;
          }
          if (msg.type === 'reportReady') { collectSuggestions(true); return; }
          if (msg.type === 'turnComplete') { modelTurnOpen.current = false; dropTurn.current = false; return; }
          // classic barge-in mode (server cut Medha off): never let the old and new answer overlap
          if (msg.interrupted) {
            modelTurnOpen.current = false;
            if (!player.current?.isPaused) player.current?.clear();
            return;
          }
          if (msg.audio && player.current) {
            modelTurnOpen.current = true;
            if (dropTurn.current) return;
            lastPatientAt.current = 0;
            player.current.enqueue(base64ToPcm(msg.audio));
            if (player.current.isPaused) setHeld(player.current.queuedSeconds);
          }
        } catch (err) { console.error(err); }
      };
      ws.onclose = () => { cleanupMedia(); wsRef.current = null; setActive(false); setConnecting(false); };
      ws.onerror = () => { setError('Could not reach the Medha server. Check your internet and try again.'); stop(false); };
    } catch (err) {
      setError(err instanceof Error ? (err.name === 'NotAllowedError' ? 'Microphone permission is needed for a voice consult.' : err.message) : 'Could not start the call');
      stop(false);
    }
  };

  useEffect(() => () => { cleanupMedia(); wsRef.current?.close(); }, []);

  const liveDrafts = Object.entries(drafts).filter(([, t]) => t.trim());
  const empty = transcript.length === 0 && liveDrafts.length === 0;
  const mmss = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const shownState: VoiceState = connecting ? 'connecting' : vstate;
  const label = STATE_LABEL[shownState];
  const summaryActions = useMemo(() => (summary ? actions.filter(a => summary.ids.includes(a.id)) : []), [summary, actions]);
  const ayur = focus === 'ayurveda';

  return (
    <div className={`chat-wrap voice-wrap ${ayur ? 'ayur' : ''}`}>
      <div className="chat-header" style={{ background: 'transparent', borderBottom: 0 }}>
        <div className="flex items-center gap-2.5">
          <button className="icon-btn" onClick={() => { stop(false); onNavigate(ayur ? 'heal' : 'home'); }} aria-label="Back"><ChevronLeft size={20} /></button>
          <MedhaMark size={38} />
          <div className="flex-1 min-w-0">
            <div style={{ fontSize: 15.5, fontWeight: 800 }} className="truncate">{ayur ? 'Ayurveda & yoga consult' : 'Voice consult'} · <span className="hi">मेधा से बात</span></div>
            <div style={{ fontSize: 12, fontWeight: 700, color: active ? 'var(--color-bad)' : 'var(--color-muted)' }}>
              {active ? <><span className="rec-dot" /> Live · {mmss}</> : connecting ? 'Connecting…' : 'Hinglish · report saved after the call'}
            </div>
          </div>
        </div>
        {!active && !connecting && (
          <div className="seg-tabs" style={{ marginTop: 10 }} role="tablist" aria-label="Consult type">
            {(['general', 'ayurveda'] as const).map(f => (
              <button key={f} role="tab" aria-selected={focus === f} className={`seg-tab ${focus === f ? 'on' : ''}`} onClick={() => setFocus(f)}>
                {focus === f && <motion.span layoutId="voice-focus" className="seg-pill" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                <span className="seg-label">{f === 'general' ? '🩺 Health consult' : '🌿 Ayurveda & Yoga'}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="voice-stage">
        <VoiceAvatar state={shownState} levelRef={levelRef} laughKey={laughKey} size={active || connecting ? 210 : 190} />
        <AnimatePresence mode="wait">
          <motion.div key={shownState + String(active)} className="voice-state" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            {active || connecting
              ? <>{label.en} <span className="hi">· {label.hi}</span></>
              : <span className="font-display" style={{ fontSize: 20, fontWeight: 800 }}>{ayur ? 'Heal the Ayurveda way, just talk' : 'Talk to Medha like a family doctor'}</span>}
          </motion.div>
        </AnimatePresence>
        <AnimatePresence>
          {active && held > 0.2 && (
            <motion.div className="voice-hold" role="status" initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.96 }}>
              <Pause size={13} /> Paused for you · I’ll finish my point, then answer <span className="hi">· आपकी बात के बाद</span>
            </motion.div>
          )}
        </AnimatePresence>
        {!active && !connecting && empty && (
          <p className="voice-intro">
            {ayur
              ? 'Tell Medha what you want to heal. She’ll ask about your digestion, sleep and routine, then suggest home remedies and yoga. You can add each one to your plan.'
              : 'Medha knows your conditions and goals. Speak in Hindi, English or Hinglish. She listens, laughs with you, and saves a report when you end the call.'}
          </p>
        )}
      </div>

      <div className="messages voice-transcript">
        {transcript.map(e => (
          <motion.div key={e.id} className={`msg ${e.role === 'patient' ? 'user' : 'ai'}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            {e.role !== 'patient' && <MedhaMark size={28} />}
            <div className="bubble">{e.text}</div>
          </motion.div>
        ))}
        {liveDrafts.map(([role, text]) => (
          <div key={`d-${role}`} className={`msg ${role === 'patient' ? 'user' : 'ai'}`} style={{ opacity: 0.65 }}>
            {role !== 'patient' && <MedhaMark size={28} />}
            <div className="bubble" style={{ borderStyle: 'dashed' }}>{text}<span className="caret" /></div>
          </div>
        ))}
        {tools.map((ui, i) => (
          <div key={`tool-${i}`} className="msg ai" style={{ display: 'block' }}>
            <ToolCard ui={ui} mode={focus === 'ayurveda' ? 'ayurveda' : 'medical'} onPlay={onPlay} />
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="safety-card" style={{ margin: '0 14px 8px' }} role="alert">
          {error}
          <button className="btn btn-sm btn-primary" style={{ marginTop: 8 }} onClick={() => onNavigate('coach')}>Continue in chat · चैट में बात करें</button>
        </div>
      )}

      <div className="call-controls">
        {active ? (
          <>
            <motion.button whileTap={{ scale: 0.9 }} className={`call-round ${muted ? 'on' : ''}`} onClick={() => setMuted(m => !m)} aria-pressed={muted} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}>
              {muted ? <MicOff size={24} /> : <Mic size={24} />}
              <span>{muted ? 'Unmute' : 'Mute'}</span>
            </motion.button>
            <motion.button whileTap={{ scale: 0.9 }} className="call-round end" onClick={() => stop(true)} aria-label="End call and save report">
              <PhoneOff size={28} />
              <span>End & save</span>
            </motion.button>
          </>
        ) : (
          <motion.button whileTap={{ scale: 0.92 }} whileHover={{ scale: 1.04 }} className="call-start" onClick={start} disabled={connecting} aria-label="Start call">
            {connecting ? <Loader2 size={24} className="spin" /> : ayur ? <Leaf size={22} /> : <Phone size={22} />}
            {connecting ? 'Connecting…' : 'Start call · बात शुरू करें'}
          </motion.button>
        )}
      </div>

      {/* after-call summary: what was discussed becomes actions in the app */}
      <AnimatePresence>
        {summary && (
          <motion.div className="sheet-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSummary(null)}>
            <motion.div className="sheet" onClick={e => e.stopPropagation()} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
              <div className="sheet-grip" />
              <div className="text-center">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 12, delay: 0.1 }} style={{ fontSize: 42 }}>🙏</motion.div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 800 }}>Shukriya, {profile.name.split(' ')[0]}!</div>
                <div style={{ fontSize: 13.5, color: 'var(--color-muted)', fontWeight: 700 }}>
                  {Math.floor(summary.seconds / 60)} min {summary.seconds % 60} s call · {summary.turns} things you shared · report {summary.report ? 'saved' : 'being saved'}
                </div>
              </div>
              {summaryActions.length > 0 ? (
                <>
                  <div className="section-title mt-4" style={{ fontSize: 17 }}>From this call <small>इस कॉल से आपके लिए</small></div>
                  <div className="mt-2" style={{ maxHeight: '42vh', overflowY: 'auto' }}>
                    <CareActionList actions={summaryActions} h={care} compact />
                  </div>
                </>
              ) : (
                <p style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--color-ink-2)', textAlign: 'center' }}>Your consultation report has your care plan. Ask Medha for yoga or a home remedy on your next call, and they’ll show up here.</p>
              )}
              <div className="flex gap-2 mt-4">
                <button className="btn btn-ghost btn-sm flex-1" style={{ minHeight: 48 }} onClick={() => { setSummary(null); onNavigate('reports'); }}><FileText size={16} /> View report</button>
                <button className="btn btn-primary btn-sm flex-1" style={{ minHeight: 48 }} onClick={() => { setSummary(null); onNavigate('home'); }}>Done</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
