import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight, Check, ChevronLeft, History, Mic, MicOff, Phone, Play, Plus, Search, Send, ShieldCheck, SquarePen, Trash2, Volume2, VolumeX, WifiOff, X,
} from 'lucide-react';
import { MedhaMark } from '../components/MedhaLogo';
import AnimatedFigure from '../components/AnimatedFigure';
import { AgentAvatar, InlineRemedy, Markdown, TypeReveal } from '../components/ui';
import {
  AGENTS, AGENT_LIST, HELPLINES, TRIAGE_META, keywordRoute, pickHello,
  type AgentId, type AgentReply, type PatientContext,
} from '../lib/agents';
import type { CareActionKind } from '../lib/careActions';
import { EXERCISE_MAP } from '../lib/exercises';
import { canSpeak, speak, stopSpeaking, useDictation } from '../lib/speech';
import {
  addCheckupNote, genId, groupThreads, hasUserMessages, post, threadAgents,
  type AppSettings, type ChatMessage, type ChatThread, type UserProfile,
} from '../lib/store';
import type { Page } from '../App';
import ModeSwitch from '../components/ModeSwitch';
import { ToolCard } from '../components/ToolCards';
import type { Mode } from '../lib/auth';

interface Props {
  profile: UserProfile;
  thread: ChatThread;
  threads: ChatThread[];
  setMessages: (fn: (prev: ChatMessage[]) => ChatMessage[]) => void;
  pinned: AgentId | null;
  setPinned: (a: AgentId | null) => void;
  context: PatientContext;
  settings: AppSettings;
  setSettings: (s: AppSettings) => void;
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  pendingAsk: string | null;
  onAskConsumed: () => void;
  onNewThread: () => void;
  onOpenThread: (id: string) => void;
  onDeleteThread: (id: string) => void;
  isInPlan: (kind: CareActionKind, refId: string) => boolean;
  onAddCare: (kind: CareActionKind, refId: string, source: AgentId) => void;
  onSuggest: (items: { kind: CareActionKind; refId: string }[], source: AgentId) => void;
  onOpenRemedy: (id: string) => void;
  onPlay: (ids: string[]) => void;
  onNavigate: (p: Page) => void;
  mode: Mode;
  onModeChange: (m: Mode) => void;
}

const ROUTE_LABEL: Record<AgentReply['routedBy'], string> = {
  user: 'you chose',
  keywords: 'auto-routed',
  ai: 'AI-routed',
  continuity: 'continuing',
  safety: 'safety priority',
};

function timeGreeting() {
  const h = new Date().getHours();
  if (h < 12) return { line: 'Good morning! ☀️ Chai ho gayi?', hint: 'Subah ka plan dekhein?' };
  if (h < 17) return { line: 'Namaste! 🙏 Lunch ke baad thodi susti? Haha, hota hai.', hint: 'Ek chhota walk?' };
  if (h < 21) return { line: 'Good evening! 🌇 Din kaisa raha?', hint: 'Shaam ka pranayama?' };
  return { line: 'Arre, itni raat tak jaag rahe hain? 🌙', hint: 'Neend ke liye kuch try karein?' };
}

export function welcomeMessage(name: string): ChatMessage {
  const g = timeGreeting();
  return {
    id: genId(),
    role: 'ai',
    content: `${g.line} ${name.split(' ')[0]}, main **Medha** hoon, aur meri poori care team aapke saath hai.\n\nKuch bhi poochiye, jaise aap kisi apne se poochte hain. Main sahi expert tak pahuncha dungi: doctor, vaidya, yoga guru, mann mitra ya lakshya coach. Har sawaal par ek **safety check** bhi hota hai.`,
    createdAt: new Date().toISOString(),
    quickReplies: ['Best yoga for me?', 'Koi gharelu nuskha batao', g.hint],
  };
}

