import { GameDef, LevelRun, LevelCtx, ShopItem } from '../engine/shell';
import { W, H, TAU, clamp, dist, mulberry32, rr, ri, pick, Rng, rand } from '../engine/util';
import { pal, drawSnowman, drawTree, drawGift, drawStar, sky, rrect, blob, eyes, horn, wing, fangs } from '../engine/gfx';
import { text, panel, bar, hearts, hudStrip } from '../engine/ui';
import type { Engine } from '../engine/engine';

interface Perk { id: string; name: string; desc: string; tag: string; max: number }
const PERKS: Perk[] = [
  { id: 'rate', name: 'Quick Throws', desc: '+20% fire rate', tag: 'core', max: 3 }, { id: 'dmg', name: 'Packed Snow', desc: '+30% damage', tag: 'core', max: 3 },
  { id: 'multi', name: 'Triple Toss', desc: '+1 side snowball per stack', tag: 'core', max: 3 }, { id: 'pierce', name: 'Icicle Shots', desc: 'snowballs pierce +1 enemy', tag: 'frost', max: 2 },
  { id: 'homing', name: 'Jingle Seekers', desc: 'snowballs curve toward enemies', tag: 'bell', max: 2 }, { id: 'frost', name: 'Frostbite', desc: 'hits slow enemies', tag: 'frost', max: 2 },
  { id: 'chain', name: 'Static Sparkles', desc: 'kills arc to nearby enemies', tag: 'sparkle', max: 2 }, { id: 'burn', name: 'Cocoa Splash', desc: 'hits set enemies smoldering', tag: 'cocoa', max: 2 },
  { id: 'orbit', name: 'Orbiting Baubles', desc: '+2 baubles that shred contact', tag: 'sparkle', max: 3 }, { id: 'shield', name: 'Candy Shield', desc: 'absorbs a hit, recharges', tag: 'cocoa', max: 2 },
  { id: 'hp', name: 'Warm Scarf', desc: '+1 max heart and heal 1', tag: 'core', max: 3 }, { id: 'dash', name: 'Quick Dash', desc: 'dash recharges faster', tag: 'bell', max: 2 },
  { id: 'magnet', name: 'Gift Magnet', desc: 'collect pickups from afar', tag: 'core', max: 3 }, { id: 'bomb', name: 'Star Forge', desc: 'Star Burst charges faster', tag: 'sparkle', max: 2 },
  { id: 'gift', name: 'Generous Giver', desc: 'deliveries heal & charge more', tag: 'bell', max: 2 }, { id: 'crit', name: 'Lucky Star', desc: '+15% crit (x2 damage)', tag: 'sparkle', max: 3 },
];
const shop: ShopItem[] = [
  { id: 'hp', name: 'Plush Seats', desc: '+1 starting heart', cost: 70, max: 3 }, { id: 'dmg', name: 'Sharper Snow', desc: '+10% damage', cost: 70, max: 3 },
  { id: 'rate', name: 'Oiled Cannon', desc: '+8% fire rate', cost: 70, max: 3 }, { id: 'perk4', name: 'Fourth Option', desc: 'perk choices show 4 cards', cost: 140, max: 1 },
  { id: 'reroll', name: 'Reroll Dice', desc: '+1 reroll per run', cost: 90, max: 2 }, { id: 'coin', name: 'Coin Purse', desc: '+15% coins', cost: 80, max: 3 },
  { id: 'start', name: 'Head Start', desc: 'begin each run with a free perk', cost: 110, max: 2 }, { id: 'skin', name: 'Golden Sleigh', desc: 'cosmetic', cost: 100, max: 1 },
];
const BIOMES = [
  { name: 'Sleepy Village', sky: ['#070f2a', '#1f3566'], ground: '#cfe2fb', accent: '#ffd36b', boss: 'Chimney Imp King' },
  { name: 'Whispering Pines', sky: ['#05142a', '#14485a'], ground: '#bcd9e0', accent: '#3be3c5', boss: 'Pine Troll Mech' },
  { name: 'Glacier Spires', sky: ['#0a0a2e', '#3a3a8a'], ground: '#d6e4ff', accent: '#a8d8ff', boss: 'Frost Wyrm' },
  { name: 'Aurora Sky', sky: ['#05031a', '#4a2a7a'], ground: '#8a6ad0', accent: '#ff8fb8', boss: 'Krampus, Lord of Coal' },
];
const RUN_NAMES = ['Run 1: Silent Night', 'Run 2: Frozen Bells', 'Run 3: Coal Storm', 'Run 4: The Longest Night'];
const RUN_INTROS = [
  'Santa\'s sleigh is grounded. You fly instead: mouse to aim and fire, WASD to steer, Space over a chimney to drop a gift. Survive four regions and a boss at the end of each.',
  'The gremlins are organized now. Waves are bigger, and the bosses have learned new tricks. Choose your perks wisely: they only last one run.',
  'Coal clouds roll in. Expect denser bullet patterns. Use your dash (Shift/K) to slip through gaps, and Star Burst (E or right-click) to clear a screen.',
  'The last flight. Everything you have learned is needed. Deliver the final gifts and end the Longest Night.',
];
interface En { x: number; y: number; vx: number; vy: number; hp: number; max: number; r: number; kind: string; t: number; cd: number; slow: number; burn: number; flash: number; ox: number; ground: boolean; boss: boolean; phase: number; pat: number; pt: number; seed: number; dead: boolean; val: number }
interface Sh { x: number; y: number; vx: number; vy: number; dmg: number; pierce: number; homing: number; hits: Set<En>; r: number; life: number; crit: boolean }
interface Bu { gz?: boolean; x: number; y: number; vx: number; vy: number; r: number; col: string; life: number; grav?: number }
interface Pick { x: number; y: number; vy: number; kind: 'coin' | 'heart' | 'star'; t: number }
interface Chim { x: number; y: number; done: boolean; missed: boolean; w: number }
interface Spawn { t: number; kind: string; x?: number; n?: number }

