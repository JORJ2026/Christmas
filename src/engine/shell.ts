import { W, H, fmtTime, clamp } from './util';
import { Scene, Engine } from './engine';
import { pal, sky, drawSnowman, drawTree, rrect, village, stringLights } from './gfx';
import { Ui, text, wrap, panel, stars, center, navBar, pill, group } from './ui';
import { save } from './save';

export interface ShopItem { id: string; name: string; desc: string; cost: number; max?: number }
export interface LevelRun {
  state: 'playing' | 'won' | 'lost';
  coins: number; stars: number; summary: string[];
  update(dt: number): void;
  draw(g: CanvasRenderingContext2D): void;
  /** Called once when shell leaves the run (cleanup). */
  dispose?(): void;
  pauseLines?(): string[];
  bloom?: number;
}
export interface Profile { bests?: Record<string, number>; unlocked: number; stars: number[]; coins: number; owned: Record<string, number>; seconds: number; finished: boolean; deaths: number }
export interface LevelCtx { engine: Engine; profile: Profile; level: number; diff: 0 | 1 | 2; seed: number }
export interface GameDef {
  id: string; title: string; tagline: string; color: string; theme: string;
  story: string[]; ending: string[]; controls: string[];
  campaignLevels: number; bonusLevels?: number;
  goal?(i: number): string;
  levelName(i: number): string; levelIntro(i: number): string; levelMinutes(i: number): number;
  shop?: ShopItem[];
  createLevel(c: LevelCtx): LevelRun;
  emblem?(g: CanvasRenderingContext2D, x: number, y: number, t: number): void;
}

type Mode = 'title' | 'story' | 'select' | 'intro' | 'play' | 'result' | 'shop' | 'ending' | 'credits';

export function loadProfile(id: string, n: number): Profile {
  const p = save.get<Profile>(`game:${id}`, { unlocked: 0, stars: [], coins: 0, owned: {}, seconds: 0, finished: false, deaths: 0 });
  while (p.stars.length < n) p.stars.push(0);
  return p;
}

export class GameShell implements Scene {
  mode: Mode = 'title';
  touchActive() { return this.mode === 'play'; }
  ui = new Ui();
  profile: Profile;
  run: LevelRun | null = null;
  level = 0; slide = 0; t = 0; resultT = 0; scroll = 0; slides: string[] = []; afterSlides: Mode = 'select';
  lastCoins = 0; lastStars = 0; lastSummary: string[] = []; won = false;
  runTime = 0; improved = false; lastMode: Mode = 'title'; typeT = 0; hoverLevel = -1; bestTimes: Record<string, number> = {};
  totalLevels: number;
  get bloomAmt() { return this.mode === 'play' && this.run ? this.run.bloom ?? 0.4 : 0.4; }
  get pausable() { return this.mode === 'play' && this.run?.state === 'playing'; }

  constructor(public e: Engine, public def: GameDef, public leave: () => void) {
    this.totalLevels = def.campaignLevels + (def.bonusLevels ?? 0);
    this.profile = loadProfile(def.id, this.totalLevels);
  }
  enter() { this.e.music(this.def.theme, 0.25); this.e.onQuitGame = () => this.endRun(); this.e.onRestart = () => { if (this.mode === 'play') { this.run?.dispose?.(); this.startLevel(this.level); } }; }
  pauseInfo() { const d = this.def; return [`${d.title} · ${d.levelName(this.level)} · ${fmtTime(this.runTime)}`, ...(this.run?.pauseLines?.() ?? []), `Goal: ${d.goal?.(this.level) ?? d.tagline}`, 'How to play:', ...d.controls.filter((c) => !c.startsWith('Esc'))]; }
  exit() { this.run?.dispose?.(); this.run = null; }
  persist() { save.set(`game:${this.def.id}`, this.profile); }
  diff(): 0 | 1 | 2 { return ({ easy: 0, normal: 1, hard: 2 } as const)[this.e.settings.difficulty]; }

