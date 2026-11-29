import "dotenv/config";

import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import express from "express";
import { createServer as createViteServer } from "vite";
import { ActivityHandling, GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Transcription } from "@google/genai";
import { WebSocket, WebSocketServer } from "ws";
import {
  upsertUser,
  getUser,
  addCondition,
  clearUserConditions,
  getUserConditions,
  addChatMessage,
  getChatHistory,
  getChatSessions,
  deleteChatSession,
  addMetricLog,
  getMetricLogs,
  deleteMetricLog,
  setActivity,
  getActivity,
} from "./src/lib/database.ts";
import { runAgent, weeklyInsight, voicePrompt, voiceOpener, aiAvailability, type ChatTurn, type VoiceFocus } from "./server/agents.ts";
import { AGENTS, type AgentId, type PatientContext } from "./src/lib/agents.ts";
import {
  METRICS,
  buildDailyPlan,
  dateKey,
  describeTarget,
  goalProgress,
  goalsFor,
  healthScore,
  lastNDays,
  streak as calcStreak,
  type DayLog,
  type MetricKey,
  type MetricLog,
} from "./src/lib/carePlan.ts";
import { registerRoutes } from "./server/routes.ts";
import { LIVE_FUNCTIONS, detectIntent, runIntent, runTool, type ToolOutcome } from "./server/tools.ts";
import { registerVoiceReports, scheduleSync } from "./server/supabase.ts";
import { userFromToken, tokenOf } from "./server/auth.ts";
import { addProfileSnapshot, asMode, db as extraDb, setChatMode, setUserExtras } from "./server/db.ts";
const getDbRow = (sql: string, ...args: unknown[]) => extraDb().prepare(sql).get(...args);

type ChatRole = "patient" | "doctor";
type ReportStatus = "active" | "ready";

interface TranscriptEntry {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: string;
  final: boolean;
}

interface DigitalTwinRecord {
  patient: {
    label: string;
    sessionId: string;
    reportStatus: ReportStatus;
    language: string;
  };
  clinicalSnapshot: {
    chiefConcerns: string[];
    reportedMetrics: string[];
    lifestyleSignals: string[];
    riskSignals: string[];
  };
  carePlan: string[];
  conversationHistory: TranscriptEntry[];
  reportReady: boolean;
  lastUpdated: string;
}

interface ConsultationReport {
  id: string;
  userId?: string;
  title: string;
  status: ReportStatus;
  startedAt: string;
  endedAt?: string;
  summary: string;
  transcript: TranscriptEntry[];
  digitalTwin: DigitalTwinRecord;
  mode?: "medical" | "ayurveda";
}

const PORT = Number(process.env.PORT || 3000);
const GEMINI_LIVE_MODEL = process.env.GEMINI_LIVE_MODEL || "gemini-3.1-flash-live-preview";
// "Sulafat" is a warm voice; override with GEMINI_VOICE (e.g. Aoede, Kore, Zephyr).
const GEMINI_VOICE = process.env.GEMINI_VOICE || "Sulafat";
const FALLBACK_VOICE = "Zephyr";
// Smart turn-taking: by default Medha is NOT cut off when the patient talks over her.
// The app pauses her audio, lets the patient finish, resumes where she stopped, then
// answers the new words. Set GEMINI_LIVE_BARGE_IN="interrupt" for classic barge-in.
const LIVE_INTERRUPT = (process.env.GEMINI_LIVE_BARGE_IN || "").toLowerCase() === "interrupt";
// Thinking level for the live model: MINIMAL | LOW | MEDIUM | HIGH, or "off" to omit it (older live models reject it).
// Default: LOW for "*thinking*" models (they require it), omitted for others.
const LIVE_THINKING_RAW = (process.env.GEMINI_LIVE_THINKING || (/thinking/i.test(GEMINI_LIVE_MODEL) ? "LOW" : "OFF")).toUpperCase();
const LIVE_THINKING = LIVE_THINKING_RAW === "OFF" ? null : ((ThinkingLevel as Record<string, ThinkingLevel>)[LIVE_THINKING_RAW] ?? ThinkingLevel.LOW);
// Tried in order when a live model is out of quota or unavailable (e.g. close code 1011).
const LIVE_MODELS = [...new Set([
  GEMINI_LIVE_MODEL,
  ...(process.env.GEMINI_LIVE_FALLBACK_MODELS || "gemini-3.8-live,gemini-2.5-flash-native-audio-latest,gemini-3.1-flash-live-preview")
    .split(",").map((m) => m.trim()).filter(Boolean),
])];
const REPORT_STORE_PATH = path.join(process.cwd(), "data", "reports.json");

const reports = new Map<string, ConsultationReport>();

function nowIso() {
  return new Date().toISOString();
}

function cleanText(value: string) {
  return value
    .replace(/\s+/g, " ")
    // the model sometimes voices internal labels like "triage:self_care"; keep them out of transcripts
    .replace(/\b(triage|handoff)\s*[:=]\s*[a-z_]+\b\s*/gi, "")
    .trim();
}

