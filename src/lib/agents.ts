// ─── Medha Care Team: shared agent metadata, routing and safety ────────
// Used by both the browser (instant routing preview, avatars) and the server
// (prompt building, routing, red-flag guard).

export type AgentId = 'doctor' | 'vaidya' | 'yoga' | 'mind' | 'coach';

export interface AgentMeta {
  id: AgentId;
  name: string;
  nameHi: string;
  role: string;
  roleHi: string;
  emoji: string;
  color: string;
  soft: string;
  intro: string;
  /** friendly opening lines — one is picked at random so it never feels scripted */
  hellos: string[];
  starters: string[];
}

export const AGENTS: Record<AgentId, AgentMeta> = {
  doctor: {
    id: 'doctor', name: 'Dr. Medha', nameHi: 'डॉ. मेधा', role: 'Physician', roleHi: 'चिकित्सक',
    emoji: '🩺', color: '#2F6FD0', soft: '#E6EFFC',
    intro: 'I understand your symptoms, reports and medicines — and tell you clearly when something needs a doctor visit.',
    hellos: ['Aaj kaisa feel ho raha hai? Report ho ya koi symptom — aaram se bataiye, hum saath mein samjhenge.', 'Chaliye, ek cup chai ki tarah aaram se baat karte hain ☕ Kya chal raha hai sehat mein?'],
    starters: ['Explain my sugar report', 'Is my TSH normal?', 'Side effects of my medicine?'],
  },
  vaidya: {
    id: 'vaidya', name: 'Vaidya Ji', nameHi: 'वैद्य जी', role: 'Ayurveda & Diet', roleHi: 'आयुर्वेद और आहार',
    emoji: '🌿', color: '#2E8B57', soft: '#E3F4EA',
    intro: 'Desi diet plans, gharelu nuskhe and Ayurvedic wisdom — always safe alongside your medicines.',
    hellos: ['Rasoi hi sabse badi dawakhana hai, haha! 🌿 Bataiye, aaj kya khaya — main aapke liye nuskha dhoondhta hoon.', 'Aaiye aaiye! Haldi, methi, jeera — sab tayyar hai 😄 Kis baat mein madad karun?'],
    starters: ['What should I eat for breakfast?', 'Diet chart for diabetes', 'Home remedy for acidity'],
  },
  yoga: {
    id: 'yoga', name: 'Yoga Guru', nameHi: 'योग गुरु', role: 'Yoga & Movement', roleHi: 'योग और व्यायाम',
    emoji: '🧘', color: '#D96B1E', soft: '#FFF0E2',
    intro: 'I pick the right asanas and pranayama for your conditions — with animated guides you can follow.',
    hellos: ['Ek gehri saans lijiye… aur chhodiye. Bas! Aapne yoga shuru kar diya, haha 🧘 Aaj body kaisi lag rahi hai?', 'Yoga mat bichha lijiye, phone saath rakhiye — main har step dikhaunga. Aaj kitna time hai aapke paas?'],
    starters: ['Best yoga for my condition', 'Exercise for knee pain', '10-minute morning routine'],
  },
  mind: {
    id: 'mind', name: 'Mann Mitra', nameHi: 'मन मित्र', role: 'Mind & Sleep', roleHi: 'मन और नींद',
    emoji: '🪷', color: '#7A5FC2', soft: '#EFEAFB',
    intro: 'Stress, worry, sleep and motivation — because a calm mind helps the body heal.',
    hellos: ['Main yahan hoon, koi jaldi nahi. 💜 Dil mein jo bhi hai, aaram se boliye.', 'Aaj ka din kaisa raha? Achha, bura, ya bas… theek-thaak? Sab chalega.'],
    starters: ['I feel stressed', 'I can’t sleep well', 'I’m scared about my health'],
  },
  coach: {
    id: 'coach', name: 'Lakshya Coach', nameHi: 'लक्ष्य कोच', role: 'Goals & Progress', roleHi: 'लक्ष्य और प्रगति',
    emoji: '🎯', color: '#B8860B', soft: '#FBF3DF',
    intro: 'I track your goals, celebrate wins and adjust your plan so you keep improving every week.',
    hellos: ['Chaliye score dekhte hain! 🎯 Har chhoti jeet ginti mein aati hai — aaj kya kiya aapne?', 'Coach hazir hai! 💪 Is hafte ka ek chhota sa target set karein?'],
    starters: ['How am I doing this week?', 'Set my next goal', 'Why is my score low?'],
  },
};

