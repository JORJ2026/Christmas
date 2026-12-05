import { W, H, TAU } from './util';
import { pal } from './gfx';
import type { Engine } from './engine';

export function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, size = 20, color = '#fff', align: CanvasTextAlign = 'left', bold = false, outline = false) {
  g.font = `${bold ? 'bold ' : ''}${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  g.textAlign = align; g.textBaseline = 'alphabetic';
  if (outline) { g.lineWidth = 4; g.strokeStyle = 'rgba(8,16,44,.85)'; g.strokeText(s, x, y); }
  g.fillStyle = color; g.fillText(s, x, y);
}

export function wrap(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, lh: number, size = 20, color = '#fff', align: CanvasTextAlign = 'left') {
  g.font = `${size}px system-ui, sans-serif`;
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > maxW && line) { text(g, line, x, yy, size, color, align); line = w; yy += lh; } else line = t;
  }
  if (line) text(g, line, x, yy, size, color, align);
  return yy + lh;
}

/** iOS design tokens. Corners stay square everywhere. */
export const ios = { blue: '#0a84ff', green: '#30d158', red: '#ff453a', orange: '#ff9f0a', fill: 'rgba(118,118,128,.36)', glass: 'rgba(32,34,48,.8)', sep: 'rgba(255,255,255,.16)', label2: 'rgba(235,235,245,.6)' };

/** Frosted-glass sheet with a hairline border, like an iOS modal card. */
export function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.85) {
  g.save(); g.shadowColor = 'rgba(0,0,10,.5)'; g.shadowBlur = 28; g.shadowOffsetY = 10;
  g.fillStyle = `rgba(30,32,48,${Math.min(0.96, alpha + 0.04)})`; g.fillRect(x, y, w, h); g.restore();
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(255,255,255,.1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.03)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.strokeStyle = ios.sep; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, y, w, 1);
}

/** iOS navigation bar: centered title, optional "‹ Back" action on the left. Returns nothing; register back via ui.button. */
export function navBar(g: CanvasRenderingContext2D, x: number, y: number, w: number, title: string, right?: string) {
  g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x, y, w, 52); g.fillStyle = ios.sep; g.fillRect(x, y + 52, w, 1);
  text(g, title, x + w / 2, y + 34, 19, '#fff', 'center', true); if (right) text(g, right, x + w - 16, y + 33, 16, ios.label2, 'right');
}

/** Grouped-list container: one glass block with hairline separators between rows. */
export function group(g: CanvasRenderingContext2D, x: number, y: number, w: number, rows: number, rowH = 46) {
  g.fillStyle = 'rgba(118,118,128,.2)'; g.fillRect(x, y, w, rows * rowH); g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, rows * rowH - 1);
  g.fillStyle = ios.sep; for (let i = 1; i < rows; i++) g.fillRect(x + 16, y + i * rowH, w - 16, 1);
}

/** Frosted status strip used for every in-game HUD bar (top=true draws a hairline under it, otherwise above). */
export function hudStrip(g: CanvasRenderingContext2D, y: number, h: number, top = true) {
  g.fillStyle = 'rgba(24,26,40,.82)'; g.fillRect(0, y, W, h); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, y, W, h);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, top ? y + h - 1 : y, W, 1);
}
/** Small glass pill for toasts and counters. */
export function pill(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  g.save(); g.shadowColor = 'rgba(0,0,10,.45)'; g.shadowBlur = 16; g.shadowOffsetY = 4; g.fillStyle = 'rgba(32,34,48,.9)'; g.fillRect(x, y, w, h); g.restore(); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

export function sectionHeader(g: CanvasRenderingContext2D, x: number, y: number, s: string) { text(g, s.toUpperCase(), x + 16, y, 12, ios.label2, 'left', true); }

export function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, v: number, color: string, bg = 'rgba(0,0,0,.45)') {
  g.fillStyle = bg; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (v > 0) { const fw = Math.max(2, (w - 2) * Math.min(1, v)); g.fillStyle = color; g.fillRect(x + 1, y + 1, fw, h - 2); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 1, y + 1, fw, Math.max(1, (h - 2) * 0.35)); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 1, y + h - 3, fw, 2); }
}

export function hearts(g: CanvasRenderingContext2D, x: number, y: number, n: number, max: number) {
  for (let i = 0; i < max; i++) {
    const hx = x + i * 30, on = i < n; const path = () => { g.beginPath(); g.moveTo(hx, y + 6); g.bezierCurveTo(hx - 12, y - 6, hx - 14, y + 12, hx, y + 20); g.bezierCurveTo(hx + 14, y + 12, hx + 12, y - 6, hx, y + 6); g.closePath(); };
    path(); if (on) { const gr = g.createLinearGradient(hx - 12, y - 4, hx + 10, y + 20); gr.addColorStop(0, '#ff8a9c'); gr.addColorStop(0.5, pal.bad); gr.addColorStop(1, '#8a1a2c'); g.fillStyle = gr; } else g.fillStyle = 'rgba(255,255,255,.14)';
    g.fill(); g.strokeStyle = on ? 'rgba(60,0,16,.8)' : 'rgba(255,255,255,.25)'; g.lineWidth = 1.4; g.stroke();
    if (on) { g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(hx - 6, y + 4, 3, 1.8, -0.6, 0, TAU); g.fill(); }
  }
}

interface Btn { id: string; x: number; y: number; w: number; h: number; enabled: boolean }
/** Immediate-mode buttons: draw registers rects, update consumes clicks. */
export class Ui {
  btns: Btn[] = [];
  hover = '';
  begin() { this.btns = []; }
  button(g: CanvasRenderingContext2D, e: Engine, id: string, x: number, y: number, w: number, h: number, label: string, o: { enabled?: boolean; color?: string; size?: number; sub?: string } = {}) {
    const en = o.enabled !== false;
    const hov = en && e.input.mx >= x && e.input.mx <= x + w && e.input.my >= y && e.input.my <= y + h;
    this.btns.push({ id, x, y, w, h, enabled: en }); if (hov) e.hoverNow = true;
    const down = hov && e.input.mdown;
    // grey/dark custom colours become iOS "tinted" secondary buttons; saturated ones become filled buttons
    const sec = o.color === '#3a3f7a' || o.color === '#3a3f7a'; const bad = o.color === '#8a2a3a';
    const fill = !en ? 'rgba(118,118,128,.2)' : bad ? ios.red : sec ? ios.fill : o.color && o.color !== '#2d4aa8' ? o.color : ios.blue;
    g.save(); g.fillStyle = fill; g.fillRect(x, y, w, h);
    if (en && hov) { g.fillStyle = down ? 'rgba(0,0,0,.25)' : 'rgba(255,255,255,.16)'; g.fillRect(x, y, w, h); }
    if (en && !sec) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, y, w, 1); }
    g.strokeStyle = hov ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.14)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); g.restore();
    const sz = o.size ?? 20; text(g, label, x + w / 2, y + h / 2 + (o.sub ? -2 : sz * 0.35), sz, en ? '#fff' : 'rgba(235,235,245,.3)', 'center', true);
    if (o.sub) text(g, o.sub, x + w / 2, y + h / 2 + 18, 13, en ? 'rgba(255,255,255,.8)' : 'rgba(235,235,245,.3)', 'center');
  }
  /** iOS switch (square): returns nothing; click handled by the registered button id. */
  toggle(g: CanvasRenderingContext2D, e: Engine, id: string, x: number, y: number, label: string, on: boolean, w = 400, h = 46) {
    const hov = e.input.mx >= x && e.input.mx <= x + w && e.input.my >= y && e.input.my <= y + h; this.btns.push({ id, x, y, w, h, enabled: true }); if (hov) e.hoverNow = true;
    if (hov) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, y, w, h); }
    text(g, label, x + 16, y + h / 2 + 6, 17, '#fff'); const sx = x + w - 66, sy = y + h / 2 - 14;
    g.fillStyle = on ? ios.green : 'rgba(120,120,128,.5)'; g.fillRect(sx, sy, 52, 28); g.fillStyle = '#fff'; g.fillRect(on ? sx + 26 : sx + 2, sy + 2, 24, 24); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(on ? sx + 26 : sx + 2, sy + 22, 24, 4);
  }
  /** Row with a value on the right and a chevron, like iOS Settings. */
  row(g: CanvasRenderingContext2D, e: Engine, id: string, x: number, y: number, label: string, value: string, w = 400, h = 46) {
    const hov = e.input.mx >= x && e.input.mx <= x + w && e.input.my >= y && e.input.my <= y + h; this.btns.push({ id, x, y, w, h, enabled: true }); if (hov) e.hoverNow = true;
    if (hov) { g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(x, y, w, h); }
    text(g, label, x + 16, y + h / 2 + 6, 17, '#fff'); text(g, `${value}  ›`, x + w - 16, y + h / 2 + 6, 16, ios.label2, 'right');
  }
  clicked(e: Engine): string | null {
    if (!e.input.mclick) return null;
    for (const b of this.btns) {
      if (b.enabled && e.input.mx >= b.x && e.input.mx <= b.x + b.w && e.input.my >= b.y && e.input.my <= b.y + b.h) { e.audio.sfx('click'); return b.id; }
    }
    return null;
  }
}

export function stars(g: CanvasRenderingContext2D, x: number, y: number, n: number, max = 3, size = 16) {
  for (let i = 0; i < max; i++) {
    g.save(); g.translate(x + i * size * 2.4, y); g.fillStyle = i < n ? pal.gold : 'rgba(255,255,255,.2)'; g.beginPath();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? size * 0.45 : size, a = (k / 10) * TAU - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill(); g.restore();
  }
}

export function center(g: CanvasRenderingContext2D, s: string, y: number, size = 20, color = '#fff', bold = false) { text(g, s, W / 2, y, size, color, 'center', bold); }
export const SCREEN = { W, H };
