// ─── Browser speech: natural-sounding read-aloud + voice dictation ─────
// Text-to-speech picks the most natural Indian voice the device has (neural
// "Natural"/"Online" voices first), speaks sentence by sentence with small
// pauses, and turns written laughter into a spoken chuckle.

import { useCallback, useEffect, useRef, useState } from 'react';

let cachedVoice: SpeechSynthesisVoice | null | undefined;

function scoreVoice(v: SpeechSynthesisVoice) {
  const lang = v.lang?.toLowerCase() || '';
  const name = v.name.toLowerCase();
  let s = 0;
  if (lang.startsWith('hi')) s += 40;
  else if (lang === 'en-in') s += 30;
  else if (lang.startsWith('en')) s += 5;
  else return -1;
  if (/natural|neural|online|wavenet|premium|enhanced/.test(name)) s += 25;
  if (/google/.test(name)) s += 12;
  if (/swara|neerja|kalpana|heera|female|lekha|veena|aditi/.test(name)) s += 8;
  if (v.localService === false) s += 3;
  return s;
}

export function bestVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  if (cachedVoice !== undefined && cachedVoice !== null) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const ranked = voices.map(v => ({ v, s: scoreVoice(v) })).filter(x => x.s >= 0).sort((a, b) => b.s - a.s);
  cachedVoice = ranked[0]?.v || null;
  return cachedVoice;
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = () => { cachedVoice = undefined; };
}

/** Clean chat text for speaking: no markdown, emojis or bullet symbols. */
export function speakable(text: string, laugh = ' हा हा, ') {
  return text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^[-*•]\s+/gm, '')
    .replace(/\b(ha){2,}h?\b|\b(he){2,}\b|😄|😂|🤣|😆/gi, laugh)
    .replace(new RegExp(`(?:${laugh.trim().replace(/,$/, '')},?\\s*){2,}`, 'g'), laugh)
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '')
    .replace(/[·|]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function chunks(text: string) {
  return text
    .split(/(?<=[.!?।])\s+|\n+/)
    .map(s => s.trim())
    .filter(Boolean)
    .flatMap(s => (s.length > 220 ? s.match(/.{1,200}(\s|$)/g) || [s] : [s]));
}

let speakingId = 0;

/** Speak text naturally. Returns a promise that resolves when finished or cancelled. */
export function speak(text: string, opts: { rate?: number; pitch?: number; onBoundary?: () => void } = {}): Promise<void> {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
  if (!synth) return Promise.resolve();
  synth.cancel();
  const id = ++speakingId;
  const voice = bestVoice();
  const parts = chunks(speakable(text, voice && !voice.lang.toLowerCase().startsWith('hi') ? ' ha ha, ' : ' हा हा, '));
  return new Promise(resolve => {
    let i = 0;
    const next = () => {
      if (id !== speakingId || i >= parts.length) { resolve(); return; }
      const part = parts[i++];
      const u = new SpeechSynthesisUtterance(part);
      if (voice) u.voice = voice;
      u.lang = voice?.lang || 'hi-IN';
      // slight, natural variation sentence to sentence
      const question = /\?\s*$/.test(part);
      u.rate = (opts.rate ?? 0.97) + (Math.random() * 0.06 - 0.03);
      u.pitch = (opts.pitch ?? 1.04) + (question ? 0.06 : 0);
      u.onboundary = () => opts.onBoundary?.();
      u.onend = () => setTimeout(next, question ? 260 : 160);
      u.onerror = () => resolve();
      synth.speak(u);
    };
    next();
  });
}

export function stopSpeaking() {
  speakingId++;
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

// ─── Dictation (speech-to-text) ────────────────────────────────────────

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
}

function recognitionCtor(): (new () => RecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => RecognitionLike; webkitSpeechRecognition?: new () => RecognitionLike };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const canDictate = () => Boolean(recognitionCtor());

/** Hold-free dictation: start() listens until the speaker pauses, then calls onFinal. */
export function useDictation(onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const rec = useRef<RecognitionLike | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  const stop = useCallback(() => { rec.current?.stop(); }, []);

  const start = useCallback((lang = 'hi-IN') => {
    const Ctor = recognitionCtor();
    if (!Ctor) { setError('Voice typing is not supported in this browser — try Chrome.'); return; }
    rec.current?.stop();
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    r.onresult = e => {
      let text = '';
      let final = false;
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript;
        if (e.results[i].isFinal) final = true;
      }
      cb.current(text.trim(), final);
    };
    r.onerror = e => { if (e.error !== 'no-speech' && e.error !== 'aborted') setError(e.error === 'not-allowed' ? 'Microphone permission is needed for voice typing.' : 'Could not hear clearly — please try again.'); };
    r.onend = () => setListening(false);
    rec.current = r;
    setError('');
    setListening(true);
    try { r.start(); } catch { setListening(false); }
  }, []);

  useEffect(() => () => rec.current?.stop(), []);
  return { listening, error, start, stop, supported: canDictate() };
}
