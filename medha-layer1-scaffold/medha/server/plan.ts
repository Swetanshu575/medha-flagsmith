import { GoogleGenAI } from '@google/genai';
import { config } from './config';
import type { ConsultationReport, Plan } from '../shared/types';

const SCHEMA_HINT = `Return ONLY valid JSON with exactly this shape (every list has 3-6 short, plain-language items):
{
  "summary": string,
  "mechanism": string,
  "reassurance": string,
  "ayurveda": { "overview": string, "diet": string[], "routine": string[], "exercise": string[], "cautions": string[] },
  "allopathy": { "overview": string, "diet": string[], "routine": string[], "exercise": string[], "cautions": string[] }
}`;

export async function generatePlan(ai: GoogleGenAI, report: ConsultationReport): Promise<Plan> {
  const transcript = report.transcript
    .map((t) => `${t.role === 'patient' ? 'Patient' : 'Medha'}: ${t.text}`)
    .join('\n');

  const prompt = `You are Medha, a careful AI health companion. Write a personal care plan from this consultation.
Patient: ${report.profile.name}, age ${report.profile.age}. Topic: ${report.condition}.
Rules:
- Two separate tracks: "ayurveda" (Ayurveda and yoga, root-cause focused) and "allopathy" (conventional medicine guidance).
- "mechanism": explain in plain words how this condition works in the body, so the advice makes sense.
- "reassurance": 2-3 kind, honest sentences that reduce fear.
- Avoid recommending medicines where lifestyle can work; never give doses; never tell the patient to stop prescribed medicine; mention when to see a doctor in "cautions".
- Simple words suitable for an older adult. Do not diagnose with certainty.
${SCHEMA_HINT}

CONSULTATION TRANSCRIPT:
${transcript || '(no transcript captured)'}`;

  const response = await ai.models.generateContent({
    model: config.textModel,
    contents: prompt,
    config: { responseMimeType: 'application/json' },
  });

  const raw = (response.text || '').replace(/^```json|```$/g, '').trim();
  const plan = JSON.parse(raw) as Plan;
  if (!plan?.ayurveda || !plan?.allopathy) throw new Error('The plan came back incomplete. Please try again.');
  return plan;
}
