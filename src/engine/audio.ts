import { mulberry32, clamp } from './util';

export interface Theme { bpm: number; root: number; scale: number[]; prog: number[]; seed: number }
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11], pent: [0, 2, 4, 7, 9], lydian: [0, 2, 4, 6, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10], minor: [0, 2, 3, 5, 7, 8, 10],
};
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class AudioEngine {
  ctx: AudioContext | null = null;
  master!: GainNode; musG!: GainNode; sfxG!: GainNode;
  vol = { master: 0.8, music: 0.6, sfx: 0.8 };
  theme: Theme | null = null;
  intensity = 0.3;
  step = 0; nextT = 0; timer: number | null = null;
  motif: number[] = [];
  noiseBuf: AudioBuffer | null = null;

  silent: HTMLAudioElement | null = null;
  unlock() {
    // iOS: route WebAudio through the playback session so the ringer switch does not mute the game
    try { const nav = navigator as Navigator & { audioSession?: { type: string } }; if (nav.audioSession) nav.audioSession.type = 'playback'; } catch { /* ignore */ }
    if (!this.silent && /iPad|iPhone|iPod/.test(navigator.userAgent)) { try { const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA='); a.loop = true; a.volume = 0.01; this.silent = a; void a.play().catch(() => undefined); } catch { /* ignore */ } }
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const AC = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.musG = this.ctx.createGain(); this.sfxG = this.ctx.createGain();
    this.musG.connect(this.master); this.sfxG.connect(this.master); this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVol();
    if (this.theme) this.startLoop();
  }
  setVol(v: { master: number; music: number; sfx: number }) { this.vol = v; this.applyVol(); }
  applyVol() {
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master; this.musG.gain.value = this.vol.music * 0.5; this.sfxG.gain.value = this.vol.sfx;
  }

  tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, slide = 0, delay = 0, dest?: AudioNode) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest ?? this.sfxG);
    o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur: number, vol = 0.3, freq = 2000, delay = 0, dest?: AudioNode, q = 0.7) {
    const c = this.ctx; if (!c || !this.noiseBuf) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest ?? this.sfxG);
    s.start(t); s.stop(t + dur + 0.05);
  }
  bell(freq: number, vol = 0.2, delay = 0, dur = 1.2, dest?: AudioNode) {
    this.tone(freq, dur, 'sine', vol, 0, delay, dest);
    this.tone(freq * 2.76, dur * 0.5, 'sine', vol * 0.25, 0, delay, dest);
    this.tone(freq * 5.4, dur * 0.25, 'sine', vol * 0.1, 0, delay, dest);
  }

  sfx(name: string, pitch = 1) {
    if (!this.ctx) return;
    switch (name) {
      case 'click': this.tone(660 * pitch, 0.07, 'triangle', 0.2); break;
      case 'throw': this.noise(0.12, 0.25, 1800 * pitch); this.tone(300 * pitch, 0.1, 'sine', 0.12, 200); break;
      case 'hit': this.noise(0.16, 0.4, 900); this.tone(140 * pitch, 0.14, 'sine', 0.3, -60); break;
      case 'pop': this.noise(0.08, 0.3, 3000); this.tone(520 * pitch, 0.08, 'square', 0.1, 300); break;
      case 'jump': this.tone(300 * pitch, 0.16, 'square', 0.12, 350); break;
      case 'land': this.noise(0.08, 0.2, 500); break;
      case 'coin': this.tone(1320 * pitch, 0.08, 'triangle', 0.18); this.tone(1760 * pitch, 0.16, 'triangle', 0.18, 0, 0.07); break;
      case 'build': this.noise(0.1, 0.3, 700); this.tone(220 * pitch, 0.1, 'triangle', 0.2, 80); break;
      case 'win': [0, 4, 7, 12].forEach((n, i) => this.bell(mtof(72 + n), 0.22, i * 0.12, 1.4)); break;
      case 'lose': [0, -3, -7].forEach((n, i) => this.tone(mtof(60 + n), 0.4, 'triangle', 0.2, 0, i * 0.18)); break;
      case 'shoot': this.tone(700 * pitch, 0.1, 'sawtooth', 0.08, -400); break;
      case 'boom': this.noise(0.4, 0.5, 300); this.tone(90, 0.35, 'sine', 0.4, -50); break;
      case 'zap': this.tone(900 * pitch, 0.18, 'sawtooth', 0.1, -700); break;
      case 'jingle': for (let i = 0; i < 3; i++) this.bell(mtof(84 + i * 4) * pitch, 0.12, i * 0.05, 0.6); break;
      case 'hurt': this.tone(200, 0.25, 'sawtooth', 0.2, -120); this.noise(0.15, 0.3, 600); break;
      case 'place': this.tone(440 * pitch, 0.1, 'triangle', 0.2, 120); this.noise(0.05, 0.2, 1500); break;
      case 'error': this.tone(150, 0.15, 'square', 0.12); break;
      case 'upgrade': [0, 4, 7].forEach((n, i) => this.tone(mtof(64 + n) * pitch, 0.15, 'triangle', 0.18, 0, i * 0.07)); break;
      case 'bounce': this.tone(260 * pitch, 0.25, 'sine', 0.25, 400); break;
      case 'stomp': this.noise(0.1, 0.3, 1200); this.tone(200, 0.12, 'square', 0.15, -100); break;
    }
  }

  playMusic(theme: Theme) {
    this.theme = theme; this.step = 0;
    const r = mulberry32(theme.seed);
    this.motif = [];
    let d = 2;
    for (let i = 0; i < 16; i++) { d = clamp(d + Math.floor(r() * 5) - 2, -2, 8); this.motif.push(r() < 0.35 ? -99 : d); }
    if (this.ctx) this.startLoop();
  }
  stopMusic() { this.theme = null; if (this.timer != null) { clearInterval(this.timer); this.timer = null; } }
  setIntensity(v: number) { this.intensity = clamp(v, 0, 1); }
  startLoop() {
    if (!this.ctx) return;
    if (this.timer != null) clearInterval(this.timer);
    this.nextT = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }
  deg(theme: Theme, d: number, oct = 0) {
    const sc = theme.scale, n = sc.length;
    const o = Math.floor(d / n), i = ((d % n) + n) % n;
    return theme.root + sc[i] + (o + oct) * 12;
  }
  schedule() {
    const c = this.ctx, th = this.theme; if (!c || !th) return;
    const sixteenth = 60 / th.bpm / 4;
    while (this.nextT < c.currentTime + 0.25) {
      const s = this.step, t = this.nextT - c.currentTime, bar = Math.floor(s / 16) % th.prog.length, st = s % 16;
      const chord = th.prog[bar], it = this.intensity;
      if (st === 0) for (const k of [0, 2, 4]) this.tone(mtof(this.deg(th, chord + k, 0)), sixteenth * 15, 'sine', 0.07, 0, t, this.musG);
      if (it > 0.2 && st % 4 === 0) this.tone(mtof(this.deg(th, chord, -1)), sixteenth * 3, 'triangle', 0.16, 0, t, this.musG);
      if (it > 0.4 && st % 2 === 0) this.tone(mtof(this.deg(th, chord + [0, 2, 4, 2][(st / 2) % 4], 1)), sixteenth * 1.5, 'triangle', 0.05, 0, t, this.musG);
      const m = this.motif[(s + bar * 4) % 16];
      if (m !== -99 && st % 2 === 0) this.bell(mtof(this.deg(th, chord + m, 1)), 0.09 + it * 0.05, t, 1.1, this.musG);
      if (it > 0.55 && st % 8 === 0) { this.tone(110, 0.15, 'sine', 0.25, -60, t, this.musG); }
      if (it > 0.55 && st % 4 === 2) this.noise(0.05, 0.05, 7000, t, this.musG);
      if (st % 4 === 0) this.noise(0.04, 0.025, 9000, t, this.musG, 4); // sleigh-bell shaker
      this.step++; this.nextT += sixteenth;
    }
  }
}

export const THEMES: Record<string, Theme> = {
  hub: { bpm: 84, root: 60, scale: SCALES.major, prog: [0, 3, 4, 0], seed: 11 },
  smash: { bpm: 118, root: 57, scale: SCALES.dorian, prog: [0, 5, 3, 4], seed: 21 },
  forge: { bpm: 76, root: 62, scale: SCALES.pent, prog: [0, 2, 3, 2], seed: 31 },
  express: { bpm: 132, root: 60, scale: SCALES.lydian, prog: [0, 4, 5, 3], seed: 41 },
  defense: { bpm: 104, root: 55, scale: SCALES.minor, prog: [0, 5, 2, 6], seed: 51 },
  sleigh: { bpm: 124, root: 59, scale: SCALES.dorian, prog: [0, 3, 5, 4], seed: 61 },
};