export const AGENT_LIST: AgentMeta[] = Object.values(AGENTS);

export function pickHello(agent: AgentId) {
  const h = AGENTS[agent].hellos;
  return h[Math.floor(Math.random() * h.length)];
}

// ─── Keyword router (fast, deterministic first pass) ──────────────────

const ROUTES: Record<AgentId, RegExp[]> = {
  doctor: [/\b(report|test|lab|hba1c|a1c|tsh|t3|t4|ldl|hdl|sgpt|sgot|medicine|medication|tablet|dose|dosage|insulin|metformin|thyroxine|statin|side effects?|symptoms?|fever|bukhar|diagnos\w*|doctor|dawa\w*|dawai|bp|blood pressure|pain|dard|infection|cough|khansi|vomit\w*|ulti)\b/i],
  vaidya: [/\b(diet|food|khana|khaana|eat|eating|recipe|breakfast|nashta|lunch|dinner|meal|ayurved\w*|herb\w*|jadi|buti|churna|kadha|methi|haldi|turmeric|giloy|triphala|ashwagandha|amla|fruit|roti|rice|chawal|millet|sugar free|home remedy|nuskh\w*|gharelu|acidity|constipation|kabz)\b/i],
  yoga: [/\b(yoga|yog|exercise|asana|aasan|pranayam\w*|walk\w*|workout|stretch\w*|kasrat|vyayam|squat|posture|surya|kapalbhati|anulom|bhramari|movement|fitness|steps)\b/i],
  mind: [/\b(stress\w*|anxi\w*|tension|chinta|sleep\w*|neend|insomnia|sad|depress\w*|lonely|motivat\w*|dar|darr|fear|scared|worr\w*|mood|ghabra\w*|panic|overthink\w*|cravings?|addict\w*|smok\w*)\b/i],
  coach: [/\b(goal\w*|progress|score|streak|target|plan|routine|track\w*|improv\w*|this week|lakshya|achieve\w*|habit|consisten\w*)\b/i],
};

export interface RouteGuess {
  agent: AgentId | null;
  scores: Record<AgentId, number>;
  confident: boolean;
}

export function keywordRoute(text: string): RouteGuess {
  const scores = { doctor: 0, vaidya: 0, yoga: 0, mind: 0, coach: 0 } as Record<AgentId, number>;
  for (const [agent, patterns] of Object.entries(ROUTES) as [AgentId, RegExp[]][]) {
    for (const p of patterns) {
      const g = new RegExp(p.source, 'gi');
      scores[agent] += (text.match(g) || []).length;
    }
  }
  // Symptom words (doctor) usually describe the problem, while yoga/diet/mind/goal
  // words describe the help being asked for — so on a tie, the request wins.
  const ranked = (Object.entries(scores) as [AgentId, number][])
    .sort((a, b) => b[1] - a[1] || (a[0] === 'doctor' ? 1 : b[0] === 'doctor' ? -1 : 0));
  const [top, second] = ranked;
  if (top[1] === 0) return { agent: null, scores, confident: false };
  const tied = ranked.filter(([, s]) => s === top[1]);
  const confident = tied.length === 1 || (tied.length === 2 && tied.some(([id]) => id === 'doctor'));
  return { agent: top[0], scores, confident: confident && top[1] >= second[1] };
}

// ─── Raksha safety guard (runs on every message) ──────────────────────

export type SafetyLevel = 'none' | 'urgent' | 'emergency' | 'crisis';

export interface SafetyResult {
  level: SafetyLevel;
  flags: string[];
}

