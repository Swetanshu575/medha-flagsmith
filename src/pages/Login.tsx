import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, ChevronLeft, Loader2, ShieldCheck } from 'lucide-react';
import { MedhaMark } from '../components/MedhaLogo';
import { requestOtp, setToken, verifyOtp, type ServerUser } from '../lib/auth';

export default function Login({ onLoggedIn }: { onLoggedIn: (user: ServerUser, isNew: boolean) => void }) {
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [e164, setE164] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [devCode, setDevCode] = useState('');
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  useEffect(() => { if (step === 'code') codeRef.current?.focus(); }, [step]);

  const digits = phone.replace(/\D/g, '');
  const phoneOk = digits.length === 10 || (phone.trim().startsWith('+') && digits.length >= 8);

  const send = async () => {
    if (!phoneOk || busy) return;
    setBusy(true); setError('');
    try {
      const r = await requestOtp(phone);
      setE164(r.phone);
      setDevCode(r.devCode || '');
      setStep('code');
      setCode('');
      setWait(30);
    } catch (e) {
      setError((e as Error).message);
    } finally { setBusy(false); }
  };

  const verify = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true); setError('');
    try {
      const r = await verifyOtp(e164, value);
      setToken(r.token);
      onLoggedIn(r.user, r.isNew);
    } catch (e) {
      setError((e as Error).message);
      setCode('');
    } finally { setBusy(false); }
  };

  return (
    <div className="onboard login">
      <div className="flex-1 flex flex-col items-center text-center" style={{ paddingTop: 28 }}>
        <MedhaMark size={84} animated />
        <h1 className="font-display" style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.1, margin: '16px 0 2px' }}>
          Welcome to Medha <span className="hi" style={{ color: 'var(--color-primary)' }}>मेधा</span>
        </h1>
        <p style={{ fontSize: 14.5, color: 'var(--color-muted)', fontWeight: 600, maxWidth: 320, margin: '6px auto 22px' }}>
          Log in with your mobile number. No password needed; we send a 6-digit code.
        </p>

        <motion.div key={step} className="card w-full" style={{ maxWidth: 360, textAlign: 'left' }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          {step === 'phone' ? (
            <>
              <label htmlFor="login-phone" style={{ fontSize: 13, fontWeight: 800 }}>Mobile number · मोबाइल नंबर</label>
              <div className="phone-field">
                <span>+91</span>
                <input id="login-phone" className="input" type="tel" inputMode="tel" autoComplete="tel-national" placeholder="98765 43210" maxLength={16}
                  value={phone} onChange={e => setPhone(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} autoFocus />
              </div>
              <button className="btn btn-primary btn-block mt-3" disabled={!phoneOk || busy} onClick={send}>
                {busy ? <Loader2 size={18} className="spin" /> : <>Send code · कोड भेजें <ArrowRight size={18} /></>}
              </button>
            </>
          ) : (
            <>
              <button className="btn btn-ghost btn-sm" onClick={() => { setStep('phone'); setError(''); }} style={{ marginBottom: 8 }}><ChevronLeft size={15} /> Change number</button>
              <label htmlFor="login-code" style={{ fontSize: 13, fontWeight: 800 }}>Enter the code sent to {e164.replace(/(\+\d{2})(\d{5})(\d+)/, '$1 $2 $3')}</label>
              <input id="login-code" ref={codeRef} className="input otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••"
                value={code} onChange={e => { const v = e.target.value.replace(/\D/g, '').slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} />
              {devCode && (
                <div className="route-tag" style={{ display: 'block', marginTop: 8, whiteSpace: 'normal' }}>
                  Test mode (no SMS set up yet): your code is <b>{devCode}</b>
                </div>
              )}
              <button className="btn btn-primary btn-block mt-3" disabled={code.length !== 6 || busy} onClick={() => verify()}>
                {busy ? <Loader2 size={18} className="spin" /> : 'Verify & continue'}
              </button>
              <button className="btn btn-ghost btn-sm btn-block mt-2" disabled={wait > 0 || busy} onClick={send}>
                {wait > 0 ? `Resend code in ${wait}s` : 'Resend code'}
              </button>
            </>
          )}
          {error && <div className="safety-card" role="alert" style={{ marginTop: 10 }}>{error}</div>}
        </motion.div>

        <p className="flex items-center gap-1.5 justify-center" style={{ fontSize: 12, color: 'var(--color-muted)', fontWeight: 700, marginTop: 16 }}>
          <ShieldCheck size={14} /> Your health data stays private and linked to your number.
        </p>
      </div>
    </div>
  );
}
