// ─── Pose engine for animated exercise figures ─────────────────────────
//
// A figure is a side-profile stick person facing right, drawn in a 200×200 box.
// Angles are absolute, in degrees: 0 = pointing down, 90 = pointing right
// (forward), 180 = pointing up, -90 = pointing left (backward).
// A limb is either explicit angles ({ a: upper, b: lower }) or an IK target
// ({ to: [x, y] }) so hands and feet can stay planted on the floor.

export const GROUND_Y = 176;
export const FLOOR = 172; // centre-line y of a limb/body resting on the floor

export const SEG = {
  torso: 48,
  neck: 8,
  headR: 10,
  upperArm: 26,
  foreArm: 24,
  thigh: 32,
  shin: 32,
  foot: 9,
} as const;

export type Limb =
  | { a: number; b: number }
  | { to: [number, number]; bend?: 1 | -1 };

export type Breath = 'in' | 'out' | 'hold' | 'none';

export interface Frame {
  /** pelvis position */
  x: number;
  y: number;
  /** hip → shoulder direction */
  torso: number;
  /** neck direction (defaults to torso) */
  head?: number;
  /** near arm / far arm / near leg / far leg */
  arm1: Limb;
  arm2: Limb;
  leg1: Limb;
  leg2: Limb;
  /** optional absolute foot directions (default: shin + 90, i.e. toes forward) */
  foot1?: number;
  foot2?: number;
  /** seconds to move from the previous frame into this one (0 = jump) */
  d: number;
  /** seconds to hold this frame */
  hold?: number;
  breath?: Breath;
  /** short instruction shown while moving into / holding this frame */
  say?: string;
  /** optional visual effect while in this frame */
  fx?: 'hum';
}

export type Pt = [number, number];

export interface Skeleton {
  hip: Pt;
  shoulder: Pt;
  neck: Pt;
  head: Pt;
  arm1: [Pt, Pt, Pt];
  arm2: [Pt, Pt, Pt];
  leg1: [Pt, Pt, Pt, Pt];
  leg2: [Pt, Pt, Pt, Pt];
  /** 0..1 chest "breath" level for the breath orb */
  breath: number;
}

const RAD = Math.PI / 180;

export function dir(a: number): Pt {
  return [Math.sin(a * RAD), Math.cos(a * RAD)];
}

function add(p: Pt, a: number, len: number): Pt {
  const [dx, dy] = dir(a);
  return [p[0] + dx * len, p[1] + dy * len];
}

function angleOf(from: Pt, to: Pt) {
  return Math.atan2(to[0] - from[0], to[1] - from[1]) / RAD;
}

