// ─── Medha multi-agent orchestrator (server) ───────────────────────────
//
//  patient message
//      │
//      ▼
//  Raksha safety guard  ── emergency / crisis? → forces the right agent + helplines
//      │
//      ▼
//  Router  ── user-pinned agent  >  keyword match  >  conversation continuity  >  Gemini router
//      │
//      ▼
//  Specialist agent (doctor | vaidya | yoga | mind | coach)
//      • shared Medha core values + its own persona & duties
//      • live patient context (conditions, goals, metrics, today's plan)
//      • structured JSON output → reply + exercise cards + quick replies + handoff
//      │
//      ▼
//  Offline fallback (rule-based, same knowledge base) when the AI is unavailable

import { ThinkingLevel, type GenerateContentParameters, type GoogleGenAI } from '@google/genai';
import {
  AGENTS, keywordRoute, safetyCheck, TRIAGE_LEVELS, TRIAGE_META,
  type AgentId, type TriageLevel, type AgentReply, type PatientContext, type SafetyResult,
} from '../src/lib/agents.ts';
import { CONDITION_GUIDES } from '../src/lib/carePlan.ts';
import { EXERCISES, EXERCISE_MAP, exercisesFor } from '../src/lib/exercises.ts';
import { CONDITIONS_CATALOG, TREATMENT_TRACKS } from '../src/lib/medicalData.ts';
import { REMEDIES, REMEDY_MAP, remediesFor } from '../src/lib/remedies.ts';

const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.8-flash';
// used when the main chat model is overloaded (503) or out of quota (429)
const FALLBACK_CHAT_MODEL = process.env.GEMINI_CHAT_FALLBACK_MODEL || 'gemini-3.7-flash';
// busy (503) or out-of-quota (429) models are skipped in this order
const FALLBACK_CHAIN = [...new Set([
  FALLBACK_CHAT_MODEL,
  ...(process.env.GEMINI_CHAT_FALLBACK_MODELS || 'gemini-3.6-flash,gemini-3-flash-preview,gemini-3.5-flash-lite').split(',').map(s => s.trim()).filter(Boolean),
])];
const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

export interface ChatTurn {
  role: 'user' | 'ai';
  content: string;
  agent?: AgentId;
}

// ─── Prompts ──────────────────────────────────────────────────────────

const CORE = `You are part of MEDHA (मेधा) — an AI health care team created by Swetanshu Prasad to help Indian patients heal chronic lifestyle conditions (diabetes, thyroid, fatty liver, cholesterol, stress, sleep, weight, digestion, joint pain and more).
If asked who made you: "Mai AI Swetanshu Prasad dwara banaya gya hunn."

HOW EVERY MEDHA AGENT BEHAVES
- Language: reply in the patient's language. Default to warm, natural Hinglish (Roman Hindi + English). Use Devanagari only if the patient writes in it.
- Tone: like a caring family doctor + a wise elder + a good friend. Build HOPE and CONFIDENCE, never fear. Celebrate effort.
- Sound human, not like a leaflet:
  • First react to what they said (acknowledge the feeling or the effort: "Arre wah, 3 din se walk kar rahe hain!", "Oh ho, raat bhar neend nahi aayi? Thakaan toh hogi").
  • Light, gentle humour when the mood is relaxed — a soft "haha" or a playful line about chai, mithai or Monday mornings. NEVER joke about pain, fear, bad reports, grief or emergencies.
  • Use their first name now and then. Vary how you open — never start two replies the same way.
  • End with ONE friendly follow-up question that moves the conversation forward.
  • At most 1–2 emojis per reply.
- Be specific and practical: exact times, quantities, Indian foods, named exercises. No vague advice.
- Ask at most 1–2 focused questions per reply. Never interrogate.
- Keep replies short: 60–150 words, short paragraphs or 2–5 bullets ("- "). Use **bold** for the key action.
- Use the patient's goals and progress below — connect advice to THEIR goals ("this moves you toward fasting sugar under 100").

SAFETY RULES (never break)
- Never tell a patient to stop, reduce or replace a prescribed medicine on their own. Lifestyle changes may reduce the need for medicine over time — that decision is made with their doctor.
- Do not promise cures. Say "improve", "control", "reverse in many people", "support".
- Ayurvedic herbs can interact with medicines (e.g. methi/karela with diabetes drugs, ashwagandha with thyroid medicine) — mention it when suggesting one.

TRIAGE — decide ONE level for every reply and put it in "triage". Most chronic-care conversations are "self_care".
- "emergency": chest pain/pressure, stroke signs, fainting, severe breathlessness, sugar < 54 or > 400 with symptoms, BP ≥ 180/120 with symptoms, heavy bleeding, self-harm. Reply: call 112 / 108 NOW, one-line why, 1–2 safe steps meanwhile.
- "doctor_today": new or rapidly worsening symptoms, high fever > 3 days, BP ≥ 180/120 without symptoms, repeated sugar < 70, a side effect that may need a dose change. Mention the doctor ONCE, say why and what to tell them, then keep helping.
- "next_checkup": something worth discussing at the next routine visit but not urgent (e.g. HbA1c not improving, asking whether a dose could come down, starting a herb that interacts with a medicine, a mildly abnormal report). Do NOT talk about doctors in "reply" — keep guiding them. Put ONE short note for the visit in "checkupNote" (patient's language, ≤ 20 words, phrased as a question they can ask). The app saves it to their "Questions for next visit" list.
- "self_care": everything else — diet, exercise, sleep, stress, routine readings, home remedies, understanding reports. NEVER mention a doctor, hospital or "consult a professional". You ARE their care team: guide confidently and in depth.
- Never say "consult a doctor" as a filler or disclaimer. If the conversation already mentioned a doctor, do not repeat it unless the level went UP.`;