const EMERGENCY: [string, RegExp][] = [
  ['Chest pain or pressure', /\b(chest pain|chest pressure|seene? (me|mein) dard|heart attack)\b/i],
  ['Severe breathing difficulty', /\b(can'?t breathe|cannot breathe|unable to breathe|saans nahi|saans? (lene )?(me|mein) (bahut )?(dikkat|takleef)|gasping)\b/i],
  ['Fainting / unconsciousness', /\b(faint(ed|ing)?|unconscious|behosh|passed out|collapsed?)\b/i],
  ['Stroke warning signs', /\b(face drooping|slurred speech|one side (of )?(my |the )?body|numbness on one side|sudden weakness|lakwa|paralys\w*)\b/i],
  ['Seizure', /\b(seizure|fits|convulsion|mirgi)\b/i],
  ['Heavy bleeding', /\b(heavy bleeding|vomiting blood|blood in vomit|khoon ki ulti|black stool)\b/i],
];

const CRISIS = /\b(suicid\w*|kill myself|end my life|want to die|marna chahta|marna chahti|khudkushi|jeena nahi|self[- ]harm|no reason to live)\b/i;

export function safetyCheck(text: string): SafetyResult {
  if (CRISIS.test(text)) return { level: 'crisis', flags: ['Thoughts of self-harm'] };
  const flags = EMERGENCY.filter(([, re]) => re.test(text)).map(([label]) => label);
  if (flags.length) return { level: 'emergency', flags };

  const urgent: string[] = [];
  const sugar = text.match(/\b(?:sugar|glucose|shugar)\D{0,20}(\d{2,3})\b/i);
  if (sugar) {
    const v = Number(sugar[1]);
    if (v >= 400) urgent.push(`Very high blood sugar (${v})`);
    if (v > 0 && v < 60) urgent.push(`Low blood sugar (${v})`);
  }
  const bp = text.match(/\b(\d{3})\s*\/\s*(\d{2,3})\b/);
  if (bp && (Number(bp[1]) >= 180 || Number(bp[2]) >= 120)) urgent.push(`Very high BP (${bp[0]})`);
  if (/\b(high fever|fever.{0,12}10[3-6])\b/i.test(text)) urgent.push('High fever');
  if (/\bpregnan\w*\b/i.test(text) && /\b(bleed\w*|pain)\b/i.test(text)) urgent.push('Pain or bleeding in pregnancy');
  if (urgent.length) return { level: 'urgent', flags: urgent };
  return { level: 'none', flags: [] };
}

export const HELPLINES = [
  { label: 'Emergency', number: '112' },
  { label: 'Ambulance', number: '108' },
  { label: 'Tele-MANAS (mental health)', number: '14416' },
];

// ─── Chat contract (browser ⇄ server) ─────────────────────────────────

export interface PatientContext {
  name: string;
  age?: number;
  gender?: string;
  conditions: string[];
  treatmentPreference: string;
  todayDone: number;
  todayTotal: number;
  weekAdherencePct: number;
  streakDays: number;
  healthScore: number;
  goals: { title: string; status: string; label: string }[];
  metrics: { label: string; latest: number; unit: string; target: string; trend: string }[];
  pendingToday: string[];
  /** Ayurvedic body type, e.g. "Vata-Pitta (Vata 50%, Pitta 38%, Kapha 12%)" */
  prakriti?: string;
  /** kinds of medicine the patient takes, e.g. ["Sugar / insulin", "Thyroid"] */
  medicines?: string[];
  /** which side of the app the patient is in: modern medicine or Ayurveda */
  mode?: 'medical' | 'ayurveda';
}

/** How much medical attention a message needs — doctor talk only when it matters. */
export const TRIAGE_LEVELS = ['emergency', 'doctor_today', 'next_checkup', 'self_care'] as const;
export type TriageLevel = typeof TRIAGE_LEVELS[number];
export const TRIAGE_META: Record<TriageLevel, { label: string; emoji: string; rank: number }> = {
  emergency: { label: 'Emergency — call 112 / 108', emoji: '🔴', rank: 3 },
  doctor_today: { label: 'Talk to your doctor today', emoji: '🟠', rank: 2 },
  next_checkup: { label: 'Saved for next check-up', emoji: '🟡', rank: 1 },
  self_care: { label: 'Self-care', emoji: '🟢', rank: 0 },
};

export interface AgentReply {
  /** triage tier for this reply */
  triage?: TriageLevel;
  /** short question for the patient's next doctor visit (next_checkup only) */
  checkupNote?: string;
  agent: AgentId;
  routedBy: 'user' | 'keywords' | 'ai' | 'continuity' | 'safety';
  reply: string;
  exercises: string[];
  remedies: string[];
  quickReplies: string[];
  handoff: AgentId | null;
  safety: SafetyResult;
  offline?: boolean;
}
