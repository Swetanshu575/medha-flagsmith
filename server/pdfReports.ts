// ─── Designed PDF reports: health analytics + yoga & exercise ──────────
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { METRICS, buildDailyPlan, dateKey, describeTarget, goalProgress, goalsFor, healthScore, lastNDays, streak, type DayLog, type MetricKey, type MetricLog } from '../src/lib/carePlan.ts';
import { getActivity, getMetricLogs } from '../src/lib/database.ts';
import { EXERCISE_MAP, CATEGORY_META } from '../src/lib/exercises.ts';
import { buildDietPlan, label, type Mode } from './diet.ts';
import { listRoutineCharts } from './db.ts';
import { cleanedFor } from './supabase.ts';
import { buildRoutineChart, buildYogaPlan, loadProfile, type RoutineChart } from './tools.ts';

type Doc = PDFKit.PDFDocument;

const C = {
  ink: '#1D2433', muted: '#667085', line: '#E4E7EC', soft: '#F5F7FA',
  brand: '#1F8A70', brandSoft: '#E2F4EE', ayur: '#C26A1B', ayurSoft: '#FFF0E2',
  good: '#1F8A70', warn: '#C98A12', bad: '#C53D3D', blue: '#3F7FD6', violet: '#7A5FC2',
};
const SERIES = ['#3F7FD6', '#E07A2E', '#1F8A70', '#7A5FC2', '#C53D3D', '#6B7F2A'];
const M = 44; // page margin
const W = 595.28 - M * 2; // A4 content width

/** Helvetica covers WinAnsi only: drop emoji / Devanagari, normalise symbols. */
const t = (s: unknown) => String(s ?? '')
  .replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/→/g, '->').replace(/×/g, 'x').replace(/·/g, '-')
  .replace(/[^\x20-\x7E -ÿ–—‘’“”•…\n]/g, '')
  .replace(/[ \t]{2,}/g, ' ').trim();

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

class Report {
  doc: Doc;
  accent: string;
  accentSoft: string;
  constructor(private title: string, private subtitle: string, mode: Mode) {
    this.doc = new PDFDocument({ size: 'A4', margins: { top: M, bottom: M + 10, left: M, right: M }, bufferPages: true, info: { Title: title, Author: 'Medha' } });
    this.accent = mode === 'ayurveda' ? C.ayur : C.brand;
    this.accentSoft = mode === 'ayurveda' ? C.ayurSoft : C.brandSoft;
  }
  get y() { return this.doc.y; }
  ensure(h: number) { if (this.doc.y + h > this.doc.page.height - M - 24) { this.doc.addPage(); this.doc.y = M; } }

  cover(lines: [string, string][], badge: string) {
    const d = this.doc;
    d.rect(0, 0, d.page.width, 128).fill(this.accent);
    d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(24).text(t(this.title), M, 34, { width: W - 120 });
    d.font('Helvetica').fontSize(11).fillOpacity(0.9).text(t(this.subtitle), M, 66, { width: W - 120 }).fillOpacity(1);
    d.roundedRect(M + W - 112, 36, 112, 26, 13).fill('#FFFFFF');
    d.fillColor(this.accent).font('Helvetica-Bold').fontSize(10).text(t(badge), M + W - 112, 44, { width: 112, align: 'center' });
    // patient strip
    d.roundedRect(M, 104, W, 58, 10).fill('#FFFFFF').lineWidth(1).strokeColor(C.line).roundedRect(M, 104, W, 58, 10).stroke();
    const colW = W / lines.length;
    lines.forEach(([k, v], i) => {
      d.fillColor(C.muted).font('Helvetica').fontSize(8.5).text(t(k).toUpperCase(), M + 14 + i * colW, 116, { width: colW - 18 });
      d.fillColor(C.ink).font('Helvetica-Bold').fontSize(11).text(t(v) || '-', M + 14 + i * colW, 130, { width: colW - 18, ellipsis: true, height: 26 });
    });
    d.y = 182;
  }

