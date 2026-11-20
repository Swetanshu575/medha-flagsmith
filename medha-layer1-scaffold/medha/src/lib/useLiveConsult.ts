import { useCallback, useEffect, useRef, useState } from 'react';
import { base64ToPcm, pcmToBase64 } from './audio';
import type { ChatRole, Profile, TranscriptEntry } from '../../shared/types';

export type ConsultStatus = 'idle' | 'connecting' | 'live' | 'dropped' | 'ending' | 'done';
export type ConsultMode = 'voice' | 'chat';

interface ServerMessage {
  type?: string;
  audio?: string;
  report?: { id: string };
  entry?: TranscriptEntry;
  role?: ChatRole;
  text?: string;
  message?: string;
}

const AudioCtx: typeof AudioContext = window.AudioContext || (window as any).webkitAudioContext;

/** Voice-first consultation with typing fallback. A dropped call can be resumed on the same report. */
export function useLiveConsult(profile: Profile, condition: string) {
  const [status, setStatus] = useState<ConsultStatus>('idle');
  const [mode, setMode] = useState<ConsultMode>('voice');
  const [messages, setMessages] = useState<TranscriptEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<ChatRole, string>>({ patient: '', doctor: '' });
  const [notice, setNotice] = useState('');
  const [reportId, setReportId] = useState<string | null>(null);

  const ws = useRef<WebSocket | null>(null);
  const inCtx = useRef<AudioContext | null>(null);
  const outCtx = useRef<AudioContext | null>(null);
  const nextStart = useRef(0);
  const proc = useRef<ScriptProcessorNode | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const muted = useRef(false);
  const done = useRef(false);
  const reportRef = useRef<string | null>(null);

  const stopMic = useCallback(() => {
    proc.current?.disconnect();
    proc.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (inCtx.current && inCtx.current.state !== 'closed') void inCtx.current.close();
    inCtx.current = null;
  }, []);

  const stopAll = useCallback(() => {
    stopMic();
    if (outCtx.current && outCtx.current.state !== 'closed') void outCtx.current.close();
    outCtx.current = null;
  }, [stopMic]);

  const startMic = useCallback(async (socket: WebSocket): Promise<boolean> => {
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioCtx({ sampleRate: 16000 });
      const source = ctx.createMediaStreamSource(media);
      // ScriptProcessorNode is deprecated but widely supported; move to an AudioWorklet later.
      const p = ctx.createScriptProcessor(4096, 1, 1);
      p.onaudioprocess = (e) => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'audio', audio: pcmToBase64(e.inputBuffer.getChannelData(0)) }));
        }
      };
      source.connect(p);
      p.connect(ctx.destination);
      stream.current = media;
      inCtx.current = ctx;
      proc.current = p;
      return true;
    } catch {
      return false;
    }
  }, []);

  /** Returns a usable speaker context, recreating it if it was closed (e.g. by React StrictMode's dev re-mount). */
  const ensureOut = useCallback((): AudioContext => {
    let out = outCtx.current;
    if (!out || out.state === 'closed') {
      out = new AudioCtx({ sampleRate: 24000 });
      outCtx.current = out;
      nextStart.current = out.currentTime;
    }
    if (out.state === 'suspended') void out.resume().catch(() => {});
    return out;
  }, []);

  const playAudio = useCallback((b64: string) => {
    if (muted.current || done.current) return;
    const out = ensureOut();
    const pcm = base64ToPcm(b64);
    const buffer = out.createBuffer(1, pcm.length, 24000);
    buffer.copyToChannel(pcm, 0);
    const src = out.createBufferSource();
    src.buffer = buffer;
    src.connect(out.destination);
    const at = Math.max(out.currentTime, nextStart.current);
    src.start(at);
    nextStart.current = at + buffer.duration;
  }, [ensureOut]);

  const connect = useCallback(
    async (startMode: ConsultMode) => {
      setNotice('');
      setStatus('connecting');
      done.current = false;
      stopAll();

      const out = ensureOut();
      try { await out.resume(); } catch { /* recreated on first audio chunk */ }
      nextStart.current = outCtx.current?.currentTime || 0;

      const params = new URLSearchParams({ name: profile.name, age: String(profile.age), language: profile.language, condition });
      if (reportRef.current) params.set('resume', reportRef.current);
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/live?${params}`);
      ws.current = socket;

      socket.onopen = async () => {
        let effective: ConsultMode = startMode;
        if (startMode === 'voice' && !(await startMic(socket))) {
          effective = 'chat';
          setNotice('The microphone is not available, so you can type instead. You can switch back to voice any time.');
        }
        muted.current = effective === 'chat';
        setMode(effective);
        setStatus('live');
      };

      socket.onmessage = (event) => {
        let msg: ServerMessage;
        try { msg = JSON.parse(event.data) as ServerMessage; } catch { return; }

        if (msg.type === 'error') setNotice(msg.message || 'The consultation could not start.');
        else if (msg.type === 'session' && msg.report) {
          reportRef.current = msg.report.id;
          setReportId(msg.report.id);
          // On a resumed call the server keeps the earlier transcript; we keep ours on screen as well.
        } else if (msg.type === 'transcript' && msg.entry) {
          const entry = msg.entry;
          setMessages((cur) => (cur.some((m) => m.id === entry.id) ? cur : [...cur, entry]));
          setDrafts((cur) => ({ ...cur, [entry.role]: '' }));
        } else if (msg.type === 'transcriptDraft' && msg.role) {
          const role = msg.role;
          setDrafts((cur) => ({ ...cur, [role]: msg.text || '' }));
        } else if (msg.type === 'reportReady') {
          done.current = true;
          stopAll();
          setStatus('done');
        } else if (msg.type === 'interrupted') {
          nextStart.current = outCtx.current?.currentTime || 0;
        } else if (msg.type === 'audio' && msg.audio) playAudio(msg.audio);
      };

      socket.onclose = () => {
        stopMic();
        if (ws.current === socket) ws.current = null;
        setStatus((prev) => (prev === 'ending' || prev === 'done' ? prev : 'dropped'));
      };
      socket.onerror = () => setNotice('Connection problem. Check that the server is running and the Gemini key is set.');
    },
    [profile, condition, startMic, stopMic, stopAll, playAudio, ensureOut],
  );

  const switchMode = useCallback(
    async (next: ConsultMode) => {
      const socket = ws.current;
      if (!socket) return;
      if (next === 'chat') {
        stopMic();
        muted.current = true;
        setMode('chat');
        setNotice('');
        return;
      }
      if (await startMic(socket)) {
        muted.current = false;
        setMode('voice');
        setNotice('');
        const out = ensureOut();
        try { await out.resume(); } catch { /* ignore */ }
        nextStart.current = out.currentTime;
      } else {
        setNotice('The microphone is not available. Please allow microphone access in your browser, or keep typing.');
      }
    },
    [startMic, stopMic, ensureOut],
  );

  const sendText = useCallback((text: string) => {
    const socket = ws.current;
    if (socket && socket.readyState === WebSocket.OPEN && text.trim()) {
      socket.send(JSON.stringify({ type: 'text', text: text.trim() }));
    }
  }, []);

  /** Ends the consultation and builds the report (works even if the call already dropped). */
  const end = useCallback(async () => {
    setStatus('ending');
    stopMic();
    const finishViaApi = async () => {
      if (done.current) return;
      if (reportRef.current) await fetch(`/api/reports/${reportRef.current}/finish`, { method: 'POST' });
      done.current = true;
      stopAll();
      setStatus(reportRef.current ? 'done' : 'idle');
    };
    const socket = ws.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'endSession' }));
      window.setTimeout(() => void finishViaApi(), 4000);
    } else {
      await finishViaApi();
    }
  }, [stopMic, stopAll]);

  useEffect(() => () => {
    stopAll();
    ws.current?.close();
  }, [stopAll]);

  return { status, mode, messages, drafts, notice, reportId, connect, switchMode, sendText, end };
}
