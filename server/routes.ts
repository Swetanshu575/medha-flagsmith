// ─── New API routes: login, mode, routine charts, plans, PDFs, Supabase sync ──
import type express from 'express';
import { getUser } from '../src/lib/database.ts';
import { logout, normalizePhone, otpProvider, requestOtp, requireUser, tokenOf, verifyOtp } from './auth.ts';
import { addProfileSnapshot, asMode, getProfileHistory, lastSync, listRoutineCharts, saveRoutineChart, setUserExtras } from './db.ts';
import { buildDietPlan } from './diet.ts';
import { healthReportPdf, yogaReportPdf } from './pdfReports.ts';
import { cleanedFor, scheduleSync, supabaseConfigured, syncUser } from './supabase.ts';
import { buildRoutineChart, buildYogaPlan, loadProfile } from './tools.ts';

export function registerRoutes(app: express.Express) {
  // ─── auth ──────────────────────────────────────────────
  app.get('/api/auth/config', (_req, res) => {
    res.json({ provider: otpProvider(), supabase: supabaseConfigured() });
  });

  app.post('/api/auth/otp/request', async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    if (!phone) { res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' }); return; }
    try {
      const r = await requestOtp(phone);
      if (!r.ok) { res.status(r.status).json({ error: r.error }); return; }
      res.json({ ok: true, phone, provider: r.provider, devCode: (r as any).devCode });
    } catch (err) {
      console.error('OTP request error:', err);
      res.status(500).json({ error: 'Could not send the code right now.' });
    }
  });

  app.post('/api/auth/otp/verify', async (req, res) => {
    const phone = normalizePhone(req.body?.phone);
    const code = String(req.body?.code || '').replace(/\D/g, '');
    if (!phone || code.length !== 6) { res.status(400).json({ error: 'Enter the 6-digit code.' }); return; }
    try {
      const r = await verifyOtp(phone, code);
      if (!r.ok) { res.status(401).json({ error: r.error }); return; }
      res.json({ ok: true, token: r.token, isNew: r.isNew, user: publicUser(r.user.id) });
    } catch (err) {
      console.error('OTP verify error:', err);
      res.status(500).json({ error: 'Could not verify the code right now.' });
    }
  });

  app.get('/api/auth/me', requireUser, (_req, res) => {
    res.json({ user: publicUser(res.locals.userId) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = tokenOf(req);
    if (token) logout(token);
    res.json({ ok: true });
  });

  // ─── mode + profile history ────────────────────────────
  app.post('/api/profile/extras', requireUser, (req, res) => {
    const userId = res.locals.userId as string;
    const { mode, prakriti, medicines, snapshot } = req.body || {};
    setUserExtras(userId, {
      mode: mode ? asMode(mode) : undefined,
      prakriti: typeof prakriti === 'string' ? prakriti.slice(0, 200) : undefined,
      medicines: Array.isArray(medicines) ? medicines.filter((m: unknown) => typeof m === 'string').slice(0, 30) : undefined,
    });
    if (snapshot && typeof snapshot === 'object') addProfileSnapshot(userId, asMode(mode), snapshot);
    scheduleSync(userId);
    res.json({ ok: true });
  });

  app.get('/api/profile/history', requireUser, (req, res) => {
    const mode = req.query.mode ? asMode(req.query.mode) : undefined;
    res.json({ history: getProfileHistory(res.locals.userId, mode) });
  });

  // ─── routine charts, diet & yoga plans ─────────────────
  app.get('/api/routine-charts', requireUser, (req, res) => {
    res.json({ charts: listRoutineCharts(res.locals.userId, req.query.mode ? asMode(req.query.mode) : undefined) });
  });

  app.post('/api/routine-charts', requireUser, (req, res) => {
    const userId = res.locals.userId as string;
    const p = loadProfile(userId);
    if (!p) { res.status(404).json({ error: 'Profile not found' }); return; }
    const mode = asMode(req.body?.mode ?? p.mode);
    const chart = buildRoutineChart({
      userId, mode, conditions: p.conditions, prakriti: p.prakriti, medicines: p.medicines,
      focus: req.body?.focus, wake: req.body?.wake, sleep: req.body?.sleep, vegetarian: req.body?.vegetarian === true,
    });
    saveRoutineChart(userId, mode, 'app', chart);
    scheduleSync(userId);
    res.json({ chart });
  });

  app.get('/api/diet-plan', requireUser, (req, res) => {
    const p = loadProfile(res.locals.userId);
    if (!p) { res.status(404).json({ error: 'Profile not found' }); return; }
    res.json({ plan: buildDietPlan({ mode: asMode(req.query.mode ?? p.mode), conditions: p.conditions, prakriti: p.prakriti, vegetarian: req.query.veg === '1' }) });
  });

  app.get('/api/yoga-plan', requireUser, (req, res) => {
    const p = loadProfile(res.locals.userId);
    if (!p) { res.status(404).json({ error: 'Profile not found' }); return; }
    res.json({ plan: buildYogaPlan(p.conditions, Number(req.query.minutes) || 30) });
  });

  // ─── PDF reports (token in ?token= so a plain link can download) ─────
  app.get('/api/report-pdf/:kind', requireUser, async (req, res) => {
    const userId = res.locals.userId as string;
    const mode = asMode(req.query.mode ?? loadProfile(userId)?.mode);
    try {
      const pdf = req.params.kind === 'yoga' ? await yogaReportPdf(userId, mode) : await healthReportPdf(userId, mode);
      if (!pdf) { res.status(404).json({ error: 'Profile not found' }); return; }
      const name = req.params.kind === 'yoga' ? 'yoga-exercise-report' : 'health-report';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${req.query.inline ? 'inline' : 'attachment'}; filename="medha-${name}-${new Date().toISOString().slice(0, 10)}.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdf);
    } catch (err) {
      console.error('PDF build error:', err);
      res.status(500).json({ error: 'Could not build the PDF' });
    }
  });

  // ─── clean data preview + Supabase sync ────────────────
  app.get('/api/data/clean', requireUser, (_req, res) => {
    const data = cleanedFor(res.locals.userId);
    if (!data) { res.status(404).json({ error: 'Profile not found' }); return; }
    res.json(data);
  });

  app.post('/api/sync', requireUser, async (_req, res) => {
    res.json(await syncUser(res.locals.userId));
  });

  app.get('/api/sync/status', requireUser, (_req, res) => {
    res.json({ configured: supabaseConfigured(), last: lastSync(res.locals.userId) || null });
  });
}

function publicUser(userId: string) {
  const u = getUser(userId);
  const p = loadProfile(userId);
  if (!u || !p) return null;
  return { ...p, phone: u.phone, language: u.language, onboarding_complete: Boolean(u.onboarding_complete) };
}