  startLevel(i: number) {
    this.level = i; this.runTime = 0; this.e.onRestart = () => { this.run?.dispose?.(); this.startLevel(this.level); };
    this.run = this.def.createLevel({ engine: this.e, profile: this.profile, level: i, diff: this.diff(), seed: 1000 + i * 77 + this.profile.deaths });
    this.mode = 'play'; this.e.fade = 1;
  }
  endRun() { this.run?.dispose?.(); this.run = null; this.mode = 'select'; this.e.music(this.def.theme, 0.25); }
  toSlides(s: string[], after: Mode) { this.slides = s; this.slide = 0; this.afterSlides = after; this.mode = 'story'; this.t = 0; }

  update(dt: number) {
    this.t += dt; this.typeT += dt;
    const e = this.e, d = this.def, p = this.profile;
    if (this.mode !== this.lastMode) { if (this.mode !== 'play') e.fade = Math.max(e.fade, 0.55); this.lastMode = this.mode; this.typeT = 0; }
    const key = (c: string) => e.input.keyBuf.has(c);
    if (this.mode === 'intro' && (key('Enter') || key('Space'))) { this.startLevel(this.level); return; }
    if (this.mode === 'result') { if (key('KeyR')) { this.startLevel(this.level); return; } if (this.won && (key('Enter') || key('KeyN'))) { this.ui.btns.length = 0; this.nextFromResult(); return; } }
    if (this.mode === 'select' && key('Escape')) { this.mode = 'title'; return; }
    if (this.mode === 'title' && key('Enter')) { this.mode = 'select'; return; }
    if (this.mode === 'play' && this.run) {
      this.run.update(dt); this.runTime += dt; p.seconds += dt;
      if (this.run.state !== 'playing') {
        this.won = this.run.state === 'won';
        this.lastCoins = this.run.coins; this.lastStars = this.run.stars; this.lastSummary = this.run.summary;
        p.coins += this.lastCoins;
        if (this.won) {
          this.improved = this.lastStars > p.stars[this.level]; p.stars[this.level] = Math.max(p.stars[this.level], this.lastStars);
          const key = String(this.level); const bt = p.bests?.[key]; p.bests = p.bests ?? {}; if (bt === undefined || this.runTime < bt) { p.bests[key] = Math.round(this.runTime); }
          if (this.level < d.campaignLevels - 1 || this.level >= d.campaignLevels) p.unlocked = Math.max(p.unlocked, Math.min(this.totalLevels - 1, this.level + 1));
          else if (!p.finished) { p.finished = true; p.unlocked = Math.max(p.unlocked, Math.min(this.totalLevels - 1, this.level + 1)); }
          e.audio.sfx('win');
        } else { p.deaths++; e.audio.sfx('lose'); }
        this.persist(); this.run.dispose?.(); this.mode = 'result'; this.resultT = 0;
        e.music(d.theme, 0.15);
      }
      return;
    }
    if (this.mode === 'result') this.resultT += dt;
    if (this.mode === 'credits') { this.scroll += dt * 50; if (this.scroll > 1100 || e.input.mclick) { this.mode = 'select'; } }
    const id = this.ui.clicked(e);
    if (!id) { if (this.mode === 'story' && (e.input.pressed('jump') || key('Enter'))) { const full = (this.slides[this.slide] ?? '').length; if (this.typeT * 55 < full) this.typeT = 99; else this.advanceSlide(); } return; }
    if (id === 'back') { if (this.mode === 'title') this.leave(); else this.mode = this.mode === 'select' || this.mode === 'shop' ? 'title' : 'select'; return; }
    switch (this.mode) {
      case 'title':
        if (id === 'continue') this.mode = 'select';
        else if (id === 'new') { save.clear(`game:${d.id}`); this.profile = loadProfile(d.id, this.totalLevels); this.toSlides(d.story, 'select'); }
        else if (id === 'play') { if (p.unlocked === 0 && p.seconds === 0) this.toSlides(d.story, 'select'); else this.mode = 'select'; }
        break;
      case 'story': if (id === 'next') { const full = (this.slides[this.slide] ?? '').length; if (this.typeT * 55 < full) this.typeT = 99; else this.advanceSlide(); } break;
      case 'select':
        if (id === 'shop') this.mode = 'shop';
        else if (id === 'credits') { this.mode = 'credits'; this.scroll = 0; }
        else if (id.startsWith('lv')) { this.level = +id.slice(2); this.mode = 'intro'; }
        break;
      case 'intro': if (id === 'go') this.startLevel(this.level); break;
      case 'result':
        if (id === 'retry') this.startLevel(this.level);
        else if (id === 'menu') { this.mode = 'select'; e.music(d.theme, 0.25); }
        else if (id === 'shop') this.mode = 'shop';
        else if (id === 'next') this.nextFromResult();
        break;
      case 'shop': {
        const it = d.shop?.find((s) => s.id === id);
        if (it) {
          const own = p.owned[it.id] ?? 0;
          if ((p.coins >= it.cost * (own + 1) || e.settings.unlockAll) && own < (it.max ?? 1)) { if (!e.settings.unlockAll) p.coins -= it.cost * (own + 1); p.owned[it.id] = own + 1; e.audio.sfx('upgrade'); this.persist(); } else e.audio.sfx('error');
        }
        break;
      }
    }
  }
  nextFromResult() {
    const d = this.def;
    if (this.won && this.level === d.campaignLevels - 1) { this.toSlides(d.ending, 'credits'); this.scroll = 0; }
    else if (this.level + 1 < this.totalLevels) { this.level++; this.mode = 'intro'; }
    else this.mode = 'select';
  }
  advanceSlide() {
    this.e.audio.sfx('click');
    if (++this.slide >= this.slides.length) { this.mode = this.afterSlides; if (this.mode === 'credits') this.scroll = 0; }
  }

