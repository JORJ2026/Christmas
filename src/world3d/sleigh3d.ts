import * as THREE from 'three';
import { Mode3D, World, makeSnowman, mat, rnd, clamp, TAU, dotTexture, hash2 } from './core';
import { save } from '../engine/save';
import { Cast } from './cast';
import { Guide } from './guide';
import { Discoveries } from './discover';

interface House { x: number; z: number; ty: number; m: THREE.Group }
interface Wraith { g: THREE.Group; hp: number; cd: number; ph: number; sp: number }
interface Bolt { m: THREE.Mesh; v: THREE.Vector3; life: number; own: 'p' | 'e' }
interface Gift { m: THREE.Mesh; target: House; v: THREE.Vector3 }
const GOAL = 15;

export function sleigh3d(): Mode3D {
  let w!: World, sleigh: THREE.Group, houses: House[] = [], targets: House[] = [], beams: THREE.Mesh[] = [], wraiths: Wraith[] = [], bolts: Bolt[] = [], gifts: Gift[] = [];
  const pos = new THREE.Vector3(), fwd = new THREE.Vector3();
  let yaw = 0, pitch = 0, roll = 0, speed = 30, hp = 6, delivered = 0, timeLeft = 540, score = 0, over = false, fireCd = 0, inv = 0, spawnT = 4, kills = 0, scrape = 0, kt = 0, evT = 28;
  const best = () => save.get<{ delivered: number; score: number }>('w3:sleigh', { delivered: 0, score: 0 });
  const boltG = new THREE.SphereGeometry(0.7, 8, 6);
  let cast!: Cast, guide!: Guide, disc!: Discoveries; const zeroV = new THREE.Vector3();
  const mode: Mode3D = {
    id: 'sleigh', title: 'Midnight Sleigh',
    opts: { size: 1700, seg: 220, amp: 70, flat: 90, trees: 1500, villages: 0, treeClear: 60, fog: 0.0026 },
    help: ['Fly the sleigh anywhere in a huge snowy night. Deliver presents down glowing chimneys before dawn.', 'Mouse steer (or WASD / arrows) · Shift boost · S brake · Click fire star bolts · Space drop a gift', `Deliver ${GOAL} gifts. Storm wraiths hunt you, so shoot them down.`, 'Fly low over a lit beam and press Space. Do not scrape the ground!'],
    mobileHelp: ['Left thumb: steer and pitch · Right side: drag to steer too', 'FIRE shoots star bolts (hold) · GIFT drops a present · BOOST speeds up', 'Fly low over a golden beam, then tap GIFT. Do not scrape the ground!', `Deliver ${GOAL} gifts before dawn.`],
    touch: [{ label: 'FIRE', code: 'Mouse0' }, { label: 'GIFT', code: 'Space' }, { label: 'BOOST', code: 'ShiftLeft' }],
    init(world) { w = world; w.dbg.pos = () => pos; cast = new Cast(w);
      disc = new Discoveries(w, 'sleigh'); for (let i = 0; i < 20; i++) { const a = rnd(0, TAU), r = rnd(120, 680), x = Math.cos(a) * r, z = Math.sin(a) * r; disc.addShard(x, w.height(x, z) + rnd(30, 70), z, true); }
      { let y0 = NaN; const houseT = () => { let b: House | null = null, bd = 1e9; for (const t of targets) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d < bd) { bd = d; b = t; } } return b ? new THREE.Vector3(b.x, b.ty, b.z) : null; };
        guide = new Guide(w, 'sleigh', [
          { text: 'Steer the sleigh: move the mouse or use WASD', touchText: 'Drag to steer the sleigh', done: () => { if (Number.isNaN(y0)) y0 = yaw; return Math.abs(yaw - y0) > 0.35; } },
          { text: 'Hold Shift to boost, S to brake', touchText: 'Tap BOOST to speed up', done: () => w.keys.has('ShiftLeft') || w.keys.has('KeyS') || w.touchBtn.size > 0 },
          { text: 'Fly toward the glowing chimney, low and slow', done: () => { const t = houseT(); return !!t && Math.hypot(t.x - pos.x, t.z - pos.z) < 60; }, target: houseT },
          { text: 'Press Space to drop the gift down the chimney', touchText: 'Tap GIFT over the chimney', done: () => delivered > 0, target: houseT },
        ], { beam: false });
        guide.objective = () => ({ text: `Deliver gifts: ${delivered}/${GOAL}. Shoot storm wraiths that chase you. Watch the clock`, target: houseT() }); } ['moonwhisker','glimmer','jingle','bolt','tumble'].forEach((id, i) => { const a = i * 1.26 + 0.3, d = 220 + i * 70; const x = Math.cos(a) * d, z = Math.sin(a) * d; cast.place(id, x, z, { fly: 60 + (i % 2) * 20 }); }); build(); reset(); w.e.music('sleigh', 0.5); },
    update(dt) { tick(dt); },
  };
  function house(x: number, z: number) {
    const y = w.height(x, z), s = rnd(5, 8), h = rnd(4, 6.5), g = new THREE.Group(), ry = Math.round(rnd(0, 3)) * (Math.PI / 2);
    const body = new THREE.Mesh(new THREE.BoxGeometry(s, h, s * 0.9), mat([0x8b4a3a, 0x6a5a8a, 0x4a7a6a, 0x9a7a3a][Math.floor(hash2(x, z) * 4)], 0x1a0a08)), roof = new THREE.Mesh(new THREE.ConeGeometry(s * 0.85, s * 0.7, 4), mat(0xf4f8ff)), ch = new THREE.Mesh(new THREE.BoxGeometry(1, 2.6, 1), mat(0x4a3a36)), cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.3, 1.25), mat(0xffffff));
    body.position.y = h / 2; roof.position.y = h + s * 0.3; roof.rotation.y = Math.PI / 4; ch.position.set(s * 0.25, h + s * 0.45, 0); cap.position.set(s * 0.25, h + s * 0.45 + 1.4, 0);
    const win = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffc66a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); win.scale.setScalar(s * 1.2); win.position.set(0, h * 0.5, s * 0.46);
    g.add(body, roof, ch, cap, win); g.position.set(x, y, z); g.rotation.y = ry; body.castShadow = true; w.scene.add(g);
    const c = new THREE.Vector3(s * 0.25, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); return { x: x + c.x, z: z + c.z, ty: y + h + s * 0.45 + 1.5, m: g } as House;
  }
  function build() {
    for (let t = 0; t < 9; t++) { const a = t * 2.4 + 0.5, d = 140 + (t % 4) * 150 + hash2(t, 7) * 90, cx = Math.cos(a) * d, cz = Math.sin(a) * d, n = Math.round((9 + (t % 3) * 2) * Math.min(2.4, 0.4 + w.gfx.props * 0.3)); for (let i = 0; i < n; i++) { const x = cx + rnd(-45, 45), z = cz + rnd(-45, 45); if (w.height(x, z) < -8) continue; houses.push(house(x, z)); } }
    // north pole workshop landmark
    for (let i = 0; i < 6; i++) { const x = Math.cos(i * 1.05) * 30, z = Math.sin(i * 1.05) * 30; houses.push(house(x, z)); }
    sleigh = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 4.4), mat(0xc2263a, 0x300408)), prow = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.18, 8, 16, Math.PI), mat(0xffc531, 0x4a3a08)); prow.position.set(0, 0.7, 2.3); prow.rotation.y = Math.PI / 2; prow.rotation.z = Math.PI / 2; body.position.y = 0.6; sleigh.add(body, prow);
    for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 5.4), mat(0xffd36b, 0x4a3a08)); r.position.set(sx * 1.1, -0.1, 0.2); sleigh.add(r); }
    const sn = makeSnowman({ hat: 'santa', scarf: 0xffffff, scale: 0.8 }); sn.position.set(0, 0.9, -0.3); sleigh.add(sn);
    for (let i = 0; i < 4; i++) { const d = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1, 2), mat(0x8a5a3a)), hd = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.9), mat(0x8a5a3a)); hd.position.set(0, 0.7, 1.3); b.position.y = 0.2; d.add(b, hd); if (i === 0) { const nose = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xff3030, blending: THREE.AdditiveBlending, transparent: true })); nose.position.set(0, 0.7, 1.9); nose.scale.setScalar(2); d.add(nose); } d.position.set((i % 2 ? 1 : -1) * 1.2, 0, 5.5 + Math.floor(i / 2) * 3); sleigh.add(d); }
    sleigh.traverse((o) => { o.castShadow = true; }); w.scene.add(sleigh);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.6, 700, 14, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); b.visible = false; w.scene.add(b); beams.push(b); }
  }
  function pickTargets() { targets = targets.filter((t) => !t.m.userData.done); const pool = houses.filter((h) => !h.m.userData.done && !targets.includes(h) && Math.hypot(h.x - pos.x, h.z - pos.z) > 120 && Math.hypot(h.x - pos.x, h.z - pos.z) < 600); while (targets.length < 3 && pool.length) targets.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]); }
  function reset() {
    disc?.reset();
    for (const wr of wraiths) w.scene.remove(wr.g); for (const b of bolts) w.scene.remove(b.m); for (const g of gifts) w.scene.remove(g.m);
    wraiths = []; bolts = []; gifts = []; houses.forEach((h) => { h.m.userData.done = false; h.m.children.forEach((c) => { if ((c as THREE.Mesh).material && (c as THREE.Mesh).userData.glow) (c as THREE.Mesh).userData.glow = false; }); }); targets = [];
    pos.set(0, w.height(0, 0) + 70, 60); yaw = Math.PI; pitch = 0.05; roll = 0; speed = 32; hp = 6; delivered = 0; timeLeft = 540; score = 0; over = false; kills = 0; inv = 0; spawnT = 6; evT = 28; w.ended = false; pickTargets();
    sleigh.position.copy(pos); w.camera.position.set(pos.x, pos.y + 6, pos.z + 18);
  }
  function mkWraith() {
    const a = rnd(0, TAU), d = rnd(150, 230), x = pos.x + Math.cos(a) * d, z = pos.z + Math.sin(a) * d, y = Math.max(w.height(x, z) + 25, pos.y + rnd(-20, 20)), g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 0), new THREE.MeshStandardMaterial({ color: 0x2a1a4a, emissive: 0x6a2aff, emissiveIntensity: 0.7, flatShading: true }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0x9a5aff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); halo.scale.setScalar(16); g.add(core, halo);
    for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.5, 3, 5), mat(0x4a2a8a, 0x3a1a8a)); sp.position.set(Math.cos(i * 1.05) * 3, Math.sin(i * 2.1) * 1.5, Math.sin(i * 1.05) * 3); sp.lookAt(sp.position.clone().multiplyScalar(2)); sp.rotateX(Math.PI / 2); g.add(sp); }
    g.position.set(x, y, z); w.scene.add(g); wraiths.push({ g, hp: 3, cd: rnd(1.5, 3), ph: rnd(0, TAU), sp: rnd(30, 38) });
  }
  function shoot(own: 'p' | 'e', from: THREE.Vector3, dir: THREE.Vector3, v: number) {
    const m = new THREE.Mesh(boltG, new THREE.MeshBasicMaterial({ color: own === 'p' ? 0x9ef0e0 : 0xc27aff })); m.position.copy(from); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: own === 'p' ? 0x7fffe0 : 0xa04aff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); halo.scale.setScalar(own === 'p' ? 5 : 7); m.add(halo); w.scene.add(m); bolts.push({ m, v: dir.clone().multiplyScalar(v), life: own === 'p' ? 1.6 : 4, own });
  }
  function finish(winGame: boolean) { over = true; const b = best(), fs = score + delivered * 200 + Math.round(timeLeft) * (winGame ? 2 : 0); save.set('w3:sleigh', { delivered: Math.max(b.delivered, delivered), score: Math.max(b.score, fs) }); w.end(winGame ? 'Christmas is saved!' : hp <= 0 ? 'Shot down…' : 'Dawn broke…', [`Delivered ${delivered}/${GOAL} gifts · ${kills} wraiths downed.`, `Score ${fs} · Best ${Math.max(b.score, fs)}`], () => { reset(); w.resume(); }); w.sfx(winGame ? 'win' : 'lose'); }
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function tick(dt: number) {
    if (over) return; timeLeft -= dt; inv -= dt; fireCd -= dt; if (timeLeft <= 0) return finish(false);
    // steering
    const yawIn = ((w.down('KeyA') || w.down('ArrowLeft') ? 1 : 0) - (w.down('KeyD') || w.down('ArrowRight') ? 1 : 0)) - (w.touch ? w.stick.x : 0);
    yaw -= w.lookX * 0.0021; pitch -= w.lookY * 0.0021; w.lookX = w.lookY = 0;
    pitch += ((w.down('ArrowUp') || w.down('KeyW') ? 1 : 0) - (w.down('ArrowDown') ? 1 : 0)) * 0.9 * dt - (w.touch ? w.stick.z * 0.9 * dt : 0);
    yaw += yawIn * 1.3 * dt; pitch = clamp(pitch, -0.85, 0.85); const tgtRoll = clamp(yawIn * 0.6 + 0, -0.7, 0.7); roll += (tgtRoll - roll) * Math.min(1, dt * 4);
    const boost = w.down('ShiftLeft') || w.down('ShiftRight'), brake = w.down('KeyS') && !w.down('ArrowUp'); const tgtSp = boost ? 56 : brake ? 16 : 32; speed += (tgtSp - speed) * Math.min(1, dt * 1.5);
    fwd.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); // sleigh model faces +z
    pos.addScaledVector(fwd, speed * dt); const lim = 790, r = Math.hypot(pos.x, pos.z); if (r > lim) { pos.x *= lim / r; pos.z *= lim / r; yaw += dt * 2; }
    const gh = w.height(pos.x, pos.z) + 7; scrape -= dt; if (pos.y < gh) { pos.y = gh; if (pitch < 0) pitch += dt * 1.5; if (scrape <= 0 && pos.y - (gh - 7) < 7.5) { scrape = 0.8; if (inv <= 0 && pos.y <= gh + 0.01) { w.burst(pos, 0xffffff, 18, 8, 4); w.sfx('land'); speed *= 0.8; } } } pos.y = Math.min(pos.y, 320);
    sleigh.position.copy(pos); sleigh.rotation.set(-pitch * 0.9, yaw, roll, 'YXZ');
    const back = fwd.clone().multiplyScalar(-1); if (++kt % 2 === 0) w.burst(pos.clone().addScaledVector(back, 3), 0xffd36b, 1, 1, 0.5);
    // camera (behind, looking along heading)
    const cam = pos.clone().addScaledVector(fwd, -17); cam.y += 5.5 - pitch * 6; cam.y = Math.max(cam.y, w.height(cam.x, cam.z) + 2); w.camera.position.lerp(cam, Math.min(1, dt * 6)); tmp.copy(pos).addScaledVector(fwd, 30); w.camera.lookAt(tmp); w.camera.rotateZ(-roll * 0.3);
    // fire
    if ((w.mouse[0] || w.down('KeyF')) && fireCd <= 0) {
      fireCd = 0.14; tmp.copy(fwd); let bestD = 0.0; for (const wr of wraiths) { tmp2.copy(wr.g.position).sub(pos); const d = tmp2.length(); tmp2.normalize(); const dot = tmp2.dot(fwd); if (dot > 0.985 && d < 260 && dot > bestD) { bestD = dot; tmp.copy(wr.g.position).addScaledVector(fwd, 0).sub(pos).normalize(); } }
      shoot('p', pos.clone().addScaledVector(fwd, 4).setY(pos.y + 0.5), tmp.lerp(fwd, 0.2).normalize(), 150); w.sfx('shoot', 1.2);
    }
    // gift
    if (w.hit('Space') || w.click(2)) {
      let tg: House | null = null, td = 1e9; for (const t of targets) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d < td) { td = d; tg = t; } }
      if (tg && td < 55 && pos.y - tg.ty < 90) { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mat(0xd22b3a, 0x401018)); m.position.copy(pos).setY(pos.y - 2); w.scene.add(m); gifts.push({ m, target: tg, v: fwd.clone().multiplyScalar(speed * 0.4) }); w.sfx('throw'); } else { w.toast(tg ? 'Get closer to the beam, fly low' : 'No target', 900); w.sfx('error'); }
    }
    for (const g of gifts.slice()) { const tp = tmp.set(g.target.x, g.target.ty, g.target.z); g.v.addScaledVector(tp.clone().sub(g.m.position).normalize(), 70 * dt); g.v.y -= 9 * dt; g.v.clampLength(0, 55); g.m.position.addScaledVector(g.v, dt); g.m.rotation.x += dt * 5; g.m.rotation.z += dt * 3;
      if (g.m.position.distanceTo(tp) < 3.2) { w.scene.remove(g.m); gifts.splice(gifts.indexOf(g), 1); g.target.m.userData.done = true; delivered++; score += 200; w.popText(tp.clone().setY(tp.y + 4), 'Delivered! +200', '#7dff9a', 1.8); timeLeft = Math.min(600, timeLeft + 20); w.burst(tp.clone(), 0xffd36b, 60, 14, 12); w.burst(tp.clone(), 0xff5a5a, 30, 10, 12); w.sfx('win'); w.toast(`Delivered! ${delivered}/${GOAL}  +20s`, 1800); pickTargets(); if (delivered >= GOAL) return finish(true); } }
    // beams
    beams.forEach((b, i) => { const t = targets[i]; b.visible = !!t; if (t) { b.position.set(t.x, t.ty + 340, t.z); (b.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.1 * Math.sin(w.time * 3 + i); } });
    // random events
    evT -= dt; if (evT <= 0) {
      evT = 30 + Math.random() * 15; const r = Math.random();
      if (r < 0.4) { w.toast('GIFT RAIN! Fly through the golden stars', 2600); w.sfx('jingle'); for (let i = 0; i < 6; i++) disc.addShard(pos.x + fwd.x * (60 + i * 28) + (Math.random() - 0.5) * 40, pos.y + fwd.y * (60 + i * 28) + (Math.random() - 0.5) * 16, pos.z + fwd.z * (60 + i * 28) + (Math.random() - 0.5) * 40, true); }
      else if (r < 0.75) { w.toast('AMBUSH! Wraiths close in', 2400); w.sfx('boom'); for (let i = 0; i < 3; i++) mkWraith(); }
      else { w.toast('Lost elf rescued! +1 heart, +15s', 2600); w.sfx('win'); hp = Math.min(6, hp + 1); timeLeft = Math.min(600, timeLeft + 15); score += 100; w.popText(pos.clone().setY(pos.y + 6), 'Rescue +100', '#7dff9a', 1.8); }
    }
    // wraiths
    spawnT -= dt; if (spawnT <= 0 && wraiths.length < 3 + Math.floor(delivered / 4)) { mkWraith(); spawnT = Math.max(3, 8 - delivered * 0.4); }
    for (const wr of wraiths.slice()) {
      const wp = wr.g.position; tmp.copy(pos).sub(wp); const d = tmp.length(); tmp.normalize(); const side = tmp2.set(-tmp.z, 0, tmp.x);
      const want = d > 70 ? 1 : d < 40 ? -0.5 : 0; wp.addScaledVector(tmp, want * wr.sp * dt).addScaledVector(side, Math.sin(w.time * 0.8 + wr.ph) * 14 * dt); wp.y = Math.max(wp.y, w.height(wp.x, wp.z) + 12); wr.g.rotation.y += dt * 1.5; wr.g.rotation.x += dt * 0.7;
      wr.cd -= dt; if (wr.cd <= 0 && d < 150) { const lead = pos.clone().addScaledVector(fwd, speed * (d / 60)); shoot('e', wp, lead.sub(wp).normalize(), 60); wr.cd = rnd(2, 3.2); w.sfx('zap', 0.6); }
    }
    for (const b of bolts.slice()) {
      b.m.position.addScaledVector(b.v, dt); b.life -= dt; let dead = b.life <= 0; const p = b.m.position;
      if (!dead && b.own === 'p') for (const wr of wraiths) if (wr.g.position.distanceTo(p) < 5) { wr.hp--; dead = true; w.burst(p, 0xc27aff, 14, 8, 2); w.sfx('hit', 1.3); if (wr.hp <= 0) { w.scene.remove(wr.g); wraiths.splice(wraiths.indexOf(wr), 1); kills++; score += 100; w.burst(wr.g.position, 0xb06aff, 50, 16, 4); w.sfx('boom'); if (kills % 4 === 0 && hp < 6) { hp++; w.toast('+1 health', 1000); } } break; }
      if (!dead && b.own === 'e' && inv <= 0 && p.distanceTo(pos) < 3.8) { hp -= w.dm; inv = 1.2; dead = true; w.burst(pos, 0xff5a8a, 24, 10, 4); w.sfx('hurt'); w.e.shake(0.6); if (hp <= 0) return finish(false); }
      if (!dead && p.y < w.height(p.x, p.z)) dead = true;
      if (dead) { w.scene.remove(b.m); bolts.splice(bolts.indexOf(b), 1); }
    }
    cast.update(dt, pos, zeroV); guide.update(dt, pos);
    disc.update(dt, pos, () => { score += 50; timeLeft = Math.min(600, timeLeft + 4); });
    w.setHud(hud() + cast.hud() + disc.hud() + guide.html());
  }
  function hud() {
    let near: House | null = null, nd = 1e9; for (const t of targets) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d < nd) { nd = d; near = t; } }
    const mm = 64; let dots = ''; const c = Math.cos(yaw), s = Math.sin(yaw);
    const dot = (x: number, z: number, col: string, sz: number) => { const dx = x - pos.x, dz = z - pos.z, rx = (dx * c - dz * s) / 500, rz = (dx * s + dz * c) / 500, k = Math.hypot(rx, rz) > 1 ? 1 / Math.hypot(rx, rz) : 1; dots += `<i style="position:absolute;left:${mm + rx * k * mm - sz / 2}px;top:${mm - rz * k * mm - sz / 2}px;width:${sz}px;height:${sz}px;border-radius:0;background:${col}"></i>`; };
    targets.forEach((t) => dot(t.x, t.z, '#ffd36b', 8)); wraiths.forEach((x) => dot(x.g.position.x, x.g.position.z, '#c27aff', 6));
    let arrow = ''; if (near) { const ang = Math.atan2(near.x - pos.x, near.z - pos.z) - yaw + Math.PI; arrow = `<div style="display:flex;align-items:center;gap:10px;margin-top:10px"><div style="font-size:26px;transform:rotate(${(ang * 180) / Math.PI}deg)">▲</div><div>Chimney ${Math.round(nd)} m<br><span style="font-size:13px;opacity:.8">${nd < 55 ? 'IN RANGE — Space to drop!' : 'follow the golden beam'}</span></div></div>`; }
    const m = Math.floor(timeLeft / 60), sc = String(Math.floor(timeLeft % 60)).padStart(2, '0');
    return `<div style="position:absolute;left:18px;top:14px">${w.bar('Health', hp, 6, '#ff5a6a')}<div style="font-size:20px;font-weight:700;margin-top:4px">Gifts ${delivered}/${GOAL}</div><div style="font-size:15px;opacity:.9">Dawn in ${m}:${sc} · Score ${score}</div>${arrow}</div>
    <div style="position:absolute;right:110px;top:14px;font-size:14px;opacity:.8;text-align:right">${Math.round(speed * 3.6)} km/h · alt ${Math.round(pos.y - w.height(pos.x, pos.z))} m<br>Best ${best().score}</div>
    <div style="position:absolute;left:18px;bottom:18px;width:${mm * 2}px;height:${mm * 2}px;border-radius:0;background:#0b1430aa;border:2px solid #fff6"><i style="position:absolute;left:${mm - 4}px;top:${mm - 4}px;width:8px;height:8px;background:#7fe3ff;border-radius:0"></i>${dots}</div>
    <div style="position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px;border:2px solid #9ef0e099;border-radius:0"></div>`;
  }
  return mode;
}