  section(title: string, note?: string) {
    this.ensure(60);
    const d = this.doc;
    d.moveDown(0.6);
    const y = d.y;
    d.rect(M, y + 2, 4, 16).fill(this.accent);
    d.fillColor(C.ink).font('Helvetica-Bold').fontSize(14).text(t(title), M + 12, y, { width: W - 12 });
    if (note) d.fillColor(C.muted).font('Helvetica').fontSize(9).text(t(note), M + 12, d.y + 1, { width: W - 12 });
    d.y += 8;
  }

  para(text: string, opts: { size?: number; color?: string; bold?: boolean } = {}) {
    const d = this.doc;
    d.font(opts.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(opts.size ?? 10).fillColor(opts.color ?? C.ink);
    this.ensure(d.heightOfString(t(text), { width: W }) + 4);
    d.text(t(text), M, d.y, { width: W, lineGap: 2 });
    d.y += 4;
  }

  bullets(items: string[], color = this.accent) {
    const d = this.doc;
    for (const it of items) {
      d.font('Helvetica').fontSize(10);
      const h = d.heightOfString(t(it), { width: W - 16 });
      this.ensure(h + 4);
      const y = d.y;
      d.circle(M + 4, y + 5.5, 2.2).fill(color);
      d.fillColor(C.ink).text(t(it), M + 14, y, { width: W - 16, lineGap: 1.5 });
      d.y += 3;
    }
  }

  tiles(items: { label: string; value: string; sub?: string; color?: string }[]) {
    this.ensure(78);
    const d = this.doc;
    const gap = 10;
    const w = (W - gap * (items.length - 1)) / items.length;
    const y = d.y;
    items.forEach((it, i) => {
      const x = M + i * (w + gap);
      d.roundedRect(x, y, w, 66, 10).fill(C.soft);
      d.rect(x, y + 12, 3, 42).fill(it.color ?? this.accent);
      d.fillColor(C.muted).font('Helvetica').fontSize(8).text(t(it.label).toUpperCase(), x + 12, y + 10, { width: w - 18, lineBreak: false, ellipsis: true, height: 11 });
      d.fillColor(C.ink).font('Helvetica-Bold').fontSize(20).text(t(it.value), x + 12, y + 24, { width: w - 18 });
      if (it.sub) d.fillColor(C.muted).font('Helvetica').fontSize(8).text(t(it.sub), x + 12, y + 50, { width: w - 18, ellipsis: true, height: 12 });
    });
    d.y = y + 78;
  }

  table(cols: { h: string; w: number; align?: 'left' | 'right' | 'center' }[], rows: (string | { text: string; color?: string; bold?: boolean })[][]) {
    const d = this.doc;
    const total = cols.reduce((s, c) => s + c.w, 0);
    const widths = cols.map(c => (c.w / total) * W);
    const header = () => {
      this.ensure(26);
      const y = d.y;
      d.rect(M, y, W, 20).fill(this.accentSoft);
      let x = M;
      cols.forEach((c, i) => { d.fillColor(C.ink).font('Helvetica-Bold').fontSize(8.5).text(t(c.h), x + 6, y + 6, { width: widths[i] - 12, align: c.align }); x += widths[i]; });
      d.y = y + 20;
    };
    header();
    rows.forEach((r, ri) => {
      d.font('Helvetica').fontSize(9);
      const h = Math.max(18, ...r.map((cell, i) => d.heightOfString(t(typeof cell === 'string' ? cell : cell.text), { width: widths[i] - 12 }) + 9));
      if (d.y + h > d.page.height - M - 24) { d.addPage(); d.y = M; header(); }
      const y = d.y;
      if (ri % 2 === 1) d.rect(M, y, W, h).fill(C.soft);
      let x = M;
      r.forEach((cell, i) => {
        const c = typeof cell === 'string' ? { text: cell } : cell;
        d.fillColor(c.color ?? C.ink).font(c.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).text(t(c.text), x + 6, y + 5, { width: widths[i] - 12, align: cols[i].align });
        x += widths[i];
      });
      d.moveTo(M, y + h).lineTo(M + W, y + h).lineWidth(0.5).strokeColor(C.line).stroke();
      d.y = y + h;
    });
    d.y += 6;
  }

  /** Line chart with an optional healthy band. */
  lineChart(x: number, y: number, w: number, h: number, title: string, pts: { at: string; v: number }[], opts: { unit: string; band?: { min?: number; max?: number }; color?: string }) {
    const d = this.doc;
    d.roundedRect(x, y, w, h, 10).lineWidth(0.8).strokeColor(C.line).stroke();
    d.fillColor(C.ink).font('Helvetica-Bold').fontSize(10).text(t(title), x + 12, y + 10, { width: w - 24 });
    const last = pts[pts.length - 1];
    d.fillColor(C.muted).font('Helvetica').fontSize(8).text(t(`latest ${last.v} ${opts.unit} - ${pts.length} readings`), x + 12, y + 24, { width: w - 24 });
    const px = x + 34, py = y + 42, pw = w - 48, ph = h - 64;
    const vals = pts.map(p => p.v);
    let lo = Math.min(...vals, opts.band?.min ?? Infinity), hi = Math.max(...vals, opts.band?.max ?? -Infinity);
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.12; lo -= pad; hi += pad;
    const ty = (v: number) => py + ph - ((v - lo) / (hi - lo)) * ph;
    const t0 = Date.parse(pts[0].at), t1 = Date.parse(last.at);
    const tx = (iso: string, i: number) => px + (t1 > t0 ? ((Date.parse(iso) - t0) / (t1 - t0)) : i / Math.max(1, pts.length - 1)) * pw;
    if (opts.band && (opts.band.min !== undefined || opts.band.max !== undefined)) {
      const top = ty(Math.min(hi, opts.band.max ?? hi)), bot = ty(Math.max(lo, opts.band.min ?? lo));
      d.rect(px, top, pw, Math.max(0, bot - top)).fillOpacity(0.12).fill(C.good).fillOpacity(1);
    }
    for (let i = 0; i <= 3; i++) {
      const v = lo + ((hi - lo) * i) / 3;
      const yy = ty(v);
      d.moveTo(px, yy).lineTo(px + pw, yy).lineWidth(0.4).strokeColor(C.line).stroke();
      d.fillColor(C.muted).fontSize(7).text(String(Math.round(v * 10) / 10), x + 4, yy - 3, { width: 26, align: 'right' });
    }
    const color = opts.color ?? C.blue;
    pts.forEach((p, i) => { const X = tx(p.at, i), Y = ty(p.v); if (i === 0) d.moveTo(X, Y); else d.lineTo(X, Y); });
    d.lineWidth(1.8).strokeColor(color).stroke();
    pts.forEach((p, i) => {
      const out = (opts.band?.max !== undefined && p.v > opts.band.max) || (opts.band?.min !== undefined && p.v < opts.band.min);
      d.circle(tx(p.at, i), ty(p.v), 2.6).fill(out ? C.bad : color);
    });
    d.fillColor(C.muted).fontSize(7).text(t(fmtDate(pts[0].at)), px, py + ph + 6, { width: 80 });
    d.text(t(fmtDate(last.at)), px + pw - 80, py + ph + 6, { width: 80, align: 'right' });
  }

  /** Vertical bars, one per label. */
  barChart(title: string, data: { label: string; value: number }[], opts: { unit: string; color?: string; target?: number; height?: number }) {
    const h = opts.height ?? 170;
    this.ensure(h + 10);
    const d = this.doc;
    const x = M, y = d.y, w = W;
    d.roundedRect(x, y, w, h, 10).lineWidth(0.8).strokeColor(C.line).stroke();
    d.fillColor(C.ink).font('Helvetica-Bold').fontSize(10).text(t(title), x + 12, y + 10, { width: w - 24 });
    const px = x + 34, py = y + 32, pw = w - 48, ph = h - 58;
    const max = Math.max(1, opts.target ?? 0, ...data.map(b => b.value));
    for (let i = 0; i <= 2; i++) {
      const v = (max * i) / 2, yy = py + ph - (v / max) * ph;
      d.moveTo(px, yy).lineTo(px + pw, yy).lineWidth(0.4).strokeColor(C.line).stroke();
      d.fillColor(C.muted).font('Helvetica').fontSize(7).text(String(Math.round(v)), x + 4, yy - 3, { width: 26, align: 'right' });
    }
    const slot = pw / data.length, bw = Math.min(26, slot * 0.62);
    data.forEach((b, i) => {
      const bh = (b.value / max) * ph;
      const bx = px + i * slot + (slot - bw) / 2;
      if (bh > 0) d.roundedRect(bx, py + ph - bh, bw, bh, Math.min(3, bw / 2)).fill(opts.color ?? this.accent);
      if (b.value > 0 && data.length <= 16) d.fillColor(C.ink).fontSize(7).text(String(Math.round(b.value)), bx - 4, py + ph - bh - 10, { width: bw + 8, align: 'center' });
      if (data.length <= 16 || i % 3 === 0) d.fillColor(C.muted).fontSize(6.5).text(t(b.label), px + i * slot - 4, py + ph + 5, { width: slot + 8, align: 'center' });
    });
    if (opts.target) {
      const yy = py + ph - (opts.target / max) * ph;
      d.moveTo(px, yy).lineTo(px + pw, yy).dash(3, { space: 3 }).lineWidth(1).strokeColor(C.warn).stroke().undash();
      d.fillColor(C.warn).fontSize(7).text(t(`target ${opts.target} ${opts.unit}`), px + pw - 90, yy - 10, { width: 90, align: 'right' });
    }
    d.y = y + h + 10;
  }

  /** Horizontal progress bars (goals, categories). */
  hbars(items: { label: string; value: number; max: number; text: string; color?: string }[]) {
    const d = this.doc;
    for (const it of items) {
      const bx = M + W * 0.44, bw = W * 0.38, tw = W - (bx + bw + 8 - M);
      d.font('Helvetica').fontSize(8.5);
      const rowH = Math.max(20, d.heightOfString(t(it.text), { width: tw }) + 8);
      this.ensure(rowH + 6);
      const y = d.y;
      d.fillColor(C.ink).font('Helvetica').fontSize(9.5).text(t(it.label), M, y, { width: W * 0.42, ellipsis: true, height: 13 });
      d.roundedRect(bx, y + 2, bw, 9, 4.5).fill(C.soft);
      const f = Math.max(0, Math.min(1, it.max ? it.value / it.max : 0));
      if (f > 0) d.roundedRect(bx, y + 2, Math.max(9, bw * f), 9, 4.5).fill(it.color ?? this.accent);
      d.fillColor(C.muted).fontSize(8.5).text(t(it.text), bx + bw + 8, y + 1, { width: tw });
      d.y = y + rowH;
    }
    d.y += 4;
  }

  callout(text: string, color = C.warn) {
    const d = this.doc;
    d.font('Helvetica').fontSize(9.5);
    const h = d.heightOfString(t(text), { width: W - 28 }) + 18;
    this.ensure(h + 6);
    const y = d.y;
    d.roundedRect(M, y, W, h, 8).fillOpacity(0.1).fill(color).fillOpacity(1);
    d.rect(M, y, 3, h).fill(color);
    d.fillColor(C.ink).text(t(text), M + 14, y + 9, { width: W - 28, lineGap: 1.5 });
    d.y = y + h + 8;
  }

  finish(): Promise<Buffer> {
    const d = this.doc;
    const range = d.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      d.switchToPage(i);
      d.page.margins.bottom = 0; // footer lives inside the bottom margin
      const fy = d.page.height - M + 6;
      d.moveTo(M, fy - 6).lineTo(M + W, fy - 6).lineWidth(0.5).strokeColor(C.line).stroke();
      d.fillColor(C.muted).font('Helvetica').fontSize(7.5)
        .text('Medha - for information and self-care support only. Not a diagnosis or prescription. Always follow your doctor\'s advice.', M, fy, { width: W - 60, lineBreak: false })
        .text(`Page ${i - range.start + 1} of ${range.count}`, M + W - 60, fy, { width: 60, align: 'right', lineBreak: false });
    }
    return new Promise(resolve => {
      const chunks: Buffer[] = [];
      d.on('data', c => chunks.push(c));
      d.on('end', () => resolve(Buffer.concat(chunks)));
      d.end();
    });
  }
}

