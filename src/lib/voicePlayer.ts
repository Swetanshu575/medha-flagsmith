// ─── Smart voice turn-taking for live calls ────────────────────────────
//
//  Medha speaking ──▶ patient starts talking (barge-in)
//        │                 │
//        │                 ▼
//        │     pause with a soft fade, KEEP the unheard audio (nothing is lost)
//        │     mic audio streams to the AI → it hears & remembers the new words
//        │                 │
//        │     patient goes quiet ──▶ resume a moment before the cut,
//        │                            finish the point that was interrupted
//        ▼                 ▼
//  reply to the new words is queued AFTER the held audio, so it plays next.
//  Every new interruption repeats the cycle — a queue of turns, never two
//  voices at once.
//
//  Echo guard: while Medha is talking, the mic is only forwarded when the
//  patient's voice is clearly louder than Medha's own echo, so the AI never
//  "hears itself" and answers its own voice.

interface Scheduled {
  data: Float32Array;
  src: AudioBufferSourceNode;
  at: number;
  dur: number;
}

/** Gapless, pausable, resumable player for streamed PCM chunks. */
export class StreamPlayer {
  private ctx: AudioContext;
  private gain: GainNode;
  private scheduled: Scheduled[] = [];
  private held: Float32Array[] = [];
  private lastEnd = 0;
  private paused = false;
  readonly sampleRate: number;

  constructor(ctx: AudioContext, out: AudioNode, sampleRate = 24000) {
    this.ctx = ctx;
    this.sampleRate = sampleRate;
    this.gain = ctx.createGain();
    this.gain.connect(out);
  }

  get isPaused() { return this.paused; }

  /** Audio is actually coming out of the speaker right now. */
  get isPlaying() {
    if (this.paused) return false;
    const now = this.ctx.currentTime;
    return this.scheduled.some(s => s.at + s.dur > now + 0.02);
  }

  /** Seconds of speech waiting to be played (held during a pause + scheduled ahead). */
  get queuedSeconds() {
    const now = this.ctx.currentTime;
    const ahead = this.scheduled.reduce((sum, s) => sum + Math.max(0, s.at + s.dur - Math.max(now, s.at)), 0);
    return ahead + this.held.reduce((sum, d) => sum + d.length / this.sampleRate, 0);
  }

  enqueue(pcm: Float32Array) {
    if (!pcm.length) return;
    if (this.paused) this.held.push(pcm);
    else this.schedule(pcm);
  }

  private schedule(data: Float32Array) {
    const now = this.ctx.currentTime;
    const buf = this.ctx.createBuffer(1, data.length, this.sampleRate);
    buf.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.gain);
    const at = Math.max(now + 0.01, this.lastEnd);
    src.start(at);
    this.lastEnd = at + buf.duration;
    this.scheduled.push({ data, src, at, dur: buf.duration });
    // keep ~1.5 s of already-played audio so a pause can rewind a little
    this.scheduled = this.scheduled.filter(s => s.at + s.dur > now - 1.5);
  }

  /**
   * Fade out and stop, holding everything not yet heard.
   * `rewind` replays a little of what was said just before the cut, so the
   * sentence picks up naturally instead of mid-syllable.
   */
  pause(rewind = 0.45) {
    if (this.paused) return;
    this.paused = true;
    const now = this.ctx.currentTime;
    const fade = 0.07;
    const cut = now + fade;
    const g = this.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, cut);

    const stillToPlay = this.scheduled.some(s => s.at + s.dur > cut);
    const from = this.wordBoundary(cut, rewind);
    const rest: Float32Array[] = [];
    for (const s of this.scheduled) {
      try { s.src.stop(cut); } catch { /* already stopped */ }
      if (!stillToPlay) continue;
      if (s.at + s.dur <= from) continue;
      const offset = Math.max(0, Math.round((from - s.at) * this.sampleRate));
      const slice = offset > 0 ? s.data.subarray(offset) : s.data;
      if (slice.length) rest.push(slice);
    }
    this.scheduled = [];
    this.lastEnd = 0;
    this.held = [...rest, ...this.held];
  }

  /**
   * Find the latest quiet gap (between words) in the ~1 s before `cut`, so a
   * resumed sentence starts on a word instead of mid-syllable.
   */
  private wordBoundary(cut: number, fallback: number) {
    const frame = Math.round(this.sampleRate * 0.02);
    const lo = cut - 1.0;
    const hi = cut - 0.08;
    const frames: { t: number; e: number }[] = [];
    for (const s of this.scheduled) {
      if (s.at + s.dur < lo || s.at > hi) continue;
      for (let i = 0; i + frame <= s.data.length; i += frame) {
        const t = s.at + i / this.sampleRate;
        if (t < lo || t > hi) continue;
        frames.push({ t, e: rmsOf(s.data.subarray(i, i + frame)) });
      }
    }
    if (frames.length < 5) return cut - fallback;
    const peak = Math.max(...frames.map(f => f.e));
    if (peak < 0.005) return cut - fallback;
    for (let i = frames.length - 1; i >= 0; i--) {
      if (frames[i].e < peak * 0.12) return frames[i].t;
    }
    return cut - fallback;
  }

  /** Continue from where Medha was paused, then play whatever was queued after. */
  resume() {
    if (!this.paused) return;
    this.paused = false;
    const now = this.ctx.currentTime;
    const g = this.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(0, now);
    g.linearRampToValueAtTime(1, now + 0.12);
    const items = this.held;
    this.held = [];
    this.lastEnd = now + 0.03;
    items.forEach(d => this.schedule(d));
  }

  /** Drop everything (patient said "stop", or the call ended). */
  clear() {
    const now = this.ctx.currentTime;
    for (const s of this.scheduled) { try { s.src.stop(now + 0.03); } catch { /* ignore */ } }
    const g = this.gain.gain;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(0, now + 0.03);
    g.setValueAtTime(1, now + 0.05);
    this.scheduled = [];
    this.held = [];
    this.lastEnd = 0;
    this.paused = false;
  }
}