class Run implements LevelRun {
  state: 'playing' | 'won' | 'lost' = 'playing'; coins = 0; stars = 0; summary: string[] = []; bloom = 0.5;
  e: Engine; c: LevelCtx; rng: Rng;
  px = W / 2; py = H - 130; vx = 0; vy = 0; hp: number; maxHp: number; inv = 0; dashT = 0; dashCd = 0; fireCd = 0; shield = 0; shieldT = 0; ult = 0; orbit = 0; bank = 0;
  perks: Record<string, number> = {}; biome = 0; bt = 0; scroll = 0; time = 0; spawns: Spawn[] = []; ens: En[] = []; shots: Sh[] = []; bul: Bu[] = []; picks: Pick[] = []; chims: Chim[] = []; gifts: { x: number; y: number; vy: number; tgt: Chim | null }[] = [];
  boss: En | null = null; bossT = 0; choosing: Perk[] | null = null; rerolls: number; chooseFor = 0; damageTaken = 0; delivered = 0; chimTotal = 0; kills = 0; diffHp: number; scale: number; msg = ''; msgT = 0; bgSnow: { x: number; y: number; s: number }[] = [];
  gain: number; dmgBase: number; rateBase: number; trail: { x: number; y: number; t: number }[] = []; golden: boolean; hint = ''; hintT = 0; cx = 0; endT = 0; mouseMoved = false;
  constructor(c: LevelCtx) {
    this.c = c; this.e = c.engine; this.rng = mulberry32(c.seed * 17 + 3); const o = c.profile.owned;
    this.maxHp = 5 + (o.hp ?? 0) + (c.diff === 0 ? 2 : c.diff === 2 ? -1 : 0); this.hp = this.maxHp; this.rerolls = 1 + (o.reroll ?? 0);
    this.diffHp = [0.8, 1, 1.25][c.diff] * (1 + c.level * 0.3); this.scale = 1 + c.level * 0.2;
    this.gain = 1 + (o.coin ?? 0) * 0.15; this.dmgBase = 1 + (o.dmg ?? 0) * 0.1; this.rateBase = 1 + (o.rate ?? 0) * 0.08; this.golden = !!o.skin;
    this.startBiome(0);
    if (o.start) for (let i = 0; i < o.start; i++) this.applyPerk(pick(this.rng, PERKS.filter((p) => !['hp', 'magnet'].includes(p.id))).id, true);
    this.openChoice(); this.hint = c.level === 0 ? 'Mouse: aim and hold click to fire · WASD: steer · Space: drop gift on a chimney · Shift/K: dash · E / right-click: Star Burst' : ''; this.hintT = 10;
    this.e.music('sleigh', 0.4);
  }
  startBiome(b: number) {
    this.biome = b; this.bt = 0; this.spawns = []; this.boss = null; this.bossT = 0; const r = this.rng, dens = 1 + b * 0.18 + this.c.level * 0.15;
    const pats = [['line', 'vee', 'dive'], ['line', 'vee', 'dive', 'turret', 'bomber'], ['vee', 'dive', 'turret', 'bomber', 'swarm'], ['vee', 'dive', 'bomber', 'swarm', 'ring', 'turret']][b];
    let t = 3; while (t < 150) { this.spawns.push({ t, kind: pick(r, pats), x: rr(r, 120, W - 120), n: ri(r, 4, 7) }); t += rr(r, 3.2, 5.6) / dens; }
    let ct = 2; while (ct < 148) { this.spawns.push({ t: ct, kind: 'chimney', x: rr(r, 100, W - 100) }); ct += rr(r, 3, 5); }
    this.spawns.push({ t: 155, kind: 'boss' }); this.spawns.sort((a, b2) => a.t - b2.t);
    this.chims = []; this.msg = `${BIOMES[b].name}`; this.msgT = 3; this.e.music('sleigh', 0.4 + b * 0.12);
  }
  pk(id: string) { return this.perks[id] ?? 0; }
  applyPerk(id: string, quiet = false) { this.perks[id] = this.pk(id) + 1; if (id === 'hp') { this.maxHp++; this.hp = Math.min(this.maxHp, this.hp + 1); } if (id === 'shield') { this.shield = 1; }
    if (!this.syn1 && this.pk('frost') && this.pk('burn')) { this.syn1 = true; this.msg = 'Synergy: Steam! Slowed + burning foes take +50%'; this.msgT = 3.5; this.e.audio.sfx('win'); } if (!quiet) this.e.audio.sfx('upgrade'); }
  openChoice() {
    const opts = PERKS.filter((p) => this.pk(p.id) < p.max), n = this.c.profile.owned.perk4 ? 4 : 3, out: Perk[] = [];
    while (out.length < n && opts.length) out.push(opts.splice(ri(Math.random, 0, opts.length - 1), 1)[0]);
    this.choosing = out;
  }
  update(dt: number) {
    const e = this.e, inp = e.input; this.msgT -= dt; this.hintT -= dt;
    if (this.choosing) {
      if (inp.mclick) { const n = this.choosing.length, w = 270, x0 = W / 2 - (n * (w + 16)) / 2; for (let i = 0; i < n; i++) { const x = x0 + i * (w + 16); if (inp.mx > x && inp.mx < x + w && inp.my > 220 && inp.my < 520) { this.applyPerk(this.choosing[i].id); this.choosing = null; return; } } if (this.rerolls > 0 && inp.mx > W / 2 - 100 && inp.mx < W / 2 + 100 && inp.my > 560 && inp.my < 610) { this.rerolls--; this.openChoice(); e.audio.sfx('click'); } }
      for (let i = 0; i < 4; i++) if (inp.keyBuf.has(`Digit${i + 1}`) && this.choosing[i]) { this.applyPerk(this.choosing[i].id); this.choosing = null; return; }
      return;
    }
    if (this.state !== 'playing') return;
    if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) this.finish(true); this.updateWorld(dt, true); return; }
    this.time += dt; this.bt += dt; this.scroll += dt * (110 + this.biome * 12);
    this.inv = Math.max(0, this.inv - dt); this.dashCd = Math.max(0, this.dashCd - dt); this.dashT = Math.max(0, this.dashT - dt); this.fireCd -= dt;
    // movement
    const ax = inp.axisX(), ay = inp.axisY(), len = Math.hypot(ax, ay) || 1, sp = this.dashT > 0 ? 900 : 380;
    this.vx += ((ax / len) * sp - this.vx) * Math.min(1, 12 * dt); this.vy += ((ay / len) * sp - this.vy) * Math.min(1, 12 * dt);
    if (this.dashT <= 0 && inp.pressed('alt') && this.dashCd <= 0) { this.dashT = 0.18; this.inv = Math.max(this.inv, 0.35); this.dashCd = 4 - this.pk('dash') * 1.1; const dx = ax || (Math.random() < 0.5 ? 1 : -1), dy = ay; const l = Math.hypot(dx, dy) || 1; this.vx = (dx / l) * 900; this.vy = (dy / l) * 900; e.audio.sfx('jingle'); e.fx.burst(this.px, this.py, 14, { color: pal.gold, shape: 'star', speed: 200, size: 4, max: 0.5 }); }
    this.px = clamp(this.px + this.vx * dt, 40, W - 40); this.py = clamp(this.py + this.vy * dt, 120, H - 50);
    this.trail.push({ x: this.px, y: this.py + 20, t: 0 }); for (const t of this.trail) t.t += dt; this.trail = this.trail.filter((t) => t.t < 0.5);
    // fire
    if (inp.keyBuf.has('KeyT')) { this.autoFire = !this.autoFire; e.say(this.autoFire ? 'Auto-fire ON (T)' : 'Auto-fire OFF (T)'); }
    const firing = inp.mdown || inp.down('fire') || this.autoFire;
    if (firing && this.fireCd <= 0) this.fire();
    if (inp.pressed('jump')) this.dropGift();
    if ((inp.rclick || inp.keyBuf.has('KeyE')) && this.ult >= 1) this.starBurst();
    // shield regen
    if (this.pk('shield') && this.shield < 1) { this.shieldT += dt; if (this.shieldT > 13 - this.pk('shield') * 3) { this.shield = 1; this.shieldT = 0; e.audio.sfx('upgrade', 1.5); } }
    this.orbit += dt * 3.5;
    this.updateWorld(dt, false);
    // timeline
    while (this.spawns.length && this.spawns[0].t <= this.bt) this.spawnEv(this.spawns.shift()!);
    e.audio.setIntensity(clamp(0.35 + this.biome * 0.12 + (this.boss ? 0.25 : 0), 0, 1));
    if (this.hp <= 0) this.finish(false);
  }
  pauseLines() { const l = Object.entries(this.perks).filter(([, n]) => n > 0).map(([id, n]) => `${PERKS.find((x) => x.id === id)!.name}${n > 1 ? ` x${n}` : ''}`); return [l.length ? `Perks: ${l.slice(0, 5).join(', ')}${l.length > 5 ? '…' : ''}` : 'No perks yet', `Region ${Math.min(4, this.biome + 1)}/4 · hearts ${this.hp}/${this.maxHp}`]; }
  fire() {
    const e = this.e, rate = 5.5 * this.rateBase * (1 + 0.2 * this.pk('rate')); this.fireCd = 1 / rate; this.recoil = 1;
    let ax = e.input.mx - this.px, ay = e.input.my - (this.py - 20); if (ay > -20) { ax = 0; ay = -1; } const l = Math.hypot(ax, ay) || 1, ang = Math.atan2(ay, ax);
    const n = 1 + this.pk('multi'), spread = 0.18;
    for (let i = 0; i < n; i++) { const a = ang + (i - (n - 1) / 2) * spread; const crit = Math.random() < 0.05 + 0.15 * this.pk('crit'); this.shots.push({ x: this.px + Math.cos(a) * 20, y: this.py - 24, vx: Math.cos(a) * 760, vy: Math.sin(a) * 760, dmg: (1 * this.dmgBase * (1 + 0.3 * this.pk('dmg'))) * (crit ? 2 : 1), pierce: this.pk('pierce'), homing: this.pk('homing'), hits: new Set(), r: crit ? 9 : 7, life: 1.4, crit }); }
    if (Math.random() < 0.4) e.audio.sfx('throw', 1.3); void l;
  }
  dropGift() {
    const e = this.e; const c = this.chims.find((ch) => !ch.done && Math.abs(ch.x - this.px) < 46 && Math.abs(ch.y - this.py) < 130 && ch.y < this.py + 20);
    this.gifts.push({ x: this.px, y: this.py, vy: 120, tgt: c ?? null }); e.audio.sfx('place');
  }
  starBurst() {
    const e = this.e; this.ult = 0; this.inv = Math.max(this.inv, 1.2); e.shake(16); e.audio.sfx('boom'); e.fx.burst(this.px, this.py, 60, { color: pal.gold, shape: 'star', speed: 600, size: 8, max: 0.8, grav: 0 });
    this.bul = []; for (const en of this.ens) { if (en.dead) continue; en.hp -= en.boss ? 12 * this.scale : 12; en.flash = 0.2; if (en.hp <= 0) this.killEn(en); }
  }
  spawnEv(s: Spawn) {
    const r = this.rng, hp = (b: number) => b * this.diffHp * (1 + this.biome * 0.2);
    const mk = (o: Partial<En>): En => ({ x: 0, y: -40, vx: 0, vy: 90, hp: 3, max: 3, r: 16, kind: 'bat', t: 0, cd: rr(r, 0.5, 2), slow: 0, burn: 0, flash: 0, ox: 0, ground: false, boss: false, phase: 0, pat: 0, pt: 0, seed: r(), dead: false, val: 1, ...o });
    const add = (o: Partial<En>) => { const en = mk(o); en.max = en.hp; this.ens.push(en); };
    switch (s.kind) {
      case 'line': for (let i = 0; i < (s.n ?? 5); i++) add({ x: s.x!, ox: s.x!, y: -30 - i * 55, hp: hp(2.2), kind: 'bat', vy: 140, r: 15 }); break;
      case 'vee': { const n = s.n ?? 5, cx = s.x!; for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2; add({ x: cx + k * 55, y: -30 - Math.abs(k) * 45, hp: hp(2), kind: 'drone', vy: 150, vx: 0, r: 14 }); } break; }
      case 'dive': for (let i = 0; i < 2; i++) add({ x: i ? W - 40 : 40, y: -30 - i * 40, hp: hp(4.5), kind: 'glider', vx: i ? -90 : 90, vy: 170, r: 18, cd: 1 + i * 0.4 }); break;
      case 'bomber': { const left = r() < 0.5; add({ x: left ? -40 : W + 40, y: rr(r, 90, 260), hp: hp(9), kind: 'bomber', vx: left ? 130 : -130, vy: 0, r: 24, cd: 0.8 }); break; }
      case 'turret': for (let i = 0; i < 2; i++) add({ x: rr(r, 120, W - 120), y: -30 - i * 120, hp: hp(5), kind: 'turret', vy: 0, ground: true, r: 20 }); break;
      case 'swarm': for (let i = 0; i < 8; i++) add({ x: rr(r, 60, W - 60), y: -30 - i * 40, hp: hp(1.5), kind: 'drone', vy: rr(r, 200, 280), r: 12 }); break;
      case 'ring': add({ x: s.x!, y: -40, hp: hp(11), kind: 'wraith', vy: 70, r: 26, cd: 1.5 }); break;
      case 'chimney': this.chims.push({ x: s.x!, y: -60, done: false, missed: false, w: 30 }); this.chimTotal++; break;
      case 'boss': { const hpb = [90, 130, 180, 270][this.biome] * this.diffHp * (1 + this.c.level * 0.1); const b = mk({ x: W / 2, ox: W / 2, y: -120, hp: hpb, kind: 'boss', vy: 90, r: 52, boss: true, cd: 2.5 }); b.max = b.hp; this.ens.push(b); this.boss = b; this.msg = `${BIOMES[this.biome].boss}!`; this.msgT = 3; this.e.audio.sfx('boom'); break; }
    }
  }
  killEn(en: En) {
    if (en.dead) return; en.dead = true; this.kills++; const e = this.e;
    e.fx.burst(en.x, en.y, en.boss ? 80 : 14, { color: '#f4f9ff', speed: en.boss ? 500 : 220, grav: 200, size: en.boss ? 8 : 5 }); e.fx.sparkle(en.x, en.y, pal.gold, en.boss ? 30 : 6); e.audio.sfx(en.boss ? 'boom' : 'pop'); if (en.boss) e.shake(24);
    const n = en.boss ? 20 : Math.random() < 0.55 ? 1 : 0; for (let i = 0; i < n; i++) this.picks.push({ x: en.x + rr(Math.random, -20, 20), y: en.y, vy: rr(Math.random, -80, 40), kind: 'coin', t: 0 });
    if (!en.boss && Math.random() < 0.04) this.picks.push({ x: en.x, y: en.y, vy: 40, kind: 'heart', t: 0 });
    this.ult = Math.min(1, this.ult + (en.boss ? 0.3 : 0.012) * (1 + this.pk('bomb') * 0.5));
    if (this.pk('chain')) { let n2 = 0; for (const o of this.ens) if (!o.dead && o !== en && dist(o.x, o.y, en.x, en.y) < 150 && n2 < 2 + this.pk('chain')) { n2++; o.hp -= 2 * this.pk('chain') * this.dmgBase; o.flash = 0.1; e.fx.burst((o.x + en.x) / 2, (o.y + en.y) / 2, 4, { color: '#fff3a8', size: 3, speed: 60 }); if (o.hp <= 0) this.killEn(o); } }
    this.streak++; this.streakT = 2.5; if (this.streak % 10 === 0) { this.bank += 5; e.fx.popup(this.px, this.py - 70, `Streak x${this.streak} +5`, pal.gold, 22); }
    if (en.boss) { this.msg = 'Region cleared!'; this.msgT = 2.5; this.picks.push({ x: en.x, y: en.y, vy: 30, kind: 'heart', t: 0 }); this.bul = []; for (const o of this.ens) if (o !== en && !o.dead) { o.dead = true; e.fx.burst(o.x, o.y, 8, { color: '#f4f9ff', speed: 200, grav: 200 }); } if (this.biome >= 3) { this.endT = 3; e.audio.sfx('win'); } else { this.biome++; this.chooseNext = true; } }
  }
  chooseNext = false; syn1 = false; streak = 0; streakT = 0; autoFire = false; hurtFlash = 0; recoil = 0;
  hurt() {
    if (this.inv > 0 || this.state !== 'playing') return; const e = this.e;
    if (this.shield > 0) { this.shield = 0; this.shieldT = 0; this.inv = 1; e.audio.sfx('error'); e.fx.burst(this.px, this.py - 20, 14, { color: pal.pink, speed: 200 }); return; }
    this.hp--; this.damageTaken++; this.inv = 1.6; this.hurtFlash = 0.35; e.shake(14); e.hitstop(0.06); e.audio.sfx('hurt'); e.fx.burst(this.px, this.py, 20, { color: '#f4f9ff', speed: 300, grav: 300 }); this.bul = this.bul.filter((b) => dist(b.x, b.y, this.px, this.py) > 90);
  }
  updateWorld(dt: number, ending: boolean) {
    const e = this.e;
    // enemies
    for (const en of this.ens) {
      if (en.dead) continue; en.t += dt; en.flash = Math.max(0, en.flash - dt); en.slow = Math.max(0, en.slow - dt);
      if (en.burn > 0) { en.burn -= dt; en.hp -= dt * (0.8 + this.pk('burn') * 0.7) * (en.slow > 0 && this.pk('frost') ? 1.6 : 1); if (en.hp <= 0) { this.killEn(en); continue; } }
      const k = en.slow > 0 ? 0.55 : 1; en.cd -= dt * k;
      if (en.ground) en.y += (110 + this.biome * 12) * dt; else if (en.kind === 'bat') { en.y += en.vy * k * dt; en.x = en.ox + Math.sin(en.t * 3 + en.seed * 6) * 110; } else if (en.kind === 'boss') { this.bossAI(en, dt); } else if (en.kind === 'wraith') { en.y += (en.y < 180 ? en.vy : 45) * k * dt; en.x += Math.sin(en.t) * 40 * dt; } else { en.x += en.vx * k * dt; en.y += en.vy * k * dt; }
      if (!en.ground && en.kind === 'glider') { en.vx += (this.px - en.x) * 0.4 * dt; en.vx = clamp(en.vx, -140, 140); }
      if (!ending && en.cd <= 0 && en.y > 20 && en.y < H - 100 && !en.boss) {
        const a = Math.atan2(this.py - en.y, this.px - en.x);
        if (en.kind === 'glider') { en.cd = 1.8; this.shotAt(en.x, en.y, a, 260); }
        else if (en.kind === 'turret') { en.cd = 2.2; for (let i = -1; i <= 1; i++) this.shotAt(en.x, en.y, a + i * 0.22, 230); }
        else if (en.kind === 'bomber') { en.cd = 0.55; this.bul.push({ x: en.x, y: en.y + 10, vx: 0, vy: 160, r: 9, col: '#333', life: 5, grav: 160 }); }
        else if (en.kind === 'wraith') { en.cd = 2.4; for (let i = 0; i < 12; i++) this.shotAt(en.x, en.y, (i / 12) * TAU + en.t, 170); }
        else if (en.kind === 'drone' && Math.random() < 0.002 + this.c.level * 0.001) this.shotAt(en.x, en.y, a, 220);
      }
      if (en.y > H + 60 || en.x < -120 || en.x > W + 120) { en.dead = true; en.hp = 0; continue; }
      if (!ending && !en.ground && dist(en.x, en.y, this.px, this.py) < en.r + 12 && !en.boss) { this.hurt(); }
      if (!ending && en.boss && dist(en.x, en.y, this.px, this.py) < en.r + 8) this.hurt();
    }
    this.ens = this.ens.filter((en) => !en.dead);
    if (this.boss && this.boss.dead) this.boss = null;
    // orbit baubles
    const nb = this.pk('orbit') * 2; for (let i = 0; i < nb; i++) { const a = this.orbit + (i / nb) * TAU, ox = this.px + Math.cos(a) * 54, oy = this.py - 10 + Math.sin(a) * 54; for (const en of this.ens) if (!en.dead && dist(ox, oy, en.x, en.y) < en.r + 10) { en.hp -= 6 * dt * this.dmgBase; en.flash = 0.05; if (en.hp <= 0) this.killEn(en); } for (const b of this.bul) if (dist(ox, oy, b.x, b.y) < b.r + 10) b.life = 0; }
    // shots
    for (const s of this.shots) {
      s.life -= dt;
      if (s.homing) { let best: En | null = null, bd = 1e9; for (const en of this.ens) { if (en.dead || s.hits.has(en)) continue; const d = dist(en.x, en.y, s.x, s.y); if (d < bd && d < 420) { bd = d; best = en; } } if (best) { const sp = Math.hypot(s.vx, s.vy), want = Math.atan2(best.y - s.y, best.x - s.x), cur = Math.atan2(s.vy, s.vx); let df = want - cur; df = Math.atan2(Math.sin(df), Math.cos(df)); const na = cur + clamp(df, -4.5 * s.homing * dt, 4.5 * s.homing * dt); s.vx = Math.cos(na) * sp; s.vy = Math.sin(na) * sp; } }
      s.x += s.vx * dt; s.y += s.vy * dt; if (s.y < -20 || s.x < -20 || s.x > W + 20) s.life = 0;
      for (const en of this.ens) if (!en.dead && !s.hits.has(en) && dist(en.x, en.y, s.x, s.y) < en.r + s.r) {
        s.hits.add(en); let d = s.dmg; if (this.pk('frost') && en.slow > 0 && this.pk('burn') && en.burn > 0) d *= 1.5;
        en.hp -= d; en.flash = 0.08; if (this.pk('frost')) en.slow = 1.5 + this.pk('frost'); if (this.pk('burn')) en.burn = 2 + this.pk('burn');
        e.fx.snowPuff(s.x, s.y, 3, 3); if (s.crit) e.fx.popup(s.x, s.y - 10, 'CRIT', pal.gold, 16); if (Math.random() < 0.3) e.audio.sfx('hit', 1.5);
        if (en.hp <= 0) this.killEn(en); if (s.hits.size > s.pierce) { s.life = 0; break; }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    // bullets
    this.hurtFlash = Math.max(0, this.hurtFlash - dt); this.recoil = Math.max(0, this.recoil - dt * 8); this.streakT -= dt; if (this.streakT <= 0) this.streak = 0;
    for (const b of this.bul) { if (!b.gz && !ending) { const dd = dist(b.x, b.y, this.px, this.py - 6); if (dd < b.r + 26 && dd > b.r + 9) { b.gz = true; this.ult = Math.min(1, this.ult + 0.004 * (1 + this.pk('bomb') * 0.5)); e.fx.burst(b.x, b.y, 2, { color: '#fff', size: 2, speed: 60, max: 0.3 }); } } b.life -= dt; if (b.grav) b.vy += b.grav * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > H + 20 || b.y < -40 || b.x < -40 || b.x > W + 40) b.life = 0; if (!ending && dist(b.x, b.y, this.px, this.py - 6) < b.r + 8) { b.life = 0; this.hurt(); } }
    this.bul = this.bul.filter((b) => b.life > 0);
    // chimneys scroll & gifts
    for (const ch of this.chims) { ch.y += (110 + this.biome * 12) * dt; if (ch.y > H + 40 && !ch.done) ch.missed = true; }
    this.chims = this.chims.filter((c) => c.y < H + 60);
    for (const g of this.gifts) { g.vy += 500 * dt; g.y += g.vy * dt; if (g.tgt) { g.x += (g.tgt.x - g.x) * Math.min(1, 6 * dt); if (g.y >= g.tgt.y - 10 && !g.tgt.done) { g.tgt.done = true; this.deliver(g.tgt); g.y = H + 99; } } }
    this.gifts = this.gifts.filter((g) => g.y < H + 40);
    // pickups
    for (const p of this.picks) { p.t += dt; p.vy += 120 * dt; p.y += Math.min(p.vy, 140) * dt; const d = dist(p.x, p.y, this.px, this.py), mag = 60 + this.pk('magnet') * 70; if (d < mag) { p.x += (this.px - p.x) / (d || 1) * 420 * dt; p.y += (this.py - p.y) / (d || 1) * 420 * dt; } if (d < 28) { p.t = -9; if (p.kind === 'coin') { this.bank++; e.audio.sfx('coin', 1 + (this.bank % 5) * 0.05); } else if (p.kind === 'heart') { this.hp = Math.min(this.maxHp, this.hp + 1); e.audio.sfx('upgrade'); } } }
    this.picks = this.picks.filter((p) => p.t > -5 && p.y < H + 20);
    if (this.chooseNext && this.ens.length === 0 && this.bul.length === 0) { this.chooseNext = false; this.startBiome(this.biome); this.openChoice(); this.hp = Math.min(this.maxHp, this.hp + 1); }
  }
  deliver(c: Chim) {
    const e = this.e; this.delivered++; const gv = 1 + this.pk('gift') * 0.6; this.bank += Math.round(5 * gv); this.ult = Math.min(1, this.ult + 0.05 * gv * (1 + this.pk('bomb') * 0.5)); if (this.pk('gift') && Math.random() < 0.25 * this.pk('gift')) this.hp = Math.min(this.maxHp, this.hp + 1);
    e.audio.sfx('win'); e.fx.sparkle(c.x, c.y, pal.gold, 20); e.fx.popup(c.x, c.y - 30, 'Delivered!', pal.gold, 22);
  }
  shotAt(x: number, y: number, a: number, sp: number) { this.bul.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 7, col: '#ff6f5a', life: 6 }); }
  bossAI(b: En, dt: number) {
    const k = b.slow > 0 ? 0.6 : 1; b.pt += dt * k; const frac = b.hp / b.max; b.phase = frac > 0.66 ? 0 : frac > 0.33 ? 1 : 2;
    if (b.y < 170) { b.y += 90 * dt; return; }
    b.x = W / 2 + Math.sin(b.t * (0.5 + b.phase * 0.2)) * 380; b.y = 170 + Math.sin(b.t * 0.9) * 30;
    b.cd -= 0; const mix = [['aimed', 'ring', 'rain'], ['rain', 'spiral', 'aimed'], ['spiral', 'ring', 'charge'], ['aimed', 'spiral', 'ring', 'rain', 'charge']][this.biome];
    if (b.cd <= 0 && b.pat >= 0 && b.pt > 0) { const kind = mix[Math.floor(Math.random() * mix.length)]; b.pat = mix.indexOf(kind); b.cd = (kind === 'spiral' ? 3.4 : kind === 'rain' ? 2.4 : 2.0) - b.phase * 0.25; b.pt = 0; (b as any).kind2 = kind; (b as any).n = 0; }
    const kind = (b as any).kind2 as string, a = Math.atan2(this.py - b.y, this.px - b.x), sc = 1 + this.c.level * 0.15 + this.biome * 0.1;
    const every = (iv: number) => { const n = Math.floor(b.pt / iv); const hit = n > ((b as any).n ?? 0); if (hit) (b as any).n = n; return hit; };
    if (kind === 'aimed' && every(0.5)) for (let i = -2 - b.phase; i <= 2 + b.phase; i++) this.shotAt(b.x, b.y + 20, a + i * 0.16, 250 * sc);
    else if (kind === 'ring' && every(0.7)) { const n = 16 + b.phase * 4; for (let i = 0; i < n; i++) this.shotAt(b.x, b.y, (i / n) * TAU + b.t, 190 * sc); }
    else if (kind === 'spiral' && every(0.07)) { const ang = b.t * 3.2; this.shotAt(b.x, b.y, ang, 210 * sc); this.shotAt(b.x, b.y, ang + Math.PI, 210 * sc); if (b.phase > 0) this.shotAt(b.x, b.y, ang + Math.PI / 2, 210 * sc); }
    else if (kind === 'rain' && every(0.12)) { this.bul.push({ x: rr(Math.random, 40, W - 40), y: -10, vx: 0, vy: 260 * sc, r: 9, col: '#ffb0a0', life: 6 }); }
    else if (kind === 'charge') { if (b.pt < 1.0) { b.x += (this.px - b.x) * 0.02; } else if (b.pt < 1.9) { b.y += 560 * dt; } else if (b.pt < 3.0) { b.y -= 300 * dt; } }
  }
  finish(win: boolean) {
    this.state = win ? 'won' : 'lost';
    const base = Math.round((this.bank + this.delivered * 3) * this.gain);
    if (win) { const gr = this.chimTotal ? this.delivered / this.chimTotal : 1; this.stars = 1 + (gr >= 0.55 ? 1 : 0) + (this.damageTaken <= 6 ? 1 : 0); this.coins = base + 60 + this.stars * 20; }
    else this.coins = Math.round(base * 0.7);
    this.summary = [`${win ? 'Run complete!' : `Crashed in ${BIOMES[Math.min(this.biome, 3)].name}`} · ${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`, `Gifts delivered ${this.delivered}/${this.chimTotal} · Hits taken ${this.damageTaken} · Foes ${this.kills}`];
  }

  // ------------- draw
  draw(g: CanvasRenderingContext2D) {
    const e = this.e, B = BIOMES[Math.min(this.biome, 3)], t = this.time;
    sky(g, 'sl' + this.biome, B.sky[0], B.sky[1], t, true);
    this.drawGround(g, B, t);
    for (const c of this.chims) { g.fillStyle = '#6a2f26'; g.fillRect(c.x - 22, c.y - 26, 44, 46); g.fillStyle = '#fff'; g.fillRect(c.x - 26, c.y - 30, 52, 8); g.fillStyle = c.done ? pal.gold : '#222'; g.fillRect(c.x - 12, c.y - 22, 24, 22); if (!c.done) { g.strokeStyle = pal.gold; g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 6); g.lineWidth = 3; g.beginPath(); g.arc(c.x, c.y - 12, 34, 0, TAU); g.stroke(); g.globalAlpha = 1; } }
    { const ch = this.chims.filter((c) => !c.done && c.y > 40 && c.y < this.py + 20).sort((a, b) => Math.abs(a.x - this.px) - Math.abs(b.x - this.px))[0]; if (ch && Math.abs(ch.x - this.px) < 340) { const near = Math.abs(ch.x - this.px) < 46; text(g, near ? '▼ SPACE!' : '▼', ch.x, ch.y - 52 + Math.sin(this.time * 8) * 4, near ? 20 : 16, near ? pal.gold : 'rgba(255,255,255,.6)', 'center', true, true); } }
    for (const p of this.picks) { if (p.kind === 'coin') { g.fillStyle = pal.gold; g.beginPath(); g.arc(p.x, p.y, 6, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); } else { g.fillStyle = pal.bad; g.fillText('♥', p.x - 6, p.y + 6); } }
    for (const en of this.ens) this.drawEn(g, en, t);
    for (const gi of this.gifts) drawGift(g, gi.x, gi.y, 1);
    g.save(); g.globalCompositeOperation = 'lighter'; for (const tr of this.trail) { g.globalAlpha = (0.5 - tr.t) * 0.9; g.fillStyle = B.accent; g.beginPath(); g.arc(tr.x + rr(Math.random, -4, 4), tr.y, 7 * (1 - tr.t), 0, TAU); g.fill(); } g.restore(); g.globalAlpha = 1;
    { const ug = g.createRadialGradient(this.px, this.py + 30, 4, this.px, this.py + 30, 90); ug.addColorStop(0, 'rgba(255,200,120,.22)'); ug.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = ug; g.fillRect(this.px - 90, this.py - 60, 180, 180); }
    this.drawPlayer(g, t);
    g.save(); g.globalCompositeOperation = 'lighter'; for (const s of this.shots) { const hg = g.createRadialGradient(s.x, s.y, 1, s.x, s.y, s.r * 3.4); hg.addColorStop(0, s.crit ? 'rgba(255,211,107,.6)' : 'rgba(120,240,220,.5)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hg; g.fillRect(s.x - s.r * 3.4, s.y - s.r * 3.4, s.r * 6.8, s.r * 6.8); } for (const b of this.bul) { const hg = g.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 3); hg.addColorStop(0, 'rgba(255,90,70,.55)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hg; g.fillRect(b.x - b.r * 3, b.y - b.r * 3, b.r * 6, b.r * 6); } g.restore();
    for (const s of this.shots) { g.fillStyle = s.crit ? pal.gold : '#fff'; g.beginPath(); g.arc(s.x, s.y, s.r, 0, TAU); g.fill(); g.strokeStyle = pal.good; g.lineWidth = 2; g.stroke(); }
    for (const b of this.bul) { g.fillStyle = b.col; g.beginPath(); g.arc(b.x, b.y, b.r, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(b.x, b.y, b.r * 0.35, 0, TAU); g.fill(); }
    e.fx.draw(g); e.snow.draw(g, 60);
    this.drawHud(g, B);
    if (this.choosing) this.drawChoice(g);
    if (this.endT > 0) { g.fillStyle = `rgba(255,255,255,${(3 - this.endT) / 6})`; g.fillRect(0, 0, W, H); }
  }
  drawGround(g: CanvasRenderingContext2D, B: typeof BIOMES[number], t: number) {
    const off = this.scroll % 160; const rr2 = mulberry32(1234);
    g.fillStyle = B.ground; g.globalAlpha = 0.14; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    { const gg = g.createLinearGradient(0, 0, 0, H); gg.addColorStop(0, 'rgba(0,0,20,.35)'); gg.addColorStop(1, 'rgba(0,0,20,0)'); g.fillStyle = gg; g.fillRect(0, 0, W, H); }
    for (let row = -1; row < 6; row++) { const rowId = Math.floor(this.scroll / 160) - row; const r = mulberry32(rowId * 9973 + this.biome * 131); for (let i = 0; i < 6; i++) { const x = r() * W, y = off + row * 160 + r() * 140, k = r(); if (this.biome === 0) { g.fillStyle = '#5a3a3a'; g.fillRect(x - 28, y - 18, 56, 40); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 34, y - 14); g.lineTo(x, y - 40); g.lineTo(x + 34, y - 14); g.fill(); g.fillStyle = k > 0.4 ? pal.gold : '#222'; g.fillRect(x - 10, y - 4, 8, 10); g.fillRect(x + 6, y - 4, 8, 10); if (k > 0.4) { g.save(); g.globalCompositeOperation = 'lighter'; const wg = g.createRadialGradient(x, y + 2, 2, x, y + 2, 46); wg.addColorStop(0, 'rgba(255,200,100,.45)'); wg.addColorStop(1, 'rgba(255,200,100,0)'); g.fillStyle = wg; g.fillRect(x - 46, y - 44, 92, 92); g.restore(); } } else if (this.biome === 1) drawTree(g, x, y + 14, 1.1 + k * 0.5, true); else if (this.biome === 2) { g.fillStyle = '#bcd0f5'; g.beginPath(); g.moveTo(x - 40, y + 20); g.lineTo(x, y - 40 - k * 30); g.lineTo(x + 40, y + 20); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x - 14, y - 10); g.lineTo(x, y - 40 - k * 30); g.lineTo(x + 14, y - 10); g.fill(); } else { g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.ellipse(x, y, 60 + k * 40, 16, 0, 0, TAU); g.fill(); } } }
    // drifting cloud banks
    g.fillStyle = 'rgba(210,225,255,.09)'; for (let i = 0; i < 7; i++) { const cx = ((i * 260 + t * 6) % (W + 400)) - 200, cy = (((i * 131 + this.scroll * 0.55) % (H + 200))) - 100; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(cx + k * 50, cy + (k % 2) * 12, 90, 34, 0, 0, TAU); g.fill(); } }
    void rr2;
  }
  drawPlayer(g: CanvasRenderingContext2D, t: number) {
    if (this.inv > 0 && Math.floor(this.inv * 14) % 2 && this.dashT <= 0) return;
    const x = this.px, y = this.py, col = this.golden ? pal.gold : pal.red;
    if (this.pk('magnet')) { g.strokeStyle = 'rgba(255,211,107,.18)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 60 + this.pk('magnet') * 70, 0, TAU); g.stroke(); }
    if (this.dashT > 0) { g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const lx = x + rr(Math.random, -50, 50), ly = y + rr(Math.random, -40, 60); g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx - this.vx * 0.06, ly - this.vy * 0.06); g.stroke(); } g.strokeStyle = pal.good; g.beginPath(); g.arc(x, y, 46, 0, TAU); g.stroke(); }
    g.save(); g.translate(x, y + Math.sin(this.time * 3) * 3 + this.recoil * 3); g.rotate(clamp(this.vx * 0.0006, -0.25, 0.25));
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(0, 50, 40, 8, 0, 0, TAU); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(-40, 16); g.quadraticCurveTo(-46, 36, -30, 38); g.lineTo(36, 38); g.quadraticCurveTo(54, 36, 50, 8); g.lineTo(30, 14); g.lineTo(-30, 10); g.closePath(); g.fill(); g.strokeStyle = '#7a1a28'; g.lineWidth = 3; g.stroke();
    g.strokeStyle = pal.gold; g.lineWidth = 4; g.beginPath(); g.moveTo(-36, 44); g.quadraticCurveTo(0, 48, 46, 42); g.stroke();
    drawSnowman(g, 0, 20, 0.62, { hat: 'santa', hatColor: pal.red, scarf: pal.good, mood: 'grin', eyeDir: 0, armAngle: 1.2 });
    g.restore();
    if (this.pk('shield') && this.shield < 1) { g.strokeStyle = 'rgba(255,143,184,.5)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y + 6, 50, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(this.shieldT / (13 - this.pk('shield') * 3), 0, 1)); g.stroke(); }
    if (this.shield > 0) { g.strokeStyle = pal.pink; g.lineWidth = 4; g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y + 6, 50, 0, TAU); g.stroke(); g.globalAlpha = 1; }
    const nb = this.pk('orbit') * 2; for (let i = 0; i < nb; i++) { const a = this.orbit + (i / nb) * TAU; g.fillStyle = [pal.red, pal.gold, pal.teal][i % 3]; g.beginPath(); g.arc(x + Math.cos(a) * 54, y - 10 + Math.sin(a) * 54, 9, 0, TAU); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y + 6, 4, 0, TAU); g.fill(); g.strokeStyle = pal.red; g.lineWidth = 2; g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 2; g.beginPath(); g.arc(this.e.input.mx, this.e.input.my, 9, 0, TAU); g.stroke(); void t;
  }
  drawEn(g: CanvasRenderingContext2D, en: En, t: number) {
    g.save(); g.translate(en.x, en.y); if (en.flash > 0) g.filter = 'brightness(2)';
    const slow = en.slow > 0, col = en.boss ? '#6a2f50' : ({ bat: '#5a2a6a', drone: '#3a5a8a', glider: '#8a3a3a', bomber: '#4a4a55', turret: '#6a5a4a', wraith: '#4a3a7a' } as Record<string, string>)[en.kind] ?? '#555';
    g.lineWidth = 2.5;
    if (en.kind === 'bat') { const f = Math.sin(t * 18 + en.seed * 9) * 10; wing(g, -8, -2, 30, f, -1, col); wing(g, 8, -2, 30, f, 1, col); blob(g, 0, 0, 11, 13, col); horn(g, -6, -10, 9, 3, -2); horn(g, 6, -10, 9, 3, 2); eyes(g, 0, -2, 4, 3, 0, true, '#ff4a6a'); fangs(g, 0, 7, 4, 2); }
    else if (en.kind === 'drone') { blob(g, 0, 0, 13, 11, col); g.fillStyle = '#0a1230'; g.fillRect(-8, -3, 16, 6); g.fillStyle = '#ff5a5a'; g.fillRect(-6 + Math.sin(t * 6) * 4, -2, 4, 4); g.strokeStyle = '#a8d8ff'; g.lineWidth = 3; const r = t * 40; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * 16 - Math.cos(r) * 8, -11); g.lineTo(sx * 16 + Math.cos(r) * 8, -11); g.stroke(); g.fillStyle = '#7a8296'; g.fillRect(sx * 16 - 1.5, -11, 3, 7); } }
    else if (en.kind === 'glider') { blob(g, 0, 2, 9, 16, col); wing(g, -5, -2, 26, 0, -1, col); wing(g, 5, -2, 26, 0, 1, col); g.fillStyle = '#ffd36b'; g.beginPath(); g.moveTo(0, 20); g.lineTo(-4, 10); g.lineTo(4, 10); g.fill(); eyes(g, 0, -4, 3.5, 2.6, 0, true, '#ffb02a'); }
    else if (en.kind === 'bomber') { blob(g, 0, 0, 28, 16, col); g.fillStyle = 'rgba(255,255,255,.15)'; for (let i = -2; i <= 2; i++) g.fillRect(i * 9 - 2, -10, 4, 6); blob(g, 0, -15, 7, 6, '#9a9aa8'); g.fillStyle = '#222'; g.fillRect(-4, -26, 8, 8); g.fillStyle = '#ff7a2a'; g.fillRect(-2, -29 + Math.sin(t * 20) * 1.5, 4, 4); eyes(g, 0, 2, 9, 3.6, 0, true, '#ff4a4a'); g.fillStyle = '#111'; for (const sx of [-1, 1]) g.fillRect(sx * 18 - 3, 12, 6, 7); }
    else if (en.kind === 'turret') { blob(g, 0, 8, 24, 11, '#f4f9ff'); blob(g, 0, -2, 14, 14, col); const a = Math.atan2(this.py - en.y, this.px - en.x); g.save(); g.rotate(a); const bg = g.createLinearGradient(0, -4, 0, 4); bg.addColorStop(0, '#9aa2b8'); bg.addColorStop(1, '#3a4258'); g.fillStyle = bg; g.fillRect(2, -4, 22, 8); g.fillStyle = '#ff6a3a'; g.fillRect(22, -3, 3, 6); g.strokeStyle = '#0a0c1a'; g.lineWidth = 1.2; g.strokeRect(2, -4, 22, 8); g.restore(); eyes(g, 0, -4, 5, 3, 0, true, '#ff9a3a'); }
    else if (en.kind === 'wraith') { g.globalAlpha = 0.88; const gr = g.createLinearGradient(0, -30, 0, 28); gr.addColorStop(0, '#8a6ad0'); gr.addColorStop(1, 'rgba(60,40,120,.2)'); g.fillStyle = gr; g.beginPath(); g.moveTo(-24, 20); g.quadraticCurveTo(-30, -30, 0, -30); g.quadraticCurveTo(30, -30, 24, 20); for (let i = 0; i < 4; i++) g.quadraticCurveTo(24 - i * 16 - 8, 28 + Math.sin(t * 6 + i) * 4, 24 - (i + 1) * 12, 20 + ((i + 1) % 2) * 8); g.closePath(); g.fill(); g.strokeStyle = 'rgba(8,10,30,.7)'; g.stroke(); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.ellipse(-8, -18, 6, 3, -0.5, 0, TAU); g.fill(); eyes(g, 0, -8, 9, 5, 0, true, '#40ffd0'); fangs(g, 0, 6, 7, 5); g.globalAlpha = 1; }
    else if (en.boss) {
      const ac = BIOMES[this.biome].accent; for (const sx of [-1, 1]) horn(g, sx * 40, -30, 44, 11, sx * 14, ac);
      blob(g, 0, 0, 70, 50, col); g.fillStyle = 'rgba(255,255,255,.1)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(-50 + i * 20, 30, 7, 3, 0, 0, TAU); g.fill(); }
      eyes(g, 0, -6, 24, 12, Math.sin(t) * 0.6, true, pal.red); fangs(g, 0, 24, 24, 6);
      if ((en as any).kind2 === 'charge' && en.pt < 1) { g.strokeStyle = 'rgba(255,80,80,.6)'; g.lineWidth = 6; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(0, 50); g.lineTo(0, 900); g.stroke(); g.setLineDash([]); }
    }
    g.filter = 'none'; if (slow) { g.strokeStyle = '#a8e6ff'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, en.r + 4, 0, TAU); g.stroke(); } if (en.burn > 0) { g.fillStyle = '#ff9a3c'; g.beginPath(); g.arc(8, -en.r, 4, 0, TAU); g.fill(); }
    if (!en.boss && en.hp < en.max) bar(g, -14, -en.r - 10, 28, 4, en.hp / en.max, pal.bad);
    g.restore();
  }
  drawHud(g: CanvasRenderingContext2D, B: typeof BIOMES[number]) {
    hudStrip(g, 0, 62); hearts(g, 18, 10, this.hp, this.maxHp);
    if (this.shield > 0) text(g, '◌ shield', 18, 54, 13, pal.pink, 'left', true);
    text(g, B.name, W / 2, 26, 22, '#fff', 'center', true);
    const frac = this.boss ? 1 : clamp(this.bt / 155, 0, 1); bar(g, W / 2 - 160, 36, 320, 10, frac, B.accent);
    text(g, `Region ${Math.min(4, this.biome + 1)}/4`, W / 2 + 180, 46, 14, pal.ice, 'left');
    text(g, `◉ ${this.bank}`, W - 20, 28, 22, pal.gold, 'right', true); text(g, `🎁 ${this.delivered}/${this.chimTotal}`, W - 20, 52, 16, '#fff', 'right');
    text(g, `${Math.floor(this.time / 60)}:${String(Math.floor(this.time % 60)).padStart(2, '0')}`, W - 150, 28, 18, pal.ice, 'right');
    bar(g, 20, H - 26, 180, 12, this.ult, this.ult >= 1 ? pal.gold : '#7a6aff'); text(g, this.ult >= 1 ? 'STAR BURST READY (E / right-click)' : 'Star Burst', 208, H - 15, 13, '#fff');
    bar(g, 20, H - 46, 90, 8, 1 - this.dashCd / Math.max(1, 4 - this.pk('dash') * 1.1), pal.good); text(g, 'Dash', 116, H - 38, 12, '#fff');
    if (this.boss) { text(g, BIOMES[this.biome].boss, W / 2, H - 40, 20, '#fff', 'center', true, true); bar(g, W / 2 - 250, H - 30, 500, 14, this.boss.hp / this.boss.max, pal.bad); }
    if (this.bt > 149 && this.bt < 155 && !this.boss && !this.choosing) { g.globalAlpha = 0.5 + 0.5 * Math.sin(this.time * 12); text(g, 'WARNING: BOSS APPROACHING', W / 2, 300, 40, pal.bad, 'center', true, true); g.globalAlpha = 1; }
    if (this.hurtFlash > 0) { g.fillStyle = `rgba(229,56,79,${this.hurtFlash * 0.7})`; g.fillRect(0, 0, W, H); }
    if (this.streak >= 3) text(g, `Streak x${this.streak}`, W - 20, 76, 16, pal.pink, 'right', true);
    if (this.autoFire) text(g, 'AUTO-FIRE (T)', W - 20, 96, 13, pal.ice, 'right');
    if (this.msgT > 0) { g.globalAlpha = Math.min(1, this.msgT); text(g, this.msg, W / 2, 200, this.msg.length > 24 ? 34 : 52, '#fff', 'center', true, true); g.globalAlpha = 1; }
    if (this.hintT > 0 && this.hint) { panel(g, W / 2 - 440, H - 130, 880, 46, 0.85); text(g, this.hint, W / 2, H - 100, 16, '#fff', 'center'); }
    const owned = Object.entries(this.perks).filter(([, n]) => n > 0); owned.forEach(([id, n], i) => { const p = PERKS.find((x) => x.id === id)!; text(g, `${p.name} ×${n}`, 20, 90 + i * 17, 12, 'rgba(255,255,255,.7)'); });
  }
  drawChoice(g: CanvasRenderingContext2D) {
    g.fillStyle = 'rgba(5,10,30,.78)'; g.fillRect(0, 0, W, H); text(g, 'Choose a perk', W / 2, 160, 48, '#fff', 'center', true);
    text(g, 'Perks last for this run only. Combos: Frostbite + Cocoa Splash = steam bonus.', W / 2, 196, 18, pal.ice, 'center');
    const n = this.choosing!.length, w = 270, x0 = W / 2 - (n * (w + 16)) / 2;
    this.choosing!.forEach((p, i) => { const x = x0 + i * (w + 16), hov = this.e.input.mx > x && this.e.input.mx < x + w && this.e.input.my > 220 && this.e.input.my < 520; g.fillStyle = hov ? '#3a5ac8' : '#22397a'; rrect(g, x, 220, w, 300, 16); g.fill(); g.strokeStyle = hov ? pal.gold : 'rgba(168,216,255,.5)'; g.lineWidth = hov ? 4 : 2; rrect(g, x, 220, w, 300, 16); g.stroke(); text(g, `${i + 1}`, x + 18, 252, 18, pal.gold, 'left', true); text(g, p.name, x + w / 2, 300, 24, '#fff', 'center', true); g.fillStyle = ({ core: '#a8d8ff', frost: '#8fd3ff', bell: '#ffd36b', sparkle: '#ff8fb8', cocoa: '#c4854a' } as Record<string, string>)[p.tag] ?? '#fff'; g.beginPath(); g.arc(x + w / 2 - 30, 325, 5, 0, TAU); g.fill(); text(g, `${p.tag}`, x + w / 2 - 20, 330, 14, pal.ice, 'left'); const lines = p.desc.match(/.{1,26}(\s|$)/g) ?? [p.desc]; lines.forEach((l, k) => text(g, l.trim(), x + w / 2, 390 + k * 26, 18, '#e8f1ff', 'center')); text(g, `Owned ×${this.pk(p.id)} / ${p.max}`, x + w / 2, 490, 15, pal.gold, 'center'); });
    if (this.rerolls > 0) { g.fillStyle = '#3a3f7a'; rrect(g, W / 2 - 100, 560, 200, 50, 12); g.fill(); text(g, `Reroll (${this.rerolls})`, W / 2, 593, 20, '#fff', 'center', true); }
  }
}

