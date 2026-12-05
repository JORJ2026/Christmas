import { GameDef, LevelRun, LevelCtx, ShopItem } from '../engine/shell';
import { W, H, TAU, clamp, dist, mulberry32, rr, ri, pick, Rng, rand } from '../engine/util';
import { pal, shade, drawSnowman, drawTree, rrect, sphere, drawStar, blob, eyes, horn, wing, fangs } from '../engine/gfx';
import { text, panel, bar, Ui, wrap, hudStrip } from '../engine/ui';
import type { Engine } from '../engine/engine';

const CS = 64, COLS = 20, ROWS = 9, OY = 60;
type TKey = 'slinger' | 'sniper' | 'fan' | 'cannon' | 'lasso' | 'bells' | 'barracks' | 'beacon';
interface Mod { n: string; cost: number; dmg?: number; rate?: number; range?: number; sp?: string }
interface TDef { id: TKey; name: string; cost: number; range: number; dmg: number; rate: number; color: string; desc: string; lock?: string; A: Mod[]; B: Mod[] }
export const TOWERS: TDef[] = [
  { id: 'slinger', name: 'Snowball Slinger', cost: 50, range: 150, dmg: 9, rate: 0.7, color: '#f4f9ff', desc: 'Cheap, fast snowballs.', A: [{ n: 'Packed Snow', cost: 60, dmg: 1.5 }, { n: 'Heavy Snow', cost: 90, dmg: 1.6 }, { n: 'Iron Core', cost: 140, dmg: 1.8, sp: 'pierce' }], B: [{ n: 'Quick Hands', cost: 60, rate: 0.8 }, { n: 'Double Throw', cost: 90, sp: 'multi' }, { n: 'Blizzard Barrage', cost: 140, rate: 0.7, sp: 'multi' }] },
  { id: 'sniper', name: 'Icicle Sniper', cost: 100, range: 330, dmg: 42, rate: 2.0, color: '#8fd3ff', desc: 'Long range, heavy damage.', A: [{ n: 'Sharp Tips', cost: 90, dmg: 1.5 }, { n: 'Crit Eye', cost: 130, sp: 'crit' }, { n: 'Glacier Spear', cost: 200, dmg: 1.8 }], B: [{ n: 'Quick Reload', cost: 90, rate: 0.75 }, { n: 'Far Sight', cost: 120, range: 1.3 }, { n: 'Rapid Frost', cost: 190, rate: 0.7, dmg: 1.2 }] },
  { id: 'fan', name: 'Frost Fan', cost: 90, range: 120, dmg: 3, rate: 0.25, color: '#c9f1ff', desc: 'Slows every gremlin nearby.', A: [{ n: 'Cold Snap', cost: 70, range: 1.2 }, { n: 'Deep Freeze', cost: 100, sp: 'freeze' }, { n: 'Permafrost', cost: 150, range: 1.2, dmg: 2 }], B: [{ n: 'Cold Winds', cost: 70, dmg: 2 }, { n: 'Gale Force', cost: 100, dmg: 2 }, { n: 'Whiteout', cost: 150, dmg: 2.5, range: 1.15 }] },
  { id: 'cannon', name: 'Cocoa Cannon', cost: 140, range: 200, dmg: 26, rate: 1.7, color: '#b5733c', desc: 'Area damage on impact.', A: [{ n: 'Bigger Blast', cost: 100, dmg: 1.4 }, { n: 'Marshmallows', cost: 140, dmg: 1.4 }, { n: 'Mega Mug', cost: 220, dmg: 1.7 }], B: [{ n: 'Scalding Cocoa', cost: 100, sp: 'burn' }, { n: 'Fast Boil', cost: 140, rate: 0.75 }, { n: 'Volcano Brew', cost: 210, sp: 'burn', dmg: 1.4 }] },
  { id: 'lasso', name: 'Candy Lasso', cost: 110, range: 175, dmg: 6, rate: 4.0, color: '#ff6f8f', desc: 'Yanks gremlins back along the road.', lock: 'lasso', A: [{ n: 'Longer Rope', cost: 80, range: 1.25 }, { n: 'Taffy Pull', cost: 110, rate: 0.8 }, { n: 'Mega Pull', cost: 160, rate: 0.75, dmg: 2 }], B: [{ n: 'Sticky', cost: 80, dmg: 2 }, { n: 'Barbed Candy', cost: 110, dmg: 2 }, { n: 'Pepper Mint', cost: 160, dmg: 2.5 }] },
  { id: 'bells', name: 'Jingle Bells', cost: 120, range: 115, dmg: 4, rate: 6.0, color: '#ffd36b', desc: 'Periodic pulse that stuns.', lock: 'bells', A: [{ n: 'Louder Bells', cost: 90, range: 1.25 }, { n: 'Sleigh Chime', cost: 120, rate: 0.8 }, { n: 'Carol Chorus', cost: 170, rate: 0.7, range: 1.2 }], B: [{ n: 'Heavy Brass', cost: 90, dmg: 3 }, { n: 'Resonance', cost: 120, dmg: 3 }, { n: 'Cathedral', cost: 170, dmg: 3 }] },
  { id: 'barracks', name: 'Gingerbread Barracks', cost: 130, range: 140, dmg: 6, rate: 8.0, color: '#c4854a', desc: 'Trains cookie guards that block the road.', lock: 'barracks', A: [{ n: 'Stale Cookies', cost: 90, dmg: 1.5 }, { n: 'Extra Guard', cost: 120, sp: 'guard3' }, { n: 'Cookie Knights', cost: 180, dmg: 1.8 }], B: [{ n: 'Fast Bake', cost: 90, rate: 0.75 }, { n: 'Thick Icing', cost: 120, dmg: 1.4 }, { n: 'Gingerbread Hall', cost: 180, rate: 0.7, sp: 'guard3' }] },
  { id: 'beacon', name: 'Star Beacon', cost: 150, range: 100, dmg: 0.25, rate: 1, color: '#fff3a8', desc: 'Boosts towers next to it.', lock: 'beacon', A: [{ n: 'Brighter Star', cost: 100, dmg: 1.4 }, { n: 'Wide Glow', cost: 130, range: 1.3 }, { n: 'Supernova', cost: 200, dmg: 1.6 }], B: [{ n: 'Gift Wrapped', cost: 100, sp: 'income' }, { n: 'Gold Dust', cost: 130, sp: 'income' }, { n: 'Treasure Star', cost: 200, sp: 'income' }] },
];
const shop: ShopItem[] = [
  { id: 'lasso', name: 'Unlock Candy Lasso', desc: 'new tower', cost: 80, max: 1 }, { id: 'bells', name: 'Unlock Jingle Bells', desc: 'new tower', cost: 100, max: 1 },
  { id: 'barracks', name: 'Unlock Barracks', desc: 'new tower', cost: 120, max: 1 }, { id: 'beacon', name: 'Unlock Star Beacon', desc: 'new tower', cost: 150, max: 1 },
  { id: 'gold', name: 'Starting Gold', desc: '+15% start gold', cost: 60, max: 3 }, { id: 'lives', name: 'Sturdy Walls', desc: '+3 lives', cost: 60, max: 3 },
  { id: 'hero', name: 'Hero Training', desc: 'hero +25% damage', cost: 70, max: 3 }, { id: 'sell', name: 'Haggling', desc: '+10% sell refund', cost: 60, max: 2 },
];
type ET = 'imp' | 'runner' | 'tank' | 'healer' | 'splitter' | 'flyer' | 'boss';
const EDEF: Record<ET, { hp: number; spd: number; armor: number; gold: number; r: number; col: string; name: string }> = {
  imp: { hp: 42, spd: 62, armor: 0, gold: 6, r: 14, col: '#7a3a2a', name: 'Imp' }, runner: { hp: 26, spd: 125, armor: 0, gold: 7, r: 12, col: '#c24a3a', name: 'Runner' },
  tank: { hp: 220, spd: 40, armor: 5, gold: 18, r: 20, col: '#5a4a6a', name: 'Brute' }, healer: { hp: 75, spd: 55, armor: 0, gold: 12, r: 14, col: '#3a8a5a', name: 'Healer' },
  splitter: { hp: 100, spd: 54, armor: 1, gold: 10, r: 17, col: '#b07a2a', name: 'Splitter' }, flyer: { hp: 60, spd: 85, armor: 0, gold: 9, r: 13, col: '#6a3a9a', name: 'Flyer' },
  boss: { hp: 900, spd: 34, armor: 6, gold: 150, r: 30, col: '#8a1f30', name: 'Mega Gremlin' },
};
const MAPS: { name: string; pts: [number, number][]; blurb: string; tint: string }[] = [
  { name: 'Workshop Gate', pts: [[0, 1], [16, 1], [16, 4], [3, 4], [3, 7], [19, 7]], blurb: 'Gremlins are sneaking in through the front gate. Slow them down and shoot them dead.', tint: '#d9e9ff' },
  { name: 'Toy Aisle', pts: [[0, 4], [5, 4], [5, 1], [10, 1], [10, 7], [15, 7], [15, 3], [19, 3]], blurb: 'Winding aisles of toys. Many corners mean many places for towers to overlap.', tint: '#ffe6ef' },
  { name: 'Elf Dormitory', pts: [[0, 2], [7, 2], [7, 6], [13, 6], [13, 2], [17, 2], [17, 7], [19, 7]], blurb: 'Brutes lumber through the corridors. Snowballs struggle with armor, so bring cannons.', tint: '#e4ffe9' },
  { name: 'Spiral Stairs', pts: [[0, 1], [18, 1], [18, 7], [2, 7], [2, 3], [15, 3], [15, 5], [10, 5]], blurb: 'A long spiral to the heart of the workshop. Flyers cut straight through the middle!', tint: '#fff4d6' },
  { name: "Santa's Sleigh Bay", pts: [[0, 0], [18, 0], [18, 2], [2, 2], [2, 4], [18, 4], [18, 6], [2, 6], [2, 8], [19, 8]], blurb: 'The final stand. The Mega Gremlin brings everything it has. Hold the line!', tint: '#e6eeff' },
];
const NAMES = MAPS.map((m) => m.name).concat(['Endless Blizzard']);
interface En { id: number; t: ET; d: number; x: number; y: number; hp: number; max: number; slow: number; slowAmt: number; stun: number; burn: number; r: number; fx: number; fy: number; fl: number; dead: boolean; armor: number; flash: number; split: boolean }
interface Tw { mode: number; def: TDef; cx: number; cy: number; x: number; y: number; lvl: number; br: 'A' | 'B' | null; cd: number; spent: number; guards: number; gcd: number; buff: number; ang: number; pulse: number }
interface Pj { x: number; y: number; tgt: En | null; tx: number; ty: number; sp: number; dmg: number; splash: number; burn: boolean; pierce: boolean; col: string; r: number; arc: boolean; life: number; sx: number; sy: number; t: number; dur: number }
interface Gd { d: number; hp: number; max: number; cd: number; tw: Tw }

