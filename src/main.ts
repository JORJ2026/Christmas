import { Engine, Scene } from './engine/engine';
import { GameShell, GameDef, loadProfile } from './engine/shell';
import { W, H, fmtTime } from './engine/util';
import { pal, sky, drawSnowman, drawTree, village, stringLights } from './engine/gfx';
import { Ui, text, panel, stars, wrap } from './engine/ui';
import { ACTIONS, keyName, Action } from './engine/input';
import { saveSettings, save } from './engine/save';
import { isMobile, isIOS, isStandalone, isCoarse } from './engine/device';
declare const __APP_VERSION__: string;
const GFX_ORDER = ['potato', 'low', 'medium', 'high', 'ultra', 'super'] as const;
const GFX_NAMES: Record<string, string> = { potato: 'Potato', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', super: 'Supercomputer' };

type Loader = () => Promise<{ default: GameDef }>;
export const GAMES: { id: string; load: Loader }[] = [
  { id: 'smash', load: () => import('./games/smash') },
  { id: 'forge', load: () => import('./games/forge') },
  { id: 'express', load: () => import('./games/express') },
  { id: 'defense', load: () => import('./games/defense') },
  { id: 'sleigh', load: () => import('./games/sleigh') },
];
const META: Record<string, { title: string; tag: string; color: string; levels: number }> = {
  smash: { title: 'Snowman Smash', tag: 'Snowball arena battles', color: '#a02840', levels: 10 },
  forge: { title: 'Frosty Forge', tag: 'Roll, stack & dress snowmen', color: '#1f7a6a', levels: 8 },
  express: { title: 'North Pole Express', tag: 'Precision platforming', color: '#3a4fb0', levels: 48 },
  defense: { title: 'Elf Defense', tag: 'Toy workshop tower defense', color: '#6a3a9a', levels: 5 },
  sleigh: { title: 'Midnight Sleigh', tag: 'Roguelite sleigh flight', color: '#b07a1a', levels: 4 },
};

const webglOk = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
const default3d = () => save.get<string>('mode:default', webglOk ? '3d' : '2d') === '3d' && webglOk;

class Blank implements Scene { update() { /* idle while 3D runs */ } draw(g: CanvasRenderingContext2D) { g.fillStyle = '#0b1430'; g.fillRect(0, 0, W, H); } }

class Hub implements Scene {
  ui = new Ui(); t = 0; page: 'main' | 'settings' | 'loading' = 'main'; msg = '';
  rebind: Action | null = null; confirmReset = 0;
  constructor(public e: Engine) {}
  enter() { this.e.music('hub', 0.3); }
  exit() { this.hidePreview(); }
  hoverInfo: { id: string; x: number; y: number; cw: number; ch: number; b3: { x: number; y: number; w: number; h: number }; onBtn: boolean; d3: boolean } | null = null;
  prevBox: HTMLDivElement | null = null; prevImg: HTMLImageElement | null = null; prevLabel: HTMLDivElement | null = null; prevKey = '';
  hidePreview() { if (this.prevBox) this.prevBox.style.display = 'none'; this.prevKey = ''; }
  /** Hovering a card plays a looping GIF of that game mode; hovering the small toggle previews the other mode. */
  updatePreview() {
    const h = this.hoverInfo;
    if (!h || this.page !== 'main' || isCoarse) return this.hidePreview();
    if (!this.prevBox) {
      const box = document.createElement('div'), img = document.createElement('img'), lab = document.createElement('div');
      box.style.cssText = 'position:fixed;z-index:4;pointer-events:none;overflow:hidden;background:#0b1430;display:none'; img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block'; img.alt = '';
      lab.style.cssText = 'position:absolute;left:0;bottom:0;padding:5px 10px;font:700 13px system-ui;color:#fff;background:rgba(11,20,48,.85);letter-spacing:.04em';
      img.onerror = () => { box.style.display = 'none'; }; box.append(img, lab); document.body.appendChild(box); this.prevBox = box; this.prevImg = img; this.prevLabel = lab;
    }
    const mode3d = h.onBtn ? !h.d3 : h.d3, key = `${h.id}-${mode3d ? '3d' : '2d'}`, r = this.e.canvas.getBoundingClientRect(), k = r.width / W, box = this.prevBox!;
    if (key !== this.prevKey) { this.prevKey = key; this.prevImg!.src = `./previews/${key}.gif`; this.prevLabel!.textContent = `${META[h.id].title} · ${mode3d ? '3D open world' : 'Classic 2D'}${h.onBtn ? ' (click to switch)' : ''}`; }
    const w = h.cw * k, hh = h.ch * k, bx = (h.b3.x - h.x) * k, by = (h.b3.y - h.y) * k, bw = h.b3.w * k, bh = h.b3.h * k;
    box.style.cssText += `;display:block;left:${r.left + h.x * k}px;top:${r.top + h.y * k}px;width:${w}px;height:${hh}px;clip-path:path(evenodd,'M0 0H${w}V${hh}H0Z M${bx} ${by}h${bw}v${bh}h${-bw}Z')`;
  }
  async open(id: string) {
    this.page = 'loading'; this.msg = 'Loading…';
    try {
      const def = (await GAMES.find((g) => g.id === id)!.load()).default;
      const shell = new GameShell(this.e, def, () => this.e.setScene(this));
      this.e.setScene(shell);
      (window as any).__frostbound.shell = shell;
    } catch (err) { this.page = 'main'; console.error(err); }
  }
  async open3d(id: string) {
    this.page = 'loading'; this.msg = 'Loading 3D…';
    try {
      const { start3d } = await import('./world3d');
      await start3d(this.e, id, () => { this.page = 'main'; this.e.setScene(this); });
      this.page = 'main'; this.e.setScene(new Blank());
    } catch (err) { this.page = 'main'; console.error(err); this.e.say('3D mode needs WebGL, which is unavailable'); }
  }
  update(dt: number) {
    this.t += dt; this.confirmReset = Math.max(0, this.confirmReset - dt);
    const e = this.e, s = e.settings;
    const id = this.ui.clicked(e);
    if (e.input.mdown && this.page === 'settings') {
      const m = /^(master|music|sfx)$/;
      for (const b of this.ui.btns) if (m.test(b.id) && e.input.mx >= b.x && e.input.mx <= b.x + b.w && e.input.my >= b.y - 10 && e.input.my <= b.y + b.h + 10) {
        (s as any)[b.id] = Math.round(Math.max(0, Math.min(1, (e.input.mx - b.x) / b.w)) * 20) / 20; e.applySettings();
      }
    }
    if (!id) return;
    if (this.page === 'main') {
      if (id === 'settings') this.page = 'settings';
      else if (id.startsWith('g:')) void this.open(id.slice(2));
      else if (id.startsWith('g3:')) void this.open3d(id.slice(3));
    } else if (this.page === 'settings') {
      if (id === 'close') this.page = 'main';
      else if (id === 'rm') { s.reducedMotion = !s.reducedMotion; e.applySettings(); }
      else if (id === 'cb') { s.colorblind = !s.colorblind; e.applySettings(); }
      else if (id === 'dm') { save.set('mode:default', default3d() ? '2d' : '3d'); }
      else if (id === 'gfx') { const L = GFX_ORDER; s.gfx = L[(L.indexOf(s.gfx) + 1) % L.length]; e.applySettings(); }
      else if (id === 'ql') { s.quality = s.quality === 'high' ? 'low' : 'high'; e.applySettings(); }
      else if (id === 'diff') { s.difficulty = s.difficulty === 'easy' ? 'normal' : s.difficulty === 'normal' ? 'hard' : 'easy'; e.applySettings(); }
      else if (id === 'resetkeys') { s.keys = {}; e.applySettings(); }
      else if (id === 'shake') { s.shake = !s.shake; e.applySettings(); }
      else if (id === 'fps') { s.showFps = !s.showFps; e.applySettings(); }
      else if (id === 'resetall') { if (this.confirmReset > 0) { for (const g of GAMES) save.clear('game:' + g.id); save.clear('forge:gallery'); this.confirmReset = 0; e.say('All game progress erased'); } else this.confirmReset = 4; }
      else if (id.startsWith('key:')) {
        const a = id.slice(4) as Action; this.rebind = a;
        e.input.rebinding = (code) => { s.keys[a] = [code]; this.rebind = null; e.applySettings(); };
      }
    }
  }
  draw(g: CanvasRenderingContext2D) {
    const e = this.e; this.ui.begin();
    sky(g, 'hub', pal.night, '#27407f', this.t);
    village(g, H - 100, this.t, 11, 1.1);
    const hl = g.createLinearGradient(0, H - 110, 0, H); hl.addColorStop(0, '#f4f9ff'); hl.addColorStop(1, '#b6cdee'); g.fillStyle = hl; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, H - 70 + Math.sin(x * 0.01) * 16);
    g.lineTo(W, H); g.fill();
    stringLights(g, this.t, 8, 2);
    for (let i = 0; i < 8; i++) drawTree(g, 60 + i * 175, H - 60 + (i % 2) * 12, 1 + (i % 3) * 0.2, true, true, this.t);
    e.snow.draw(g, e.settings.quality === 'low' ? 40 : undefined);
    g.save(); g.shadowColor = 'rgba(160,210,255,.9)'; g.shadowBlur = 28; text(g, 'FROSTBOUND', W / 2, 98, 74, '#fff', 'center', true, true); g.restore();
    let totalStars = 0; for (const gm of GAMES) totalStars += loadProfile(gm.id, META[gm.id].levels).stars.reduce((a, b) => a + b, 0);
    text(g, `Five Christmas games starring a very determined snowman  ·  ★ ${totalStars} collected`, W / 2, 130, 22, pal.ice, 'center');
    for (let i = 0; i < 7; i++) { const tw = 0.5 + 0.5 * Math.sin(this.t * 2 + i * 1.7); g.globalAlpha = tw; g.fillStyle = pal.gold; g.beginPath(); g.arc(W / 2 - 300 + i * 100 + Math.sin(i) * 20, 40 + Math.cos(i * 2) * 14, 2 + tw * 2, 0, 6.3); g.fill(); } g.globalAlpha = 1;
    if (this.page !== 'main') this.hidePreview();
    if (this.page === 'settings') return this.drawSettings(g);
    const order = GAMES.map((x) => x.id); this.hoverInfo = null;
    order.forEach((id, i) => {
      const m = META[id], row = i < 3 ? 0 : 1, n = row === 0 ? 3 : 2, idx = row === 0 ? i : i - 3;
      const cw = 360, ch = 200, gap = 30, total = n * cw + (n - 1) * gap;
      const x = (W - total) / 2 + idx * (cw + gap), y = 170 + row * (ch + 24);
      const hov = e.input.mx > x && e.input.mx < x + cw && e.input.my > y && e.input.my < y + ch;
      g.save(); if (hov) { g.translate(0, -4); }
      const d3 = default3d(), b3 = { x: x + cw - 96, y: y + ch - 52, w: 82, h: 38 }, hov3 = e.input.mx > b3.x && e.input.mx < b3.x + b3.w && e.input.my > b3.y && e.input.my < b3.y + b3.h; const pv = (hov || hov3) && !isCoarse && this.page === 'main';
      if (hov || hov3) this.hoverInfo = { id, x, y, cw, ch, b3, onBtn: hov3, d3 };
      this.ui.btns.push({ id: d3 ? `g:${id}` : `g3:${id}`, ...b3, enabled: true });
      this.ui.btns.push({ id: d3 ? `g3:${id}` : `g:${id}`, x, y, w: cw, h: ch, enabled: true });
      g.fillStyle = m.color; g.globalAlpha = 0.95; g.beginPath(); g.roundRect(x, y, cw, ch, 16); g.fill(); g.globalAlpha = 1;
      g.strokeStyle = hov ? pal.gold : 'rgba(255,255,255,.4)'; g.lineWidth = hov ? 4 : 2; g.beginPath(); g.roundRect(x, y, cw, ch, 16); g.stroke();
      const looks = [{ hat: 'top' as const, scarf: pal.bad }, { hat: 'santa' as const, scarf: pal.teal }, { hat: 'beanie' as const, scarf: pal.gold }, { hat: 'crown' as const, scarf: pal.pink }, { hat: 'wizard' as const, scarf: pal.ice }];
      if (!pv) drawSnowman(g, x + 70, y + 150, 1.5, { ...looks[i], hatColor: pal.ink, tilt: Math.sin(this.t * 2 + i) * 0.05, mood: 'grin' });
      if (!pv) text(g, m.title, x + 140, y + 60, 28, '#fff', 'left', true);
      if (!pv) text(g, m.tag, x + 140, y + 90, 18, 'rgba(255,255,255,.85)', 'left');
      const p = loadProfile(id, m.levels);
      const done = p.stars.filter((s) => s > 0).length;
      if (!pv) text(g, `${done}/${m.levels} levels · ${fmtTime(p.seconds)}`, x + 140, y + 130, 16, pal.gold, 'left');
      if (!pv) text(g, d3 ? 'Play 3D ▶' : p.seconds > 0 ? 'Continue ▶' : 'Play ▶', x + 140, y + 170, 22, '#fff', 'left', true);
      g.save(); g.fillStyle = hov3 ? '#ffd36b' : '#0b1430'; g.strokeStyle = pal.gold; g.lineWidth = 2; g.beginPath(); g.roundRect(b3.x, b3.y, b3.w, b3.h, 10); g.fill(); g.stroke(); g.restore();
      text(g, d3 ? '2D' : '3D ◆', b3.x + b3.w / 2, b3.y + 26, 19, hov3 ? '#0b1430' : pal.gold, 'center', true);
      if (p.seconds === 0 && !pv) { g.fillStyle = pal.gold; g.beginPath(); g.roundRect(x + cw - 64, y + 12, 52, 24, 12); g.fill(); text(g, 'NEW', x + cw - 38, y + 29, 14, pal.ink, 'center', true); }
      g.restore();
    });
    this.updatePreview();
    this.ui.button(g, e, 'settings', W - 190, 30, 160, 46, 'Settings', { color: '#3a3f7a', size: 20 });
    text(g, `Original art, music & code · no external assets · M mute · F fullscreen · v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}`, W / 2, H - 14, 14, 'rgba(255,255,255,.6)', 'center');
    if (this.page === 'loading') { panel(g, W / 2 - 150, H / 2 - 40, 300, 80); text(g, this.msg, W / 2, H / 2 + 8, 26, '#fff', 'center', true); }
  }
  drawSettings(g: CanvasRenderingContext2D) {
    const e = this.e, s = e.settings;
    panel(g, 140, 150, W - 280, 550, 0.92);
    text(g, 'Settings', 180, 205, 36, '#fff', 'left', true);
    const slider = (id: 'master' | 'music' | 'sfx', label: string, y: number) => {
      text(g, label, 180, y + 8, 20, '#fff'); const x = 320, w = 260;
      this.ui.btns.push({ id, x, y: y - 8, w, h: 22, enabled: true });
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, y - 2, w, 10); g.fillStyle = pal.gold; g.fillRect(x, y - 2, w * s[id], 10);
      g.beginPath(); g.arc(x + w * s[id], y + 3, 10, 0, 6.3); g.fill();
    };
    slider('master', 'Master', 250); slider('music', 'Music', 295); slider('sfx', 'Effects', 340);
    const on = (b: boolean) => (b ? 'On' : 'Off');
    this.ui.button(g, e, 'rm', 180, 372, 400, 38, `Reduced motion: ${on(s.reducedMotion)}`, { size: 18 });
    this.ui.button(g, e, 'cb', 180, 414, 400, 38, `Colorblind-safe colors: ${on(s.colorblind)}`, { size: 18 });
    this.ui.button(g, e, 'ql', 180, 456, 400, 38, `Quality: ${s.quality}`, { size: 18 });
    this.ui.button(g, e, 'diff', 180, 498, 400, 38, `Difficulty: ${s.difficulty}`, { size: 18 });
    text(g, 'Key bindings (click to remap)', 640, 250, 22, pal.gold, 'left', true);
    ACTIONS.forEach((a, i) => {
      const y = 270 + i * 44;
      this.ui.button(g, e, `key:${a}`, 640, y, 460, 38, this.rebind === a ? `${a}: press a key…` : `${a}: ${e.input.bindings[a].map(keyName).join(' / ')}`, { size: 16 });
    });
    this.ui.button(g, e, 'resetkeys', 640, 630, 220, 34, 'Reset keys', { size: 16, color: '#3a3f7a' });
    this.ui.button(g, e, 'dm', 400, 584, 180, 34, `Default: ${default3d() ? '3D' : '2D'}`, { size: 14 });
    this.ui.button(g, e, 'gfx', 180, 584, 214, 34, `3D graphics: ${GFX_NAMES[s.gfx] ?? s.gfx}`, { size: 14 });
    this.ui.button(g, e, 'shake', 180, 542, 190, 34, `Screen shake: ${on(s.shake)}`, { size: 14 });
    this.ui.button(g, e, 'fps', 380, 542, 200, 34, `FPS counter: ${on(s.showFps)}`, { size: 14 });
    this.ui.button(g, e, 'resetall', 880, 630, 240, 34, this.confirmReset > 0 ? 'Click again to ERASE' : 'Erase all progress', { size: 14, color: '#8a2a3a' });
    this.ui.button(g, e, 'close', 180, 628, 400, 40, 'Done');
    wrap(g, 'Mouse and touch work everywhere. Gamepad: stick/d-pad, A, B, X, Start.', 640, 688, 480, 18, 13, pal.ice);
    saveSettings(s);
  }
}

function boot() {
  const root = document.getElementById('app')!;
  const engine = new Engine(root);
  if (isMobile && !save.get<boolean>('gfx:init', false)) { engine.settings.gfx = 'medium'; save.set('gfx:init', true); saveSettings(engine.settings); }
  (window as any).__frostbound = { engine, shell: null, GAMES };
  const hub = new Hub(engine);
  engine.setScene(hub);
  engine.start();
  (window as any).__fbReady = true; document.getElementById('boot')?.remove();
  if (isIOS && !isStandalone && !save.get<boolean>('tip:ios', false)) { save.set('tip:ios', true); engine.say('Tip: Share → Add to Home Screen for full-screen play'); }
  const h = location.hash.replace('#', '');
  if (GAMES.some((g) => g.id === h)) void hub.open(h);
  else if (/3d$/.test(h) && GAMES.some((g) => g.id === h.slice(0, -2))) void hub.open3d(h.slice(0, -2));
  window.addEventListener('hashchange', () => { const n = location.hash.replace('#', ''); if (GAMES.some((g) => g.id === n)) void hub.open(n); else if (/3d$/.test(n) && GAMES.some((g) => g.id === n.slice(0, -2))) void hub.open3d(n.slice(0, -2)); });
}
boot();
void stars;
