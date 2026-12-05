import { W, H, Tweens } from './util';
import { Input, mountTouchControls } from './input';
import { AudioEngine, THEMES } from './audio';
import { FX, SnowField } from './fx';
import { Settings, loadSettings, saveSettings } from './save';
import { setColorblind, vignette } from './gfx';

export interface Scene {
  enter?(): void;
  update(dt: number): void;
  draw(g: CanvasRenderingContext2D): void;
  exit?(): void;
}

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
  acc = 0; last = 0; frames = 0; fps = 60; fpsAcc = 0; frameMs = 0;
  onQuitGame: (() => void) | null = null;
  fade = 0;
  root: HTMLElement;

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
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
    const resize = () => {
      const s = Math.min(window.innerWidth / W, window.innerHeight / H);
      this.canvas.style.width = `${W * s}px`; this.canvas.style.height = `${H * s}px`;
    };
    window.addEventListener('resize', resize); resize();
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.autoPause(); });
    window.addEventListener('blur', () => this.autoPause());
  }

  applySettings() {
    const s = this.settings;
    this.audio.setVol({ master: s.master, music: s.music, sfx: s.sfx });
    this.input.setBindings(s.keys);
    this.fx.reduced = s.reducedMotion;
    setColorblind(s.colorblind);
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
  shake(a: number) { if (!this.settings.reducedMotion) this.shakeAmt = Math.max(this.shakeAmt, a); }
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
      } catch (err) {
        this.acc = 0; this.g.restore(); console.error('frame error', err);
      }
      this.frameMs = this.frameMs * 0.9 + (performance.now() - t0) * 0.1;
    };
    requestAnimationFrame(frame);
  }
  tick(dt: number) {
    this.input.beginTick();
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
  pauseMenu() {
    const i = this.input;
    if (i.mclick) {
      const bx = W / 2 - 120;
      if (i.mx > bx && i.mx < bx + 240) {
        if (i.my > 300 && i.my < 350) { this.paused = false; this.audio.sfx('click'); }
        else if (i.my > 370 && i.my < 420) { this.paused = false; this.onQuitGame?.(); }
      }
    }
  }
  render() {
    const g = this.g;
    g.save();
    if (this.shakeAmt > 0) g.translate((Math.random() - 0.5) * this.shakeAmt, (Math.random() - 0.5) * this.shakeAmt);
    this.scene?.draw(g);
    g.restore();
    if (this.settings.quality === 'high') vignette(g, 0.35);
    if (this.paused) {
      g.fillStyle = 'rgba(5,10,30,.72)'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 52px system-ui'; g.fillText('Paused', W / 2, 250);
      const btn = (y: number, label: string) => {
        const hov = this.input.mx > W / 2 - 120 && this.input.mx < W / 2 + 120 && this.input.my > y && this.input.my < y + 50;
        g.fillStyle = hov ? '#3b5bb5' : '#22397a'; g.fillRect(W / 2 - 120, y, 240, 50);
        g.fillStyle = '#fff'; g.font = '22px system-ui'; g.fillText(label, W / 2, y + 33);
      };
      btn(300, 'Resume'); btn(370, 'Quit to menu');
    }
  }
}
