import type { Profile } from '../../shared/types';

const PROFILE = 'medha.profile';
const LAST_REPORT = 'medha.lastReport';
const LOG = 'medha.log.';
const CHECKIN = 'medha.checkin';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
const write = (key: string, value: unknown) => localStorage.setItem(key, JSON.stringify(value));

export const loadProfile = () => read<Profile | null>(PROFILE, null);
export const saveProfile = (p: Profile) => write(PROFILE, p);
export const loadLastReport = () => read<string | null>(LAST_REPORT, null);
export const saveLastReport = (id: string) => write(LAST_REPORT, id);

export interface DayLog {
  water: number;
  feeling?: 'better' | 'same' | 'worse';
  bowel?: 'normal' | 'not-normal';
  note?: string;
}
export const todayKey = () => new Date().toISOString().slice(0, 10);
export const loadLog = (date: string) => read<DayLog>(LOG + date, { water: 0 });
export const saveLog = (date: string, log: DayLog) => write(LOG + date, log);
export const loadCheckinTime = () => read<string>(CHECKIN, '09:00');
export const saveCheckinTime = (t: string) => write(CHECKIN, t);
