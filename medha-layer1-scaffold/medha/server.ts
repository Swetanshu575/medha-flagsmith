import { randomUUID } from 'node:crypto';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Modality, type LiveServerMessage, type Transcription } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { config, hasKey, KEY_MISSING_MESSAGE } from './server/config';
import { allReports, getReport, loadStore, putReport } from './server/store';
import { buildSystemPrompt } from './server/prompts';
import { evaluateEscalation } from './server/escalation';
import { generatePlan } from './server/plan';
import { buildPdf } from './server/pdf';
import type { ChatRole, ConsultationReport, Language, Profile, TranscriptEntry } from './shared/types';

const nowIso = () => new Date().toISOString();
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

function mergeText(existing: string, incoming: string) {
  const a = clean(existing);
  const b = clean(incoming);
  if (!a) return b;
  if (!b) return a;
  if (b.toLowerCase().startsWith(a.toLowerCase())) return b;
  if (a.toLowerCase().endsWith(b.toLowerCase())) return a;
  return `${a} ${b}`;
}

function send(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}

function parseProfile(params: URLSearchParams): Profile {
  const language = params.get('language');
  const age = Math.round(Number(params.get('age')));
  return {
    name: clean(params.get('name') || 'Friend').slice(0, 60) || 'Friend',
    age: Number.isFinite(age) && age > 0 && age < 121 ? age : 40,
    language: (['hinglish', 'english', 'hindi'] as Language[]).includes(language as Language)
      ? (language as Language)
      : 'hinglish',
  };
}

function newReport(profile: Profile, condition: string): ConsultationReport {
  return {
    id: randomUUID(),
    title: `${condition} consultation`,
    status: 'active',
    startedAt: nowIso(),
    profile,
    condition,
    summary: 'Consultation in progress.',
    transcript: [],
    escalation: { level: 'none', reasons: [] },
  };
}

function appendTranscript(report: ConsultationReport, role: ChatRole, text: string): TranscriptEntry | null {
  const cleaned = clean(text);
  if (!cleaned) return null;
  const entry: TranscriptEntry = { id: randomUUID(), role, text: cleaned, createdAt: nowIso(), final: true };
  report.transcript.push(entry);
  return entry;
}

function summarize(report: ConsultationReport) {
  const said = report.transcript.filter((t) => t.role === 'patient').map((t) => t.text).join(' ');
  if (!said) return `${report.profile.name} started a consultation about ${report.condition}, but no conversation was captured.`;
  const snippet = said.length > 400 ? `${said.slice(0, 400)}...` : said;
  return `${report.profile.name} consulted about ${report.condition}. In their words: ${snippet}`;
}

function finalizeReport(report: ConsultationReport) {
  if (report.status === 'ready') return;
  report.status = 'ready';
  report.endedAt = nowIso();
  report.summary = summarize(report);
  report.escalation = evaluateEscalation(report);
}

