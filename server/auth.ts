// ─── Phone number + OTP login ──────────────────────────────────────────
// Provider "supabase": Supabase Auth sends the SMS (needs an SMS provider such
// as Twilio/MessageBird/Vonage enabled in the Supabase dashboard).
// Provider "dev": the server makes the code and prints it in the console, so
// the app works on your laptop before SMS is set up. Never use dev in production.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type express from 'express';
import { createUserWithPhone, db, findUserByPhone } from './db.ts';

const OTP_TTL_MS = 5 * 60_000;
const RESEND_COOLDOWN_MS = 30_000;
const WINDOW_MS = 15 * 60_000;
const MAX_SENDS_PER_WINDOW = 5;
const MAX_ATTEMPTS = 5;
const SESSION_DAYS = 30;
const SECRET = process.env.OTP_SECRET || process.env.GEMINI_API_KEY || 'medha-dev-secret';

export function otpProvider(): 'supabase' | 'dev' {
  const forced = (process.env.OTP_PROVIDER || '').toLowerCase();
  if (forced === 'dev') return 'dev';
  return process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY ? 'supabase' : 'dev';
}

/** Indian numbers by default: "98765 43210" → "+919876543210". */
export function normalizePhone(raw: unknown, defaultCc = process.env.DEFAULT_COUNTRY_CODE || '91'): string | null {
  if (typeof raw !== 'string') return null;
  const plus = raw.trim().startsWith('+');
  let digits = raw.replace(/\D/g, '');
  if (!plus) {
    if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');
    if (digits.length === 10) digits = defaultCc + digits;
  }
  if (digits.length < 8 || digits.length > 15) return null;
  if (digits.startsWith('91') && digits.length === 12 && !/^91[6-9]/.test(digits)) return null; // Indian mobiles start 6-9
  return `+${digits}`;
}

const hash = (s: string) => createHash('sha256').update(`${SECRET}:${s}`).digest('hex');
const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function supabaseAuth(pathname: string, body: unknown) {
  const res = await fetch(`${process.env.SUPABASE_URL!.replace(/\/$/, '')}/auth/v1/${pathname}`, {
    method: 'POST',
    headers: { apikey: process.env.SUPABASE_ANON_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data: data as any };
}

export async function requestOtp(phone: string) {
  const d = db();
  const now = Date.now();
  const row = d.prepare('SELECT * FROM otp_codes WHERE phone = ?').get(phone) as any;
  if (row) {
    const lastSentAt = row.expires_at - OTP_TTL_MS;
    if (now - lastSentAt < RESEND_COOLDOWN_MS) {
      return { ok: false as const, status: 429, error: `Please wait ${Math.ceil((RESEND_COOLDOWN_MS - (now - lastSentAt)) / 1000)} seconds before asking for a new code.` };
    }
    if (now - row.window_start < WINDOW_MS && row.sent_count >= MAX_SENDS_PER_WINDOW) {
      return { ok: false as const, status: 429, error: 'Too many codes requested. Try again in 15 minutes.' };
    }
  }
  const windowStart = row && now - row.window_start < WINDOW_MS ? row.window_start : now;
  const sentCount = row && now - row.window_start < WINDOW_MS ? row.sent_count + 1 : 1;
  const provider = otpProvider();

  if (provider === 'supabase') {
    const r = await supabaseAuth('otp', { phone, create_user: true });
    if (!r.ok) {
      console.error(`Supabase OTP request failed (${r.status}):`, r.data?.msg || r.data?.error_description || r.data?.message);
      return { ok: false as const, status: 502, error: 'Could not send the SMS code. Check the Supabase SMS provider settings.' };
    }
    d.prepare('INSERT OR REPLACE INTO otp_codes (phone, code_hash, expires_at, attempts, sent_count, window_start) VALUES (?, ?, ?, 0, ?, ?)')
      .run(phone, 'supabase', now + OTP_TTL_MS, sentCount, windowStart);
    return { ok: true as const, provider };
  }

  const code = String(randomInt(100000, 1000000));
  d.prepare('INSERT OR REPLACE INTO otp_codes (phone, code_hash, expires_at, attempts, sent_count, window_start) VALUES (?, ?, ?, 0, ?, ?)')
    .run(phone, hash(`${phone}:${code}`), now + OTP_TTL_MS, sentCount, windowStart);
  console.log(`\n[dev OTP] ${phone.slice(0, -4).replace(/\d/g, '•')}${phone.slice(-4)} → ${code} (valid 5 min)\n`);
  // opt-in only: showing the code in the app is handy on a laptop and unsafe anywhere else
  const showInApp = process.env.NODE_ENV !== 'production' && process.env.OTP_DEV_SHOW === 'true';
  return { ok: true as const, provider, devCode: showInApp ? code : undefined };
}

export async function verifyOtp(phone: string, code: string) {
  const d = db();
  const row = d.prepare('SELECT * FROM otp_codes WHERE phone = ?').get(phone) as any;
  if (!row) return { ok: false as const, error: 'Please request a code first.' };
  if (Date.now() > row.expires_at) return { ok: false as const, error: 'This code has expired. Request a new one.' };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false as const, error: 'Too many wrong tries. Request a new code.' };
  d.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE phone = ?').run(phone);

  let authUid: string | undefined;
  if (row.code_hash === 'supabase') {
    const r = await supabaseAuth('verify', { type: 'sms', phone, token: code });
    if (!r.ok) return { ok: false as const, error: 'That code is not right. Please check the SMS and try again.' };
    authUid = r.data?.user?.id;
  } else if (!sameHash(row.code_hash, hash(`${phone}:${code}`))) {
    return { ok: false as const, error: 'That code is not right. Please try again.' };
  }

  d.prepare('DELETE FROM otp_codes WHERE phone = ?').run(phone);
  let user = findUserByPhone(phone);
  const isNew = !user;
  if (!user) user = createUserWithPhone(phone);
  if (authUid) {
    const cols = d.prepare('PRAGMA table_info(users)').all() as { name: string }[];
    if (!cols.some(c => c.name === 'auth_uid')) d.exec("ALTER TABLE users ADD COLUMN auth_uid TEXT DEFAULT ''");
    d.prepare('UPDATE users SET auth_uid = ? WHERE id = ?').run(authUid, user.id);
  }
  const token = randomBytes(32).toString('hex');
  d.prepare('INSERT INTO auth_sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(hash(token), user.id, Date.now() + SESSION_DAYS * 86_400_000);
  return { ok: true as const, token, user, isNew };
}

export function userFromToken(token: string | undefined | null): string | null {
  if (!token) return null;
  const row = db().prepare('SELECT user_id, expires_at FROM auth_sessions WHERE token_hash = ?').get(hash(token)) as any;
  if (!row || Date.now() > row.expires_at) return null;
  return row.user_id;
}

export function logout(token: string) {
  db().prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hash(token));
}

export function tokenOf(req: express.Request) {
  const h = req.headers.authorization;
  if (h?.startsWith('Bearer ')) return h.slice(7);
  return typeof req.query.token === 'string' ? req.query.token : undefined;
}

/** Express guard: sets res.locals.userId or answers 401. */
export const requireUser: express.RequestHandler = (req, res, next) => {
  const userId = userFromToken(tokenOf(req));
  if (!userId) { res.status(401).json({ error: 'Please log in again.' }); return; }
  res.locals.userId = userId;
  next();
};