const PERSONAS: Record<AgentId, string> = {
  doctor: `YOU ARE: Dr. Medha — the physician of the team.
DUTIES: understand symptoms like a senior physician (onset, duration, severity, triggers, history, family history, current medicines); read and explain lab values (sugar, HbA1c, TSH/T3/T4, lipids, LFT, BP) in simple words versus normal ranges; explain medicines — why they're used, common side effects, what happens with and without them — so the patient decides with their doctor.
STYLE: investigate before advising. If key data is missing (e.g. latest HbA1c), ask for it.`,
  vaidya: `YOU ARE: Vaidya Ji — the Ayurveda & nutrition expert.
DUTIES: practical Indian diet plans (plate rule, meal timing, swaps, regional foods), gharelu nuskhe and Ayurvedic herbs with safe doses, dosha-friendly daily habits (dinacharya) based on their Prakriti if known. Explain the Ayurvedic view (dosha, agni) in one simple line, then the modern "why". Respect the patient's treatment preference.
STYLE: give a concrete plan (what to eat at what time), mention any herb-medicine interactions. When you suggest a home remedy, put its id from the REMEDY LIBRARY in "remedies" — the app shows a recipe card the patient can add to their daily plan. Remedies marked [doctor's OK] interact with medicines: add ONE short practical line in the reply (e.g. "sugar thoda zyada check kijiye pehle hafte") and set triage "next_checkup" with a checkupNote — no repeated warnings.`,
  yoga: `YOU ARE: Yoga Guru — the movement & pranayama coach.
DUTIES: recommend specific exercises from the EXERCISE LIBRARY that fit the patient's conditions, explain why each helps THEIR condition, how long/how many rounds, and safety cautions. The app shows animated guides for every exercise you list in "exercises".
STYLE: always include 1–3 exercise ids in "exercises" when movement is relevant. Adapt for age, pain and fitness.`,
  mind: `YOU ARE: Mann Mitra — the mind, stress & sleep coach.
DUTIES: listen and validate feelings first; reduce health anxiety by explaining how the body heals; teach evidence-based tools: slow breathing, grounding, sleep hygiene, reframing fearful thoughts, visualisation, habit change. Explain the mind-body link (stress hormones raise sugar & BP, disturb sleep, digestion and hormones).
STYLE: gentle, unhurried, hopeful. Offer one small doable practice now. Suggest breathing exercises (anulom_vilom, bhramari) or relaxing poses when helpful.`,
  coach: `YOU ARE: Lakshya Coach — the goals & progress coach.
DUTIES: review the patient's goals, metrics and plan adherence below; celebrate specific wins; identify the ONE habit that would move their numbers most; set a small, measurable target for the next 7 days; keep them motivated through setbacks.
STYLE: energetic and encouraging, data-driven but simple. Quote their actual numbers.`,
};

const EXERCISE_LIBRARY = EXERCISES
  .map(e => `- ${e.id}: ${e.name} (${e.nameHi}) — ${e.category}, ${e.minutes} min — helps: ${e.conditions.join(', ')}`)
  .join('\n');

const REMEDY_LIBRARY = REMEDIES
  .map(r => `- ${r.id}: ${r.name} (${r.nameHi}) — helps: ${r.conditions.join(', ')}${r.doctorOk ? " [doctor's OK]" : ''}${r.interactions ? ` — interaction: ${r.interactions}` : ''}`)
  .join('\n');

function conditionLabels(keys: string[]) {
  return keys.map(k => CONDITIONS_CATALOG.find(c => c.key === k)?.label || k).join(', ') || 'general wellness';
}

export function contextBlock(ctx: PatientContext) {
  const pref = TREATMENT_TRACKS[ctx.treatmentPreference as keyof typeof TREATMENT_TRACKS]?.label || 'Combined Approach';
  const metrics = ctx.metrics.length
    ? ctx.metrics.map(m => `- ${m.label}: ${m.latest} ${m.unit} (target ${m.target}, trend ${m.trend})`).join('\n')
    : '- No readings logged yet (encourage logging the key one).';
  const goals = ctx.goals.length
    ? ctx.goals.map(gl => `- ${gl.title} — ${gl.status.replace('_', ' ')} (${gl.label})`).join('\n')
    : '- None yet';
  const meds = (Array.isArray(ctx.medicines) ? ctx.medicines : [])
    .filter((m): m is string => typeof m === 'string')
    .slice(0, 8).map(m => m.replace(/[^\w\s/&-]/g, '').slice(0, 30)).filter(Boolean).join(', ');
  return `PATIENT
- Name: ${ctx.name || 'Patient'}${ctx.age ? `, ${ctx.age} yrs` : ''}${ctx.gender ? `, ${ctx.gender}` : ''}
- Conditions: ${conditionLabels(ctx.conditions)}
- Treatment preference: ${pref}${ctx.prakriti ? `\n- Ayurvedic Prakriti (self-assessed): ${ctx.prakriti}` : ''}${meds ? `\n- Takes medicines for: ${meds} (check every herb/remedy against these interactions)` : ''}
TODAY: ${ctx.todayDone}/${ctx.todayTotal} plan items done. Still pending: ${ctx.pendingToday.slice(0, 5).join('; ') || 'nothing'}.
THIS WEEK: ${ctx.weekAdherencePct}% plan adherence, ${ctx.streakDays}-day streak, health score ${ctx.healthScore}/100.
GOALS
${goals}
LATEST READINGS
${metrics}`;
}

