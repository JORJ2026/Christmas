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

// ---------------------------------------------------------------------------------------------
// Sprite kit. Larger sprites are pre-rendered 2x into an offscreen cache with grain, rim light,
// ambient occlusion and glints, then blitted every frame, so detail is cheap at runtime.
// ---------------------------------------------------------------------------------------------
const spriteCache = new Map<string, HTMLCanvasElement>();
function hash(n: number) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
export function shade(hex: string, k: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return hex; const v = parseInt(m[1], 16); const f = (c: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k))));
  return `rgb(${f(v >> 16)},${f((v >> 8) & 255)},${f(v & 255)})`;
}

function renderSphere(r: number, base: string, rim: string): HTMLCanvasElement {
  const S = 2, pad = 3, n = Math.ceil((r + pad) * 2 * S), c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d')!; g.scale(S, S); const cx = r + pad, cy = r + pad;
  // body: warm key light top-left, cool shadow bottom-right
  const gr = g.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.04, cx + r * 0.08, cy + r * 0.1, r * 1.05);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.22, shade(base, 0.35)); gr.addColorStop(0.5, base); gr.addColorStop(0.78, '#cbdcf7'); gr.addColorStop(1, '#7f99d0');
  g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.clip();
  // snow grain: tiny light and dark flecks, denser toward the shadow side
  if (r > 7) {
    const cnt = Math.min(260, Math.floor(r * r * 0.35));
    for (let i = 0; i < cnt; i++) {
      const a = hash(i + r) * TAU, d = Math.sqrt(hash(i * 3.7 + r)) * r, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d, lit = (cx - px + cy - py) / (r * 2);
      g.fillStyle = lit > 0.1 ? 'rgba(255,255,255,.55)' : 'rgba(86,112,176,.28)'; const sz = 0.5 + hash(i * 9.1) * 0.9; g.fillRect(px, py, sz, sz);
    }
    // soft packed-snow ridges
    g.strokeStyle = 'rgba(110,140,200,.14)'; g.lineWidth = Math.max(0.6, r * 0.03);
    for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(cx + r * (0.2 - i * 0.18), cy + r * (0.3 + i * 0.15), r * (0.55 + i * 0.12), Math.PI * 0.15, Math.PI * 0.85); g.stroke(); }
  }
  // cool bounce light and ambient occlusion
  const b = g.createRadialGradient(cx + r * 0.55, cy + r * 0.62, r * 0.05, cx + r * 0.55, cy + r * 0.62, r * 0.85); b.addColorStop(0, 'rgba(176,214,255,.6)'); b.addColorStop(1, 'rgba(176,214,255,0)'); g.fillStyle = b; g.fillRect(cx - r, cy - r, r * 2, r * 2);
  const ao = g.createLinearGradient(0, cy + r * 0.55, 0, cy + r); ao.addColorStop(0, 'rgba(60,84,150,0)'); ao.addColorStop(1, 'rgba(60,84,150,.35)'); g.fillStyle = ao; g.fillRect(cx - r, cy, r * 2, r);
  g.restore();
  // speculars + sparkle glints
  g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.ellipse(cx - r * 0.38, cy - r * 0.46, r * 0.2, r * 0.11, -0.6, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(cx - r * 0.12, cy - r * 0.62, r * 0.07, r * 0.04, -0.3, 0, TAU); g.fill();
  if (r > 12) for (let k = 0; k < 5; k++) { const a = hash(k + r * 3) * TAU, d = r * (0.2 + hash(k * 7 + r) * 0.6), gx = cx + Math.cos(a) * d, gy = cy + Math.sin(a) * d; g.fillStyle = '#fff'; g.fillRect(gx - 0.7, gy - 0.2, 1.4, 0.4); g.fillRect(gx - 0.2, gy - 0.7, 0.4, 1.4); }
  g.strokeStyle = 'rgba(58,84,150,.55)'; g.lineWidth = Math.max(1, r * 0.055); g.beginPath(); g.arc(cx, cy, r - g.lineWidth / 2, 0, TAU); g.stroke();
  g.strokeStyle = rim; g.globalAlpha = 0.6; g.lineWidth = Math.max(0.8, r * 0.06); g.beginPath(); g.arc(cx, cy, r - g.lineWidth * 1.6, Math.PI * 0.1, Math.PI * 0.78); g.stroke(); g.globalAlpha = 1;
  return c;
}

export function sphere(g: CanvasRenderingContext2D, x: number, y: number, r: number, base = pal.snow, rim = '#b9d4ff') {
  const rr = r < 6 ? Math.round(r * 4) / 4 : Math.round(r * 2) / 2, key = `s|${rr}|${base}|${rim}`;
  let c = spriteCache.get(key); if (!c) { if (spriteCache.size > 500) spriteCache.clear(); c = renderSphere(rr, base, rim); spriteCache.set(key, c); }
  const k = r / rr, w = c.width / 2 * k; g.drawImage(c, x - w / 2, y - w / 2, w, w);
}

export interface SnowmanLook {
  hat?: 'top' | 'beanie' | 'santa' | 'crown' | 'antlers' | 'none' | 'wizard' | 'pirate' | 'flower';
  hatColor?: string; scarf?: string; nose?: 'carrot' | 'button' | 'coal' | 'none'; arms?: boolean;
  buttons?: number; mood?: 'smile' | 'grin' | 'grump' | 'oh'; tilt?: number; eyeDir?: number; armAngle?: number; held?: string;
  lift?: number; blink?: boolean; accent?: string;
}