// ─── shared data ─────────────────────────────────────────
function gather(userId: string, mode: Mode) {
  const profile = loadProfile(userId);
  if (!profile) return null;
  const logs: MetricLog[] = getMetricLogs(userId, 5000)
    .filter((l: any) => l.metric in METRICS)
    .map((l: any) => ({ id: l.id, metric: l.metric, value: Number(l.value), at: l.logged_at }));
  const since = lastNDays(30)[0];
  const activity = getActivity(userId, since);
  const plan = buildDailyPlan(profile.conditions, profile.treatmentPreference);
  const days: DayLog = {};
  for (const a of activity) if (a.kind === 'plan') (days[a.day] ||= []).push(a.ref_id);
  const goals = goalsFor(profile.conditions).map(g => goalProgress(g, plan, days, logs));
  const score = healthScore(plan, days, goals);
  const clean = cleanedFor(userId);
  const chart: RoutineChart = listRoutineCharts(userId, mode, 1)[0]
    || buildRoutineChart({ userId, mode, conditions: profile.conditions, prakriti: profile.prakriti, medicines: profile.medicines });
  return { profile, logs, activity, plan, days, goals, score, streakDays: streak(plan, days), clean, chart };
}

const maskPhone = (p?: string | null) => (p ? `${p.slice(0, 3)} ***** ${p.slice(-4)}` : '-');

