# Medha (मेधा) · AI Health Companion

Medha helps Indian patients with chronic lifestyle conditions (diabetes, thyroid, fatty liver, cholesterol, stress, sleep, weight, digestion, joint pain and more) **heal through daily action**. It combines Ayurveda, yoga and modern medicine, and speaks warm, hopeful Hinglish.

## The core loop

```
Conditions ─▶ Goals ─▶ Daily plan ─▶ Actions ─▶ Progress ─▶ AI care team
(onboarding)  (per      (timed for     (animated     (health score,   (reads goals &
              condition) the day)       exercises,     streak, trends)  progress, adapts)
                                        logging)
```

Every part of the app is aligned to the patient's goals:

- **Goals:** each condition defines measurable goals (e.g. *fasting sugar under 100*, *knee-strengthening 5 days/week*), either metric- or habit-based. See `src/lib/carePlan.ts`.
- **Daily plan:** generated from the conditions and the treatment preference. Every habit goal is guaranteed to have at least one matching plan action.
- **Animated exercises:** 15 condition-mapped yoga, breathing, cardio and strength exercises, rendered as animated SVG figures with breath cues, round counting and an optional Hindi voice guide. See `src/lib/exercises.ts`, `src/lib/pose.ts` and `src/components/ExercisePlayer.tsx`.
- **Progress:** completing an exercise ticks its plan item, which moves habit goals. Logged readings move metric goals. Both feed the health score and streak.

## Ayurveda & Yoga Healing (the **Heal** tab)

- **For you:** a healing path per condition. It covers the Ayurvedic view (dosha, classical name), how the condition works in the body, a yoga-therapy sequence, matching home remedies and a daily routine (dinacharya).
- **Remedies:** 26 home remedies (gharelu nuskhe), each with ingredients, preparation, timing, *why it works*, cautions and **medicine interactions**. Strong herbs (ashwagandha, arjuna) are hidden by default and marked "doctor's OK". See `src/lib/remedies.ts`.
- **Yoga:** condition programmes you can play as animated sessions or add to the daily plan.
- **Prakriti:** an 8-question body-type self-check. The result is passed to every AI agent and the voice consult.
- **Consult:** AI consultants (Vaidya Ji, Yoga Guru, Mann Mitra), an Ayurveda voice consult, guidance on finding certified practitioners (BAMS/NCISM, Yoga Certification Board, eSanjeevani) and a shareable health summary.

## Chats become actions

Every exercise or remedy the care team suggests, in text chat (`exercises` / `remedies` in the agent JSON) or on a voice call (names recognised in the transcript), becomes a **care action** (`src/lib/careActions.ts`). It appears under *From your care team* on Home. One tap adds it to the daily plan, where it counts toward streaks, goals and the health score.

Conversations are stored as **threads**: one per chat, grouped by Today, Yesterday, This week and Earlier, and searchable. They are saved locally and on the server (`session_id` = thread id), and restored automatically on a new device. Endpoints: `GET /api/chat/:userId/sessions`, `GET|DELETE /api/chat/:userId/sessions/:sessionId`.

## A more human voice

- The voice consult has a "real phone call" persona: it reacts before advising, makes small talk, laughs softly at light moments (never at pain or bad news), takes short turns and closes warmly. There is also an **Ayurveda & Yoga** consult mode.
- The live avatar follows the real audio level and shows *listening*, *thinking* and *speaking* states. Mute and end-call controls are included, and an after-call summary turns what was discussed into actions.
- Chat replies appear word by word after a short human typing pause. They can be read aloud with the most natural Indian voice the device has. Voice typing (Hindi/English) is available in the chat box.
- The voice is set with `GEMINI_VOICE` (default `Sulafat`, a warm voice; it falls back to `Zephyr` if unavailable).
- **Talking over Medha works like a real call.** When you speak while she is talking, she fades out and listens (her own voice is kept out of the mic, so there is no double voice). When you stop, she finishes the point she was making, picking up at the last word gap, and then answers what you said. Each new interruption repeats this, in order. Saying "ruko", "bas" or "stop" ends what she was saying instead. Set `GEMINI_LIVE_BARGE_IN="interrupt"` for classic cut-off barge-in. The logic is in `src/lib/voicePlayer.ts`.