const circ = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
function bobble(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) {
  const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.5, x, y, r); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.18)); g.fillStyle = gr; circ(g, x, y, r);
  g.strokeStyle = 'rgba(40,60,120,.4)'; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 6; i++) { const a = i * 1.1; g.fillRect(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, 0.9, 0.9); }
}
function furTrim(g: CanvasRenderingContext2D, x0: number, x1: number, y: number, h: number) {
  g.fillStyle = '#fbfdff'; g.fillRect(x0, y - h / 2, x1 - x0, h); const n = Math.max(3, Math.round((x1 - x0) / 6));
  for (let i = 0; i <= n; i++) { const px = x0 + ((x1 - x0) * i) / n; circ(g, px, y - h / 2 + 0.5, h * 0.55); circ(g, px, y + h / 2 - 0.5, h * 0.55); }
  g.fillStyle = 'rgba(120,150,210,.3)'; g.fillRect(x0, y + h * 0.15, x1 - x0, h * 0.35);
  g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < n; i++) g.fillRect(x0 + ((x1 - x0) * (i + 0.4)) / n, y - h * 0.25, 1.2, 1.2);
}

export function drawHat(g: CanvasRenderingContext2D, kind: string, color: string, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const body = (path: () => void, col: string) => {
    path(); const gr = g.createLinearGradient(-20, 0, 20, 0); gr.addColorStop(0, shade(col, 0.22)); gr.addColorStop(0.35, col); gr.addColorStop(1, shade(col, -0.35)); g.fillStyle = gr; g.fill();
    g.strokeStyle = 'rgba(6,12,36,.7)'; g.lineWidth = 1.2; g.stroke();
  };
  switch (kind) {
    case 'top': {
      g.fillStyle = 'rgba(6,12,36,.3)'; g.beginPath(); g.ellipse(0, 1, 23, 3.5, 0, 0, TAU); g.fill();
      body(() => { g.beginPath(); g.rect(-14, -34, 28, 31); }, color);
      body(() => { g.beginPath(); g.ellipse(0, -3, 23, 4.5, 0, 0, TAU); }, color);
      g.fillStyle = pal.red; g.fillRect(-14, -14, 28, 7); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-14, -14, 28, 2);
      g.fillStyle = pal.gold; g.fillRect(-4, -15, 8, 9); g.fillStyle = pal.ink; g.fillRect(-2, -13, 4, 5);
      g.fillStyle = shade(color, 0.12); g.beginPath(); g.ellipse(0, -34, 14, 3.5, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-11, -31, 3, 15); break;
    }
    case 'beanie': {
      body(() => { g.beginPath(); g.arc(0, -4, 17, Math.PI, 0); g.closePath(); }, color);
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = 1; for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(i * 4.5, -4); g.quadraticCurveTo(i * 4, -12, i * 2.2, -20); g.stroke(); }
      furTrim(g, -19, 19, -3, 9); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-19, 1, 38, 1.5); bobble(g, 0, -22, 6, '#fbfdff'); break;
    }
    case 'santa': {
      body(() => { g.beginPath(); g.moveTo(-17, 0); g.bezierCurveTo(-14, -30, 6, -42, 20, -20); g.lineTo(17, 0); g.closePath(); }, color);
      g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-6, -4); g.quadraticCurveTo(-4, -18, 6, -26); g.moveTo(4, -3); g.quadraticCurveTo(8, -12, 12, -18); g.stroke();
      furTrim(g, -20, 20, -2, 9); bobble(g, 20, -19, 5.5, '#fbfdff'); break;
    }
    case 'crown': {
      body(() => { g.beginPath(); g.moveTo(-16, 0); g.lineTo(-17, -22); g.lineTo(-8, -11); g.lineTo(0, -28); g.lineTo(8, -11); g.lineTo(17, -22); g.lineTo(16, 0); g.closePath(); }, pal.gold);
      g.fillStyle = shade(pal.gold, -0.25); g.fillRect(-16, -5, 32, 5); const gems = [pal.red, pal.teal, '#7aa8ff', pal.red, pal.teal];
      gems.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(-11 + i * 5.5, -2.5, 1.8, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(-11.8 + i * 5.5, -3.4, 0.9, 0.9); });
      for (const [px, py] of [[-17, -22], [0, -28], [17, -22]]) bobble(g, px, py, 2.6, pal.gold); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-13, -18, 2, 10); break;
    }
    case 'antlers': {
      for (const sx of [-1, 1]) {
        g.strokeStyle = '#6a4220'; g.lineCap = 'round'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(sx * 7, -1); g.quadraticCurveTo(sx * 13, -10, sx * 14, -22); g.stroke();
        g.lineWidth = 2.4; g.beginPath(); g.moveTo(sx * 11, -9); g.lineTo(sx * 20, -14); g.moveTo(sx * 13.5, -16); g.lineTo(sx * 8, -26); g.moveTo(sx * 14, -22); g.lineTo(sx * 19, -27); g.stroke();
        g.strokeStyle = '#b07a42'; g.lineWidth = 1; g.beginPath(); g.moveTo(sx * 7.6, -2); g.quadraticCurveTo(sx * 13.4, -10, sx * 14.4, -22); g.stroke();
      } break;
    }
    case 'wizard': {
      body(() => { g.beginPath(); g.moveTo(-18, 0); g.quadraticCurveTo(-6, -20, 8, -43); g.quadraticCurveTo(10, -24, 18, 0); g.closePath(); }, color);
      body(() => { g.beginPath(); g.ellipse(0, -1, 25, 4.5, 0, 0, TAU); }, color);
      g.fillStyle = pal.gold; for (const [px, py, r] of [[-3, -14, 2.6], [7, -26, 2], [4, -6, 1.8]]) { g.save(); g.translate(px, py); g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = (i / 10) * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.fill(); g.restore(); }
      g.fillStyle = pal.gold; g.fillRect(-17, -7, 33, 3); bobble(g, 8, -44, 2.4, pal.gold); break;
    }
    case 'pirate': {
      body(() => { g.beginPath(); g.moveTo(-27, 0); g.quadraticCurveTo(-20, -30, 0, -34); g.quadraticCurveTo(20, -30, 27, 0); g.quadraticCurveTo(0, -8, -27, 0); g.closePath(); }, color);
      g.fillStyle = pal.gold; g.fillRect(-27, -2, 54, 1.2); g.fillStyle = pal.snow; circ(g, 0, -18, 4.2); g.fillRect(-3, -15, 6, 3); g.fillStyle = color; circ(g, -1.6, -18.4, 1); circ(g, 1.6, -18.4, 1);
      g.strokeStyle = pal.snow; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-8, -10); g.lineTo(8, -12); g.moveTo(-8, -12); g.lineTo(8, -10); g.stroke(); break;
    }
    case 'flower': {
      for (let i = 0; i < 5; i++) { const px = -16 + i * 8, py = -4 - Math.abs(2 - i) * 1.5; g.fillStyle = '#2f9e6a'; g.fillRect(px - 0.8, py, 1.6, 6); for (let k = 0; k < 6; k++) { g.fillStyle = i % 2 ? pal.pink : '#fff4c4'; circ(g, px + Math.cos(k * 1.05) * 4.2, py + Math.sin(k * 1.05) * 4.2, 3.1); } g.fillStyle = i % 2 ? pal.gold : pal.orange; circ(g, px, py, 2.4); }
      break;
    }
  }
  g.restore();
}