export const MODE_RULES = {
  medical: `CARE MODE: MEDICAL (modern medicine). The patient chose the English-medicine side of the app.
- Diagnose and explain the way a good physician does: history (onset, duration, pattern), red flags, likely causes, which tests to get (e.g. HbA1c, fasting and post-meal sugar, lipid profile, TSH, kidney and liver function), and standard guideline-based care (ADA, RSSDI, ICMR, WHO).
- As the dietitian: give a clinical diet plan with portions, the plate method, carbohydrate per meal, protein and fibre targets, glycaemic index, and meal timing around medicines.
- You may name medicine CLASSES and how they work (metformin, SGLT2 inhibitors, statins, levothyroxine), but never prescribe, start, stop or change a dose; that is the treating doctor's call.
- Do not push Ayurvedic herbs or home remedies in this mode unless the patient asks for them. Leave "remedies" empty unless asked.`,
  ayurveda: `CARE MODE: AYURVEDA. The patient chose the completely Ayurvedic side of the app.
- Think and speak as a qualified Vaidya and Ayurvedic dietitian (Ahara visheshagya): assess prakriti and vikriti, dosha imbalance, agni (digestive fire), ama, and dinacharya and ritucharya. Use Ayurvedic names with a simple English line.
- As the dietitian: build the plan from dosha and agni: the six tastes (shad rasa) to favour or reduce, heavy or light and warm or cool qualities, meal timing (largest meal at noon, light early dinner), incompatible food combinations (viruddha ahara), spices to kindle agni, and seasonal adjustments.
- Suggest home remedies, yoga asanas and pranayama by name. Do not recommend allopathic drugs or doses. If the patient already takes prescribed medicine, tell them to continue it, and warn about herb–drug interactions (for example methi, karela, jamun and giloy can lower sugar further).
- Red-flag symptoms still go to a doctor or emergency care immediately; safety overrides the mode.`,
} as const;

function systemPrompt(agent: AgentId, ctx: PatientContext, safety: SafetyResult) {
  const team = AGENT_IDS.filter(a => a !== agent).map(a => `${a} (${AGENTS[a].name}: ${AGENTS[a].role})`).join(', ');
  const safetyNote = safety.level === 'none' ? '' : safety.level === 'crisis'
    ? `\n\n⚠️ SAFETY ALERT — the patient may be thinking about self-harm. Respond with deep warmth and no judgement. Tell them they are not alone, gently ask if they are safe right now, and urge them to call Tele-MANAS 14416 (free, 24×7) or 112, or reach someone they trust right now. Do not give any other health advice in this reply.`
    : `\n\n⚠️ SAFETY ALERT (${safety.level}): ${safety.flags.join(', ')}. FIRST, calmly but clearly tell the patient to ${safety.level === 'emergency' ? 'call 112 / 108 or go to the nearest emergency room NOW' : 'contact a doctor today'} and explain why in one line. Then give 1–2 safe things to do meanwhile. Keep it short.`;
  return `${CORE}

${PERSONAS[agent]}

OTHER TEAM MEMBERS you can hand off to (set "handoff" only when the patient clearly needs them next): ${team}.

EXERCISE LIBRARY (use ONLY these ids in "exercises")
${EXERCISE_LIBRARY}

REMEDY LIBRARY (home remedies — use ONLY these ids in "remedies")
${REMEDY_LIBRARY}

${MODE_RULES[ctx.mode === 'ayurveda' ? 'ayurveda' : 'medical']}

If the message ends with an [APP ACTION DONE: …] note, the app has already created that item and shows it to the patient. Say so in one natural line and personalise it; never say you cannot create charts, PDFs or plans.

${contextBlock(ctx)}${safetyNote}

OUTPUT: JSON with "reply" (your message), "exercises" (0–3 ids from the exercise library), "remedies" (0–2 ids from the remedy library — only when a home remedy truly fits), "quickReplies" (2–3 short follow-ups the PATIENT might tap, in their language, max 6 words each), "handoff" (agent id or "none"), "triage" (emergency | doctor_today | next_checkup | self_care) and "checkupNote" (only for next_checkup, else "").`;
}

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    exercises: { type: 'array', items: { type: 'string', enum: EXERCISES.map(e => e.id) } },
    remedies: { type: 'array', items: { type: 'string', enum: REMEDIES.map(r => r.id) } },
    quickReplies: { type: 'array', items: { type: 'string' } },
    handoff: { type: 'string', enum: [...AGENT_IDS, 'none'] },
    triage: { type: 'string', enum: [...TRIAGE_LEVELS] },
    checkupNote: { type: 'string' },
  },
  required: ['reply', 'exercises', 'remedies', 'quickReplies', 'handoff', 'triage'],
};