async function startServer() {
  await loadStore();

  const ai = hasKey() ? new GoogleGenAI({ apiKey: config.geminiApiKey }) : null;
  if (!ai) console.warn(`\n[Medha] ${KEY_MISSING_MESSAGE}\n`);

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, geminiConfigured: !!ai }));

  app.get('/api/reports', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ reports: allReports() });
  });

  app.get('/api/reports/:id', (req, res) => {
    const report = getReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ report });
  });

  // Ends a consultation without needing the live connection (used after a dropped call).
  app.post('/api/reports/:id/finish', async (req, res) => {
    const report = getReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    finalizeReport(report);
    await putReport(report);
    res.json({ report });
  });

  app.post('/api/reports/:id/plan', async (req, res) => {
    const report = getReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    report.escalation = evaluateEscalation(report);
    if (report.plan && req.query.refresh !== '1') return res.json({ report });
    if (!ai) return res.status(503).json({ error: KEY_MISSING_MESSAGE });
    if (report.transcript.length === 0) {
      return res.status(409).json({ error: 'No conversation was captured yet, so there is nothing to build a plan from.' });
    }
    try {
      report.plan = await generatePlan(ai, report);
      await putReport(report);
      res.json({ report });
    } catch (error) {
      console.error('Plan generation failed:', error);
      res.status(502).json({ error: 'Could not build the plan right now. Please try again in a moment.' });
    }
  });

  app.get('/api/reports/:id/pdf', async (req, res) => {
    const report = getReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Report not found.' });
    const pdf = await buildPdf(report);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="medha-report-${report.id.slice(0, 8)}.pdf"`);
    res.send(pdf);
  });

  // TODO (Layer 1, thin slice): agentic appointment booking for urgent cases.
  app.post('/api/appointments', (_req, res) =>
    res.status(501).json({ error: 'Appointment booking is not built yet. See README, "Next steps".' }),
  );

  const server = app.listen(config.port, '0.0.0.0', () =>
    console.log(`Medha running on http://localhost:${config.port}`),
  );

  const wss = new WebSocketServer({ server, path: '/live' });

  wss.on('connection', async (clientWs, req) => {
    if (!ai) {
      send(clientWs, { type: 'error', message: KEY_MISSING_MESSAGE });
      clientWs.close();
      return;
    }

    const params = new URL(req.url || '', 'http://localhost').searchParams;
    const profile = parseProfile(params);
    const condition = clean(params.get('condition') || 'General health').slice(0, 120);
    const resumeId = params.get('resume');
    const existing = resumeId ? getReport(resumeId) : undefined;
    const resumed = !!existing && existing.status === 'active';
    const report = resumed ? existing! : newReport(profile, condition);
    const prior = resumed
      ? report.transcript.map((t) => `${t.role === 'patient' ? 'Patient' : 'Medha'}: ${t.text}`).join('\n').slice(-3000)
      : undefined;

    const pending: Record<ChatRole, string> = { patient: '', doctor: '' };
    let finalized = false;

    const flush = (role: ChatRole) => {
      const entry = appendTranscript(report, role, pending[role]);
      pending[role] = '';
      if (entry) send(clientWs, { type: 'transcript', entry });
    };

    const onTranscription = (role: ChatRole, t?: Transcription) => {
      if (!t) return;
      const next = clean(t.text || '');
      if (next) {
        pending[role] = mergeText(pending[role], next);
        send(clientWs, { type: 'transcriptDraft', role, text: pending[role] });
      }
      if (t.finished) flush(role);
    };

    const codes = profile.language === 'english' ? ['en-US'] : ['en-US', 'hi-IN'];

    try {
      const session = await ai.live.connect({
        model: config.liveModel,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: { languageHints: { languageCodes: codes } },
          outputAudioTranscription: { languageHints: { languageCodes: codes } },
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: config.voiceName } } },
          systemInstruction: buildSystemPrompt(profile, condition, prior),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const sc = message.serverContent;
            onTranscription('patient', sc?.inputTranscription);
            onTranscription('doctor', sc?.outputTranscription);

            for (const part of sc?.modelTurn?.parts || []) {
              const audio = part.inlineData?.data;
              if (audio) send(clientWs, { type: 'audio', audio });
            }
            if (sc?.interrupted) send(clientWs, { type: 'interrupted', interrupted: true });
            if (sc?.turnComplete) {
              if (pending.patient) flush('patient');
              if (pending.doctor) flush('doctor');
              void putReport(report);
            }
          },
          onerror: (e) => console.error('Gemini Live error:', e),
        },
      });

      await putReport(report);
      send(clientWs, { type: 'session', report });
      session.sendRealtimeInput({
        text: resumed ? 'The call was interrupted. Please continue the consultation.' : 'Hello! Please greet me and begin.',
      });

      const endSession = async () => {
        if (finalized) return;
        finalized = true;
        if (pending.patient) flush('patient');
        if (pending.doctor) flush('doctor');
        finalizeReport(report);
        await putReport(report);
        send(clientWs, { type: 'reportReady', report });
        try { session.close(); } catch { /* already closed */ }
        setTimeout(() => clientWs.close(), 250);
      };

      clientWs.on('message', (data) => {
        try {
          const payload = JSON.parse(data.toString()) as { type?: string; audio?: string; text?: string };
          if (payload.type === 'endSession') return void endSession();
          if (payload.type === 'text' && payload.text) {
            const entry = appendTranscript(report, 'patient', payload.text);
            if (entry) send(clientWs, { type: 'transcript', entry });
            session.sendRealtimeInput({ text: payload.text });
            return;
          }
          if (payload.audio) {
            session.sendRealtimeInput({ audio: { mimeType: 'audio/pcm;rate=16000', data: payload.audio } });
          }
        } catch (error) {
          console.error('Bad client message:', error);
        }
      });

      // A dropped connection does NOT end the consultation: the patient can resume it.
      clientWs.on('close', () => {
        if (!finalized) {
          if (pending.patient) flush('patient');
          if (pending.doctor) flush('doctor');
          void putReport(report);
          try { session.close(); } catch { /* already closed */ }
        }
      });
    } catch (error) {
      console.error('Could not start live session:', error);
      send(clientWs, { type: 'error', message: 'Could not start the voice session. Check the API key and model access.' });
      clientWs.close();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const dist = path.join(process.cwd(), 'dist');
    app.use(express.static(dist));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
}

startServer();
