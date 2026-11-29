import { useEffect, useState } from 'react';
import { Activity, CalendarClock, ChevronLeft, CloudUpload, Database, Download, FileText, HeartPulse, Loader2, Mic } from 'lucide-react';
import type { Page } from '../App';
import { authGet, authPost, authedUrl, type Mode } from '../lib/auth';
import { RoutineChartCard } from '../components/ToolCards';
import type { ToolUi } from '../lib/store';
import ReportView, { type ReportTwin } from '../experiment/ReportView';

type Chart = Extract<ToolUi, { type: 'routineChart' }>['chart'];
interface SyncStatus { configured: boolean; last: { status: string; detail: string; rows: number; created_at: string } | null }

function PdfReports({ mode }: { mode: Mode }) {
  const items = [
    { kind: 'health', Icon: HeartPulse, title: 'Health report', sub: 'Charts of every reading, trends, adherence, goals, routine and diet plan' },
    { kind: 'yoga', Icon: Activity, title: 'Yoga & exercise report', sub: 'Asanas with steps, benefits and cautions, weekly schedule, practice charts' },
  ];
  return (
    <div className="flex flex-col gap-2.5">
      {items.map(({ kind, Icon, title, sub }) => (
        <a key={kind} className="card tap pdf-tile" href={authedUrl(`/api/report-pdf/${kind}?mode=${mode}`)} download style={{ textDecoration: 'none', color: 'inherit' }}>
          <span className="tool-icon"><Icon size={18} /></span>
          <div className="flex-1 min-w-0">
            <div style={{ fontSize: 14.5, fontWeight: 800 }}>{title} <small style={{ color: 'var(--color-muted)' }}>· {mode === 'ayurveda' ? 'Ayurveda' : 'Medical'}</small></div>
            <div style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>{sub}</div>
          </div>
          <Download size={18} color="var(--color-primary)" />
        </a>
      ))}
    </div>
  );
}

function Routines({ mode, onPlay }: { mode: Mode; onPlay: (ids: string[]) => void }) {
  const [charts, setCharts] = useState<Chart[] | null>(null);
  const [wake, setWake] = useState(mode === 'ayurveda' ? '05:45' : '06:30');
  const [sleep, setSleep] = useState('22:30');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setCharts(null);
    authGet<{ charts: Chart[] }>(`/api/routine-charts?mode=${mode}`).then(d => setCharts(d?.charts || []));
  }, [mode]);
  const create = async () => {
    setBusy(true);
    const d = await authPost<{ chart: Chart }>('/api/routine-charts', { mode, wake, sleep });
    if (d?.chart) setCharts(prev => [d.chart, ...(prev || [])]);
    setBusy(false);
  };
  return (
    <>
      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontSize: 14.5, fontWeight: 800 }}>Make my {mode === 'ayurveda' ? 'dinacharya' : 'daily routine'}</div>
        <div className="flex gap-2 mt-2 items-end">
          <div className="field flex-1" style={{ margin: 0 }}><label htmlFor="r-wake">Wake up</label><input id="r-wake" className="input" type="time" value={wake} onChange={e => setWake(e.target.value)} /></div>
          <div className="field flex-1" style={{ margin: 0 }}><label htmlFor="r-sleep">Sleep</label><input id="r-sleep" className="input" type="time" value={sleep} onChange={e => setSleep(e.target.value)} /></div>
          <button className="btn btn-primary btn-sm" style={{ minHeight: 46 }} onClick={create} disabled={busy}>{busy ? <Loader2 size={16} className="spin" /> : <><CalendarClock size={16} /> Create</>}</button>
        </div>
      </div>
      {charts === null ? null : charts.length === 0
        ? <p style={{ fontSize: 13, color: 'var(--color-muted)', fontWeight: 600 }}>No routine yet. Create one above, or ask Medha "mera routine chart bana do" in chat or on a call.</p>
        : <RoutineChartCard key={charts[0].id} chart={charts[0]} onPlay={onPlay} />}
      {charts && charts.length > 1 && (
        <p style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 700, margin: '6px 2px 0' }}>
          {charts.length - 1} earlier routine{charts.length > 2 ? 's' : ''} saved in your history.
        </p>
      )}
    </>
  );
}

