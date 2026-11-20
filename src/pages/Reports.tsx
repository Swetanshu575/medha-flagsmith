import { useEffect, useState } from 'react';
import { ChevronLeft, Download, FileText, Loader2, Mic } from 'lucide-react';
import type { Page } from '../App';

interface Report {
  id: string;
  title: string;
  status: 'active' | 'ready';
  startedAt: string;
  summary: string;
  transcript?: unknown[];
  digitalTwin?: { clinicalSnapshot?: { chiefConcerns?: string[]; riskSignals?: string[] }; carePlan?: string[] };
}

export default function Reports({ userId, onNavigate }: { userId: string; onNavigate: (p: Page) => void }) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/reports?userId=${encodeURIComponent(userId)}`, { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        const list = ((d.reports || []) as Report[]).sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
        setReports(list);
        if (list[0]) setOpen(list[0].id);
      })
      .catch(() => setReports([]));
  }, [userId]);

  return (
    <div className="page">
      <div className="topbar" style={{ paddingTop: 8 }}>
        <button className="icon-btn" onClick={() => onNavigate('profile')} aria-label="Back"><ChevronLeft size={20} /></button>
        <div className="flex-1">
          <h1 className="page-title">Reports</h1>
          <p className="page-sub hi">परामर्श रिपोर्ट</p>
        </div>
      </div>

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
                  <div style={{ marginTop: 10, animation: 'pageIn .3s var(--ease-out) both' }}>
                    {[
                      { label: 'Concerns', items: twin.clinicalSnapshot?.chiefConcerns },
                      { label: 'Risk signals', items: twin.clinicalSnapshot?.riskSignals },
                      { label: 'Care plan', items: twin.carePlan },
                    ].map(s => s.items?.length ? (
                      <div key={s.label} className="mt-2">
                        <div style={{ fontSize: 11.5, fontWeight: 800, color: 'var(--color-muted)', letterSpacing: '0.05em' }}>{s.label.toUpperCase()}</div>
                        {s.items.slice(0, 4).map((it, i) => <div key={i} style={{ fontSize: 13, fontWeight: 600 }}>• {it}</div>)}
                      </div>
                    ) : null)}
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
