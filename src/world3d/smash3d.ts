import * as THREE from 'three';
import { Mode3D, World, Walker, makeSnowman, mat, rnd, clamp, TAU, blobShadow, placeBlob } from './core';
import { save } from '../engine/save';
import { Cast } from './cast';
import { Guide } from './guide';
import { Discoveries } from './discover';

interface Ball { m: THREE.Mesh; v: THREE.Vector3; own: 'p' | 'e'; dmg: number; life: number; big: boolean }
interface Foe { blob: THREE.Mesh; g: THREE.Group; hp: number; max: number; kind: 'grunt' | 'slinger' | 'brute' | 'boss'; cd: number; sx: number; flash: number; vel: THREE.Vector3; r: number; hitH: number; phase: number }

const WAVES = 8;
export function smash3d(): Mode3D {
  let w!: World, pl!: Walker, balls: Ball[] = [], foes: Foe[] = [], piles: { m: THREE.Mesh; cd: number; x: number; z: number }[] = [];
  let maxHp = 10, dmgMul = 1, rate = 1, bombMul = 1, twist = '', hpMul = 1, offered = false, fogBase = 0.0075;
  let hp = 10, ammo = 14, wave = 0, toSpawn = 0, spawnT = 0, breakT = 3, score = 0, kills = 0, throwCd = 0, bombCd = 0, inv = 0, over = false, bossHp = 0;
  const ballG = new THREE.SphereGeometry(0.28, 10, 8), ballM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x9ecbff, emissiveIntensity: 0.5 }), eBallM = new THREE.MeshStandardMaterial({ color: 0xffd2d2, emissive: 0xff4a4a, emissiveIntensity: 0.6 });
  const best = () => save.get<{ wave: number; score: number }>('w3:smash', { wave: 0, score: 0 });
  let cast!: Cast, guide!: Guide, disc!: Discoveries, thrown = 0; const near = (list: { x: number; z: number }[], p: THREE.Vector3) => { let b: { x: number; z: number } | null = null, bd = 1e9; for (const o of list) { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < bd) { bd = d; b = o; } } return b ? new THREE.Vector3(b.x, 0, b.z) : null; };
  const mode: Mode3D = {
    id: 'smash', title: 'Snowman Smash',
    opts: { size: 440, seg: 150, amp: 30, flat: 75, trees: 520, villages: 3, treeClear: 62 },
    help: ['An open snowfield, a dozen forts and an army of angry snowmen.', 'WASD move · Space jump · Shift sprint · Mouse aim · Click throw', 'R: Snow Bomb (5 ammo) · Walk over snow piles to refill', `Survive ${WAVES} waves. Waves 4 and 8 bring the Frost King.`],
    mobileHelp: ['Left thumb: move · Right side: drag to aim', 'FIRE throws (hold to keep throwing, aim assist helps) · BOMB = Snow Bomb', 'Walk over glowing snow piles to refill ammo.', `Survive ${WAVES} waves. Waves 4 and 8 bring the Frost King.`],
    touch: [{ label: 'FIRE', code: 'Mouse0' }, { label: 'JUMP', code: 'Space' }, { label: 'BOMB', code: 'KeyR' }, { label: 'RUN', code: 'ShiftLeft' }],
    init(world) {
      w = world; w.dbg.pl = () => pl; fogBase = (w.scene.fog as THREE.FogExp2 | null)?.density ?? 0.0075; cast = new Cast(w); w.dbg.cast = cast; ['tumble','squeak','bramble','barnaby','bolt','dotty'].forEach((id, i) => { const a = i * 1.05 + 0.4, d = 45 + i * 14; cast.place(id, Math.cos(a) * d, Math.sin(a) * d, { wander: 8 }); }); cast.onMeet = () => { ammo = Math.min(99, ammo + 10); };
      disc = new Discoveries(w, 'smash'); disc.scatter(190, 22, 20); for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.5, r = 85 + (i % 3) * 35; disc.landmark(Math.cos(a) * r, Math.sin(a) * r); }
      { let sx = NaN, sz = NaN; guide = new Guide(w, 'smash', [
        { text: 'Move around: WASD', touchText: 'Drag the left side of the screen to move', done: () => { if (Number.isNaN(sx)) { sx = pl.pos.x; sz = pl.pos.z; } return Math.hypot(pl.pos.x - sx, pl.pos.z - sz) > 6; } },
        { text: 'Jump: press Space', touchText: 'Tap JUMP', done: () => !pl.onGround },
        { text: 'Throw a snowball at a snowman: click', touchText: 'Hold FIRE (aim assist helps)', done: () => thrown > 0, target: () => near(foes.map((f) => ({ x: f.g.position.x, z: f.g.position.z })), pl.pos) },
        { text: 'Smash your first snowman!', done: () => kills > 0, target: () => near(foes.map((f) => ({ x: f.g.position.x, z: f.g.position.z })), pl.pos) },
      ]);
      guide.objective = () => { const left = foes.length + toSpawn; if (ammo < 4) return { text: 'Low on snow! Walk over a glowing snow pile', target: near(piles, pl.pos) }; if (left > 0) return { text: `Smash the snowmen: ${left} left (wave ${Math.max(1, wave)}/${WAVES})`, target: near(foes.map((f) => ({ x: f.g.position.x, z: f.g.position.z })), pl.pos) }; return { text: `Wave ${wave + 1} is coming. Grab snow piles and get ready`, target: near(piles, pl.pos) }; }; } reset();
      w.e.music('smash', 0.5);
    },
    update(dt) { tick(dt); },
  };
  function reset() {
    for (const b of balls) w.scene.remove(b.m); for (const f of foes) w.scene.remove(f.g, f.blob);
    disc?.reset(); maxHp = 10; dmgMul = 1; rate = 1; bombMul = 1; twist = ''; hpMul = 1; offered = false; setFog(fogBase); balls = []; foes = []; hp = 10; ammo = w.dm < 1 ? 24 : 14; wave = 0; toSpawn = 0; breakT = 2; score = 0; kills = 0; over = false; bossHp = 0; inv = 0;
    if (!pl) {
      pl = new Walker(w, makeSnowman({ hat: 'santa', scarf: 0xd22b3a })); pl.speed = 10; pl.maxJumps = 1;
      const wm = new THREE.MeshStandardMaterial({ color: 0xeaf3ff, roughness: 0.9 }), wg = new THREE.SphereGeometry(1, 14, 10);
      for (let c = 0; c < 9; c++) {
        const a = (c / 9) * TAU + 0.3, r = c % 2 ? 24 : 40, cx = Math.cos(a) * r, cz = Math.sin(a) * r, n = 7;
        for (let i = 0; i < n; i++) {
          const t = (i / (n - 1) - 0.5) * 1.7, x = cx + Math.cos(a + Math.PI / 2) * t * 9 + Math.cos(a) * Math.abs(t) * 3, z = cz + Math.sin(a + Math.PI / 2) * t * 9 + Math.sin(a) * Math.abs(t) * 3, y = w.height(x, z);
          const m = new THREE.Mesh(wg, wm); m.scale.set(1.7, 1.5, 1.7); m.position.set(x, y + 0.8, z); m.castShadow = true; m.receiveShadow = true; w.scene.add(m); w.addObstacle({ x, z, r: 1.6, h: 2.6 });
        }
      }
      const pm = new THREE.MeshStandardMaterial({ color: 0xcfe4ff, emissive: 0x4a78c8, emissiveIntensity: 0.7, roughness: 0.8 });
      for (let i = 0; i < 10; i++) { const a = i * 0.63 + 0.2, r = 14 + (i % 3) * 14, x = Math.cos(a) * r, z = Math.sin(a) * r, m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), pm); m.scale.set(1.5, 0.7, 1.5); m.position.set(x, w.height(x, z) + 0.3, z); w.scene.add(m); piles.push({ m, cd: 0, x, z }); }
    }
    pl.pos.set(0, w.height(0, 0), 0); pl.vel.set(0, 0, 0); w.camYaw = 0; w.camPitch = 0.3; w.camera.position.set(0, 6, 9);
    w.ended = false;
  }
  function setFog(d: number) { const fg = w.scene.fog as THREE.FogExp2 | null; if (fg) fg.density = d; }
  function spawn(kind: Foe['kind']) {
    const a = rnd(0, TAU), d = twist === 'ambush' && kind !== 'boss' ? rnd(16, 26) : rnd(42, 68); let x = pl.pos.x + Math.cos(a) * d, z = pl.pos.z + Math.sin(a) * d; const lim = 200, rr = Math.hypot(x, z); if (rr > lim) { x *= lim / rr; z *= lim / rr; }
    const cfg = { grunt: { hat: 'beanie' as const, s: 1, hp: 2, tint: 0xf2f7ff, r: 0.8, h: 1.4 }, slinger: { hat: 'top' as const, s: 1, hp: 2, tint: 0xeaf6ff, r: 0.8, h: 1.4 }, brute: { hat: 'none' as const, s: 1.6, hp: 6, tint: 0xd8e4f5, r: 1.2, h: 2.3 }, boss: { hat: 'top' as const, s: 3, hp: 34, tint: 0xe4efff, r: 2.2, h: 4.2 } }[kind];
    const g = makeSnowman({ hat: cfg.hat, scarf: kind === 'slinger' ? 0x3a7bd5 : kind === 'grunt' ? 0x2aa68f : kind === 'boss' ? 0xffc531 : 0x8a2a3a, hatColor: kind === 'boss' ? 0xffc531 : 0x20232e, scale: cfg.s, tint: cfg.tint });
    g.position.set(x, w.height(x, z), z); w.scene.add(g);
    const blob = blobShadow(2.6 * cfg.s); w.scene.add(blob); foes.push({ blob, g, hp: cfg.hp * hpMul, max: cfg.hp * hpMul, kind, cd: rnd(1, 3), sx: Math.random() < 0.5 ? 1 : -1, flash: 0, vel: new THREE.Vector3(), r: cfg.r, hitH: cfg.h, phase: rnd(0, 6) });
    if (kind === 'boss') { bossHp = cfg.hp; w.toast('THE FROST KING AWAKENS', 2600); w.sfx('boom'); }
  }
  function throwBall(own: 'p' | 'e', from: THREE.Vector3, dir: THREE.Vector3, speed: number, dmg: number, big = false) {
    const m = new THREE.Mesh(ballG, own === 'p' ? ballM : eBallM); m.position.copy(from); if (big) m.scale.setScalar(2.6); m.castShadow = true; w.scene.add(m);
    balls.push({ m, v: dir.clone().multiplyScalar(speed), own, dmg, life: 4, big });
  }
  function dmgFoe(f: Foe, d: number, p: THREE.Vector3) {
    f.hp -= d; f.flash = 0.18; w.popText(p.clone().setY(p.y + 1.2), `-${Math.round(d)}`, '#ffffff', 0.8); w.burst(p, 0xcfe6ff, 10, 5); w.sfx('hit', 0.9 + Math.random() * 0.3);
    if (f.kind === 'boss') bossHp = f.hp;
    if (f.hp <= 0) {
      w.scene.remove(f.g, f.blob); foes.splice(foes.indexOf(f), 1); kills++; const gain = f.kind === 'boss' ? 1500 : f.kind === 'brute' ? 150 : 60; score += gain; w.popText(f.g.position.clone().setY(f.g.position.y + 3.2), `+${gain}`, '#ffd36b', 1.1); w.burst(f.g.position.clone().setY(f.g.position.y + 1.5), 0xffffff, 40, 9, 4); w.sfx(f.kind === 'boss' ? 'boom' : 'pop');
      if (Math.random() < 0.4 || f.kind !== 'grunt') ammo = Math.min(30, ammo + 3);
    }
  }
  const TWISTS: Record<number, { id: string; name: string; tip: string }> = {
    2: { id: 'blizzard', name: 'BLIZZARD', tip: 'Visibility is low. Listen for them and stay close to piles.' },
    3: { id: 'ambush', name: 'AMBUSH', tip: 'They appear close by. Keep moving!' },
    5: { id: 'swarm', name: 'SWARM', tip: 'Lots of fragile snowmen. Bombs shine here.' },
    6: { id: 'brutes', name: 'HEAVY HITTERS', tip: 'Big, slow and tough. Kite them.' },
    7: { id: 'blizzard', name: 'WHITEOUT', tip: 'Thick snow again. Stay sharp.' },
  };
  function nextWave() {
    wave++; const boss = wave === 4 || wave === WAVES; toSpawn = 3 + wave * 2; if (boss) { toSpawn = 6; spawn('boss'); }
    const tw = boss ? undefined : TWISTS[wave]; twist = tw?.id ?? ''; hpMul = twist === 'swarm' ? 0.5 : 1; if (twist === 'swarm') toSpawn = Math.round(toSpawn * 1.7);
    setFog(twist === 'blizzard' ? 0.02 : fogBase);
    w.toast(boss ? `Wave ${wave}: BOSS` : tw ? `Wave ${wave}: ${tw.name}. ${tw.tip}` : `Wave ${wave} of ${WAVES}`, tw ? 3600 : 2200); w.sfx('jingle'); spawnT = 0.5;
  }
  const UPGRADES: { name: string; desc: string; apply: () => void }[] = [
    { name: 'Quick hands', desc: 'Throw 25% faster', apply: () => { rate *= 1.25; } },
    { name: 'Packed snow', desc: 'Snowballs hit 50% harder', apply: () => { dmgMul *= 1.5; } },
    { name: 'Thick scarf', desc: '+2 max health and heal 3', apply: () => { maxHp += 2; hp = Math.min(maxHp, hp + 3); } },
    { name: 'Deep pockets', desc: 'Refill all snow now', apply: () => { ammo = 30; } },
    { name: 'Bomb expert', desc: 'Snow Bomb recharges 40% faster', apply: () => { bombMul *= 0.6; } },
    { name: 'Fast feet', desc: 'Run 15% faster', apply: () => { pl.speed *= 1.15; } },
  ];
  function offerUpgrade() {
    const pick = [...UPGRADES].sort(() => Math.random() - 0.5).slice(0, 3);
    w.showOverlay(false, `Wave ${wave} cleared!`, ['Choose one upgrade for the rest of this run.'], pick.map((u) => ({ label: `${u.name}: ${u.desc}`, fn: () => { u.apply(); w.toast(`${u.name} acquired`, 1400); w.sfx('win'); w.resume(); } })));
  }
  function win() { over = true; const b = best(); save.set('w3:smash', { wave: Math.max(b.wave, wave), score: Math.max(b.score, score + hp * 100) }); w.end('Victory!', [`The snowfield is yours. Score ${score + hp * 100}.`, `Defeated ${kills} snowmen across ${WAVES} waves.`], () => { reset(); w.resume(); }); w.sfx('win'); }
  function lose() { over = true; const b = best(); save.set('w3:smash', { wave: Math.max(b.wave, wave), score: Math.max(b.score, score) }); w.end('Melted…', [`You reached wave ${wave}. Score ${score}.`, `Best: wave ${Math.max(best().wave, wave)}, ${best().score} pts.`], () => { reset(); w.resume(); }); w.sfx('lose'); }
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function tick(dt: number) {
    if (over) return;
    w.lookUpdate(dt); pl.update(dt); w.follow(pl.pos, dt);
    throwCd -= dt; bombCd -= dt; inv -= dt;
    // shooting
    if ((w.click(0) || (w.mouse[0] && throwCd <= 0)) && throwCd <= 0 && ammo > 0) {
      w.aimDir(tmp); tmp.y += 0.07; tmp.normalize(); if (w.touch) { let bd = 0.965, bf: Foe | null = null; for (const f of foes) { tmp2.set(f.g.position.x - pl.pos.x, f.g.position.y + f.hitH * 0.7 - (pl.pos.y + 2), f.g.position.z - pl.pos.z); const dd = tmp2.length(); tmp2.normalize(); const dot = tmp2.dot(tmp); if (dot > bd && dd < 70) { bd = dot; bf = f; } } if (bf) { tmp2.set(bf.g.position.x - pl.pos.x, bf.g.position.y + bf.hitH * 0.7 - (pl.pos.y + 2) + 0.5 * 20 * Math.pow(Math.hypot(bf.g.position.x - pl.pos.x, bf.g.position.z - pl.pos.z) / 36, 2), bf.g.position.z - pl.pos.z).normalize(); tmp.lerp(tmp2, 0.7).normalize(); } } const o = pl.pos.clone(); o.y += 2.0; o.addScaledVector(tmp, 0.9); throwBall('p', o, tmp, 36, dmgMul); ammo--; thrown++; throwCd = 0.28 / rate; w.sfx('throw', 1 + Math.random() * 0.2);
      const arm = pl.body.userData.armR as THREE.Object3D | undefined; if (arm) arm.rotation.z = -2.4;
    } else if (w.click(0) && ammo <= 0) { w.sfx('error'); w.toast('Out of snowballs — find a glowing snow pile', 1200); }
    const arm = pl.body.userData.armR as THREE.Object3D | undefined; pl.body.userData.armBusy = throwCd > 0.1; if (arm && throwCd > 0.1) arm.rotation.z += (-1.0 - arm.rotation.z) * Math.min(1, dt * 9);
    if (w.hit('KeyR') && bombCd <= 0 && ammo >= 5) { w.aimDir(tmp); tmp.y += 0.25; tmp.normalize(); const o = pl.pos.clone(); o.y += 2; throwBall('p', o, tmp, 26, 4, true); ammo -= 5; bombCd = 5 * bombMul; w.sfx('boom'); }
    // piles
    for (const p of piles) { p.cd -= dt; const near = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) < 2.6; p.m.visible = p.cd <= 0; (p.m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + 0.3 * Math.sin(w.time * 3 + p.x); if (near && p.cd <= 0 && ammo < 30) { ammo = Math.min(30, ammo + 8); p.cd = 14; w.sfx('coin'); w.burst(p.m.position.clone().setY(p.m.position.y + 0.6), 0x9ecbff, 12, 4); w.toast('+8 snowballs', 900); } }
    // waves
    if (toSpawn > 0 && foes.length < 9) { spawnT -= dt; if (spawnT <= 0) { const r = Math.random(); spawn(twist === 'brutes' && r < 0.55 ? 'brute' : wave >= 6 && r < 0.3 ? 'brute' : wave >= 3 && r < 0.25 ? 'brute' : r < 0.5 ? 'slinger' : 'grunt'); toSpawn--; spawnT = Math.max(0.6, 2.4 - wave * 0.18); } }
    else if (toSpawn <= 0 && foes.length === 0) { if (wave >= WAVES) return win(); breakT -= dt; if (breakT <= 0) { if (wave > 0 && !offered) { offered = true; offerUpgrade(); return; } offered = false; if (wave > 0) { hp = Math.min(maxHp, hp + 3); ammo = Math.min(30, ammo + 6); } nextWave(); breakT = 5; } }
    // foes
    for (const f of foes) {
      const gp = f.g.position, dx = pl.pos.x - gp.x, dz = pl.pos.z - gp.z, d = Math.hypot(dx, dz), want = f.kind === 'brute' ? 8 : f.kind === 'boss' ? 22 : f.kind === 'slinger' ? 20 : 15;
      const sp = f.kind === 'brute' ? 7.5 : f.kind === 'boss' ? 4.5 : f.kind === 'slinger' ? 6 : 5.5; let mx = 0, mz = 0;
      if (d > want + 3) { mx = dx / d; mz = dz / d; } else if (d < want - 3) { mx = -dx / d; mz = -dz / d; }
      const st = Math.sin(w.time * 0.7 + f.phase) * f.sx * 0.6; mx += (-dz / d) * st; mz += (dx / d) * st;
      f.vel.x += (mx * sp - f.vel.x) * Math.min(1, 6 * dt); f.vel.z += (mz * sp - f.vel.z) * Math.min(1, 6 * dt);
      gp.x += f.vel.x * dt; gp.z += f.vel.z * dt; tmp2.copy(gp); w.collide(tmp2, f.r, gp.y); gp.x = tmp2.x; gp.z = tmp2.z; gp.y = w.height(gp.x, gp.z);
      f.g.rotation.y += (Math.atan2(dx, dz) - f.g.rotation.y) * Math.min(1, 8 * dt); { const run = Math.min(1, Math.hypot(f.vel.x, f.vel.z) / 4); f.g.rotation.z = Math.sin(w.time * 8 + f.phase) * 0.07 * run; f.g.rotation.x = run * 0.1; f.g.position.y += Math.abs(Math.sin(w.time * 8 + f.phase)) * 0.12 * run; const al = f.g.userData.armL as THREE.Object3D | undefined, ar = f.g.userData.armR as THREE.Object3D | undefined; if (al) al.rotation.z = 1 + Math.sin(w.time * 8 + f.phase) * 0.8 * run; if (ar) ar.rotation.z = -1 - Math.sin(w.time * 8 + f.phase) * 0.8 * run; placeBlob(f.blob, w, gp.x, gp.z); }
      f.flash = Math.max(0, f.flash - dt); const sc = f.g.userData.s ?? (f.g.userData.s = f.g.scale.x); f.g.scale.setScalar(sc * (1 + f.flash * 0.5));
      f.cd -= dt;
      if (f.cd <= 0 && d < 55) {
        const flight = d / 24; tmp.set(pl.pos.x + pl.vel.x * flight * 0.6, pl.pos.y + 1.4, pl.pos.z + pl.vel.z * flight * 0.6); const o = gp.clone(); o.y += f.hitH * 0.85;
        tmp.sub(o); tmp.y += 0.5 * 20 * flight * flight; tmp.normalize(); const shots = f.kind === 'boss' ? 3 : 1;
        for (let i = 0; i < shots; i++) { const dir = tmp.clone(); dir.x += rnd(-0.05, 0.05) * (1 + (f.kind === 'slinger' ? 0 : 0.5)) + (i - 1) * (shots > 1 ? 0.12 : 0); dir.y += rnd(-0.03, 0.03); dir.z += rnd(-0.05, 0.05); throwBall('e', o, dir.normalize(), 24, f.kind === 'brute' || f.kind === 'boss' ? 2 : 1, f.kind === 'boss'); }
        f.cd = (f.kind === 'slinger' ? 1.3 : f.kind === 'boss' ? 2.0 : f.kind === 'brute' ? 2.4 : 2.8) * rnd(0.8, 1.3) * (1 - wave * 0.02); w.sfx('throw', 0.7);
      }
    }
    // balls
    for (let i = balls.length - 1; i >= 0; i--) {
      const b = balls[i]; b.v.y -= 20 * dt; b.m.position.addScaledVector(b.v, dt); b.life -= dt; const p = b.m.position; let dead = b.life <= 0;
      if (!dead && (p.y < w.height(p.x, p.z) + 0.1 || w.inObstacle(p.x, p.z, p.y, 0.2))) { dead = true; w.burst(p, 0xffffff, 6, 3); if (b.big) { aoe(p, 7, b.dmg); } }
      if (!dead && b.own === 'p') for (const f of foes) { const c = f.g.position; if (Math.abs(p.y - (c.y + f.hitH * 0.6)) < f.hitH * 0.7 && Math.hypot(p.x - c.x, p.z - c.z) < f.r + 0.35) { if (b.big) aoe(p, 7, b.dmg); else dmgFoe(f, b.dmg, p.clone()); w.e.shake(0.1); dead = true; break; } }
      if (!dead && b.own === 'e' && inv <= 0 && Math.abs(p.y - (pl.pos.y + 1.3)) < 1.5 && Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) < 0.9) { hp -= b.dmg * w.dm; inv = 0.5; dead = true; w.burst(p, 0xff6a6a, 12, 5); w.sfx('hurt'); w.e.shake(0.5); flash(); if (hp <= 0) { lose(); return; } }
      if (dead) { w.scene.remove(b.m); balls.splice(i, 1); }
    }
    cast.update(dt, pl.pos, pl.vel); guide.update(dt, pl.pos);
    disc.update(dt, pl.pos, (kind, n) => { if (kind === 'shard') { score += 25; if (n % 5 === 0) { hp = Math.min(maxHp, hp + 1); ammo = Math.min(30, ammo + 8); w.toast(`${n} shards: +1 health and snow`, 1800); } } else { ammo = 30; hp = Math.min(maxHp, hp + 3); score += 150; const u = UPGRADES[Math.floor(Math.random() * UPGRADES.length)]; u.apply(); w.toast(`Treasure! Full snow, +3 health and ${u.name}: ${u.desc}`, 3200); } });
    w.setHud(hud() + cast.hud() + disc.hud() + guide.html());
  }
  function aoe(p: THREE.Vector3, r: number, d: number) { w.burst(p, 0xaad4ff, 50, 14, 6); w.sfx('boom'); w.e.shake(0.6); for (const f of foes.slice()) if (Math.hypot(f.g.position.x - p.x, f.g.position.z - p.z) < r + f.r) dmgFoe(f, d, f.g.position.clone().setY(f.g.position.y + 1.5)); }
  function flash() { const o = document.createElement('div'); o.style.cssText = 'position:absolute;inset:0;background:radial-gradient(transparent 40%,rgba(255,40,40,.55));transition:opacity .5s;opacity:1;pointer-events:none'; w.root.appendChild(o); requestAnimationFrame(() => (o.style.opacity = '0')); setTimeout(() => o.remove(), 600); }
  function hud() {
    const left = foes.length + toSpawn, b = best();
    return `<div style="position:absolute;left:18px;top:14px">${w.bar('Health', hp, maxHp, '#ff5a6a')}${w.bar('Snow', ammo, 30, '#9ecbff')}<div style="margin-top:6px;opacity:.85">Bomb: ${bombCd > 0 ? bombCd.toFixed(0) + 's' : ammo >= 5 ? 'READY (R)' : 'need 5'}</div></div>
      <div style="position:absolute;left:50%;top:14px;transform:translateX(-50%);text-align:center;font-size:22px;font-weight:700">${wave === 0 ? 'Get ready…' : `Wave ${wave}/${WAVES}`}<div style="font-size:15px;opacity:.85">${left > 0 ? left + ' snowmen left' : breakT > 0 ? 'Next wave in ' + breakT.toFixed(0) : ''}</div></div>
      <div style="position:absolute;left:50%;top:78px;transform:translateX(-50%);width:340px;${bossHp > 0 && foes.some((f) => f.kind === 'boss') ? '' : 'display:none'}">${w.bar('Boss', bossHp, 34, '#ffc531')}</div>
      <div style="position:absolute;right:110px;top:14px;text-align:right;font-size:20px">Score ${score}<div style="font-size:14px;opacity:.7">Best ${b.score}</div></div>${w.crosshair()}${minimap()}`;
  }
  function minimap() { return disc.minimap(pl.pos, w.camYaw, 90, foes.map((f) => ({ x: f.g.position.x, z: f.g.position.z, c: f.kind === 'boss' ? '#ffc531' : '#ff5a6a' }))); }
  void mat; void clamp;
  return mode;
}
