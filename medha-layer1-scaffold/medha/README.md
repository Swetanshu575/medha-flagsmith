# Medha - AI health companion (Layer 1, web)

Voice-first health consultation with a typing fallback, a two-track plan (Ayurveda and yoga / allopathy),
a simple daily dashboard, PDF export and urgent-case escalation. Layers 2+ (digital twin, hospital SaaS,
Imagine AI, genomics) are intentionally not built.

## Run it
1. `npm install`
2. `cp .env.example .env`, then paste your Gemini key after `GEMINI_API_KEY=` (leave blank until you have it;
   the app starts and tells you the key is missing)
3. `npm run dev` and open http://localhost:3000 (use Chrome; microphone needs localhost or https)

## What is built
- Onboarding (name, age, language) -> condition picker -> live voice consult (Gemini Live over WebSocket `/live`)
- Dropped call: asks "was that on purpose?", resumes the same consultation by call or typing
- Plan screen with Ayurveda/Allopathy tabs, mechanism explanation, reassurance, PDF download
- Escalation: conservative keyword rules in `server/escalation.ts` -> red "see a doctor today" banner
- Today dashboard: water, how you feel, stomach, note, check-in time (saved in the browser)

## Not built yet (marked TODO)
- Appointment booking agent: `POST /api/appointments` returns 501
- Meal photo calories, real reminders/scheduled check-ins
- Accounts, database (data lives in `data/reports.json`), healed profiles, referrals

## Before any real patient uses this
- `server/escalation.ts` rules are placeholders. A clinician must review them.
- Have a doctor / Ayurvedic practitioner review the prompts in `server/prompts.ts` and `server/plan.ts`.
- The condition list in `shared/conditions.ts` is a placeholder.

## Notes
- Changes from the original repo: architect-tool components removed; the old "digital twin" report record
  (Layer 2) removed; hand-written PDF replaced with pdfkit; hardcoded "Dr. AI" prompt replaced.
- Models are set in `.env` (`GEMINI_LIVE_MODEL`, `GEMINI_TEXT_MODEL`); change if your key has other access.
- Mic capture uses ScriptProcessorNode (deprecated, works); move to AudioWorklet later.
- Hindi in Devanagari will not render in the PDF until a Devanagari font is embedded.
