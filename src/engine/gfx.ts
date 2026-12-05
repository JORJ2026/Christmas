import { TAU, W, H, mulberry32 } from './util';

export const pal = {
  night: '#0b1430', deep: '#14234d', mid: '#22397a', teal: '#3be3c5', red: '#e5384f', gold: '#ffd36b', snow: '#f4f9ff',
  ice: '#a8d8ff', shadow: '#8aa6d6', green: '#2f9e6a', ink: '#0a1232', orange: '#ff9a3c', pink: '#ff8fb8',
  good: '#3be3c5', bad: '#e5384f', accent: '#ffd36b',
};
export function setColorblind(on: boolean) {
  // Okabe-Ito inspired: blue/orange pair instead of teal/red.
  pal.good = on ? '#56b4e9' : '#3be3c5';
  pal.bad = on ? '#e69f00' : '#e5384f';
}

export function sphere(g: CanvasRenderingContext2D, x: number, y: number, r: number, base = pal.snow, rim = '#b9d4ff') {
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, base); gr.addColorStop(1, pal.shadow);
  g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.strokeStyle = rim; g.globalAlpha = 0.55; g.lineWidth = Math.max(1, r * 0.07);
  g.beginPath(); g.arc(x, y, r - g.lineWidth / 2, Math.PI * 0.1, Math.PI * 0.9); g.stroke(); g.globalAlpha = 1;
}

export interface SnowmanLook {
  hat?: 'top' | 'beanie' | 'santa' | 'crown' | 'antlers' | 'none' | 'wizard' | 'pirate' | 'flower';
  hatColor?: string; scarf?: string; nose?: 'carrot' | 'button' | 'coal' | 'none'; arms?: boolean;
  buttons?: number; mood?: 'smile' | 'grin' | 'grump' | 'oh'; tilt?: number; eyeDir?: number; armAngle?: number; held?: string;
  lift?: number; blink?: boolean; accent?: string;
}

export function drawHat(g: CanvasRenderingContext2D, kind: string, color: string, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = color; g.strokeStyle = pal.ink; g.lineWidth = 1.5;
  switch (kind) {
    case 'top': g.fillRect(-14, -34, 28, 34); g.fillRect(-22, -4, 44, 6); g.fillStyle = pal.red; g.fillRect(-14, -12, 28, 6); break;
    case 'beanie': g.beginPath(); g.arc(0, -4, 17, Math.PI, 0); g.fill(); g.fillStyle = pal.snow; g.fillRect(-18, -6, 36, 8); g.beginPath(); g.arc(0, -22, 5, 0, TAU); g.fill(); break;
    case 'santa': g.beginPath(); g.moveTo(-17, 0); g.quadraticCurveTo(-8, -40, 18, -18); g.lineTo(17, 0); g.closePath(); g.fill(); g.fillStyle = pal.snow; g.fillRect(-19, -5, 38, 8); g.beginPath(); g.arc(19, -18, 5, 0, TAU); g.fill(); break;
    case 'crown': g.fillStyle = pal.gold; g.beginPath(); g.moveTo(-16, 0); g.lineTo(-16, -22); g.lineTo(-8, -10); g.lineTo(0, -26); g.lineTo(8, -10); g.lineTo(16, -22); g.lineTo(16, 0); g.closePath(); g.fill(); break;
    case 'antlers': g.strokeStyle = '#8a5a2b'; g.lineWidth = 3; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 8, -2); g.lineTo(sx * 14, -20); g.moveTo(sx * 11, -11); g.lineTo(sx * 20, -16); g.stroke(); } break;
    case 'wizard': g.beginPath(); g.moveTo(-18, 0); g.lineTo(2, -42); g.lineTo(18, 0); g.closePath(); g.fill(); g.fillRect(-24, -3, 48, 6); g.fillStyle = pal.gold; g.beginPath(); g.arc(2, -20, 3, 0, TAU); g.fill(); break;
    case 'pirate': g.beginPath(); g.moveTo(-26, 0); g.quadraticCurveTo(0, -36, 26, 0); g.closePath(); g.fill(); g.fillStyle = pal.snow; g.beginPath(); g.arc(0, -12, 4, 0, TAU); g.fill(); break;
    case 'flower': for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? pal.pink : pal.gold; g.beginPath(); g.arc(-16 + i * 8, -4 - Math.abs(2 - i) * 1.5, 6, 0, TAU); g.fill(); } break;
  }
  g.restore();
}

