import { GameDef, LevelRun, LevelCtx, ShopItem } from '../engine/shell';
import { W, H, TAU, clamp, dist, mulberry32, rr, ri, rand, circleRect, Rect } from '../engine/util';
import { pal, drawSnowman, drawTree, sky, rrect, SnowmanLook } from '../engine/gfx';
import { text, hearts, bar, panel, hudStrip } from '../engine/ui';
import type { Engine } from '../engine/engine';

interface Ammo { id: string; name: string; color: string; dmg: number; spd: number; cost: number; r: number; bounce?: number; aoe?: number; slow?: number; burn?: number; split?: number; homing?: boolean; pierce?: number; nova?: boolean; price: number }
export const AMMO: Ammo[] = [
  { id: 'packed', name: 'Packed', color: '#f4f9ff', dmg: 1, spd: 520, cost: 6, r: 8, price: 0 },
  { id: 'ice', name: 'Ice', color: '#a8e6ff', dmg: 1, spd: 800, cost: 8, r: 7, price: 40 },
  { id: 'ricochet', name: 'Ricochet', color: '#b9ffcf', dmg: 1, spd: 560, cost: 8, r: 8, bounce: 3, price: 70 },
  { id: 'glitter', name: 'Glitter', color: '#ffd36b', dmg: 0.5, spd: 540, cost: 8, r: 8, slow: 3, price: 80 },
  { id: 'splat', name: 'Splat', color: '#ffffff', dmg: 1, spd: 460, cost: 14, r: 10, aoe: 70, price: 110 },
  { id: 'candy', name: 'Candy', color: '#ff6f8f', dmg: 1, spd: 520, cost: 10, r: 8, slow: 4, burn: 1, price: 120 },
  { id: 'cocoa', name: 'Cocoa', color: '#b5733c', dmg: 0.5, spd: 520, cost: 10, r: 8, burn: 3, price: 130 },
  { id: 'split', name: 'Split', color: '#c7b6ff', dmg: 0.8, spd: 540, cost: 16, r: 7, split: 3, price: 150 },
  { id: 'jingle', name: 'Jingle', color: '#fff3a8', dmg: 1, spd: 420, cost: 12, r: 8, homing: true, price: 170 },
  { id: 'pierce', name: 'Icicle', color: '#8fd3ff', dmg: 1, spd: 700, cost: 12, r: 6, pierce: 4, price: 190 },
  { id: 'giant', name: 'Giant', color: '#e8f3ff', dmg: 3, spd: 340, cost: 24, r: 18, aoe: 40, price: 220 },
  { id: 'nova', name: 'Nova', color: '#7ff0ff', dmg: 1, spd: 480, cost: 22, r: 9, nova: true, price: 260 },
];
const UPG = [
  { id: 'hp', name: 'Thick Scarf', desc: '+1 heart', price: 80, max: 3 },
  { id: 'regen', name: 'Snow Well', desc: 'faster snow regen', price: 70, max: 3 },
  { id: 'wall', name: 'Sturdy Walls', desc: 'walls last longer', price: 60, max: 3 },
  { id: 'speed', name: 'Ice Skates', desc: 'move faster', price: 70, max: 3 },
];
const shop: ShopItem[] = [
  ...AMMO.filter((a) => a.price > 0).map((a) => ({ id: 'a_' + a.id, name: `${a.name} snow`, desc: `${a.cost} snow/throw`, cost: a.price, max: 1 })),
  ...UPG.map((u) => ({ id: u.id, name: u.name, desc: u.desc, cost: u.price, max: u.max })),
];

const NAMES = ['Frosty Meadow', 'Pine Hollow', "Baron Blizzard's Rink", 'Candy Ridge', 'Icicle Alley', "Frostbeard's Hall", 'Gingerbread Square', 'Glacier Pass', 'Midnight Courtyard', 'The Snow Throne'];
const INTROS = [
  'Your fort is under attack! Rival snowmen are marching in. Learn to throw, aim and dodge.',
  'Tall pines make fine cover. Lobbers arc snowballs over walls, so watch the red circles on the ground.',
  'Baron Blizzard rules the frozen rink. Beat his waves, then the Baron himself.',
  'Dashers charge in candy-striped slides. Sidestep, then strike back.',
  'Narrow alleys favour ricochets. Bounce your shots around corners.',
  "Frostbeard hurls storms of lobs. Keep moving and build walls to buy time.",
  'Shielded snowmen block frontal hits. Circle around and hit them from behind.',
  'Slippery glaciers make everyone slide. Mind your footing.',
  'Moonlit and crowded. Every enemy type is here, and they are coordinating.',
  'The Snow King waits on his throne of ice. Everything you have learned is needed now.',
];
const BOSSES: Record<number, { name: string; hp: number; hat: SnowmanLook['hat']; scale: number }> = {
  2: { name: 'Baron Blizzard', hp: 36, hat: 'top', scale: 2.2 },
  5: { name: 'Frostbeard', hp: 52, hat: 'wizard', scale: 2.4 },
  9: { name: 'The Snow King', hp: 80, hat: 'crown', scale: 2.7 },
};
type EType = 'grunt' | 'lobber' | 'dasher' | 'shield' | 'sprayer' | 'boss';
const ETYPES: Record<Exclude<EType, 'boss'>, { hp: number; spd: number; hat: SnowmanLook['hat']; scarf: string; r: number; cdv: number; scale: number }> = {
  grunt: { hp: 2, spd: 85, hat: 'beanie', scarf: '#e5384f', r: 18, cdv: 2.0, scale: 0.8 },
  lobber: { hp: 3, spd: 60, hat: 'pirate', scarf: '#ff9a3c', r: 18, cdv: 3.3, scale: 0.85 },
  dasher: { hp: 2, spd: 70, hat: 'antlers', scarf: '#ff6f8f', r: 18, cdv: 3, scale: 0.8 },
  shield: { hp: 4, spd: 55, hat: 'santa', scarf: '#8a5a2b', r: 22, cdv: 3.6, scale: 0.95 },
  sprayer: { hp: 6, spd: 50, hat: 'wizard', scarf: '#b07aff', r: 24, cdv: 3, scale: 1.1 },
};
interface Ball { x: number; y: number; vx: number; vy: number; r: number; dmg: number; ammo: Ammo | null; friendly: boolean; life: number; bounces: number; pierce: number; hitIds: Set<number>; lob?: { sx: number; sy: number; tx: number; ty: number; t: number; dur: number; rad: number } }
interface Enemy { id: number; type: EType; x: number; y: number; vx: number; vy: number; hp: number; max: number; r: number; cd: number; state: 'move' | 'wind' | 'dash' | 'stun'; timer: number; face: number; slow: number; burn: number; flash: number; spawn: number; scale: number; phase: number }
interface Wall { x: number; y: number; w: number; h: number; hp: number; max: number }

