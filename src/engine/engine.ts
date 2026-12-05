import { W, H, Tweens } from './util';
import { Input, mountTouchControls } from './input';
import { AudioEngine, THEMES } from './audio';
import { FX, SnowField } from './fx';
import { Settings, loadSettings, saveSettings, save } from './save';
import { setColorblind, vignette } from './gfx';
import { pill, panel } from './ui';

let clayTimer = 0;
/** Claymation look: matte, saturated plasticine colour plus an 8 fps stop-motion "boil" wobble. */
export function applyClay(on: boolean) {
  document.documentElement.classList.toggle('clay', on);
  if (on && !clayTimer) clayTimer = window.setInterval(() => {
    const r = () => (Math.random() - 0.5);
    document.documentElement.style.setProperty('--cx', `${(r() * 2.2).toFixed(2)}px`); document.documentElement.style.setProperty('--cy', `${(r() * 2.2).toFixed(2)}px`); document.documentElement.style.setProperty('--cr', `${(r() * 0.5).toFixed(2)}deg`);
  }, 125);
  else if (!on && clayTimer) { clearInterval(clayTimer); clayTimer = 0; }
}

export interface Scene {
  enter?(): void;
  update(dt: number): void;
  draw(g: CanvasRenderingContext2D): void;
  exit?(): void;
}

// House style: square corners everywhere. Every roundRect call in the 2D UI and games draws a plain rectangle.
if (typeof CanvasRenderingContext2D !== 'undefined') CanvasRenderingContext2D.prototype.roundRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) { this.rect(x, y, w, h); };

