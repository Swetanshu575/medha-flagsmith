// Flagsmith wiring for the report_style experiment.
// Flagsmith stays outside the app: we only ask "which style for this patient?"
// and report two clicks back. If Flagsmith is unreachable, the app shows the plain report.
import flagsmith from '@flagsmith/flagsmith';
import { FLAG_REPORT_STYLE, STYLE_EXPLAINED, STYLE_PLAIN, type ReportStyle } from './constants';

const ID_KEY = 'medai_patient_id';

// 1. Identity: one stable ID per browser, used for the exposure AND the events.
export function getPatientId(): string {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id) {
      id = `pt_${crypto.randomUUID()}`;
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return 'pt_anonymous';
  }
}

// 2 + 3. Init once, then identify before any flag read.
let ready: Promise<boolean> | null = null;
function ensureReady(): Promise<boolean> {
  if (ready) return ready;
  const environmentID = import.meta.env.VITE_FLAGSMITH_ENVIRONMENT_ID as string | undefined;
  if (!environmentID) {
    console.warn('[experiment] VITE_FLAGSMITH_ENVIRONMENT_ID missing: showing the plain report.');
    ready = Promise.resolve(false);
    return ready;
  }
  ready = (async () => {
    try {
      await flagsmith.init({ environmentID, enableEvents: true });
      await flagsmith.identify(getPatientId());
      // 6. Flush buffered events when the tab closes or goes to the background.
      window.addEventListener('pagehide', () => { void flagsmith.flushEvents(); });
      return true;
    } catch (err) {
      console.warn('[experiment] Flagsmith init failed: showing the plain report.', err);
      return false;
    }
  })();
  return ready;
}

// 4. Exposure. Call this only when a report is actually shown.
// getExperimentFlag records the "$flag_exposure" event for this patient.
export async function getReportStyle(): Promise<ReportStyle> {
  if (!(await ensureReady())) return STYLE_PLAIN;
  const flag = flagsmith.getExperimentFlag(FLAG_REPORT_STYLE);
  return flag?.value === STYLE_EXPLAINED ? STYLE_EXPLAINED : STYLE_PLAIN;
}

// 5. Events: at most once per patient per report (key = event + report id).
const sent = new Set<string>();
export async function track(event: string, reportId: string, flushNow = false): Promise<void> {
  const key = `${event}:${reportId}`;
  if (sent.has(key)) return;
  sent.add(key);
  if (!(await ensureReady())) return;
  flagsmith.trackEvent(event);
  if (flushNow) await flagsmith.flushEvents();
}