export function drawSnowman(g: CanvasRenderingContext2D, x: number, y: number, s: number, look: SnowmanLook = {}) {
  const r1 = 26 * s, r2 = 19 * s, r3 = 14 * s;
  const lift = look.lift ?? 0;
  g.save(); g.translate(x, y - lift);
  // layered contact shadow: tight dark core + wide soft penumbra, shrinks as the snowman hops
  const sh = Math.max(0.4, 1 - lift / (60 * s)); const sg = g.createRadialGradient(0, lift + 2 * s, 1, 0, lift + 2 * s, r1 * 1.2 * sh);
  sg.addColorStop(0, 'rgba(18,30,80,.5)'); sg.addColorStop(0.55, 'rgba(18,30,80,.22)'); sg.addColorStop(1, 'rgba(18,30,80,0)');
  g.fillStyle = sg; g.save(); g.translate(0, lift + 2 * s); g.scale(1, 0.3); g.beginPath(); g.arc(0, 0, r1 * 1.2 * sh, 0, TAU); g.restore(); g.fill();
  g.rotate(look.tilt ?? 0);
  const y1 = -r1, y2 = -2 * r1 - r2 * 0.65, y3 = y2 - r2 - r3 * 0.55;
  if (look.arms !== false) {
    const aa = look.armAngle ?? 0.5; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const sx of [-1, 1]) {
      const k = sx === 1 ? aa : 0.6, x0 = sx * r2 * 0.78, ex = sx * (r2 + 26 * s), ey = y2 - 20 * s * k;
      for (const [w, col] of [[3.6 * s, '#3f2814'], [2.4 * s, '#7a4e28'], [0.9 * s, '#a97a48']] as [number, string][]) {
        g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y2); g.quadraticCurveTo(sx * (r2 + 10 * s), y2 - 6 * s * k - 3 * s, ex, ey); g.stroke();
        if (w > 1) { g.beginPath(); g.moveTo(sx * (r2 + 14 * s), y2 - 8 * s * k - 1.5 * s); g.lineTo(sx * (r2 + 22 * s), y2 - 1 * s); g.moveTo(sx * (r2 + 19 * s), y2 - 13 * s * k - 2 * s); g.lineTo(sx * (r2 + 26 * s), y2 - 15 * s * k - 8 * s * 0.4); g.stroke(); }
      }
    }
  }
  sphere(g, 0, y1, r1); sphere(g, 0, y2, r2); sphere(g, 0, y3, r3);
  // soft seams where the balls meet
  g.fillStyle = 'rgba(70,96,170,.25)'; g.beginPath(); g.ellipse(0, y2 + r2 * 0.92, r2 * 0.7, 2.2 * s, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, y3 + r3 * 0.9, r3 * 0.7, 1.8 * s, 0, 0, TAU); g.fill();
  const nb = look.buttons ?? 2;
  for (let i = 0; i < nb; i++) { const bx = 0, by = y2 - 6 * s + i * 9 * s; const cg = g.createRadialGradient(bx - 0.8 * s, by - 0.9 * s, 0.2, bx, by, 3 * s); cg.addColorStop(0, '#6a7a9a'); cg.addColorStop(0.4, '#1d2338'); cg.addColorStop(1, '#080c1a'); g.fillStyle = cg; circ(g, bx, by, 2.8 * s); g.fillStyle = 'rgba(255,255,255,.7)'; circ(g, bx - 0.9 * s, by - 1 * s, 0.7 * s); }
  const ed = (look.eyeDir ?? 0) * 1.5 * s;
  // cheeks
  const ck = g.createRadialGradient(0, 0, 0.5, 0, 0, 4.4 * s); ck.addColorStop(0, 'rgba(255,110,140,.5)'); ck.addColorStop(1, 'rgba(255,110,140,0)'); g.fillStyle = ck;
  for (const sx of [-1, 1]) { g.save(); g.translate(sx * 9.5 * s + ed * 1.1, y3 + 3.5 * s); g.beginPath(); g.arc(0, 0, 4.4 * s, 0, TAU); g.fill(); g.restore(); }
  // eyes: coal pebbles with catch-lights; brows follow the mood
  const m = look.mood ?? 'smile';
  if (!look.blink) {
    for (const sx of [-1, 1]) {
      const ex = sx * 5 * s + ed, ey = y3 - 3 * s, cg = g.createRadialGradient(ex - 0.6 * s, ey - 0.8 * s, 0.2, ex, ey, 2.8 * s); cg.addColorStop(0, '#4a5470'); cg.addColorStop(0.5, '#12182c'); cg.addColorStop(1, '#05070f'); g.fillStyle = cg; g.beginPath(); g.ellipse(ex, ey, 2.4 * s, 2.7 * s, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff'; circ(g, ex - 0.8 * s, ey - 1 * s, 0.85 * s); g.fillStyle = 'rgba(255,255,255,.5)'; circ(g, ex + 0.8 * s, ey + 0.9 * s, 0.4 * s);
    }
  } else { g.strokeStyle = pal.ink; g.lineWidth = 1.2 * s; g.beginPath(); g.arc(-5 * s + ed, y3 - 3 * s, 2.2 * s, 0.15, Math.PI - 0.15); g.arc(5 * s + ed, y3 - 3 * s, 2.2 * s, 0.15, Math.PI - 0.15); g.stroke(); }
  g.strokeStyle = '#3a2a1c'; g.lineWidth = 1.1 * s; g.lineCap = 'round';
  for (const sx of [-1, 1]) { g.beginPath(); const bx = sx * 5 * s + ed, by = y3 - 7.6 * s; if (m === 'grump') { g.moveTo(bx - sx * 3 * s, by - 1.4 * s); g.lineTo(bx + sx * 2 * s, by + 1.2 * s); } else if (m === 'oh') { g.moveTo(bx - 2.5 * s, by - 0.6 * s); g.quadraticCurveTo(bx, by - 2.4 * s, bx + 2.5 * s, by - 0.6 * s); } else { g.moveTo(bx - 2.5 * s, by); g.quadraticCurveTo(bx, by - 1.4 * s, bx + 2.5 * s, by); } g.stroke(); }
  // nose
  const nose = look.nose ?? 'carrot';
  if (nose === 'carrot') {
    const dir = look.eyeDir || 0.6, len = 15 * s * dir, nx = ed, ny = y3; const cg = g.createLinearGradient(0, ny, 0, ny + 5 * s); cg.addColorStop(0, '#ffb25a'); cg.addColorStop(0.5, pal.orange); cg.addColorStop(1, '#c4561a');
    g.fillStyle = cg; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + len, ny + 3.2 * s); g.lineTo(nx, ny + 5.4 * s); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(150,60,10,.55)'; g.lineWidth = 0.7 * s; for (let i = 1; i < 4; i++) { const t = i / 4; g.beginPath(); g.moveTo(nx + len * t, ny + 3.2 * s * t + 0.3 * s); g.lineTo(nx + len * t * 0.96, ny + 5.4 * s - (5.4 - 3.2) * s * t - 0.3 * s); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(nx + 1 * s, ny + 0.9 * s); g.lineTo(nx + len * 0.8, ny + 3 * s); g.lineTo(nx + 1 * s, ny + 1.8 * s); g.fill();
  } else if (nose === 'button') { const cg = g.createRadialGradient(ed - 1 * s, y3 + 1 * s, 0.3, ed, y3 + 2 * s, 3.4 * s); cg.addColorStop(0, '#ff9aa8'); cg.addColorStop(1, '#a8182c'); g.fillStyle = cg; circ(g, ed, y3 + 2 * s, 3.2 * s); }
  else if (nose === 'coal') { const cg = g.createRadialGradient(ed - 0.8 * s, y3 + 1 * s, 0.2, ed, y3 + 2 * s, 3 * s); cg.addColorStop(0, '#59647f'); cg.addColorStop(1, '#070a14'); g.fillStyle = cg; circ(g, ed, y3 + 2 * s, 2.8 * s); }
  // mouth: row of coal pebbles that follow the mood curve
  const pts = (cx: number, cy: number, r: number, a0: number, a1: number, n: number) => { g.fillStyle = '#10162a'; for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / (n - 1); const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; g.beginPath(); g.ellipse(px, py, 0.95 * s, 0.85 * s, 0, 0, TAU); g.fill(); } g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < n; i++) { const a = a0 + ((a1 - a0) * i) / (n - 1); g.fillRect(cx + Math.cos(a) * r - 0.5 * s, cy + Math.sin(a) * r - 0.6 * s, 0.5 * s, 0.5 * s); } };
  if (m === 'smile') pts(ed, y3 + 5 * s, 5.2 * s, 0.35, Math.PI - 0.35, 5);
  else if (m === 'grin') { g.fillStyle = '#2a0f1e'; g.beginPath(); g.arc(ed, y3 + 4.5 * s, 6.2 * s, 0.1, Math.PI - 0.1); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.fillRect(ed - 5 * s, y3 + 4.6 * s, 10 * s, 1.5 * s); g.fillStyle = '#ff6a88'; g.beginPath(); g.ellipse(ed, y3 + 9.6 * s, 2.6 * s, 1.3 * s, 0, 0, TAU); g.fill(); }
  else if (m === 'grump') pts(ed, y3 + 11.5 * s, 5 * s, Math.PI + 0.4, TAU - 0.4, 5);
  else { g.fillStyle = '#2a0f1e'; g.beginPath(); g.ellipse(ed, y3 + 8 * s, 2.3 * s, 2.9 * s, 0, 0, TAU); g.fill(); g.strokeStyle = '#10162a'; g.lineWidth = 0.9 * s; g.stroke(); }
  if (look.scarf) {
    const sc = look.scarf, sy = y3 + r3 * 0.58, w = r3 * 1.95;
    const grd = g.createLinearGradient(0, sy, 0, sy + 7 * s); grd.addColorStop(0, shade(sc, 0.2)); grd.addColorStop(1, shade(sc, -0.28));
    g.fillStyle = grd; g.beginPath(); g.moveTo(-w / 2, sy); g.quadraticCurveTo(0, sy + 4.5 * s, w / 2, sy); g.lineTo(w / 2 + 1 * s, sy + 6 * s); g.quadraticCurveTo(0, sy + 11 * s, -w / 2 - 1 * s, sy + 6 * s); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(6,12,36,.5)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 0.8; for (let i = -4; i <= 4; i++) { g.beginPath(); g.moveTo(i * 3.4 * s, sy + 1.2 * s + Math.abs(i) * 0.15 * s); g.lineTo(i * 3.4 * s + 1.8 * s, sy + 8 * s); g.stroke(); }
    if (look.accent) { g.fillStyle = look.accent; for (let i = -4; i <= 4; i += 2) g.fillRect(i * 3.4 * s - 1 * s, sy + 1.5 * s, 2.2 * s, 7 * s); }
    const tx = r3 * 0.35; g.fillStyle = grd; g.beginPath(); g.moveTo(tx, sy + 4 * s); g.lineTo(tx + 8 * s, sy + 5 * s); g.lineTo(tx + 9.5 * s, sy + 24 * s); g.lineTo(tx + 1.5 * s, sy + 23 * s); g.closePath(); g.fill(); g.strokeStyle = 'rgba(6,12,36,.5)'; g.stroke();
    if (look.accent) { g.fillStyle = look.accent; g.fillRect(tx + 1 * s, sy + 12 * s, 8.4 * s, 2.4 * s); }
    g.strokeStyle = shade(sc, -0.1); g.lineWidth = 0.9; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(tx + 1.8 * s + i * 1.4 * s, sy + 23 * s); g.lineTo(tx + 1.6 * s + i * 1.4 * s, sy + 26 * s); g.stroke(); }
    g.fillStyle = shade(sc, -0.12); circ(g, tx + 1 * s, sy + 4 * s, 3.2 * s); g.fillStyle = 'rgba(255,255,255,.3)'; circ(g, tx + 0.2 * s, sy + 3.2 * s, 1.1 * s);
  }
  if (look.hat && look.hat !== 'none') drawHat(g, look.hat, look.hatColor ?? pal.ink, 0, y3 - r3 * 0.55, s);
  g.restore();
}