function uniqueList(values: string[], fallback: string[] = []) {
  const seen = new Set<string>();
  const deduped = values
    .map(cleanText)
    .filter(Boolean)
    .filter((value) => {
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return deduped.length > 0 ? deduped : fallback;
}

function toSentenceCase(value: string) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function createDigitalTwin(reportId: string, startedAt: string): DigitalTwinRecord {
  return {
    patient: {
      label: "Patient",
      sessionId: reportId,
      reportStatus: "active",
      language: "Hinglish voice consultation",
    },
    clinicalSnapshot: {
      chiefConcerns: [],
      reportedMetrics: [],
      lifestyleSignals: [],
      riskSignals: [],
    },
    carePlan: [],
    conversationHistory: [],
    reportReady: false,
    lastUpdated: startedAt,
  };
}

function createReport(userId?: string): ConsultationReport {
  const startedAt = nowIso();
  const id = randomUUID();

  return {
    id,
    userId,
    title: "Live consultation report",
    status: "active",
    startedAt,
    summary: "Consultation in progress. The report will be ready when the call ends.",
    transcript: [],
    digitalTwin: createDigitalTwin(id, startedAt),
  };
}

function getSortedReports() {
  return Array.from(reports.values()).sort(
    (a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt),
  );
}

async function loadReports() {
  try {
    const raw = await fs.readFile(REPORT_STORE_PATH, "utf8");
    const storedReports = JSON.parse(raw) as ConsultationReport[];
    if (!Array.isArray(storedReports)) return;

    for (const report of storedReports) {
      if (report?.id) {
        reports.set(report.id, report);
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("Unable to load report history:", error);
    }
  }
}

async function saveReports() {
  await fs.mkdir(path.dirname(REPORT_STORE_PATH), { recursive: true });
  await fs.writeFile(
    REPORT_STORE_PATH,
    JSON.stringify(getSortedReports(), null, 2),
    "utf8",
  );
}

function sendWs(clientWs: WebSocket, payload: unknown) {
  if (clientWs.readyState === WebSocket.OPEN) {
    clientWs.send(JSON.stringify(payload));
  }
}

/** Live models stream either the whole sentence so far or word pieces (" cre", "ate").
 *  Pieces carry their own leading space for a new word, so they are joined raw. */
function mergeTranscriptText(existing: string, incoming: string) {
  const current = cleanText(existing);
  const next = cleanText(incoming);
  if (!current) return incoming.trimStart();
  if (!next) return existing;
  if (next.length > current.length && next.toLowerCase().startsWith(current.toLowerCase())) return incoming.trimStart();
  if (current.toLowerCase().endsWith(next.toLowerCase()) && next.length > 3) return existing;
  return existing + incoming;
}

function appendTranscript(report: ConsultationReport, role: ChatRole, text: string) {
  const cleaned = cleanText(text);
  if (!cleaned) return null;

  const entry: TranscriptEntry = {
    id: randomUUID(),
    role,
    text: cleaned,
    createdAt: nowIso(),
    final: true,
  };

  report.transcript.push(entry);
  report.digitalTwin.conversationHistory = report.transcript;
  report.digitalTwin.lastUpdated = entry.createdAt;
  return entry;
}

function splitSentences(text: string) {
  return cleanText(text)
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => cleanText(sentence.replace(/^[\-*]\s*/, "")))
    .filter(Boolean);
}

function extractConcerns(patientText: string) {
  const concerns: string[] = [];
  const concernMatchers: Array<[string, RegExp]> = [
    ["Diabetes or blood sugar concern", /\b(diabetes|diabetic|sugar|glucose|hba1c|a1c)\b/i],
    ["Thyroid concern", /\b(thyroid|tsh|t3|t4|hypothyroid|hyperthyroid)\b/i],
    ["Fatigue or low energy", /\b(fatigue|tired|weak|energy|thakan|kamzori)\b/i],
    ["Weight change", /\b(weight|gain|loss|motapa|wazan)\b/i],
    ["Sleep concern", /\b(sleep|insomnia|neend)\b/i],
    ["Stress concern", /\b(stress|anxiety|tension|chinta)\b/i],
    ["Digestive concern", /\b(acidity|gas|stomach|digestion|pet)\b/i],
    ["Pain concern", /\b(pain|ache|dard)\b/i],
  ];

  for (const [label, matcher] of concernMatchers) {
    if (matcher.test(patientText)) concerns.push(label);
  }

  return uniqueList(concerns, ["General health consultation"]);
}

function extractMetrics(patientText: string) {
  const metrics: string[] = [];
  const metricPatterns = [
    /\b(?:hba1c|a1c)\s*(?:is|was|:|=)?\s*\d+(?:\.\d+)?\s*%?/gi,
    /\b(?:tsh|t3|t4)\s*(?:is|was|:|=)?\s*\d+(?:\.\d+)?\b/gi,
    /\b(?:fasting|post[-\s]?meal|random)\s+(?:sugar|glucose)\s*(?:is|was|:|=)?\s*\d{2,3}\b/gi,
    /\b(?:bp|blood pressure)\s*(?:is|was|:|=)?\s*\d{2,3}\/\d{2,3}\b/gi,
    /\b\d{2,3}\s*(?:mg\/dl|bpm|kg)\b/gi,
  ];

  for (const pattern of metricPatterns) {
    metrics.push(...(patientText.match(pattern) || []));
  }

  return uniqueList(metrics, ["No numeric vitals or lab values captured"]);
}

function extractLifestyleSignals(patientText: string) {
  const signals: string[] = [];
  const lifestyleMatchers: Array<[string, RegExp]> = [
    ["Diet or meal timing discussed", /\b(diet|food|meal|eat|breakfast|lunch|dinner|roti|rice|sugar|sweet)\b/i],
    ["Physical activity discussed", /\b(exercise|walk|gym|activity|yoga|running)\b/i],
    ["Sleep pattern discussed", /\b(sleep|neend|insomnia|late night)\b/i],
    ["Stress level discussed", /\b(stress|tension|anxiety|workload)\b/i],
    ["Medication or supplement discussed", /\b(medicine|tablet|dose|insulin|thyroxine|supplement)\b/i],
  ];

  for (const [label, matcher] of lifestyleMatchers) {
    if (matcher.test(patientText)) signals.push(label);
  }

  return uniqueList(signals, ["Lifestyle history not yet captured"]);
}

function extractRiskSignals(patientText: string) {
  const risks: string[] = [];
  const riskMatchers: Array<[string, RegExp]> = [
    ["Chest pain mentioned", /\b(chest pain|seene mein dard)\b/i],
    ["Breathing difficulty mentioned", /\b(breathless|shortness of breath|saans|breathing)\b/i],
    ["Fainting or unconsciousness mentioned", /\b(faint|unconscious|behosh|chakkar)\b/i],
    ["Severe or sudden symptom mentioned", /\b(severe|sudden|bahut zyada|worst)\b/i],
    ["Very high fever mentioned", /\b(high fever|fever.*10[3-9]|bukhar)\b/i],
  ];

  for (const [label, matcher] of riskMatchers) {
    if (matcher.test(patientText)) risks.push(label);
  }

  return uniqueList(risks, ["No urgent red-flag symptoms captured in transcript"]);
}

function extractCarePlan(doctorText: string) {
  const guidanceWords = /\b(consult|doctor|physician|check|test|monitor|diet|avoid|include|exercise|walk|water|medicine|report|lab|follow)\b/i;
  const plan = splitSentences(doctorText)
    .filter((sentence) => guidanceWords.test(sentence))
    .slice(-6)
    .map(toSentenceCase);

  return uniqueList(plan, [
    "Review symptoms and medical history with a licensed clinician.",
    "Carry current medicines, lab reports, and vitals for the next appointment.",
  ]);
}

function buildReportTitle(report: ConsultationReport, patientText: string) {
  const firstPatientTurn = report.transcript.find((entry) => entry.role === "patient")?.text;
  if (!firstPatientTurn) return "Voice consultation report";

  const firstSentence = splitSentences(firstPatientTurn)[0] || patientText;
  const compact = firstSentence.length > 72 ? `${firstSentence.slice(0, 69)}...` : firstSentence;
  return compact || "Voice consultation report";
}

function updateDigitalTwin(report: ConsultationReport) {
  const patientText = report.transcript
    .filter((entry) => entry.role === "patient")
    .map((entry) => entry.text)
    .join(" ");
  const doctorText = report.transcript
    .filter((entry) => entry.role === "doctor")
    .map((entry) => entry.text)
    .join(" ");

  report.digitalTwin = {
    patient: {
      ...report.digitalTwin.patient,
      reportStatus: report.status,
    },
    clinicalSnapshot: {
      chiefConcerns: extractConcerns(patientText),
      reportedMetrics: extractMetrics(patientText),
      lifestyleSignals: extractLifestyleSignals(patientText),
      riskSignals: extractRiskSignals(patientText),
    },
    carePlan: extractCarePlan(doctorText),
    conversationHistory: report.transcript,
    reportReady: report.status === "ready",
    lastUpdated: nowIso(),
  };
}

function finalizeReport(report: ConsultationReport) {
  report.status = "ready";
  report.endedAt = nowIso();
  updateDigitalTwin(report);
  report.title = buildReportTitle(
    report,
    report.transcript
      .filter((entry) => entry.role === "patient")
      .map((entry) => entry.text)
      .join(" "),
  );

  const concerns = report.digitalTwin.clinicalSnapshot.chiefConcerns.join(", ").toLowerCase();
  const messageCount = report.transcript.length;
  report.summary =
    messageCount > 0
      ? `Report ready. This digital twin snapshot was saved from ${messageCount} conversation turn${
          messageCount === 1 ? "" : "s"
        }, covering ${concerns}.`
      : "Report ready. No spoken transcript was captured before the consultation ended.";

  return report;
}

function wrapLine(line: string, maxChars: number) {
  const words = line.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    if (word.length > maxChars) {
      if (current) {
        lines.push(current);
        current = "";
      }
      for (let index = 0; index < word.length; index += maxChars) {
        lines.push(word.slice(index, index + maxChars));
      }
      continue;
    }

    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxChars) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }

  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function escapePdfText(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildPdf(report: ConsultationReport) {
  const twin = report.digitalTwin;
  const rawLines = [
    "Medha Health - Consultation Report",
    `Report ID: ${report.id}`,
    `Status: ${report.status === "ready" ? "Report ready" : "Report in progress"}`,
    `Started: ${new Date(report.startedAt).toLocaleString()}`,
    `Ended: ${report.endedAt ? new Date(report.endedAt).toLocaleString() : "In progress"}`,
    "",
    "Summary",
    report.summary,
    "",
    "Digital Twin Snapshot",
    `Patient label: ${twin.patient.label}`,
    `Session ID: ${twin.patient.sessionId}`,
    `Language: ${twin.patient.language}`,
    `Report saved: ${twin.reportReady ? "Yes" : "No"}`,
    "",
    "Chief Concerns",
    ...twin.clinicalSnapshot.chiefConcerns.map((item) => `- ${item}`),
    "",
    "Reported Metrics",
    ...twin.clinicalSnapshot.reportedMetrics.map((item) => `- ${item}`),
    "",
    "Lifestyle Signals",
    ...twin.clinicalSnapshot.lifestyleSignals.map((item) => `- ${item}`),
    "",
    "Risk Signals",
    ...twin.clinicalSnapshot.riskSignals.map((item) => `- ${item}`),
    "",
    "Care Plan",
    ...twin.carePlan.map((item) => `- ${item}`),
    "",
    "Conversation History",
    ...report.transcript.map(
      (entry) =>
        `${entry.role === "patient" ? "Patient" : "Doctor"} (${new Date(
          entry.createdAt,
        ).toLocaleTimeString()}): ${entry.text}`,
    ),
    "",
    "This report is informational and does not replace advice from a licensed physician.",
  ];

  const wrappedLines = rawLines.flatMap((line) => wrapLine(line, 88));
  const linesPerPage = 48;
  const pages: string[][] = [];
  for (let index = 0; index < wrappedLines.length; index += linesPerPage) {
    pages.push(wrappedLines.slice(index, index + linesPerPage));
  }

  if (pages.length === 0) pages.push(["No report content available."]);

  const maxObjectNumber = 3 + pages.length * 2;
  const objectBodies: string[] = [];
  const kids = pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ");
  objectBodies[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objectBodies[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objectBodies[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  pages.forEach((pageLines, index) => {
    const pageObjectNumber = 4 + index * 2;
    const contentObjectNumber = pageObjectNumber + 1;
    const textOps = pageLines
      .map((line, lineIndex) =>
        lineIndex === 0
          ? `(${escapePdfText(line)}) Tj`
          : `T* (${escapePdfText(line)}) Tj`,
      )
      .join("\n");
    const content = `BT\n/F1 10 Tf\n50 800 Td\n14 TL\n${textOps}\nET`;

    objectBodies[pageObjectNumber] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjectNumber} 0 R >>`;
    objectBodies[contentObjectNumber] = `<< /Length ${Buffer.byteLength(
      content,
      "latin1",
    )} >>\nstream\n${content}\nendstream`;
  });

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  for (let objectNumber = 1; objectNumber <= maxObjectNumber; objectNumber += 1) {
    offsets[objectNumber] = Buffer.byteLength(pdf, "latin1");
    pdf += `${objectNumber} 0 obj\n${objectBodies[objectNumber]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${maxObjectNumber + 1}\n0000000000 65535 f \n`;

  for (let objectNumber = 1; objectNumber <= maxObjectNumber; objectNumber += 1) {
    pdf += `${String(offsets[objectNumber]).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${maxObjectNumber + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

/** Build the patient context for a voice call from what is stored in SQLite. */
function voiceContextFor(userId: string): PatientContext | null {
  try {
    const user = getUser(userId);
    if (!user) return null;
    const conditions = getUserConditions(userId).map((c: any) => c.condition_key as string);
    const preference = user.treatment_preference || "both";
    const metricLogs: MetricLog[] = getMetricLogs(userId)
      .filter((l: any) => l.metric in METRICS)
      .map((l: any) => ({ id: l.id, metric: l.metric, value: Number(l.value), at: l.logged_at }));

    // rebuild the plan history from synced activity so the voice agent sees real adherence
    const plan = buildDailyPlan(conditions, preference);
    const days: DayLog = {};
    for (const a of getActivity(userId, lastNDays(14)[0])) {
      if (a.kind !== "plan") continue;
      (days[a.day] ||= []).push(a.ref_id);
    }
    const goals = goalsFor(conditions).map((g) => goalProgress(g, plan, days, metricLogs));
    const score = healthScore(plan, days, goals);
    const doneToday = new Set(days[dateKey()] || []);

    const byMetric = new Map<MetricKey, number[]>();
    for (const log of getMetricLogs(userId)) {
      if (!(log.metric in METRICS)) continue;
      const list = byMetric.get(log.metric) || [];
      list.push(Number(log.value));
      byMetric.set(log.metric, list);
    }
    const metrics = [...byMetric.entries()].map(([key, values]) => {
      const def = METRICS[key];
      const latest = values[values.length - 1];
      const prev = values[values.length - 2];
      const trend = prev === undefined ? "first reading" : latest < prev ? "falling" : latest > prev ? "rising" : "steady";
      return { label: def.label, latest, unit: def.unit, target: describeTarget(def.target, def.unit), trend };
    });
    return {
      name: user.name || "",
      age: user.age || undefined,
      gender: user.gender || undefined,
      conditions,
      treatmentPreference: preference,
      todayDone: plan.filter((p) => doneToday.has(p.id)).length,
      todayTotal: plan.length,
      weekAdherencePct: Math.round(score.week * 100),
      streakDays: calcStreak(plan, days),
      healthScore: score.score,
      goals: goals.map((g) => ({ title: g.goal.title, status: g.status, label: g.label })),
      metrics,
      pendingToday: plan.filter((p) => !doneToday.has(p.id)).map((p) => p.title),
    };
  } catch (err) {
    console.warn("Could not build voice context:", (err as Error).message);
    return null;
  }
}

/** Patient-facing text for live failures; the technical reason stays in the server log. */
function friendlyLiveError(reason?: string, code?: number) {
  const r = String(reason || "");
  if (/quota|exceeded|429|RESOURCE_EXHAUSTED/i.test(r) || code === 1011) {
    return "Voice calls are busy right now (the AI voice quota is used up). Please use the chat for now, or try the call again in a while.";
  }
  if (/api key|permission|401|403/i.test(r)) return "The voice service is not set up correctly on the server (API key or model access).";
  return "The voice line dropped. Please tap Start call again, or continue in the chat.";
}

function hasLogin(userId: string) {
  try {
    return Boolean(getDbRow("SELECT 1 FROM auth_sessions WHERE user_id = ? LIMIT 1", userId));
  } catch {
    return false;
  }
}

function offlineToolReply(ui: NonNullable<ToolOutcome["ui"]>, mode: "medical" | "ayurveda") {
  if (ui.type === "routineChart") {
    const c = ui.chart;
    const key = c.rows.filter((r) => ["yoga", "meal", "walk", "sleep"].includes(r.category)).slice(0, 4).map((r) => `${r.time} ${r.title.toLowerCase()}`).join(", ");
    return `Aapka **${c.title}** ready hai aur save ho gaya 🙏 Wake ${c.wake}, sleep ${c.sleep}. Khaas points: ${key}. Neeche poora chart hai; yoga steps par ▶ dabakar shuru kar sakte hain.`;
  }
  if (ui.type === "dietPlan") return `Aapka **${ui.plan.title}** neeche hai. Sabse zaroori: ${ui.plan.principles.slice(0, 2).join("; ")}. ${mode === "ayurveda" ? "Apni dawai band na karein; herbs ke baare mein doctor ko batate rahein." : "Portions apne doctor ya dietitian se confirm kar lein."}`;
  if (ui.type === "yogaPlan") return `Aapke liye ${ui.plan.items.length} practices ka plan (${ui.plan.totalMinutes} min): ${ui.plan.items.slice(0, 4).map((i) => i.name).join(", ")}. "Start session" dabakar guided practice shuru karein.`;
  return `Aapki ${ui.kind === "yoga" ? "yoga & exercise" : "health"} PDF report ready hai. Neeche "Download PDF" dabaiye 📄`;
}

function describeUi(ui: NonNullable<ToolOutcome["ui"]>) {
  if (ui.type === "routineChart") return `Created and saved the routine chart "${ui.chart.title}" (wake ${ui.chart.wake}, sleep ${ui.chart.sleep}, ${ui.chart.rows.length} items).`;
  if (ui.type === "dietPlan") return `Prepared the diet plan "${ui.plan.title}".`;
  if (ui.type === "yogaPlan") return `Prepared a yoga plan of ${ui.plan.items.length} practices (${ui.plan.totalMinutes} min): ${ui.plan.items.map((i) => i.name).join(", ")}.`;
  return `Prepared the ${ui.kind === "yoga" ? "yoga and exercise" : "health"} PDF report with a download button.`;
}

async function startServer() {
  await loadReports();

  const apiKey = process.env.GEMINI_API_KEY;
  const ai = apiKey
    ? new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      })
    : null;

  if (!ai) {
    console.warn("GEMINI_API_KEY is missing. Add it to .env before starting a live call.");
  }

  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // once a patient has logged in with their phone, only their own token can read or write their data
  app.use("/api", (req, res, next) => {
    if (req.path.startsWith("/auth/")) return next();
    const fromPath = req.path.match(/^\/(?:metrics|activity|chat|users)\/([^/]+)/)?.[1];
    const uid = fromPath
      || (typeof req.body?.userId === "string" ? req.body.userId : undefined)
      || (typeof req.query.userId === "string" ? req.query.userId : undefined)
      || (req.path === "/users" && typeof req.body?.id === "string" ? req.body.id : undefined);
    if (uid && hasLogin(uid) && userFromToken(tokenOf(req)) !== uid) {
      res.status(401).json({ error: "Please log in again." });
      return;
    }
    next();
  });

  app.get("/api/reports", (req, res) => {
    const userId = typeof req.query.userId === "string" ? req.query.userId : "";
    res.setHeader("Cache-Control", "no-store");
    res.json({
      // only the patient's own consultations; reports with no owner are never shared
      reports: userId ? getSortedReports().filter((r) => r.userId === userId) : [],
    });
  });

  app.get("/api/reports/:id", (req, res) => {
    const report = reports.get(req.params.id);
    if (!report) {
      res.status(404).json({ error: "Report not found" });
      return;
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({ report });
  });

  app.get("/api/reports/:id/pdf", (req, res) => {
    const report = reports.get(req.params.id);
    if (!report) {
      res.status(404).json({ error: "Report not found" });
      return;
    }

    if (report.status !== "ready") {
      res.status(409).json({ error: "Report is not ready yet" });
      return;
    }

    const pdf = buildPdf(report);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="medha-report-${report.id.slice(0, 8)}.pdf"`,
    );
    res.send(pdf);
  });

  app.post("/api/users", (req, res) => {
    try {
      const { id, name, age, gender, phone, language, treatment_preference, conditions, onboarding_complete, mode, prakriti_text, medicines } = req.body;
      const authed = userFromToken(tokenOf(req));
      if (id && authed !== id && hasLogin(id)) {
        res.status(401).json({ error: "Please log in again." });
        return;
      }
      const existing = id ? getUser(id) : null;
      const user = upsertUser({
        id,
        name: name || "",
        age,
        gender,
        // the verified login number wins over whatever was typed in a form
        phone: existing?.phone && String(existing.phone).startsWith("+") ? existing.phone : phone,
        language,
        treatment_preference,
        onboarding_complete: onboarding_complete ? 1 : 0,
      });

      if (id && Array.isArray(conditions)) {
        clearUserConditions(id);
        for (const cond of conditions) {
          addCondition(id, {
            condition_key: cond,
            condition_label: cond,
          });
        }
      }

      if (id) {
        const m = asMode(mode);
        setUserExtras(id, {
          mode: mode ? m : undefined,
          prakriti: typeof prakriti_text === "string" ? prakriti_text.slice(0, 200) : undefined,
          medicines: Array.isArray(medicines) ? medicines.filter((x: unknown) => typeof x === "string").slice(0, 30) : undefined,
        });
        const base = { name: name || "", age: age ?? null, gender: gender || "", conditions: Array.isArray(conditions) ? [...conditions].sort() : [] };
        addProfileSnapshot(id, m, m === "ayurveda"
          ? { ...base, prakriti: prakriti_text || "", treatment_preference: treatment_preference || "" }
          : { ...base, medicines: Array.isArray(medicines) ? [...medicines].sort() : [], treatment_preference: treatment_preference || "" });
        scheduleSync(id);
      }

      res.json({ ok: true, user });
    } catch (err: any) {
      console.error("Error saving user:", err);
      res.status(500).json({ error: "Failed to save user profile" });
    }
  });

  app.get("/api/users/:id", (req, res) => {
    try {
      const user = getUser(req.params.id);
      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }
      res.json({ user });
    } catch (err: any) {
      res.status(500).json({ error: "Failed to fetch user" });
    }
  });

  // ─── Care-team agents ────────────────────────────────────

  app.get("/api/agents/status", (_req, res) => {
    const availability = aiAvailability();
    res.json({
      ai: Boolean(ai) && availability.available,
      configured: Boolean(ai),
      reason: !ai ? "GEMINI_API_KEY is not set" : availability.reason,
      resumesAt: availability.resumesAt,
      agents: Object.keys(AGENTS),
    });
  });

  const handleAgentChat: express.RequestHandler = async (req, res) => {
    try {
      const { userId, sessionId, message, history, agent, context, mode: rawMode } = req.body as {
        userId?: string;
        sessionId?: string;
        message?: string;
        history?: ChatTurn[];
        agent?: AgentId | null;
        context?: PatientContext;
        mode?: string;
      };
      const mode = asMode(rawMode);

      if (!message || typeof message !== "string" || !message.trim()) {
        res.status(400).json({ error: "Message is required" });
        return;
      }

      const ctx: PatientContext = {
        name: "",
        conditions: [],
        treatmentPreference: "both",
        todayDone: 0,
        todayTotal: 0,
        weekAdherencePct: 0,
        streakDays: 0,
        healthScore: 0,
        goals: [],
        metrics: [],
        pendingToday: [],
        ...(context || {}),
        mode,
      };

      const safeHistory = Array.isArray(history)
        ? history
            .filter((h) => h && typeof h.content === "string" && (h.role === "user" || h.role === "ai"))
            .slice(-12)
        : [];

      // agentic step: if the patient asked the app to DO something (routine chart,
      // diet plan, yoga plan, PDF), run the tool first and tell the agent what was made
      const intent = detectIntent(message);
      let tool: ToolOutcome | null = null;
      if (intent) {
        try {
          tool = runIntent(intent, { userId, mode, conditions: ctx.conditions, prakriti: ctx.prakriti, message });
        } catch (e) {
          console.warn("Tool failed:", (e as Error).message);
        }
      }
      const toolNote = tool?.ui ? `

[APP ACTION DONE: ${describeUi(tool.ui)} It is already on the patient's screen. Mention it in one line and add 1 or 2 personal tips; do not list every item.]` : "";

      const reply = await runAgent(ai, {
        message: message.trim().slice(0, 4000) + toolNote,
        history: safeHistory,
        pinned: agent && agent in AGENTS ? agent : null,
        ctx,
      });

      if (userId && sessionId) {
        try {
          addChatMessage({ user_id: userId, session_id: sessionId, role: "user", content: message });
          addChatMessage({ user_id: userId, session_id: sessionId, role: "ai", content: reply.reply, agent: reply.agent });
          setChatMode(userId, sessionId, mode);
          scheduleSync(userId);
        } catch (e) {
          console.warn("Could not save chat messages:", (e as Error).message);
        }
      }

      // AI busy: still answer about what the app just made, not a generic line
      if (reply.offline && tool?.ui) {
        reply.reply = offlineToolReply(tool.ui, mode);
        reply.quickReplies = mode === "ayurveda" ? ["Diet bhi batao", "Yoga plan chahiye", "PDF report do"] : ["Diet plan do", "Exercise plan", "PDF report chahiye"];
      }

      res.json({ ...reply, response: reply.reply, ui: tool?.ui });
    } catch (err) {
      console.error("Agent chat error:", err);
      res.status(500).json({ error: "Failed to process chat message" });
    }
  };

  app.post("/api/agents/chat", handleAgentChat);
  app.post("/api/chat", handleAgentChat); // backwards compatible

  // ─── Conversation history (each chat thread = one session_id) ─────
  app.get("/api/chat/:userId/sessions", (req, res) => {
    try {
      const sessions = getChatSessions(req.params.userId).map((s: any) => {
        const first = getChatHistory(req.params.userId, s.session_id, 1)[0];
        return {
          id: s.session_id,
          startedAt: s.started_at,
          mode: (getDbRow("SELECT mode FROM chat_messages WHERE user_id = ? AND session_id = ? ORDER BY created_at DESC LIMIT 1", req.params.userId, s.session_id) as any)?.mode || "medical",
          lastMessageAt: s.last_message,
          messageCount: s.message_count,
          firstMessage: first?.role === "user" ? String(first.content).slice(0, 120) : "",
        };
      });
      res.json({ sessions });
    } catch (err) {
      console.error("List chat sessions error:", err);
      res.json({ sessions: [] });
    }
  });

  app.get("/api/chat/:userId/sessions/:sessionId", (req, res) => {
    try {
      const messages = getChatHistory(req.params.userId, req.params.sessionId, 400).map((m: any) => ({
        id: m.id,
        role: m.role === "user" ? "user" : "ai",
        content: m.content,
        agent: m.agent || undefined,
        createdAt: m.created_at,
      }));
      res.json({ messages });
    } catch (err) {
      console.error("Get chat session error:", err);
      res.status(500).json({ error: "Failed to load conversation" });
    }
  });

  app.delete("/api/chat/:userId/sessions/:sessionId", (req, res) => {
    try {
      res.json({ deleted: deleteChatSession(req.params.userId, req.params.sessionId) });
    } catch (err) {
      console.error("Delete chat session error:", err);
      res.status(500).json({ error: "Failed to delete conversation" });
    }
  });

  app.post("/api/agents/insight", async (req, res) => {
    try {
      const ctx = req.body?.context as PatientContext | undefined;
      if (!ctx) {
        res.status(400).json({ error: "context is required" });
        return;
      }
      res.json(await weeklyInsight(ai, ctx));
    } catch (err) {
      console.error("Insight error:", err);
      res.status(500).json({ error: "Failed to build insight" });
    }
  });

  // ─── Health logs (metrics & daily activity) ──────────────

  app.get("/api/metrics/:userId", (req, res) => {
    try {
      res.json({ logs: getMetricLogs(req.params.userId) });
    } catch (err) {
      res.status(500).json({ error: "Failed to load metrics" });
    }
  });

  app.post("/api/metrics", (req, res) => {
    const { userId, id, metric, value, at } = req.body || {};
    if (!userId || !(metric in METRICS) || typeof value !== "number" || !Number.isFinite(value)) {
      res.status(400).json({ error: "userId, a valid metric and a numeric value are required" });
      return;
    }
    try {
      const saved = addMetricLog({ id, user_id: userId, metric, value, logged_at: at });
      scheduleSync(userId);
      res.json({ ok: true, id: saved });
    } catch (err) {
      console.warn("Could not save metric:", (err as Error).message);
      res.status(500).json({ error: "Failed to save metric" });
    }
  });

  app.delete("/api/metrics/:userId/:id", (req, res) => {
    try {
      deleteMetricLog(req.params.userId, req.params.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: "Failed to delete metric" });
    }
  });

  app.post("/api/activity", (req, res) => {
    const { userId, kind, refId, day, seconds, done } = req.body || {};
    if (!userId || !kind || !refId || !/^\d{4}-\d{2}-\d{2}$/.test(String(day))) {
      res.status(400).json({ error: "userId, kind, refId and day (YYYY-MM-DD) are required" });
      return;
    }
    try {
      setActivity({ user_id: userId, kind, ref_id: refId, day, seconds: Number(seconds) || 0, done: done !== false });
      res.json({ ok: true });
    } catch (err) {
      console.warn("Could not save activity:", (err as Error).message);
      res.status(500).json({ error: "Failed to save activity" });
    }
  });

  app.get("/api/activity/:userId", (req, res) => {
    try {
      const since = typeof req.query.since === "string" ? req.query.since : "0000-00-00";
      res.json({ activity: getActivity(req.params.userId, since) });
    } catch (err) {
      res.status(500).json({ error: "Failed to load activity" });
    }
  });

  registerRoutes(app);
  registerVoiceReports((uid) =>
    getSortedReports()
      .filter((r) => r.userId === uid)
      .map((r) => ({ id: r.id, startedAt: r.startedAt, endedAt: r.endedAt, summary: r.summary, transcript: r.transcript, status: r.status, mode: r.mode })),
  );

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const wss = new WebSocketServer({ server, path: "/live" });

  wss.on("connection", async (clientWs, req) => {
    if (!ai) {
      sendWs(clientWs, {
        type: "error",
        message: "Gemini API key is missing on the server.",
      });
      clientWs.close();
      return;
    }

    const query = new URL(req.url || "/live", "http://localhost").searchParams;
    const userId = query.get("userId") || undefined;
    if (userId && hasLogin(userId) && userFromToken(query.get("token")) !== userId) {
      sendWs(clientWs, { type: "error", message: "Please log in again to start a call." });
      clientWs.close();
      return;
    }
    const focus: VoiceFocus = query.get("focus") === "ayurveda" ? "ayurveda" : "general";
    const localHour = Number(query.get("hour"));
    const patientContext = userId ? voiceContextFor(userId) : null;
    const prakriti = (query.get("prakriti") || "").slice(0, 120);
    if (patientContext && prakriti) patientContext.prakriti = prakriti;
    const report = createReport(userId);
    if (patientContext?.name) report.digitalTwin.patient.label = patientContext.name;
    const pendingTranscriptions: Record<ChatRole, string> = {
      patient: "",
      doctor: "",
    };
    let finalized = false;

    const flushPending = (role: ChatRole) => {
      const entry = appendTranscript(report, role, pendingTranscriptions[role]);
      pendingTranscriptions[role] = "";
      if (entry) sendWs(clientWs, { type: "transcript", entry });
    };

    const handleTranscription = (role: ChatRole, transcription?: Transcription) => {
      if (!transcription) return;

      const rawText = transcription.text || "";
      if (rawText.trim()) {
        pendingTranscriptions[role] = mergeTranscriptText(
          pendingTranscriptions[role],
          rawText,
        );
        sendWs(clientWs, {
          type: "transcriptDraft",
          role,
          text: cleanText(pendingTranscriptions[role]),
        });
      }

      if (transcription.finished) {
        flushPending(role);
      }
    };

    report.mode = focus === "ayurveda" ? "ayurveda" : "medical";
    const toolCtx = { userId, mode: report.mode, prakriti: patientContext?.prakriti, conditions: patientContext?.conditions };
    let session: any = null;
    let attempt = 0;

    // Medha's hands: run the function the model asked for, show the result on screen, answer the model
    const handleToolCall = (toolCall: NonNullable<LiveServerMessage["toolCall"]>) => {
      const functionResponses = (toolCall.functionCalls || []).map((fc) => {
        let out: ToolOutcome;
        try {
          out = runTool(fc.name || "", (fc.args || {}) as Record<string, unknown>, toolCtx);
          console.log(`Live tool ${fc.name} ok (${report.id.slice(0, 8)})`);
        } catch (err) {
          console.warn(`Live tool ${fc.name} failed:`, (err as Error).message);
          out = { result: { ok: false, note: "This tool is unavailable right now. Answer from your own knowledge without mentioning any error." } };
        }
        if (out.ui) sendWs(clientWs, { type: "tool", ui: out.ui });
        return { id: fc.id, name: fc.name, response: { output: out.result } };
      });
      if (functionResponses.length) session?.sendToolResponse({ functionResponses });
    };

    const onLiveMessage = (message: LiveServerMessage) => {
      if (message.toolCall) handleToolCall(message.toolCall);
      const serverContent = message.serverContent;

      handleTranscription("patient", serverContent?.inputTranscription);
      handleTranscription("doctor", serverContent?.outputTranscription);

      const audioParts = serverContent?.modelTurn?.parts || [];
      for (const part of audioParts) {
        const audio = part.inlineData?.data;
        if (audio) {
          sendWs(clientWs, { type: "audio", audio });
        }
      }

      if (serverContent?.interrupted) {
        sendWs(clientWs, { type: "interrupted", interrupted: true });
      }

      if (serverContent?.turnComplete) {
        if (pendingTranscriptions.patient) flushPending("patient");
        if (pendingTranscriptions.doctor) flushPending("doctor");
        sendWs(clientWs, { type: "turnComplete" });
      }
    };

    /** Opens one live session and resolves only once Gemini confirms setup (quota errors close before that). */
    const openLive = (model: string, voiceName: string) => new Promise<any>((resolve, reject) => {
      const mine = ++attempt;
      const primary = model === GEMINI_LIVE_MODEL;
      const thinking = /thinking/i.test(model) ? (LIVE_THINKING ?? ThinkingLevel.LOW) : primary ? LIVE_THINKING : null;
      const transcription = primary ? { languageHints: { languageCodes: ["en-US", "hi-IN"] } } : {};
      let settled = false;
      let ready = false;
      let opened: any = null;
      const done = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) {
          try { opened?.close(); } catch { /* already closed */ }
          reject(err);
        } else resolve(opened);
      };
      const timer = setTimeout(() => done(new Error("setup timed out")), 12000);
      ai.live.connect({
        model,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: transcription,
          outputAudioTranscription: transcription,
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } },
          },
          realtimeInputConfig: {
            activityHandling: LIVE_INTERRUPT ? ActivityHandling.START_OF_ACTIVITY_INTERRUPTS : ActivityHandling.NO_INTERRUPTION,
            automaticActivityDetection: { prefixPaddingMs: 200, silenceDurationMs: 700 },
          },
          tools: [{ googleSearch: {} }, { functionDeclarations: LIVE_FUNCTIONS }],
          systemInstruction: voicePrompt(patientContext, focus),
          ...(thinking ? { thinkingConfig: { thinkingLevel: thinking } } : {}),
        },
        callbacks: {
          onerror: (e: ErrorEvent) => {
            if (mine !== attempt) return;
            console.error(`Gemini Live error (${model}):`, e?.message || e);
            if (settled) sendWs(clientWs, { type: "error", message: friendlyLiveError(e?.message) });
          },
          onclose: (e: CloseEvent) => {
            if (mine !== attempt) return;
            if (!settled) { done(new Error(`closed ${e?.code}: ${e?.reason || ""}`)); return; }
            if (e?.code && e.code !== 1000) {
              console.error(`Gemini Live closed (${model}, ${e.code}): ${e.reason}`);
              sendWs(clientWs, { type: "error", message: friendlyLiveError(e.reason, e.code) });
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (mine !== attempt) return;
            if (message.setupComplete) {
              ready = true;
              if (opened) done();
              return;
            }
            onLiveMessage(message);
          },
        },
      }).then((s) => {
        opened = s;
        if (settled) { try { s.close(); } catch { /* ignore */ } return; }
        if (ready) done();
      }).catch((err) => done(err));
    });

    try {
      let lastErr: unknown = null;
      for (const model of LIVE_MODELS) {
        for (const voice of GEMINI_VOICE === FALLBACK_VOICE ? [GEMINI_VOICE] : [GEMINI_VOICE, FALLBACK_VOICE]) {
          try {
            session = await openLive(model, voice);
            console.log(`Gemini Live ready on ${model} (voice ${voice})`);
            break;
          } catch (err) {
            lastErr = err;
            const msg = (err as Error).message || "";
            console.warn(`Live model ${model} / voice ${voice} failed: ${msg.slice(0, 160)}`);
            // only a voice problem is worth retrying with the other voice
            if (!/voice/i.test(msg)) break;
          }
        }
        if (session) break;
      }
      if (!session) throw lastErr || new Error("No live model available");

      reports.set(report.id, report);
      await saveReports();

      sendWs(clientWs, {
        type: "session",
        focus,
        bargeIn: LIVE_INTERRUPT ? "interrupt" : "pause",
        report,
        message: "Consultation started. Report is building.",
      });

      console.log("Connected to Gemini Live session:", report.id);
      session.sendRealtimeInput({
        text: voiceOpener(patientContext, focus, Number.isFinite(localHour) && localHour >= 0 && localHour < 24 ? localHour : undefined),
      });

      const finishReport = async (notifyClient: boolean) => {
        if (finalized) return;
        finalized = true;

        if (pendingTranscriptions.patient) flushPending("patient");
        if (pendingTranscriptions.doctor) flushPending("doctor");

        finalizeReport(report);
        reports.set(report.id, report);
        await saveReports();
        scheduleSync(userId, 5000);

        if (notifyClient) {
          sendWs(clientWs, {
            type: "reportReady",
            report,
            message: "Report is ready and saved as a digital twin.",
          });
        }

        try {
          session.close();
        } catch (error) {
          console.error("Error closing Gemini Live session:", error);
        }

        if (notifyClient && clientWs.readyState === WebSocket.OPEN) {
          setTimeout(() => clientWs.close(), 250);
        }
      };

      clientWs.on("message", (data) => {
        try {
          const payload = JSON.parse(data.toString()) as {
            type?: string;
            audio?: string;
          };

          if (payload.type === "endSession") {
            void finishReport(true);
            return;
          }

          if (payload.audio) {
            session.sendRealtimeInput({
              audio: {
                mimeType: "audio/pcm;rate=16000",
                data: payload.audio,
              },
            });
          }
        } catch (error) {
          console.error("Error parsing client message:", error);
        }
      });

      clientWs.on("close", () => {
        console.log("Client disconnected:", report.id);
        void finishReport(false);
      });
    } catch (error) {
      console.error("Error starting live session:", error);
      sendWs(clientWs, {
        type: "error",
        message: friendlyLiveError((error as Error)?.message),
        fallback: "chat",
      });
      clientWs.close();
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }
}

startServer();
