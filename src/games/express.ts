import { GameDef, LevelRun, LevelCtx, ShopItem } from '../engine/shell';
import { W, H, TAU, clamp, mulberry32, rr, ri, pick, Rng, dist } from '../engine/util';
import { pal, drawSnowman, drawGift, drawStar, sky, drawTree, drawCandyCane, SnowmanLook, blob, eyes, horn, wing, fangs } from '../engine/gfx';
import { text, panel, bar, hudStrip } from '../engine/ui';
import type { Engine } from '../engine/engine';

const TS = 48, ROWS = 15, LPW = 5; // levels per world: 4 regular levels, then the boss
const T = { E: 0, SNOW: 1, ICE: 2, CRUMB: 3, BOUNCE: 4, CR: 5, CL: 6, SPIKE: 7, BLOCK: 8 };
const solid = (t: number) => t === 1 || t === 2 || t === 3 || t === 4 || t === 5 || t === 6 || t === 8;
interface WorldDef { name: string; top: string; body: string; sky: [string, string]; blurb: string; boss: string; accent: string }
const WORLDS: WorldDef[] = [
  { name: 'Ice Caves', top: '#eaf6ff', body: '#4f6fae', sky: ['#0a1330', '#24407c'], accent: '#a8e6ff', boss: 'Frostclaw the Yeti', blurb: 'Slippery floors and falling icicles. Keep your footing and watch the ceiling.' },
  { name: 'Candy Forest', top: '#ffe3ee', body: '#b8457a', sky: ['#2a1038', '#8a3a7a'], accent: '#ff8fb8', boss: 'Gingerbrute', blurb: 'Bouncy candy drums and flying sugar-bats. Bounce high for bonus gifts.' },
  { name: 'Clockwork Workshop', top: '#dfe4ee', body: '#555c78', sky: ['#14161f', '#3a3f58'], accent: '#ffd36b', boss: 'The Nutcracker Mk. II', blurb: 'Conveyor belts, spinning saws and crumbling gear-platforms.' },
  { name: 'Aurora Peaks', top: '#f0fbff', body: '#2b6f9c', sky: ['#04102a', '#1b5a7a'], accent: '#3be3c5', boss: 'The Aurora Wisp', blurb: 'Fierce winds and endless gaps. Hold jump to glide on your scarf.' },
  { name: 'Frozen Lake', top: '#d8f2ff', body: '#2a5f8a', sky: ['#081a33', '#3a6a98'], accent: '#8fd3ff', boss: 'The Lake Leviathan', blurb: 'Thin ice cracks underfoot and everything is slick. Never stop moving.' },
  { name: 'North Pole Village', top: '#ffffff', body: '#7a4e3a', sky: ['#0c1030', '#4a3a78'], accent: '#ffd36b', boss: 'The Grumpus', blurb: 'The final stretch: every danger at once, and Santa waits at the end.' },
];
function shade(hex: string, f: number) { const n = parseInt(hex.slice(1), 16); const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`; }
const lvName = (i: number) => { const w = Math.floor(i / LPW), l = i % LPW; return l === LPW - 1 ? `${WORLDS[w].name}: ${WORLDS[w].boss}` : `${WORLDS[w].name} ${w + 1}-${l + 1}`; };

interface Gift { x: number; y: number; got: boolean }
interface Enemy { x: number; y: number; w: number; h: number; vx: number; type: 'walk' | 'fly' | 'saw'; ox: number; oy: number; range: number; alive: boolean; t: number }
interface Plat { x: number; y: number; w: number; ax: number; ay: number; bx: number; by: number; t: number; sp: number; dx: number; dy: number }
interface Icicle { x: number; y: number; fall: boolean; vy: number; alive: boolean; y0: number }
interface Wind { x: number; y: number; w: number; h: number; fx: number; fy: number }
interface Check { x: number; y: number; on: boolean }
interface Sign { x: number; text: string }
interface Proj { x: number; y: number; vx: number; vy: number; r: number; grav: number; life: number; kind: 'bomb' | 'wave' | 'saw' | 'spike' }
interface Map { cols: number; grid: Uint8Array; gifts: Gift[]; enemies: Enemy[]; plats: Plat[]; icicles: Icicle[]; winds: Wind[]; checks: Check[]; signs: Sign[]; goalX: number; goalY: number; start: { x: number; y: number }; boss?: boolean }

export function generate(world: number, lv: number, seed: number, diffMul: number): Map {
  const r = mulberry32(seed * 31 + world * 7 + lv), d = clamp((world * LPW + lv) / (6 * LPW - 1), 0, 1), dd = clamp(d * diffMul, 0, 1.2);
  const cap = 150 + Math.floor(d * 80);
  const cols: number[][] = []; // each col: top row, tile type of the top (rows below are snow/body)
  const m: Map = { cols: 0, grid: new Uint8Array(0), gifts: [], enemies: [], plats: [], icicles: [], winds: [], checks: [], signs: [], goalX: 0, goalY: 0, start: { x: 3 * TS, y: 9 * TS } };
  const extra: [number, number, number][] = []; // x,y,tile overrides
  let gy = 11;
  const ground = (n: number, tile = T.SNOW) => { for (let i = 0; i < n; i++) cols.push([gy, tile]); };
  const hole = (n: number) => { for (let i = 0; i < n; i++) cols.push([99, 0]); };
  const X = () => cols.length;
  const setTile = (cx: number, cy: number, t: number) => extra.push([cx, cy, t]);
  const gifts = (x: number, y: number, n: number, arc = 0) => { for (let i = 0; i < n; i++) m.gifts.push({ x: (x + i) * TS + TS / 2, y: y * TS + TS / 2 - Math.sin((i / Math.max(1, n - 1)) * Math.PI) * arc * TS, got: false }); };
  const fl = world === 4 ? T.ICE : T.SNOW;
  const hasIce = world === 0 || world === 4;
  const walkers = (x0: number, n: number) => { for (let i = 0; i < n; i++) m.enemies.push({ x: (x0 + 1 + i * 3) * TS, y: (gy - 1) * TS + 4, w: 34, h: 40, vx: (r() < 0.5 ? -1 : 1) * (50 + dd * 40), type: 'walk', ox: 0, oy: 0, range: 0, alive: true, t: 0 }); };
  // ---- chunks
  const chunks: Record<string, () => void> = {
    flat: () => { const n = ri(r, 4, 8), x = X(); ground(n, hasIce && r() < 0.6 ? T.ICE : fl); gifts(x + 1, gy - 1, n - 2, r() < 0.5 ? 1 : 0); },
    step: () => { const dir = r() < 0.5 ? -1 : 1, h = ri(r, 1, 2); if (gy + dir * h < 8 || gy + dir * h > 12) { gy -= dir * h; } else gy += dir * h; ground(ri(r, 3, 5), fl); gifts(X() - 3, gy - 1, 3); },
    gap: () => { const n = ri(r, 2, 3 + Math.floor(dd * 3)), x = X(); hole(n); gifts(x, gy - 2, n, 1.5); ground(3, fl); },
    platGap: () => { const n = ri(r, 6, 9), x = X(); hole(n); for (let i = 0; i < Math.floor(n / 3); i++) { const px = x + 1 + i * 3, py = gy - 2 - (i % 2); for (let k = 0; k < 2; k++) setTile(px + k, py, T.SNOW); gifts(px, py - 1, 2); } ground(3, fl); },
    spikes: () => { const x = X(), n = ri(r, 8, 11); ground(n, fl); const s = ri(r, 2, 2 + Math.floor(dd * 2)); const sx = x + 3 + ri(r, 0, 2); for (let i = 0; i < s; i++) setTile(sx + i, gy - 1, T.SPIKE); gifts(sx - 1, gy - 2, s + 2, 2); },
    enemies: () => { const x = X(), n = ri(r, 9, 13); ground(n, fl); walkers(x, 1 + Math.floor(dd * 2.5) + (r() < 0.3 ? 1 : 0)); gifts(x + 2, gy - 3, 5, 0); },
    tunnel: () => { const x = X(), n = ri(r, 7, 10); ground(n, fl); for (let i = 2; i < n - 1; i++) for (let y = 0; y <= gy - 2; y++) setTile(x + i, y, T.BLOCK); gifts(x + 2, gy - 1, n - 4); },
    icicles: () => { const x = X(), n = ri(r, 9, 12); ground(n, fl); for (let i = 2; i < n - 1; i += ri(r, 2, 3)) { m.icicles.push({ x: (x + i) * TS + TS / 2, y: (gy - 5) * TS, y0: (gy - 5) * TS, fall: false, vy: 0, alive: true }); for (let k = 0; k < 2; k++) setTile(x + i, gy - 6 - k, T.BLOCK); } gifts(x + 1, gy - 1, n - 2); },
    mover: () => { const n = ri(r, 8, 11), x = X(); hole(n); m.plats.push({ x: (x + 1) * TS, y: (gy - 1) * TS, w: 3 * TS, ax: (x + 1) * TS, ay: (gy - 1) * TS, bx: (x + n - 3) * TS, by: (gy - 1) * TS, t: 0, sp: 70 + dd * 40, dx: 0, dy: 0 }); gifts(x + 2, gy - 3, n - 4, 1); ground(3, fl); },
    bounce: () => { const x = X(); ground(8, fl); setTile(x + 3, gy - 1, T.BOUNCE); for (let i = 0; i < 4; i++) setTile(x + 3 + i, gy - 8, T.SNOW); gifts(x + 3, gy - 10, 4, 0); gifts(x + 3, gy - 5, 3, 1); },
    bigBounce: () => { const n = 8, x = X(); ground(2, fl); hole(n); ground(1, fl); setTile(x + 1, gy - 1, T.BOUNCE); for (let i = 0; i < 3; i++) setTile(x + n + 2 + i, gy - 5, T.SNOW); ground(5, fl); gifts(x + 2, gy - 6, 6, 3); },
    conveyor: () => { const x = X(), n = ri(r, 9, 12), left = r() < 0.5; ground(n, fl); for (let i = 1; i < n - 1; i++) setTile(x + i, gy, left ? T.CL : T.CR); if (r() < 0.6) setTile(x + n - 2, gy - 1, T.SPIKE); gifts(x + 2, gy - 2, n - 4, 1); },
    crumble: () => { const n = ri(r, 7, 11), x = X(); hole(n); for (let i = 0; i < n; i++) setTile(x + i, gy, T.CRUMB); gifts(x + 1, gy - 2, n - 2, 0.5); ground(3, fl); },
    wind: () => { const n = ri(r, 9, 13), x = X(); hole(n); m.winds.push({ x: x * TS, y: (gy - 7) * TS, w: n * TS, h: 12 * TS, fx: 0, fy: -2300 }); for (let i = 0; i < 2; i++) setTile(x + 2 + i * 4, gy - 3 - i, T.SNOW); gifts(x + 1, gy - 6, n - 2, 2); ground(3, fl); },
    saw: () => { const x = X(), n = ri(r, 9, 12); ground(n, fl); m.enemies.push({ x: (x + 3) * TS, y: (gy - 1) * TS + 8, w: 40, h: 40, vx: 90 + dd * 60, type: 'saw', ox: (x + 3) * TS, oy: 0, range: (n - 6) * TS, alive: true, t: 0 }); gifts(x + 2, gy - 3, 5, 0); },
    flyers: () => { const x = X(), n = ri(r, 9, 12); ground(n, fl); for (let i = 0; i < 2 + Math.floor(dd * 2); i++) m.enemies.push({ x: (x + 2 + i * 3) * TS, y: (gy - 4) * TS, w: 34, h: 28, vx: 0, type: 'fly', ox: (x + 2 + i * 3) * TS, oy: (gy - 4) * TS, range: 70, alive: true, t: rr(r, 0, 6) }); gifts(x + 1, gy - 1, n - 2); },
    lift: () => { const x = X(); ground(3, fl); const up = r() < 0.5; hole(6); m.plats.push({ x: (x + 4) * TS, y: (gy - 1) * TS, w: 3 * TS, ax: (x + 4) * TS, ay: (gy + 1) * TS, bx: (x + 4) * TS, by: (gy - 6) * TS, t: up ? 0 : 1, sp: 60, dx: 0, dy: 0 }); gifts(x + 4, gy - 8, 3); gy -= 0; ground(3, fl); },
  };
  const table: Record<number, string[]> = {
    0: ['flat', 'step', 'gap', 'enemies', 'spikes', 'icicles', 'tunnel', 'platGap'],
    1: ['flat', 'step', 'gap', 'enemies', 'bounce', 'bigBounce', 'flyers', 'mover', 'spikes'],
    2: ['flat', 'step', 'conveyor', 'saw', 'crumble', 'tunnel', 'spikes', 'enemies', 'gap'],
    3: ['flat', 'gap', 'wind', 'wind', 'platGap', 'lift', 'flyers', 'mover', 'step'],
    4: ['flat', 'crumble', 'crumble', 'gap', 'platGap', 'enemies', 'spikes', 'mover', 'flyers'],
    5: ['flat', 'step', 'gap', 'enemies', 'spikes', 'icicles', 'tunnel', 'platGap', 'bounce', 'conveyor', 'saw', 'crumble', 'wind', 'flyers', 'mover', 'lift'],
  };
  // intro
  ground(10, fl);
  const signAt = (x: number, t: string) => m.signs.push({ x: x * TS, text: t });
  const first = lv === 0;
  if (world === 0 && lv === 0) { signAt(2, 'Arrows / WASD to run. Space to jump (hold for higher).'); }
  if (world === 0 && lv === 1) signAt(2, 'Jump again in mid-air for a double jump!');
  if (world === 0 && lv === 2) signAt(2, 'Hold jump while falling to glide on your scarf.');
  if (world === 0 && lv === 3) signAt(2, 'Press Down while running to slide under low tunnels.');
  if (world === 0 && lv === 2) signAt(30, 'Land on gremlins from above to stomp them!');
  if (first && world > 0) signAt(2, WORLDS[world].blurb);
  let sinceCheck = 0, chunksN = 0;
  const pool = table[world];
  while (X() < cap) {
    const pickC = (world === 0 && lv < 2 && chunksN < 6) ? pick(r, ['flat', 'gap', 'step']) : (world === 0 && lv === 3 && chunksN === 1) ? 'tunnel' : (world === 0 && lv === 2 && chunksN === 1) ? 'enemies' : pick(r, pool);
    const x0 = X(); chunks[pickC](); chunksN++;
    if (r() < 0.5 || X() - x0 < 5) ground(2, fl);
    sinceCheck += X() - x0;
    if (sinceCheck > 38 && X() < cap - 12) { ground(4, fl); m.checks.push({ x: (X() - 3) * TS, y: (gy - 1) * TS, on: false }); sinceCheck = 0; }
  }
  ground(6, fl); m.goalX = (X() - 3) * TS; m.goalY = (gy - 3) * TS; ground(5, fl);
  m.cols = X(); m.grid = new Uint8Array(m.cols * ROWS);
  for (let x = 0; x < m.cols; x++) { const [top, tile] = cols[x]; if (top >= ROWS) continue; for (let y = top; y < ROWS; y++) m.grid[y * m.cols + x] = y === top ? tile : T.SNOW; }
  for (const [x, y, t] of extra) if (x >= 0 && x < m.cols && y >= 0 && y < ROWS) m.grid[y * m.cols + x] = t;
  // safe start
  m.start = { x: 3 * TS, y: 9 * TS };
  return m;
}

function bossMap(): Map {
  const cols = 30, grid = new Uint8Array(cols * ROWS);
  for (let x = 0; x < cols; x++) for (let y = 12; y < ROWS; y++) grid[y * cols + x] = y === 12 ? T.SNOW : T.SNOW;
  for (let y = 0; y < ROWS; y++) { grid[y * cols] = T.BLOCK; grid[y * cols + cols - 1] = T.BLOCK; }
  for (let x = 6; x < 9; x++) grid[9 * cols + x] = T.SNOW; for (let x = 21; x < 24; x++) grid[9 * cols + x] = T.SNOW;
  return { cols, grid, gifts: [], enemies: [], plats: [], icicles: [], winds: [], checks: [], signs: [], goalX: 0, goalY: 0, start: { x: 3 * TS, y: 10 * TS }, boss: true };
}

interface Boss { x: number; y: number; w: number; h: number; hp: number; max: number; state: string; t: number; vx: number; vy: number; dir: number; inv: number; combo: number; act: number }

class Run implements LevelRun {
  state: 'playing' | 'won' | 'lost' = 'playing'; coins = 0; stars = 0; summary: string[] = [];
  e: Engine; c: LevelCtx; m: Map; world: number; lv: number;
  p = { x: 0, y: 0, vx: 0, vy: 0, w: 30, h: 56, ground: false, coyote: 0, buf: 0, dj: true, glide: 0, slide: 0, face: 1, dead: 0, sq: 1, onPlat: -1, wasGround: false };
  cam = 0; time = 0; deaths = 0; got = 0; check = 0; spawn = { x: 0, y: 0 }; crumb = new Map<number, number>(); crumbGone: { i: number; t: number }[] = [];
  boss: Boss | null = null; projs: Proj[] = []; bossHeld = 0; won = 0; par: number; ph = 0; hat: SnowmanLook['hat'] = 'beanie'; glideMax: number; jumpMul: number; spdMul: number; magnet: number; coyoteMax: number; hint = ''; hintT = 0; stompCombo = 0; invT = 0; peakVy = 0; saws: number[] = []; flash = 0; trailT = 0; bgT = 0;
  constructor(c: LevelCtx) {
    this.c = c; this.e = c.engine; this.world = Math.floor(c.level / LPW); this.lv = c.level % LPW;
    this.m = this.lv === LPW - 1 ? bossMap() : generate(this.world, this.lv, c.seed, [0.75, 1, 1.15][c.diff]);
    const o = c.profile.owned; this.glideMax = 1.2 + (o.glide ?? 0) * 0.5; this.jumpMul = 1 + (o.jump ?? 0) * 0.05; this.spdMul = 1 + (o.speed ?? 0) * 0.05; this.magnet = 40 + (o.magnet ?? 0) * 40; this.coyoteMax = 0.1 + (o.coyote ?? 0) * 0.06;
    for (const h of ['crown', 'wizard', 'antlers', 'santa', 'beanie'] as const) if (o['hat_' + h]) { this.hat = h as SnowmanLook['hat']; break; }
    this.spawn = { ...this.m.start }; this.p.x = this.spawn.x; this.p.y = this.spawn.y; this.p.glide = this.glideMax;
    this.par = this.m.boss ? 150 : this.m.cols * TS / 165 + 15;
    if (this.lv === LPW - 1) this.boss = { x: 22 * TS, y: 12 * TS - 110, w: 90, h: 110, hp: 3 + (this.world >= 5 ? 2 : this.world >= 3 ? 1 : 0), max: 0, state: 'idle', t: 1.2, vx: 0, vy: 0, dir: -1, inv: 0, combo: 0, act: 0 };
    if (this.boss) { this.boss.max = this.boss.hp; this.hint = 'Stomp the boss on the head while it is dazed! Dodge everything else.'; this.hintT = 6; }
    this.e.music('express', 0.45 + this.world * 0.08);
  }
  total() { return this.m.gifts.length; }
  pauseLines() { return [this.boss ? 'Boss: stomp it while it is dazed' : `Par time ${Math.round(this.par)}s · gifts ${this.got}/${this.total()}`]; }
  tile(tx: number, ty: number) { if (ty < 0) return tx < 0 || tx >= this.m.cols ? T.BLOCK : 0; if (ty >= ROWS) return 0; if (tx < 0 || tx >= this.m.cols) return this.m.boss ? T.BLOCK : tx < 0 ? T.BLOCK : 0; return this.m.grid[ty * this.m.cols + tx]; }
  setTile(tx: number, ty: number, t: number) { if (tx >= 0 && tx < this.m.cols && ty >= 0 && ty < ROWS) this.m.grid[ty * this.m.cols + tx] = t; }

  die(force = false) {
    if (this.p.dead > 0 || this.state !== 'playing' || (this.invT > 0 && !force)) return;
    this.p.dead = 0.8; this.deaths++; this.e.audio.sfx('hurt'); this.e.shake(10); this.e.hitstop(0.06);
    this.e.fx.burst(this.p.x, this.p.y - 20, 30, { color: '#f4f9ff', speed: 330, grav: 500, size: 6 }); this.e.fx.burst(this.p.x, this.p.y - 20, 10, { color: pal.red, speed: 250, grav: 500, size: 4, shape: 'star' });
  }
  respawn() { this.invT = 1.3; this.p.x = this.spawn.x; this.p.y = this.spawn.y; this.p.vx = this.p.vy = 0; this.p.dead = 0; this.p.dj = true; this.p.glide = this.glideMax; this.projs = []; if (this.boss) { this.boss.state = 'idle'; this.boss.t = 1.5; this.boss.x = 22 * TS; this.boss.y = 12 * TS - this.boss.h; } this.cam = this.p.x - 400; }

  update(dt: number) {
    const e = this.e, p = this.p, inp = e.input; this.time += dt; this.bgT += dt; this.hintT -= dt; this.flash = Math.max(0, this.flash - dt);
    if (this.state !== 'playing') return;
    if (this.won > 0) { this.won -= dt; if (this.won <= 0) this.finish(); this.entities(dt); return; }
    if (p.dead > 0) { p.dead -= dt; if (p.dead <= 0) this.respawn(); this.entities(dt); return; }
    const ice = this.tile(Math.floor(p.x / TS), Math.floor((p.y + 2) / TS)) === T.ICE;
    const ax = inp.axisX(); const jumpPressed = inp.pressed('jump') || inp.pressed('up'), jumpHeld = inp.down('jump') || inp.down('up');
    const maxV = 290 * this.spdMul;
    if (p.slide > 0) { p.slide -= dt; p.vx = p.face * 400 * (p.slide > 0.1 ? 1 : 0.7); p.h = 34; if (p.slide <= 0 || !p.ground) { p.slide = 0; } }
    else {
      const wantH = 56; if (p.h !== wantH) { // stand up only if free
        const top = p.y - wantH; if (!this.collides(p.x - p.w / 2, top, p.w, wantH)) p.h = wantH;
      }
      const acc = p.ground ? (ice ? 520 : 2600) : 1700, fr = p.ground ? (ice ? 160 : 2800) : 400;
      if (ax) { p.vx += ax * (Math.sign(p.vx) !== ax && p.vx !== 0 ? acc * 1.4 : acc) * dt; p.vx = clamp(p.vx, -maxV, maxV); p.face = ax; }
      else { const d = fr * dt; p.vx = Math.abs(p.vx) <= d ? 0 : p.vx - Math.sign(p.vx) * d; }
      if (p.ground && inp.down('down') && Math.abs(p.vx) > 90 && p.h === 56) { p.slide = 0.5; p.vx = p.face * 400; e.audio.sfx('land'); e.fx.snowPuff(p.x, p.y, 8); }
    }
    p.coyote = p.ground ? this.coyoteMax : Math.max(0, p.coyote - dt); p.buf = jumpPressed ? 0.13 : Math.max(0, p.buf - dt);
    if (p.buf > 0 && p.coyote > 0) { p.vy = -660 * this.jumpMul; p.coyote = 0; p.buf = 0; p.ground = false; p.slide = 0; p.sq = 1.25; e.audio.sfx('jump'); e.fx.snowPuff(p.x, p.y, 6); }
    else if (jumpPressed && !p.ground && p.dj && p.coyote <= 0) { p.vy = -560 * this.jumpMul; p.dj = false; p.buf = 0; p.sq = 1.2; e.audio.sfx('jump', 1.4); e.fx.burst(p.x, p.y, 10, { color: '#fff', shape: 'star', speed: 150, size: 4, max: 0.4 }); }
    if (!jumpHeld && p.vy < -240) p.vy = -240;
    this.invT = Math.max(0, this.invT - dt);
    p.vy = Math.min(1100, p.vy + 1900 * dt); if (!p.ground && p.vy > 0 && inp.down('down') && p.slide <= 0) p.vy = Math.min(1100, p.vy + 2600 * dt); this.peakVy = p.ground ? 0 : Math.max(this.peakVy, p.vy);
    if (!p.ground && p.vy > 60 && jumpHeld && !p.dj && p.glide > 0) { p.vy = Math.min(p.vy, 115); p.glide -= dt; if (Math.random() < 0.3) e.fx.burst(p.x - p.face * 14, p.y - 40, 1, { color: pal.red, speed: 30, size: 3, max: 0.4 }); }
    // wind
    for (const w of this.m.winds) if (p.x > w.x && p.x < w.x + w.w && p.y > w.y && p.y < w.y + w.h) { p.vy += w.fy * dt * (jumpHeld ? 1 : 0.7); p.vx += w.fx * dt; if (p.vy < -420) p.vy = -420; }
    // conveyor
    let carry = 0; if (p.ground) { const t = this.tile(Math.floor(p.x / TS), Math.floor((p.y + 2) / TS)); if (t === T.CR) carry = 110; else if (t === T.CL) carry = -110; }
    // platform carry
    if (p.onPlat >= 0) { const pl = this.m.plats[p.onPlat]; p.x += pl.dx; p.y += pl.dy; }
    this.moveX((p.vx + carry) * dt); this.moveY(p.vy * dt);
    if (p.y > ROWS * TS + 120) this.die(true);
    if (p.ground && !p.wasGround) { e.fx.snowPuff(p.x, p.y, 5); p.sq = 0.8; e.audio.sfx('land'); if (this.peakVy > 850) { e.shake(5); e.fx.snowPuff(p.x, p.y, 12, 6); } this.stompCombo = 0; }
    p.wasGround = p.ground; p.sq += (1 - p.sq) * Math.min(1, dt * 12);
    if (p.ground) { p.dj = true; p.glide = this.glideMax; this.stompCombo = 0; }
    if (p.slide > 0 && Math.random() < 0.5) e.fx.burst(p.x - p.face * 14, p.y, 1, { color: '#fff', speed: 70, grav: 120, size: 3, max: 0.35 });
    if (p.ground && Math.abs(p.vx) > 200 && Math.random() < 0.25) e.fx.burst(p.x - p.face * 10, p.y, 1, { color: '#fff', speed: 40, grav: 80, size: 3, max: 0.3 });
    // hazards
    const bx = p.x - p.w / 2, by = p.y - p.h;
    for (let ty = Math.floor(by / TS); ty <= Math.floor((p.y - 1) / TS); ty++) for (let tx = Math.floor(bx / TS); tx <= Math.floor((bx + p.w) / TS); tx++) if (this.tile(tx, ty) === T.SPIKE) { const sx = tx * TS + 8, sy = ty * TS + 22; if (bx + p.w > sx && bx < sx + 32 && p.y > sy && by < sy + 26) this.die(); }
    // gifts
    for (const g of this.m.gifts) if (!g.got && dist(g.x, g.y, p.x, p.y - p.h / 2) < 30 + this.magnet) { g.got = true; this.got++; this.coins++; if (this.got % 10 === 0) { this.coins += 3; e.fx.popup(g.x, g.y - 34, 'Streak! +3', pal.pink, 20); } e.audio.sfx('coin', 0.9 + (this.got % 8) * 0.06); e.fx.sparkle(g.x, g.y, pal.gold, 6); e.fx.popup(g.x, g.y - 10, '+1', pal.gold, 16); }
    // checkpoints
    for (let i = 0; i < this.m.checks.length; i++) { const c = this.m.checks[i]; if (!c.on && Math.abs(p.x - c.x) < 40) { c.on = true; this.spawn = { x: c.x, y: c.y + TS - 1 }; e.audio.sfx('jingle'); e.fx.sparkle(c.x, c.y, pal.gold, 14); e.fx.popup(c.x, c.y - 40, 'Checkpoint!', pal.gold, 20); } }
    // goal
    if (!this.m.boss && p.x > this.m.goalX && p.x < this.m.goalX + TS * 2 && p.y > this.m.goalY) { this.won = 1.4; p.vx = 0; e.audio.sfx('win'); for (let k = 0; k < 4; k++) e.fx.burst(this.m.goalX + 45, this.m.goalY, 30, { color: [pal.red, pal.gold, pal.teal, pal.pink][k], shape: 'square', speed: 420, grav: 500, size: 5, max: 1.4 }); e.fx.sparkle(this.m.goalX + 40, this.m.goalY + 40, pal.gold, 40); }
    this.entities(dt);
    for (const s of this.m.signs) if (Math.abs(p.x - s.x) < 220) { this.hint = s.text; this.hintT = 0.3; }
    // camera
    const target = this.m.boss ? this.m.cols * TS / 2 - W / 2 : p.x - W * 0.38 + p.vx * 0.25;
    this.cam += (target - this.cam) * Math.min(1, dt * 6); this.cam = clamp(this.cam, 0, Math.max(0, this.m.cols * TS - W));
    this.crumbs(dt);
    e.audio.setIntensity(0.45 + this.world * 0.07 + (this.boss ? 0.25 : 0));
  }
  collides(x: number, y: number, w: number, h: number) {
    for (let ty = Math.floor(y / TS); ty <= Math.floor((y + h - 0.01) / TS); ty++) for (let tx = Math.floor(x / TS); tx <= Math.floor((x + w - 0.01) / TS); tx++) if (solid(this.tile(tx, ty))) return true;
    return false;
  }
  moveX(dx: number) {
    const p = this.p; if (!dx) return; const steps = Math.ceil(Math.abs(dx) / 12); const sd = dx / steps;
    for (let i = 0; i < steps; i++) { if (this.collides(p.x + sd - p.w / 2, p.y - p.h, p.w, p.h)) { if (p.slide > 0) p.slide = 0; p.vx = 0; return; } p.x += sd; }
  }
  moveY(dy: number) {
    const p = this.p; const steps = Math.max(1, Math.ceil(Math.abs(dy) / 12)), sd = dy / steps; p.ground = false; const prevOn = p.onPlat; p.onPlat = -1;
    for (let i = 0; i < steps; i++) {
      const ny = p.y + sd;
      if (sd < 0 && this.collides(p.x - p.w / 2, ny - p.h, p.w, p.h)) { p.vy = 0; return; }
      if (sd > 0) {
        if (this.collides(p.x - p.w / 2, ny - p.h, p.w, p.h)) {
          const t = this.tile(Math.floor(p.x / TS), Math.floor(ny / TS));
          p.ground = true; if (t === T.BOUNCE || this.tile(Math.floor((p.x - 8) / TS), Math.floor(ny / TS)) === T.BOUNCE || this.tile(Math.floor((p.x + 8) / TS), Math.floor(ny / TS)) === T.BOUNCE) { p.vy = -1050; p.ground = false; this.e.audio.sfx('bounce'); this.e.fx.sparkle(p.x, p.y, pal.pink, 8); p.sq = 1.4; return; }
          if (t === T.CRUMB) { const k = Math.floor(ny / TS) * this.m.cols + Math.floor(p.x / TS); if (!this.crumb.has(k)) this.crumb.set(k, 0.45); }
          p.vy = 0; p.y = Math.floor(ny / TS) * TS - 0.01 - (ny % TS < 0 ? 0 : 0); p.y = Math.floor(ny / TS) * TS; return;
        }
        for (let k = 0; k < this.m.plats.length; k++) { const pl = this.m.plats[k]; if (p.x + p.w / 2 > pl.x && p.x - p.w / 2 < pl.x + pl.w && p.y <= pl.y + 6 && ny >= pl.y && sd >= 0) { p.y = pl.y; p.vy = 0; p.ground = true; p.onPlat = k; return; } }
      }
      p.y = ny;
    }
    void prevOn;
  }
  crumbs(dt: number) {
    for (const [k, t] of [...this.crumb]) { const nt = t - dt; if (nt <= 0) { this.crumb.delete(k); const tx = k % this.m.cols, ty = Math.floor(k / this.m.cols); this.setTile(tx, ty, 0); this.crumbGone.push({ i: k, t: 3.2 }); this.e.fx.snowPuff(tx * TS + 24, ty * TS + 24, 10); this.e.audio.sfx('land'); } else this.crumb.set(k, nt); }
    for (const c of this.crumbGone) c.t -= dt; for (const c of this.crumbGone) if (c.t <= 0) { const tx = c.i % this.m.cols, ty = Math.floor(c.i / this.m.cols); if (!(Math.abs(this.p.x - (tx * TS + 24)) < 40 && Math.abs(this.p.y - 30 - (ty * TS)) < 80)) this.setTile(tx, ty, T.CRUMB); else c.t = 0.5; }
    this.crumbGone = this.crumbGone.filter((c) => c.t > 0 || this.tile(c.i % this.m.cols, Math.floor(c.i / this.m.cols)) !== T.CRUMB && c.t > -1 && false);
  }
  entities(dt: number) {
    const p = this.p, e = this.e;
    for (const pl of this.m.plats) { const ox = pl.x, oy = pl.y; pl.t += dt * pl.sp / Math.max(1, Math.hypot(pl.bx - pl.ax, pl.by - pl.ay)); const k = 0.5 - 0.5 * Math.cos(pl.t * Math.PI); pl.x = pl.ax + (pl.bx - pl.ax) * k; pl.y = pl.ay + (pl.by - pl.ay) * k; pl.dx = pl.x - ox; pl.dy = pl.y - oy; }
    const alive = p.dead <= 0;
    for (const en of this.m.enemies) {
      if (!en.alive) continue; en.t += dt;
      if (en.type === 'walk') {
        const nx = en.x + en.vx * dt, ahead = en.vx > 0 ? nx + en.w : nx, ty = Math.floor((en.y + en.h + 4) / TS);
        if (this.collides(nx, en.y, en.w, en.h - 2) || !solid(this.tile(Math.floor(ahead / TS), ty))) en.vx *= -1; else en.x = nx;
      } else if (en.type === 'fly') { en.x = en.ox + Math.sin(en.t * 1.4) * en.range; en.y = en.oy + Math.sin(en.t * 2.3) * 36; }
      else { en.x = en.ox + (0.5 - 0.5 * Math.cos(en.t * en.vx / Math.max(60, en.range) * Math.PI)) * en.range; }
      if (!alive) continue;
      const hx = p.x - p.w / 2, hy = p.y - p.h;
      if (hx < en.x + en.w && hx + p.w > en.x && hy < en.y + en.h && p.y > en.y) {
        if (en.type !== 'saw' && p.vy > 100 && p.y - 20 < en.y + en.h * 0.5) { en.alive = false; p.vy = -520; p.dj = true; p.sq = 1.4; this.stompCombo++; this.coins += 2 * this.stompCombo; if (this.stompCombo > 1) e.fx.popup(en.x, en.y - 30, `Combo x${this.stompCombo}!`, pal.pink, 22); e.audio.sfx('stomp'); e.fx.burst(en.x + en.w / 2, en.y + en.h / 2, 14, { color: '#f4f9ff', speed: 220, grav: 500, size: 5 }); e.fx.popup(en.x, en.y - 10, '+2', pal.gold, 18); e.hitstop(0.04); }
        else this.die();
      }
    }
    for (const ic of this.m.icicles) {
      if (!ic.alive) continue;
      if (!ic.fall && alive && Math.abs(p.x - ic.x) < 48 && p.y > ic.y && p.y - ic.y < 400) { ic.fall = true; e.audio.sfx('zap', 1.5); }
      if (ic.fall) { ic.vy += 1800 * dt; ic.y += ic.vy * dt; if (this.collides(ic.x - 6, ic.y + 20, 12, 20) || ic.y > ROWS * TS) { ic.alive = false; e.fx.snowPuff(ic.x, ic.y + 30, 10); e.audio.sfx('pop'); } else if (alive && Math.abs(p.x - ic.x) < 20 && p.y > ic.y && p.y - p.h < ic.y + 44) this.die(); }
    }
    if (this.boss) this.updateBoss(dt);
    for (const pr of this.projs) {
      pr.life -= dt; pr.vy += pr.grav * dt; pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      if (pr.kind === 'bomb' && pr.y > 12 * TS - pr.r) { pr.life = 0; e.fx.burst(pr.x, pr.y, 14, { color: pal.pink, speed: 220, grav: 400 }); e.audio.sfx('pop'); }
      if (pr.kind === 'spike' && pr.life < 0.5) pr.vy = 0;
      if (alive) { const hit = pr.kind === 'wave' ? (Math.abs(p.x - pr.x) < 26 && p.y > pr.y - 6 && p.y - 20 < pr.y + 30) : pr.kind === 'spike' ? (pr.life < 0.6 && Math.abs(p.x - pr.x) < 22 && p.y > 12 * TS - 90) : dist(pr.x, pr.y, p.x, p.y - p.h / 2) < pr.r + 14; if (hit) { if (pr.kind === 'bomb') pr.life = 0; this.die(); } }
    }
    this.projs = this.projs.filter((q) => q.life > 0);
  }
  updateBoss(dt: number) {
    const b = this.boss!, p = this.p, e = this.e, w = this.world; b.t -= dt; b.inv = Math.max(0, b.inv - dt);
    const groundY = 12 * TS, floorMin = 2 * TS, floorMax = (this.m.cols - 3) * TS;
    const acts: Record<number, string[]> = { 0: ['leap'], 1: ['bombs', 'leap'], 2: ['charge', 'saws'], 3: ['dive', 'bombs'], 4: ['spikes', 'leap'], 5: ['leap', 'charge', 'bombs', 'dive', 'spikes'] };
    const dir = p.x < b.x + b.w / 2 ? -1 : 1;
    if (b.state === 'idle') { b.vx *= 0.9; if (b.t <= 0) { const list = acts[w]; b.act = (b.act + 1) % list.length; b.state = list[b.act]; b.t = 0; b.combo = 0; b.dir = dir; this.bossStart(b); } }
    else if (b.state === 'leap') { b.vy += 1700 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y + b.h >= groundY && b.vy > 0) { b.y = groundY - b.h; b.vx = 0; b.vy = 0; b.state = 'stun'; b.t = 2.3; e.shake(16); e.audio.sfx('boom'); this.projs.push({ x: b.x, y: groundY - 20, vx: -320, vy: 0, r: 20, grav: 0, life: 2.5, kind: 'wave' }, { x: b.x + b.w, y: groundY - 20, vx: 320, vy: 0, r: 20, grav: 0, life: 2.5, kind: 'wave' }); } }
    else if (b.state === 'charge') { b.x += b.dir * 420 * dt; if (b.x < floorMin || b.x + b.w > floorMax) { b.x = clamp(b.x, floorMin, floorMax - b.w); b.dir *= -1; b.combo++; e.shake(12); e.audio.sfx('boom'); if (b.combo >= 2) { b.state = 'stun'; b.t = 2.3; } } }
    else if (b.state === 'bombs') { if (b.t <= 0) { b.combo++; b.t = 0.55; this.projs.push({ x: b.x + b.w / 2, y: b.y, vx: (p.x - b.x) * 0.9 + rr(Math.random, -80, 80), vy: -520, r: 16, grav: 900, life: 4, kind: 'bomb' }); e.audio.sfx('throw'); if (b.combo >= 4) { b.state = 'stun'; b.t = 2.3; } } }
    else if (b.state === 'saws') { if (b.t <= 0) { b.combo++; b.t = 0.7; this.projs.push({ x: rr(Math.random, floorMin, floorMax), y: 0, vx: 0, vy: 200, r: 22, grav: 700, life: 3, kind: 'saw' }); if (b.combo >= 6) { b.state = 'stun'; b.t = 2.3; } } }
    else if (b.state === 'dive') { if (b.combo === 0) { b.y += (2 * TS - b.y) * Math.min(1, dt * 4); b.x += (p.x - b.w / 2 - b.x) * Math.min(1, dt * 2); if (b.t <= -1) { b.combo = 1; b.vy = 900; } } else { b.y += b.vy * dt; if (b.y + b.h >= groundY) { b.y = groundY - b.h; b.state = 'stun'; b.t = 2.3; e.shake(14); e.audio.sfx('boom'); } } }
    else if (b.state === 'spikes') { if (b.t <= 0) { b.combo++; b.t = 0.45; const sx = clamp(p.x + rr(Math.random, -60, 60), floorMin, floorMax); this.projs.push({ x: sx, y: groundY, vx: 0, vy: 0, r: 10, grav: 0, life: 1.0, kind: 'spike' }); if (b.combo >= 8) { b.state = 'stun'; b.t = 2.3; } } }
    else if (b.state === 'stun') { b.vx = 0; if (b.t <= 0) { b.state = 'idle'; b.t = 0.9; } if (Math.random() < 0.3) e.fx.sparkle(b.x + b.w / 2, b.y - 10, pal.gold, 2); }
    else if (b.state === 'dead') { if (b.t <= 0) { this.won = 0.01; } return; }
    b.x = clamp(b.x, floorMin - 20, floorMax - b.w + 20);
    // collision with boss
    if (p.dead <= 0 && b.state !== 'dead') {
      const hx = p.x - p.w / 2, hy = p.y - p.h;
      if (hx < b.x + b.w && hx + p.w > b.x && hy < b.y + b.h && p.y > b.y) {
        if (p.vy > 120 && p.y - 24 < b.y + 30) {
          p.vy = -700; p.dj = true;
          if (b.state === 'stun' && b.inv <= 0) { b.hp--; b.inv = 1.2; e.audio.sfx('stomp'); e.shake(14); e.hitstop(0.1); e.fx.burst(b.x + b.w / 2, b.y, 30, { color: '#f4f9ff', speed: 300, grav: 400, size: 6 }); e.fx.popup(b.x + 40, b.y - 20, 'HIT!', pal.gold, 28); b.state = 'idle'; b.t = 0.6; if (b.hp <= 0) { b.state = 'dead'; b.t = 1.6; e.audio.sfx('win'); e.fx.sparkle(b.x + 40, b.y + 40, pal.gold, 50); } }
          else { e.audio.sfx('error'); e.fx.popup(b.x + 40, b.y - 20, 'Clink!', '#fff', 20); }
        } else this.die();
      }
    }
  }
  bossStart(b: Boss) {
    const p = this.p;
    if (b.state === 'leap') { b.vx = clamp((p.x - b.x - b.w / 2) * 1.1, -520, 520); b.vy = -980; this.e.audio.sfx('jump', 0.5); }
    if (b.state === 'dive') { b.combo = 0; b.t = 1.0; }
    if (b.state === 'bombs' || b.state === 'saws' || b.state === 'spikes') b.t = 0.4;
  }
  finish() {
    this.state = 'won';
    const gp = this.total() ? this.got / this.total() : 1;
    this.stars = 1 + (this.boss ? (this.deaths <= 2 ? 1 : 0) : gp >= 0.8 ? 1 : 0) + (this.time <= this.par ? 1 : 0);
    this.coins += 20 + this.stars * 10 + (this.boss ? 60 : 0);
    this.summary = this.boss ? [`Boss defeated in ${Math.round(this.time)}s`, `Deaths: ${this.deaths}`] : [`Gifts ${this.got}/${this.total()} (${Math.round(gp * 100)}%) · need 80% for a star`, `Time ${Math.round(this.time)}s (par ${Math.round(this.par)}s) · Deaths ${this.deaths}`];
  }

  // ---------------- draw
  draw(g: CanvasRenderingContext2D) {
    const wd = WORLDS[this.world], cam = Math.round(this.cam), t = this.bgT, e = this.e;
    sky(g, 'ex' + this.world, wd.sky[0], wd.sky[1], t, this.world !== 2);
    this.drawParallax(g, wd, cam, t);
    g.save(); g.translate(-cam, 0);
    const x0 = Math.floor(cam / TS), x1 = Math.ceil((cam + W) / TS);
    for (const wi of this.m.winds) { if (wi.x + wi.w < cam || wi.x > cam + W) continue; g.fillStyle = 'rgba(160,230,255,.12)'; g.fillRect(wi.x, wi.y, wi.w, wi.h); g.strokeStyle = 'rgba(200,240,255,.5)'; g.lineWidth = 2; for (let i = 0; i < 14; i++) { const xx = wi.x + ((i * 97 + t * 40) % wi.w), yy = wi.y + wi.h - ((t * 300 + i * 61) % wi.h); g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + 6, yy - 30); g.stroke(); } }
    for (let ty = 0; ty < ROWS; ty++) for (let tx = x0; tx < x1; tx++) { const tt = this.tile(tx, ty); if (tt) this.drawTile(g, tt, tx, ty, wd, t); }
    for (const s of this.m.signs) if (s.x > cam - 60 && s.x < cam + W) { g.fillStyle = '#7a4e2a'; g.fillRect(s.x - 4, this.groundAt(s.x) - 52, 8, 52); g.fillStyle = '#c9965a'; g.fillRect(s.x - 26, this.groundAt(s.x) - 78, 52, 32); g.fillStyle = '#5a3818'; g.font = 'bold 22px system-ui'; g.textAlign = 'center'; g.fillText('?', s.x, this.groundAt(s.x) - 54); }
    for (const c of this.m.checks) { g.strokeStyle = '#555'; g.lineWidth = 4; g.beginPath(); g.moveTo(c.x + 24, c.y + TS); g.lineTo(c.x + 24, c.y); g.stroke(); g.fillStyle = c.on ? pal.gold : '#7a8296'; g.shadowColor = pal.gold; g.shadowBlur = c.on ? 24 : 0; g.fillRect(c.x + 14, c.y - 14, 20, 26); g.shadowBlur = 0; }
    if (!this.m.boss) this.drawChimney(g, this.m.goalX, this.m.goalY, t);
    g.save(); g.globalCompositeOperation = 'lighter'; for (const gi of this.m.gifts) if (!gi.got && gi.x > cam - 40 && gi.x < cam + W + 40) { const gl = g.createRadialGradient(gi.x, gi.y, 2, gi.x, gi.y, 28); gl.addColorStop(0, 'rgba(255,211,107,.35)'); gl.addColorStop(1, 'rgba(255,211,107,0)'); g.fillStyle = gl; g.fillRect(gi.x - 28, gi.y - 28, 56, 56); } g.restore();
    for (const gi of this.m.gifts) if (!gi.got && gi.x > cam - 30 && gi.x < cam + W + 30) drawGift(g, gi.x, gi.y + Math.sin(t * 3 + gi.x * 0.02) * 3, 1.0, [pal.red, pal.teal, pal.pink, pal.gold][Math.floor(gi.x / 48) % 4], [pal.gold, '#fff', '#fff', pal.red][Math.floor(gi.x / 48) % 4]);
    for (const pl of this.m.plats) { g.fillStyle = wd.accent; g.fillRect(pl.x, pl.y, pl.w, 14); g.fillStyle = '#fff'; g.fillRect(pl.x, pl.y, pl.w, 5); g.fillStyle = wd.body; g.fillRect(pl.x + 6, pl.y + 14, pl.w - 12, 8); }
    for (const ic of this.m.icicles) if (ic.alive) { g.fillStyle = '#bfe9ff'; g.beginPath(); g.moveTo(ic.x - 12, ic.y); g.lineTo(ic.x + 12, ic.y); g.lineTo(ic.x, ic.y + 44); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    for (const en of this.m.enemies) if (en.alive && en.x > cam - 60 && en.x < cam + W + 60) this.drawEnemy(g, en, t);
    if (this.boss) this.drawBoss(g, this.boss, t);
    for (const pr of this.projs) { if (pr.kind === 'bomb') { g.fillStyle = pal.pink; g.beginPath(); g.arc(pr.x, pr.y, pr.r, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); } else if (pr.kind === 'saw') { g.fillStyle = '#c7ccd9'; g.save(); g.translate(pr.x, pr.y); g.rotate(t * 12); g.beginPath(); for (let i = 0; i < 16; i++) { const rr2 = i % 2 ? pr.r * 0.75 : pr.r; g.lineTo(Math.cos((i / 16) * TAU) * rr2, Math.sin((i / 16) * TAU) * rr2); } g.fill(); g.restore(); } else if (pr.kind === 'wave') { g.fillStyle = pal.bad; g.beginPath(); g.moveTo(pr.x - 20, pr.y + 30); g.lineTo(pr.x, pr.y - 6); g.lineTo(pr.x + 20, pr.y + 30); g.closePath(); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); } else { const k = 1 - pr.life; const hh = pr.life < 0.6 ? 80 : 12; g.fillStyle = pr.life < 0.6 ? '#bfe9ff' : 'rgba(255,80,80,.6)'; g.beginPath(); g.moveTo(pr.x - 16, 12 * TS); g.lineTo(pr.x, 12 * TS - hh); g.lineTo(pr.x + 16, 12 * TS); g.fill(); void k; } }
    this.drawPlayer(g);
    { const px = this.p.x, py = this.p.y - 30, lg = g.createRadialGradient(px, py, 20, px, py, 260); lg.addColorStop(0, 'rgba(255,230,180,.12)'); lg.addColorStop(1, 'rgba(255,230,180,0)'); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = lg; g.fillRect(px - 260, py - 260, 520, 520); g.restore(); }
    e.fx.draw(g);
    g.restore();
    e.snow.draw(g, 50);
    g.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 16; i++) { const fx = (((i * 173 - cam * 1.5 + t * 40) % W) + W) % W, fy = (t * 70 + i * 97) % H; g.beginPath(); g.arc(fx, fy, 3 + (i % 3), 0, TAU); g.fill(); }
    this.drawHud(g);
  }
  groundAt(x: number) { const tx = Math.floor(x / TS); for (let y = 0; y < ROWS; y++) if (solid(this.tile(tx, y))) return y * TS; return 12 * TS; }
  sprites = new Map<string, HTMLCanvasElement>();
  sprite(tt: number, top: boolean, v: number, wd: WorldDef) {
    const k = `${tt}:${top ? 1 : 0}:${v}`; let c = this.sprites.get(k); if (c) return c;
    c = document.createElement('canvas'); c.width = TS; c.height = TS + 8; const g = c.getContext('2d')!; const ice = tt === T.ICE;
    const body = ice ? '#7fc8ee' : wd.body; const gr = g.createLinearGradient(0, 0, 0, TS); gr.addColorStop(0, ice ? '#a8e0ff' : shade(body, 1.22)); gr.addColorStop(1, shade(body, 0.72));
    g.fillStyle = gr; g.fillRect(0, 0, TS, TS);
    const r = mulberry32(v * 91 + tt); g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 5; i++) g.fillRect(r() * 40, 14 + r() * 30, 6 + r() * 10, 3);
    g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 0; i < 4; i++) g.fillRect(r() * 40, 16 + r() * 28, 4 + r() * 8, 3);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(0, 0, 2, TS); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(TS - 2, 0, 2, TS);
    if (top) { g.fillStyle = ice ? '#e6f7ff' : wd.top; g.fillRect(0, 0, TS, 11); g.beginPath(); for (let x = 0; x <= TS; x += 6) g.lineTo(x, 11 + 4 + Math.sin(x * 0.5 + v) * 4 * (x % 12 === 0 ? 1.6 : 0.6)); g.lineTo(TS, 0); g.lineTo(0, 0); g.closePath(); g.fill(); g.fillStyle = 'rgba(120,150,210,.35)'; g.fillRect(0, 11, TS, 2); }
    else { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, TS, TS); }
    // extra detail: strata, embedded stones with highlights, frost sparkle, ice facets and bubbles
    g.strokeStyle = 'rgba(0,0,0,.1)'; g.lineWidth = 1; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, 18 + i * 12 + r() * 4); g.quadraticCurveTo(TS / 2, 14 + i * 12 + r() * 8, TS, 18 + i * 12 + r() * 4); g.stroke(); }
    if (!ice) for (let i = 0; i < 3; i++) { const px = 6 + r() * 36, py = 18 + r() * 24, rx = 2.5 + r() * 3; g.fillStyle = 'rgba(20,30,70,.28)'; g.beginPath(); g.ellipse(px, py + 1, rx + 1, rx * 0.7 + 1, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(190,205,235,.32)'; g.beginPath(); g.ellipse(px, py, rx, rx * 0.7, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(px - rx * 0.5, py - rx * 0.4, rx * 0.6, 1); }
    else { g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.2; for (let i = 0; i < 3; i++) { const ox = r() * 40; g.beginPath(); g.moveTo(ox, 4); g.lineTo(ox + 10, 40); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.4)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(4 + r() * 40, 16 + r() * 28, 0.8 + r() * 1.4, 0, TAU); g.fill(); } g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(TS * 0.6, 0); g.lineTo(0, TS * 0.6); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 3; i++) { const gx = r() * 44, gy = r() * 40 + 4; g.fillRect(gx - 1.5, gy, 3, 1); g.fillRect(gx, gy - 1.5, 1, 3); }
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, TS - 1, TS, 1); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, TS, 1);
    if (top) { g.fillStyle = 'rgba(255,255,255,.9)'; for (let x = 4; x < TS; x += 9) g.fillRect(x + r() * 3, 3 + r() * 3, 2, 1); g.fillStyle = ice ? 'rgba(210,240,255,.9)' : 'rgba(245,250,255,.95)'; for (let i = 0; i < 2; i++) { const ix = 8 + i * 22 + r() * 6, ih = 5 + r() * 7; g.beginPath(); g.moveTo(ix - 2.2, 14); g.lineTo(ix + 2.2, 14); g.lineTo(ix, 14 + ih); g.fill(); } }
    this.sprites.set(k, c); return c;
  }
  drawTile(g: CanvasRenderingContext2D, tt: number, tx: number, ty: number, wd: WorldDef, t: number) {
    if (tt === T.SNOW || tt === T.ICE) { g.drawImage(this.sprite(tt, !solid(this.tile(tx, ty - 1)), (tx * 7 + ty * 13) % 3, wd), tx * TS, ty * TS); return; }
    const x = tx * TS, y = ty * TS; const above = this.tile(tx, ty - 1);
    if (tt === T.SPIKE) {
      g.fillStyle = `rgba(255,90,90,${0.1 + 0.08 * Math.sin(t * 5 + tx)})`; g.fillRect(x - 2, y + 12, TS + 4, TS - 12);
      for (let i = 0; i < 3; i++) { const bx = x + i * 16, hh = 28 + (i % 2) * 6; const cg = g.createLinearGradient(bx, 0, bx + 16, 0); cg.addColorStop(0, '#e6f7ff'); cg.addColorStop(0.5, '#9fd8f5'); cg.addColorStop(1, '#5a9ccf'); g.fillStyle = cg; g.beginPath(); g.moveTo(bx, y + TS); g.lineTo(bx + 8, y + TS - hh); g.lineTo(bx + 16, y + TS); g.closePath(); g.fill(); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.moveTo(bx + 3, y + TS); g.lineTo(bx + 8, y + TS - hh); g.lineTo(bx + 8, y + TS); g.closePath(); g.fill(); g.strokeStyle = 'rgba(20,50,100,.7)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(bx, y + TS); g.lineTo(bx + 8, y + TS - hh); g.lineTo(bx + 16, y + TS); g.stroke(); }
      g.fillStyle = '#fff'; g.fillRect(x, y + TS - 3, TS, 3); return;
    }
    if (tt === T.BOUNCE) {
      const sq = 1 - 0.1 * Math.max(0, Math.sin(t * 6 + tx)); g.fillStyle = '#7a1a2a'; g.fillRect(x + 2, y + 34, TS - 4, TS - 34);
      g.strokeStyle = '#c8ced8'; g.lineWidth = 2.4; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + 8, y + 34 - i * 5 * sq); g.lineTo(x + TS - 8, y + 31 - i * 5 * sq); g.stroke(); }
      const pg = g.createLinearGradient(0, y + 8, 0, y + 18); pg.addColorStop(0, '#ff9ab8'); pg.addColorStop(1, '#d6284a'); g.fillStyle = pg; g.fillRect(x + 1, y + 10 + (1 - sq) * 20, TS - 2, 9); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) g.fillRect(x + 6 + i * 11, y + 10 + (1 - sq) * 20, 5, 9); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(x + 1, y + 10 + (1 - sq) * 20, TS - 2, 2); g.strokeStyle = '#3a0a14'; g.lineWidth = 1.2; g.strokeRect(x + 1.5, y + 10.5 + (1 - sq) * 20, TS - 3, 8); return;
    }
    if (tt === T.CRUMB) {
      const bg = g.createLinearGradient(0, y, 0, y + TS); bg.addColorStop(0, '#b6cdea'); bg.addColorStop(1, '#7f9bc6'); g.fillStyle = bg; g.fillRect(x, y, TS, TS);
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x, y, TS, 3); g.strokeStyle = '#4a6595'; g.lineWidth = 2; g.beginPath(); g.moveTo(x + 8, y); g.lineTo(x + 20, y + 20); g.lineTo(x + 12, y + 44); g.moveTo(x + 20, y + 20); g.lineTo(x + 38, y + 28); g.moveTo(x + 36, y); g.lineTo(x + 30, y + 14); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 9.5, y); g.lineTo(x + 21.5, y + 20); g.stroke(); g.fillStyle = '#6a86b5'; for (let i = 0; i < 4; i++) g.fillRect(x + 4 + i * 11, y + TS - 5 - (i % 2) * 3, 4, 3);
      g.strokeStyle = 'rgba(20,40,90,.6)'; g.lineWidth = 1.4; g.strokeRect(x + 0.7, y + 0.7, TS - 1.4, TS - 1.4); const k = ty * this.m.cols + tx; if (this.crumb.has(k)) { g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x, y, TS, TS); } return;
    }
    if (tt === T.BLOCK) {
      const bg = g.createLinearGradient(x, y, x + TS, y + TS); bg.addColorStop(0, '#5a6290'); bg.addColorStop(1, '#2b3150'); g.fillStyle = bg; g.fillRect(x, y, TS, TS);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, y, TS, 3); g.fillRect(x, y, 3, TS); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + TS - 3, TS, 3); g.fillRect(x + TS - 3, y, 3, TS);
      g.strokeStyle = '#7a84b8'; g.lineWidth = 1.5; g.strokeRect(x + 6, y + 6, TS - 12, TS - 12); g.beginPath(); g.moveTo(x + 6, y + 6); g.lineTo(x + TS - 6, y + TS - 6); g.moveTo(x + TS - 6, y + 6); g.lineTo(x + 6, y + TS - 6); g.stroke();
      for (const [rx, ry] of [[8, 8], [TS - 8, 8], [8, TS - 8], [TS - 8, TS - 8]]) { g.fillStyle = '#1e2340'; g.beginPath(); g.arc(x + rx, y + ry, 2.6, 0, TAU); g.fill(); g.fillStyle = '#9aa4d8'; g.fillRect(x + rx - 1, y + ry - 1.4, 1.4, 1); }
      g.strokeStyle = '#161a30'; g.lineWidth = 1.2; g.strokeRect(x + 0.6, y + 0.6, TS - 1.2, TS - 1.2); return;
    }
    if (tt === T.CR || tt === T.CL) {
      const dir = tt === T.CR ? 1 : -1, bg = g.createLinearGradient(0, y, 0, y + TS); bg.addColorStop(0, '#5a6080'); bg.addColorStop(1, '#2e3248'); g.fillStyle = bg; g.fillRect(x, y, TS, TS);
      g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, y, TS, 2); const off = ((t * 40 * dir) % 16 + 16) % 16;
      g.save(); g.beginPath(); g.rect(x, y + 6, TS, 14); g.clip(); g.fillStyle = '#1b1e30'; g.fillRect(x, y + 6, TS, 14); g.fillStyle = wd.accent; for (let i = -1; i < 4; i++) { const cx0 = x + i * 16 + off; g.beginPath(); if (dir > 0) { g.moveTo(cx0, y + 8); g.lineTo(cx0 + 8, y + 13); g.lineTo(cx0, y + 18); g.lineTo(cx0 + 4, y + 13); } else { g.moveTo(cx0 + 8, y + 8); g.lineTo(cx0, y + 13); g.lineTo(cx0 + 8, y + 18); g.lineTo(cx0 + 4, y + 13); } g.closePath(); g.fill(); } g.restore();
      for (const rx of [8, TS - 8]) { g.fillStyle = '#9aa0b8'; g.beginPath(); g.arc(x + rx, y + TS - 12, 6, 0, TAU); g.fill(); g.strokeStyle = '#161a30'; g.lineWidth = 1.2; g.stroke(); g.save(); g.translate(x + rx, y + TS - 12); g.rotate(t * 6 * dir); g.fillStyle = '#4a5068'; g.fillRect(-1, -5, 2, 10); g.fillRect(-5, -1, 10, 2); g.restore(); }
      g.strokeStyle = '#161a30'; g.strokeRect(x + 0.6, y + 0.6, TS - 1.2, TS - 1.2); return;
    }
    g.fillStyle = tt === T.ICE ? '#8fd3f5' : wd.body; g.fillRect(x, y, TS, TS);
    if (tt === T.ICE) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 6, y + 8, 14, 4); g.fillRect(x + 24, y + 24, 12, 3); }
    if (!solid(above)) { g.fillStyle = tt === T.ICE ? '#d6f3ff' : wd.top; g.fillRect(x, y, TS, 12); g.beginPath(); g.arc(x + 12, y + 12, 8, 0, Math.PI); g.arc(x + 34, y + 12, 7, 0, Math.PI); g.fill(); }
    else { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x, y, TS, TS); if ((tx * 7 + ty * 13) % 5 === 0) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 8, y + 10, 14, 5); } }
  }
  drawChimney(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
    const bg = g.createLinearGradient(x + 10, 0, x + 80, 0); bg.addColorStop(0, '#b85a48'); bg.addColorStop(0.5, '#9a4a3a'); bg.addColorStop(1, '#6a2f26'); g.fillStyle = bg; g.fillRect(x + 10, y - 20, 70, 140);
    for (let r = 0; r < 6; r++) { g.fillStyle = '#5a261e'; g.fillRect(x + 10, y - 20 + r * 24, 70, 3); g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x + 10, y - 17 + r * 24, 70, 1); g.fillStyle = '#5a261e'; for (let c = 0; c < 3; c++) g.fillRect(x + 10 + ((c * 24 + (r % 2) * 12) % 70), y - 17 + r * 24, 2, 21); }
    g.fillStyle = '#d0614e'; g.fillRect(x, y - 36, 90, 20); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y - 36, 90, 3); g.fillStyle = '#7a2f26'; g.fillRect(x, y - 19, 90, 3);
    const sg = g.createLinearGradient(0, y - 52, 0, y - 36); sg.addColorStop(0, '#fff'); sg.addColorStop(1, '#c4d6f0'); g.fillStyle = sg; g.beginPath(); g.moveTo(x - 2, y - 36); g.quadraticCurveTo(x + 20, y - 54, x + 45, y - 48); g.quadraticCurveTo(x + 70, y - 54, x + 92, y - 36); g.closePath(); g.fill();
    g.fillStyle = '#1a0f12'; g.fillRect(x + 22, y - 33, 46, 8);
    g.shadowColor = pal.gold; g.shadowBlur = 20; drawStar(g, x + 45, y - 80 + Math.sin(t * 3) * 6, 18, pal.gold, t); g.shadowBlur = 0;
  }
  drawParallax(g: CanvasRenderingContext2D, wd: WorldDef, cam: number, t: number) {
    const layers = [{ k: 0.15, c: 'rgba(255,255,255,.08)', h: 300, a: 0.004 }, { k: 0.3, c: 'rgba(20,30,70,.5)', h: 220, a: 0.007 }];
    for (const L of layers) { g.fillStyle = L.c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 20) { const wx = x + cam * L.k; g.lineTo(x, H - 150 - Math.abs(Math.sin(wx * L.a) * L.h * 0.5 + Math.sin(wx * L.a * 2.3) * L.h * 0.25)); } g.lineTo(W, H); g.fill(); }
    { const kp = cam * 0.42; g.fillStyle = 'rgba(8,14,40,.6)'; for (let i = 0; i < 22; i++) { const bx = ((i * 118 - kp) % (W + 200) + (W + 200)) % (W + 200) - 60, hh = 90 + (i * 37) % 70; g.beginPath(); g.moveTo(bx - 28, H - 120); g.lineTo(bx, H - 120 - hh); g.lineTo(bx + 28, H - 120); g.closePath(); g.fill(); g.beginPath(); g.moveTo(bx - 22, H - 120 - hh * 0.4); g.lineTo(bx, H - 120 - hh * 1.2); g.lineTo(bx + 22, H - 120 - hh * 0.4); g.closePath(); g.fill(); }
      const mg = g.createLinearGradient(0, H - 260, 0, H - 80); mg.addColorStop(0, 'rgba(180,210,255,0)'); mg.addColorStop(1, 'rgba(180,210,255,.18)'); g.fillStyle = mg; g.fillRect(0, H - 260, W, 180); }
    const kx = cam * 0.5;
    for (let i = 0; i < 12; i++) {
      const bx = ((i * 260 - kx) % (W + 300) + (W + 300)) % (W + 300) - 100, by = H - 150;
      switch (this.world) { case 0: g.fillStyle = 'rgba(190,230,255,.25)'; g.beginPath(); g.moveTo(bx, 0); g.lineTo(bx + 30, 0); g.lineTo(bx + 15, 120 + (i % 3) * 40); g.fill(); break; case 1: drawCandyCane(g, bx, by, 100 + (i % 3) * 30); break; case 2: g.strokeStyle = 'rgba(255,211,107,.18)'; g.lineWidth = 6; g.save(); g.translate(bx, 200 + (i % 4) * 60); g.rotate(t * (i % 2 ? 0.5 : -0.5)); for (let k = 0; k < 8; k++) { g.rotate(TAU / 8); g.strokeRect(-4, 40, 8, 14); } g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.stroke(); g.restore(); break; case 3: drawTree(g, bx, by + 20, 1.6, true); break; case 4: g.fillStyle = 'rgba(200,240,255,.12)'; g.fillRect(bx, by + 60, 160, 6); break; default: g.fillStyle = '#3a2a4a'; g.fillRect(bx, by - 50 - (i % 3) * 20, 70, 100); g.fillStyle = pal.gold; g.fillRect(bx + 10, by - 30, 12, 14); g.fillRect(bx + 40, by - 30, 12, 14); drawTree(g, bx + 90, by + 20, 1.1, true, true, t); }
    }
  }
  drawEnemy(g: CanvasRenderingContext2D, en: Enemy, t: number) {
    if (en.type === 'walk') {
      const f = en.vx > 0 ? 1 : -1, st = Math.sin(t * 10); g.save(); g.translate(en.x + en.w / 2, en.y + en.h); g.scale(f, 1);
      g.fillStyle = 'rgba(10,20,60,.28)'; g.beginPath(); g.ellipse(0, 0, 16, 4, 0, 0, TAU); g.fill();
      g.fillStyle = '#2a1a30'; g.beginPath(); g.ellipse(-7 + st * 3, -2, 7, 4, 0, 0, TAU); g.ellipse(7 - st * 3, -2, 7, 4, 0, 0, TAU); g.fill();
      blob(g, 0, -18, 17, 18, '#7a3a2a'); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(-14, -8); g.quadraticCurveTo(0, -2, 14, -8); g.stroke(); g.setLineDash([]);
      horn(g, -9, -32, 15, 4.5, -2, '#f0d8c0'); horn(g, 9, -32, 15, 4.5, 2, '#f0d8c0'); eyes(g, 3, -22, 6, 3.6, 0.6, true, '#ffd36b'); fangs(g, 4, -10 + Math.sin(t * 10) * 0.8, 6, 3);
      g.restore();
    } else if (en.type === 'fly') {
      g.save(); g.translate(en.x + en.w / 2, en.y + en.h / 2); const fl = Math.sin(t * 20) * 8; wing(g, -9, 0, 30, fl, -1, '#7a4a9a'); wing(g, 9, 0, 30, fl, 1, '#7a4a9a');
      blob(g, 0, 0, 14, 12, '#5a2a6a'); horn(g, -6, -9, 9, 3, -2); horn(g, 6, -9, 9, 3, 2); eyes(g, 0, -2, 5, 3.2, 0, true, pal.pink); fangs(g, 0, 7, 5, 3); g.restore();
    } else {
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 3; g.beginPath(); g.moveTo(en.ox, en.y + 20); g.lineTo(en.ox + en.range + en.w, en.y + 20); g.stroke();
      g.save(); g.translate(en.x + en.w / 2, en.y + en.h / 2); g.rotate(t * 10);
      const sg = g.createRadialGradient(-6, -6, 2, 0, 0, 24); sg.addColorStop(0, '#f4f7ff'); sg.addColorStop(0.6, '#b8c0d8'); sg.addColorStop(1, '#6a7490');
      g.fillStyle = sg; g.beginPath(); for (let i = 0; i < 24; i++) { const r2 = i % 2 ? 14 : 23; g.lineTo(Math.cos((i / 24) * TAU) * r2, Math.sin((i / 24) * TAU) * r2); } g.closePath(); g.fill(); g.strokeStyle = '#1a2036'; g.lineWidth = 1.6; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(Math.cos(i * 1.05) * 6, Math.sin(i * 1.05) * 6); g.lineTo(Math.cos(i * 1.05) * 17, Math.sin(i * 1.05) * 17); g.stroke(); }
      blob(g, 0, 0, 6, 6, '#7a8296'); g.fillStyle = '#1a2036'; g.beginPath(); g.arc(0, 0, 2, 0, TAU); g.fill(); g.restore();
    }
  }
  drawBoss(g: CanvasRenderingContext2D, b: Boss, t: number) {
    const cx = b.x + b.w / 2, wd = WORLDS[this.world], dazed = b.state === 'stun';
    if (b.state === 'dead') g.globalAlpha = Math.max(0, b.t / 1.6);
    const sh = dazed ? Math.sin(t * 30) * 3 : 0; g.save(); g.translate(cx + sh, b.y + b.h); if (b.inv > 0 && Math.floor(b.inv * 14) % 2) g.globalAlpha = 0.5;
    g.fillStyle = wd.accent; g.strokeStyle = '#111'; g.lineWidth = 3;
    const body = ['#c9d9ee', '#c1783f', '#9aa2b8', '#6fd6c4', '#5a9acb', '#6a3aa8'][this.world];
    blob(g, 0, -50, 50, 54, body); g.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(-24 + i * 12, -34 + (i % 2) * 14, 5, 3, 0, 0, TAU); g.fill(); }
    for (const sx of [-1, 1]) horn(g, sx * 30, -112, 38, 10, sx * 10, wd.accent);
    blob(g, 0, -96, 34, 28, body);
    eyes(g, 0, -98, 12, 6.5, 0, !dazed, dazed ? '#ffe36a' : pal.red);
    if (dazed) { g.strokeStyle = '#111'; g.lineWidth = 2; for (const sx of [-12, 12]) { g.beginPath(); g.moveTo(sx - 4, -102); g.lineTo(sx + 4, -94); g.moveTo(sx + 4, -102); g.lineTo(sx - 4, -94); g.stroke(); } drawStar(g, Math.sin(t * 5) * 30, -128, 8, pal.gold, t * 4); drawStar(g, Math.cos(t * 5) * 30, -128, 8, pal.gold, -t * 4); }
    else fangs(g, 0, -82, 14, 5);
    g.restore(); g.globalAlpha = 1;
  }
  drawPlayer(g: CanvasRenderingContext2D) {
    const p = this.p, t = this.bgT; if (p.dead > 0) return;
    if (this.invT > 0 && Math.floor(this.invT * 14) % 2) return;
    const moving = Math.abs(p.vx) > 30 && p.ground;
    const look: SnowmanLook = { hat: this.hat, hatColor: this.hat === 'santa' ? pal.red : this.hat === 'crown' ? pal.gold : this.hat === 'wizard' ? '#6a3aa8' : this.hat === 'antlers' ? '#8a5a2b' : pal.red, scarf: pal.good, accent: '#fff', mood: 'grin', eyeDir: p.face, buttons: 2, tilt: clamp(p.vx * 0.0004, -0.15, 0.15) + (moving ? Math.sin(t * 20) * 0.04 : 0), armAngle: p.ground ? 0.3 : 1.2 };
    g.save(); g.translate(p.x, p.y); g.scale(p.face >= 0 ? 1 : -1, 1);
    const sy = p.slide > 0 ? 0.6 : p.sq, sx = p.slide > 0 ? 1.3 : 2 - p.sq;
    if (!p.ground && p.vy > 60 && !p.dj && this.e.input.down('jump') && p.glide > 0) { g.fillStyle = pal.good; g.beginPath(); g.moveTo(-14, -52); g.quadraticCurveTo(0, -80, 14, -52); g.quadraticCurveTo(0, -58, -14, -52); g.fill(); g.fillStyle = pal.red; g.beginPath(); g.moveTo(-30, -62); g.quadraticCurveTo(0, -100, 30, -62); g.quadraticCurveTo(0, -74, -30, -62); g.fill(); }
    g.scale(sx, sy); drawSnowman(g, 0, 0, 0.78, look);
    g.fillStyle = '#c9965a'; g.beginPath(); g.ellipse(-16, -26, 10, 12, 0.3, 0, TAU); g.fill(); g.fillStyle = pal.red; g.fillRect(-18, -34, 4, 16);
    g.restore();
  }
  drawHud(g: CanvasRenderingContext2D) {
    hudStrip(g, 0, 48);
    text(g, lvName(this.c.level), 20, 32, 20, '#fff', 'left', true);
    if (!this.m.boss) { drawGift(g, 520, 24, 0.9); text(g, `${this.got}/${this.total()}`, 540, 32, 20, pal.gold, 'left', true); }
    text(g, `${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`, W - 20, 32, 20, pal.ice, 'right');
    text(g, `Deaths ${this.deaths}`, W - 120, 32, 16, '#fff', 'right');
    if (!this.m.boss) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, 44, W, 4); g.fillStyle = pal.gold; g.fillRect(0, 44, W * clamp(this.p.x / (this.m.cols * TS), 0, 1), 4); const cps = this.m.checks.filter((c) => c.on).length; text(g, `Checkpoints ${cps}/${this.m.checks.length}`, 660, 32, 14, pal.ice, 'left'); }
    const best = this.c.profile.bests?.[String(this.c.level)]; if (best) text(g, `Best ${Math.floor(best / 60)}:${String(best % 60).padStart(2, '0')}`, W - 230, 32, 14, pal.gold, 'right');
    if (this.p.y > (ROWS - 1) * TS + 10 && this.p.dead <= 0) { g.fillStyle = `rgba(229,56,79,${0.25 + 0.15 * Math.sin(this.bgT * 14)})`; g.fillRect(0, H - 40, W, 40); }
    if (!this.p.ground && !this.p.dj) bar(g, this.p.x - this.cam - 24, this.p.y - 78, 48, 6, this.p.glide / this.glideMax, pal.good);
    if (this.boss) { text(g, WORLDS[this.world].boss, W / 2, H - 46, 20, '#fff', 'center', true, true); bar(g, W / 2 - 220, H - 36, 440, 14, this.boss.hp / this.boss.max, pal.bad); }
    if (this.hintT > 0 && this.hint) { panel(g, W / 2 - 360, 70, 720, 50, 0.85); text(g, this.hint, W / 2, 102, 18, '#fff', 'center'); }
    if (this.p.dead > 0) { g.fillStyle = `rgba(5,10,30,${0.5 * (1 - this.p.dead / 0.8)})`; g.fillRect(0, 0, W, H); }
  }
}

const shop: ShopItem[] = [
  { id: 'jump', name: 'Spring Boots', desc: '+5% jump height', cost: 60, max: 3 }, { id: 'glide', name: 'Silk Scarf', desc: 'longer glide', cost: 60, max: 3 },
  { id: 'magnet', name: 'Gift Magnet', desc: 'bigger pickup range', cost: 50, max: 3 }, { id: 'speed', name: 'Rocket Mittens', desc: '+5% run speed', cost: 80, max: 2 },
  { id: 'coyote', name: 'Sticky Soles', desc: 'more late-jump forgiveness', cost: 60, max: 1 },
  { id: 'hat_santa', name: 'Santa Hat', desc: 'cosmetic', cost: 40, max: 1 }, { id: 'hat_antlers', name: 'Antlers', desc: 'cosmetic', cost: 60, max: 1 },
  { id: 'hat_wizard', name: 'Wizard Hat', desc: 'cosmetic', cost: 80, max: 1 }, { id: 'hat_crown', name: 'Golden Crown', desc: 'cosmetic', cost: 120, max: 1 },
];
const def: GameDef = {
  id: 'express', title: 'North Pole Express', tagline: 'Deliver every gift. Dash, glide and stomp your way home.', color: '#2a3a90', theme: 'express',
  story: [
    'The sleigh broke down over the Frostbound Mountains, and every gift in Santa\'s sack has scattered across six frozen lands.',
    'You are Pip, the smallest snowman in the workshop, and also the fastest. Run, double-jump, slide, glide and stomp through 30 levels to bring the gifts back.',
    'At the end of each land waits a guardian who does not want you through. Reach the chimney at the end of each level. Merry Christmas is at stake!',
  ],
  ending: [
    'The final guardian crumbles into snowflakes, and the last chimney glows warm beneath the northern lights.',
    'Santa takes the sack, counts every gift twice, and finds none missing. "Even the smallest snowman can carry Christmas," he says.',
    'Pip tips a tiny hat. Somewhere above, bells ring. The Express is running again.',
  ],
  controls: ['Arrows / WASD: run', 'Space or Up: jump (again in air: double jump)', 'Hold jump while falling: glide', 'Down while running: slide', 'Stomp enemies from above', 'Esc / P: pause'],
  campaignLevels: 30, levelName: lvName,
  goal: (i) => (i % LPW === LPW - 1 ? 'Dodge the boss, wait until it is dazed, then stomp its head.' : 'Reach the goal on the right. Collect gifts for stars.'),
  levelIntro: (i) => (i % LPW === LPW - 1 ? `Boss fight! ${WORLDS[Math.floor(i / LPW)].boss} blocks the way. Wait until it is dazed, then stomp its head.` : `${WORLDS[Math.floor(i / LPW)].blurb} Collect at least 80% of the gifts for a bonus star, and beat the par time for another.`),
  levelMinutes: (i) => (i % LPW === LPW - 1 ? 2.6 : 1.6) + Math.floor(i / LPW) * 0.05,
  shop, createLevel: (c) => new Run(c),
  emblem(g, x, y, t) { drawSnowman(g, x, y + 90, 2.8, { hat: 'beanie', hatColor: pal.red, scarf: pal.good, accent: '#fff', mood: 'grin', armAngle: 1.2, tilt: Math.sin(t * 6) * 0.05, lift: Math.abs(Math.sin(t * 3)) * 30 }); },
};
export default def;