const def: GameDef = {
  id: 'sleigh', title: 'Midnight Sleigh', tagline: 'Fly the longest night. Deliver the gifts. Survive.', color: '#6a4a10', theme: 'sleigh',
  story: [
    'On Christmas Eve, a thick coal-black storm swallowed the sky, and Santa\'s sleigh was grounded. Someone has to fly tonight.',
    'You are a snowman with a very large snowball cannon and an even larger sense of duty. Steer, shoot, dash, and drop gifts down every chimney you can find.',
    'Each flight lasts four regions and ends with a guardian. Choose a new perk after every region. Whatever happens, come back: every flight makes the next one stronger.',
  ],
  ending: [
    'Krampus, Lord of Coal, scatters into a thousand sooty snowflakes, and the storm tears apart in a ribbon of aurora.',
    'Below, every chimney glows. Stockings fill. Somewhere a child wakes and swears they heard bells.',
    'You glide home as the sun climbs over the Frostbound mountains. The longest night is over. Merry Christmas!',
  ],
  controls: ['WASD / arrows: steer the sleigh', 'Mouse: aim · hold click: fire', 'Space: drop a gift over a chimney', 'Shift / K: dash · E / right-click: Star Burst', 'Esc / P: pause'],
  goal: () => 'Shoot gremlins and drop gifts down chimneys. Survive to the boss.',
  campaignLevels: 4, levelName: (i) => RUN_NAMES[i], levelIntro: (i) => RUN_INTROS[i], levelMinutes: () => 12.5,
  shop, createLevel: (c) => new Run(c),
  emblem(g, x, y, t) { g.save(); g.translate(x, y + 90 + Math.sin(t * 2) * 8); g.scale(2.4, 2.4); g.fillStyle = pal.red; g.beginPath(); g.moveTo(-40, 16); g.quadraticCurveTo(-46, 36, -30, 38); g.lineTo(36, 38); g.quadraticCurveTo(54, 36, 50, 8); g.lineTo(30, 14); g.lineTo(-30, 10); g.closePath(); g.fill(); g.strokeStyle = pal.gold; g.lineWidth = 4; g.stroke(); drawSnowman(g, 0, 20, 0.62, { hat: 'santa', hatColor: pal.red, scarf: pal.good, mood: 'grin', armAngle: 1.3 }); g.restore(); drawStar(g, x - 220, y, 10, pal.gold, t); drawStar(g, x + 240, y + 40, 8, pal.gold, -t); },
};
export default def;
void rand; void dist;