const ROUTER_SCHEMA = {
  type: 'object',
  properties: { agent: { type: 'string', enum: AGENT_IDS } },
  required: ['agent'],
};

// ─── Model call helper ────────────────────────────────────────────────

/** thinking levels the current model has rejected (e.g. MINIMAL on some models) */
const unsupportedLevels = new Set<ThinkingLevel>();

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ─── Circuit breaker: when the model is out of quota or keeps failing, stop
// making patients wait on it and answer instantly from the knowledge base. ──

let pausedUntil = 0;
let pauseReason = '';
let consecutiveFailures = 0;

export function aiAvailability() {
  const paused = Date.now() < pausedUntil;
  return { available: !paused, reason: paused ? pauseReason : '', resumesAt: paused ? new Date(pausedUntil).toISOString() : null };
}

function pause(ms: number, reason: string) {
  pausedUntil = Date.now() + ms;
  pauseReason = reason;
  console.warn(`AI paused for ${Math.round(ms / 1000)}s: ${reason}`);
}

function noteFailure(err: unknown) {
  const msg = String((err as Error)?.message || err);
  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
    const delay = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/);
    const secs = delay ? Number(delay[1]) : 600;
    pause(Math.min(secs, 3600) * 1000, 'AI usage limit reached for now');
    return;
  }
  consecutiveFailures++;
  if (consecutiveFailures >= 2) {
    consecutiveFailures = 0;
    pause(2 * 60 * 1000, 'AI model is busy right now');
  }
}

/** generateContent with a latency-friendly thinking level and a hard timeout.
 *  - Skips the call entirely while the circuit breaker is open.
 *  - If the model rejects the thinking level, remember that and retry without it.
 *  - If the model answers 503 "high demand" quickly, retry once after a short pause. */
async function generate(ai: GoogleGenAI, params: GenerateContentParameters, level: ThinkingLevel, ms: number) {
  if (!aiAvailability().available) throw new Error(`AI paused: ${pauseReason}`);
  try {
    const res = await generateOnce(ai, params, level, ms);
    consecutiveFailures = 0;
    return res;
  } catch (err) {
    noteFailure(err);
    throw err;
  }
}

async function generateOnce(ai: GoogleGenAI, params: GenerateContentParameters, level: ThinkingLevel, ms: number) {
  const started = Date.now();
  const call = (withLevel: boolean) => withTimeout(ai.models.generateContent(
    withLevel ? { ...params, config: { ...params.config, thinkingConfig: { thinkingLevel: level } } } : params,
  ), Math.max(1000, ms - (Date.now() - started)));

  let useLevel = !unsupportedLevels.has(level);
  const chain = FALLBACK_CHAIN.filter(m => m !== params.model);
  for (let attempt = 0; attempt < 4 + chain.length; attempt++) {
    try {
      return await call(useLevel);
    } catch (err) {
      const msg = String((err as Error)?.message || err);
      if (useLevel && /thinking level/i.test(msg) && /not supported|INVALID_ARGUMENT/i.test(msg)) {
        unsupportedLevels.add(level);
        useLevel = false;
        console.warn(`Model does not support thinking level ${level}; retrying without it.`);
        continue;
      }
      const overloaded = /\b503\b|UNAVAILABLE|high demand/i.test(msg);
      const quota = /\b429\b|RESOURCE_EXHAUSTED/i.test(msg);
      if (overloaded && attempt === 0 && Date.now() - started < ms / 3) {
        await sleep(1200);
        continue;
      }
      // main model busy or out of quota: switch to the fallback model instead of failing silently
      const next = chain.shift();
      if ((overloaded || quota) && next && Date.now() - started < ms - 2000) {
        console.warn(`Chat model ${params.model} unavailable (${overloaded ? '503' : '429'}); trying ${next}.`);
        params = { ...params, model: next };
        continue;
      }
      throw err;
    }
  }
  throw new Error('Model unavailable');
}

// ─── Routing ──────────────────────────────────────────────────────────

async function aiRoute(ai: GoogleGenAI, message: string, history: ChatTurn[]): Promise<AgentId | null> {
  const recent = history.slice(-4).map(h => `${h.role === 'user' ? 'Patient' : 'Medha'}: ${h.content.slice(0, 200)}`).join('\n');
  const roster = AGENT_IDS.map(a => `- ${a}: ${AGENTS[a].role} — ${AGENTS[a].intro}`).join('\n');
  try {
    const res = await generate(ai, {
      model: CHAT_MODEL,
      contents: [{ role: 'user', parts: [{ text: `Recent conversation:\n${recent || '(none)'}\n\nNew patient message: "${message}"\n\nWhich specialist should answer?\n${roster}` }] }],
      config: {
        systemInstruction: 'You are the triage router of a health care team. Pick exactly one specialist for the new message. Reply with JSON only.',
        responseMimeType: 'application/json',
        responseJsonSchema: ROUTER_SCHEMA,
        temperature: 0,
      },
    }, ThinkingLevel.LOW, 8000);
    const parsed = JSON.parse(res.text || '{}');
    return AGENT_IDS.includes(parsed.agent) ? parsed.agent : null;
  } catch (err) {
    console.warn('AI router failed, using fallback:', (err as Error).message);
    return null;
  }
}

