import { Engine, Scene } from './engine/engine';
import { GameShell, GameDef, loadProfile } from './engine/shell';
import { W, H, fmtTime } from './engine/util';
import { pal, sky, drawSnowman, drawTree, village, stringLights } from './engine/gfx';
import { Ui, text, panel, stars, wrap, ios, navBar, group, sectionHeader, pill } from './engine/ui';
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
  ui = new Ui(); t = 0; page: 'main' | 'settings' | 'loading' | 'welcome' | 'howto' = 'main'; msg = '';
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
      lab.style.cssText = 'position:absolute;left:0;bottom:0;padding:6px 12px;font:600 13px -apple-system,system-ui,sans-serif;color:#fff;background:rgba(32,34,48,.9);border-top:1px solid rgba(255,255,255,.2);border-right:1px solid rgba(255,255,255,.2)';
      img.onerror = () => { box.style.display = 'none'; }; box.append(img, lab); document.body.appendChild(box); this.prevBox = box; this.prevImg = img; this.prevLabel = lab;
    }
    const mode3d = h.onBtn ? !h.d3 : h.d3, key = `${h.id}-${mode3d ? '3d' : '2d'}`, r = this.e.canvas.getBoundingClientRect(), k = r.width / W, box = this.prevBox!;
    if (key !== this.prevKey) { this.prevKey = key; this.prevImg!.src = `./previews/${key}.gif`; this.prevLabel!.textContent = `${META[h.id].title} · ${mode3d ? '3D open world' : 'Classic 2D'}${h.onBtn ? ' (click to switch)' : ''}`; }
    const w = h.cw * k, hh = h.ch * k, bx = (h.b3.x - h.x) * k, by = (h.b3.y - h.y) * k, bw = h.b3.w * k, bh = h.b3.h * k;
    box.style.cssText += `;display:block;left:${r.left + h.x * k}px;top:${r.top + h.y * k}px;width:${w}px;height:${hh}px;clip-path:path(evenodd,'M0 0H${w}V${hh}H0Z M${bx} ${by}h${bw}v${bh}h${-bw}Z')`;
  }
  async open(id: string) {
    save.set('last:play', { id, d3: false }); this.page = 'loading'; this.msg = 'Loading…';
    try {
      const def = (await GAMES.find((g) => g.id === id)!.load()).default;
      const shell = new GameShell(this.e, def, () => this.e.setScene(this));
      this.e.setScene(shell);
      (window as any).__frostbound.shell = shell;
    } catch (err) { this.page = 'main'; console.error(err); }
  }
  async open3d(id: string) {
    save.set('last:play', { id, d3: true }); this.page = 'loading'; this.msg = 'Loading 3D…';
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
    if (this.page === 'settings' && e.input.pressed('pause')) this.page = 'main';
    if (!id) return;
    if (this.page === 'welcome') {
      if (id === 'dEasy' || id === 'dNormal' || id === 'dHard') { s.difficulty = id === 'dEasy' ? 'easy' : id === 'dHard' ? 'hard' : 'normal'; e.applySettings(); saveSettings(s); }
      else if (id === 'welcomeGo') { save.set('welcomed', true); this.page = 'main'; }
      return;
    }
    if (this.page === 'howto') { if (id === 'close') this.page = 'main'; return; }
    if (this.page === 'main') {
      if (id === 'howto') { this.page = 'howto'; return; }
      if (id === 'cont') { const l = save.get<{ id: string; d3: boolean } | null>('last:play', null); if (l) { if (l.d3) void this.open3d(l.id); else void this.open(l.id); } return; }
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
      else if (id === 'clay') { s.clay = !s.clay; e.applySettings(); }
      else if (id === 'unlock') { s.unlockAll = !s.unlockAll; e.applySettings(); e.say(s.unlockAll ? 'Everything unlocked' : 'Unlock everything off'); }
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
    for (let i = 0; i < 8; i++) drawTree(g, 60 + i * 175, H - 60 + (i % 2) * 12, 1 + (i % 3) * 0.2, true, true, this.t);
    e.snow.draw(g, e.settings.quality === 'low' ? 40 : undefined);
    // iOS status bar: clock, signal, battery
    { const d = new Date(), hh = d.getHours() % 12 || 12, mm = String(d.getMinutes()).padStart(2, '0'); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, W, 30); text(g, `${hh}:${mm}`, 24, 21, 15, '#fff', 'left', true);
      for (let i = 0; i < 4; i++) { g.fillStyle = '#fff'; g.fillRect(W - 120 + i * 6, 20 - i * 3 - 3, 4, 3 + i * 3); } text(g, 'Frostbound', W - 140, 21, 13, ios.label2, 'right');
      g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(W - 78.5, 9.5, 30, 14); g.fillStyle = ios.green; g.fillRect(W - 76, 12, 22, 9); g.fillStyle = '#fff'; g.fillRect(W - 47, 13, 3, 7); }
    if (this.page === 'main' || this.page === 'loading') { g.save(); g.shadowColor = 'rgba(160,210,255,.7)'; g.shadowBlur = 24; text(g, 'Frostbound', 40, 98, 48, '#fff', 'left', true); g.restore(); }
    let totalStars = 0; for (const gm of GAMES) totalStars += loadProfile(gm.id, META[gm.id].levels).stars.reduce((a, b) => a + b, 0);
    if (this.page === 'main' || this.page === 'loading') { if (!save.get('last:play', null)) text(g, 'Five Christmas games starring a very determined snowman. Tap a game to start', 42, 130, 18, ios.label2, 'left'); pill(g, W - 190, 118, 150, 30); text(g, `★ ${totalStars} collected`, W - 115, 139, 15, pal.gold, 'center', true); }
    for (let i = 0; i < 7; i++) { const tw = 0.5 + 0.5 * Math.sin(this.t * 2 + i * 1.7); g.globalAlpha = tw; g.fillStyle = pal.gold; g.beginPath(); g.arc(W / 2 - 300 + i * 100 + Math.sin(i) * 20, 40 + Math.cos(i * 2) * 14, 2 + tw * 2, 0, 6.3); g.fill(); } g.globalAlpha = 1;
    if (this.page !== 'main') this.hidePreview();
    if (this.page === 'settings') return this.drawSettings(g);
    if (this.page === 'welcome') return this.drawWelcome(g);
    if (this.page === 'howto') return this.drawHowTo(g);
    const order = GAMES.map((x) => x.id); this.hoverInfo = null;
    order.forEach((id, i) => {
      const m = META[id], row = i < 3 ? 0 : 1, n = row === 0 ? 3 : 2, idx = row === 0 ? i : i - 3;
      const cw = 360, ch = 190, gap = 30, total = n * cw + (n - 1) * gap;
      const x = (W - total) / 2 + idx * (cw + gap), y = 176 + row * (ch + 28);
      const hov = e.input.mx > x && e.input.mx < x + cw && e.input.my > y && e.input.my < y + ch;
      g.save(); if (hov) { g.translate(0, -4); }
      const d3 = default3d(), b3 = { x: x + cw - 104, y: y + ch - 52, w: 88, h: 38 }, hov3 = e.input.mx > b3.x && e.input.mx < b3.x + b3.w && e.input.my > b3.y && e.input.my < b3.y + b3.h; const pv = (hov || hov3) && !isCoarse && this.page === 'main';
      if (hov || hov3) this.hoverInfo = { id, x, y, cw, ch, b3, onBtn: hov3, d3 };
      this.ui.btns.push({ id: d3 ? `g:${id}` : `g3:${id}`, ...b3, enabled: true });
      this.ui.btns.push({ id: d3 ? `g3:${id}` : `g:${id}`, x, y, w: cw, h: ch, enabled: true });
      panel(g, x, y, cw, ch, hov ? 0.9 : 0.78);
      // app-icon tile (square), tinted with the game's colour, snowman clipped inside
      const ix = x + 16, iy = y + 16, isz = 120;
      g.save(); g.beginPath(); g.rect(ix, iy, isz, isz); g.clip();
      const ig = g.createLinearGradient(0, iy, 0, iy + isz); ig.addColorStop(0, m.color); ig.addColorStop(1, '#0b1430'); g.fillStyle = ig; g.fillRect(ix, iy, isz, isz);
      g.fillStyle = 'rgba(255,255,255,.08)'; for (let k = 0; k < 14; k++) g.fillRect(ix + ((k * 53) % isz), iy + ((k * 37 + this.t * 8 * (1 + (k % 3))) % isz), 2, 2);
      const looks = [{ hat: 'top' as const, scarf: pal.bad }, { hat: 'santa' as const, scarf: pal.teal }, { hat: 'beanie' as const, scarf: pal.gold }, { hat: 'crown' as const, scarf: pal.pink }, { hat: 'wizard' as const, scarf: pal.ice }];
      if (!pv) drawSnowman(g, ix + isz / 2, iy + isz - 6, 1.02, { ...looks[i], hatColor: pal.ink, tilt: Math.sin(this.t * 2 + i) * 0.05, mood: 'grin' });
      g.restore(); g.strokeStyle = hov ? ios.blue : 'rgba(255,255,255,.35)'; g.lineWidth = hov ? 2 : 1; g.strokeRect(ix + 0.5, iy + 0.5, isz - 1, isz - 1);
      const p = loadProfile(id, m.levels), done = p.stars.filter((s) => s > 0).length;
      if (!pv) {
        text(g, m.title, x + 150, y + 44, 24, '#fff', 'left', true);
        text(g, m.tag, x + 150, y + 68, 15, ios.label2, 'left');
        const pw = cw - 166; g.fillStyle = 'rgba(118,118,128,.36)'; g.fillRect(x + 150, y + 88, pw, 4); g.fillStyle = ios.blue; g.fillRect(x + 150, y + 88, pw * (done / m.levels), 4);
        text(g, `${done}/${m.levels} levels · ${fmtTime(p.seconds)}`, x + 150, y + 112, 13, ios.label2, 'left');
        if (p.seconds === 0) { g.fillStyle = ios.orange; g.fillRect(x + cw - 56, y + 10, 46, 20); text(g, 'NEW', x + cw - 33, y + 25, 12, '#000', 'center', true); }
        g.fillStyle = hov && !hov3 ? '#3395ff' : ios.blue; g.fillRect(x + 16, y + ch - 52, cw - 132, 38); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 16, y + ch - 52, cw - 132, 1);
        text(g, d3 ? 'Play 3D' : p.seconds > 0 ? 'Continue' : 'Play 2D', x + 16 + (cw - 132) / 2, y + ch - 26, 18, '#fff', 'center', true);
      }
      g.fillStyle = hov3 ? 'rgba(255,255,255,.28)' : ios.fill; g.fillRect(b3.x, b3.y, b3.w, b3.h); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.strokeRect(b3.x + 0.5, b3.y + 0.5, b3.w - 1, b3.h - 1);
      text(g, d3 ? '2D' : '3D', b3.x + b3.w / 2, b3.y + 26, 18, '#fff', 'center', true);
      g.restore();
    });
    this.updatePreview();
    this.ui.button(g, e, 'settings', W - 190, 62, 150, 44, 'Settings', { color: '#3a3f7a', size: 18 }); this.ui.button(g, e, 'howto', W - 350, 62, 150, 44, 'How to play', { color: '#3a3f7a', size: 18 });
    { const l = save.get<{ id: string; d3: boolean } | null>('last:play', null); if (l && META[l.id]) this.ui.button(g, e, 'cont', 42, 138, 360, 30, `Continue: ${META[l.id].title} ${l.d3 ? '3D' : '2D'}`, { size: 16 }); }
    pill(g, W / 2 - 330, H - 40, 660, 26); text(g, `Original art, music & code · M mute · F fullscreen · v${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}`, W / 2, H - 22, 13, ios.label2, 'center');
    if (this.page === 'loading') { panel(g, W / 2 - 150, H / 2 - 40, 300, 80); text(g, this.msg, W / 2, H / 2 + 8, 26, '#fff', 'center', true); }
  }
  drawWelcome(g: CanvasRenderingContext2D) {
    const e = this.e, ui = this.ui, s = e.settings, px = W / 2 - 360, py = 130;
    panel(g, px, py, 720, 450, 0.94); navBar(g, px, py, 720, 'Welcome to Frostbound');
    wrap(g, 'Five Christmas games starring one very determined snowman. Each one has a 3D open world and a classic 2D version, and starts with a short tutorial that tells you exactly what to do.', px + 36, py + 100, 648, 28, 18, '#fff');
    text(g, 'RECOMMENDED FIRST GAME: SNOWMAN SMASH', px + 36, py + 196, 13, pal.gold, 'left', true);
    text(g, 'How hard should it be? (change any time in Settings)', px + 36, py + 244, 16, ios.label2, 'left');
    (['easy', 'normal', 'hard'] as const).forEach((d, i) => { const on = s.difficulty === d; ui.button(g, e, d === 'easy' ? 'dEasy' : d === 'hard' ? 'dHard' : 'dNormal', px + 36 + i * 216, py + 262, 204, 48, d[0].toUpperCase() + d.slice(1), { color: on ? '#0a84ff' : '#3a3f7a', size: 18, sub: d === 'easy' ? 'more health and coins' : d === 'hard' ? 'tougher enemies' : 'recommended' }); });
    ui.button(g, e, 'welcomeGo', px + 36, py + 350, 648, 54, 'Start playing', { size: 20 });
  }
  drawHowTo(g: CanvasRenderingContext2D) {
    const e = this.e, ui = this.ui, px = 100, py = 70, pw = W - 200;
    panel(g, px, py, pw, 590, 0.94); navBar(g, px, py, pw, 'How to play'); ui.button(g, e, 'close', px + pw - 110, py + 8, 96, 36, 'Done', { size: 16 });
    const rows: [string, string, string][] = [
      ['Snowman Smash', 'Smash every snowman before your hearts run out.', 'WASD move · Space jump · click throw · R snow bomb. Walk over glowing piles to refill.'],
      ['Frosty Forge', 'Build the snowmen customers order.', 'E roll a ball over fresh snow, stack big to small on a glowing ring, then dress it.'],
      ['North Pole Express', 'Reach the goal, collect gifts and Present Caches.', 'WASD run · Space jump (twice for double jump). Follow the golden beam.'],
      ['Elf Defense', 'Stop the gremlins reaching the Workshop.', 'Pick a tower (1-4), click beside the road to build, Space starts the wave, U upgrades.'],
      ['Midnight Sleigh', 'Deliver gifts down chimneys before dawn.', 'Mouse steer · click fire · Space drop a gift over a chimney · Shift boost.'],
    ];
    rows.forEach((r, i) => { const y = py + 76 + i * 92; group(g, px + 24, y, pw - 48, 1, 80); text(g, r[0], px + 44, y + 28, 19, '#fff', 'left', true); text(g, r[1], px + 44, y + 52, 15, pal.gold, 'left'); text(g, r[2], px + 44, y + 72, 13, ios.label2, 'left'); });
    text(g, 'On a phone: left thumb moves, right side looks or aims, big buttons do the actions. Every pause menu shows the controls again.', px + 24, py + 560, 14, ios.label2, 'left');
  }
  drawSettings(g: CanvasRenderingContext2D) {
    const e = this.e, s = e.settings, ui = this.ui;
    const px = 120, py = 96, pw = W - 240, ph = 620;
    panel(g, px, py, pw, ph, 0.9);
    navBar(g, px, py, pw, 'Settings');
    ui.button(g, e, 'close', px + pw - 110, py + 8, 96, 36, 'Done', { size: 16 });
    const L = px + 24, LW = 470, rh = 34;
    let y = py + 80;
    sectionHeader(g, L, y - 8, 'Sound'); y += 4; group(g, L, y, LW, 3, rh);
    const slider = (id: 'master' | 'music' | 'sfx', label: string, yy: number) => {
      text(g, label, L + 16, yy + 25, 16, '#fff'); const x = L + 150, w = LW - 180;
      ui.btns.push({ id, x, y: yy + 4, w, h: 30, enabled: true });
      g.fillStyle = 'rgba(118,118,128,.5)'; g.fillRect(x, yy + 17, w, 4); g.fillStyle = ios.blue; g.fillRect(x, yy + 17, w * s[id], 4);
      g.fillStyle = '#fff'; g.fillRect(x + w * s[id] - 5, yy + 9, 10, 20); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + w * s[id] - 5, yy + 26, 10, 3);
    };
    slider('master', 'Master', y); slider('music', 'Music', y + rh); slider('sfx', 'Effects', y + rh * 2); y += rh * 3 + 30;
    sectionHeader(g, L, y - 8, 'Gameplay'); y += 4; group(g, L, y, LW, 4, rh);
    ui.toggle(g, e, 'rm', L, y, 'Reduced motion', s.reducedMotion, LW, rh); ui.toggle(g, e, 'cb', L, y + rh, 'Colorblind-safe colors', s.colorblind, LW, rh);
    ui.toggle(g, e, 'shake', L, y + rh * 2, 'Screen shake', s.shake, LW, rh); ui.toggle(g, e, 'fps', L, y + rh * 3, 'FPS counter', s.showFps, LW, rh); y += rh * 4 + 30;
    sectionHeader(g, L, y - 8, 'Display'); y += 4; group(g, L, y, LW, 6, rh);
    ui.row(g, e, 'ql', L, y, 'Quality', s.quality, LW, rh); ui.row(g, e, 'diff', L, y + rh, 'Difficulty', s.difficulty, LW, rh);
    ui.row(g, e, 'gfx', L, y + rh * 2, '3D graphics', GFX_NAMES[s.gfx] ?? s.gfx, LW, rh); ui.row(g, e, 'dm', L, y + rh * 3, 'Default mode', default3d() ? '3D' : '2D', LW, rh);
    ui.toggle(g, e, 'clay', L, y + rh * 4, 'Claymation look', s.clay, LW, rh); ui.toggle(g, e, 'unlock', L, y + rh * 5, 'Unlock everything', s.unlockAll, LW, rh);
    const R = L + LW + 30, RW = pw - LW - 78; y = py + 80;
    sectionHeader(g, R, y - 8, 'Key bindings'); y += 4; group(g, R, y, RW, ACTIONS.length, 40);
    ACTIONS.forEach((a, i) => ui.row(g, e, `key:${a}`, R, y + i * 40, a[0].toUpperCase() + a.slice(1), this.rebind === a ? 'press a key…' : e.input.bindings[a].map(keyName).join(' / '), RW, 40));
    y += ACTIONS.length * 40 + 20; ui.button(g, e, 'resetkeys', R, y, RW, 38, 'Reset keys', { size: 16, color: '#3a3f7a' });
    y += 52; ui.button(g, e, 'resetall', R, y, RW, 38, this.confirmReset > 0 ? 'Tap again to ERASE' : 'Erase all progress', { size: 16, color: '#8a2a3a' });
    wrap(g, 'Mouse and touch work everywhere. Gamepad: stick/d-pad, A, B, X, Start.', R, y + 66, RW, 18, 13, ios.label2);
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
  if (!save.get('welcomed', false) && !location.hash) hub.page = 'welcome';
  const h = location.hash.replace('#', '');
  if (GAMES.some((g) => g.id === h)) void hub.open(h);
  else if (/3d$/.test(h) && GAMES.some((g) => g.id === h.slice(0, -2))) void hub.open3d(h.slice(0, -2));
  window.addEventListener('hashchange', () => { const n = location.hash.replace('#', ''); if (GAMES.some((g) => g.id === n)) void hub.open(n); else if (/3d$/.test(n) && GAMES.some((g) => g.id === n.slice(0, -2))) void hub.open3d(n.slice(0, -2)); });
}
boot();
void stars;