export function drawSnowman(g: CanvasRenderingContext2D, x: number, y: number, s: number, look: SnowmanLook = {}) {
  const r1 = 26 * s, r2 = 19 * s, r3 = 14 * s;
  const lift = look.lift ?? 0;
  g.save(); g.translate(x, y - lift);
  g.fillStyle = 'rgba(10,20,60,.28)'; g.beginPath(); g.ellipse(0, lift + 2 * s, r1 * 0.95, r1 * 0.3, 0, 0, TAU); g.fill();
  g.rotate(look.tilt ?? 0);
  const y1 = -r1, y2 = -2 * r1 - r2 * 0.65, y3 = y2 - r2 - r3 * 0.55;
  if (look.arms !== false) {
    g.strokeStyle = '#6b4423'; g.lineWidth = 3 * s; g.lineCap = 'round';
    const aa = look.armAngle ?? 0.5;
    for (const sx of [-1, 1]) {
      g.beginPath(); g.moveTo(sx * r2 * 0.8, y2); g.lineTo(sx * (r2 + 26 * s), y2 - 20 * s * (sx === 1 ? aa : 0.6));
      g.moveTo(sx * (r2 + 14 * s), y2 - 10 * s * (sx === 1 ? aa : 0.6)); g.lineTo(sx * (r2 + 22 * s), y2 - 2 * s); g.stroke();
    }
  }
  sphere(g, 0, y1, r1); sphere(g, 0, y2, r2); sphere(g, 0, y3, r3);
  g.fillStyle = pal.ink;
  for (let i = 0; i < (look.buttons ?? 2); i++) { g.beginPath(); g.arc(0, y2 - 6 * s + i * 9 * s, 2.2 * s, 0, TAU); g.fill(); }
  const ed = (look.eyeDir ?? 0) * 1.5 * s;
  if (!look.blink) { g.beginPath(); g.arc(-5 * s + ed, y3 - 3 * s, 1.9 * s, 0, TAU); g.arc(5 * s + ed, y3 - 3 * s, 1.9 * s, 0, TAU); g.fill(); }
  else { g.fillRect(-7 * s, y3 - 3 * s, 4 * s, s); g.fillRect(3 * s, y3 - 3 * s, 4 * s, s); }
  const nose = look.nose ?? 'carrot';
  if (nose === 'carrot') { g.fillStyle = pal.orange; g.beginPath(); g.moveTo(ed, y3); g.lineTo(ed + 14 * s * (look.eyeDir || 0.6), y3 + 3 * s); g.lineTo(ed, y3 + 5 * s); g.closePath(); g.fill(); }
  else if (nose === 'button') { g.fillStyle = pal.red; g.beginPath(); g.arc(ed, y3 + 2 * s, 3 * s, 0, TAU); g.fill(); }
  else if (nose === 'coal') { g.fillStyle = pal.ink; g.beginPath(); g.arc(ed, y3 + 2 * s, 2.6 * s, 0, TAU); g.fill(); }
  g.strokeStyle = pal.ink; g.lineWidth = 1.4 * s; g.beginPath();
  const m = look.mood ?? 'smile';
  if (m === 'smile') g.arc(ed, y3 + 5 * s, 5 * s, 0.2, Math.PI - 0.2);
  else if (m === 'grin') { g.arc(ed, y3 + 5 * s, 6 * s, 0.1, Math.PI - 0.1); g.closePath(); g.fillStyle = pal.ink; g.fill(); }
  else if (m === 'grump') g.arc(ed, y3 + 11 * s, 5 * s, Math.PI + 0.3, -0.3);
  else { g.arc(ed, y3 + 8 * s, 2.5 * s, 0, TAU); }
  g.stroke();
  if (look.scarf) {
    g.fillStyle = look.scarf; g.fillRect(-r3 * 0.95, y3 + r3 * 0.6, r3 * 1.9, 6 * s);
    g.fillRect(r3 * 0.3, y3 + r3 * 0.6, 7 * s, 22 * s);
    if (look.accent) { g.fillStyle = look.accent; for (let i = 0; i < 4; i++) g.fillRect(-r3 * 0.95 + i * 9 * s, y3 + r3 * 0.6, 3 * s, 6 * s); }
  }
  if (look.hat && look.hat !== 'none') drawHat(g, look.hat, look.hatColor ?? pal.ink, 0, y3 - r3 * 0.55, s);
  g.restore();
}

