import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Activity, Home as HomeIcon, MessageCircle, Target } from 'lucide-react';
import Onboarding from './pages/Onboarding';
import Home from './pages/Home';
import Coach, { introMessage } from './pages/Coach';
import Move from './pages/Move';
import Goals from './pages/Goals';
import Profile from './pages/Profile';
import Reports from './pages/Reports';
import Voice from './pages/Voice';
import Login from './pages/Login';
import { ModeBar } from './components/ModeSwitch';
import { clearToken, fetchMe, getToken, logout, type Mode, type ServerUser } from './lib/auth';
import Heal, { type HealTab } from './pages/Heal';
import ExercisePlayer from './components/ExercisePlayer';
import MetricSheet from './components/MetricSheet';
import RemedySheet from './components/RemedySheet';
import type { CareHandlers } from './components/CareActions';
import { Confetti, Toast } from './components/ui';
import { MedhaMark } from './components/MedhaLogo';
import type { AgentId } from './lib/agents';
import { EXERCISE_MAP } from './lib/exercises';
import { REMEDY_MAP, type PrakritiResult } from './lib/remedies';
import {
  careActionId, careActionPlanItems, mergeSuggestions,
  type CareAction, type CareActionKind,
} from './lib/careActions';
import {
  METRICS, buildDailyPlan, dateKey, dayCompletion, goalProgress, goalsFor, healthScore, lastNDays, metricTarget, streak as calcStreak,
  type DayLog, type MetricKey, type MetricLog, type PlanItem,
} from './lib/carePlan';
import {
  DEFAULT_SETTINGS, KEYS, buildContext, genId, hasUserMessages, load, loadThreads, newThread, save, syncActivity, syncMetric, syncProfile,
  modeOf, threadMode, threadTitle, trimThreads,
  type AppSettings, type ChatMessage, type ChatThread, type UserProfile,
} from './lib/store';

export type Page = 'home' | 'coach' | 'heal' | 'move' | 'goals' | 'profile' | 'reports' | 'voice';

interface PlayerState { queue: string[]; title?: string; planItemId?: string }
interface SheetState { metric: MetricKey; planItemId?: string }

const NAV: { id: Page; label: string; Icon: typeof HomeIcon }[] = [
  { id: 'home', label: 'Home', Icon: HomeIcon },
  { id: 'coach', label: 'Coach', Icon: MessageCircle },
  { id: 'heal', label: 'Heal', Icon: HomeIcon },
  { id: 'move', label: 'Move', Icon: Activity },
  { id: 'goals', label: 'Goals', Icon: Target },
];

const PAGES: Page[] = ['home', 'coach', 'heal', 'move', 'goals', 'profile', 'reports', 'voice'];