// ─── health report ───────────────────────────────────────
export async function healthReportPdf(userId: string, mode: Mode): Promise<Buffer | null> {
  const g = gather(userId, mode);
  if (!g) return null;
  const { profile, logs, activity, plan, days, goals, score, clean, chart } = g;
  const r = new Report('Health Report', `Personal health analytics - generated ${fmtDate(new Date().toISOString())}`, mode);
  r.cover([
    ['Patient', clean?.patient.full_name || profile.name || 'Patient'],
    ['Age / sex', [profile.age, profile.gender].filter(Boolean).join(' / ') || '-'],
    ['Phone', maskPhone(clean?.patient.phone_e164)],
    [mode === 'ayurveda' ? 'Prakriti' : 'Care track', mode === 'ayurveda' ? (profile.prakriti?.split('(')[0] || 'Not assessed') : profile.treatmentPreference],
  ], mode === 'ayurveda' ? 'AYURVEDA MODE' : 'MEDICAL MODE');

  const last14 = lastNDays(14);
  const exMin = new Map<string, number>();
  activity.filter((a: any) => a.kind === 'exercise').forEach((a: any) => exMin.set(a.day, (exMin.get(a.day) || 0) + Math.round((a.seconds || 0) / 60)));
  r.tiles([
    { label: 'Health score', value: `${score.score}`, sub: 'out of 100', color: score.score >= 70 ? C.good : score.score >= 40 ? C.warn : C.bad },
    { label: 'Adherence 7d', value: `${Math.round(score.week * 100)}%`, sub: 'daily plan done' },
    { label: 'Streak', value: `${g.streakDays} d`, sub: 'days in a row' },
    { label: 'Readings', value: `${logs.length}`, sub: `${new Set(logs.map(l => l.metric)).size} markers tracked`, color: C.blue },
    { label: 'Exercise (30 d)', value: `${clean?.snapshot.exercise_minutes_30d ?? 0}`, sub: 'minutes', color: C.violet },
  ]);

  r.section('Problem list', 'Self-reported conditions with ICD-10 codes for your doctor');
  if (clean?.conditions.length) r.table([{ h: 'Condition', w: 3 }, { h: 'ICD-10', w: 1.2 }, { h: 'Description', w: 6 }], clean.conditions.map(c => [c.label, c.icd10_code || '-', c.icd10_text || '-']));
  else r.para('No conditions saved yet. Add them in your profile.', { color: C.muted });

  r.section('Vital signs and lab markers', 'Latest value, target band, range and weekly trend');
  const metricKeys = [...new Set(logs.map(l => l.metric))] as MetricKey[];
  if (metricKeys.length) {
    r.table(
      [{ h: 'Marker', w: 2.6 }, { h: 'Latest', w: 1.6, align: 'right' }, { h: 'Target', w: 1.8 }, { h: 'Min / avg / max', w: 2.4 }, { h: 'Trend / wk', w: 1.6 }, { h: 'Status', w: 1.5 }],
      metricKeys.map(k => {
        const def = METRICS[k];
        const s = logs.filter(l => l.metric === k).sort((a, b) => a.at.localeCompare(b.at));
        const vals = s.map(x => x.value);
        const last = vals[vals.length - 1];
        const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
        const tr = clean?.snapshot.trends[k];
        const obs = clean?.observations.filter(o => o.metric === k).slice(-1)[0];
        const flag = obs?.flag ?? 'normal';
        return [
          { text: def.label, bold: true },
          `${last} ${def.unit}`,
          describeTarget(def.target, def.unit),
          `${Math.min(...vals)} / ${Math.round(avg * 10) / 10} / ${Math.max(...vals)}`,
          tr ? { text: `${tr.per_week > 0 ? '+' : ''}${Math.round(tr.per_week * 10) / 10} (${tr.direction})`, color: tr.direction === 'improving' ? C.good : tr.direction === 'worsening' ? C.bad : C.muted } : '-',
          { text: flag === 'critical' ? 'See doctor' : flag === 'abnormal' ? 'Off target' : 'In target', color: flag === 'critical' ? C.bad : flag === 'abnormal' ? C.warn : C.good, bold: true },
        ];
      }),
    );
    const charted = metricKeys.filter(k => logs.filter(l => l.metric === k).length >= 2);
    if (charted.length) {
      r.section('Trends over time', 'Green band = healthy target. Red dots = readings outside the target.');
      const cw = (W - 12) / 2, ch = 170;
      for (let i = 0; i < charted.length; i += 2) {
        r.ensure(ch + 12);
        const y = r.y;
        charted.slice(i, i + 2).forEach((k, j) => {
          const def = METRICS[k];
          const pts = logs.filter(l => l.metric === k).sort((a, b) => a.at.localeCompare(b.at)).slice(-60).map(l => ({ at: l.at, v: l.value }));
          r.lineChart(M + j * (cw + 12), y, cw, ch, `${def.label} (${def.unit})`, pts, { unit: def.unit, band: def.target, color: SERIES[(i + j) % SERIES.length] });
        });
        r.doc.y = y + ch + 12;
      }
    }
  } else {
    r.para('No readings logged yet. Log fasting sugar, weight or blood pressure in the app to see charts here.', { color: C.muted });
  }

  r.section('Daily plan adherence', 'Plan items completed per day, last 14 days');
  r.barChart('Plan items completed', last14.map(d => ({ label: d.slice(5).replace('-', '/'), value: (days[d] || []).length })), { unit: 'items', target: plan.length });
  r.barChart('Exercise minutes', last14.map(d => ({ label: d.slice(5).replace('-', '/'), value: exMin.get(d) || 0 })), { unit: 'min', color: C.violet, target: 30, height: 150 });

  if (goals.length) {
    r.section('Goals');
    r.hbars(goals.map(gl => ({ label: gl.goal.title, value: gl.progress, max: 1, text: gl.label, color: gl.status === 'achieved' || gl.status === 'on_track' ? C.good : gl.status === 'not_started' ? C.muted : C.warn })));
  }

  if (clean && (clean.snapshot.risk_flags.length || clean.snapshot.recurring_symptoms.length)) {
    r.section('Clinical attention');
    clean.snapshot.risk_flags.forEach(f => r.callout(f, C.bad));
    if (clean.snapshot.recurring_symptoms.length) {
      r.para('Symptoms you mentioned most often:', { bold: true });
      r.hbars(clean.snapshot.recurring_symptoms.map(s => ({ label: s.symptom, value: s.times, max: clean.snapshot.recurring_symptoms[0].times, text: `${s.times}x`, color: C.warn })));
    }
  }

  const encs = (clean?.encounters || []).filter(e => e.care_mode === mode).slice(-6).reverse();
  if (encs.length) {
    r.section('Recent consultations', `${mode === 'ayurveda' ? 'Ayurveda' : 'Medical'} mode chats and voice calls`);
    r.table([{ h: 'Date', w: 1.6 }, { h: 'Type', w: 1 }, { h: 'Concern', w: 5 }, { h: 'Triage', w: 1.6 }],
      encs.map(e => [e.started_at ? fmtDate(e.started_at) : '-', e.channel, e.chief_complaint || '-', { text: e.triage.replace('_', ' '), color: e.triage === 'doctor_today' ? C.bad : e.triage === 'next_checkup' ? C.warn : C.good }]));
  }

  r.section(chart.title, `Wake ${chart.wake} - sleep ${chart.sleep}`);
  r.table([{ h: 'Time', w: 1 }, { h: 'Activity', w: 3 }, { h: 'Details', w: 6 }], chart.rows.map(row => [{ text: row.time, bold: true }, row.title, row.detail]));

  const diet = buildDietPlan({ mode, conditions: profile.conditions, prakriti: profile.prakriti });
  r.section(diet.title, mode === 'ayurveda' ? 'Ayurvedic dietitian (ahara) guidance' : 'Clinical dietitian guidance');
  r.bullets(diet.principles);
  r.table([{ h: 'Time', w: 1 }, { h: 'Meal', w: 2.4 }, { h: 'Options', w: 7 }], diet.meals.map(m => [m.time, { text: m.meal, bold: true }, m.options.join(' / ')]));
  r.para('Favour', { bold: true, color: C.good }); r.bullets(diet.favour, C.good);
  r.para('Limit', { bold: true, color: C.bad }); r.bullets(diet.limit, C.bad);
  r.para(mode === 'ayurveda' ? 'Tastes and dosha balance' : 'Targets', { bold: true }); r.bullets(diet.targets, C.blue);
  diet.notes.forEach(n => r.callout(n));

  r.callout('Bring this report to your next doctor visit. Seek urgent care for chest pain, fainting, breathlessness, confusion, or blood sugar above 300 or below 70 mg/dL with symptoms.', C.bad);
  return r.finish();
}

