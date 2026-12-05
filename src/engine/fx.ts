import { TAU, rand, clamp, W, H } from './util';

export interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string;
  grav: number; drag: number; shape: 'circle' | 'star' | 'square' | 'snow'; spin: number; rot: number; fade: boolean; shrink: boolean;
}
export interface Popup { x: number; y: number; text: string; life: number; color: string; size: number }

export class FX {
  parts: Particle[] = [];
  popups: Popup[] = [];
  reduced = false;
  max = 1500;

  burst(x: number, y: number, n: number, o: Partial<Particle> & { speed?: number; spread?: number; angle?: number } = {}) {
    if (this.reduced) n = Math.ceil(n * 0.4);
    for (let i = 0; i < n && this.parts.length < this.max; i++) {
      const a = (o.angle ?? 0) + (o.spread ?? TAU) * (Math.random() - 0.5) + (o.spread == null ? Math.PI : 0);
      const sp = (o.speed ?? 200) * (0.3 + Math.random() * 0.7);
      this.parts.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: (o.max ?? 0.6) * (0.6 + Math.random() * 0.6),
        size: (o.size ?? 4) * (0.6 + Math.random() * 0.8), color: o.color ?? '#fff', grav: o.grav ?? 0, drag: o.drag ?? 2,
        shape: o.shape ?? 'circle', spin: rand(-6, 6), rot: rand(0, TAU), fade: o.fade ?? true, shrink: o.shrink ?? true,
      });
    }
  }
  snowPuff(x: number, y: number, n = 10, size = 5) { this.burst(x, y, n, { color: '#f4f9ff', speed: 160, grav: 220, size, max: 0.5 }); }
  sparkle(x: number, y: number, color = '#ffd36b', n = 8) { this.burst(x, y, n, { color, shape: 'star', speed: 140, size: 5, max: 0.7, grav: 30 }); }
  popup(x: number, y: number, text: string, color = '#fff', size = 22) { this.popups.push({ x, y, text, life: 0, color, size }); }

  update(dt: number) {
    for (const p of this.parts) {
      p.life += dt; p.vy += p.grav * dt;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
    }
    this.parts = this.parts.filter((p) => p.life < p.max);
    for (const p of this.popups) { p.life += dt; p.y -= 40 * dt; }
    this.popups = this.popups.filter((p) => p.life < 1);
  }
  draw(g: CanvasRenderingContext2D) {
    for (const p of this.parts) {
      const t = p.life / p.max;
      g.globalAlpha = p.fade ? 1 - t * t : 1;
      g.globalCompositeOperation = p.shape === 'star' ? 'lighter' : 'source-over';
      g.fillStyle = p.color;
      const s = p.shrink ? p.size * (1 - t * 0.6) : p.size;
      if (p.shape === 'circle' || p.shape === 'snow') { g.beginPath(); g.arc(p.x, p.y, s, 0, TAU); g.fill(); }
      else if (p.shape === 'square') { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-s, -s, s * 2, s * 2); g.restore(); }
      else {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.beginPath();
        for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.45 : s * 1.3, a = (i / 8) * TAU; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        g.closePath(); g.fill(); g.restore();
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.textAlign = 'center';
    for (const p of this.popups) {
      g.globalAlpha = clamp(1 - p.life, 0, 1); g.font = `bold ${p.size}px system-ui, sans-serif`;
      g.lineWidth = 4; g.strokeStyle = 'rgba(10,20,50,.8)'; g.strokeText(p.text, p.x, p.y);
      g.fillStyle = p.color; g.fillText(p.text, p.x, p.y);
    }
    g.globalAlpha = 1;
  }
}

/** Ambient falling snow, wraps around the virtual screen. */
export class SnowField {
  flakes: { x: number; y: number; z: number; ph: number }[] = [];
  constructor(n = 120) { for (let i = 0; i < n; i++) this.flakes.push({ x: rand(0, W), y: rand(0, H), z: rand(0.3, 1), ph: rand(0, TAU) }); }
  update(dt: number, wind = 20, scale = 1) {
    for (const f of this.flakes) {
      f.y += (30 + 50 * f.z) * dt * scale; f.x += (wind * f.z + Math.sin(f.ph + f.y * 0.01) * 12) * dt;
      if (f.y > H + 5) { f.y = -5; f.x = rand(0, W); }
      if (f.x > W + 5) f.x = -5; if (f.x < -5) f.x = W + 5;
    }
  }
  draw(g: CanvasRenderingContext2D, count?: number) {
    g.fillStyle = '#fff';
    const n = count ?? this.flakes.length;
    for (let i = 0; i < n && i < this.flakes.length; i++) {
      const f = this.flakes[i]; g.globalAlpha = 0.35 + f.z * 0.55; g.beginPath(); g.arc(f.x, f.y, 1 + f.z * 2, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }
}
