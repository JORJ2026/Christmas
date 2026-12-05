import { W, H, TAU } from './util';
import { pal, rrect } from './gfx';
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

export function panel(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, alpha = 0.85) {
  g.save(); g.shadowColor = 'rgba(0,0,10,.45)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, `rgba(30,50,108,${alpha})`); gr.addColorStop(1, `rgba(12,22,62,${alpha})`);
  g.fillStyle = gr; rrect(g, x, y, w, h, 14); g.fill(); g.restore();
  g.strokeStyle = 'rgba(168,216,255,.5)'; g.lineWidth = 2; rrect(g, x, y, w, h, 14); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; rrect(g, x + 3, y + 3, w - 6, h - 6, 11); g.stroke();
}

export function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, v: number, color: string, bg = 'rgba(0,0,0,.45)') {
  g.fillStyle = bg; rrect(g, x, y, w, h, h / 2); g.fill();
  if (v > 0) { const fw = Math.max(h - 2, (w - 2) * Math.min(1, v)); g.fillStyle = color; rrect(g, x + 1, y + 1, fw, h - 2, (h - 2) / 2); g.fill(); g.fillStyle = 'rgba(255,255,255,.28)'; rrect(g, x + 2, y + 2, fw - 2, Math.max(1, (h - 4) * 0.4), 3); g.fill(); }
}

export function hearts(g: CanvasRenderingContext2D, x: number, y: number, n: number, max: number) {
  for (let i = 0; i < max; i++) {
    const hx = x + i * 30; g.fillStyle = i < n ? pal.bad : 'rgba(255,255,255,.2)';
    g.beginPath(); g.moveTo(hx, y + 6); g.bezierCurveTo(hx - 12, y - 6, hx - 14, y + 12, hx, y + 20);
    g.bezierCurveTo(hx + 14, y + 12, hx + 12, y - 6, hx, y + 6); g.fill();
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
    const base = !en ? '#2a3350' : hov ? '#4a74e0' : o.color ?? '#2d4aa8';
    g.save(); if (hov) { g.shadowColor = pal.gold; g.shadowBlur = 16; } else { g.shadowColor = 'rgba(0,0,10,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 3; }
    const bg = g.createLinearGradient(0, y, 0, y + h); bg.addColorStop(0, base); bg.addColorStop(1, 'rgba(8,14,40,.55)');
    g.fillStyle = base; rrect(g, x, y, w, h, 12); g.fill(); g.restore();
    g.fillStyle = bg; rrect(g, x, y, w, h, 12); g.fill();
    g.fillStyle = 'rgba(255,255,255,.14)'; rrect(g, x + 3, y + 3, w - 6, h * 0.4, 9); g.fill();
    g.strokeStyle = hov ? pal.gold : 'rgba(168,216,255,.5)'; g.lineWidth = hov ? 3 : 2; rrect(g, x, y, w, h, 12); g.stroke();
    text(g, label, x + w / 2, y + h / 2 + (o.sub ? -2 : (o.size ?? 22) * 0.35), o.size ?? 22, en ? '#fff' : '#7d88a8', 'center', true);
    if (o.sub) text(g, o.sub, x + w / 2, y + h / 2 + 18, 14, en ? pal.gold : '#7d88a8', 'center');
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