export function drawTree(g: CanvasRenderingContext2D, x: number, y: number, s = 1, snowy = true, lights = false, t = 0) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(10,20,60,.28)'; g.beginPath(); g.ellipse(0, 6, 34, 6, 0, 0, TAU); g.fill();
  const tg = g.createLinearGradient(-6, 0, 6, 0); tg.addColorStop(0, '#3a2412'); tg.addColorStop(0.5, '#6b4423'); tg.addColorStop(1, '#2e1c0e'); g.fillStyle = tg; g.fillRect(-5, -10, 10, 16);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.8; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-3 + i * 2, -9); g.lineTo(-3.5 + i * 2, 5); g.stroke(); }
  for (let i = 0; i < 4; i++) {
    const w = 36 - i * 7.5, yy = -10 - i * 20, h = 32, c0 = i % 2 ? '#1f7a50' : '#2a9660';
    const bg = g.createLinearGradient(-w, 0, w, 0); bg.addColorStop(0, shade(c0, 0.18)); bg.addColorStop(0.5, c0); bg.addColorStop(1, shade(c0, -0.4));
    g.fillStyle = bg; g.beginPath(); g.moveTo(0, yy - h); g.lineTo(w, yy - 2);
    const sc = 5; for (let k = 1; k <= sc; k++) { const x1 = w - (2 * w * k) / sc, x0 = w - (2 * w * (k - 1)) / sc; g.quadraticCurveTo((x0 + x1) / 2, yy + 5, x1, yy - 2); }
    g.lineTo(-w, yy - 2); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(6,30,24,.5)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = 'rgba(10,50,34,.55)'; g.lineWidth = 1; for (let k = -3; k <= 3; k++) { g.beginPath(); g.moveTo(k * w * 0.24, yy - 2); g.lineTo(k * w * 0.12, yy - h * 0.55); g.stroke(); }
    g.strokeStyle = 'rgba(120,220,160,.35)'; for (let k = 0; k < 9; k++) { const px = -w * 0.8 + k * w * 0.2; g.beginPath(); g.moveTo(px, yy - 3); g.lineTo(px - 2, yy - 8); g.stroke(); }
    if (snowy) {
      g.fillStyle = '#f6faff'; g.beginPath(); g.moveTo(0, yy - h); g.lineTo(w * 0.58, yy - h * 0.38); g.quadraticCurveTo(w * 0.38, yy - h * 0.3, w * 0.28, yy - h * 0.4); g.quadraticCurveTo(w * 0.1, yy - h * 0.2, -w * 0.1, yy - h * 0.38); g.quadraticCurveTo(-w * 0.32, yy - h * 0.22, -w * 0.58, yy - h * 0.38); g.closePath(); g.fill();
      g.fillStyle = 'rgba(130,160,220,.4)'; g.beginPath(); g.moveTo(w * 0.58, yy - h * 0.38); g.quadraticCurveTo(w * 0.38, yy - h * 0.3, w * 0.28, yy - h * 0.4); g.lineTo(w * 0.3, yy - h * 0.44); g.closePath(); g.fill();
      g.fillStyle = '#fff'; for (let k = 0; k < 3; k++) circ(g, -w * 0.7 + k * w * 0.7, yy - 3, 2.2);
    }
  }
  const sy = -10 - 4 * 20 + 1; g.save(); g.translate(0, sy - 20); g.fillStyle = pal.gold; g.shadowColor = pal.gold; g.shadowBlur = 8; g.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? 3 : 7, a = (i / 10) * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr + 6); } g.fill(); g.restore();
  const orn = [pal.red, pal.gold, '#7aa8ff', pal.pink];
  for (let i = 0; i < 9; i++) { const lx = Math.sin(i * 2.1) * (24 - i * 2.2), ly = -18 - i * 9; g.fillStyle = orn[i % 4]; circ(g, lx, ly, 2.4); g.fillStyle = 'rgba(255,255,255,.7)'; circ(g, lx - 0.7, ly - 0.8, 0.8); }
  if (lights) for (let i = 0; i < 9; i++) {
    const a = i * 1.7, lx = Math.sin(a) * (24 - i * 2), ly = -16 - i * 8, c = [pal.red, pal.gold, pal.teal][i % 3], al = 0.6 + 0.4 * Math.sin(t * 4 + i);
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = al * 0.5; const gl = g.createRadialGradient(lx, ly, 0.5, lx, ly, 9); gl.addColorStop(0, c); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(lx - 9, ly - 9, 18, 18); g.restore();
    g.fillStyle = c; g.globalAlpha = al; circ(g, lx, ly, 2.2); g.globalAlpha = 1;
  }
  g.globalAlpha = 1; g.restore();
}