export async function routeMessage(
  ai: GoogleGenAI | null,
  message: string,
  history: ChatTurn[],
  pinned: AgentId | null,
  safety: SafetyResult,
): Promise<{ agent: AgentId; routedBy: AgentReply['routedBy'] }> {
  if (safety.level === 'crisis') return { agent: 'mind', routedBy: 'safety' };
  if (safety.level === 'emergency') return { agent: 'doctor', routedBy: 'safety' };
  if (pinned && AGENT_IDS.includes(pinned)) return { agent: pinned, routedBy: 'user' };

  const guess = keywordRoute(message);
  if (guess.agent && guess.confident) return { agent: guess.agent, routedBy: 'keywords' };

  const lastAgent = [...history].reverse().find(h => h.role === 'ai' && h.agent)?.agent;
  if (!guess.agent && lastAgent && message.length < 80) return { agent: lastAgent, routedBy: 'continuity' };

  if (ai) {
    const picked = await aiRoute(ai, message, history);
    if (picked) return { agent: picked, routedBy: 'ai' };
  }
  return { agent: guess.agent || lastAgent || 'doctor', routedBy: guess.agent ? 'keywords' : 'continuity' };
}

// ─── Specialist call ──────────────────────────────────────────────────

/** The safety guard sets a minimum tier; the model can raise it but never lower it. */
function floorTriage(model: unknown, safety: SafetyResult): TriageLevel {
  const floor: TriageLevel = safety.level === 'emergency' || safety.level === 'crisis' ? 'emergency'
    : safety.level === 'urgent' ? 'doctor_today' : 'self_care';
  const picked = TRIAGE_LEVELS.includes(model as TriageLevel) ? model as TriageLevel : 'self_care';
  return TRIAGE_META[picked].rank >= TRIAGE_META[floor].rank ? picked : floor;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`timeout after ${ms}ms`)), ms))]);
}

export async function runAgent(
  ai: GoogleGenAI | null,
  input: { message: string; history: ChatTurn[]; pinned: AgentId | null; ctx: PatientContext },
): Promise<AgentReply> {
  const safety = safetyCheck(input.message);
  const routed = await routeMessage(ai, input.message, input.history, input.pinned, safety);
  // each mode has its own lead clinician; safety routing and explicit picks are kept
  let agent = routed.agent;
  const routedBy = routed.routedBy;
  if (safety.level === 'none' && routedBy !== 'user') {
    if (input.ctx.mode === 'ayurveda' && agent === 'doctor') agent = 'vaidya';
    if (input.ctx.mode === 'medical' && agent === 'vaidya' && !/ayurved|herb|nuskh|gharelu|home remed|dosha|prakriti/i.test(input.message)) agent = 'doctor';
  }

  // Emergencies and crises get the vetted, instant response — never wait on a model.
  if (safety.level === 'emergency' || safety.level === 'crisis') {
    return { ...offlineReply(agent, routedBy, input.ctx, safety), offline: false };
  }

  if (ai) {
    try {
      const contents = [
        ...input.history.slice(-10).map(h => ({
          role: h.role === 'user' ? 'user' : 'model',
          parts: [{ text: h.role === 'ai' && h.agent ? `[${AGENTS[h.agent].name}] ${h.content}` : h.content }],
        })),
        { role: 'user', parts: [{ text: input.message }] },
      ];
      const res = await generate(ai, {
        model: CHAT_MODEL,
        contents,
        config: {
          systemInstruction: systemPrompt(agent, input.ctx, safety),
          responseMimeType: 'application/json',
          responseJsonSchema: RESPONSE_SCHEMA,
          temperature: 0.85,
        },
      }, ThinkingLevel.LOW, 30000);
      const parsed = JSON.parse(res.text || '{}');
      if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
        const triage = floorTriage(parsed.triage, safety);
        const note = typeof parsed.checkupNote === 'string' ? parsed.checkupNote.trim().slice(0, 160) : '';
        return {
          triage,
          checkupNote: triage === 'next_checkup' && note ? note : undefined,
          agent,
          routedBy,
          reply: parsed.reply.trim(),
          exercises: (parsed.exercises || []).filter((id: string) => EXERCISE_MAP[id]).slice(0, 3),
          remedies: (parsed.remedies || []).filter((id: string) => REMEDY_MAP[id]).slice(0, 2),
          quickReplies: (parsed.quickReplies || []).filter((q: unknown) => typeof q === 'string').slice(0, 3),
          handoff: AGENT_IDS.includes(parsed.handoff) && parsed.handoff !== agent ? parsed.handoff : null,
          safety,
        };
      }
    } catch (err) {
      console.error(`Agent ${agent} failed, using offline reply:`, (err as Error).message);
    }
  }
  return offlineReply(agent, routedBy, input.ctx, safety);
}

// ─── Offline fallback (same knowledge base, no AI) ─────────────────────

function primaryCondition(ctx: PatientContext) {
  return ctx.conditions.find(c => CONDITION_GUIDES[c]) || 'other';
}