let uid = 1;
class Level implements LevelRun {
  state: 'playing' | 'won' | 'lost' = 'playing'; coins = 0; stars = 0; summary: string[] = []; bloom = 0.06; gg!: CanvasRenderingContext2D;
  e: Engine; c: LevelCtx; rng: () => number;
  px = W / 2; py = H / 2 + 60; pvx = 0; pvy = 0; hp: number; maxHp: number; snow = 100; hurtT = 0; throwCd = 0; charge = 0; face = 1; aimA = 0;
  balls: Ball[] = []; enemies: Enemy[] = []; walls: Wall[] = []; obst: { x: number; y: number; r: number; kind: 'tree' | 'rock' }[] = []; ice: { x: number; y: number; r: number }[] = []; piles: { x: number; y: number; t: number; heart?: boolean }[] = []; foot: { x: number; y: number; t: number }[] = []; footT = 0; pileT = 0; waveDmg = 0; lastAmmo = 0; chargeSnd = 0;
  ammoSel = 0; unlocked: Ammo[]; wave = 0; waves: number; toSpawn: EType[] = []; spawnT = 0; boss: Enemy | null = null; bossCfg: typeof BOSSES[number] | undefined;
  time = 0; damageTaken = 0; kills = 0; thrown = 0; hits = 0; groundCanvas: HTMLCanvasElement; waveBanner = 0; hint = ''; moved = false; threw = false; built = false; ending = 0;
  par: number; combo = 0; comboT = 0; rings: { x: number; y: number; r: number; t: number; dur: number; color: string }[] = [];
  snowReg: number; wallHp: number; spdMul: number; fireMul: number; hpMul: number;

