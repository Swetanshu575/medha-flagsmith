import { promises as fs } from 'node:fs';
import path from 'node:path';
import { config } from './config';
import type { ConsultationReport } from '../shared/types';

// JSON-file store: fine for a single-machine scaffold. Swap for a real database before launch.
const file = path.join(config.dataDir, 'reports.json');
const reports = new Map<string, ConsultationReport>();

export async function loadStore() {
  try {
    const list = JSON.parse(await fs.readFile(file, 'utf8')) as ConsultationReport[];
    if (Array.isArray(list)) for (const r of list) if (r?.id) reports.set(r.id, r);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not load reports:', e);
  }
}

export function allReports() {
  return [...reports.values()].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

export function getReport(id: string) {
  return reports.get(id);
}

export async function putReport(report: ConsultationReport) {
  reports.set(report.id, report);
  await fs.mkdir(config.dataDir, { recursive: true });
  await fs.writeFile(file, JSON.stringify(allReports(), null, 2), 'utf8');
}