export function drawGift(g: CanvasRenderingContext2D, x: number, y: number, s = 1, color = pal.red, ribbon = pal.gold) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = 'rgba(10,20,60,.3)'; g.beginPath(); g.ellipse(0, 11, 13, 3.2, 0, 0, TAU); g.fill();
  const bg = g.createLinearGradient(-10, 0, 10, 0); bg.addColorStop(0, shade(color, 0.25)); bg.addColorStop(0.45, color); bg.addColorStop(1, shade(color, -0.4));
  g.fillStyle = bg; g.fillRect(-10, -10, 20, 20);
  g.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) if ((i + k) % 2 === 0) g.fillRect(-9 + i * 5, -9 + k * 5, 2.5, 2.5);
  g.fillStyle = shade(color, 0.12); g.fillRect(-11.5, -12, 23, 5); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-10, -7, 20, 1.5);
  const rg = g.createLinearGradient(-2.5, 0, 2.5, 0); rg.addColorStop(0, shade(ribbon, 0.3)); rg.addColorStop(1, shade(ribbon, -0.3)); g.fillStyle = rg; g.fillRect(-2.5, -12, 5, 22); g.fillRect(-11.5, -2, 23, 4);
  for (const sx of [-1, 1]) { g.save(); g.translate(sx * 5, -14); g.rotate(sx * 0.5); g.fillStyle = rg; g.beginPath(); g.ellipse(0, 0, 5.2, 3.2, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.8; g.stroke(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(sx * 0.5, 0.5, 2.2, 1.2, 0, 0, TAU); g.fill(); g.restore(); }
  g.fillStyle = ribbon; circ(g, 0, -13, 2.6); g.fillStyle = 'rgba(255,255,255,.6)'; circ(g, -0.7, -13.8, 0.8);
  g.strokeStyle = 'rgba(6,12,36,.6)'; g.lineWidth = 1; g.strokeRect(-10, -10, 20, 20);
  g.restore();
}

export function drawStar(g: CanvasRenderingContext2D, x: number, y: number, r: number, color = pal.gold, rot = 0) {
  g.save(); g.translate(x, y); g.rotate(rot);
  const gl = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.7); gl.addColorStop(0, 'rgba(255,230,150,.35)'); gl.addColorStop(1, 'rgba(255,230,150,0)'); g.fillStyle = gl; g.fillRect(-r * 1.7, -r * 1.7, r * 3.4, r * 3.4);
  const pts: [number, number][] = []; for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = (i / 10) * TAU - Math.PI / 2; pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
  const gr = g.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.05, 0, 0, r); gr.addColorStop(0, shade(color, 0.7)); gr.addColorStop(0.5, color); gr.addColorStop(1, shade(color, -0.3));
  g.fillStyle = gr; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
  if (r > 5) { g.strokeStyle = 'rgba(120,70,0,.45)'; g.lineWidth = Math.max(0.6, r * 0.05); for (let i = 0; i < 10; i += 2) { g.beginPath(); g.moveTo(0, 0); g.lineTo(pts[i][0], pts[i][1]); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.closePath(); g.fill(); g.strokeStyle = 'rgba(120,70,0,.55)'; g.lineWidth = Math.max(0.8, r * 0.06); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke(); }
  g.restore();
}

