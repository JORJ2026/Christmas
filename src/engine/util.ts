export const W = 1280;
export const H = 720;
export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);
export const sign = (v: number) => (v < 0 ? -1 : v > 0 ? 1 : 0);

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rng = () => number;
export const rr = (r: Rng, a: number, b: number) => a + r() * (b - a);
export const ri = (r: Rng, a: number, b: number) => Math.floor(rr(r, a, b + 1));
export const pick = <T>(r: Rng, arr: T[]): T => arr[Math.floor(r() * arr.length)];
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randi = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const choose = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

export const ease = {
  linear: (t: number) => t,
  outCubic: (t: number) => 1 - Math.pow(1 - t, 3),
  inOut: (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  outBack: (t: number) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  outElastic: (t: number) => (t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};

interface Tw { t: number; dur: number; from: number; to: number; fn: (t: number) => number; set: (v: number) => void; done?: () => void }
export class Tweens {
  list: Tw[] = [];
  add(from: number, to: number, dur: number, set: (v: number) => void, fn = ease.outCubic, done?: () => void) {
    set(from);
    this.list.push({ t: 0, dur, from, to, fn, set, done });
  }
  update(dt: number) {
    for (const w of this.list) {
      w.t = Math.min(w.dur, w.t + dt);
      w.set(w.from + (w.to - w.from) * w.fn(w.dur === 0 ? 1 : w.t / w.dur));
    }
    const fin = this.list.filter((w) => w.t >= w.dur);
    this.list = this.list.filter((w) => w.t < w.dur);
    fin.forEach((w) => w.done?.());
  }
}

export interface Rect { x: number; y: number; w: number; h: number }
export const hit = (a: Rect, b: Rect) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const inRect = (px: number, py: number, r: Rect) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;

export function circleRect(cx: number, cy: number, cr: number, r: Rect) {
  const nx = clamp(cx, r.x, r.x + r.w), ny = clamp(cy, r.y, r.y + r.h);
  const dx = cx - nx, dy = cy - ny;
  return dx * dx + dy * dy < cr * cr;
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
