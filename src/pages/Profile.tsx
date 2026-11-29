import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check, ChevronLeft, LogOut, ChevronRight, ClipboardList, Download, FileText, Flame, History, Leaf, MessageCircle, Mic, Pencil, RotateCcw, Sparkles, Trash2, Volume2, X,
} from 'lucide-react';
import { MedhaWordmark } from '../components/MedhaLogo';
import { CareActionList, type CareHandlers } from '../components/CareActions';
import { AgentAvatar } from '../components/ui';
import type { CareAction } from '../lib/careActions';
import { CONDITIONS_CATALOG, TREATMENT_TRACKS } from '../lib/medicalData';
import { DOSHA_META } from '../lib/remedies';
import { hasUserMessages, loadCheckupNotes, saveCheckupNotes, threadAgents, type AppSettings, type CheckupNote, type ChatThread, type UserProfile } from '../lib/store';
import type { HealthScore, MetricLog } from '../lib/carePlan';
import { HealingProfile } from '../components/HealingProfile';
import type { HealTab } from './Heal';
import type { Page } from '../App';
import { authGet, type Mode } from '../lib/auth';

interface HistoryEntry { id: string; mode: Mode; createdAt: string; snapshot: Record<string, unknown>; changes: string[] }

const FIELD_LABEL: Record<string, string> = {
  name: 'Name', age: 'Age', gender: 'Gender', conditions: 'Conditions', medicines: 'Medicines', prakriti: 'Prakriti', treatment_preference: 'Care track',
};