export function rmsOf(samples: Float32Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / (samples.length || 1));
}

/**
 * Detects when the patient really starts / stops talking.
 * Learns the room's noise floor and how much of Medha's own voice leaks
 * back into the mic, so echo never counts as the patient speaking.
 */
export class TurnDetector {
  noise = 0.006;
  echoRatio = 0.12;
  speaking = false;
  private above = 0;
  private quietMs = 0;

  threshold(aiPlaying: boolean, outRms: number) {
    const base = Math.max(0.018, this.noise * 3.2);
    return aiPlaying ? Math.max(base * 1.4, this.echoRatio * outRms * 2.6) : base;
  }

  /**
   * Feed one mic chunk. Returns 'start' when the patient begins speaking,
   * 'end' after they have been quiet for `endMs`, otherwise null.
   */
  update(micRms: number, outRms: number, aiPlaying: boolean, chunkMs: number, endMs = 750): 'start' | 'end' | null {
    const thr = this.threshold(aiPlaying, outRms);
    const ema = (prev: number, v: number, k: number) => prev + (v - prev) * k;
    if (micRms > thr) {
      this.above++;
      this.quietMs = 0;
    } else {
      this.above = 0;
      this.quietMs += chunkMs;
      // learn only from moments when the patient is NOT talking
      if (!aiPlaying) this.noise = Math.min(0.05, ema(this.noise, micRms, 0.05));
      else if (outRms > 0.01) this.echoRatio = Math.min(1.5, Math.max(0.02, ema(this.echoRatio, micRms / outRms, 0.04)));
    }
    // over Medha's voice we want two loud chunks in a row (~250 ms) — a cough or a "hmm" should not stop her
    const needed = aiPlaying ? 2 : 1;
    if (!this.speaking && this.above >= needed) {
      this.speaking = true;
      this.startRatio = aiPlaying && outRms > 0.01 ? micRms / outRms : 0;
      return 'start';
    }
    if (this.speaking && this.quietMs >= endMs) { this.speaking = false; return 'end'; }
    return null;
  }

  private startRatio = 0;

  /**
   * The last "patient started talking" was really Medha's own echo (the pause
   * was short and nothing was transcribed). Raise the echo bar so the same
   * level never interrupts her again.
   */
  falseStart() {
    if (this.startRatio > 0) this.echoRatio = Math.min(0.9, Math.max(this.echoRatio, (this.startRatio / 2.6) * 1.15));
    this.startRatio = 0;
  }
}

/** "ruko", "bas", "stop" … — the patient wants Medha to stop, not pause. */
export const STOP_WORDS = /^(?:.*\s)?(ruko|ruk jao|rukiye|ruk jaiye|bas|bas karo|bas kijiye|stop|chup|chup ho jao|enough|rehne do|band karo|ठहरो|रुको|रुक जाओ|बस|बस करो|चुप)[\s.!।]*$/i;