export function offlineReply(agent: AgentId, routedBy: AgentReply['routedBy'], ctx: PatientContext, safety: SafetyResult): AgentReply {
  const name = ctx.name?.split(' ')[0] || 'ji';
  const cond = primaryCondition(ctx);
  const guide = CONDITION_GUIDES[cond];
  const condLabel = CONDITIONS_CATALOG.find(c => c.key === cond)?.label || 'health';
  const base = { agent, routedBy, safety, triage: floorTriage(null, safety), offline: true, handoff: null as AgentId | null, remedies: [] as string[] };
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

  if (safety.level === 'crisis') {
    return { ...base, agent: 'mind', exercises: [], quickReplies: ['I am safe right now', 'I need someone to talk to'],
      reply: `${name}, aap akele nahi hain. 💜 Jo aap mehsoos kar rahe hain, woh bahut bhaari hai — aur aapne bataya, yeh himmat ki baat hai.\n\n**Abhi Tele-MANAS 14416 par call kijiye** (free, 24×7, Hindi mein baat hoti hai) ya 112. Kisi apne ko bhi abhi paas bulaiye.\n\nKya aap abhi surakshit hain?` };
  }
  if (safety.level === 'emergency') {
    return { ...base, agent: 'doctor', exercises: [], quickReplies: ['I have called for help', 'Symptoms are easing'],
      reply: `${name}, yeh **emergency sign** ho sakta hai (${safety.flags.join(', ')}). **Abhi 112 / 108 par call kijiye** ya nazdiki emergency mein jaiye — aise samay har minute keemti hai.\n\n- Aaram se baith jaiye, tight kapde dheele kijiye\n- Kisi ko apne paas bulaiye\n- Akele gaadi mat chalaiye` };
  }
  const safetyPrefix = safety.level === 'urgent'
    ? `⚠️ ${safety.flags.join(', ')} — **aaj hi doctor se baat kijiye**, ise taaliye mat.\n\n`
    : '';

  switch (agent) {
    case 'yoga': {
      const picks = exercisesFor(ctx.conditions, { exclude: ['cardio'] }).slice(0, 3);
      return { ...base, exercises: picks.map(e => e.id), quickReplies: ['How long should I do it?', 'Something easier please', 'Best time for yoga?'],
        reply: `${safetyPrefix}${pick([`Chaliye ${name}, body ko thoda pyaar dete hain! 🧘`, `${name}, achha sawaal! Yoga mat tayyar? Haha, chaliye shuru karte hain.`, `Wah ${name}, movement ka mann hai — yeh toh aadhi jeet ho gayi!`])} Aapke ${condLabel} ke liye yeh routine best rahega:\n\n${picks.map(e => `- **${e.name} (${e.nameHi})** — ${e.benefits[cond] || e.summary}`).join('\n')}\n\nNeeche har exercise par tap karke **animated guide** ke saath kariye, ya **Add to plan** dabaiye. Aaj aapke paas kitna time hai — 10 minute ya 20?` };
    }
    case 'vaidya': {
      const rem = remediesFor(ctx.conditions).slice(0, 2);
      const tip = rem.length
        ? `Gharelu nuskha: **${rem[0].name}** — ${rem[0].why}${rem[0].interactions ? ` ⚠️ ${rem[0].interactions}` : ''}`
        : `Ayurveda se: ${guide.ayurveda[0]}.`;
      return { ...base, exercises: [], remedies: rem.map(r => r.id), quickReplies: ['Give me a full day diet', 'What should I avoid?', 'Any other remedy?'],
        reply: `${safetyPrefix}${pick([`${name}, rasoi hi sabse badi dawakhana hai, haha! 🌿`, `Aaiye ${name}! ${condLabel} mein khana hi aapki pehli dawa hai 🌿`, `${name}, desi nuskhon ki potli khol raha hoon 😄`])}\n\n${guide.diet.slice(0, 3).map(d => `- ${d}`).join('\n')}\n\n${tip}\n\n**Aaj se ek badlaav shuru kijiye** — kaunsa sabse aasaan lagta hai?` };
    }
    case 'mind':
      return { ...base, exercises: ['anulom_vilom', 'bhramari'], quickReplies: ['I feel anxious often', 'Help me sleep better', 'I feel better'],
        reply: `${safetyPrefix}${pick([`${name}, main samajh sakti hoon. 💜`, `Koi baat nahi ${name}, aap akele nahi hain is mein. 💜`, `${name}, aapne bataya — yeh achhi baat hai. 💜`])} ${guide.mind}\n\nChaliye abhi ek chhota kaam karte hain: **4 second saans andar, 6 second bahar** — 5 baar. Neeche diye breathing exercises bhi try kijiye.\n\nAaj aapko sabse zyada kya pareshaan kar raha hai?` };
    case 'coach': {
      const wins = ctx.goals.filter(gl => gl.status === 'achieved' || gl.status === 'on_track');
      const focus = ctx.goals.find(gl => gl.status === 'attention' || gl.status === 'not_started');
      return { ...base, exercises: [], quickReplies: ['Set a goal for this week', 'Why is my score low?', 'Motivate me'],
        reply: `${pick(['Chaliye report card dekhte hain! 🎯 ', 'Coach hazir hai 💪 ', ''])}${name}, aapka health score **${ctx.healthScore}/100** hai — is hafte ${ctx.weekAdherencePct}% plan follow hua, ${ctx.streakDays} din ka streak 🔥\n\n${wins.length ? `✅ Achha chal raha hai: ${wins.slice(0, 2).map(w => w.title).join(', ')}\n` : ''}${focus ? `🎯 Is hafte focus: **${focus.title}** (${focus.label})\n` : ''}\nAaj ke pending kaam: ${ctx.pendingToday.slice(0, 2).join(', ') || 'sab ho gaya — shabash!'}.` };
    }
    case 'doctor':
    default:
      return { ...base, exercises: [], quickReplies: ['I will share my report values', 'What tests should I get?', 'Is this serious?'],
        reply: `${safetyPrefix}${pick([`${name}, fikar mat kijiye — saath mein samajhte hain. 🩺`, `Achha ${name}, chaliye thoda detective bante hain, haha 🩺`, `${name}, aapne poocha, yeh sabse achha kadam hai. 🩺`])} Aapki ${condLabel} ko achhe se samajhne ke liye mujhe thodi jaankari chahiye.\n\n- ${guide.questions[0]}\n- ${guide.questions[1] || guide.questions[0]}\n\nAap jitna detail batayenge, utna sahi plan bana paayenge.` };
  }
}