/** Two-link IK. bend=+1 rotates the middle joint toward increasing angle. */
export function solveIK(root: Pt, target: Pt, l1: number, l2: number, bend: 1 | -1): [number, number] {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const dist = Math.hypot(dx, dy);
  const d = Math.min(Math.max(dist, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const a0 = Math.atan2(dx, dy) / RAD;
  const cos = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const t = Math.acos(Math.min(1, Math.max(-1, cos))) / RAD;
  const a1 = a0 + bend * t;
  const mid = add(root, a1, l1);
  const a2 = angleOf(mid, target);
  return [a1, a2];
}

function shoulderOf(f: Pick<Frame, 'x' | 'y' | 'torso'>): Pt {
  return add([f.x, f.y], f.torso, SEG.torso);
}

function limbAngles(limb: Limb, root: Pt, l1: number, l2: number, defBend: 1 | -1): [number, number] {
  if ('a' in limb) return [limb.a, limb.b];
  return solveIK(root, limb.to, l1, l2, limb.bend ?? defBend);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

function breathLevel(frames: Frame[], i: number): number {
  // in → full, out → empty, hold → keep previous, none → resting level
  for (let k = 0; k < frames.length; k++) {
    const f = frames[(i - k + frames.length) % frames.length];
    if (f.breath === 'in') return 1;
    if (f.breath === 'out') return 0;
    if (f.breath === 'none' || f.breath === undefined) return 0.35;
  }
  return 0.35;
}

function interpLimb(
  la: Limb, lb: Limb, rootA: Pt, rootB: Pt, root: Pt, l1: number, l2: number, bend: 1 | -1, t: number,
): [number, number] {
  if ('to' in la && 'to' in lb) {
    const target = lerpPt(la.to, lb.to, t);
    return solveIK(root, target, l1, l2, lb.bend ?? la.bend ?? bend);
  }
  const [a1, a2] = limbAngles(la, rootA, l1, l2, bend);
  const [b1, b2] = limbAngles(lb, rootB, l1, l2, bend);
  return [lerp(a1, b1, t), lerp(a2, b2, t)];
}

export function ease(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

/** Blend frame a → b by t (0..1) and build the skeleton. */
export function blend(frames: Frame[], ia: number, ib: number, t: number): Skeleton {
  const a = frames[ia];
  const b = frames[ib];
  const x = lerp(a.x, b.x, t);
  const y = lerp(a.y, b.y, t);
  const torso = lerp(a.torso, b.torso, t);
  const head = lerp(a.head ?? a.torso, b.head ?? b.torso, t);
  const hip: Pt = [x, y];
  const shoulder = shoulderOf({ x, y, torso });
  const sA = shoulderOf(a);
  const sB = shoulderOf(b);

  const [ua1, fa1] = interpLimb(a.arm1, b.arm1, sA, sB, shoulder, SEG.upperArm, SEG.foreArm, -1, t);
  const [ua2, fa2] = interpLimb(a.arm2, b.arm2, sA, sB, shoulder, SEG.upperArm, SEG.foreArm, -1, t);
  const [th1, sh1] = interpLimb(a.leg1, b.leg1, [a.x, a.y], [b.x, b.y], hip, SEG.thigh, SEG.shin, 1, t);
  const [th2, sh2] = interpLimb(a.leg2, b.leg2, [a.x, a.y], [b.x, b.y], hip, SEG.thigh, SEG.shin, 1, t);
  const ft1 = lerp(a.foot1 ?? sh1Of(a, 'leg1') + 90, b.foot1 ?? sh1Of(b, 'leg1') + 90, t);
  const ft2 = lerp(a.foot2 ?? sh1Of(a, 'leg2') + 90, b.foot2 ?? sh1Of(b, 'leg2') + 90, t);

  const arm = (u: number, f: number): [Pt, Pt, Pt] => {
    const e = add(shoulder, u, SEG.upperArm);
    return [shoulder, e, add(e, f, SEG.foreArm)];
  };
  const leg = (th: number, sh: number, ft: number): [Pt, Pt, Pt, Pt] => {
    const k = add(hip, th, SEG.thigh);
    const an = add(k, sh, SEG.shin);
    return [hip, k, an, add(an, ft, SEG.foot)];
  };

  const neck = add(shoulder, head, SEG.neck);
  return {
    hip,
    shoulder,
    neck,
    head: add(shoulder, head, SEG.neck + SEG.headR),
    arm1: arm(ua1, fa1),
    arm2: arm(ua2, fa2),
    leg1: leg(th1, sh1, ft1),
    leg2: leg(th2, sh2, ft2),
    breath: lerp(breathLevel(frames, ia), breathLevel(frames, ib), t),
  };
}

/** shin angle of a frame's leg (resolving IK) – used for default foot direction */
function sh1Of(f: Frame, key: 'leg1' | 'leg2'): number {
  const limb = f[key];
  if ('a' in limb) return limb.b;
  return solveIK([f.x, f.y], limb.to, SEG.thigh, SEG.shin, limb.bend ?? 1)[1];
}

export function cycleLength(frames: Frame[]) {
  return frames.reduce((s, f) => s + f.d + (f.hold ?? 0), 0);
}

export interface Sample {
  skeleton: Skeleton;
  /** index of the frame currently being entered / held */
  index: number;
  breath: Breath;
  say?: string;
  fx?: 'hum';
  /** completed cycles */
  loops: number;
}

/** Sample the looping animation at time `time` (seconds). */
export function sample(frames: Frame[], time: number): Sample {
  const total = cycleLength(frames) || 1;
  const loops = Math.floor(time / total);
  let t = time - loops * total;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const prev = (i - 1 + frames.length) % frames.length;
    if (t < f.d) {
      return {
        skeleton: blend(frames, prev, i, ease(t / f.d)),
        index: i,
        breath: f.breath ?? 'none',
        say: f.say,
        fx: f.fx,
        loops,
      };
    }
    t -= f.d;
    const hold = f.hold ?? 0;
    if (t < hold || i === frames.length - 1) {
      return { skeleton: blend(frames, i, i, 0), index: i, breath: f.breath ?? 'none', say: f.say, fx: f.fx, loops };
    }
    t -= hold;
  }
  return { skeleton: blend(frames, 0, 0, 0), index: 0, breath: 'none', loops };
}

export const ptsAttr = (pts: Pt[]) => pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