// ─── yoga & exercise report ──────────────────────────────
const ASANA_DIR = path.join(process.cwd(), 'public', 'asanas');
function asanaImage(id: string) {
  for (const ext of ['png', 'jpg', 'jpeg']) {
    const p = path.join(ASANA_DIR, `${id}.${ext}`);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function yogaReportPdf(userId: string, mode: Mode): Promise<Buffer | null> {
  const g = gather(userId, mode);
  if (!g) return null;
  const { profile, activity, chart, clean } = g;
  const plan = buildYogaPlan(profile.conditions, 35);
  const r = new Report('Yoga & Exercise Report', `Your asana, pranayama and movement plan - ${fmtDate(new Date().toISOString())}`, mode);
  r.cover([
    ['Patient', clean?.patient.full_name || profile.name || 'Patient'],
    ['Focus', profile.conditions.slice(0, 3).map(label).join(', ') || 'General fitness'],
    ['Daily time', `${plan.totalMinutes} min`],
    ['Mode', mode === 'ayurveda' ? 'Ayurveda & yoga' : 'Medical exercise'],
  ], mode === 'ayurveda' ? 'AYURVEDA MODE' : 'MEDICAL MODE');

  const ex = activity.filter((a: any) => a.kind === 'exercise');
  const last30 = lastNDays(30);
  const perDay = new Map<string, number>();
  const perEx = new Map<string, { count: number; min: number }>();
  const perCat = new Map<string, number>();
  for (const a of ex) {
    const m = Math.max(1, Math.round((a.seconds || 0) / 60));
    perDay.set(a.day, (perDay.get(a.day) || 0) + m);
    const e = perEx.get(a.ref_id) || { count: 0, min: 0 };
    perEx.set(a.ref_id, { count: e.count + 1, min: e.min + m });
    const cat = EXERCISE_MAP[a.ref_id]?.category;
    if (cat) perCat.set(cat, (perCat.get(cat) || 0) + m);
  }
  const totalMin = [...perDay.values()].reduce((s, v) => s + v, 0);
  const activeDays = perDay.size;
  const top = [...perEx.entries()].sort((a, b) => b[1].count - a[1].count)[0];
  r.tiles([
    { label: 'Sessions (30 d)', value: `${ex.length}`, sub: 'exercises completed' },
    { label: 'Minutes (30 d)', value: `${totalMin}`, sub: `${Math.round(totalMin / 4.3)} min / week`, color: C.violet },
    { label: 'Active days', value: `${activeDays}`, sub: 'of the last 30', color: C.blue },
    { label: 'Favourite', value: top ? `${top[1].count}x` : '-', sub: top ? EXERCISE_MAP[top[0]]?.name : 'start today' },
  ]);

  r.section('Practice over the last 30 days');
  r.barChart('Minutes practised per day', last30.map(d => ({ label: d.slice(8), value: perDay.get(d) || 0 })), { unit: 'min', target: 30, color: C.violet });
  if (perCat.size) {
    r.para('Time by type', { bold: true });
    const maxCat = Math.max(...perCat.values());
    r.hbars([...perCat.entries()].sort((a, b) => b[1] - a[1]).map(([cat, m]) => ({ label: CATEGORY_META[cat as keyof typeof CATEGORY_META].label, value: m, max: maxCat, text: `${m} min`, color: CATEGORY_META[cat as keyof typeof CATEGORY_META].color })));
  }
  if (perEx.size) {
    r.table([{ h: 'Exercise', w: 4 }, { h: 'Times', w: 1, align: 'right' }, { h: 'Minutes', w: 1.2, align: 'right' }],
      [...perEx.entries()].sort((a, b) => b[1].min - a[1].min).slice(0, 10).map(([id, v]) => [EXERCISE_MAP[id]?.name || id, String(v.count), String(v.min)]));
  }

  r.section('Your weekly schedule');
  r.table([{ h: 'Day', w: 1 }, { h: 'Plan', w: 8 }], chart.weekly.map(w => [{ text: w.day, bold: true }, w.plan]));
  r.para('Aim for at least 150 minutes of moderate activity a week plus 2 days of muscle strengthening (WHO guidance), adjusted to what your body allows.', { color: C.muted, size: 9 });

  r.section('Prescribed practice', `${plan.items.length} practices, about ${plan.totalMinutes} minutes a day`);
  for (const [i, it] of plan.items.entries()) {
    const d = r.doc;
    const img = asanaImage(it.id);
    d.font('Helvetica').fontSize(9.5);
    const stepsH = it.steps.reduce((s, st) => s + d.heightOfString(t(st), { width: W - (img ? 150 : 30) }) + 3, 0);
    r.ensure(Math.min(420, 90 + stepsH));
    const y = d.y;
    const catColor = Object.values(CATEGORY_META).find(c => c.label === it.category)?.color || r.accent;
    d.roundedRect(M, y, W, 24, 6).fill(C.soft);
    d.fillColor(catColor).font('Helvetica-Bold').fontSize(11).text(`${i + 1}. ${t(it.name)}${it.sanskrit ? ` (${t(it.sanskrit)})` : ''}`, M + 10, y + 7, { width: W - 160 });
    d.fillColor(C.muted).font('Helvetica').fontSize(8.5).text(t(`${it.category} - ${it.level} - ${it.minutes} min${it.reps ? ` - ${it.reps} rounds` : ''}`), M + W - 170, y + 8, { width: 160, align: 'right' });
    d.y = y + 32;
    const textW = img ? W - 140 : W;
    const top0 = d.y;
    if (img) { try { d.image(img, M + W - 128, top0, { fit: [128, 128], align: 'center' }); } catch { /* bad image file */ } }
    d.fillColor(C.ink).font('Helvetica-Bold').fontSize(9.5).text('Why this helps you: ', M, d.y, { continued: true, width: textW }).font('Helvetica').text(t(it.why));
    d.y += 3;
    it.steps.forEach((st, si) => {
      const sy = d.y;
      d.circle(M + 7, sy + 6, 6.5).fill(catColor);
      d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5).text(String(si + 1), M + 1, sy + 3, { width: 12, align: 'center' });
      d.fillColor(C.ink).font('Helvetica').fontSize(9.5).text(t(st), M + 20, sy, { width: textW - 20 });
      d.y += 3;
    });
    if (img) d.y = Math.max(d.y, top0 + 134);
    r.callout(`Caution: ${it.caution}`);
  }

  r.section('Safety rules');
  r.bullets([
    'Practise on an empty stomach or 2 to 3 hours after a meal (gentle walking after meals is fine).',
    'Breathe through the nose; never hold the breath in a strain.',
    'Stop if you feel chest pain, dizziness, numbness or sharp joint pain.',
    profile.conditions.includes('diabetes') ? 'With diabetes: check sugar before exercise if you take insulin or sulfonylureas, and keep a glucose source nearby.' : 'Drink water before and after practice.',
    'Inversions and deep forward bends are not advised in uncontrolled high blood pressure, glaucoma, recent surgery or pregnancy without a teacher.',
  ]);
  return r.finish();
}

export { dateKey };