export function introMessage(agent: AgentId, name: string): ChatMessage {
  const a = AGENTS[agent];
  return {
    id: genId(),
    role: 'ai',
    agent,
    routedBy: 'user',
    content: `Namaste ${name.split(' ')[0]}! Main **${a.name}** (${a.nameHi}) hoon. ${pickHello(agent)}`,
    createdAt: new Date().toISOString(),
    quickReplies: a.starters,
  };
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diff = Math.round((today.getTime() - that.getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function Coach(props: Props) {
  const { profile, thread, setMessages, pinned, setPinned, context, settings, setSettings, onPlay, onNavigate } = props;
  const messages = thread.messages;
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState<AgentId | null>(null);
  const [aiOnline, setAiOnline] = useState<boolean | null>(null);
  const [aiReason, setAiReason] = useState('');
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dictation = useDictation((text, final) => {
    setInput(text);
    if (final) inputRef.current?.focus();
  });

  const refreshStatus = () =>
    fetch('/api/agents/status')
      .then(r => r.json())
      .then(d => { setAiOnline(Boolean(d.ai)); setAiReason(d.reason || ''); })
      .catch(() => { setAiOnline(false); setAiReason('Server unreachable'); });

  useEffect(() => {
    refreshStatus();
    return () => stopSpeaking();
  }, []);

  // a fresh thread always opens with a warm welcome
  useEffect(() => {
    if (messages.length === 0) setMessages(() => [pinned ? introMessage(pinned, profile.name) : welcomeMessage(profile.name)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thread.id]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, loading]);

  const lastAi = useMemo(() => [...messages].reverse().find(m => m.role === 'ai'), [messages]);
  const lastAgent = useMemo(() => [...messages].reverse().find(m => m.role === 'ai' && m.agent)?.agent, [messages]);
  const preview = useMemo(() => (pinned ? pinned : keywordRoute(input).agent), [input, pinned]);

  const choose = (agent: AgentId | null) => {
    setPinned(agent);
    if (agent && !(lastAi?.agent === agent && lastAi.routedBy === 'user' && lastAi === messages[messages.length - 1])) {
      setMessages(prev => [...prev, introMessage(agent, profile.name)]);
    }
    inputRef.current?.focus();
  };

  const listen = (m: ChatMessage) => {
    if (speakingId === m.id) { stopSpeaking(); setSpeakingId(null); return; }
    setSpeakingId(m.id);
    speak(m.content).then(() => setSpeakingId(cur => (cur === m.id ? null : cur)));
  };

  const send = async (raw?: string, agentOverride?: AgentId | null) => {
    const text = (raw ?? input).trim();
    if (!text || loading) return;
    dictation.stop();
    stopSpeaking();
    const agentPin = agentOverride !== undefined ? agentOverride : pinned;
    const userMsg: ChatMessage = { id: genId(), role: 'user', content: text, createdAt: new Date().toISOString() };
    const history = messages.slice(-12).map(m => ({ role: m.role, content: m.content, agent: m.agent }));
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(agentPin || keywordRoute(text).agent || lastAgent || 'doctor');
    const started = Date.now();

    const data = await post<AgentReply & { response: string }>('/api/agents/chat', {
      userId: profile.id, sessionId: thread.id, message: text, history, agent: agentPin, context, mode: props.mode,
    });

    // a short, human "typing" pause — instant replies feel robotic
    if (data && data.safety?.level === 'none') {
      const want = 650 + Math.min(1300, (data.reply?.length || 0) * 5);
      const left = want - (Date.now() - started);
      if (left > 0) await sleep(left);
    }

    const aiMsg: ChatMessage = data ? {
      id: genId(),
      role: 'ai',
      content: data.reply,
      createdAt: new Date().toISOString(),
      agent: data.agent,
      routedBy: data.routedBy,
      exercises: data.exercises,
      remedies: data.remedies,
      quickReplies: data.quickReplies,
      handoff: data.handoff,
      safety: data.safety,
      offline: data.offline,
      triage: data.triage,
      checkupNote: data.checkupNote,
      ui: (data as { ui?: ChatMessage['ui'] }).ui,
    } : {
      id: genId(),
      role: 'ai',
      content: 'Oho, connection thoda ruk gaya 😅 Internet check karke ek baar phir bhejiye — main yahin hoon. 🙏',
      createdAt: new Date().toISOString(),
    };
    if (aiMsg.triage === 'next_checkup' && aiMsg.checkupNote) addCheckupNote(aiMsg.checkupNote, aiMsg.agent);
    setFresh(prev => new Set(prev).add(aiMsg.id));
    setMessages(prev => [...prev, aiMsg]);
    setLoading(null);
    if (data) {
      const items = [
        ...(data.exercises || []).map(refId => ({ kind: 'exercise' as const, refId })),
        ...(data.remedies || []).map(refId => ({ kind: 'remedy' as const, refId })),
      ];
      if (items.length) props.onSuggest(items, data.agent);
      if (settings.autoSpeak && canSpeak()) {
        setSpeakingId(aiMsg.id);
        speak(aiMsg.content).then(() => setSpeakingId(cur => (cur === aiMsg.id ? null : cur)));
      }
    }
    if (!data || data.offline || aiOnline === false) refreshStatus();
  };

  // a question handed over from another screen (e.g. "Ask Vaidya Ji" in Heal)
  useEffect(() => {
    if (!props.pendingAsk || loading) return;
    const q = props.pendingAsk;
    props.onAskConsumed();
    const t = setTimeout(() => send(q), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.pendingAsk, thread.id]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const headerAgent = pinned ? AGENTS[pinned] : null;

  return (
    <div className="chat-wrap">
      <div className="chat-header">
        <div className="flex items-center gap-2">
          <button className="icon-btn" onClick={() => onNavigate('home')} aria-label="Back to home"><ChevronLeft size={20} /></button>
          {headerAgent ? <AgentAvatar agent={headerAgent.id} size={40} live /> : <MedhaMark size={40} />}
          <div className="flex-1 min-w-0">
            <div style={{ fontSize: 15.5, fontWeight: 800, lineHeight: 1.2 }} className="truncate">
              {headerAgent ? `${headerAgent.name} · ${headerAgent.nameHi}` : 'Medha Care Team'}
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: aiOnline === false ? 'var(--color-warn)' : 'var(--color-good)' }} className="flex items-center gap-1 min-w-0">
              {loading
                ? <span className="truncate" style={{ color: AGENTS[loading].color }}>typing…</span>
                : aiOnline === false
                  ? <span className="truncate" title={aiReason}><WifiOff size={12} style={{ display: 'inline', verticalAlign: '-1px' }} /> Built-in guidance{aiReason ? ` · ${aiReason}` : ''}</span>
                  : <><span className="online-dot-sm" /> <span className="truncate">{headerAgent ? `${headerAgent.role} · online` : 'Online · auto-routes to the right expert'}</span></>}
            </div>
          </div>
          {canSpeak() && (
            <button className={`icon-btn ${settings.autoSpeak ? 'icon-on' : ''}`} onClick={() => { if (settings.autoSpeak) stopSpeaking(); setSettings({ ...settings, autoSpeak: !settings.autoSpeak }); }}
              aria-pressed={settings.autoSpeak} aria-label={settings.autoSpeak ? 'Turn off spoken replies' : 'Read replies aloud'} title="Read replies aloud">
              {settings.autoSpeak ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          )}
          <button className="icon-btn" onClick={() => props.setHistoryOpen(true)} aria-label="Conversation history"><History size={18} /></button>
          <button className="icon-btn" onClick={() => onNavigate('voice')} aria-label="Start voice call"><Phone size={17} /></button>
        </div>
        <div style={{ marginTop: 8 }}><ModeSwitch mode={props.mode} onChange={props.onModeChange} compact /></div>
        <div className="agent-tabs" role="tablist" aria-label="Choose expert">
          <button role="tab" aria-selected={!pinned} className={`agent-tab ${!pinned ? 'on' : ''}`} onClick={() => choose(null)} style={{ ['--ac' as string]: 'var(--color-primary)', ['--as' as string]: 'var(--color-primary-50)' }}>
            <span className="dot" style={{ background: 'var(--color-primary-100)' }}>✨</span> Auto
          </button>
          {AGENT_LIST.map(a => (
            <button key={a.id} role="tab" aria-selected={pinned === a.id} className={`agent-tab ${pinned === a.id ? 'on' : ''}`} onClick={() => choose(a.id)}
              style={{ ['--ac' as string]: a.color, ['--as' as string]: a.soft }}>
              <span className="dot" style={{ background: a.soft }}>{a.emoji}</span> {a.name}
            </button>
          ))}
        </div>
      </div>

      <div className="messages" aria-live="polite">
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayLabel(prev.createdAt) !== dayLabel(m.createdAt);
          const sep = newDay && <div className="day-sep"><span>{dayLabel(m.createdAt)}</span></div>;
          if (m.role === 'user') {
            return (
              <div key={m.id}>
                {sep}
                <motion.div className="msg user" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 28 }}>
                  <div className="bubble" style={{ whiteSpace: 'pre-wrap' }}>{m.content}<span className="msg-time">{clock(m.createdAt)} <Check size={11} /></span></div>
                </motion.div>
              </div>
            );
          }
          const a = m.agent ? AGENTS[m.agent] : null;
          const isLast = m.id === lastAi?.id;
          const isFresh = fresh.has(m.id);
          return (
            <div key={m.id}>
              {sep}
              <motion.div className="msg ai" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 26 }}>
                {a ? <AgentAvatar agent={a.id} size={32} live={speakingId === m.id} /> : <MedhaMark size={32} />}
                <div className="bubble">
                  <div className="bubble-head" style={{ color: a?.color || 'var(--color-primary-700)' }}>
                    {a ? a.name : 'Medha'}
                    {m.routedBy && <span className="route-tag">{ROUTE_LABEL[m.routedBy]}</span>}
                    {m.safety && <span className="route-tag" title="Every message is checked for red-flag symptoms"><ShieldCheck size={10} style={{ display: 'inline', verticalAlign: '-1px' }} /> checked</span>}
                    {m.offline && <span className="route-tag">built-in</span>}
                  </div>

                  {m.safety && m.safety.level !== 'none' && (
                    <div className={`safety-card ${m.safety.level === 'urgent' ? 'urgent' : ''}`} role="alert">
                      <div style={{ marginBottom: 6 }}>
                        {m.safety.level === 'crisis' ? '💜 You are not alone — help is available right now'
                          : m.safety.level === 'emergency' ? `🚨 Possible emergency: ${m.safety.flags.join(', ')}`
                            : `⚠️ Needs a doctor today: ${m.safety.flags.join(', ')}`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {HELPLINES.filter(h => m.safety!.level === 'crisis' ? h.number !== '108' : h.number !== '14416').map(h => (
                          <a key={h.number} className="call-btn" href={`tel:${h.number}`}><Phone size={12} /> {h.number} · {h.label}</a>
                        ))}
                      </div>
                    </div>
                  )}

                  {m.triage === 'doctor_today' && (!m.safety || m.safety.level === 'none') && (
                    <div className="safety-card urgent" role="status">{TRIAGE_META.doctor_today.emoji} {TRIAGE_META.doctor_today.label}</div>
                  )}

                  {isFresh ? <TypeReveal text={m.content} animate /> : <Markdown text={m.content} />}

                  {m.ui && <ToolCard ui={m.ui} mode={props.mode} onPlay={onPlay} />}

                  {m.triage === 'next_checkup' && m.checkupNote && (
                    <div className="route-tag" style={{ display: 'inline-block', marginTop: 8, whiteSpace: 'normal' }} title="Saved to Profile → Questions for your next visit">
                      📝 Saved for next check-up: {m.checkupNote}
                    </div>
                  )}

                  {m.exercises?.map(id => {
                    const ex = EXERCISE_MAP[id];
                    if (!ex) return null;
                    const inPlan = props.isInPlan('exercise', id);
                    return (
                      <div key={id} className="inline-ex">
                        <button className="mini" onClick={() => onPlay([id])} aria-label={`Start ${ex.name}`} style={{ border: 0, padding: 0 }}><AnimatedFigure exercise={ex} compact /></button>
                        <button className="flex-1 min-w-0 text-left" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => onPlay([id])}>
                          <div style={{ fontSize: 13.5, fontWeight: 800, lineHeight: 1.25 }}>{ex.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 700 }}><span className="hi">{ex.nameHi}</span> · {ex.minutes} min</div>
                        </button>
                        <div className="flex gap-1">
                          {inPlan
                            ? <span className="chip" style={{ background: 'var(--color-primary-50)', color: 'var(--color-primary-700)' }}><Check size={11} /> Plan</span>
                            : <button className="chip tap" style={{ background: '#fff', color: 'var(--color-primary-700)', border: '1.5px solid var(--color-primary-100)' }} onClick={() => props.onAddCare('exercise', id, m.agent || 'yoga')} aria-label={`Add ${ex.name} to plan`}><Plus size={11} /> Plan</button>}
                          <button className="chip tap" style={{ background: 'var(--color-primary)', color: '#fff', border: 0 }} onClick={() => onPlay([id])}><Play size={11} fill="#fff" /> Start</button>
                        </div>
                      </div>
                    );
                  })}

                  {m.remedies?.map(id => (
                    <InlineRemedy key={id} id={id} added={props.isInPlan('remedy', id)} onOpen={() => props.onOpenRemedy(id)} onAdd={() => props.onAddCare('remedy', id, m.agent || 'vaidya')} />
                  ))}

                  {m.handoff && isLast && (
                    <button className="btn btn-sm btn-ghost mt-2" onClick={() => choose(m.handoff!)} style={{ borderColor: AGENTS[m.handoff].color, color: AGENTS[m.handoff].color }}>
                      {AGENTS[m.handoff].emoji} Continue with {AGENTS[m.handoff].name} <ArrowRight size={14} />
                    </button>
                  )}

                  <div className="bubble-foot">
                    <span className="msg-time static">{clock(m.createdAt)}</span>
                    {canSpeak() && (
                      <button className={`listen-btn ${speakingId === m.id ? 'on' : ''}`} onClick={() => listen(m)} aria-label={speakingId === m.id ? 'Stop reading' : 'Read aloud'}>
                        {speakingId === m.id ? <><span className="eq"><i /><i /><i /></span> Stop</> : <><Volume2 size={12} /> Listen</>}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
              {isLast && !loading && m.quickReplies && m.quickReplies.length > 0 && (
                <div className="quick-replies mt-2">
                  {m.quickReplies.map((q, qi) => (
                    <motion.button key={q} className="quick-reply" onClick={() => send(q)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: (isFresh ? 0.9 : 0) + qi * 0.08 } }} whileTap={{ scale: 0.95 }}>
                      {q}
                    </motion.button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <AnimatePresence>
          {loading && (
            <motion.div className="msg ai" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}>
              <AgentAvatar agent={loading} size={32} live />
              <div className="bubble typing-bubble" style={{ color: AGENTS[loading].color }}>
                <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 2 }}>{AGENTS[loading].name} is typing…</div>
                <div className="typing"><span /><span /><span /></div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div ref={endRef} />
      </div>

      <div>
        {(dictation.listening || dictation.error) && (
          <div className="dictation-bar" style={{ color: dictation.error ? 'var(--color-bad)' : 'var(--color-sky)' }}>
            {dictation.error || <><span className="eq"><i /><i /><i /></span> Listening… boliye, main sun rahi hoon</>}
          </div>
        )}
        {!pinned && preview && input.trim() && !dictation.listening && (
          <div className="route-preview" style={{ color: AGENTS[preview].color }}>
            {AGENTS[preview].emoji} Will go to {AGENTS[preview].name}
          </div>
        )}
        <div className="composer">
          <input
            ref={inputRef}
            placeholder={pinned ? `Ask ${AGENTS[pinned].name}…` : 'Type or speak in Hindi / English…'}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onKey}
            disabled={Boolean(loading)}
            aria-label="Message"
          />
          {dictation.supported && (
            <button className={`mic-btn ${dictation.listening ? 'on' : ''}`} onClick={() => (dictation.listening ? dictation.stop() : dictation.start('hi-IN'))} aria-label={dictation.listening ? 'Stop voice typing' : 'Voice typing'} disabled={Boolean(loading)}>
              {dictation.listening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
          )}
          <motion.button className="send-btn" onClick={() => send()} disabled={!input.trim() || Boolean(loading)} aria-label="Send" whileTap={{ scale: 0.85, rotate: -15 }}>
            <Send size={19} />
          </motion.button>
        </div>
      </div>

      <AnimatePresence>
        {props.historyOpen && <HistoryDrawer {...props} onClose={() => props.setHistoryOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}

// ─── Conversation history drawer ──────────────────────────────────────

function preview(t: ChatThread) {
  const last = [...t.messages].reverse().find(m => m.content.trim());
  return (last?.content || '').replace(/\*\*/g, '').replace(/\s+/g, ' ').slice(0, 80);
}

function stamp(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function HistoryDrawer({ threads, thread, onOpenThread, onNewThread, onDeleteThread, onClose }: Props & { onClose: () => void }) {
  const [q, setQ] = useState('');
  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = threads.filter(t => hasUserMessages(t) || t.id === thread.id);
    if (!needle) return list;
    return list.filter(t => t.title.toLowerCase().includes(needle) || t.messages.some(m => m.content.toLowerCase().includes(needle)));
  }, [threads, thread.id, q]);
  const groups = groupThreads(visible);
  const total = threads.filter(hasUserMessages).length;

  return (
    <motion.div className="drawer-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.aside className="drawer" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Conversation history"
        initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 34 }}>
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <div className="font-display" style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.1 }}>Your conversations</div>
            <div className="hi" style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>आपकी बातचीत · {total} saved</div>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close history"><X size={18} /></button>
        </div>
        <button className="btn btn-primary btn-block mt-3" style={{ minHeight: 46 }} onClick={() => { onNewThread(); onClose(); }}>
          <SquarePen size={17} /> New conversation
        </button>
        <div className="search-box mt-3">
          <Search size={16} color="var(--color-muted)" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search your chats…" aria-label="Search conversations" />
        </div>

        <div className="drawer-list">
          {groups.length === 0 && <div className="text-center" style={{ color: 'var(--color-muted)', fontWeight: 700, padding: 24 }}>{q ? 'No chats match your search.' : 'No conversations yet — say hello! 👋'}</div>}
          {groups.map(g => (
            <div key={g.label}>
              <div className="drawer-group">{g.label} <span className="hi">· {g.labelHi}</span></div>
              <AnimatePresence initial={false}>
                {g.threads.map(t => {
                  const agents = threadAgents(t).slice(0, 3);
                  const active = t.id === thread.id;
                  return (
                    <motion.div key={t.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40, height: 0 }}
                      className={`thread-row ${active ? 'active' : ''}`}>
                      <button className="flex items-center gap-2.5 flex-1 min-w-0 text-left" style={{ background: 'none', border: 0, padding: 0 }} onClick={() => { onOpenThread(t.id); onClose(); }}>
                        <div className="avatar-stack">
                          {agents.length ? agents.map(a => <AgentAvatar key={a} agent={a} size={28} />) : <MedhaMark size={28} />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="truncate flex-1" style={{ fontSize: 14, fontWeight: 800 }}>{t.title}</span>
                            <span style={{ fontSize: 11, color: 'var(--color-muted)', fontWeight: 700, flexShrink: 0 }}>{stamp(t.updatedAt)}</span>
                          </div>
                          <div className="truncate" style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>{preview(t) || 'Empty conversation'}</div>
                          <div style={{ fontSize: 11, color: 'var(--color-muted)', fontWeight: 700 }}>{plural(t.messages.filter(m => m.role === 'user').length, 'message')}{t.restored ? ' · restored' : ''}{active ? ' · open now' : ''}</div>
                        </div>
                      </button>
                      <button className="thread-del" onClick={() => { if (confirm(`Delete “${t.title}”? · यह बातचीत मिटाएँ?`)) onDeleteThread(t.id); }} aria-label={`Delete ${t.title}`}>
                        <Trash2 size={15} />
                      </button>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          ))}
        </div>
      </motion.aside>
    </motion.div>
  );
}