## The AI care team (multi-agent)

| Agent | Role |
|---|---|
| 🩺 **Dr. Medha** | Physician: symptoms, lab reports, medicines (pros and side effects) |
| 🌿 **Vaidya Ji** | Ayurveda and Indian diet plans, herb–medicine interaction warnings |
| 🧘 **Yoga Guru** | Prescribes exercises from the animated library for the patient's conditions |
| 🪷 **Mann Mitra** | Stress, sleep, health anxiety, motivation (mind–body healing) |
| 🎯 **Lakshya Coach** | Reviews goals and adherence, weekly AI insight, next-week targets |

How a message flows (see `server/agents.ts`):

1. **Raksha safety guard**: every message is checked for red flags such as chest pain, stroke signs, self-harm, or very high or low sugar. Emergencies get an instant, vetted reply with tap-to-call 112 / 108 / Tele-MANAS 14416.
2. **Router**: the patient's chosen agent, then keyword intent, then conversation continuity, then the Gemini router.
3. **Specialist**: shared Medha values plus the agent's persona, given the patient's live context (conditions, goals, readings, today's plan). Returns structured JSON: reply, exercise cards, quick replies and a handoff.
4. **Resilience**: if the model is unavailable, over quota or slow, a circuit breaker switches to rule-based expert replies from the same knowledge base, so patients never wait on a dead model.

The **voice consult** (Gemini Live) loads the same patient context from SQLite, and saves a PDF report after each call.

## Run locally

**Prerequisites:** Node.js 20+

1. `npm install`
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`. Optional settings are `GEMINI_CHAT_MODEL` (default `gemini-3.8-flash`) and `GEMINI_LIVE_MODEL`.
3. `npm run dev` and open http://localhost:3000
4. Log in with any mobile number. Until an SMS provider is connected, the 6-digit code is printed in the server terminal (see [Logging in](../README.md#logging-in)).

Production: `npm run build && npm start`.

> **Free-tier note:** the Gemini free tier allows only about 20 text requests per day per model. A paid key is needed for real usage. Without one, Medha keeps working in built-in guidance mode.

## Project map

```
server.ts                 Express + WebSocket server, REST API, voice consult, PDF reports
server/agents.ts          Multi-agent orchestrator: prompts, routing, safety, fallbacks, insight
src/lib/agents.ts         Shared agent metadata, keyword router, red-flag safety guard
src/lib/carePlan.ts       Metrics, goals, daily plan builder, progress & health score
src/lib/exercises.ts      Exercise library (conditions, benefits, steps, cautions, keyframes)
src/lib/pose.ts           Stick-figure kinematics (FK + IK) and animation sampling
src/lib/database.ts       SQLite: users, conditions, chat, metric & activity logs
src/lib/store.ts          Client persistence + server sync + agent context builder
src/components/           Logo, AnimatedFigure, ExercisePlayer, Charts, MetricSheet, UI bits
src/lib/remedies.ts       Home remedies, per-condition healing guides, Prakriti quiz
src/lib/careActions.ts    Chat/voice suggestions → care actions → daily plan items
src/lib/speech.ts         Natural read-aloud (TTS) and voice typing (dictation)
src/pages/                Onboarding, Home, Coach, Heal, Move, Goals, Profile, Reports, Voice
```

Deep links: `#/heal`, `#/goals`, `#/move`, `#/coach`, `#/play/<exerciseId>` (e.g. `#/play/anulom_vilom`), `#/remedy/<remedyId>` (e.g. `#/remedy/methi_water`).

*Medha provides health guidance, not a diagnosis. It never advises stopping prescribed medicines. In an emergency, call 112.*