export class Engine {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  input = new Input();
  audio = new AudioEngine();
  fx = new FX();
  snow = new SnowField(140);
  tweens = new Tweens();
  settings: Settings = loadSettings();
  scene: Scene | null = null;
  time = 0;
  paused = false;
  autoPaused = false;
  shakeAmt = 0; hitstopT = 0;
  touchOn = false; acc = 0; last = 0; frames = 0; fps = 60; fpsAcc = 0; frameMs = 0;
  onQuitGame: (() => void) | null = null;
  fade = 0;
  root: HTMLElement;
  bloomA: HTMLCanvasElement | null = null; bloomB: HTMLCanvasElement | null = null;
  muted = false; showFps = false; hoverNow = false; errStreak = 0; lowFpsT = 0; toast = ''; toastT = 0; onRestart: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H; this.canvas.id = 'game';
    root.appendChild(this.canvas);
    this.g = this.canvas.getContext('2d')!;
    this.input.attach(this.canvas);
    mountTouchControls(this.input, root);
    this.applySettings();
    const unlock = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock); window.addEventListener('touchend', unlock, { passive: true }); window.addEventListener('click', unlock);
    const resize = () => {
      const vv = window.visualViewport, iw = vv?.width ?? window.innerWidth, ih = vv?.height ?? window.innerHeight, s = Math.min(iw / W, ih / H);
      this.canvas.style.width = `${W * s}px`; this.canvas.style.height = `${H * s}px`;
    };
    window.addEventListener('resize', resize); window.addEventListener('orientationchange', () => setTimeout(resize, 150)); window.visualViewport?.addEventListener('resize', resize); resize();
    document.addEventListener('gesturestart', (e) => e.preventDefault()); document.addEventListener('dblclick', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.autoPause(); void this.audio.ctx?.suspend(); } else void this.audio.ctx?.resume(); });
    this.canvas.tabIndex = 0; this.showFps = this.settings.showFps;
    window.addEventListener('blur', () => this.autoPause());
  }

  applySettings() {
    const s = this.settings;
    this.audio.setVol({ master: this.muted ? 0 : s.master, music: s.music, sfx: s.sfx });
    this.showFps = s.showFps;
    this.input.setBindings(s.keys);
    this.fx.reduced = s.reducedMotion;
    setColorblind(s.colorblind);
    save.set('clay', s.clay); save.set('unlockAll', s.unlockAll); applyClay(s.clay);
    saveSettings(s);
  }
  autoPause() { if (this.scene && (this.scene as any).pausable) this.paused = true; }

  setScene(s: Scene) {
    this.scene?.exit?.();
    this.scene = s; this.paused = false;
    this.fx.parts = []; this.fx.popups = [];
    s.enter?.();
  }
  music(name: string | null, intensity = 0.3) {
    if (!name) { this.audio.stopMusic(); return; }
    if (this.audio.theme === THEMES[name]) { this.audio.setIntensity(intensity); return; }
    this.audio.playMusic(THEMES[name]); this.audio.setIntensity(intensity);
  }
  say(m: string) { this.toast = m; this.toastT = 2.2; }
  shake(a: number) { if (!this.settings.reducedMotion && this.settings.shake) this.shakeAmt = Math.max(this.shakeAmt, a); }
  hitstop(sec: number) { if (!this.settings.reducedMotion) this.hitstopT = Math.max(this.hitstopT, sec); }

  start() {
    const frame = (t: number) => {
      requestAnimationFrame(frame);
      const t0 = performance.now();
      const dt = Math.min(0.1, (t - this.last) / 1000 || 0); this.last = t;
      this.fpsAcc += dt; this.frames++;
      if (this.fpsAcc > 0.5) { this.fps = this.frames / this.fpsAcc; this.frames = 0; this.fpsAcc = 0; }
      this.acc += dt;
      const STEP = 1 / 60;
      try {
        while (this.acc >= STEP) { this.tick(STEP); this.acc -= STEP; }
        this.render();
        this.errStreak = 0;
      } catch (err) {
        this.acc = 0; this.g.restore(); this.errStreak++; if (this.errStreak < 4) console.error('frame error', err); if (this.errStreak > 3) { const g2 = this.g; g2.setTransform(1, 0, 0, 1, 0, 0); g2.fillStyle = 'rgba(40,0,10,.95)'; g2.fillRect(0, 0, W, H); g2.fillStyle = '#fff'; g2.font = 'bold 30px system-ui'; g2.textAlign = 'center'; g2.fillText('Something went wrong in this scene.', W / 2, H / 2 - 20); g2.font = '16px monospace'; g2.fillText(String((err as Error)?.message ?? err).slice(0, 110), W / 2, H / 2 + 20); g2.font = '18px system-ui'; g2.fillText('Reload the page. Your progress is saved.', W / 2, H / 2 + 56); }
      }
      this.frameMs = this.frameMs * 0.9 + (performance.now() - t0) * 0.1;
    };
    requestAnimationFrame(frame);
  }
  tick(dt: number) {
    const act = !!(this.scene as { touchActive?: () => boolean } | null)?.touchActive?.(); if (act !== this.touchOn) { this.touchOn = act; document.body.classList.toggle('playing', act); }
    this.input.beginTick();
    const kb = this.input.keyBuf;
    if (kb.has('KeyM')) { this.muted = !this.muted; this.applySettings(); this.say(this.muted ? 'Sound off (M)' : 'Sound on (M)'); }
    if (kb.has('KeyF')) { try { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen(); } catch {} }
    if (kb.has('F3')) { this.showFps = !this.showFps; }
    if (this.toastT > 0) this.toastT -= dt;
    if (this.fps < 38 && this.settings.quality === 'high' && this.scene && (this.scene as any).pausable && !this.paused) { this.lowFpsT += dt; if (this.lowFpsT > 4) { this.settings.quality = 'low'; this.applySettings(); this.say('Low frame rate: switched to low quality'); this.lowFpsT = 0; } } else this.lowFpsT = 0;
    if (this.hitstopT > 0) { this.hitstopT -= dt; this.input.endTick(); return; }
    this.time += dt;
    this.tweens.update(dt);
    if (this.input.pressed('pause') && (this.scene as any)?.pausable) { this.paused = !this.paused; this.audio.sfx('click'); }
    if (this.paused) { this.pauseMenu(); }
    else {
      this.scene?.update(dt);
      this.fx.update(dt);
      this.snow.update(dt, 20, this.settings.reducedMotion ? 0.4 : 1);
    }
    if (this.shakeAmt > 0) this.shakeAmt = Math.max(0, this.shakeAmt - dt * 40);
    this.input.endTick();
  }
  bloom(g: CanvasRenderingContext2D) {
    if (!this.bloomA) { this.bloomA = document.createElement('canvas'); this.bloomB = document.createElement('canvas'); for (const c of [this.bloomA, this.bloomB]) { c.width = 320; c.height = 180; } }
    const a = this.bloomA!.getContext('2d')!, b = this.bloomB!.getContext('2d')!;
    a.drawImage(this.canvas, 0, 0, 320, 180);
    b.clearRect(0, 0, 320, 180); b.filter = 'blur(3px) brightness(0.72) contrast(2.2)'; b.drawImage(this.bloomA!, 0, 0); b.filter = 'none';
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (this.scene as any)?.bloomAmt ?? 0.4; g.imageSmoothingEnabled = true; g.drawImage(this.bloomB!, 0, 0, W, H); g.restore();
  }
  pauseMenu() {
    const i = this.input;
    if (i.keyBuf.has('KeyR') && this.onRestart) { this.paused = false; this.onRestart(); return; }
    if (i.mclick) {
      const bx = W / 2 - 160;
      if (i.mx > bx && i.mx < bx + 320) {
        if (i.my > 178 && i.my < 230) { this.paused = false; this.audio.sfx('click'); }
        else if (i.my > 242 && i.my < 294 && this.onRestart) { this.paused = false; this.onRestart(); }
        else if (i.my > 306 && i.my < 358) { this.paused = false; this.onQuitGame?.(); }
      }
    }
  }
  render() {
    const g = this.g; this.hoverNow = false;
    g.save();
    if (this.shakeAmt > 0) g.translate((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt);
    this.scene?.draw(g);
    g.restore();
    if (this.settings.quality === 'high' && !this.paused && ((this.scene as any)?.bloomAmt ?? 0.4) > 0.1) this.bloom(g);
    if (this.settings.quality === 'high') vignette(g, 0.4);
    if (this.paused) {
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, W, H);
      panel(g, W / 2 - 230, 100, 460, 560, 0.92); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 28px system-ui, -apple-system, sans-serif'; g.fillText('Paused', W / 2, 150);
      const btn = (y: number, label: string, kind = 0) => {
        const hov = this.input.mx > W / 2 - 160 && this.input.mx < W / 2 + 160 && this.input.my > y && this.input.my < y + 52; if (hov) this.hoverNow = true;
        g.fillStyle = kind === 0 ? (hov ? '#3395ff' : '#0a84ff') : hov ? 'rgba(160,160,170,.5)' : 'rgba(118,118,128,.36)'; g.fillRect(W / 2 - 160, y, 320, 52); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.strokeRect(W / 2 - 159.5, y + 0.5, 319, 51);
        g.fillStyle = '#fff'; g.font = '600 19px system-ui, -apple-system, sans-serif'; g.fillText(label, W / 2, y + 33);
      };
      btn(178, 'Resume'); btn(242, 'Restart level (R)', 1); btn(306, 'Quit to menu', 1);
      const info = (this.scene as any)?.pauseInfo?.() as string[] | undefined;
      info?.forEach((l, k) => { g.fillStyle = 'rgba(235,235,245,.6)'; g.font = '15px system-ui'; g.fillText(l.length > 62 ? l.slice(0, 60) + '…' : l, W / 2, 396 + k * 24); });
      g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '14px system-ui'; g.fillText('M: mute · F: fullscreen · F3: fps · Esc/P: resume', W / 2, 640);
    }
    this.canvas.style.cursor = this.hoverNow ? 'pointer' : 'default';
    if (this.muted) { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '16px system-ui'; g.textAlign = 'right'; g.fillText('🔇 muted', W - 12, H - 10); }
    if (this.showFps) { pill(g, 6, H - 30, 170, 24); g.fillStyle = '#30d158'; g.font = '13px ui-monospace, monospace'; g.textAlign = 'left'; g.fillText(`${Math.round(this.fps)} fps · ${this.frameMs.toFixed(1)} ms`, 12, H - 12); }
    if (this.toastT > 0) { g.globalAlpha = Math.min(1, this.toastT); g.font = '600 17px system-ui, -apple-system, sans-serif'; const tw = Math.max(240, g.measureText(this.toast).width + 48); pill(g, W / 2 - tw / 2, H - 82, tw, 42); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(this.toast, W / 2, H - 55); g.globalAlpha = 1; }
    if (this.errStreak > 30) { g.fillStyle = 'rgba(40,0,10,.92)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = 'bold 32px system-ui'; g.textAlign = 'center'; g.fillText('Something went wrong in this scene.', W / 2, H / 2 - 10); g.font = '20px system-ui'; g.fillText('Reload the page to continue. Your progress is saved.', W / 2, H / 2 + 30); }
  }
}