export function drawTree(g: CanvasRenderingContext2D, x: number, y: number, s = 1, snowy = true, lights = false, t = 0) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#5b3a1e'; g.fillRect(-5, -8, 10, 14);
  for (let i = 0; i < 3; i++) {
    const w = 34 - i * 7, yy = -10 - i * 22;
    g.fillStyle = i % 2 ? '#237d54' : pal.green;
    g.beginPath(); g.moveTo(-w, yy); g.lineTo(0, yy - 34); g.lineTo(w, yy); g.closePath(); g.fill();
    if (snowy) { g.fillStyle = pal.snow; g.beginPath(); g.moveTo(-w * 0.55, yy - 14); g.lineTo(0, yy - 34); g.lineTo(w * 0.55, yy - 14); g.quadraticCurveTo(0, yy - 6, -w * 0.55, yy - 14); g.fill(); }
  }
  if (lights) for (let i = 0; i < 7; i++) {
    const a = i * 1.7, lx = Math.sin(a) * (22 - i * 2), ly = -14 - i * 8;
    g.fillStyle = [pal.red, pal.gold, pal.teal][i % 3]; g.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4 + i); g.beginPath(); g.arc(lx, ly, 2.5, 0, TAU); g.fill();
  }
  g.globalAlpha = 1; g.restore();
}

export function drawGift(g: CanvasRenderingContext2D, x: number, y: number, s = 1, color = pal.red, ribbon = pal.gold) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = color; g.fillRect(-10, -10, 20, 20);
  g.fillStyle = ribbon; g.fillRect(-2, -10, 4, 20); g.fillRect(-10, -2, 20, 4);
  g.beginPath(); g.arc(-4, -13, 4, 0, TAU); g.arc(4, -13, 4, 0, TAU); g.fill();
  g.restore();
}

export function drawStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, color = pal.gold, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color; g.beginPath();
  for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r; const a = (i / 10) * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.restore();
}

export function drawCandyCane(g: CanvasRenderingContext2D, x: number, y: number, h: number) {
  g.save(); g.translate(x, y); g.lineCap = 'round';
  g.strokeStyle = pal.snow; g.lineWidth = 8; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h); g.arc(8, -h, 8, Math.PI, 0.1 * Math.PI, false); g.stroke();
  g.strokeStyle = pal.red; g.lineWidth = 8; g.setLineDash([6, 8]); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h); g.arc(8, -h, 8, Math.PI, 0.1 * Math.PI, false); g.stroke();
  g.restore();
}

const cache = new Map<string, HTMLCanvasElement>();
/** Pre-rendered starry sky with soft aurora; cached for speed. */
export function sky(g: CanvasRenderingContext2D, key = 'a', top = pal.night, bottom = pal.mid, t = 0, aurora = true) {
  const k = `sky:${key}:${top}:${bottom}`;
  let c = cache.get(k);
  if (!c) {
    c = document.createElement('canvas'); c.width = W; c.height = H;
    const cg = c.getContext('2d');
    if (cg) {
      const gr = cg.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
      cg.fillStyle = gr; cg.fillRect(0, 0, W, H);
      const r = mulberry32(key.length * 97 + 5); cg.fillStyle = '#fff';
      for (let i = 0; i < 140; i++) { cg.globalAlpha = 0.25 + r() * 0.7; cg.beginPath(); cg.arc(r() * W, r() * H * 0.7, r() * 1.4 + 0.3, 0, TAU); cg.fill(); }
    }
    cache.set(k, c);
  }
  g.drawImage(c, 0, 0);
  if (aurora) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 3; b++) {
      g.globalAlpha = 0.07; g.fillStyle = b === 1 ? pal.pink : pal.teal; g.beginPath(); g.moveTo(0, 0);
      for (let x = 0; x <= W; x += 40) g.lineTo(x, 90 + b * 40 + Math.sin(x * 0.006 + t * 0.4 + b) * 50);
      g.lineTo(W, 0); g.closePath(); g.fill();
    }
    g.restore();
  }
}

export function vignette(g: CanvasRenderingContext2D, strength = 0.5) {
  const gr = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
  gr.addColorStop(0, 'rgba(5,10,30,0)'); gr.addColorStop(1, `rgba(5,10,30,${strength})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
}

export function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
