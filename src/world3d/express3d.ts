import * as THREE from 'three';
import { Mode3D, World, Walker, makeSnowman, mat, rnd, TAU, dotTexture, clamp } from './core';
import { save } from '../engine/save';
import { Cast } from './cast';
import { Guide } from './guide';
import { Discoveries } from './discover';

interface Plat { m: THREE.Mesh; x: number; y: number; z: number; hw: number; type: 'static' | 'move' | 'crumble' | 'bounce'; ax: number; az: number; ph: number; sp: number; cr: number; fall: number; ox: number; oy: number; oz: number; dx: number; dz: number; cp: boolean }
interface Gift { m: THREE.Object3D; x: number; y: number; z: number; got: boolean; cache: number }
const NAMES = ['Candy Cane Climb', 'Frozen Falls', 'Glimmer Gap', 'Tinsel Towers', 'Starlight Steps', 'Peppermint Peak'];
const COURSES = 6;

export function express3d(): Mode3D {
  let w!: World, pl!: Walker, plats: Plat[] = [], gifts: Gift[] = [], caches = [false, false, false, false, false, false], collected = 0, t = 0, over = false;
  let cp: { x: number; y: number; z: number } | null = null, trainT = 0, standing: Plat | null = null, hint = ''; const cacheMesh: THREE.Object3D[] = [], cachePos: THREE.Vector3[] = [];
  let train: THREE.Group | null = null, offGround = 0;
  const best = () => save.get<{ time: number; gifts: number }>('w3:express', { time: 0, gifts: 0 });
  let cast!: Cast, guide!: Guide, disc!: Discoveries;
  const mode: Mode3D = {
    id: 'express', title: 'North Pole Express',
    opts: { size: 560, seg: 170, amp: 46, flat: 60, trees: 380, villages: 2, treeClear: 34, fog: 0.0062 },
    help: ['Six sky-courses ring the North Pole station. Climb each one and bring back its Present Cache.', 'WASD move · Space jump (press again in mid-air for a double jump) · Shift sprint', 'Cyan platforms slide, orange ones crumble, pink pads launch you. Fall and you restart from the last checkpoint.', 'Light beams mark the caches. Collect all 6.'],
    mobileHelp: ['Left thumb: move · Right side: drag to look', 'JUMP (tap again in mid-air for a double jump) · hold RUN to sprint', 'Cyan platforms slide, orange ones crumble, pink pads launch you.', 'Follow the light beams and recover all 6 Present Caches.'],
    touch: [{ label: 'JUMP', code: 'Space' }, { label: 'RUN', code: 'ShiftLeft' }],
    init(world) {
      w = world; w.dbg.pl = () => pl; w.groundFn = (x, z, y) => { let b: number | null = null; for (const p of plats) { if (p.fall > 0.9) continue; if (Math.abs(x - p.x) <= p.hw && Math.abs(z - p.z) <= p.hw) { const top = p.y + 0.4; if (top <= y && (b === null || top > b)) b = top; } } return b; };
      cast = new Cast(w); reset();
      disc = new Discoveries(w, 'express'); { const st2 = plats.filter((p) => p.type !== 'crumble' && p.hw >= 1.6); st2.forEach((p, i) => { if (i % 3 === 1) disc.addShard(p.x, p.y + 2.6, p.z); }); }
      { let sx = NaN, sz = NaN; const cacheT = () => { let b: THREE.Vector3 | null = null, bd = 1e9; cachePos.forEach((p, i) => { if (caches[i]) return; const d = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z); if (d < bd) { bd = d; b = p; } }); return b as THREE.Vector3 | null; };
        guide = new Guide(w, 'express', [
          { text: 'Move around: WASD', touchText: 'Drag the left side of the screen to move', done: () => { if (Number.isNaN(sx)) { sx = pl.pos.x; sz = pl.pos.z; } return Math.hypot(pl.pos.x - sx, pl.pos.z - sz) > 5; } },
          { text: 'Jump: press Space', touchText: 'Tap JUMP', done: () => !pl.onGround },
          { text: 'Double jump: press Space again in mid-air', touchText: 'Tap JUMP again in mid-air', done: () => pl.jumps >= 2 },
          { text: 'Follow the golden beam to a Present Cache. If you fall you restart at the last checkpoint', done: () => caches.some(Boolean), target: cacheT },
        ], { beam: false });
        guide.objective = () => ({ text: `Collect the Present Caches: ${caches.filter(Boolean).length}/${COURSES}. Gifts are bonus stars`, target: cacheT() }); } const st = plats.filter((p) => p.type === 'static' && p.hw >= 2); ['pip','nuggs','reed','quill','fenn','wagon'].forEach((id, i) => { const p = st[Math.floor(((i + 1) * st.length) / 7)]; if (p) cast.place(id, p.x, p.z, { y: p.y + 0.4 }); }); w.e.music('express', 0.5);
    },
    update(dt) { tick(dt); },
    dispose() { w.groundFn = null; },
  };
  function platform(x: number, y: number, z: number, type: Plat['type'], hw: number, idx: number) {
    const col = type === 'move' ? 0x9be7ff : type === 'crumble' ? 0xffc6a0 : type === 'bounce' ? 0xff6a8a : 0xdfeeff;
    const m = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.8, hw * 2), [mat(0xa9d4ff, 0x16335f, 0.4), mat(0xa9d4ff, 0x16335f, 0.4), new THREE.MeshStandardMaterial({ color: col, roughness: 0.6, emissive: type === 'static' ? 0x1b2a58 : col, emissiveIntensity: type === 'static' ? 0.4 : 0.3 }), mat(0x7fb6ee, 0x16335f), mat(0xa9d4ff, 0x16335f, 0.4), mat(0xa9d4ff, 0x16335f, 0.4)]);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; w.scene.add(m);
    if (type === 'bounce') { const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.3, 16), new THREE.MeshStandardMaterial({ color: 0xff3a6a, emissive: 0xff3a6a, emissiveIntensity: 0.8 })); pad.position.y = 0.55; m.add(pad); }
    const p: Plat = { m, x, y, z, hw, type, ax: type === 'move' ? rnd(3, 6) * (idx % 2 ? 1 : 0) : 0, az: type === 'move' ? rnd(3, 6) * (idx % 2 ? 0 : 1) : 0, ph: rnd(0, TAU), sp: rnd(0.6, 1.1), cr: 0, fall: 0, ox: x, oy: y, oz: z, dx: 0, dz: 0, cp: false };
    plats.push(p); return p;
  }
  function reset() {
    disc?.reset();
    for (const p of plats) w.scene.remove(p.m); for (const g of gifts) w.scene.remove(g.m); for (const c of cacheMesh) w.scene.remove(c);
    plats = []; gifts = []; cacheMesh.length = 0; cachePos.length = 0; caches.fill(false); collected = 0; t = 0; over = false; cp = null; w.ended = false;
    if (!pl) { pl = new Walker(w, makeSnowman({ hat: 'top', scarf: 0x3a7bd5 })); pl.speed = 9; pl.maxJumps = 2; pl.jumpV = 12.5; }
    pl.pos.set(0, w.height(0, 0), 16); pl.vel.set(0, 0, 0); w.camYaw = 0; w.camPitch = 0.4; w.camera.position.set(0, 6, 26);
    const giftM = [mat(0xd22b3a, 0x401018), mat(0x2aa68f, 0x0c3a30), mat(0xf2c230, 0x4a3a08)];
    const ribbon = mat(0xffffff, 0x333333);
    const mkGift = (x: number, y: number, z: number, big: boolean, cache: number) => { const g = new THREE.Group(), s = big ? 2.2 : 0.8, b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), giftM[cache % 3]), r1 = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, s * 1.04, s * 0.22), ribbon), r2 = new THREE.Mesh(new THREE.BoxGeometry(s * 0.22, s * 1.04, s * 1.04), ribbon); b.castShadow = true; g.add(b, r1, r2);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: big ? 0xffd36b : 0xffe9a8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); halo.scale.setScalar(big ? 9 : 3); g.add(halo); g.position.set(x, y, z); w.scene.add(g); gifts.push({ m: g, x, y, z, got: false, cache: big ? cache : -1 }); return g; };
    for (let c = 0; c < COURSES; c++) {
      const a = (c / COURSES) * TAU + 0.4, R = 130 + (c % 2) * 25; let x = Math.cos(a) * R, z = Math.sin(a) * R, y = w.height(x, z) + 1.2, dir = a + Math.PI + rnd(-0.7, 0.7);
      const first = platform(x, y, z, 'static', 4, 0); first.cp = true;
      const arch = new THREE.Mesh(new THREE.TorusGeometry(4, 0.25, 8, 24, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd36b })); arch.position.set(x, y + 0.4, z); arch.rotation.y = -dir + Math.PI / 2; w.scene.add(arch); cacheMesh.push(arch);
      const n = 13; let prevType: Plat['type'] = 'static';
      for (let i = 1; i <= n; i++) {
        dir += rnd(-0.55, 0.55); let type: Plat['type'] = i % 4 === 0 ? 'static' : (['static', 'move', 'crumble', 'static', 'move'] as const)[(i + c * 2) % 5];
        if (i > 2 && i % 5 === 3) type = 'bounce'; if (prevType === 'bounce') { type = 'static'; }
        const after = prevType === 'bounce', dist = after ? 7.5 : rnd(7.5, 9.2) + (type === 'move' ? 0 : 0), dy = after ? 7 : rnd(1.0, 2.0);
        x += Math.sin(dir) * dist; z += Math.cos(dir) * dist; y += dy; const hw = type === 'static' ? 3.2 : 2.7;
        platform(x, y, z, type, hw, i + c).cp = type === 'static' && i % 4 === 0; prevType = type;
        if (i % 2 === 0 && type !== 'bounce') mkGift(x, y + 1.7, z, false, -1);
      }
      x += Math.sin(dir) * 9; z += Math.cos(dir) * 9; y += 1.8; const end = platform(x, y, z, 'static', 5, 0); end.cp = true; mkGift(x, y + 2.6, z, true, c);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.4, 400, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.set(x, y + 200, z); w.scene.add(beam); cacheMesh.push(beam); cachePos.push(new THREE.Vector3(x, y, z));
    }
    // station + train loop
    const rail = new THREE.Mesh(new THREE.TorusGeometry(44, 0.35, 6, 96), mat(0x8a93a8, 0, 0.4)); rail.rotation.x = Math.PI / 2; rail.position.y = w.height(44, 0) + 0.3; w.scene.add(rail); cacheMesh.push(rail);
    if (train) w.scene.remove(train);
    train = new THREE.Group(); const body = mat(0xb02838), dark = mat(0x20232e);
    for (let i = 0; i < 5; i++) { const car = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(3, i === 0 ? 3.2 : 2.6, 6.4), i === 0 ? body : mat(0x2f6b4a)); b.position.y = 2.2; b.castShadow = true; car.add(b); const bl = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.6, 6.6), dark); bl.position.y = 0.7; car.add(bl); if (i === 0) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 1.6, 10), dark); ch.position.set(0, 4.6, 1.6); car.add(ch); const hl = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xfff1b0, blending: THREE.AdditiveBlending, transparent: true })); hl.position.set(0, 2.4, 3.4); hl.scale.setScalar(5); car.add(hl); } car.position.z = -i * 7; train.add(car); }
    w.scene.add(train);
    // station building
    const st = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 8), mat(0x8b4a3a, 0x2a1008)); st.position.set(0, w.height(0, -3) + 2.5, -3); st.castShadow = true; w.scene.add(st); cacheMesh.push(st); const roof = new THREE.Mesh(new THREE.ConeGeometry(11, 3, 4), mat(0xf4f8ff)); roof.position.set(0, w.height(0, -3) + 6.5, -3); roof.rotation.y = Math.PI / 4; w.scene.add(roof); cacheMesh.push(roof); w.addObstacle({ x: 0, z: -3, r: 6, h: 8 });
  }
  function respawn() { const c = cp ?? { x: 0, y: w.height(0, 16), z: 16 }; pl.pos.set(c.x, c.y + 1, c.z); pl.vel.set(0, 0, 0); w.toast('Back to checkpoint', 1000); w.sfx('error'); }
  function finish() { over = true; const b = best(), time = t; save.set('w3:express', { time: b.time ? Math.min(b.time, time) : time, gifts: Math.max(b.gifts, collected) }); w.end('All caches delivered!', [`Time ${fmt(time)} · ${collected} gifts collected.`, `Best time ${fmt(Math.min(b.time || time, time))}`], () => { reset(); w.resume(); }); w.sfx('win'); }
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function tick(dt: number) {
    if (over) return; t += dt;
    for (const p of plats) { // moving + crumble
      p.dx = p.dz = 0;
      if (p.type === 'move') { const nx = p.ox + Math.sin(w.time * p.sp + p.ph) * p.ax, nz = p.oz + Math.sin(w.time * p.sp + p.ph) * p.az; p.dx = nx - p.x; p.dz = nz - p.z; p.x = nx; p.z = nz; }
      if (p.type === 'crumble') { if (p.cr > 0) { p.cr += dt; if (p.cr > 0.7) { p.fall += dt * 2; p.y = p.oy - p.fall * p.fall * 6; if (p.fall > 3) { p.cr = 0; p.fall = 0; p.y = p.oy; } } } p.m.visible = p.fall < 0.9 || true; (p.m as THREE.Mesh).scale.setScalar(p.fall > 0 ? Math.max(0.01, 1 - p.fall * 0.5) : 1); }
      p.m.position.set(p.x, p.y, p.z);
    }
    if (standing && standing.type === 'move' && pl.onGround) { pl.pos.x += standing.dx; pl.pos.z += standing.dz; }
    w.lookUpdate(dt); pl.update(dt); w.follow(pl.pos, dt, 8);
    // detect standing platform
    standing = null;
    for (const p of plats) if (p.fall < 0.9 && Math.abs(pl.pos.x - p.x) <= p.hw && Math.abs(pl.pos.z - p.z) <= p.hw && Math.abs(pl.pos.y - (p.y + 0.4)) < 0.2 && pl.onGround) { standing = p; break; }
    if (standing) {
      offGround = 0; if (standing.type === 'crumble' && standing.cr === 0) { standing.cr = 0.001; w.sfx('pop', 0.6); }
      if (standing.type === 'bounce' && (pl.landed || w.hit('Space') === false) && pl.vel.y <= 0 && pl.onGround) { pl.vel.y = 24; pl.onGround = false; pl.jumps = 0; w.sfx('bounce'); w.burst(pl.pos, 0xff6a8a, 16, 6); }
      if (standing.cp) { cp = { x: standing.x, y: standing.y + 0.4, z: standing.z }; }
    } else if (pl.onGround) { offGround += dt; if (offGround > 1.5) cp = null; }
    if (cp && pl.pos.y < cp.y - 14) respawn();
    // gifts
    for (const g of gifts) {
      if (g.got) continue; g.m.rotation.y += dt * 1.8; g.m.position.y = g.y + Math.sin(w.time * 2 + g.x) * 0.25;
      if (Math.hypot(g.x - pl.pos.x, g.z - pl.pos.z) < (g.cache >= 0 ? 3 : 1.6) && Math.abs(g.y - pl.pos.y - 1.3) < (g.cache >= 0 ? 3.2 : 1.8)) {
        g.got = true; w.popText(g.m.position.clone().setY(g.m.position.y + 1.5), g.cache >= 0 ? 'CACHE!' : '+1★', g.cache >= 0 ? '#7dff9a' : '#ffd36b', g.cache >= 0 ? 1.6 : 0.9); w.scene.remove(g.m); w.burst(g.m.position, 0xffd36b, g.cache >= 0 ? 60 : 14, g.cache >= 0 ? 12 : 5, 4); w.sfx(g.cache >= 0 ? 'win' : 'coin', 1 + collected * 0.01);
        if (g.cache >= 0) { caches[g.cache] = true; const n = caches.filter(Boolean).length; w.toast(`Present Cache ${n}/${COURSES} recovered!`, 2400); cacheMesh[g.cache * 2 + 1].visible = false; if (n === COURSES) finish(); } else collected++;
      }
    }
    // train
    trainT += dt * 0.28; if (train) { const a = trainT; train.children.forEach((car, i) => { const aa = a - i * 0.16; car.position.set(Math.cos(aa) * 44, w.height(44, 0) + 0.3, Math.sin(aa) * 44); car.rotation.y = -aa; }); }
    // hint
    let nd = 1e9, ni = -1; cachePos.forEach((p, i) => { if (!caches[i]) { const d = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z); if (d < nd) { nd = d; ni = i; } } });
    hint = ni >= 0 ? arrow(cachePos[ni], nd, ni) : '';
    cast.update(dt, pl.pos, pl.vel); guide.update(dt, pl.pos);
    disc.update(dt, pl.pos, () => { /* shards are pure collectibles here */ });
    w.setHud(hud() + cast.hud() + disc.hud() + disc.minimap(pl.pos, w.camYaw, 120, cachePos.filter((_, i) => !caches[i]).map((p) => ({ x: p.x, z: p.z, c: '#ffd36b' }))) + guide.html());
  }
  function arrow(p: THREE.Vector3, d: number, i: number) {
    const ang = Math.atan2(p.x - pl.pos.x, p.z - pl.pos.z) - (w.camYaw + Math.PI), deg = -(ang * 180) / Math.PI;
    return `<div style="display:flex;align-items:center;gap:10px"><div style="width:30px;height:30px;transform:rotate(${deg}deg);font-size:30px;line-height:30px">▲</div><div>${NAMES[i]}<br><span style="opacity:.8;font-size:14px">${Math.round(d)} m away</span></div></div>`;
  }
  function hud() {
    const n = caches.filter(Boolean).length;
    return `<div style="position:absolute;left:18px;top:14px;font-size:20px;font-weight:700">Caches ${n}/${COURSES}<div style="font-size:16px;font-weight:400;margin-top:4px">★ ${collected} gifts · ${fmt(t)}</div><div style="margin-top:10px;font-size:16px;font-weight:400;opacity:.95">${hint}</div></div>
    <div style="position:absolute;right:110px;top:14px;font-size:14px;opacity:.7">Best ${best().time ? fmt(best().time) : '—'}</div>
    <div style="position:absolute;left:50%;bottom:24px;transform:translateX(-50%);font-size:16px;opacity:.85;background:#0b1430aa;padding:6px 14px;border-radius:0">${pl.onGround ? '' : pl.jumps < 2 ? 'Press Space again to double jump' : ''}</div>`;
  }
  void clamp;
  return mode;
}