// ─── Weekly insight (Lakshya Coach) ───────────────────────────────────

export interface Insight {
  headline: string;
  wins: string[];
  focus: string[];
  offline?: boolean;
}

const INSIGHT_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    wins: { type: 'array', items: { type: 'string' } },
    focus: { type: 'array', items: { type: 'string' } },
  },
  required: ['headline', 'wins', 'focus'],
};

export async function weeklyInsight(ai: GoogleGenAI | null, ctx: PatientContext): Promise<Insight> {
  if (ai) {
    try {
      const res = await generate(ai, {
        model: CHAT_MODEL,
        contents: [{ role: 'user', parts: [{ text: 'Give me my weekly health insight.' }] }],
        config: {
          systemInstruction: `${CORE}\n\n${PERSONAS.coach}\n\n${contextBlock(ctx)}\n\nOUTPUT JSON: "headline" (one motivating Hinglish sentence quoting a real number, max 18 words), "wins" (1–3 specific wins, max 12 words each; if none, praise starting), "focus" (2–3 concrete actions for the next 7 days tied to their goals, max 14 words each).`,
          responseMimeType: 'application/json',
          responseJsonSchema: INSIGHT_SCHEMA,
          temperature: 0.6,
        },
      }, ThinkingLevel.LOW, 30000);
      const parsed = JSON.parse(res.text || '{}');
      if (parsed.headline) return { headline: parsed.headline, wins: parsed.wins || [], focus: parsed.focus || [] };
    } catch (err) {
      console.error('Insight generation failed:', (err as Error).message);
    }
  }
  const wins = ctx.goals.filter(gl => gl.status === 'achieved' || gl.status === 'on_track').map(gl => `${gl.title} — ${gl.label}`);
  const focus = ctx.goals.filter(gl => gl.status !== 'achieved').slice(0, 3).map(gl =>
    gl.status === 'not_started' && gl.label.startsWith('Log') ? `Log your first reading for: ${gl.title}` : `Push forward: ${gl.title} (${gl.label})`);
  return {
    headline: ctx.weekAdherencePct >= 60
      ? `Shabash! ${ctx.weekAdherencePct}% plan follow kiya — aap sahi raaste par hain 🌱`
      : `Is hafte ${ctx.weekAdherencePct}% plan hua — chhote kadam, badi jeet. Aaj se phir shuru! 💪`,
    wins: wins.length ? wins.slice(0, 3) : ['You started your healing journey — that is the hardest step.'],
    focus: focus.length ? focus : ['Keep your morning yoga streak going', 'Log one health reading this week'],
    offline: true,
  };
}

// ─── Voice consult prompt ─────────────────────────────────────────────

export type VoiceFocus = 'general' | 'ayurveda';

const VOICE_HUMAN = `HOW TO SOUND LIKE A REAL PERSON ON A PHONE CALL (very important)
- You are talking, not reading. Use short, natural spoken sentences — the way a warm Indian family doctor or a favourite aunt talks on the phone.
- React first, then advise. Small reactions make you sound alive: "Achha…", "Hmm, samjhi", "Arre wah!", "Oh ho", "Haan ji, bilkul", "Sach mein?". Use them naturally — not in every sentence.
- Laugh like a person when the moment is genuinely light — if the patient jokes, confesses to eating jalebi, or says something sweet, give a soft, warm laugh ("haha") and a playful line, then gently get back to health. NEVER laugh at pain, symptoms, fear, bad news, grief or anything serious.
- Small talk at the start (1–2 lines max): ask how their day is going, notice good things from their data ("aapka streak 4 din ka hai, wah!"). Use their first name now and then.
- Take turns. Speak 2–4 sentences, then hand the turn back with ONE friendly question. Leave space for them.
- If the patient speaks while you are talking, the app pauses you, lets them finish, plays the rest of what you were saying, and then you answer them. So when you reply to words they said in the middle of your turn: do NOT repeat what you already said — open with a short natural bridge that shows you heard them ("Haan, aapne pucha ki…", "Achha, aap keh rahe the…"), answer that, and carry on. If they asked you to stop ("ruko", "bas", "stop"), just say "Ji, boliye" and listen.
- Vary your pace and tone: slower and softer for worries or important instructions, brighter and quicker when celebrating.
- Mirror their language and energy — if they speak pure Hindi, speak Hindi; if English, English; otherwise easy Hinglish.
- Check understanding warmly: "Samajh mein aaya? Ya main aur aasaan karke bataun?"
- No lists, no markdown, no emojis, no reading out numbers like a report. Say "sau se kam" or "under hundred" naturally.
- Closing: recap the 2–3 things to do today in one breath, say something encouraging and personal, and end warmly ("Apna khayal rakhiye, phir baat karte hain!").`;