function pageFromHash(): Page {
  const h = window.location.hash.replace(/^#\/?/, '') as Page;
  return PAGES.includes(h) ? h : 'home';
}

/** A profile built from what the server knows (new phone, cleared browser). */
function profileFromServer(u: ServerUser, prev?: UserProfile | null): UserProfile {
  const same = prev && prev.id === u.id ? prev : null;
  return {
    ...(same || {}),
    id: u.id,
    name: u.name || same?.name || '',
    age: u.age || 0,
    gender: u.gender || '',
    phone: u.phone,
    language: u.language || 'hinglish',
    treatment_preference: u.treatmentPreference || 'both',
    conditions: u.conditions?.length ? u.conditions : same?.conditions || [],
    medicines: u.medicines?.length ? u.medicines : same?.medicines || [],
    onboarding_complete: true,
    mode: u.mode,
    prakriti: same?.prakriti ?? null,
  };
}

function prune<T>(log: Record<string, T>, keepDays = 90): Record<string, T> {
  const keep = new Set(lastNDays(keepDays));
  return Object.fromEntries(Object.entries(log).filter(([d]) => keep.has(d)));
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile | null>(() => {
    const p = load<UserProfile | null>(KEYS.profile, null);
    return p?.onboarding_complete ? p : null;
  });
  const [authed, setAuthed] = useState<boolean>(() => Boolean(getToken()));
  const [newUser, setNewUser] = useState<ServerUser | null>(null);
  const [page, setPageState] = useState<Page>(pageFromHash);
  const [pinned, setPinned] = useState<AgentId | null>(null);
  const [threads, setThreads] = useState<ChatThread[]>(loadThreads);
  const [activeId, setActiveId] = useState<string>(() => {
    const saved = load<string>(KEYS.activeThread, '');
    return saved || '';
  });
  const [days, setDays] = useState<DayLog>(() => load(KEYS.days, {}));
  const [exDays, setExDays] = useState<DayLog>(() => load(KEYS.exDays, {}));
  const [logs, setLogs] = useState<MetricLog[]>(() => load(KEYS.metrics, []));
  const [actions, setActions] = useState<CareAction[]>(() => load(KEYS.careActions, []));
  const [settings, setSettingsState] = useState<AppSettings>(() => ({ ...DEFAULT_SETTINGS, ...load<Partial<AppSettings>>(KEYS.settings, {}) }));
  const [voiceGuide, setVoiceGuide] = useState<boolean>(() => load(KEYS.voiceGuide, true));
  const [player, setPlayer] = useState<PlayerState | null>(null);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [remedyId, setRemedyId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [pendingAsk, setPendingAsk] = useState<string | null>(null);
  const [healTab, setHealTab] = useState<HealTab>('plan');
  const [toast, setToast] = useState<string | null>(null);
  const [burst, setBurst] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const restoredFor = useRef<string | null>(null);

  // ─── hash routing (browser/phone back button works) ──────
  const setPage = useCallback((p: Page) => {
    setPageState(p);
    const target = p === 'home' ? '#/' : `#/${p}`;
    if (window.location.hash !== target) window.location.hash = target;
  }, []);
  useEffect(() => {
    const onHash = () => {
      // deep link to an exercise: #/play/<exerciseId>
      const play = window.location.hash.match(/^#\/play\/([a-z_]+)$/);
      if (play && EXERCISE_MAP[play[1]]) {
        setPageState('move');
        setPlayer({ queue: [play[1]] });
        return;
      }
      // deep link to a remedy: #/remedy/<remedyId>
      const rem = window.location.hash.match(/^#\/remedy\/([a-z_]+)$/);
      if (rem && REMEDY_MAP[rem[1]]) {
        setPageState('heal');
        setRemedyId(rem[1]);
        return;
      }
      setPageState(pageFromHash());
    };
    onHash();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // ─── conversations (kept separately for each mode) ───────
  const mode: Mode = modeOf(profile);
  const modeThreads = useMemo(() => threads.filter(t => threadMode(t) === mode), [threads, mode]);
  // always have an active thread in the current mode
  const thread = useMemo(() => modeThreads.find(t => t.id === activeId), [modeThreads, activeId]);
  useEffect(() => {
    if (thread) return;
    const latest = [...modeThreads].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (latest) { setActiveId(latest.id); return; }
    const t = newThread([], mode);
    setThreads(prev => [...prev, t]);
    setActiveId(t.id);
  }, [thread, modeThreads, mode]);

  const setMessages = useCallback((fn: (prev: ChatMessage[]) => ChatMessage[]) => {
    setThreads(prev => prev.map(t => {
      if (t.id !== activeId) return t;
      const messages = fn(t.messages);
      return { ...t, messages, title: t.restored && t.title !== 'New conversation' ? t.title : threadTitle(messages), updatedAt: new Date().toISOString() };
    }));
  }, [activeId]);

  /** Start a fresh conversation (reuses the current one if nothing was asked yet). */
  const startThread = useCallback((seed: ChatMessage[] = []) => {
    const current = threads.find(t => t.id === activeId);
    if (current && !hasUserMessages(current)) {
      setThreads(prev => prev.map(t => (t.id === current.id ? { ...t, messages: seed, updatedAt: new Date().toISOString() } : t)));
      return current.id;
    }
    const t = newThread(seed, mode);
    setThreads(prev => [...prev, t]);
    setActiveId(t.id);
    return t.id;
  }, [threads, activeId, mode]);

  const openThread = (id: string) => {
    setActiveId(id);
    const t = threads.find(x => x.id === id);
    const last = t && [...t.messages].reverse().find(m => m.role === 'ai' && m.routedBy === 'user')?.agent;
    setPinned(last || null);
    setPage('coach');
  };

  const deleteThread = (id: string) => {
    setThreads(prev => prev.filter(t => t.id !== id));
    if (id === activeId) setActiveId('');
    if (profile) fetch(`/api/chat/${encodeURIComponent(profile.id)}/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    notify('🗑️ Conversation deleted');
  };

  // ─── persistence ─────────────────────────────────────────
  useEffect(() => save(KEYS.days, prune(days)), [days]);
  useEffect(() => save(KEYS.exDays, prune(exDays)), [exDays]);
  useEffect(() => save(KEYS.metrics, logs), [logs]);
  useEffect(() => save(KEYS.careActions, actions), [actions]);
  useEffect(() => save(KEYS.settings, settings), [settings]);
  useEffect(() => save(KEYS.voiceGuide, voiceGuide), [voiceGuide]);
  useEffect(() => save(KEYS.threads, trimThreads(threads.filter(t => hasUserMessages(t) || t.id === activeId))), [threads, activeId]);
  useEffect(() => { if (activeId) save(KEYS.activeThread, activeId); }, [activeId]);
  useEffect(() => { if (profile) save(KEYS.profile, profile); }, [profile]);

  // on start: make sure the server knows this patient, merge server-side readings,
  // and restore saved conversations if this device has none (new phone, cleared browser)
  useEffect(() => {
    if (!profile) return;
    try { localStorage.removeItem('medha_routines'); } catch { /* legacy key */ }
    syncProfile(profile).then(() =>
      fetch(`/api/metrics/${encodeURIComponent(profile.id)}`)
        .then(r => (r.ok ? r.json() : { logs: [] }))
        .then((d: { logs: { id: string; metric: MetricKey; value: number; logged_at: string }[] }) => {
          if (!d.logs?.length) return;
          setLogs(prev => {
            const ids = new Set(prev.map(l => l.id));
            const extra = d.logs.filter(l => !ids.has(l.id) && l.metric in METRICS).map(l => ({ id: l.id, metric: l.metric, value: l.value, at: l.logged_at }));
            return extra.length ? [...prev, ...extra] : prev;
          });
        })
        .catch(() => {}),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  useEffect(() => {
    if (!profile || restoredFor.current === profile.id) return;
    restoredFor.current = profile.id;
    if (threads.some(hasUserMessages)) return;
    const uid = encodeURIComponent(profile.id);
    fetch(`/api/chat/${uid}/sessions`)
      .then(r => (r.ok ? r.json() : { sessions: [] }))
      .then(async (d: { sessions: { id: string; startedAt: string; lastMessageAt: string; firstMessage: string; mode?: Mode }[] }) => {
        const restored: ChatThread[] = [];
        for (const s of (d.sessions || []).slice(0, 20)) {
          const res = await fetch(`/api/chat/${uid}/sessions/${encodeURIComponent(s.id)}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
          const messages: ChatMessage[] = (res?.messages || []).map((m: ChatMessage) => ({ id: m.id || genId(), role: m.role, content: m.content, agent: m.agent, createdAt: m.createdAt }));
          if (!messages.some(m => m.role === 'user')) continue;
          restored.push({ id: s.id, title: threadTitle(messages), createdAt: s.startedAt, updatedAt: s.lastMessageAt, messages, restored: true, mode: s.mode === 'ayurveda' ? 'ayurveda' : 'medical' });
        }
        if (restored.length) {
          setThreads(prev => [...prev.filter(t => !restored.some(r => r.id === t.id)), ...restored]);
          notify(`💬 Restored ${restored.length} saved conversation${restored.length > 1 ? 's' : ''}`);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  // the server is the source of truth for who is logged in
  useEffect(() => {
    if (!authed) return;
    fetchMe().then(u => {
      if (u === undefined) return; // offline: keep going with local data
      if (u === null) { setAuthed(false); return; }
      if (!u.onboarding_complete) { setNewUser(u); setProfile(null); return; }
      setProfile(prev => profileFromServer(u, prev));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed]);

  const clearLocal = () => {
    Object.values(KEYS).forEach(k => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
    setDays({}); setExDays({}); setLogs([]); setActions([]); setThreads([]); setActiveId(''); setPinned(null);
    restoredFor.current = null;
  };

  const onLoggedIn = (u: ServerUser, isNew: boolean) => {
    const local = load<UserProfile | null>(KEYS.profile, null);
    setAuthed(true);
    if (u.onboarding_complete) {
      if (local && local.id !== u.id) clearLocal(); // another account was used on this device
      setProfile(profileFromServer(u, local));
      setNewUser(null);
    } else if (isNew && local?.onboarding_complete) {
      // first login on a device that already had a profile: keep it, under the new account
      const moved: UserProfile = { ...local, id: u.id, phone: u.phone, mode: modeOf(local) };
      setProfile(moved);
      syncProfile(moved);
      restoredFor.current = u.id;
    } else {
      if (local && local.id !== u.id) clearLocal();
      setProfile(null);
      setNewUser(u);
    }
  };

  const setMode = (m: Mode) => {
    if (!profile || modeOf(profile) === m) return;
    const p = { ...profile, mode: m };
    setProfile(p);
    syncProfile(p);
    setPinned(null);
    notify(m === 'ayurveda' ? '🌿 Ayurveda mode: your Ayurvedic profile and chats' : '🩺 Medical mode: your modern medicine profile and chats');
  };

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // ─── derived care plan state ─────────────────────────────
  const conditions = profile?.conditions ?? [];
  const pref = profile?.treatment_preference ?? 'both';
  const basePlan = useMemo(() => buildDailyPlan(conditions, pref), [conditions, pref]);
  const plan = useMemo(() => {
    const extra = careActionPlanItems(actions).filter(item => !basePlan.some(b => b.id === item.id));
    return [...basePlan, ...extra].sort((a, b) => a.time.localeCompare(b.time));
  }, [basePlan, actions]);
  const goalDefs = useMemo(() => goalsFor(conditions), [conditions]);
  const goals = useMemo(() => goalDefs.map(g => goalProgress(g, plan, days, logs)), [goalDefs, plan, days, logs]);
  const score = useMemo(() => healthScore(plan, days, goals), [plan, days, goals]);
  const streakDays = useMemo(() => calcStreak(plan, days), [plan, days]);
  const today = dateKey();
  const doneToday = days[today] || [];
  const exercisesDone = exDays[today] || [];
  const context = useMemo(
    () => (profile ? buildContext(profile, plan, days, goals, logs, score, streakDays) : null),
    [profile, plan, days, goals, logs, score, streakDays],
  );

  // ─── care actions (suggestions from chats & calls → daily plan) ──
  const isInPlan = useCallback((kind: CareActionKind, refId: string) => {
    if (kind === 'exercise') return plan.some(p => p.action?.type === 'session' && p.action.ids.includes(refId));
    return plan.some(p => p.id === refId || (p.action?.type === 'remedy' && p.action.id === refId));
  }, [plan]);

  const suggest = useCallback((items: { kind: CareActionKind; refId: string }[], source: CareAction['source'], threadId?: string) => {
    setActions(prev => mergeSuggestions(prev, items, source, threadId));
  }, []);

  const addCare = useCallback((kind: CareActionKind, refId: string, source: CareAction['source'] = 'self') => {
    const id = careActionId(kind, refId);
    const now = new Date().toISOString();
    setActions(prev => {
      const existing = prev.find(a => a.id === id);
      if (existing) return prev.map(a => (a.id === id ? { ...a, status: 'added', addedAt: now } : a));
      return [{ id, kind, refId, source, suggestedAt: now, status: 'added', addedAt: now }, ...prev];
    });
    const name = kind === 'exercise' ? EXERCISE_MAP[refId]?.name : REMEDY_MAP[refId]?.name;
    notify(`✨ ${name} added to your daily plan`);
  }, [notify]);

  const removeCare = useCallback((a: CareAction) => {
    setActions(prev => prev.map(x => (x.id === a.id ? { ...x, status: 'dismissed' } : x)));
    notify('Removed from your daily plan');
  }, [notify]);

  const care: CareHandlers = useMemo(() => ({
    onAdd: a => addCare(a.kind, a.refId, a.source),
    onRemove: removeCare,
    onDismiss: a => setActions(prev => prev.map(x => (x.id === a.id ? { ...x, status: 'dismissed' } : x))),
    onPlay: id => setPlayer({ queue: [id] }),
    onOpenRemedy: id => setRemedyId(id),
    isInPlan,
  }), [addCare, removeCare, isInPlan]);

  // ─── plan actions ────────────────────────────────────────
  const markPlan = useCallback((ids: string[], done: boolean) => {
    if (!profile || !ids.length) return;
    const current = days[today] || [];
    const next = new Set(current);
    ids.forEach(id => (done ? next.add(id) : next.delete(id)));
    if (done && dayCompletion(plan, current) < 1 && dayCompletion(plan, [...next]) >= 1) {
      setBurst(b => b + 1);
      setTimeout(() => notify('🌟 Perfect day! बहुत बढ़िया — every task done'), 50);
    }
    setDays(prev => {
      const cur = new Set(prev[today] || []);
      ids.forEach(id => (done ? cur.add(id) : cur.delete(id)));
      return { ...prev, [today]: [...cur] };
    });
    ids.forEach(id => syncActivity(profile.id, 'plan', id, done));
  }, [profile, plan, today, days, notify]);

  const togglePlan = (id: string) => {
    const done = !doneToday.includes(id);
    markPlan([id], done);
    if (done) {
      const item = plan.find(p => p.id === id);
      if (item) notify(`✓ ${item.title}`);
    }
  };

  const runAction = (item: PlanItem) => {
    const a = item.action;
    if (!a) return togglePlan(item.id);
    if (a.type === 'session') setPlayer({ queue: a.ids, title: item.title, planItemId: item.id });
    else if (a.type === 'log') setSheet({ metric: a.metric, planItemId: item.id });
    else if (a.type === 'remedy') setRemedyId(a.id);
    else openAgent(a.agent as AgentId, a.prompt);
  };

  const onExerciseDone = useCallback((id: string, seconds: number) => {
    if (!profile) return;
    const nowDone = new Set([...(exDays[today] || []), id]);
    setExDays(prev => ({ ...prev, [today]: [...new Set([...(prev[today] || []), id])] }));
    syncActivity(profile.id, 'exercise', id, true, seconds);
    // a plan item is complete once all of its exercises are done today
    const completed = plan
      .filter(p => p.action?.type === 'session' && p.action.ids.every(x => nowDone.has(x)))
      .map(p => p.id)
      .filter(pid => !doneToday.includes(pid));
    if (completed.length) markPlan(completed, true);
  }, [profile, exDays, today, plan, doneToday, markPlan]);

  const saveMetric = (value: number) => {
    if (!profile || !sheet) return;
    const def = METRICS[sheet.metric];
    const log: MetricLog = { id: genId(), metric: sheet.metric, value, at: new Date().toISOString() };
    setLogs(prev => [...prev, log]);
    syncMetric(profile.id, log);
    const related = plan.filter(p => p.action?.type === 'log' && p.action.metric === sheet.metric).map(p => p.id);
    markPlan([...new Set([...(sheet.planItemId ? [sheet.planItemId] : []), ...related])], true);
    notify(`${def.emoji} ${def.label} saved: ${value} ${def.unit}`);
    setSheet(null);
  };

  const deleteLog = (id: string) => {
    setLogs(prev => prev.filter(l => l.id !== id));
    if (profile) fetch(`/api/metrics/${encodeURIComponent(profile.id)}/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
  };

  const updateProfile = (p: UserProfile, msg = 'Profile updated ✨') => {
    setProfile(p);
    syncProfile(p);
    notify(msg);
  };

  const savePrakriti = (pk: PrakritiResult | null) => {
    if (!profile) return;
    const p = { ...profile, prakriti: pk };
    setProfile(p);
    syncProfile(p);
  };

  const exportData = () => {
    const blob = new Blob([JSON.stringify({
      profile, readings: logs, planHistory: days, exerciseHistory: exDays, careActions: actions,
      conversations: threads.filter(hasUserMessages).map(t => ({ id: t.id, title: t.title, createdAt: t.createdAt, updatedAt: t.updatedAt, messages: t.messages.map(m => ({ role: m.role, agent: m.agent, content: m.content, at: m.createdAt })) })),
      exportedAt: new Date().toISOString(),
    }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `medha-health-data-${today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const signOut = async () => {
    await logout();
    clearLocal();
    setProfile(null);
    setAuthed(false);
    setPage('home');
  };

  const reset = () => {
    Object.values(KEYS).forEach(k => { try { localStorage.removeItem(k); } catch { /* ignore */ } });
    void logout();
    setAuthed(false);
    setProfile(null);
    setDays({});
    setExDays({});
    setLogs([]);
    setActions([]);
    setThreads([]);
    setActiveId('');
    setPinned(null);
    setPage('home');
  };

  /** Open the chat with an expert. With a question, it starts a fresh, focused conversation. */
  function openAgent(agent: AgentId | null, question?: string) {
    setPinned(agent);
    if (question) {
      startThread(agent && profile ? [introMessage(agent, profile.name)] : []);
      setPendingAsk(question);
    } else if (agent && profile) {
      setMessages(prev => {
        const last = prev[prev.length - 1];
        if (last?.role === 'ai' && last.agent === agent && last.routedBy === 'user') return prev;
        if (!prev.some(m => m.role === 'user')) return [introMessage(agent, profile.name)];
        return [...prev, introMessage(agent, profile.name)];
      });
    }
    setPage('coach');
  }

  const navigate = (p: Page) => {
    setPage(p);
    window.scrollTo({ top: 0 });
  };

  const openHeal = (tab: HealTab = 'plan') => {
    setHealTab(tab);
    navigate('heal');
  };

  // ─── render ──────────────────────────────────────────────
  if (!authed) return <Login onLoggedIn={onLoggedIn} />;

  if (!profile && !newUser) {
    return (
      <div className="onboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <MedhaMark size={72} animated />
        <p style={{ fontWeight: 700, color: 'var(--color-muted)' }}>Loading your profile…</p>
      </div>
    );
  }

  if (!profile || !context) {
    return (
      <Onboarding
        account={newUser ? { id: newUser.id, phone: newUser.phone } : undefined}
        onComplete={p => {
          setNewUser(null);
          const withDate: UserProfile = { ...p, mode: p.treatment_preference === 'ayurveda' ? 'ayurveda' : 'medical', joinedAt: p.joinedAt || new Date().toISOString() };
          setProfile(withDate);
          syncProfile(withDate);
          setThreads([]);
          setActiveId('');
          setPage('home');
        }}
      />
    );
  }

  const fullScreen = page === 'coach' || page === 'voice';
  const activeThread = thread || modeThreads[0];
  const voiceFocus = mode === 'ayurveda' ? 'ayurveda' : 'general';

  return (
    <MotionConfig reducedMotion="user">
      <div className={`app ${mode === 'ayurveda' ? 'mode-ayur' : 'mode-med'}`}>
        {!fullScreen && <ModeBar mode={mode} onChange={setMode} onReports={page === 'reports' ? undefined : () => navigate('reports')} />}
        {page === 'home' && (
          <Home
            profile={profile} plan={plan} done={doneToday} score={score} streak={streakDays} goals={goals} exercisesDone={exercisesDone}
            onToggle={togglePlan} onAction={runAction} onOpenAgent={a => openAgent(a)} onPlay={(ids, title) => setPlayer({ queue: ids, title })} onNavigate={navigate}
            actions={actions} care={care} onOpenHeal={openHeal}
          />
        )}
        {page === 'coach' && activeThread && (
          <Coach
            profile={profile} thread={activeThread} threads={modeThreads} setMessages={setMessages} pinned={pinned} setPinned={setPinned}
            mode={mode} onModeChange={setMode}
            context={context} settings={settings} setSettings={setSettingsState}
            historyOpen={historyOpen} setHistoryOpen={setHistoryOpen}
            pendingAsk={pendingAsk} onAskConsumed={() => setPendingAsk(null)}
            onNewThread={() => { setPinned(null); startThread([]); }}
            onOpenThread={openThread} onDeleteThread={deleteThread}
            isInPlan={isInPlan}
            onAddCare={(kind, refId, source) => addCare(kind, refId, source)}
            onSuggest={(items, source) => suggest(items, source, activeThread.id)}
            onOpenRemedy={id => setRemedyId(id)}
            onPlay={ids => setPlayer({ queue: ids })} onNavigate={navigate}
          />
        )}
        {page === 'heal' && (
          <Heal
            key={healTab}
            profile={profile} context={context} initialTab={healTab}
            isInPlan={isInPlan} onAdd={(kind, refId) => addCare(kind, refId, 'self')}
            onOpenRemedy={id => setRemedyId(id)}
            onPlay={(ids, title) => setPlayer({ queue: ids, title })}
            onAsk={(agent, q) => openAgent(agent, q)}
            onVoice={f => { setMode(f === 'ayurveda' ? 'ayurveda' : 'medical'); navigate('voice'); }}
            onSavePrakriti={savePrakriti}
            onOpenProfile={() => navigate('profile')}
            notify={notify}
          />
        )}
        {page === 'move' && <Move profile={profile} exercisesDone={exercisesDone} onPlay={(ids, title) => setPlayer({ queue: ids, title })} onOpenProfile={() => navigate('profile')} />}
        {page === 'goals' && (
          <Goals
            profile={profile} plan={plan} days={days} goals={goals} score={score} streak={streakDays} logs={logs} context={context}
            onLog={m => setSheet({ metric: m })} onDeleteLog={deleteLog} onOpenAgent={a => openAgent(a)} onOpenProfile={() => navigate('profile')}
          />
        )}
        {page === 'profile' && (
          <Profile
            profile={profile} score={score} streak={streakDays} threads={threads} actions={actions} care={care} logs={logs}
            settings={settings} voiceGuide={voiceGuide} onSettings={setSettingsState} onVoiceGuide={setVoiceGuide}
            onUpdate={p => updateProfile(p, p.conditions !== profile.conditions || p.treatment_preference !== profile.treatment_preference ? 'Plan updated for your new preferences ✨' : 'Profile updated ✨')}
            onNavigate={navigate}
            onOpenHistory={() => { setHistoryOpen(true); setPage('coach'); }}
            onOpenThread={openThread}
            onOpenHeal={openHeal}
            onExport={exportData} onReset={reset} onLogout={signOut} mode={mode}
          />
        )}
        {page === 'reports' && <Reports userId={profile.id} mode={mode} onNavigate={navigate} onPlay={ids => setPlayer({ queue: ids })} />}
        {page === 'voice' && (
          <Voice
            profile={profile} focus={voiceFocus} setFocus={f => setMode(f === 'ayurveda' ? 'ayurveda' : 'medical')} actions={actions} care={care}
            onPlay={ids => setPlayer({ queue: ids })}
            onSuggest={items => suggest(items, 'voice')} onNavigate={navigate}
          />
        )}

        {!fullScreen && (
          <nav className="bottom-nav" aria-label="Main">
            {NAV.map(({ id, label, Icon }) => {
              const active = page === id;
              if (id === 'heal') {
                return (
                  <button key={id} className={`nav-item nav-heal ${active ? 'active' : ''}`} onClick={() => openHeal(healTab)} aria-current={active ? 'page' : undefined} aria-label="Ayurveda and yoga healing">
                    <motion.span className="heal-fab" whileTap={{ scale: 0.88 }} animate={active ? { rotate: [0, -8, 8, 0] } : { rotate: 0 }} transition={{ duration: 0.5 }}>
                      <MedhaMark size={30} />
                    </motion.span>
                    {label}
                  </button>
                );
              }
              return (
                <button key={id} className={`nav-item ${active ? 'active' : ''}`} onClick={() => (id === 'coach' ? openAgent(null) : navigate(id))} aria-current={active ? 'page' : undefined}>
                  <span className="nav-pill">
                    {active && <motion.span layoutId="nav-pill" className="nav-pill-bg" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
                    <Icon size={21} strokeWidth={active ? 2.4 : 2} style={{ position: 'relative' }} />
                  </span>
                  {label}
                </button>
              );
            })}
          </nav>
        )}

        {player && (
          <ExercisePlayer
            queue={player.queue}
            title={player.title}
            conditions={profile.conditions}
            onExerciseDone={onExerciseDone}
            onSessionDone={() => notify('🏆 Session complete — goal progress updated')}
            onClose={() => {
              setPlayer(null);
              if (window.location.hash.startsWith('#/play/')) setPage('move');
            }}
          />
        )}
        {sheet && (
          <MetricSheet metric={sheet.metric} logs={logs} target={metricTarget(sheet.metric, logs)} onSave={saveMetric} onClose={() => setSheet(null)} />
        )}
        <AnimatePresence>
          {remedyId && (
            <RemedySheet
              key={remedyId}
              remedyId={remedyId}
              inPlan={isInPlan('remedy', remedyId)}
              onAdd={() => addCare('remedy', remedyId, 'self')}
              onRemove={() => {
                const a = actions.find(x => x.id === careActionId('remedy', remedyId) && x.status === 'added');
                if (a) removeCare(a);
                else notify('This one is part of your core plan for your condition 🌿');
              }}
              onAsk={q => { setRemedyId(null); openAgent('vaidya', q); }}
              onClose={() => { setRemedyId(null); if (window.location.hash.startsWith('#/remedy/')) setPage('heal'); }}
            />
          )}
        </AnimatePresence>
        <Toast message={toast} />
        <Confetti burst={burst} />
      </div>
    </MotionConfig>
  );
}