let uid = 1;
class Run implements LevelRun {
  state: 'playing' | 'won' | 'lost' = 'playing'; coins = 0; stars = 0; summary: string[] = [];
  e: Engine; c: LevelCtx; ui = new Ui(); rng: Rng; map: typeof MAPS[number]; endless: boolean;
  pts: { x: number; y: number }[] = []; cum: number[] = []; total = 0; pathCells = new Set<string>(); decor: { cx: number; cy: number; k: number }[] = [];
  bgCv!: HTMLCanvasElement; bloom = 0.08;
  ens: En[] = []; tws: Tw[] = []; pjs: Pj[] = []; gds: Gd[] = []; fxl: { x1: number; y1: number; x2: number; y2: number; t: number; col: string }[] = []; rings: { x: number; y: number; r: number; t: number; col: string }[] = [];
  gold: number; lives: number; maxLives: number; wave = 0; waves: number; phase: 'prep' | 'spawn' | 'clear' = 'prep'; timer = 12; queue: { t: number; type: ET; hpm: number }[] = []; qt = 0; time = 0; speed = 1; kills = 0; leaked = 0;
  place: TKey | null = null; sel: Tw | null = null; hero = { x: 0, y: 0, tx: 0, ty: 0, cd: 0, cds: [0, 0, 0] }; hint = ''; hintT = 0; g0: number; sellMul: number; heroMul: number; msg = ''; msgT = 0; bossAlive = false; pending: { t: number; type: ET; hpm: number }[] | null = null; qTotal = 1; flash = 0; auto = false; heroBase = 1; seen = new Set<ET>(); hoverEn: En | null = null;
  constructor(c: LevelCtx) {
    this.c = c; this.e = c.engine; this.endless = c.level >= 5; this.map = MAPS[this.endless ? 4 : c.level]; this.rng = mulberry32(c.seed);
    this.g0 = this.endless ? 30 : c.level * 6; this.waves = this.endless ? 999 : 6;
    const o = c.profile.owned; this.gold = Math.round((260 + c.level * 40) * (1 + (o.gold ?? 0) * 0.15)) * (c.diff === 0 ? 1.3 : c.diff === 2 ? 0.85 : 1); this.gold = Math.round(this.gold);
    this.maxLives = Math.round((20 + (o.lives ?? 0) * 3) * (c.diff === 0 ? 1.5 : c.diff === 2 ? 0.6 : 1)); this.lives = this.maxLives;
    this.sellMul = 0.6 + (o.sell ?? 0) * 0.1; this.heroMul = 1 + (o.hero ?? 0) * 0.25; this.heroBase = this.heroMul;
    this.buildPath(); this.makeBg(); this.hero.x = this.hero.tx = this.pts[0].x + 5 * CS; this.hero.y = this.hero.ty = this.pts[0].y + CS;
    const r = this.rng; for (let i = 0; i < 26; i++) { const cx = ri(r, 0, COLS - 1), cy = ri(r, 0, ROWS - 1); if (!this.pathCells.has(`${cx},${cy}`) && !this.decor.some((d) => d.cx === cx && d.cy === cy)) this.decor.push({ cx, cy, k: r() < 0.7 ? 0 : 1 }); }
    this.hint = c.level === 0 ? 'Pick a tower in the bar below (or press 1-8), then click an empty tile to build it. Press Space to call the next wave early.' : this.map.blurb; this.hintT = 14;
    this.e.music('defense', 0.3);
  }
  buildPath() {
    const p = this.map.pts; this.pts = p.map(([cx, cy]) => ({ x: cx * CS + CS / 2, y: OY + cy * CS + CS / 2 })); this.cum = [0];
    for (let i = 1; i < this.pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(this.pts[i].x - this.pts[i - 1].x, this.pts[i].y - this.pts[i - 1].y));
    this.total = this.cum[this.cum.length - 1];
    for (let i = 1; i < p.length; i++) { const [ax, ay] = p[i - 1], [bx, by] = p[i]; for (let x = Math.min(ax, bx); x <= Math.max(ax, bx); x++) for (let y = Math.min(ay, by); y <= Math.max(ay, by); y++) this.pathCells.add(`${x},${y}`); }
  }
  makeBg() {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d')!; this.bgCv = cv; const r = mulberry32(this.c.seed + 5);
    const gr = g.createLinearGradient(0, OY, 0, H); gr.addColorStop(0, '#bfd0ee'); gr.addColorStop(1, '#e4edfb'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 80; i++) { const x = r() * W, y = OY + r() * ROWS * CS, rx = 40 + r() * 120, light = r() < 0.55; const dg = g.createRadialGradient(x, y, 2, x, y, rx); dg.addColorStop(0, light ? 'rgba(255,255,255,.5)' : 'rgba(110,140,205,.22)'); dg.addColorStop(1, 'rgba(255,255,255,0)'); g.save(); g.translate(x, y); g.scale(1, 0.35); g.translate(-x, -y); g.fillStyle = dg; g.beginPath(); g.arc(x, y, rx, 0, TAU); g.fill(); g.restore(); }
    g.fillStyle = this.map.tint; g.globalAlpha = 0.25; g.fillRect(0, OY, W, ROWS * CS); g.globalAlpha = 1;
    for (let i = 0; i < 1100; i++) { g.fillStyle = r() < 0.6 ? 'rgba(255,255,255,.8)' : 'rgba(110,140,200,.22)'; g.fillRect(r() * W, OY + r() * ROWS * CS, 2, 1.5); }
    const tracePath = () => { g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); this.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x - CS, p.y))); g.stroke(); };
    g.strokeStyle = 'rgba(40,60,110,.28)'; g.lineWidth = CS + 4; tracePath();
    g.strokeStyle = '#d9e7fb'; g.lineWidth = CS - 2; tracePath();
    g.strokeStyle = '#6e5242'; g.lineWidth = CS - 12; tracePath();
    g.strokeStyle = '#8f6d57'; g.lineWidth = CS - 22; tracePath();
    g.strokeStyle = '#a98466'; g.lineWidth = CS - 36; tracePath();
    for (let d = 0; d < this.total; d += 9) { const p = this.posAt(d); g.fillStyle = r() < 0.5 ? 'rgba(60,40,30,.28)' : 'rgba(255,230,200,.22)'; g.beginPath(); g.ellipse(p.x + rr(r, -20, 20), p.y + rr(r, -20, 20), rr(r, 2, 5), rr(r, 1.5, 3.5), 0, 0, TAU); g.fill(); }
    g.setLineDash([10, 20]); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3; tracePath(); g.setLineDash([]);
    for (const d of this.decor) if (d.k === 1) { const x = d.cx * CS + CS / 2, y = OY + d.cy * CS + CS / 2 + 18; g.fillStyle = 'rgba(40,60,120,.2)'; g.beginPath(); g.ellipse(x + 20, y, 34, 9, -0.1, 0, TAU); g.fill(); }
  }
  posAt(d: number) {
    d = clamp(d, 0, this.total); let i = 1; while (i < this.cum.length - 1 && this.cum[i] < d) i++;
    const k = (d - this.cum[i - 1]) / Math.max(1, this.cum[i] - this.cum[i - 1]), a = this.pts[i - 1], b = this.pts[i];
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }
  nearestD(x: number, y: number) { let best = 0, bd = 1e9; for (let d = 0; d <= this.total; d += 16) { const p = this.posAt(d), dd = Math.hypot(p.x - x, p.y - y); if (dd < bd) { bd = dd; best = d; } } return best; }

  // ---------- waves
  makeWave(w: number) {
    const g = this.g0 + w - 1, r = this.rng, q: { t: number; type: ET; hpm: number }[] = [];
    const diffHp = [0.85, 1, 1.2][this.c.diff], hpm = (1 + g * 0.14 + (this.endless ? Math.max(0, w - 1) * 0.1 : 0)) * diffHp;
    const n = Math.round(8 + g * 1.5 + (this.c.diff === 2 ? 3 : 0));
    const pool: ET[] = ['imp']; if (g >= 1) pool.push('runner', 'imp'); if (g >= 3) pool.push('tank'); if (g >= 4) pool.push('flyer'); if (g >= 5) pool.push('healer'); if (g >= 7) pool.push('splitter');
    const isBoss = !this.endless && w === 6 || this.endless && w % 5 === 0, iv = clamp(34 / n, 0.45, 1.5); let t = 0;
    for (let i = 0; i < n; i++) { const type = i < 4 && g === 0 ? 'imp' : pick(r, pool); q.push({ t, type, hpm }); t += iv * rr(r, 0.7, 1.3); if (i % 8 === 7) t += 2.5; }
    if (isBoss) q.push({ t: t + 3, type: 'boss', hpm: hpm * (1 + (this.endless ? w * 0.06 : 0)) });
    return q;
  }
  ensurePending() { if (!this.pending) this.pending = this.makeWave(this.wave + 1); return this.pending; }
  startWave(user = false) {
    if (this.phase !== 'prep') return;
    if (user && this.timer > 2) { const b = Math.floor(this.timer) * 2; this.gold += b; this.e.fx.popup(W / 2, 170, `Early call +${b}`, pal.gold, 24); }
    const nq = this.ensurePending(); this.pending = null; this.wave++; this.queue = nq; this.qTotal = nq.length; this.qt = 0; this.phase = 'spawn'; this.e.audio.sfx('jingle'); this.msg = `Wave ${this.wave}${this.endless ? '' : `/${this.waves}`}`; this.msgT = 2;
    if (this.queue.some((q) => q.type === 'boss')) { this.msg = `Wave ${this.wave}: Mega Gremlin incoming!`; this.msgT = 3; }
    this.e.music('defense', 0.4 + Math.min(0.5, this.wave * 0.06));
  }
  spawn(type: ET, hpm: number, at?: { d: number }) {
    const df = EDEF[type], hp = df.hp * hpm * (type === 'boss' ? 1 : 1);
    const en: En = { id: uid++, t: type, d: at?.d ?? 0, x: 0, y: 0, hp, max: hp, slow: 0, slowAmt: 0, stun: 0, burn: 0, r: df.r, fx: this.pts[0].x - 40, fy: this.pts[0].y, fl: 0, dead: false, armor: df.armor, flash: 0, split: type === 'splitter' };
    const p = this.posAt(en.d); en.x = p.x; en.y = p.y; if (!at) { en.x = this.pts[0].x - 30; }
    this.ens.push(en);
    if (!this.seen.has(type) && type !== 'imp') { this.seen.add(type); const info: Record<string, string> = { runner: 'Fast and fragile', tank: 'Armored: weak hits barely scratch it', healer: 'Heals nearby gremlins: kill it first', splitter: 'Splits into imps when killed', flyer: 'Flies straight over the road', boss: 'Stop it before it reaches the workshop!' }; this.msg = `New: ${EDEF[type].name}. ${info[type]}`; this.msgT = 3.5; }
  }
  killEn(en: En) {
    if (en.dead) return; en.dead = true; this.kills++; const g = Math.round(EDEF[en.t].gold * (1 + this.g0 * 0.02)); this.gold += g;
    this.e.fx.burst(en.x, en.y, en.t === 'boss' ? 40 : 14, { color: EDEF[en.t].col, speed: 200, grav: 300, size: 5 }); this.e.fx.popup(en.x, en.y - 20, `+${g}`, pal.gold, 16); this.e.audio.sfx('pop', 0.8 + Math.random() * 0.4);
    if (en.split) for (let i = 0; i < 2; i++) { this.spawn('imp', Math.max(0.5, en.max / 100 * 0.35), { d: Math.max(0, en.d - i * 18) }); }
    if (en.t === 'boss') { this.e.shake(18); this.e.audio.sfx('boom'); }
  }
  dmg(en: En, d: number, ignoreArmor = false) { if (en.dead) return; const a = ignoreArmor ? 0 : en.armor; en.hp -= Math.max(1, d - a); en.flash = 0.08; if (en.hp <= 0) this.killEn(en); }
  stat(tw: Tw) {
    let dmg = tw.def.dmg, rate = tw.def.rate, range = tw.def.range; const sp: string[] = [];
    if (tw.br) { const mods = tw.def[tw.br]; for (let i = 0; i < tw.lvl; i++) { const m = mods[i]; dmg *= m.dmg ?? 1; rate *= m.rate ?? 1; range *= m.range ?? 1; if (m.sp) sp.push(m.sp); } }
    const buf = 1 + tw.buff * 0.25; return { dmg: dmg * buf, rate: rate / (1 + tw.buff * 0.05), range: range * (1 + Math.min(0.2, tw.buff * 0.07)), sp };
  }

  // ---------- update
  update(dt0: number) {
    const e = this.e, inp = e.input; const id = this.ui.clicked(e);
    this.msgT -= dt0; this.hintT -= dt0;
    for (let i = 0; i < 8; i++) if (inp.keyBuf.has(`Digit${i + 1}`)) { const t = TOWERS[i]; if (this.unlockedT(t)) { this.place = t.id; this.sel = null; } }
    if (inp.pressed('jump')) this.startWave(true);
    if (inp.keyBuf.has('KeyT')) { this.auto = !this.auto; this.msg = `Auto-wave ${this.auto ? 'ON' : 'OFF'}`; this.msgT = 1.2; }
    if (inp.keyBuf.has('KeyU') && this.sel) { this.onButton(this.sel.br === 'B' ? 'upB' : 'upA'); if (this.sel && !this.sel.br) this.onButton('upB'); }
    if (inp.keyBuf.has('KeyX') && this.sel) this.onButton('sell');
    if (inp.pressed('alt')) this.speed = this.speed === 1 ? 2 : 1;
    if (inp.keyBuf.has('KeyQ')) this.ability(0); if (inp.keyBuf.has('KeyE')) this.ability(2); if (inp.keyBuf.has('KeyR')) this.ability(1);
    if (id) this.onButton(id);
    else if (inp.mclick) this.mapClick(inp.mx, inp.my);
    if (inp.rclick) { if (this.place) this.place = null; else { this.hero.tx = clamp(inp.mx, 20, W - 20); this.hero.ty = clamp(inp.my, OY + 20, OY + ROWS * CS - 20); } }
    if (this.state !== 'playing') return;
    const dt = dt0 * this.speed; this.time += dt; this.flash = Math.max(0, this.flash - dt); this.heroMul = this.heroBase * (1 + this.kills * 0.004);
    if (this.phase === 'prep') this.ensurePending();
    this.hoverEn = this.ens.find((x) => !x.dead && dist(x.x, x.y, inp.mx, inp.my) < 26) ?? null;
    this.stepWorld(dt);
    // wave flow
    if (this.phase === 'prep') { this.timer -= dt; if (this.timer <= 0) this.startWave(); }
    else if (this.phase === 'spawn') { this.qt += dt; while (this.queue.length && this.queue[0].t <= this.qt) { const q = this.queue.shift()!; this.spawn(q.type, q.hpm); } if (!this.queue.length) this.phase = 'clear'; }
    else if (this.phase === 'clear' && this.ens.length === 0) {
      const bonus = 40 + 6 * (this.g0 + this.wave); this.gold += bonus; e.fx.popup(W / 2, 140, `Wave cleared! +${bonus}`, pal.gold, 28); e.audio.sfx('win');
      if (!this.endless && this.wave >= this.waves) { this.finish(true); return; }
      this.phase = 'prep'; this.timer = this.auto ? 2 : 14; this.ensurePending(); e.music('defense', 0.3);
    }
    if (this.lives <= 0) this.finish(false);
    this.bossAlive = this.ens.some((x) => x.t === 'boss');
  }
  unlockedT(t: TDef) { return !t.lock || !!this.c.profile.owned[t.lock]; }
  onButton(id: string) {
    const e = this.e;
    if (id.startsWith('t:')) { const t = TOWERS.find((x) => x.id === id.slice(2))!; this.place = this.place === t.id ? null : t.id; this.sel = null; }
    else if (id === 'next') this.startWave(true); else if (id === 'mode' && this.sel) { this.sel.mode = (this.sel.mode + 1) % 4; this.e.audio.sfx('click'); } else if (id === 'speed') this.speed = this.speed === 1 ? 2 : 1;
    else if (id.startsWith('ab:')) this.ability(+id.slice(3));
    else if (this.sel && (id === 'upA' || id === 'upB')) { const tw = this.sel, br = tw.br ?? (id === 'upA' ? 'A' : 'B'), m = tw.def[br][tw.lvl]; if (m && this.gold >= m.cost && (tw.br === null || tw.br === br)) { this.gold -= m.cost; tw.spent += m.cost; tw.br = br; tw.lvl++; e.audio.sfx('upgrade'); e.fx.sparkle(tw.x, tw.y - 20, pal.gold, 12); this.rings.push({ x: tw.x, y: tw.y, r: 70, t: 0, col: pal.gold }); } else e.audio.sfx('error'); }
    else if (this.sel && id === 'sell') { const tw = this.sel; this.gold += Math.round(tw.spent * this.sellMul); e.fx.popup(tw.x, tw.y - 30, `Sold +${Math.round(tw.spent * this.sellMul)}`, pal.gold, 18); this.tws = this.tws.filter((x) => x !== tw); this.gds = this.gds.filter((g) => g.tw !== tw); this.sel = null; e.audio.sfx('coin'); }
  }
  mapClick(x: number, y: number) {
    const e = this.e; if (y < OY || y > OY + ROWS * CS) { return; }
    const cx = Math.floor(x / CS), cy = Math.floor((y - OY) / CS);
    if (this.place) {
      const def = TOWERS.find((t) => t.id === this.place)!;
      if (this.pathCells.has(`${cx},${cy}`) || this.tws.some((t) => t.cx === cx && t.cy === cy) || this.decor.some((d) => d.cx === cx && d.cy === cy && d.k === 1)) { e.audio.sfx('error'); this.msg = 'Can\'t build there'; this.msgT = 1; return; }
      if (this.gold < def.cost) { e.audio.sfx('error'); this.msg = 'Not enough gold'; this.msgT = 1; return; }
      this.gold -= def.cost; const tw: Tw = { def, cx, cy, x: cx * CS + CS / 2, y: OY + cy * CS + CS / 2, lvl: 0, br: null, mode: 0, cd: 0.4, spent: def.cost, guards: 0, gcd: 1, buff: 0, ang: 0, pulse: 0 };
      this.tws.push(tw); this.sel = tw; this.place = null; e.audio.sfx('build'); e.fx.snowPuff(tw.x, tw.y, 14, 6); return;
    }
    this.sel = this.tws.find((t) => t.cx === cx && t.cy === cy) ?? null; if (this.sel) e.audio.sfx('click');
  }
  ability(i: number) {
    const h = this.hero, e = this.e, cd = [20, 28, 40]; if (h.cds[i] > 0 || this.state !== 'playing') return; h.cds[i] = cd[i];
    if (i === 0) { const x = e.input.mx, y = e.input.my; this.rings.push({ x, y, r: 130, t: 0, col: '#a8d8ff' }); for (const en of this.ens) if (dist(en.x, en.y, x, y) < 130) { en.slow = 4; en.slowAmt = 0.65; en.stun = Math.max(en.stun, 0.4); this.dmg(en, 12 * this.heroMul); } e.audio.sfx('zap', 0.6); e.shake(6); }
    else if (i === 1) { this.rings.push({ x: h.x, y: h.y, r: 230, t: 0, col: pal.gold }); for (const en of this.ens) if (dist(en.x, en.y, h.x, h.y) < 230) this.dmg(en, 55 * this.heroMul, true); e.audio.sfx('boom'); e.shake(10); }
    else { this.lives = Math.min(this.maxLives, this.lives + 3); for (const t of this.tws) t.pulse = 8; e.fx.sparkle(W / 2, OY + 200, '#ffb06b', 30); e.audio.sfx('upgrade'); this.msg = 'Cocoa warmth! +3 lives, towers boosted'; this.msgT = 2; }
  }
  stepWorld(dt: number) {
    const e = this.e, h = this.hero;
    for (let i = 0; i < 3; i++) h.cds[i] = Math.max(0, h.cds[i] - dt);
    // hero
    const dx = h.tx - h.x, dy = h.ty - h.y, dd = Math.hypot(dx, dy); if (dd > 4) { h.x += (dx / dd) * 200 * dt; h.y += (dy / dd) * 200 * dt; }
    h.cd -= dt; if (h.cd <= 0) { let b: En | null = null, bd = 160; for (const en of this.ens) { const d2 = dist(en.x, en.y, h.x, h.y); if (d2 < bd && !en.dead) { bd = d2; b = en; } } if (b) { h.cd = 0.6; this.pjs.push({ x: h.x, y: h.y - 30, tgt: b, tx: b.x, ty: b.y, sp: 520, dmg: 11 * this.heroMul, splash: 0, burn: false, pierce: false, col: pal.good, r: 7, arc: false, life: 2, sx: 0, sy: 0, t: 0, dur: 0 }); e.audio.sfx('throw', 1.2); } }
    // buffs
    for (const t of this.tws) { t.buff = 0; t.pulse = Math.max(0, t.pulse - dt); }
    for (const b of this.tws) if (b.def.id === 'beacon') { const s = this.stat(b), lv = 1 + b.lvl * 0.3; for (const t of this.tws) if (t !== b && dist(t.x, t.y, b.x, b.y) < s.range + 20) t.buff += lv * (s.dmg / 0.25) * 0.6; }
    for (const t of this.tws) if (t.pulse > 0) t.buff += 2;
    // enemies
    for (const en of this.ens) {
      if (en.dead) continue; en.flash = Math.max(0, en.flash - dt);
      if (en.burn > 0) { en.burn -= dt; this.dmg(en, 6 * dt * (1 + this.g0 * 0.05), true); if (en.dead) continue; }
      en.slow = Math.max(0, en.slow - dt); en.stun = Math.max(0, en.stun - dt);
      const df = EDEF[en.t]; let sp = df.spd * (en.slow > 0 ? 1 - en.slowAmt : 1) * (en.stun > 0 ? 0 : 1);
      if (en.t === 'healer') for (const o of this.ens) if (o !== en && !o.dead && o.hp < o.max && dist(o.x, o.y, en.x, en.y) < 100) o.hp = Math.min(o.max, o.hp + 9 * dt);
      if (en.t === 'flyer') { const a = this.pts[0], b = this.pts[this.pts.length - 1], total = Math.hypot(b.x - a.x, b.y - a.y); en.fl += sp * dt / total; en.x = a.x + (b.x - a.x) * en.fl; en.y = a.y + (b.y - a.y) * en.fl + Math.sin(en.fl * 30) * 10 - 20; en.d = en.fl * this.total; if (en.fl >= 1) { this.leak(en); } continue; }
      const blk = this.gds.find((g) => g.hp > 0 && en.d <= g.d + 6 && g.d - en.d < 22);
      if (blk && en.t !== 'boss') { sp = 0; blk.hp -= (en.t === 'tank' ? 14 : 8) * dt; if (blk.hp <= 0) { e.fx.snowPuff(blk.tw.x, blk.tw.y, 4); } }
      else if (blk && en.t === 'boss') { sp *= 0.3; blk.hp -= 30 * dt; }
      en.d += sp * dt; const p = this.posAt(en.d); en.x = p.x; en.y = p.y; if (en.d >= this.total) this.leak(en);
    }
    this.gds = this.gds.filter((g) => g.hp > 0);
    for (const g of this.gds) { g.cd -= dt; if (g.cd <= 0) { const tgt = this.ens.find((en) => !en.dead && en.t !== 'flyer' && Math.abs(en.d - g.d) < 30); if (tgt) { g.cd = 0.8; this.dmg(tgt, g.tw ? this.stat(g.tw).dmg : 6); e.audio.sfx('hit', 1.3); e.fx.snowPuff(tgt.x, tgt.y, 3, 3); } } }
    // towers
    for (const t of this.tws) this.towerStep(t, dt);
    // projectiles
    for (const p of this.pjs) {
      p.life -= dt;
      if (p.arc) { p.t += dt; const k = clamp(p.t / p.dur, 0, 1); p.x = p.sx + (p.tx - p.sx) * k; p.y = p.sy + (p.ty - p.sy) * k - Math.sin(k * Math.PI) * 60; if (k >= 1) { this.boom(p); p.life = 0; } continue; }
      if (p.tgt && !p.tgt.dead) { p.tx = p.tgt.x; p.ty = p.tgt.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
      if (d < p.sp * dt + 6) { if (p.tgt && !p.tgt.dead) { this.dmg(p.tgt, p.dmg); e.fx.snowPuff(p.x, p.y, 3, 3); if (p.pierce) { const n = this.ens.find((o) => o !== p.tgt && !o.dead && dist(o.x, o.y, p.x, p.y) < 70); if (n) this.dmg(n, p.dmg * 0.6); } } p.life = 0; } else { p.x += (dx / d) * p.sp * dt; p.y += (dy / d) * p.sp * dt; }
    }
    this.pjs = this.pjs.filter((p) => p.life > 0);
    this.ens = this.ens.filter((en) => !en.dead);
    for (const f of this.fxl) f.t -= dt; this.fxl = this.fxl.filter((f) => f.t > 0);
    for (const r of this.rings) r.t += dt; this.rings = this.rings.filter((r) => r.t < 0.5);
  }
  leak(en: En) { this.flash = 0.45; en.dead = true; const n = en.t === 'boss' ? 8 : en.t === 'tank' ? 2 : 1; this.lives -= n; this.leaked += n; this.e.audio.sfx('hurt'); this.e.shake(8); this.e.fx.popup(this.pts[this.pts.length - 1].x - 40, this.pts[this.pts.length - 1].y - 30, `-${n}`, pal.bad, 26); }
  boom(p: Pj) { this.rings.push({ x: p.x, y: p.y, r: p.splash, t: 0, col: p.col }); this.e.audio.sfx('boom'); this.e.fx.burst(p.x, p.y, 16, { color: p.col, speed: 220, grav: 300 }); for (const en of this.ens) if (!en.dead && dist(en.x, en.y, p.x, p.y) < p.splash) { this.dmg(en, p.dmg); if (p.burn) en.burn = 3; } }
  towerStep(t: Tw, dt: number) {
    const e = this.e, s = this.stat(t), id = t.def.id; t.cd -= dt;
    if (id === 'beacon') { if (s.sp.includes('income')) { t.gcd -= dt; if (t.gcd <= 0) { t.gcd = 6; const g = 4 + t.lvl * 4; this.gold += g; e.fx.popup(t.x, t.y - 30, `+${g}`, pal.gold, 14); } } return; }
    if (id === 'barracks') {
      const want = s.sp.includes('guard3') ? 3 : 2, mine = this.gds.filter((g) => g.tw === t);
      t.gcd -= dt; if (mine.length < want && t.gcd <= 0) { t.gcd = s.rate; const base = this.nearestD(t.x, t.y); this.gds.push({ d: clamp(base + rr(Math.random, -30, 30), 20, this.total - 20), hp: 60 * (1 + t.lvl * 0.4), max: 60 * (1 + t.lvl * 0.4), cd: 0.5, tw: t }); e.fx.sparkle(t.x, t.y, '#c4854a', 6); }
      return;
    }
    const inR = this.ens.filter((en) => !en.dead && dist(en.x, en.y, t.x, t.y) <= s.range);
    if (id === 'fan') { for (const en of inR) { en.slow = 0.35; en.slowAmt = 0.35 + t.lvl * 0.07; this.dmg(en, s.dmg * dt * 4, true); if (s.sp.includes('freeze') && Math.random() < dt * 0.4) en.stun = 0.8; } t.ang += dt * (inR.length ? 8 : 1.5); return; }
    if (t.cd > 0 || !inR.length) return;
    inR.sort(t.mode === 1 ? (a, b) => a.d - b.d : t.mode === 2 ? (a, b) => b.hp - a.hp : t.mode === 3 ? (a, b) => dist(a.x, a.y, t.x, t.y) - dist(b.x, b.y, t.x, t.y) : (a, b) => b.d - a.d); const tg = inR[0]; t.ang = Math.atan2(tg.y - t.y, tg.x - t.x);
    if (id === 'bells') { t.cd = s.rate; this.rings.push({ x: t.x, y: t.y, r: s.range, t: 0, col: pal.gold }); e.audio.sfx('jingle'); for (const en of inR) { en.stun = 1.0 + t.lvl * 0.2; this.dmg(en, s.dmg); } return; }
    if (id === 'lasso') { t.cd = s.rate; const pull = tg.t === 'boss' ? 60 : 150; tg.d = Math.max(0, tg.d - pull); if (tg.t === 'flyer') tg.fl = Math.max(0, tg.fl - 0.1); this.dmg(tg, s.dmg); this.fxl.push({ x1: t.x, y1: t.y - 20, x2: tg.x, y2: tg.y, t: 0.25, col: '#ff6f8f' }); e.audio.sfx('zap', 0.7); return; }
    t.cd = s.rate;
    if (id === 'slinger') { const n = s.sp.includes('multi') ? 2 : 1; for (let i = 0; i < n; i++) { const tg2 = inR[Math.min(i, inR.length - 1)]; this.pjs.push({ x: t.x, y: t.y - 24, tgt: tg2, tx: tg2.x, ty: tg2.y, sp: 460, dmg: s.dmg, splash: 0, burn: false, pierce: s.sp.includes('pierce'), col: '#fff', r: 6, arc: false, life: 2, sx: 0, sy: 0, t: 0, dur: 0 }); } e.audio.sfx('throw'); }
    else if (id === 'sniper') { let d = s.dmg; if (s.sp.includes('crit') && Math.random() < 0.3) { d *= 2.2; e.fx.popup(tg.x, tg.y - 24, 'CRIT!', pal.gold, 20); } this.dmg(tg, d); this.fxl.push({ x1: t.x, y1: t.y - 40, x2: tg.x, y2: tg.y, t: 0.15, col: '#bfe9ff' }); e.audio.sfx('shoot', 1.4); e.fx.snowPuff(tg.x, tg.y, 4, 3); }
    else if (id === 'cannon') { const lead = this.posAt(tg.d + (tg.t === 'flyer' ? 0 : 40)); this.pjs.push({ x: t.x, y: t.y - 20, tgt: null, tx: tg.t === 'flyer' ? tg.x : lead.x, ty: tg.t === 'flyer' ? tg.y : lead.y, sp: 0, dmg: s.dmg, splash: 62, burn: s.sp.includes('burn'), pierce: false, col: '#b5733c', r: 9, arc: true, life: 3, sx: t.x, sy: t.y - 20, t: 0, dur: 0.7 }); e.audio.sfx('throw', 0.6); }
  }
  finish(win: boolean) {
    this.state = 'won';
    if (this.endless) { const w = Math.max(0, this.wave - 1); this.stars = w >= 20 ? 3 : w >= 12 ? 2 : 1; this.coins = 20 + w * 15; this.summary = [`Survived ${w} waves`, `Gremlins defeated: ${this.kills}`]; return; }
    if (!win) { this.state = 'lost'; this.coins = Math.floor(this.kills / 6) + this.wave * 5; this.summary = [`The workshop fell on wave ${this.wave}/${this.waves}`, `Gremlins defeated: ${this.kills}`]; return; }
    const frac = this.lives / this.maxLives; this.stars = frac >= 0.99 ? 3 : frac >= 0.5 ? 2 : 1; this.coins = 40 + this.stars * 25 + Math.floor(this.kills / 6);
    this.summary = [`Waves cleared: ${this.waves}/${this.waves} · Lives left ${this.lives}/${this.maxLives}`, `Gremlins defeated: ${this.kills} · Time ${Math.round(this.time / 60 * 10) / 10} min`];
  }

  // ---------- drawing
  draw(g: CanvasRenderingContext2D) {
    const e = this.e, t = this.time; this.ui.begin();
    g.drawImage(this.bgCv, 0, 0);
    for (const d of this.decor) { const x = d.cx * CS + CS / 2, y = OY + d.cy * CS + CS / 2 + 18; if (d.k === 1) drawTree(g, x, y, 0.8, true, true, t); else { g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(x, y, 16, 7, 0, 0, TAU); g.fill(); g.fillStyle = '#cfe0f7'; g.beginPath(); g.ellipse(x - 6, y - 4, 8, 4, 0, 0, TAU); g.fill(); } }
    const s0 = this.pts[0], sN = this.pts[this.pts.length - 1];
    g.fillStyle = '#3a2a4a'; g.beginPath(); g.arc(s0.x - 30, s0.y, 30, Math.PI / 2, -Math.PI / 2); g.fill(); text(g, 'GREMLINS', s0.x + 8, s0.y - 38, 11, '#6a3a9a', 'center', true);
    // workshop
    { const wg = g.createLinearGradient(sN.x - 34, 0, sN.x + 34, 0); wg.addColorStop(0, '#c4624e'); wg.addColorStop(1, '#7a3226'); g.fillStyle = 'rgba(10,20,60,.3)'; g.beginPath(); g.ellipse(sN.x, sN.y + 16, 46, 9, 0, 0, TAU); g.fill(); g.fillStyle = wg; g.fillRect(sN.x - 34, sN.y - 46, 68, 62);
      g.strokeStyle = 'rgba(60,20,14,.5)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(sN.x - 34, sN.y - 40 + i * 10); g.lineTo(sN.x + 34, sN.y - 40 + i * 10); g.stroke(); }
      const rg = g.createLinearGradient(0, sN.y - 78, 0, sN.y - 42); rg.addColorStop(0, '#fff'); rg.addColorStop(1, '#b8cdec'); g.fillStyle = rg; g.beginPath(); g.moveTo(sN.x - 42, sN.y - 43); g.lineTo(sN.x, sN.y - 78); g.lineTo(sN.x + 42, sN.y - 43); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,40,90,.6)'; g.lineWidth = 1.4; g.stroke();
      g.fillStyle = '#5a2a1e'; g.fillRect(sN.x + 18, sN.y - 74, 9, 18); g.fillStyle = '#f4f9ff'; g.fillRect(sN.x + 16, sN.y - 77, 13, 5);
      for (const wx of [-22, 8]) { g.fillStyle = pal.gold; g.shadowColor = pal.gold; g.shadowBlur = 14; g.fillRect(sN.x + wx, sN.y - 30, 14, 16); g.shadowBlur = 0; g.strokeStyle = '#4a2410'; g.lineWidth = 1.5; g.strokeRect(sN.x + wx, sN.y - 30, 14, 16); g.beginPath(); g.moveTo(sN.x + wx + 7, sN.y - 30); g.lineTo(sN.x + wx + 7, sN.y - 14); g.moveTo(sN.x + wx, sN.y - 22); g.lineTo(sN.x + wx + 14, sN.y - 22); g.stroke(); }
      g.fillStyle = '#3a1a10'; g.fillRect(sN.x - 6, sN.y - 8, 12, 24); drawStar(g, sN.x, sN.y - 86, 9, pal.gold, t); }
    for (let d = (this.time * 50) % 90; d < this.total; d += 90) { const a = this.posAt(d), b = this.posAt(d + 6), an = Math.atan2(b.y - a.y, b.x - a.x); g.save(); g.translate(a.x, a.y); g.rotate(an); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.moveTo(8, 0); g.lineTo(-6, -7); g.lineTo(-6, 7); g.fill(); g.restore(); }
    // range preview
    const def = this.place ? TOWERS.find((x) => x.id === this.place)! : null;
    if (def) { const cx = Math.floor(e.input.mx / CS), cy = Math.floor((e.input.my - OY) / CS); if (cy >= 0 && cy < ROWS) { const ok = !this.pathCells.has(`${cx},${cy}`) && !this.tws.some((tw) => tw.cx === cx && tw.cy === cy) && this.gold >= def.cost; g.fillStyle = ok ? 'rgba(59,227,197,.3)' : 'rgba(229,56,79,.35)'; g.fillRect(cx * CS, OY + cy * CS, CS, CS); g.strokeStyle = ok ? pal.good : pal.bad; g.lineWidth = 2; g.beginPath(); g.arc(cx * CS + CS / 2, OY + cy * CS + CS / 2, def.range, 0, TAU); g.stroke(); } }
    if (!this.sel && !this.place) { const hc = Math.floor(e.input.mx / CS), hr = Math.floor((e.input.my - OY) / CS), ht = this.tws.find((q) => q.cx === hc && q.cy === hr); if (ht) { const s2 = this.stat(ht); g.strokeStyle = 'rgba(255,211,107,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(ht.x, ht.y, s2.range, 0, TAU); g.stroke(); } }
    if (def) { const cx = Math.floor(e.input.mx / CS), cy = Math.floor((e.input.my - OY) / CS); if (cy >= 0 && cy < ROWS) { g.globalAlpha = 0.55; this.drawTower(g, { mode: 0, def, cx, cy, x: cx * CS + CS / 2, y: OY + cy * CS + CS / 2, lvl: 0, br: null, cd: 0, spent: 0, guards: 0, gcd: 0, buff: 0, ang: 0, pulse: 0 }, t); g.globalAlpha = 1; } }
    if (this.sel) { const s = this.stat(this.sel); g.strokeStyle = pal.gold; g.lineWidth = 2; g.fillStyle = 'rgba(255,211,107,.1)'; g.beginPath(); g.arc(this.sel.x, this.sel.y, s.range, 0, TAU); g.fill(); g.stroke(); }
    for (const tw of this.tws) this.drawTower(g, tw, t);
    for (const gd of this.gds) { { const gp = this.posAt(gd.d); g.fillStyle = 'rgba(10,20,60,.3)'; g.beginPath(); g.ellipse(gp.x, gp.y + 10, 9, 3, 0, 0, TAU); g.fill(); g.fillStyle = '#2a4a9a'; g.fillRect(gp.x - 6, gp.y - 2, 12, 11); g.fillStyle = '#fff'; g.fillRect(gp.x - 6, gp.y + 2, 12, 2); blob(g, gp.x, gp.y - 6, 6, 6, '#f2c39a'); g.fillStyle = pal.red; g.fillRect(gp.x - 6, gp.y - 15, 12, 6); g.fillStyle = pal.gold; g.fillRect(gp.x - 1, gp.y - 14, 2, 3); g.fillStyle = '#10162a'; g.fillRect(gp.x - 3, gp.y - 7, 1.5, 1.5); g.fillRect(gp.x + 1.5, gp.y - 7, 1.5, 1.5); } bar(g, this.posAt(gd.d).x - 12, this.posAt(gd.d).y - 20, 24, 4, gd.hp / gd.max, pal.good); }
    for (const en of [...this.ens].sort((a, b) => a.y - b.y)) this.drawEnemy(g, en, t);
    for (const p of this.pjs) { const pg2 = g.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.35, 0.5, p.x, p.y, p.r); pg2.addColorStop(0, '#fff'); pg2.addColorStop(0.5, p.col); pg2.addColorStop(1, shade(p.col, -0.5)); g.fillStyle = pg2; g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1.2; g.stroke(); }
    for (const f of this.fxl) { g.strokeStyle = f.col; g.globalAlpha = f.t * 4; g.lineWidth = 3; g.beginPath(); g.moveTo(f.x1, f.y1); g.lineTo(f.x2, f.y2); g.stroke(); g.globalAlpha = 1; }
    for (const r of this.rings) { g.strokeStyle = r.col; g.globalAlpha = 1 - r.t * 2; g.lineWidth = 5; g.beginPath(); g.arc(r.x, r.y, r.r * Math.min(1, r.t * 3), 0, TAU); g.stroke(); g.globalAlpha = 1; }
    drawSnowman(g, this.hero.x, this.hero.y + 10, 0.8, { hat: 'crown', hatColor: pal.gold, scarf: pal.good, accent: '#fff', mood: 'grin', eyeDir: this.hero.tx > this.hero.x ? 1 : -1, armAngle: 1 });
    text(g, 'HERO', this.hero.x, this.hero.y + 24, 11, '#223', 'center', true);
    e.fx.draw(g); e.snow.draw(g, 40);
    this.drawHud(g);
    if (this.flash > 0) { g.strokeStyle = `rgba(229,56,79,${this.flash * 2})`; g.lineWidth = 24; g.strokeRect(0, 0, W, H); }
    if (this.hoverEn) { const en = this.hoverEn; const lbl = `${EDEF[en.t].name} ${Math.ceil(en.hp)}/${Math.ceil(en.max)}${en.armor ? ` · armor ${en.armor}` : ''}`; g.font = '14px system-ui'; const tw2 = g.measureText(lbl).width + 16; g.fillStyle = 'rgba(8,16,44,.92)'; g.fillRect(en.x - tw2 / 2, en.y - en.r - 46, tw2, 24); text(g, lbl, en.x, en.y - en.r - 29, 14, '#fff', 'center'); }
  }
  drawTower(g: CanvasRenderingContext2D, tw: Tw, t: number) {
    const { x, y } = tw, d = tw.def; g.save(); g.translate(x, y);
    // stone plinth with a snow cap and rim light
    g.fillStyle = 'rgba(10,20,60,.3)'; g.beginPath(); g.ellipse(0, 19, 27, 9, 0, 0, TAU); g.fill();
    const pg = g.createLinearGradient(-24, 0, 24, 0); pg.addColorStop(0, '#9aaed4'); pg.addColorStop(0.5, '#6a7da6'); pg.addColorStop(1, '#3e4c70'); g.fillStyle = pg; g.beginPath(); g.ellipse(0, 13, 25, 10, 0, 0, TAU); g.fill(); g.fillRect(-25, 8, 50, 5); g.beginPath(); g.ellipse(0, 8, 25, 10, 0, 0, TAU); g.fill();
    g.fillStyle = '#f4f9ff'; g.beginPath(); g.ellipse(0, 6, 21, 7.5, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(20,30,70,.6)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, 8, 25, 10, 0, 0.1, Math.PI - 0.1); g.stroke();
    const metal = (x0: number, y0: number, w0: number, h0: number, c0 = '#8a96b4') => { const m = g.createLinearGradient(x0, 0, x0 + w0, 0); m.addColorStop(0, shade(c0, 0.35)); m.addColorStop(0.5, c0); m.addColorStop(1, shade(c0, -0.45)); g.fillStyle = m; g.fillRect(x0, y0, w0, h0); g.strokeStyle = 'rgba(8,12,34,.7)'; g.lineWidth = 1; g.strokeRect(x0 + 0.5, y0 + 0.5, w0 - 1, h0 - 1); };
    const barrel = (len: number, thick: number, col: string) => { g.save(); g.rotate(tw.ang); const m = g.createLinearGradient(0, -thick, 0, thick); m.addColorStop(0, shade(col, 0.4)); m.addColorStop(0.5, col); m.addColorStop(1, shade(col, -0.5)); g.fillStyle = m; g.fillRect(2, -thick, len, thick * 2); g.fillStyle = shade(col, -0.35); g.fillRect(len - 4, -thick - 2, 6, thick * 2 + 4); g.strokeStyle = 'rgba(8,12,34,.8)'; g.lineWidth = 1.2; g.strokeRect(2.5, -thick + 0.5, len, thick * 2 - 1); g.restore(); };
    switch (d.id) {
      case 'slinger': sphere(g, 0, 0, 16); sphere(g, 0, -20, 11); sphere(g, 0, -34, 7);
        g.fillStyle = '#2a2f4a'; g.fillRect(-10, -43, 20, 3); g.fillRect(-7, -56, 14, 13); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-7, -56, 3, 13); g.fillStyle = pal.red; g.fillRect(-7, -47, 14, 3); g.fillStyle = pal.gold; g.fillRect(-2, -48, 4, 5);
        g.fillStyle = pal.red; g.fillRect(-12, -24, 24, 5); g.fillRect(4, -24, 5, 16); g.fillStyle = '#10162a'; g.beginPath(); g.arc(-4, -36, 1.4, 0, TAU); g.arc(4, -36, 1.4, 0, TAU); g.fill();
        g.save(); g.rotate(tw.ang); g.fillStyle = '#6b4423'; g.fillRect(8, -2, 16, 4); g.fillStyle = '#fff'; g.beginPath(); g.arc(26, 0, 5, 0, TAU); g.fill(); g.restore(); break;
      case 'sniper': {
        const cg = g.createLinearGradient(-14, 0, 14, 0); cg.addColorStop(0, '#e8f8ff'); cg.addColorStop(0.5, '#a8dcf8'); cg.addColorStop(1, '#5a9ccf'); g.fillStyle = cg; g.beginPath(); g.moveTo(-15, 12); g.lineTo(-6, -30); g.lineTo(0, -48); g.lineTo(6, -30); g.lineTo(15, 12); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(-8, 10); g.lineTo(-3, -30); g.lineTo(0, -46); g.lineTo(-1, 10); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,50,100,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-15, 12); g.lineTo(0, -48); g.lineTo(15, 12); g.stroke();
        for (const dx of [-14, 14]) { g.fillStyle = '#d6f0ff'; g.beginPath(); g.moveTo(dx - 3, 12); g.lineTo(dx * 0.6 + (dx < 0 ? -2 : 2), -10); g.lineTo(dx + (dx < 0 ? 5 : -5), 12); g.fill(); }
        g.save(); g.translate(0, -34); barrel(34, 3.6, '#4a6a9a'); g.fillStyle = '#10162a'; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.fillStyle = '#9be7ff'; g.beginPath(); g.arc(-1.5, -1.5, 2, 0, TAU); g.fill(); g.restore(); break; }
      case 'fan': metal(-4, -22, 8, 36, '#9cc8e8'); metal(-9, 6, 18, 6, '#7a9ab8'); g.save(); g.translate(0, -26); g.rotate(tw.ang);
        for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); const bg = g.createLinearGradient(-6, 0, 6, 0); bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#9cc4e4'); g.fillStyle = bg; g.beginPath(); g.moveTo(0, -2); g.quadraticCurveTo(8, -9, 4, -26); g.quadraticCurveTo(-7, -20, -5, -6); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,50,100,.7)'; g.lineWidth = 1; g.stroke(); }
        g.fillStyle = '#4a6a9a'; g.beginPath(); g.arc(0, 0, 4.5, 0, TAU); g.fill(); g.fillStyle = '#e6f6ff'; g.beginPath(); g.arc(-1, -1, 1.6, 0, TAU); g.fill(); g.restore(); break;
      case 'cannon': { const wg = g.createRadialGradient(-5, -6, 2, 0, 0, 19); wg.addColorStop(0, '#c4885a'); wg.addColorStop(0.6, '#7a4a2a'); wg.addColorStop(1, '#3a2010'); g.fillStyle = wg; g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.fill(); g.strokeStyle = '#2a1608'; g.lineWidth = 1.6; g.stroke();
        g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1; for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(0, 0, 19, -0.5 + i * 0.1, 0.5 + i * 0.1); g.stroke(); } g.strokeStyle = '#9a9a9a'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.stroke();
        barrel(32, 7, '#4a4f66'); g.fillStyle = '#f4f9ff'; g.beginPath(); g.arc(0, -4, 8, 0, TAU); g.fill(); g.fillStyle = 'rgba(80,110,180,.35)'; g.beginPath(); g.arc(1.5, -2, 6, 0, Math.PI); g.fill(); g.fillStyle = '#ff7a2a'; g.fillRect(-1.5, -14, 3, 6); break; }
      case 'lasso': drawStarPost(g, '#ff6f8f'); g.fillStyle = '#ff6f8f'; g.beginPath(); g.arc(12, -34, 5, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(12, -34, 8, 0, TAU); g.stroke(); g.save(); g.rotate(tw.ang); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(18, 0, 10, 5, 0, 0, TAU); g.stroke(); g.restore(); break;
      case 'bells': for (const sx of [-1, 1]) metal(sx * 18 - 2, -32, 4, 46, '#8a5a2a'); metal(-20, -34, 40, 6, '#a8703a');
        { const sw = Math.sin(t * 4) * 0.25; g.save(); g.translate(0, -28); g.rotate(sw); const bgd = g.createLinearGradient(-14, 0, 14, 0); bgd.addColorStop(0, '#fff3b0'); bgd.addColorStop(0.5, pal.gold); bgd.addColorStop(1, '#a8741a'); g.fillStyle = bgd; g.beginPath(); g.moveTo(-5, 0); g.quadraticCurveTo(-16, 8, -15, 30); g.lineTo(15, 30); g.quadraticCurveTo(16, 8, 5, 0); g.closePath(); g.fill(); g.strokeStyle = '#6a4a0a'; g.lineWidth = 1.4; g.stroke(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-7, 12, 2.4, 8, 0.1, 0, TAU); g.fill(); g.fillStyle = '#4a2f0a'; g.beginPath(); g.arc(0, 32, 4, 0, TAU); g.fill(); g.fillStyle = pal.red; g.fillRect(-14, 28, 28, 3); g.restore(); }
        break;
      case 'barracks': { const hg = g.createLinearGradient(-20, 0, 20, 0); hg.addColorStop(0, '#e0a064'); hg.addColorStop(1, '#8a5530'); g.fillStyle = hg; g.fillRect(-20, -14, 40, 30); g.strokeStyle = 'rgba(70,35,15,.5)'; g.lineWidth = 1; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-20, -8 + i * 6); g.lineTo(20, -8 + i * 6); g.stroke(); }
        const rg = g.createLinearGradient(0, -36, 0, -12); rg.addColorStop(0, '#fff'); rg.addColorStop(1, '#bcd0ee'); g.fillStyle = rg; g.beginPath(); g.moveTo(-26, -11); g.lineTo(0, -36); g.lineTo(26, -11); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,40,90,.6)'; g.lineWidth = 1.2; g.stroke();
        g.fillStyle = '#4a2410'; g.fillRect(-5, 2, 10, 14); g.fillStyle = pal.gold; g.fillRect(2, 9, 2, 2); for (const sx of [-1, 1]) { g.fillStyle = '#ffe49a'; g.fillRect(sx * 12 - 3.5, -6, 7, 7); g.strokeStyle = '#4a2410'; g.strokeRect(sx * 12 - 3.5, -6, 7, 7); g.beginPath(); g.moveTo(sx * 12, -6); g.lineTo(sx * 12, 1); g.moveTo(sx * 12 - 3.5, -2.5); g.lineTo(sx * 12 + 3.5, -2.5); g.stroke(); }
        g.fillStyle = '#7a8296'; g.fillRect(-1, -48, 2, 14); g.fillStyle = pal.red; g.beginPath(); g.moveTo(1, -48); g.lineTo(11, -45 + Math.sin(t * 5) * 1.5); g.lineTo(1, -41); g.fill(); break; }
      case 'beacon': metal(-4, -20, 8, 34, '#7a8296'); metal(-8, 8, 16, 5, '#6a7286'); g.fillStyle = '#4a5268'; g.beginPath(); g.moveTo(-9, -20); g.lineTo(9, -20); g.lineTo(5, -26); g.lineTo(-5, -26); g.fill();
        { const gl = g.createRadialGradient(0, -34, 2, 0, -34, 34); gl.addColorStop(0, 'rgba(255,243,168,.6)'); gl.addColorStop(1, 'rgba(255,243,168,0)'); g.fillStyle = gl; g.fillRect(-34, -68, 68, 68); }
        g.shadowColor = '#fff3a8'; g.shadowBlur = 18; drawStar(g, 0, -34, 14, '#fff3a8', t * 2); g.shadowBlur = 0; break;
    }
    for (let i = 0; i < tw.lvl; i++) { g.fillStyle = tw.br === 'A' ? pal.gold : pal.pink; g.beginPath(); g.arc(-12 + i * 12, 22, 4, 0, TAU); g.fill(); }
    if (tw.buff > 0) { g.strokeStyle = '#fff3a8'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 28, 0, TAU); g.stroke(); }
    g.restore();
  }
  drawEnemy(g: CanvasRenderingContext2D, en: En, t: number) {
    const df = EDEF[en.t]; g.save(); g.translate(en.x, en.y);
    if (en.t !== 'flyer') { g.fillStyle = 'rgba(10,20,60,.25)'; g.beginPath(); g.ellipse(0, en.r * 0.8, en.r, en.r * 0.35, 0, 0, TAU); g.fill(); }
    if (en.flash > 0) g.filter = 'brightness(2)';
    const bob = Math.sin(t * 8 + en.id) * 2;
    if (en.t === 'flyer') { const f = Math.sin(t * 20) * 6; wing(g, -en.r * 0.7, bob, en.r * 2.6, f, -1, '#9a6ad0'); wing(g, en.r * 0.7, bob, en.r * 2.6, f, 1, '#9a6ad0'); }
    blob(g, 0, bob, en.r, en.r, df.col);
    // toy-soldier details: stitched seam, little feet, horns, glowing eyes and a fanged grin
    g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(-en.r * 0.9, bob + en.r * 0.3); g.quadraticCurveTo(0, bob + en.r * 0.55, en.r * 0.9, bob + en.r * 0.3); g.stroke(); g.setLineDash([]);
    if (en.t !== 'flyer') { const st = Math.sin(t * 8 + en.id) * 2; g.fillStyle = '#2a1a30'; g.beginPath(); g.ellipse(-en.r * 0.4 + st, bob + en.r * 0.95, en.r * 0.28, en.r * 0.16, 0, 0, TAU); g.ellipse(en.r * 0.4 - st, bob + en.r * 0.95, en.r * 0.28, en.r * 0.16, 0, 0, TAU); g.fill(); }
    horn(g, -en.r * 0.55, bob - en.r * 0.65, en.r * 0.8, en.r * 0.22, -en.r * 0.15, '#f0d8c0'); horn(g, en.r * 0.55, bob - en.r * 0.65, en.r * 0.8, en.r * 0.22, en.r * 0.15, '#f0d8c0');
    eyes(g, 0, bob - en.r * 0.12, en.r * 0.36, en.r * 0.2, 0.3, true, '#c82a3a'); fangs(g, 0, bob + en.r * 0.4, en.r * 0.34, 4);
    if (en.t === 'tank') { g.strokeStyle = '#a8b4d0'; g.lineWidth = 4; g.beginPath(); g.arc(0, bob, en.r + 3, -0.8, 0.8); g.stroke(); }
    if (en.t === 'healer') { g.fillStyle = '#fff'; g.fillRect(-2, -en.r - 10, 4, 12); g.fillRect(-6, -en.r - 6, 12, 4); }
    if (en.t === 'boss') { g.fillStyle = pal.gold; g.beginPath(); g.moveTo(-18, -en.r - 2); g.lineTo(-18, -en.r - 18); g.lineTo(-8, -en.r - 8); g.lineTo(0, -en.r - 22); g.lineTo(8, -en.r - 8); g.lineTo(18, -en.r - 18); g.lineTo(18, -en.r - 2); g.fill(); }
    g.filter = 'none';
    if (en.stun > 0) { g.fillStyle = pal.gold; g.font = '14px system-ui'; g.textAlign = 'center'; g.fillText('✦ ✦', 0, -en.r - 8); }
    if (en.slow > 0) { g.strokeStyle = '#a8e6ff'; g.lineWidth = 2; g.beginPath(); g.arc(0, bob, en.r + 4, 0, TAU); g.stroke(); }
    if (en.hp < en.max) bar(g, -16, -en.r - 14, 32, 5, en.hp / en.max, pal.bad);
    g.restore();
  }
  drawHud(g: CanvasRenderingContext2D) {
    const e = this.e;
    hudStrip(g, 0, OY);
    text(g, `♥ ${this.lives}/${this.maxLives}`, 24, 40, 26, this.lives < this.maxLives * 0.3 ? pal.bad : '#fff', 'left', true);
    text(g, `◉ ${this.gold}`, 190, 40, 26, pal.gold, 'left', true);
    text(g, this.endless ? `Wave ${Math.max(1, this.wave)} (endless)` : `Wave ${Math.max(1, this.wave)}/${this.waves}`, 400, 40, 24, '#fff', 'left', true);
    text(g, this.map.name, W - 20, 26, 18, pal.ice, 'right', true);
    if (this.phase === 'prep') { text(g, `Next wave in ${Math.ceil(this.timer)}s (Space: call early for bonus) · T auto ${this.auto ? 'ON' : 'off'}`, W - 20, 50, 15, pal.gold, 'right'); const cnt: Record<string, number> = {}; for (const q of this.ensurePending()) cnt[q.type] = (cnt[q.type] ?? 0) + 1; text(g, 'Next: ' + Object.entries(cnt).map(([k, v]) => `${v} ${EDEF[k as ET].name}`).join(' · '), 400, 56, 12, pal.ice, 'left'); }
    else if (this.phase === 'spawn') { bar(g, 400, 50, 220, 6, 1 - this.queue.length / Math.max(1, this.qTotal), pal.bad); }
    if (this.phase === 'spawn') text(g, `Gremlins incoming… ${this.queue.length} left`, W - 20, 50, 16, pal.bad, 'right');
    else if (this.phase === 'clear') text(g, 'Clear the road!', W - 20, 50, 16, pal.good, 'right');
    // bottom bar
    const by = OY + ROWS * CS; hudStrip(g, by, H - by, false);
    TOWERS.forEach((t, i) => { const ok = this.unlockedT(t); this.ui.button(g, e, 't:' + t.id, 8 + i * 99, by + 6, 95, 68, `${i + 1} ${t.name.split(' ').pop()}`, { enabled: ok && this.gold >= t.cost || this.place === t.id, color: this.place === t.id ? '#1f9a6a' : '#2d4aa8', size: 13, sub: ok ? `${t.cost} ◉` : 'locked' }); });
    ['Blizzard (Q)', 'Barrage (R)', 'Cocoa (E)'].forEach((n, i) => { const cd = this.hero.cds[i]; this.ui.button(g, e, 'ab:' + i, 812 + i * 100, by + 6, 96, 68, n, { enabled: cd <= 0, size: 13, color: '#7a3a9a', sub: cd > 0 ? `${Math.ceil(cd)}s` : 'ready' }); });
    this.ui.button(g, e, 'next', 1116, by + 6, 150, 32, this.phase === 'prep' ? 'Next wave ▶' : 'Wave running', { enabled: this.phase === 'prep', size: 15, color: '#1f9a6a' });
    this.ui.button(g, e, 'speed', 1116, by + 44, 150, 30, `Speed ${this.speed}x`, { size: 14, color: '#3a3f7a' });
    if (this.sel) this.drawPanel(g, this.sel);
    if (this.place) { const d = TOWERS.find((x) => x.id === this.place)!; panel(g, 10, OY + 8, 380, 56, 0.85); text(g, `${d.name}: ${d.desc}`, 22, OY + 32, 15, '#fff', 'left', true); text(g, `range ${d.range} · cost ${d.cost} · right-click to cancel`, 22, OY + 52, 13, pal.ice); }
    if (this.msgT > 0) text(g, this.msg, W / 2, 130, 32, '#fff', 'center', true, true);
    if (this.hintT > 0 && this.hint) { panel(g, W / 2 - 420, OY + 8, 840, 50, 0.85); wrap(g, this.hint, W / 2 - 400, OY + 30, 800, 18, 15, '#fff'); }
    if (this.bossAlive) { const b = this.ens.find((x) => x.t === 'boss'); if (b) { text(g, 'Mega Gremlin', W / 2, OY + 86, 18, '#fff', 'center', true, true); bar(g, W / 2 - 200, OY + 94, 400, 12, b.hp / b.max, pal.bad); } }
  }
  drawPanel(g: CanvasRenderingContext2D, tw: Tw) {
    const px = clamp(tw.x + 40, 10, W - 310), py = clamp(tw.y - 80, OY + 10, OY + ROWS * CS - 190); panel(g, px, py, 300, 180, 0.92);
    text(g, `${tw.def.name.split(' ').slice(-1)[0]} ${tw.lvl ? `Lv.${tw.lvl + 1} (${tw.br})` : ''}`, px + 12, py + 22, 15, pal.gold, 'left', true);
    const s = this.stat(tw); text(g, `dmg ${s.dmg.toFixed(0)} · range ${s.range.toFixed(0)} · ${tw.def.id === 'fan' ? 'aura' : 'dps ' + (s.dmg / s.rate).toFixed(0)} (U upgrade, X sell)`, px + 12, py + 46, 13, '#fff');
    const next = (br: 'A' | 'B') => tw.def[br][tw.lvl];
    const ok = (br: 'A' | 'B') => (tw.br === null || tw.br === br) && !!next(br) && this.gold >= next(br).cost;
    (['A', 'B'] as const).forEach((br, i) => { const m = next(br); const show = tw.br === null || tw.br === br; if (show) this.ui.button(g, this.e, 'up' + br, px + 10 + (tw.br ? 0 : i * 140), py + 58, tw.br ? 280 : 136, 50, m ? m.n : 'Max level', { enabled: ok(br), size: 13, sub: m ? `${m.cost} ◉` : undefined }); });
    this.ui.button(g, this.e, 'mode', px + 190, py + 4, 104, 26, ['First', 'Last', 'Strong', 'Close'][tw.mode], { size: 13, color: '#3a3f7a' });
    this.ui.button(g, this.e, 'sell', px + 10, py + 118, 280, 40, `Sell (+${Math.round(tw.spent * this.sellMul)} ◉)`, { size: 15, color: '#8a2a3a' });
  }
}
function drawStarPost(g: CanvasRenderingContext2D, col: string) { g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 14); g.lineTo(0, -28); g.arc(10, -28, 10, Math.PI, 0.2 * Math.PI); g.stroke(); g.strokeStyle = col; g.setLineDash([6, 8]); g.stroke(); g.setLineDash([]); }