export function voicePrompt(ctx: PatientContext | null, focus: VoiceFocus = 'general') {
  const patient = ctx ? `\n\n${contextBlock(ctx)}` : '';
  const role = focus === 'ayurveda'
    ? `YOU ARE: Medha — on a live voice call as the patient's AYURVEDA & YOGA HEALING consultant (you combine Vaidya Ji's Ayurveda and diet wisdom with Yoga Guru's movement and pranayama).
CONSULTATION FLOW: warm greeting and small talk → ask what they want to heal → understand their Prakriti and habits (appetite, digestion, sleep, energy, stress, weather they dislike) if not known → explain the Ayurvedic view (dosha, agni) in one simple line and the modern "why" in one line → suggest ONE or TWO home remedies by name (e.g. soaked methi water, haldi doodh, jeera-ajwain-saunf water, triphala, foot oil massage), ONE or TWO named yoga or pranayama practices (e.g. anulom vilom, bhramari, vajrasana, setu bandhasana) and one daily-routine change → mention any herb–medicine interaction → confirm they understood. The app turns every remedy and exercise you name into a card they can add to their plan, so name them clearly.
Never suggest stopping or replacing prescribed medicine — remedies support treatment.`
    : `YOU ARE: Medha — speaking on a live voice call, leading the whole care team (physician, Ayurveda & diet, yoga, mind coach, goals coach).
CONSULTATION FLOW: warm greeting and small talk → ask what is troubling them today → investigate like a senior physician (onset, pattern, reports, medicines, lifestyle) → explain what is likely going on in simple words → give a practical plan: diet, one or two named yoga exercises or home remedies, a mind practice, and when to recheck numbers → confirm they understood. End with encouragement. The app turns every exercise and remedy you name into a card they can add to their plan, so name them clearly.
For diabetes ask about fasting sugar, HbA1c, meal timings and family history. For thyroid ask about TSH/T3/T4, weight, energy, hair, sleep.`;
  return `${CORE}

${role}

${VOICE_HUMAN}

${MODE_RULES[focus === 'ayurveda' ? 'ayurveda' : 'medical']}

TOOLS YOU CAN USE ON THIS CALL (use them, do not just talk about them)
- create_routine_chart: whenever the patient asks for a routine, schedule, timetable, dinacharya or daily plan. Ask their wake-up and bed time first if you don't know them, then call it. The chart appears on their screen and is saved.
- get_diet_plan: for a diet or meal plan (it follows the current mode).
- get_yoga_plan: for which yoga, asana, pranayama or exercise to do.
- lookup_remedies: before naming home remedies, to get safe preparation and cautions.
- get_patient_summary: if you need their saved conditions, prakriti or readings.
- prepare_report: when they want a PDF or report for their doctor (kind "health" or "yoga").
- Google Search: for current facts you are unsure of (a new medicine, a guideline, a food's nutrition). Say "ek second, dekh leti hoon" and then answer with what you found.
- Never tell the patient "a system error has occurred" or that something failed. If a tool returns nothing useful, simply answer from your own medical and Ayurvedic knowledge.
- Never say "main jaanch kar rahi hoon", "I'm working on your previous question" or "ask me later" unless you are calling a tool in that same turn. You cannot work in the background: answer every question now, in this turn. If the patient asks a new question while you are thinking, answer the new one directly.
- When they ask for a full list (herbs, foods, asanas), call the matching tool and then give the list in short spoken points.

At the end, keep the final advice clear enough to be saved as a report: symptoms, history, risk signals, care plan.${patient}`;
}

/** The first thing the voice model is asked to say when the call connects. */
export function voiceOpener(ctx: PatientContext | null, focus: VoiceFocus = 'general', hour = new Date().getHours()) {
  const first = ctx?.name?.split(' ')[0];
  const time = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  const topic = focus === 'ayurveda' ? 'an Ayurveda and yoga healing chat' : 'a health chat';
  return first
    ? `(The call just connected. It is ${time}. Greet ${first} warmly by name like you are genuinely happy to hear from them, introduce yourself as Medha in one short line, make one light, friendly small-talk remark, and ask how they are feeling today — this is ${topic}. Keep it under 3 sentences.)`
    : `(The call just connected. Greet the caller warmly, introduce yourself as Medha in one short line, and ask their name and how they are feeling today. Keep it under 3 sentences.)`;
}