function DataSync() {
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const load = () => authGet<SyncStatus>('/api/sync/status').then(setStatus);
  useEffect(() => { load(); }, []);
  const sync = async () => {
    setBusy(true); setMsg('');
    const r = await authPost<{ ok: boolean; rows?: number; reason?: string }>('/api/sync', {});
    setMsg(r?.ok ? `Synced ${r.rows} clean records.` : r?.reason || 'Sync failed.');
    setBusy(false);
    load();
  };
  return (
    <div className="card" style={{ padding: 14 }}>
      <div className="flex items-center gap-2">
        <span className="tool-icon"><Database size={18} /></span>
        <div className="flex-1 min-w-0">
          <div style={{ fontSize: 14.5, fontWeight: 800 }}>Clinical record</div>
          <div style={{ fontSize: 12.5, color: 'var(--color-muted)', fontWeight: 600 }}>
            {!status ? 'Checking…' : !status.configured ? 'Cloud sync is not connected yet. Your data is cleaned and kept safely on this server.'
              : status.last ? `Last sync ${status.last.status} · ${new Date(status.last.created_at.replace(' ', 'T') + 'Z').toLocaleString()}` : 'Not synced yet'}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {status?.configured && <button className="btn btn-primary btn-sm" onClick={sync} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <CloudUpload size={15} />} Sync now</button>}
        <a className="btn btn-ghost btn-sm" href={authedUrl('/api/data/clean')} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>View cleaned data (JSON)</a>
      </div>
      {msg && <div style={{ fontSize: 12.5, fontWeight: 700, marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

interface Report {
  id: string;
  title: string;
  status: 'active' | 'ready';
  startedAt: string;
  summary: string;
  mode?: Mode;
  transcript?: unknown[];
  digitalTwin?: ReportTwin;
}

export default function Reports({ userId, mode, onNavigate, onPlay }: { userId: string; mode: Mode; onNavigate: (p: Page) => void; onPlay: (ids: string[]) => void }) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/reports?userId=${encodeURIComponent(userId)}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        const list = ((d.reports || []) as Report[])
          .filter(r => (r.mode === 'ayurveda' ? 'ayurveda' : 'medical') === mode)
          .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
        setReports(list);
        if (list[0]) setOpen(list[0].id);
      })
      .catch(() => setReports([]));
  }, [userId, mode]);

  return (
    <div className="page">
      <div className="topbar" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => onNavigate('profile')} aria-label="Back"><ChevronLeft size={20} /></button>
        <div className="flex-1">
          <h1 className="page-title">Reports</h1>
          <p className="page-sub hi">रिपोर्ट, रूटीन और रिकॉर्ड</p>
        </div>
      </div>

      <div className="profile-section-label" style={{ marginTop: 0 }}>PDF reports · पीडीएफ</div>
      <PdfReports mode={mode} />

      <div className="profile-section-label">Routine chart · दिनचर्या</div>
      <Routines mode={mode} onPlay={onPlay} />

      <div className="profile-section-label">Your data · डेटा</div>
      <DataSync />

      <div className="profile-section-label">Consultations · परामर्श</div>

      {reports === null ? (
        <div className="card text-center" style={{ padding: 30 }}><Loader2 className="spin mx-auto" color="var(--color-primary)" /></div>
      ) : reports.length === 0 ? (
        <div className="card text-center" style={{ padding: 28 }}>
          <FileText size={40} color="var(--color-muted)" className="mx-auto" />
          <div className="font-display" style={{ fontSize: 18, fontWeight: 800, marginTop: 8 }}>No reports yet</div>
          <p style={{ fontSize: 13.5, color: 'var(--color-muted)', fontWeight: 600, margin: '4px 0 14px' }}>A report is created automatically after each voice consultation.</p>
          <button className="btn btn-primary" onClick={() => onNavigate('voice')}><Mic size={17} /> Start a voice consult</button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 stagger">
          {reports.map(r => {
            const isOpen = open === r.id;
            const twin = r.digitalTwin;
            return (
              <div key={r.id} className="card tap" onClick={() => setOpen(isOpen ? null : r.id)} style={{ cursor: 'pointer', borderColor: isOpen ? 'var(--color-primary-100)' : undefined }}>
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    <div style={{ fontSize: 14.5, fontWeight: 800 }} className="truncate">{r.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 700 }}>
                      {new Date(r.startedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {r.transcript?.length || 0} turns
                    </div>
                  </div>
                  <span className={`status ${r.status === 'ready' ? 'status-achieved' : 'status-attention'}`}>{r.status === 'ready' ? '✓ Ready' : '⏳ Building'}</span>
                </div>
                <p style={{ fontSize: 13, color: 'var(--color-ink-2)', fontWeight: 600, margin: '8px 0 0' }}>{r.summary}</p>
                {isOpen && twin && (
                  <div style={{ animation: 'pageIn .3s var(--ease-out) both' }}>
                    {/* A/B test: Flagsmith picks plain or Explained for this patient. */}
                    <ReportView reportId={r.id} twin={twin} turns={r.transcript?.length || 0} />
                  </div>
                )}
                {r.status === 'ready' && (
                  <a href={`/api/reports/${r.id}/pdf`} download className="btn btn-sm btn-primary mt-3" onClick={e => e.stopPropagation()} style={{ textDecoration: 'none' }}>
                    <Download size={15} /> Download PDF
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