const def: GameDef = {
  id: 'defense', title: 'Elf Defense', tagline: 'Hold the toy workshop against the gremlin horde.', color: '#4a2a7a', theme: 'defense',
  story: [
    'Deep beneath the toy workshop, the Gremlin King has woken from his long nap, and he is cranky. His horde is marching on the workshop gates.',
    'The elves are busy wrapping presents, so the defense falls to one brave snowman and a very good supply of snow, cocoa and cookies.',
    'Build towers, train gingerbread guards, and command your hero. Thirty waves stand between the gremlins and Christmas morning.',
  ],
  ending: [
    'The Mega Gremlin tumbles into the snow on the final wave, and the horde scatters into the dark.',
    'In the quiet that follows, the elves finish the last present and tie the last bow. The workshop lights glow golden.',
    'The Gremlin King leaves a note: "Sorry. I only wanted to be invited." You send him a gift and a mug of cocoa. Merry Christmas!',
  ],
  controls: ['Click tower button (or 1-8), then click a tile', 'Click a tower to upgrade or sell', 'Right-click: move hero', 'Q / R / E: hero abilities', 'Space: next wave · K/Shift: 2x speed', 'Esc / P: pause'],
  campaignLevels: 5, bonusLevels: 1,
  levelName: (i) => NAMES[i],
  goal: (i) => (i < 5 ? 'Build towers beside the road. Stop gremlins reaching the Workshop.' : 'Survive as many waves as you can.'),
  levelIntro: (i) => (i < 5 ? MAPS[i].blurb + ' Survive six waves.' : 'Endless mode. Gremlins keep coming and keep growing. How many waves can you survive?'),
  levelMinutes: (i) => (i < 5 ? 9.5 : 10),
  shop, createLevel: (c) => new Run(c),
  emblem(g, x, y, t) { drawTree(g, x - 160, y + 120, 2.2, true, true, t); drawSnowman(g, x, y + 100, 2.6, { hat: 'crown', hatColor: pal.gold, scarf: pal.red, mood: 'grin', armAngle: 1.2 + Math.sin(t * 3) * 0.3 }); drawTree(g, x + 170, y + 120, 2.0, true, true, t); },
};
export default def;
void rand;