function ProfileHistory({ mode }: { mode: Mode }) {
  const [items, setItems] = useState<HistoryEntry[] | null>(null);
  useEffect(() => {
    authGet<{ history: HistoryEntry[] }>(`/api/profile/history?mode=${mode}`).then(d => setItems(d?.history || []));
  }, [mode]);
  if (!items) return null;
  return (
    <>
      <div className="profile-section-label">{mode === 'ayurveda' ? 'Ayurvedic profile history · आयुर्वेद इतिहास' : 'Medical profile history · इतिहास'}</div>
      <div className="card" style={{ padding: '10px 14px' }}>
        {items.length === 0 && <div style={{ fontSize: 13, color: 'var(--color-muted)', fontWeight: 600 }}>Changes to your {mode} profile are saved here with the date.</div>}
        {items.slice(0, 8).map((h, i) => (
          <div key={h.id} className="hist-row">
            <span className="hist-dot" />
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 13, fontWeight: 800 }}>
                {i === items.length - 1 ? 'Profile created' : `Updated ${h.changes.map(c => FIELD_LABEL[c] || c).join(', ')}`}
              </div>
              <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>
                {new Date(h.createdAt.includes('T') ? h.createdAt : `${h.createdAt.replace(' ', 'T')}Z`).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}
                {Array.isArray(h.snapshot.conditions) && (h.snapshot.conditions as string[]).length ? ` · ${(h.snapshot.conditions as string[]).join(', ').replace(/_/g, ' ')}` : ''}
                {mode === 'ayurveda' && h.snapshot.prakriti ? ` · ${String(h.snapshot.prakriti).split('(')[0]}` : ''}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

interface Props {
  profile: UserProfile;
  score: HealthScore;
  streak: number;
  threads: ChatThread[];
  actions: CareAction[];
  care: CareHandlers;
  logs: MetricLog[];
  settings: AppSettings;
  voiceGuide: boolean;
  onSettings: (s: AppSettings) => void;
  onVoiceGuide: (on: boolean) => void;
  onUpdate: (p: UserProfile) => void;
  onNavigate: (p: Page) => void;
  onOpenHistory: () => void;
  onOpenThread: (id: string) => void;
  onOpenHeal: (tab: HealTab) => void;
  onExport: () => void;
  onReset: () => void;
  onLogout: () => void;
  mode: Mode;
}

const GENDERS = ['Female', 'Male', 'Other'];

export default function Profile(p: Props) {
  const { profile, onUpdate, onNavigate } = p;
  const [editing, setEditing] = useState(false);
  const [editingMe, setEditingMe] = useState(false);
  const [conds, setConds] = useState(profile.conditions);
  const [notes, setNotes] = useState<CheckupNote[]>(loadCheckupNotes);
  const updateNotes = (n: CheckupNote[]) => { setNotes(n); saveCheckupNotes(n); };
  const [me, setMe] = useState({ name: profile.name, age: profile.age ? String(profile.age) : '', gender: profile.gender, phone: profile.phone });

  const toggle = (k: string) => setConds(prev => (prev.includes(k) ? prev.filter(x => x !== k) : [...prev, k]));
  const saveConds = () => {
    if (!conds.length) return;
    onUpdate({ ...profile, conditions: conds });
    setEditing(false);
  };
  const saveMe = () => {
    if (!me.name.trim()) return;
    const age = Math.round(Number(me.age));
    onUpdate({ ...profile, name: me.name.trim(), age: Number.isFinite(age) && age > 0 && age < 121 ? age : profile.age, gender: me.gender, phone: me.phone.trim() });
    setEditingMe(false);
  };

  const chats = p.threads.filter(hasUserMessages).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const added = p.actions.filter(a => a.status === 'added');
  const since = profile.joinedAt ? new Date(profile.joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : null;
  const pk = profile.prakriti;

  return (
    <div className="page profile-page">
      <div className="topbar" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => onNavigate('home')} aria-label="Back to home"><ChevronLeft size={20} /></button>
        <h1 className="page-title flex-1">Profile</h1>
      </div>

      {/* identity + stats */}
      <motion.div className="profile-hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center gap-4">
          <motion.div className="profile-avatar font-display" initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
            {profile.name[0]?.toUpperCase() || '🙂'}
          </motion.div>
          <div className="flex-1 min-w-0">
            <div className="font-display truncate" style={{ fontSize: 23, fontWeight: 800, lineHeight: 1.1 }}>{profile.name}</div>
            <div style={{ fontSize: 13, fontWeight: 700, opacity: 0.9 }}>
              {[profile.age ? `${profile.age} yrs` : '', profile.gender, since ? `Member since ${since}` : ''].filter(Boolean).join(' · ') || 'Medha member'}
            </div>
            {pk && <span className="chip mt-1.5" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff' }}>{DOSHA_META[pk.dominant[0]].emoji} {pk.dominant.map(d => DOSHA_META[d].name).join('-')} Prakriti</span>}
          </div>
          <button className="icon-btn" style={{ background: 'rgba(255,255,255,0.18)', borderColor: 'transparent', color: '#fff' }} onClick={() => setEditingMe(e => !e)} aria-label="Edit personal details">
            {editingMe ? <X size={17} /> : <Pencil size={16} />}
          </button>
        </div>
        <div className="stat-row">
          <div><b>{p.score.score}</b><span>Score</span></div>
          <div><b className="flex items-center justify-center gap-1"><Flame size={16} /> {p.streak}</b><span>Streak</span></div>
          <div><b>{chats.length}</b><span>Chats</span></div>
          <div><b>{added.length}</b><span>Actions</span></div>
        </div>
      </motion.div>

      {editingMe && (
        <motion.div className="card mt-3" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
          <div className="field"><label htmlFor="pf-name">Name</label><input id="pf-name" className="input" value={me.name} onChange={e => setMe({ ...me, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div className="field"><label htmlFor="pf-age">Age</label><input id="pf-age" className="input" inputMode="numeric" value={me.age} onChange={e => setMe({ ...me, age: e.target.value.replace(/\D/g, '').slice(0, 3) })} /></div>
            <div className="field"><label htmlFor="pf-phone">Mobile (verified login)</label><input id="pf-phone" className="input" inputMode="tel" value={me.phone} readOnly /></div>
          </div>
          <div className="flex gap-1.5 mb-3">
            {GENDERS.map(g => <button key={g} className={`filter-chip ${me.gender === g ? 'on' : ''}`} onClick={() => setMe({ ...me, gender: g })}>{g}</button>)}
          </div>
          <button className="btn btn-primary btn-block btn-sm" style={{ minHeight: 46 }} onClick={saveMe} disabled={!me.name.trim()}><Check size={16} /> Save details</button>
        </motion.div>
      )}

      {/* ── My health ── */}
      <div className="profile-section-label">My health · मेरा स्वास्थ्य</div>
      <div className="card">
        <div className="flex items-center justify-between">
          <div style={{ fontSize: 14.5, fontWeight: 800 }}>Health concerns</div>
          {editing
            ? <button className="link-btn" onClick={saveConds} disabled={!conds.length}><Check size={15} /> Save</button>
            : <button className="link-btn" onClick={() => setEditing(true)}>Edit</button>}
        </div>
        {editing ? (
          <>
            <div className="grid grid-cols-3 gap-2 mt-2">
              {CONDITIONS_CATALOG.map(c => {
                const on = conds.includes(c.key);
                return (
                  <button key={c.key} className={`select-card ${on ? 'on' : ''}`} onClick={() => toggle(c.key)} aria-pressed={on}>
                    {on && <span className="tick"><Check size={13} /></span>}
                    <span style={{ fontSize: 22 }}>{c.emoji}</span>
                    <span style={{ fontSize: 11.5, fontWeight: 800, lineHeight: 1.2 }}>{c.label}</span>
                  </button>
                );
              })}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 700, marginTop: 8, marginBottom: 0 }}>Your goals, daily plan and exercises update automatically.</p>
          </>
        ) : (
          <div className="flex flex-wrap gap-2 mt-2">
            {profile.conditions.map(k => {
              const c = CONDITIONS_CATALOG.find(x => x.key === k);
              return c ? <span key={k} className="chip" style={{ background: c.colorLight, color: c.color, fontSize: 13, padding: '7px 12px' }}>{c.emoji} {c.label}</span> : null;
            })}
          </div>
        )}

        <div className="divider" />
        <div style={{ fontSize: 14.5, fontWeight: 800 }}>Treatment approach</div>
        <div className="flex flex-col gap-2 mt-2">
          {Object.values(TREATMENT_TRACKS).map(t => {
            const on = profile.treatment_preference === t.key;
            return (
              <button key={t.key} className={`select-card ${on ? 'on' : ''}`} onClick={() => onUpdate({ ...profile, treatment_preference: t.key })} aria-pressed={on}
                style={{ flexDirection: 'row', justifyContent: 'flex-start', gap: 12, padding: 11, textAlign: 'left' }}>
                <span style={{ fontSize: 22 }}>{t.emoji}</span>
                <span className="flex-1" style={{ fontSize: 14, fontWeight: 800 }}>{t.label} <span className="hi" style={{ fontSize: 12, color: 'var(--color-muted)' }}>{t.labelHi}</span></span>
                {on && <Check size={18} color="var(--color-primary)" />}
              </button>
            );
          })}
        </div>

        <div className="divider" />
        <button className="row-btn" onClick={() => p.onOpenHeal('prakriti')}>
          <div className="row-icon" style={{ background: pk ? DOSHA_META[pk.dominant[0]].soft : 'var(--color-primary-50)' }}>{pk ? DOSHA_META[pk.dominant[0]].emoji : <Leaf size={18} />}</div>
          <div className="flex-1">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>Ayurvedic body type (Prakriti)</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>{pk ? `Vata ${pk.vata}% · Pitta ${pk.pitta}% · Kapha ${pk.kapha}%` : 'Take the 1-minute quiz for personalised advice'}</div>
          </div>
          <ChevronRight size={18} color="var(--color-muted)" />
        </button>
      </div>

      {/* ── Healing profile: dosha balance, lab trends, medicine ⇄ herb map ── */}
      <div className="profile-section-label">Healing profile · हीलिंग प्रोफ़ाइल</div>
      <HealingProfile
        profile={profile} logs={p.logs} actions={p.actions} onUpdate={onUpdate}
        onTakeQuiz={() => p.onOpenHeal('prakriti')} onLogReading={() => onNavigate('goals')}
      />

      {/* ── Questions saved by the care team for the next doctor visit ── */}
      <div className="profile-section-label">Questions for your next visit · अगली मुलाक़ात के सवाल</div>
      <div className="card" style={{ padding: 6 }}>
        {notes.length === 0 ? (
          <div className="row-btn" style={{ cursor: 'default' }}>
            <div className="row-icon"><ClipboardList size={18} /></div>
            <div className="flex-1" style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>
              Nothing yet. When something is worth asking your doctor (but isn’t urgent), your care team quietly saves it here.
            </div>
          </div>
        ) : notes.map(n => (
          <div key={n.id} className="row-btn" style={{ cursor: 'default' }}>
            <input type="checkbox" checked={n.done} aria-label={n.done ? 'Mark as not asked' : 'Mark as asked'}
              onChange={() => updateNotes(notes.map(x => x.id === n.id ? { ...x, done: !x.done } : x))} />
            <div className="flex-1 min-w-0">
              <div style={{ fontSize: 14, fontWeight: 700, textDecoration: n.done ? 'line-through' : 'none', opacity: n.done ? 0.55 : 1 }}>{n.text}</div>
              <div style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 700 }}>
                {new Date(n.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
              </div>
            </div>
            <button className="icon-btn" aria-label="Delete question" onClick={() => updateNotes(notes.filter(x => x.id !== n.id))}><Trash2 size={15} /></button>
          </div>
        ))}
      </div>

      {/* ── My activity ── */}
      <div className="profile-section-label">My activity · मेरी गतिविधि</div>
      <div className="card" style={{ padding: 6 }}>
        <div className="flex items-center justify-between" style={{ padding: '8px 10px 4px' }}>
          <div style={{ fontSize: 14.5, fontWeight: 800 }}>Recent conversations</div>
          <button className="link-btn" onClick={p.onOpenHistory}><History size={14} /> All</button>
        </div>
        {chats.length === 0 && <div style={{ padding: '6px 10px 12px', fontSize: 13, color: 'var(--color-muted)', fontWeight: 600 }}>No chats yet. Your care team is a tap away.</div>}
        {chats.slice(0, 3).map(t => {
          const agents = threadAgents(t).slice(0, 2);
          return (
            <button key={t.id} className="row-btn" onClick={() => p.onOpenThread(t.id)}>
              <div className="avatar-stack">{agents.length ? agents.map(a => <AgentAvatar key={a} agent={a} size={30} />) : <div className="row-icon"><MessageCircle size={16} /></div>}</div>
              <div className="flex-1 min-w-0">
                <div className="truncate" style={{ fontSize: 14, fontWeight: 800 }}>{t.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 700 }}>
                  {new Date(t.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {t.messages.filter(m => m.role === 'user').length} message{t.messages.filter(m => m.role === 'user').length === 1 ? '' : 's'}
                </div>
              </div>
              <ChevronRight size={17} color="var(--color-muted)" />
            </button>
          );
        })}
        <div className="divider" style={{ margin: '4px 10px' }} />
        {[
          { icon: <Mic size={18} />, label: 'Voice consultation', sub: 'Talk to Medha in Hinglish', onClick: () => onNavigate('voice') },
          { icon: <FileText size={18} />, label: 'Reports, routine & PDFs', sub: 'Health and yoga PDFs, routine chart, consultations', onClick: () => onNavigate('reports') },
        ].map(row => (
          <button key={row.label} onClick={row.onClick} className="row-btn">
            <div className="row-icon">{row.icon}</div>
            <div className="flex-1">
              <div style={{ fontSize: 14.5, fontWeight: 800 }}>{row.label}</div>
              <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>{row.sub}</div>
            </div>
            <ChevronRight size={18} color="var(--color-muted)" />
          </button>
        ))}
      </div>

      {/* ── Care actions added from chats & calls ── */}
      <div className="profile-section-label">My care plan · मेरी देखभाल योजना</div>
      {added.length ? (
        <CareActionList actions={added} h={p.care} compact />
      ) : (
        <button className="card row-btn" style={{ width: '100%' }} onClick={() => p.onOpenHeal('remedies')}>
          <div className="row-icon"><Sparkles size={18} /></div>
          <div className="flex-1 text-left">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>Nothing added yet</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>Remedies and exercises you add from chats appear here and in today’s plan.</div>
          </div>
          <ChevronRight size={18} color="var(--color-muted)" />
        </button>
      )}

      <ProfileHistory mode={p.mode} />

      {/* ── Settings ── */}
      <div className="profile-section-label">Settings & data · सेटिंग्स</div>
      <div className="card" style={{ padding: 6 }}>
        <label className="row-btn">
          <div className="row-icon"><Volume2 size={18} /></div>
          <div className="flex-1">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>Read chat replies aloud</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>Your care team speaks each new reply</div>
          </div>
          <input type="checkbox" className="switch" checked={p.settings.autoSpeak} onChange={e => p.onSettings({ ...p.settings, autoSpeak: e.target.checked })} />
        </label>
        <label className="row-btn">
          <div className="row-icon"><Mic size={18} /></div>
          <div className="flex-1">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>Hindi voice guide in exercises</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>Breath cues and counting</div>
          </div>
          <input type="checkbox" className="switch" checked={p.voiceGuide} onChange={e => p.onVoiceGuide(e.target.checked)} />
        </label>
        <button onClick={p.onExport} className="row-btn">
          <div className="row-icon"><Download size={18} /></div>
          <div className="flex-1">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>Export my data</div>
            <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 600 }}>Profile, readings, plan, chats & care actions (JSON)</div>
          </div>
          <ChevronRight size={18} color="var(--color-muted)" />
        </button>
      </div>

      <button className="btn btn-ghost btn-block mt-4" onClick={p.onLogout}>
        <LogOut size={17} /> Log out · लॉग आउट
      </button>
      <button className="btn btn-ghost btn-block mt-2" onClick={() => { if (confirm('This erases your profile, conversations, plan history and readings on this device. Continue?')) p.onReset(); }}>
        <RotateCcw size={17} /> Start fresh · नया शुरू करें
      </button>

      <div className="flex flex-col items-center gap-2 mt-8">
        <MedhaWordmark size={34} />
        <p style={{ textAlign: 'center', fontSize: 11.5, color: 'var(--color-muted)', fontWeight: 600, maxWidth: 300, margin: 0 }}>
          Medha gives health guidance, not a diagnosis. In an emergency call 112. Always follow your doctor’s advice on medicines.
        </p>
      </div>
    </div>
  );
}