export function drawCandyCane(g: CanvasRenderingContext2D, x: number, y: number, h: number) {
  g.save(); g.translate(x, y); g.lineCap = 'round';
  const path = () => { g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -h); g.arc(8, -h, 8, Math.PI, 0.1 * Math.PI, false); };
  g.strokeStyle = 'rgba(6,12,36,.7)'; g.lineWidth = 11; path(); g.stroke();
  g.strokeStyle = pal.snow; g.lineWidth = 8.5; path(); g.stroke();
  g.strokeStyle = '#d82a44'; g.lineWidth = 8.5; g.setLineDash([5, 8]); path(); g.stroke(); g.setLineDash([]);
  g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 1.6; g.save(); g.translate(-2, 0); path(); g.stroke(); g.restore();
  g.strokeStyle = 'rgba(80,0,20,.3)'; g.lineWidth = 1.6; g.save(); g.translate(2.5, 0); path(); g.stroke(); g.restore();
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
      const gr = cg.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, top); gr.addColorStop(0.65, bottom); gr.addColorStop(1, bottom);
      cg.fillStyle = gr; cg.fillRect(0, 0, W, H);
      const r = mulberry32(key.length * 97 + 5); cg.fillStyle = '#fff';
      for (let i = 0; i < 200; i++) { cg.globalAlpha = 0.2 + r() * 0.7; cg.beginPath(); cg.arc(r() * W, r() * H * 0.75, r() * 1.3 + 0.3, 0, TAU); cg.fill(); }
      // moon with halo
      const mx = 160 + r() * (W - 320), my = 90 + r() * 70;
      const halo = cg.createRadialGradient(mx, my, 6, mx, my, 120); halo.addColorStop(0, 'rgba(255,248,220,.45)'); halo.addColorStop(1, 'rgba(255,248,220,0)');
      cg.globalAlpha = 1; cg.fillStyle = halo; cg.fillRect(mx - 130, my - 130, 260, 260);
      cg.fillStyle = '#fff8e0'; cg.beginPath(); cg.arc(mx, my, 24, 0, TAU); cg.fill(); cg.fillStyle = 'rgba(200,190,160,.35)'; cg.beginPath(); cg.arc(mx - 7, my - 4, 5, 0, TAU); cg.arc(mx + 8, my + 8, 3.5, 0, TAU); cg.fill();
      // distant mountain ridge
      cg.fillStyle = 'rgba(8,14,40,.55)'; cg.beginPath(); cg.moveTo(0, H);
      for (let x = 0; x <= W; x += 16) cg.lineTo(x, H * 0.68 - Math.abs(Math.sin(x * 0.006 + r() * 0.02) * 120) - Math.sin(x * 0.019) * 24); cg.lineTo(W, H); cg.fill();
      cg.fillStyle = 'rgba(255,255,255,.12)'; for (let x = 0; x < W; x += 64) { cg.beginPath(); cg.moveTo(x, H * 0.68 - Math.abs(Math.sin(x * 0.006) * 120) - Math.sin(x * 0.019) * 24); cg.lineTo(x + 8, H * 0.68 - Math.abs(Math.sin((x + 8) * 0.006) * 120) - Math.sin((x + 8) * 0.019) * 24 + 18); cg.lineTo(x - 8, H * 0.68 - Math.abs(Math.sin((x - 8) * 0.006) * 120) - Math.sin((x - 8) * 0.019) * 24 + 18); cg.fill(); }
    }
    cache.set(k, c);
  }
  g.drawImage(c, 0, 0);
  // twinkles
  g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { const sx = (i * 997) % W, sy = (i * 463) % (H * 0.6); g.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * (1 + (i % 5) * 0.4) + i)); g.fillRect(sx, sy, 2, 2); }
  g.globalAlpha = 1;
  if (aurora) {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let b = 0; b < 3; b++) {
      const col = b === 1 ? '255,143,184' : b === 2 ? '120,160,255' : '59,227,197';
      for (let x = 0; x < W; x += 14) {
        const top2 = 40 + b * 30 + Math.sin(x * 0.006 + t * 0.35 + b * 1.7) * 55, h = 110 + Math.sin(x * 0.011 + t * 0.5 + b) * 50;
        const gr = g.createLinearGradient(0, top2, 0, top2 + h); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.35, `rgba(${col},${0.1 + 0.04 * Math.sin(x * 0.02 + t)})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.fillRect(x, top2, 15, h);
      }
    }
    g.restore();
  }
}

export function vignette(g: CanvasRenderingContext2D, strength = 0.5) {
  const gr = g.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.98);
  gr.addColorStop(0, 'rgba(5,10,30,0)'); gr.addColorStop(1, `rgba(5,10,30,${strength})`);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // gentle color grade: cool shadows top, warm glow bottom
  const gg = g.createLinearGradient(0, 0, 0, H); gg.addColorStop(0, 'rgba(40,70,160,.07)'); gg.addColorStop(0.6, 'rgba(0,0,0,0)'); gg.addColorStop(1, 'rgba(255,170,90,.06)');
  g.fillStyle = gg; g.fillRect(0, 0, W, H);
}

export function rrect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, _r?: number) {
  g.beginPath(); g.rect(x, y, w, h);
}

/** Distant village silhouette with glowing windows, drawn along baseline y. */
export function village(g: CanvasRenderingContext2D, y: number, t: number, seed = 3, scale = 1, shift = 0) {
  const r = mulberry32(seed);
  for (let i = 0; i < 9; i++) {
    const w = (60 + r() * 50) * scale, h = (40 + r() * 36) * scale, x = ((i * 150 * scale + r() * 40 + shift) % (W + 200)) - 100;
    g.fillStyle = '#1c2450'; g.fillRect(x, y - h, w, h);
    g.fillStyle = '#e9f1ff'; g.beginPath(); g.moveTo(x - 6, y - h); g.lineTo(x + w / 2, y - h - 30 * scale); g.lineTo(x + w + 6, y - h); g.closePath(); g.fill();
    g.fillStyle = '#2e3970'; g.fillRect(x + w * 0.72, y - h - 22 * scale, 9 * scale, 22 * scale);
    for (let k = 0; k < 2; k++) {
      const wx = x + w * (0.18 + k * 0.42), wy = y - h * 0.7, flick = 0.85 + 0.15 * Math.sin(t * 3 + i * 2 + k);
      const gl = g.createRadialGradient(wx + 5, wy + 6, 1, wx + 5, wy + 6, 30 * scale); gl.addColorStop(0, `rgba(255,200,110,${0.5 * flick})`); gl.addColorStop(1, 'rgba(255,200,110,0)');
      g.fillStyle = gl; g.fillRect(wx - 30, wy - 28, 70 * scale, 70 * scale);
      g.fillStyle = `rgba(255,214,130,${flick})`; g.fillRect(wx, wy, 10 * scale, 12 * scale);
    }
  }
}

/** Strings of colored bulbs sagging across the top of the screen. */
export function stringLights(g: CanvasRenderingContext2D, t: number, y = 14, n = 2) {
  const cols = ['#ff5a6e', '#ffd36b', '#3be3c5', '#7aa8ff', '#ff8fb8'];
  for (let s = 0; s < n; s++) {
    const y0 = y + s * 22; g.strokeStyle = 'rgba(10,15,30,.6)'; g.lineWidth = 2; g.beginPath();
    for (let x = 0; x <= W; x += 20) { const yy = y0 + Math.sin((x / W) * Math.PI * 4 + s) * 8 + 10 * Math.sin((x / W) * Math.PI); if (x) g.lineTo(x, yy); else g.moveTo(x, yy); } g.stroke();
    for (let x = 10; x <= W; x += 46) {
      const yy = y0 + Math.sin((x / W) * Math.PI * 4 + s) * 8 + 10 * Math.sin((x / W) * Math.PI) + 6, c = cols[(Math.floor(x / 46) + s) % cols.length], a = 0.55 + 0.45 * Math.sin(t * 3 + x * 0.05 + s);
      g.save(); g.globalCompositeOperation = 'lighter'; const gl = g.createRadialGradient(x, yy, 1, x, yy, 16); gl.addColorStop(0, c); gl.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a * 0.55; g.fillStyle = gl; g.fillRect(x - 16, yy - 16, 32, 32); g.restore();
      g.fillStyle = c; g.globalAlpha = 0.6 + a * 0.4; g.beginPath(); g.ellipse(x, yy, 3, 4.5, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Creature kit: shaded blobs, eyes, wings and horns shared by every 2D enemy.
// ---------------------------------------------------------------------------------------------
export function blob(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, col: string, line = 'rgba(8,10,30,.85)') {
  const gr = g.createRadialGradient(x - rx * 0.4, y - ry * 0.45, Math.min(rx, ry) * 0.1, x, y, Math.max(rx, ry) * 1.05);
  gr.addColorStop(0, shade(col, 0.5)); gr.addColorStop(0.45, col); gr.addColorStop(1, shade(col, -0.5));
  g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill();
  g.save(); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.clip();
  g.fillStyle = 'rgba(0,0,0,.14)'; g.beginPath(); g.ellipse(x + rx * 0.2, y + ry * 0.55, rx * 1.1, ry * 0.7, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.5, rx * 0.4, ry * 0.2, -0.5, 0, TAU); g.fill();
  if (rx > 9) { g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < Math.min(30, rx); i++) g.fillRect(x + (hash(i * 1.7 + rx) - 0.5) * rx * 1.8, y + (hash(i * 5.3 + ry) - 0.5) * ry * 1.8, 1.4, 1.4); }
  g.restore(); g.strokeStyle = line; g.lineWidth = Math.max(1.2, Math.min(rx, ry) * 0.1); g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.stroke();
}
export function eyes(g: CanvasRenderingContext2D, x: number, y: number, gap: number, r: number, look = 0, angry = true, iris = '#1a1226') {
  for (const sx of [-1, 1]) {
    const ex = x + sx * gap; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, y, r, r * 1.1, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(8,10,30,.8)'; g.lineWidth = Math.max(1, r * 0.22); g.stroke();
    g.fillStyle = iris; g.beginPath(); g.arc(ex + look * r * 0.35, y + r * 0.1, r * 0.55, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ex + look * r * 0.35 - r * 0.2, y - r * 0.15, r * 0.2, 0, TAU); g.fill();
    if (angry) { g.strokeStyle = 'rgba(8,10,30,.9)'; g.lineWidth = Math.max(1.4, r * 0.35); g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - sx * r * 1.3, y - r * 1.7 + 0); g.lineTo(ex + sx * r * 0.9, y - r * 0.85); g.stroke(); }
  }
}
export function horn(g: CanvasRenderingContext2D, x: number, y: number, h: number, w: number, lean: number, col = '#e8dcc0') {
  const gr = g.createLinearGradient(x - w, y, x + w, y); gr.addColorStop(0, shade(col, 0.3)); gr.addColorStop(1, shade(col, -0.35)); g.fillStyle = gr;
  g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.3 + lean * 0.5, y - h * 0.6, x + lean, y - h); g.quadraticCurveTo(x + w * 0.4 + lean * 0.5, y - h * 0.5, x + w, y); g.closePath(); g.fill(); g.strokeStyle = 'rgba(8,10,30,.7)'; g.lineWidth = 1.2; g.stroke();
}
export function wing(g: CanvasRenderingContext2D, x: number, y: number, len: number, flap: number, dir: number, col: string) {
  g.save(); g.translate(x, y); g.scale(dir, 1); g.rotate(flap * 0.04);
  const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, shade(col, -0.2)); gr.addColorStop(1, shade(col, 0.25)); g.fillStyle = gr;
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -len * 0.5 + flap, len, -len * 0.2 + flap * 1.2); g.quadraticCurveTo(len * 0.8, len * 0.1, len * 0.7, len * 0.15); g.quadraticCurveTo(len * 0.55, len * 0.05, len * 0.4, len * 0.25); g.quadraticCurveTo(len * 0.2, len * 0.1, 0, len * 0.2); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(8,10,30,.8)'; g.lineWidth = 1.4; g.stroke(); g.strokeStyle = 'rgba(8,10,30,.45)'; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(len * (0.45 + i * 0.18), -len * 0.18 + flap * 0.6 + i * len * 0.12); g.stroke(); }
  g.restore();
}
export function fangs(g: CanvasRenderingContext2D, x: number, y: number, w: number, n = 4) {
  g.fillStyle = '#240a14'; g.beginPath(); g.ellipse(x, y, w, w * 0.45, 0, 0, TAU); g.fill();
  g.fillStyle = '#fff'; for (let i = 0; i < n; i++) { const fx = x - w * 0.8 + ((w * 1.6) * (i + 0.5)) / n; g.beginPath(); g.moveTo(fx - w * 0.12, y - w * 0.3); g.lineTo(fx + w * 0.12, y - w * 0.3); g.lineTo(fx, y + w * (i % 2 ? 0.1 : 0.3)); g.closePath(); g.fill(); }
}