  constructor(c: LevelCtx) {
    this.c = c; this.e = c.engine; this.rng = mulberry32(c.seed * 13 + 7);
    const own = c.profile.owned;
    this.maxHp = 4 + (own.hp ?? 0) + (c.diff === 0 ? 2 : c.diff === 2 ? -1 : 0); this.hp = this.maxHp;
    this.snowReg = 11 + (own.regen ?? 0) * 5; this.wallHp = 5 + (own.wall ?? 0) * 3; this.spdMul = 1 + (own.speed ?? 0) * 0.08;
    this.fireMul = [1.4, 1, 0.8][c.diff]; this.hpMul = [0.8, 1, 1.3][c.diff];
    this.unlocked = AMMO.filter((a) => a.price === 0 || own['a_' + a.id]);
    this.bossCfg = BOSSES[c.level];
    this.waves = this.bossCfg ? 3 : 3 + Math.floor(c.level / 3);
    this.par = (c.level < 3 ? 190 : 260) + this.waves * 25;
    this.genMap();
    this.groundCanvas = this.makeGround();
    this.nextWave();
    this.hint = c.level === 0 ? 'WASD / arrows to move. Aim with the mouse and click to throw (hold to charge).' : '';
    this.e.music('smash', 0.35);
  }
  genMap() {
    const r = this.rng, n = 5 + Math.min(8, this.c.level + ri(r, 0, 3));
    for (let i = 0; i < n * 3 && this.obst.length < n; i++) {
      const x = rr(r, 80, W - 80), y = rr(r, 110, H - 70);
      if (dist(x, y, W / 2, H / 2 + 60) < 120) continue;
      if (this.obst.some((o) => dist(o.x, o.y, x, y) < 100)) continue;
      this.obst.push({ x, y, r: 24, kind: r() < 0.3 ? 'rock' : 'tree' });
    }
    if (this.c.level >= 4) for (let i = 0; i < 3; i++) this.ice.push({ x: rr(r, 150, W - 150), y: rr(r, 180, H - 120), r: rr(r, 70, 120) });
    if (this.c.level === 4) for (let i = 0; i < 4; i++) this.walls.push({ x: 300 + i * 220, y: 260 + (i % 2) * 180, w: 28, h: 130, hp: 99, max: 99 });
    for (let i = 0; i < 3; i++) this.piles.push({ x: rr(r, 60, W - 60), y: rr(r, 120, H - 60), t: 0 });
  }
  makeGround() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!; this.gg = g;
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#b9cbee'); gr.addColorStop(0.5, '#dbe7fb'); gr.addColorStop(1, '#c8d9f3'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const r = mulberry32(this.c.seed);
    // soft drifts: alternating light and shadow lobes
    for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H, rx = 40 + r() * 140, ry = 14 + r() * 40, light = r() < 0.5; const dg = g.createRadialGradient(x, y, 2, x, y, rx); dg.addColorStop(0, light ? 'rgba(255,255,255,.55)' : 'rgba(120,150,210,.28)'); dg.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = dg; g.beginPath(); g.arc(x, y, rx, 0, TAU); g.fill(); g.restore(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.7)' : 'rgba(110,140,200,.25)'; g.fillRect(r() * W, r() * H, 2, 1.5); }
    for (const ic of this.ice) { const rg = g.createRadialGradient(ic.x, ic.y, 5, ic.x, ic.y, ic.r); rg.addColorStop(0, 'rgba(150,220,255,.8)'); rg.addColorStop(0.7, 'rgba(150,220,255,.35)'); rg.addColorStop(1, 'rgba(150,220,255,0)'); g.fillStyle = rg; g.beginPath(); g.arc(ic.x, ic.y, ic.r, 0, TAU); g.fill(); }
    // wooden fence ring with snow caps
    g.fillStyle = '#6b4a2e'; g.fillRect(0, 64, W, 8); g.fillRect(0, H - 12, W, 8); g.fillRect(0, 64, 8, H); g.fillRect(W - 8, 64, 8, H);
    for (let x = 20; x < W; x += 70) for (const y of [68, H - 8]) { g.fillStyle = '#8a6240'; g.fillRect(x - 5, y - 14, 10, 24); g.fillStyle = '#fff'; g.fillRect(x - 6, y - 17, 12, 5); }
    for (let y = 120; y < H - 20; y += 70) for (const x of [4, W - 4]) { g.fillStyle = '#8a6240'; g.fillRect(x - 5, y - 12, 10, 24); g.fillStyle = '#fff'; g.fillRect(x - 6, y - 15, 12, 5); }
    return cv;
  }
  nextWave() {
    if (this.wave > 0) {
      if (this.hp < this.maxHp) { this.hp++; this.e.fx.popup(this.px, this.py - 90, '+1 heart', pal.bad, 22); }
      if (this.waveDmg === 0) { this.coins += 15; this.e.fx.popup(this.px, this.py - 120, 'Perfect wave +15', pal.gold, 22); }
    }
    this.waveDmg = 0; this.wave++;
    const L = this.c.level, r = this.rng, list: EType[] = [];
    const base = 3 + this.wave * 2 + L;
    const pool: EType[] = ['grunt'];
    if (L >= 1) pool.push('lobber'); if (L >= 3) pool.push('dasher'); if (L >= 6) pool.push('shield'); if (L >= 4 && this.wave >= 2) pool.push('sprayer');
    if (this.bossCfg && this.wave === this.waves) { list.push('boss'); for (let i = 0; i < 4 + L / 2; i++) list.push(pool[ri(r, 0, pool.length - 1)]); }
    else for (let i = 0; i < Math.min(18, base); i++) list.push(i < 3 ? 'grunt' : pool[ri(r, 0, pool.length - 1)]);
    this.toSpawn = list; this.spawnT = 0.6; this.waveBanner = 2.2;
    this.e.audio.sfx('jingle');
  }
  spawn(type: EType) {
    const r = this.rng, side = ri(r, 0, 3);
    let x = 0, y = 0;
    if (side === 0) { x = rr(r, 60, W - 60); y = 40; } else if (side === 1) { x = rr(r, 60, W - 60); y = H - 40; } else if (side === 2) { x = 40; y = rr(r, 100, H - 60); } else { x = W - 40; y = rr(r, 100, H - 60); }
    if (type === 'boss') {
      const b = this.bossCfg!; x = W / 2; y = 130;
      const en: Enemy = { id: uid++, type, x, y, vx: 0, vy: 0, hp: b.hp * this.hpMul, max: b.hp * this.hpMul, r: 44, cd: 2, state: 'move', timer: 0, face: 1, slow: 0, burn: 0, flash: 0, spawn: 1, scale: b.scale, phase: 0 };
      this.enemies.push(en); this.boss = en; return;
    }
    const d = ETYPES[type];
    this.enemies.push({ id: uid++, type, x, y, vx: 0, vy: 0, hp: d.hp * this.hpMul, max: d.hp * this.hpMul, r: d.r, cd: rr(r, 0.8, d.cdv), state: 'move', timer: 0, face: 1, slow: 0, burn: 0, flash: 0, spawn: 0.8, scale: d.scale, phase: 0 });
  }

  ammo() { return this.unlocked[this.ammoSel % this.unlocked.length]; }
  nearestEnemy() { let b: Enemy | null = null, bd = 1e9; for (const en of this.enemies) { const d = dist(en.x, en.y, this.px, this.py); if (d < bd) { bd = d; b = en; } } return b; }

  throwBall(ax: number, ay: number, power: number, a: Ammo) {
    let base = Math.atan2(ay - this.py, ax - this.px);
    for (const en of this.enemies) { const da = Math.atan2(en.y - 20 - this.py, en.x - this.px) - base; if (Math.abs(Math.atan2(Math.sin(da), Math.cos(da))) < 0.09 && dist(en.x, en.y, this.px, this.py) < 700) { base += Math.atan2(Math.sin(da), Math.cos(da)); break; } }
    const angles = a.split ? [-0.22, 0, 0.22] : [0];
    for (const off of angles) {
      const ang = base + off, sp = a.spd * (1 + power * 0.6);
      this.balls.push({ x: this.px + Math.cos(ang) * 24, y: this.py - 20 + Math.sin(ang) * 24, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: a.r * (1 + power * 0.3), dmg: a.dmg * (1 + power * 0.8), ammo: a, friendly: true, life: 2.2, bounces: a.bounce ?? 0, pierce: a.pierce ?? 0, hitIds: new Set() });
    }
    this.snow -= a.cost; this.thrown++; this.threw = true; this.e.audio.sfx('throw', 1 + power * 0.2);
  }
  enemyShot(en: Enemy, ang: number, spd = 260, dmg = 1) {
    this.balls.push({ x: en.x, y: en.y - 20, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 8, dmg, ammo: null, friendly: false, life: 4, bounces: 0, pierce: 0, hitIds: new Set() });
  }
  lob(sx: number, sy: number, tx: number, ty: number, dur = 1.0, rad = 55) {
    this.balls.push({ x: sx, y: sy, vx: 0, vy: 0, r: 10, dmg: 1, ammo: null, friendly: false, life: dur + 1, bounces: 0, pierce: 0, hitIds: new Set(), lob: { sx, sy, tx, ty, t: 0, dur, rad } });
  }
  hurt(n = 1) {
    if (this.hurtT > 0 || this.state !== 'playing') return;
    this.hp -= n; this.damageTaken += n; this.waveDmg += n; this.hurtT = 1.0; this.combo = 0;
    this.e.shake(10); this.e.hitstop(0.05); this.e.audio.sfx('hurt'); this.e.fx.burst(this.px, this.py - 30, 14, { color: '#f4f9ff', speed: 220, grav: 300 });
    if (this.hp <= 0) { this.state = 'lost'; this.summary = [`Defeated on wave ${this.wave}/${this.waves}`, `Snowmen smashed: ${this.kills}`]; this.coins = Math.floor(this.kills * 4); }
  }
  damageEnemy(en: Enemy, dmg: number, b: Ball | null, angle: number) {
    if (en.spawn > 0.5) return;
    this.decal(en.x, en.y + 14, 'rgba(255,255,255,1)', 12);
    if (en.type === 'shield' && b) {
      const rel = Math.atan2(b.vy, b.vx) - (en.face > 0 ? 0 : Math.PI);
      const dd = Math.abs(Math.atan2(Math.sin(rel - Math.PI), Math.cos(rel - Math.PI)));
      if (dd < 1.0) { this.e.audio.sfx('error'); this.e.fx.sparkle(en.x, en.y - 20, '#a8d8ff', 5); en.flash = 0.05; return; }
    }
    en.hp -= dmg; en.flash = 0.12; this.hits++;
    const a = b?.ammo;
    if (a?.slow) en.slow = a.slow; if (a?.burn) en.burn = a.burn;
    this.e.audio.sfx('hit', 0.8 + Math.random() * 0.4); this.e.fx.snowPuff(en.x, en.y - 20, 8);
    this.e.fx.popup(en.x, en.y - 60, String(Math.round(dmg * 10) / 10), pal.gold, 20);
    if (en === this.boss) this.e.hitstop(0.03);
    en.vx += Math.cos(angle) * 40; en.vy += Math.sin(angle) * 40;
    if (en.hp <= 0) this.killEnemy(en);
  }
  killEnemy(en: Enemy) {
    en.hp = -1; this.kills++; this.combo++; this.comboT = 3;
    const c = en.type === 'boss' ? 60 : en.type === 'sprayer' ? 14 : 8; this.coins += c + Math.min(this.combo, 10);
    this.e.fx.burst(en.x, en.y - 24, 26, { color: '#f4f9ff', speed: 300, grav: 400, size: 6 }); this.e.fx.sparkle(en.x, en.y - 30, pal.gold, 8);
    this.e.audio.sfx('pop'); this.e.shake(en.type === 'boss' ? 18 : 5);
    if (Math.random() < 0.18) this.piles.push({ x: en.x, y: en.y, t: 0 });
    if (Math.random() < 0.07) this.piles.push({ x: en.x + 14, y: en.y, t: 0, heart: true });
  }
  explode(x: number, y: number, rad: number, dmg: number, friendly: boolean, color = '#fff') {
    this.rings.push({ x, y, r: rad, t: 0, dur: 0.35, color });
    this.e.fx.burst(x, y, 18, { color, speed: 260, grav: 250, size: 5 }); this.e.audio.sfx('boom');
    if (friendly) { for (const en of this.enemies) if (en.hp > 0 && dist(x, y, en.x, en.y) < rad + en.r) this.damageEnemy(en, dmg, null, Math.atan2(en.y - y, en.x - x)); }
    else if (dist(x, y, this.px, this.py) < rad + 14) this.hurt(1);
  }

  collideCircleObst(x: number, y: number, r: number): [number, number] {
    let ox = x, oy = y;
    for (const o of this.obst) { const d = dist(ox, oy, o.x, o.y), m = o.r * 0.8 + r; if (d < m && d > 0.001) { ox = o.x + ((ox - o.x) / d) * m; oy = o.y + ((oy - o.y) / d) * m; } }
    for (const w of this.walls) {
      if (circleRect(ox, oy, r, w)) {
        const cx = clamp(ox, w.x - w.w / 2, w.x + w.w / 2), cy = clamp(oy, w.y - w.h / 2, w.y + w.h / 2);
        const dx = ox - cx, dy = oy - cy, d = Math.hypot(dx, dy) || 0.001;
        if (d < r) { ox = cx + (dx / d) * r; oy = cy + (dy / d) * r; }
      }
    }
    return [clamp(ox, 28, W - 28), clamp(oy, 70, H - 24)];
  }
  wallRect(w: Wall): Rect { return { x: w.x - w.w / 2, y: w.y - w.h / 2, w: w.w, h: w.h }; }

  update(dt: number) {
    const e = this.e, inp = e.input;
    this.time += dt; this.hurtT = Math.max(0, this.hurtT - dt); this.throwCd = Math.max(0, this.throwCd - dt); this.waveBanner = Math.max(0, this.waveBanner - dt);
    this.comboT -= dt; if (this.comboT < 0) this.combo = 0;
    if (this.state !== 'playing') return;
    // --- player
    const ax = inp.axisX(), ay = inp.axisY(), len = Math.hypot(ax, ay) || 1;
    const onIce = this.ice.some((i) => dist(i.x, i.y, this.px, this.py) < i.r * 0.8);
    const sp = 235 * this.spdMul, accel = onIce ? 3 : 14;
    this.pvx += ((ax / len) * sp - this.pvx) * Math.min(1, accel * dt); this.pvy += ((ay / len) * sp - this.pvy) * Math.min(1, accel * dt);
    if (ax || ay) this.moved = true;
    [this.px, this.py] = this.collideCircleObst(this.px + this.pvx * dt, this.py + this.pvy * dt, 16);
    this.snow = clamp(this.snow + this.snowReg * dt, 0, 100);
    this.footT -= dt; if (this.footT <= 0 && Math.hypot(this.pvx, this.pvy) > 60) { this.footT = 0.14; this.foot.push({ x: this.px, y: this.py + 10, t: 0 }); }
    for (const f of this.foot) f.t += dt; this.foot = this.foot.filter((f) => f.t < 6);
    this.pileT += dt; if (this.pileT > 18 && this.piles.length < 5) { this.pileT = 0; this.piles.push({ x: rr(this.rng, 60, W - 60), y: rr(this.rng, 120, H - 60), t: 0 }); }
    for (const p of this.piles) if (dist(p.x, p.y, this.px, this.py) < 36) { if (p.heart) { this.hp = Math.min(this.maxHp, this.hp + 1); e.fx.popup(p.x, p.y - 20, '+1 heart', pal.bad, 20); } else this.snow = Math.min(100, this.snow + 35); p.t = -1; e.fx.sparkle(p.x, p.y, '#fff', 6); e.audio.sfx('coin', 0.7); }
    this.piles = this.piles.filter((p) => p.t >= 0).map((p) => { p.t += dt; return p; });
    for (let i = 0; i < 9; i++) if (inp.keyBuf.has(`Digit${i + 1}`) && i < this.unlocked.length) this.ammoSel = i;
    if (inp.wheel) this.ammoSel = (this.ammoSel + this.unlocked.length + inp.wheel) % this.unlocked.length;
    if (inp.pressed('alt')) this.ammoSel = (this.ammoSel + 1) % this.unlocked.length;
    const tgt = this.nearestEnemy(); const kbFire = inp.pressed('fire');
    const aimX = inp.mx, aimY = inp.my; this.aimA = Math.atan2(aimY - (this.py - 20), aimX - this.px);
    if (Math.abs(Math.cos(this.aimA)) > 0.1) this.face = Math.cos(this.aimA) > 0 ? 1 : -1;
    if (this.ammoSel !== this.lastAmmo) { this.lastAmmo = this.ammoSel; e.fx.popup(this.px, this.py - 80, this.ammo().name, this.ammo().color, 20); e.audio.sfx('click', 1.4); }
    const a = this.ammo();
    if (inp.mdown) { this.charge = Math.min(1, this.charge + dt / 0.7); this.chargeSnd -= dt; if (this.chargeSnd <= 0 && this.charge < 1) { this.chargeSnd = 0.12; e.audio.tone(300 + this.charge * 500, 0.06, 'sine', 0.06); } }
    if (inp.mrelease && this.charge >= 0.95) e.fx.popup(this.px, this.py - 70, 'Charged!', pal.gold, 22);
    if ((inp.mrelease || (kbFire && tgt)) && this.throwCd <= 0) {
      if (this.snow >= a.cost) {
        if (kbFire && !inp.mrelease && tgt) this.throwBall(tgt.x, tgt.y - 20, 0, a); else this.throwBall(aimX, aimY, this.charge, a);
        this.throwCd = 0.28 * this.fireMul * 0.8; 
      } else { e.audio.sfx('error'); e.fx.popup(this.px, this.py - 70, 'Out of snow!', pal.bad, 18); }
    }
    if (inp.mrelease) this.charge = 0;
    if ((inp.rclick || inp.pressed('jump')) && this.snow >= 30) {
      const bx = this.px + Math.cos(this.aimA) * 70, by = this.py + Math.sin(this.aimA) * 70, horiz = Math.abs(Math.sin(this.aimA)) < 0.7 ? false : true;
      const wall: Wall = horiz ? { x: bx, y: by, w: 80, h: 26, hp: this.wallHp, max: this.wallHp } : { x: bx, y: by, w: 26, h: 80, hp: this.wallHp, max: this.wallHp };
      if (!this.enemies.some((en) => circleRect(en.x, en.y, en.r, this.wallRect(wall))) && !circleRect(this.px, this.py, 16, this.wallRect(wall))) {
        this.walls.push(wall); this.snow -= 30; this.built = true; e.audio.sfx('build'); e.fx.snowPuff(bx, by, 12);
      }
    }
    // --- spawn
    if (this.toSpawn.length) { this.spawnT -= dt; if (this.spawnT <= 0) { this.spawn(this.toSpawn.shift()!); this.spawnT = this.toSpawn.length > 0 && this.toSpawn[0] === 'boss' ? 0.5 : rr(this.rng, 0.5, 1.4) / (1 + this.c.diff * 0.2); } }
    else if (this.enemies.length === 0) {
      if (this.wave >= this.waves) { this.finish(); return; }
      this.nextWave();
    }
    // --- enemies
    for (const en of this.enemies) this.updateEnemy(en, dt);
    this.enemies = this.enemies.filter((en) => en.hp > 0); if (this.boss && this.boss.hp <= 0) this.boss = null;
    // --- balls
    for (const b of this.balls) this.updateBall(b, dt);
    this.balls = this.balls.filter((b) => b.life > 0);
    this.walls = this.walls.filter((w) => w.hp > 0);
    for (const r of this.rings) r.t += dt; this.rings = this.rings.filter((r) => r.t < r.dur);
    // hint flow
    if (this.c.level === 0) this.hint = !this.moved ? 'WASD / arrows to move. Aim with the mouse and click to throw (hold to charge).' : !this.threw ? 'Click to throw a snowball at the rival snowmen. Hold to charge a stronger throw!' : !this.built ? 'Press Space or right-click to build a snow wall (costs snow). Walls block snowballs.' : this.wave <= 1 ? 'Grab snow piles to refill your snow. Watch your hearts!' : '';
    else if (this.c.level === 1 && this.time < 12) this.hint = 'Red circles on the ground mark incoming lobs. Step out of them!';
    else this.hint = this.c.level === 1 || this.c.level === 0 ? '' : this.unlocked.length > 1 && this.time < 8 ? 'Switch ammo with 1-9, mouse wheel, or K.' : '';
    e.audio.setIntensity(clamp(0.25 + this.enemies.length * 0.06, 0, 1));
  }

  updateEnemy(en: Enemy, dt: number) {
    const e = this.e; en.spawn = Math.max(0, en.spawn - dt); en.flash = Math.max(0, en.flash - dt);
    if (en.burn > 0) { en.burn -= dt; en.hp -= dt * 0.7; if (en.hp <= 0) { this.killEnemy(en); return; } if (Math.random() < 0.2) e.fx.burst(en.x, en.y - 30, 1, { color: '#ff9a3c', speed: 60, grav: -80, size: 3, max: 0.4 }); }
    if (en.slow > 0) en.slow -= dt;
    const slow = en.slow > 0 ? 0.45 : 1;
    const dx = this.px - en.x, dy = this.py - en.y, d = Math.hypot(dx, dy) || 1, ang = Math.atan2(dy, dx);
    en.face = dx > 0 ? 1 : -1;
    en.vx *= Math.exp(-6 * dt); en.vy *= Math.exp(-6 * dt);
    if (en.spawn > 0.3) return;
    const fr = this.fireMul;
    if (en.type === 'boss') return this.updateBoss(en, dt, ang, d);
    const def = ETYPES[en.type]; const spd = def.spd * slow * (1 + this.c.diff * 0.1);
    let mx = 0, my = 0;
    en.cd -= dt * slow;
    switch (en.type) {
      case 'grunt': case 'sprayer': {
        const want = en.type === 'grunt' ? 280 : 340;
        if (d > want + 40) { mx = dx / d; my = dy / d; } else if (d < want - 60) { mx = -dx / d; my = -dy / d; } else { mx = -dy / d * 0.6; my = dx / d * 0.6; }
        if (en.cd <= 0) {
          en.cd = def.cdv * fr * rr(this.rng, 0.8, 1.2);
          if (en.type === 'grunt') this.enemyShot(en, ang + rr(this.rng, -0.12, 0.12) * (1 + this.c.diff * -0.3));
          else for (let i = -2; i <= 2; i++) this.enemyShot(en, ang + i * 0.2, 240);
        }
        break;
      }
      case 'lobber': {
        if (d > 360) { mx = dx / d; my = dy / d; } else if (d < 240) { mx = -dx / d; my = -dy / d; }
        if (en.cd <= 0) { en.cd = def.cdv * fr; this.lob(en.x, en.y - 20, this.px + this.pvx * 0.6, this.py + this.pvy * 0.6, 1.0); }
        break;
      }
      case 'dasher': {
        if (en.state === 'move') { mx = dx / d; my = dy / d; if (en.cd <= 0 && d < 420) { en.state = 'wind'; en.timer = 0.6; } }
        else if (en.state === 'wind') { en.timer -= dt; if (en.timer <= 0) { en.state = 'dash'; en.timer = 0.55; en.vx = Math.cos(ang) * 520; en.vy = Math.sin(ang) * 520; } }
        else if (en.state === 'dash') { en.timer -= dt; en.vx *= Math.exp(1.2 * dt); en.vy *= Math.exp(1.2 * dt); if (en.timer <= 0) { en.state = 'stun'; en.timer = 1.0; } if (d < en.r + 18) this.hurt(1); }
        else { en.timer -= dt; if (en.timer <= 0) { en.state = 'move'; en.cd = def.cdv * fr; } }
        break;
      }
      case 'shield': {
        mx = dx / d; my = dy / d;
        if (d < en.r + 24) { en.cd = Math.min(en.cd, 0); if (en.cd <= 0) { this.hurt(1); en.cd = 1.4; } }
        else if (en.cd <= 0) { en.cd = def.cdv * fr; this.enemyShot(en, ang, 280); }
        break;
      }
    }
    const k = en.state === 'dash' ? 0 : 1;
    const nx = en.x + (mx * spd * k + en.vx) * dt, ny = en.y + (my * spd * k + en.vy) * dt;
    [en.x, en.y] = this.collideCircleObst(nx, ny, en.r * 0.7);
    for (const o of this.enemies) if (o !== en && o.hp > 0) { const dd = dist(en.x, en.y, o.x, o.y), m = (en.r + o.r) * 0.8; if (dd < m && dd > 0.01) { en.x += ((en.x - o.x) / dd) * (m - dd) * 0.4; en.y += ((en.y - o.y) / dd) * (m - dd) * 0.4; } }
    if (d < en.r + 14 && en.type !== 'dasher' && en.type !== 'shield') this.hurt(1);
  }
  updateBoss(en: Enemy, dt: number, ang: number, d: number) {
    const frac = en.hp / en.max, ph = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2; en.phase = ph;
    const bc = this.c.level; en.timer += dt; en.cd -= dt;
    const t = en.timer;
    en.x += (W / 2 + Math.sin(t * (0.5 + ph * 0.2)) * 380 - en.x) * Math.min(1, 1.5 * dt); en.y += (150 + Math.cos(t * 0.7) * 50 - en.y) * Math.min(1, 1.5 * dt);
    if (en.cd > 0) return;
    const pick = Math.floor(rand(0, 4 + ph));
    en.cd = (2.6 - ph * 0.5) * this.fireMul;
    if (pick === 0 || pick === 4) { const n = 14 + ph * 6; for (let i = 0; i < n; i++) this.enemyShot(en, (i / n) * TAU + t, 200 + ph * 25); this.e.audio.sfx('boom'); }
    else if (pick === 1) { for (let i = 0; i < 3 + ph * 2; i++) this.lob(en.x, en.y, this.px + rr(this.rng, -140, 140), this.py + rr(this.rng, -100, 100), 1.0 + i * 0.12, 60); }
    else if (pick === 2) { for (let i = -3; i <= 3; i++) this.enemyShot(en, ang + i * 0.14, 300 + ph * 30); }
    else { if (this.enemies.length < 6) { this.spawn('grunt'); this.spawn(bc > 4 ? 'lobber' : 'grunt'); } this.e.fx.sparkle(en.x, en.y, pal.gold, 10); }
  }
  updateBall(b: Ball, dt: number) {
    b.life -= dt;
    if (b.lob) {
      const l = b.lob; l.t += dt; const k = clamp(l.t / l.dur, 0, 1);
      b.x = l.sx + (l.tx - l.sx) * k; b.y = l.sy + (l.ty - l.sy) * k - Math.sin(k * Math.PI) * 140;
      if (l.t >= l.dur) { b.life = 0; this.explode(l.tx, l.ty, l.rad, 1, false, '#ffb0a0'); }
      return;
    }
    const a = b.ammo;
    if (a?.homing) { const en = this.nearestEnemy(); if (en) { const sp = Math.hypot(b.vx, b.vy), want = Math.atan2(en.y - b.y, en.x - b.x), cur = Math.atan2(b.vy, b.vx); let df = want - cur; df = Math.atan2(Math.sin(df), Math.cos(df)); const na = cur + clamp(df, -4 * dt, 4 * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; } }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (Math.random() < 0.5) this.e.fx.burst(b.x, b.y, 1, { color: a?.color ?? '#ffd0c0', speed: 20, size: 2.5, max: 0.25 });
    let bounced = false;
    if (b.x < 14 || b.x > W - 14) { if (b.bounces > 0) { b.vx *= -1; b.bounces--; bounced = true; b.x = clamp(b.x, 14, W - 14); } else b.life = 0; }
    if (b.y < 74 || b.y > H - 14) { if (b.bounces > 0) { b.vy *= -1; b.bounces--; bounced = true; b.y = clamp(b.y, 74, H - 14); } else b.life = 0; }
    for (const o of this.obst) if (dist(b.x, b.y, o.x, o.y) < o.r * 0.8 + b.r) {
      if (b.bounces > 0) { const nx = (b.x - o.x) / (dist(b.x, b.y, o.x, o.y) || 1), ny = (b.y - o.y) / (dist(b.x, b.y, o.x, o.y) || 1), dp = b.vx * nx + b.vy * ny; b.vx -= 2 * dp * nx; b.vy -= 2 * dp * ny; b.bounces--; bounced = true; b.x += nx * 6; b.y += ny * 6; }
      else { b.life = 0; this.e.fx.snowPuff(b.x, b.y, 6); }
    }
    for (const w of this.walls) if (circleRect(b.x, b.y, b.r, this.wallRect(w))) {
      if (!b.friendly || a?.bounce === undefined || b.bounces <= 0) { w.hp -= b.friendly ? 0.5 : 1; b.life = 0; this.e.fx.snowPuff(b.x, b.y, 8); this.e.audio.sfx('place', 0.6); }
      else { const horiz = Math.abs(b.x - w.x) / (w.w / 2) < Math.abs(b.y - w.y) / (w.h / 2); if (horiz) b.vy *= -1; else b.vx *= -1; b.bounces--; bounced = true; b.x += Math.sign(b.vx) * 4; b.y += Math.sign(b.vy) * 4; }
    }
    if (bounced) { this.e.audio.sfx('bounce', 1.4); this.e.fx.sparkle(b.x, b.y, '#b9ffcf', 4); }
    if (b.life <= 0) { if (b.friendly && a) this.impact(b); return; }
    if (b.friendly) {
      for (const en of this.enemies) if (en.hp > 0 && !b.hitIds.has(en.id) && dist(b.x, b.y, en.x, en.y - 20) < en.r + b.r) {
        b.hitIds.add(en.id); this.damageEnemy(en, b.dmg, b, Math.atan2(b.vy, b.vx));
        if (a && a.pierce && b.pierce > 0) { b.pierce--; continue; }
        b.life = 0; this.impact(b); break;
      }
    } else if (dist(b.x, b.y, this.px, this.py - 14) < 20 + b.r * 0.5) { b.life = 0; this.hurt(Math.ceil(b.dmg)); }
  }
  decal(x: number, y: number, col: string, r = 10) { const g = this.gg; g.save(); g.globalAlpha = 0.35; g.fillStyle = col; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(x + rand(-r, r), y + rand(-r, r) * 0.6, rand(2, r * 0.5), rand(1.5, r * 0.35), 0, 0, TAU); g.fill(); } g.restore(); }
  impact(b: Ball) {
    const a = b.ammo!; this.decal(b.x, b.y + 10, 'rgba(120,155,215,1)', 9); this.e.fx.snowPuff(b.x, b.y, 8, 4);
    if (a.aoe) this.explode(b.x, b.y, a.aoe, b.dmg * 0.6, true, a.color);
    if (a.nova) { this.rings.push({ x: b.x, y: b.y, r: 50, t: 0, dur: 0.3, color: a.color }); for (let i = 0; i < 8; i++) { const an = (i / 8) * TAU; this.balls.push({ x: b.x, y: b.y, vx: Math.cos(an) * 420, vy: Math.sin(an) * 420, r: 6, dmg: 0.6, ammo: { ...a, nova: false }, friendly: true, life: 0.7, bounces: 0, pierce: 0, hitIds: new Set(b.hitIds) }); } }
  }
  finish() {
    this.state = 'won';
    const s = 1 + (this.damageTaken <= 3 + this.c.level ? 1 : 0) + (this.time <= this.par ? 1 : 0);
    this.stars = s; this.coins += 40 + s * 30 + this.c.level * 10;
    this.summary = [`Time ${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')} (par ${Math.floor(this.par / 60)}:${String(this.par % 60).padStart(2, '0')})`, `Hits taken: ${this.damageTaken}   Smashed: ${this.kills}`, `Accuracy: ${this.thrown ? Math.round((this.hits / this.thrown) * 100) : 0}%`];
  }

  // ---------- drawing
  draw(g: CanvasRenderingContext2D) {
    const e = this.e, t = this.time;
    g.drawImage(this.groundCanvas, 0, 0);
    for (const f of this.foot) { g.fillStyle = `rgba(120,150,200,${0.35 * (1 - f.t / 6)})`; g.beginPath(); g.ellipse(f.x, f.y, 6, 3, 0, 0, TAU); g.fill(); }
    for (const ic of this.ice) { g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; for (let k = 0; k < 3; k++) { const a = t * 0.6 + k * 2.1 + ic.x; g.beginPath(); g.moveTo(ic.x + Math.cos(a) * ic.r * 0.5, ic.y + Math.sin(a) * ic.r * 0.4); g.lineTo(ic.x + Math.cos(a) * ic.r * 0.5 + 18, ic.y + Math.sin(a) * ic.r * 0.4 - 6); g.stroke(); } }
    for (const p of this.piles) { if (p.heart) { g.fillStyle = pal.bad; g.beginPath(); g.arc(p.x - 5, p.y - 4, 7, 0, TAU); g.arc(p.x + 5, p.y - 4, 7, 0, TAU); g.fill(); g.beginPath(); g.moveTo(p.x - 12, p.y - 1); g.lineTo(p.x, p.y + 12); g.lineTo(p.x + 12, p.y - 1); g.fill(); continue; } g.fillStyle = '#fff'; g.beginPath(); g.ellipse(p.x, p.y, 18, 10, 0, 0, TAU); g.fill(); g.fillStyle = pal.ice; g.beginPath(); g.arc(p.x - 4, p.y - 6, 7, 0, TAU); g.arc(p.x + 6, p.y - 4, 6, 0, TAU); g.fill(); g.strokeStyle = pal.gold; g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5); g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 24, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    // telegraphs
    for (const b of this.balls) if (b.lob) { const l = b.lob, k = l.t / l.dur; g.strokeStyle = pal.bad; g.fillStyle = 'rgba(229,56,79,.18)'; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.arc(l.tx, l.ty, l.rad, 0, TAU); g.fill(); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(l.tx, l.ty, l.rad * k, 0, TAU); g.stroke(); }
    for (const en of this.enemies) if (en.state === 'wind') { g.strokeStyle = pal.bad; g.lineWidth = 4; g.beginPath(); g.moveTo(en.x, en.y); g.lineTo(this.px, this.py); g.globalAlpha = 0.4; g.stroke(); g.globalAlpha = 1; }
    // y-sorted entities
    type Drawable = { y: number; f: () => void };
    const list: Drawable[] = [];
    for (const o of this.obst) list.push({ y: o.y, f: () => { g.fillStyle = 'rgba(40,60,120,.22)'; g.beginPath(); g.ellipse(o.x + 26, o.y + 18, 46, 12, -0.15, 0, TAU); g.fill(); if (o.kind === 'tree') drawTree(g, o.x, o.y + 18, 1.0, true, this.c.level > 2, t); else { g.fillStyle = '#6a7da6'; g.beginPath(); g.ellipse(o.x, o.y, 30, 22, 0, 0, TAU); g.fill(); g.fillStyle = '#9fb3dc'; g.beginPath(); g.ellipse(o.x - 6, o.y - 6, 20, 12, 0, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(o.x, o.y - 14, 22, 7, 0, 0, TAU); g.fill(); } } });
    for (const w of this.walls) list.push({ y: w.y, f: () => { const k = w.hp / w.max; g.fillStyle = '#d6e8ff'; rrect(g, w.x - w.w / 2, w.y - w.h / 2, w.w, w.h, 8); g.fill(); g.strokeStyle = k > 0.5 ? '#9fc3f0' : pal.bad; g.lineWidth = 3; rrect(g, w.x - w.w / 2, w.y - w.h / 2, w.w, w.h, 8); g.stroke(); g.fillStyle = '#fff'; g.fillRect(w.x - w.w / 2 + 4, w.y - w.h / 2 + 3, w.w - 8, 5); } });
    for (const en of this.enemies) list.push({ y: en.y, f: () => this.drawEnemy(g, en) });
    list.push({ y: this.py, f: () => this.drawPlayer(g) });
    list.sort((a, b) => a.y - b.y); list.forEach((d) => d.f());
    for (const b of this.balls) {
      if (b.lob) { g.fillStyle = '#ffd0c0'; g.beginPath(); g.arc(b.x, b.y, 11, 0, TAU); g.fill(); g.strokeStyle = pal.bad; g.lineWidth = 2; g.stroke(); continue; }
      g.fillStyle = 'rgba(10,20,60,.2)'; g.beginPath(); g.ellipse(b.x, b.y + 12, b.r, b.r * 0.4, 0, 0, TAU); g.fill();
      { const hg = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 3); const hc = b.friendly ? '120,240,220' : '255,90,90'; hg.addColorStop(0, `rgba(${hc},.5)`); hg.addColorStop(1, `rgba(${hc},0)`); g.fillStyle = hg; g.fillRect(b.x - b.r * 3, b.y - b.r * 3, b.r * 6, b.r * 6); }
      g.fillStyle = b.friendly ? (b.ammo?.color ?? '#fff') : '#ffc9c0'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill();
      g.strokeStyle = b.friendly ? pal.good : pal.bad; g.lineWidth = 2.5; g.stroke();
      if (!b.friendly) { g.fillStyle = pal.bad; g.beginPath(); g.moveTo(b.x, b.y - 4); g.lineTo(b.x + 4, b.y); g.lineTo(b.x, b.y + 4); g.lineTo(b.x - 4, b.y); g.fill(); }
    }
    for (const r of this.rings) { g.strokeStyle = r.color; g.globalAlpha = 1 - r.t / r.dur; g.lineWidth = 6; g.beginPath(); g.arc(r.x, r.y, r.r * (r.t / r.dur), 0, TAU); g.stroke(); g.globalAlpha = 1; }
    e.fx.draw(g);
    { const lg = g.createRadialGradient(this.px, this.py - 20, 90, this.px, this.py - 20, 640); lg.addColorStop(0, 'rgba(255,214,150,.10)'); lg.addColorStop(0.35, 'rgba(30,45,110,0)'); lg.addColorStop(1, 'rgba(18,28,90,.42)'); g.fillStyle = lg; g.fillRect(0, 0, W, H); }
    e.snow.draw(g, 40);
    this.drawHud(g);
  }
  drawPlayer(g: CanvasRenderingContext2D) {
    if (this.hurtT > 0 && Math.floor(this.hurtT * 14) % 2 === 0) g.globalAlpha = 0.45;
    g.strokeStyle = pal.good; g.lineWidth = 3; g.beginPath(); g.ellipse(this.px, this.py, 22, 9, 0, 0, TAU); g.stroke();
    const sq = 1 + Math.sin(this.time * 12) * 0.02 * (Math.abs(this.pvx) + Math.abs(this.pvy) > 20 ? 1 : 0);
    drawSnowman(g, this.px, this.py + 8, 0.85 * sq, { hat: 'top', hatColor: pal.ink, scarf: pal.good, accent: '#fff', mood: 'grin', eyeDir: this.face, tilt: this.pvx * 0.0005, armAngle: 0.5 + this.charge, buttons: 3 });
    g.globalAlpha = 1;
    if (this.charge > 0.05) { g.strokeStyle = pal.gold; g.lineWidth = 4; g.beginPath(); g.arc(this.px, this.py - 30, 44, -Math.PI / 2, -Math.PI / 2 + this.charge * TAU); g.stroke(); }
    // aim guide
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([4, 8]); g.lineWidth = 2; g.beginPath(); g.moveTo(this.px, this.py - 20); g.lineTo(this.px + Math.cos(this.aimA) * 90, this.py - 20 + Math.sin(this.aimA) * 90); g.stroke(); g.setLineDash([]);
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(this.e.input.mx, this.e.input.my, 10, 0, TAU); g.moveTo(this.e.input.mx - 15, this.e.input.my); g.lineTo(this.e.input.mx + 15, this.e.input.my); g.moveTo(this.e.input.mx, this.e.input.my - 15); g.lineTo(this.e.input.mx, this.e.input.my + 15); g.stroke();
  }
  drawEnemy(g: CanvasRenderingContext2D, en: Enemy) {
    const isBoss = en.type === 'boss', d = isBoss ? null : ETYPES[en.type as Exclude<EType, 'boss'>];
    const sp = en.spawn > 0 ? 1 - en.spawn / 0.8 : 1;
    g.globalAlpha = clamp(sp, 0.2, 1);
    g.strokeStyle = pal.bad; g.lineWidth = 3; g.beginPath(); g.ellipse(en.x, en.y, en.r + 4, (en.r + 4) * 0.4, 0, 0, TAU); g.stroke();
    g.save(); if (en.flash > 0) { g.filter = 'brightness(2.2)'; }
    const look: SnowmanLook = isBoss ? { hat: this.bossCfg!.hat, hatColor: pal.red, scarf: pal.gold, mood: 'grump', eyeDir: en.face, nose: 'carrot' } : { hat: d!.hat, hatColor: '#3a2a4a', scarf: d!.scarf, mood: 'grump', eyeDir: en.face, tilt: en.state === 'wind' ? Math.sin(this.time * 40) * 0.1 : en.state === 'dash' ? 0.25 * en.face : 0 };
    drawSnowman(g, en.x, en.y + 6, en.scale * (en.state === 'stun' ? 0.95 : 1), look);
    g.restore();
    if (isBoss && en.cd < 0.6 && en.cd > 0) { g.strokeStyle = pal.bad; g.lineWidth = 4; g.globalAlpha = 0.6; g.beginPath(); g.arc(en.x, en.y - 30, 60 + (0.6 - en.cd) * 80, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    if (en.type === 'shield') { g.strokeStyle = pal.ice; g.lineWidth = 6; g.beginPath(); g.arc(en.x, en.y - 30, 34, en.face > 0 ? -1 : Math.PI - 1, en.face > 0 ? 1 : Math.PI + 1); g.stroke(); }
    // enemy marker: diamond + hp (not color-only)
    const hy = en.y - 70 * en.scale - 8;
    if (!isBoss) { bar(g, en.x - 18, hy, 36, 5, en.hp / en.max, pal.bad); g.fillStyle = pal.bad; g.beginPath(); g.moveTo(en.x, hy - 14); g.lineTo(en.x + 5, hy - 8); g.lineTo(en.x, hy - 2); g.lineTo(en.x - 5, hy - 8); g.fill(); }
    if (en.slow > 0) { g.fillStyle = pal.gold; g.fillText('✦', en.x + 18, hy); }
    g.globalAlpha = 1;
  }
  drawHud(g: CanvasRenderingContext2D) {
    hudStrip(g, 0, 62);
    hearts(g, 22, 12, this.hp, this.maxHp);
    text(g, 'SNOW', 22, 54, 12, pal.ice, 'left', true); bar(g, 64, 46, 180, 9, this.snow / 100, pal.ice);
    this.unlocked.forEach((u, i) => { const x = 300 + i * 38; g.fillStyle = i === this.ammoSel ? pal.gold : 'rgba(255,255,255,.18)'; g.beginPath(); g.roundRect(x, 8, 34, 34, 8); g.fill(); g.fillStyle = u.color; g.beginPath(); g.arc(x + 17, 25, 9, 0, TAU); g.fill(); if (i < 9) text(g, String(i + 1), x + 17, 55, 11, '#fff', 'center'); });
    text(g, `${this.ammo().name} · ${this.ammo().cost}`, 300 + this.unlocked.length * 38 + 8, 30, 14, pal.ice);
    if (this.hp <= Math.max(1, Math.floor(this.maxHp * 0.3))) { const gr = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.9); gr.addColorStop(0, 'rgba(229,56,79,0)'); gr.addColorStop(1, `rgba(229,56,79,${0.25 + 0.2 * Math.sin(this.time * 6)})`); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    text(g, `Wave ${Math.min(this.wave, this.waves)}/${this.waves}`, W - 20, 28, 24, '#fff', 'right', true);
    text(g, `Smashed ${this.kills}${this.combo > 2 ? `  ×${this.combo}` : ''}`, W - 20, 52, 16, pal.gold, 'right');
    text(g, `${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`, W - 190, 28, 20, pal.ice, 'right');
    if (this.boss) { const b = this.bossCfg!; text(g, b.name, W / 2, H - 52, 20, '#fff', 'center', true, true); bar(g, W / 2 - 260, H - 40, 520, 16, this.boss.hp / this.boss.max, pal.bad); }
    if (this.waveBanner > 0) { g.globalAlpha = Math.min(1, this.waveBanner); text(g, this.boss && this.wave === this.waves ? `${this.bossCfg!.name} appears!` : `Wave ${this.wave}`, W / 2, 200, 54, '#fff', 'center', true, true); g.globalAlpha = 1; }
    if (this.hint) { panel(g, W / 2 - 400, H - 100, 800, 56, 0.8); text(g, this.hint, W / 2, H - 64, 19, '#fff', 'center'); }
  }
}

const def: GameDef = {
  id: 'smash', title: 'Snowman Smash', tagline: 'Defend your fort. Out-throw the rival snowmen.', color: '#7a2a40', theme: 'smash',
  story: [
    'Every winter, the snowmen of Frostbound Valley hold the Great Snowball Tournament. This year, someone has stolen the Golden Carrot, and the rival gangs are blaming your fort.',
    'You are Sir Chillington, a snowman of modest height and tremendous stubbornness. Your scarf is warm, your aim is improving, and your snow supply is, for now, unlimited.',
    'Ten arenas stand between you and the Snow King. Win snow, win coins, unlock new snowballs, and find out who really took that carrot.',
  ],
  ending: [
    'The Snow King stumbles from his throne of ice, and the Golden Carrot rolls free across the floor.',
    'It was never stolen at all. The King had hidden it, hoping a worthy champion would finally come and challenge him.',
    'You hang the carrot above your fort, share cocoa with every rival, and promise a rematch next winter. Merry Christmas, Sir Chillington!',
  ],
  controls: ['WASD / arrows: move', 'Mouse: aim, click: throw (hold to charge)', 'Space / right-click: build wall', '1-9, wheel or K: switch snowball', 'Esc / P: pause'],
  campaignLevels: 10,
  goal: (i) => (BOSSES[i] ? 'Survive every wave, then defeat the boss.' : 'Smash every snowman. Watch your hearts and snow.'),
  levelName: (i) => NAMES[i], levelIntro: (i) => INTROS[i], levelMinutes: (i) => 3.2 + (i >= 5 ? 1.6 : 0.8) + (BOSSES[i] ? 1.2 : 0),
  shop, createLevel: (c) => new Level(c),
  emblem(g, x, y, t) { drawSnowman(g, x, y + 80, 2.8, { hat: 'top', hatColor: pal.ink, scarf: pal.good, accent: '#fff', mood: 'grin', armAngle: 1 + Math.sin(t * 3) * 0.3, tilt: Math.sin(t * 2) * 0.03 }); void sky; },
};
export default def;