  bg(g: CanvasRenderingContext2D) {
    sky(g, this.def.id, pal.night, this.def.color, this.t);
    village(g, H - 120, this.t, this.def.id.length * 7, 1);
    const hill = g.createLinearGradient(0, H - 130, 0, H); hill.addColorStop(0, '#f4f9ff'); hill.addColorStop(1, '#bcd2f2'); g.fillStyle = hill; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, H - 90 + Math.sin(x * 0.012 + 1) * 18);
    g.lineTo(W, H); g.fill();
    stringLights(g, this.t, 70, 1);
    for (let i = 0; i < 6; i++) drawTree(g, 90 + i * 240, H - 80 + (i % 2) * 14, 1.1 + (i % 3) * 0.2, true, true, this.t);
    this.e.snow.draw(g, this.e.settings.quality === 'low' ? 40 : undefined);
  }

  draw(g: CanvasRenderingContext2D) {
    const e = this.e, d = this.def, p = this.profile;
    if (this.mode === 'play' && this.run) {
      this.run.draw(g);
      const gl = d.goal?.(this.level); if (gl && this.run.state === 'playing' && !e.paused) { g.font = '600 14px system-ui, -apple-system, sans-serif'; const gw = Math.min(520, g.measureText(gl).width + 40), gx = W - gw - 12, gy = 70; pill(g, gx, gy, gw, 30); g.fillStyle = pal.gold; g.fillRect(gx, gy, 3, 30); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(gl.length > 68 ? gl.slice(0, 66) + '…' : gl, gx + 14, gy + 20); }
      if (e.fade > 0) { g.fillStyle = `rgba(5,10,30,${e.fade})`; g.fillRect(0, 0, W, H); e.fade = Math.max(0, e.fade - 0.04); }
      return;
    }
    this.ui.begin();
    this.bg(g);
    const ui = this.ui;
    switch (this.mode) {
      case 'title': {
        d.emblem?.(g, W / 2, 400, this.t);
        text(g, d.title, W / 2, 140, 76, '#fff', 'center', true, true);
        text(g, d.tagline, W / 2, 185, 24, pal.ice, 'center');
        const has = p.seconds > 0 || p.unlocked > 0;
        ui.button(g, e, has ? 'continue' : 'play', W / 2 - 360, 560, 220, 60, has ? 'Continue' : 'Play', { sub: has ? `${fmtTime(p.seconds)} played` : undefined });
        ui.button(g, e, 'new', W / 2 - 110, 560, 220, 60, 'New game', { color: '#3a3f7a' });
        ui.button(g, e, 'back', W / 2 + 140, 560, 220, 60, 'Back to hub', { color: '#3a3f7a' });
        panel(g, 40, 220, 360, 70 + d.controls.length * 26);
        text(g, 'Controls', 60, 252, 20, pal.gold, 'left', true);
        d.controls.forEach((c, i) => text(g, c, 60, 282 + i * 26, 16, '#e8f1ff'));
        break;
      }
      case 'story': {
        panel(g, 160, 180, W - 320, 300);
        wrap(g, (this.slides[this.slide] ?? '').slice(0, Math.floor(this.typeT * 55)), 210, 260, W - 420, 38, 28, '#fff');
        for (let k = 0; k < this.slides.length; k++) { g.fillStyle = k === this.slide ? '#fff' : 'rgba(255,255,255,.3)'; g.fillRect(W / 2 - this.slides.length * 7 + k * 14, 450, 8, 8); }
        ui.button(g, e, 'next', W / 2 - 100, 520, 200, 56, this.slide + 1 >= this.slides.length ? 'Begin' : 'Next');
        drawSnowman(g, 110, 470, 1.6, { hat: 'top', hatColor: pal.ink, scarf: pal.bad, mood: 'smile', eyeDir: 1 });
        break;
      }
      case 'select': {
        navBar(g, 0, 0, W, d.title, `Coins ${p.coins} · ★ ${p.stars.reduce((a, b) => a + b, 0)}/${this.totalLevels * 3}`); ui.button(g, e, 'back', 12, 8, 96, 36, '‹ Back', { color: '#3a3f7a', size: 15 });
        const cols = Math.min(8, Math.max(5, Math.ceil(Math.sqrt(this.totalLevels * 1.6))));
        const bw = Math.min(140, (W - 120 - (cols - 1) * 14) / cols), bh = 84;
        const rows = Math.ceil(this.totalLevels / cols);
        const bh2 = rows > 4 ? 58 : bh;
        for (let i = 0; i < this.totalLevels; i++) {
          const c = i % cols, r = Math.floor(i / cols);
          const x = 60 + c * (bw + 14), y = 120 + r * (bh2 + 12);
          const open = i <= p.unlocked || e.settings.unlockAll;
          if (e.input.mx > x && e.input.mx < x + bw && e.input.my > y && e.input.my < y + bh2) this.hoverLevel = i;
          ui.button(g, e, `lv${i}`, x, y, bw, bh2, open ? `${i < d.campaignLevels ? i + 1 : '★'}` : '🔒', { enabled: open, size: 24, color: i >= d.campaignLevels ? '#7a3a9a' : undefined });
          if (open && bh2 >= 70) stars(g, x + bw / 2 - 22, y + bh2 - 14, p.stars[i], 3, 6);
          else if (open) stars(g, x + bw / 2 - 22, y + bh2 - 8, p.stars[i], 3, 4);
        }
        if (this.hoverLevel >= 0 && e.input.mx > 0) { const i = this.hoverLevel, nm = d.levelName(i) + (p.bests?.[String(i)] ? ` · best ${fmtTime(p.bests[String(i)])}` : ''); g.font = '16px system-ui'; const tw = g.measureText(nm).width + 24; const tx = clamp(e.input.mx + 14, 8, W - tw - 8), ty = clamp(e.input.my + 20, 8, H - 40); pill(g, tx, ty, tw, 30); text(g, nm, tx + 12, ty + 21, 16, '#fff'); this.hoverLevel = -1; }
        const by = 600;
        if (d.shop) ui.button(g, e, 'shop', 270, by, 180, 56, 'Shop', { sub: `${p.coins} coins` });
        if (p.finished) ui.button(g, e, 'credits', 480, by, 180, 56, 'Credits', { color: '#3a3f7a' });
        const total = Array.from({ length: d.campaignLevels }, (_, i) => d.levelMinutes(i)).reduce((a, b) => a + b, 0);
        text(g, `Campaign: ${d.campaignLevels} levels · ~${Math.round(total)} min of content`, W - 60, 636, 18, pal.ice, 'right');
        break;
      }
      case 'intro': {
        panel(g, 200, 160, W - 400, 380);
        text(g, `${this.level < d.campaignLevels ? `Level ${this.level + 1}` : 'Bonus'}`, W / 2, 220, 22, pal.gold, 'center', true);
        text(g, d.levelName(this.level), W / 2, 272, 44, '#fff', 'center', true);
        wrap(g, d.levelIntro(this.level), 260, 330, W - 520, 32, 22, '#e8f1ff');
        if (d.goal) { g.fillStyle = 'rgba(255,211,107,.12)'; g.fillRect(260, 420, W - 520, 34); g.fillStyle = pal.gold; g.fillRect(260, 420, 3, 34); text(g, `Goal: ${d.goal(this.level)}`, 276, 442, 15, '#fff', 'left', true); }
        text(g, `Controls: ${d.controls.filter((c) => !c.startsWith('Esc')).slice(0, 3).join('  ·  ')}`, W / 2, 482, 13, pal.ice, 'center'); text(g, `Estimated ${Math.round(d.levelMinutes(this.level))} min`, W / 2, 506, 14, pal.ice, 'center');
        ui.button(g, e, 'go', W / 2 - 110, 560, 220, 60, 'Start!', { sub: 'Enter / Space' });
        ui.button(g, e, 'back', 60, 600, 160, 50, 'Back', { color: '#3a3f7a' });
        break;
      }
      case 'result': {
        panel(g, 280, 130, W - 560, 460);
        const t = clamp(this.resultT * 2, 0, 1);
        if (this.won && this.improved) text(g, 'New best stars!', W / 2, 232, 18, pal.gold, 'center', true);
        text(g, this.won ? 'Level complete!' : 'Try again!', W / 2, 200, 46, this.won ? pal.good : pal.bad, 'center', true);
        if (this.won) stars(g, W / 2 - 62, 250, Math.floor(this.lastStars * t + 0.001), 3, 22);
        group(g, 340, 296, W - 680, this.lastSummary.length, 30); this.lastSummary.forEach((s, i) => text(g, s, W / 2, 317 + i * 30, 17, '#e8f1ff', 'center'));
        text(g, `+${this.lastCoins} coins   (total ${p.coins})`, W / 2, 322 + this.lastSummary.length * 30 + 14, 20, pal.gold, 'center', true);
        text(g, 'R: retry' + (this.won ? ' · Enter: next' : ''), W / 2, 570, 14, pal.ice, 'center');
        const bx = 320, by = 500;
        if (this.won) ui.button(g, e, 'next', bx, by, 180, 56, 'Next');
        ui.button(g, e, 'retry', bx + 200, by, 160, 56, 'Retry', { color: '#3a3f7a' });
        if (d.shop) ui.button(g, e, 'shop', bx + 380, by, 140, 56, 'Shop', { color: '#3a3f7a' });
        ui.button(g, e, 'menu', bx + 540, by, 120, 56, 'Menu', { color: '#3a3f7a' });
        break;
      }
      case 'shop': {
        navBar(g, 0, 0, W, 'Workshop shop', `Coins ${p.coins}`); ui.button(g, e, 'back', 12, 8, 96, 36, '‹ Back', { color: '#3a3f7a', size: 15 });
        const items = d.shop ?? [];
        const cols = items.length > 8 ? 3 : 2, w = (W - 120 - (cols - 1) * 16) / cols, h = items.length > 12 ? 58 : 72;
        items.forEach((it, i) => {
          const own = p.owned[it.id] ?? 0, max = it.max ?? 1, cost = it.cost * (own + 1);
          const c = i % cols, r = Math.floor(i / cols);
          ui.button(g, e, it.id, 60 + c * (w + 16), 110 + r * (h + 10), w, h, `${it.name}  ${own}/${max}`, {
            enabled: own < max && p.coins >= cost, size: 18, sub: own >= max ? 'Owned' : `${cost} coins — ${it.desc}`,
          });
        });
        break;
      }
      case 'credits': {
        const lines = ['', d.title, '', 'A Frostbound original', '', 'Design, code, procedural art & music', 'Claude (Anthropic) with JECK', '', 'Built with TypeScript, Canvas 2D & WebAudio', 'No external assets were used', '', 'Thank you for playing!', 'Merry Christmas!'];
        lines.forEach((l, i) => text(g, l, W / 2, H + 40 + i * 54 - this.scroll, i === 1 ? 54 : 26, i === 1 ? pal.gold : '#fff', 'center', i === 1));
        text(g, 'Click to skip', W - 30, H - 24, 14, pal.ice, 'right');
        break;
      }
      default: break;
    }
    if (e.fade > 0) { g.fillStyle = `rgba(5,10,30,${e.fade})`; g.fillRect(0, 0, W, H); e.fade = Math.max(0, e.fade - 0.05); }
  }
}
void rrect; void drawSnowman; void center;
