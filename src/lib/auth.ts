// ─── Client login state (phone + OTP) ──────────────────────────────────
const TOKEN_KEY = 'medha_token';

export type Mode = 'medical' | 'ayurveda';

export interface ServerUser {
  id: string;
  name: string;
  age?: number;
  gender?: string;
  phone: string;
  language?: string;
  mode: Mode;
  conditions: string[];
  prakriti?: string;
  medicines: string[];
  treatmentPreference: string;
  onboarding_complete: boolean;
}

export function getToken(): string {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}

export function setToken(token: string) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* private mode */ }
}

export function clearToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
}

export function authHeaders(): Record<string, string> {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** Link that downloads a PDF without needing fetch (token rides in the query). */
export function authedUrl(path: string) {
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}token=${encodeURIComponent(getToken())}`;
}

async function json<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Something went wrong. Please try again.');
  return data as T;
}

export async function requestOtp(phone: string) {
  return json<{ ok: true; phone: string; provider: 'dev' | 'supabase'; devCode?: string }>(
    await fetch('/api/auth/otp/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) }),
  );
}

export async function verifyOtp(phone: string, code: string) {
  return json<{ ok: true; token: string; isNew: boolean; user: ServerUser }>(
    await fetch('/api/auth/otp/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, code }) }),
  );
}

/** null = logged out; undefined = could not check (offline), keep the session. */
export async function fetchMe(): Promise<ServerUser | null | undefined> {
  if (!getToken()) return null;
  const res = await fetch('/api/auth/me', { headers: authHeaders() }).catch(() => null);
  if (!res) return undefined;
  if (res.status === 401) { clearToken(); return null; }
  return res.ok ? ((await res.json()).user as ServerUser) : undefined;
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() }).catch(() => {});
  clearToken();
}

export async function authGet<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(path, { headers: authHeaders(), cache: 'no-store' });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function authPost<T>(path: string, body: unknown): Promise<T | null> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify(body) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

/** Adds the login token to every same-origin /api call, so older screens need no changes. */
export function installAuthFetch() {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const token = getToken();
    const sameOrigin = url.startsWith('/') || url.startsWith(window.location.origin);
    if (!token || !sameOrigin || !/\/api\//.test(url)) return original(input, init);
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return original(input, { ...init, headers });
  };
}
