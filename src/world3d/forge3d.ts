import * as THREE from 'three';
import { Mode3D, World, Walker, makeSnowman, mat, rnd, clamp, TAU, dotTexture } from './core';
import { save } from '../engine/save';
import { Cast } from './cast';
import { Guide } from './guide';
import { Discoveries } from './discover';

const HATS = { top: { name: 'Top hat', c: 0x20232e }, santa: { name: 'Santa hat', c: 0xd22b3a }, beanie: { name: 'Beanie', c: 0x2aa68f } } as const;
const SCARVES = [{ name: 'Red scarf', c: 0xd22b3a }, { name: 'Green scarf', c: 0x2a9a5a }, { name: 'Blue scarf', c: 0x3a7bd5 }, { name: 'Gold scarf', c: 0xf2c230 }];
type HatK = keyof typeof HATS;
interface Plot { x: number; z: number; ring: THREE.Mesh; layers: { r: number; m: THREE.Mesh }[]; hat: HatK; scarf: number; sign: THREE.Sprite; cv: HTMLCanvasElement; state: 'empty' | 'built' | 'done'; hatOn: boolean; scarfOn: boolean; quality: number; top: number; g: THREE.Group }
interface Item { kind: 'hat' | 'scarf'; id: number; m: THREE.Object3D; x: number; z: number; y: number; cd: number }
const GOAL = 5;

function hatMesh(k: HatK, s: number) {
  const g = new THREE.Group(), c = HATS[k].c;
  if (k === 'top') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 18), mat(c)), t = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.6, 18), mat(c)); t.position.y = 0.33; const band = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.41, 0.1, 18), mat(0xd22b3a)); band.position.y = 0.12; g.add(b, t, band); }
  else if (k === 'santa') { const co = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.95, 16), mat(c)); co.position.y = 0.45; co.rotation.x = -0.15; const r = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.11, 8, 20), mat(0xffffff)); r.rotation.x = Math.PI / 2; const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), mat(0xffffff)); p.position.set(0, 0.95, -0.2); g.add(co, r, p); }
  else { const b = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 10, 0, TAU, 0, Math.PI / 2), mat(c)); b.position.y = -0.05; const p = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), mat(0xffffff)); p.position.y = 0.47; g.add(b, p); }
  g.scale.setScalar(s); return g;
}
function scarfMesh(c: number, r: number) { const g = new THREE.Group(), t = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.22, 8, 22), mat(c)); t.rotation.x = Math.PI / 2; const tail = new THREE.Mesh(new THREE.BoxGeometry(r * 0.4, r * 1.4, r * 0.12), mat(c)); tail.position.set(r * 0.5, -r * 0.7, r * 0.8); tail.rotation.z = 0.15; g.add(t, tail); return g; }

export function forge3d(): Mode3D {
  let w!: World, pl!: Walker, plots: Plot[] = [], items: Item[] = [], loose: { m: THREE.Mesh; r: number }[] = [], trail: THREE.Mesh[] = [], trailN = 0;
  let rolling: { m: THREE.Mesh; r: number } | null = null, hatHeld: number | null = null, scarfHeld: number | null = null, built = 0, score = 0, hint = '', over = false, pickCd = 0;
  const hatKeys = Object.keys(HATS) as HatK[], snowM = new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.85, emissive: 0x2a3d70, emissiveIntensity: 0.5 });
  const trailM = new THREE.MeshBasicMaterial({ color: 0x8696b8, transparent: true, opacity: 0.55, depthWrite: false });
  const best = () => save.get<{ score: number; built: number }>('w3:forge', { score: 0, built: 0 });
  let cast!: Cast, guide!: Guide, disc!: Discoveries;
  const mode: Mode3D = {
    id: 'forge', title: 'Frosty Forge',
    opts: { size: 420, seg: 140, amp: 22, flat: 70, trees: 420, villages: 3, treeClear: 38 },
    help: ['Roll snow into giant balls, stack them into snowmen and dress them to order.', 'E: start rolling / drop the ball on a glowing plot / dress a snowman', 'WASD move · Mouse look · Space jump', `Roll over fresh snow to grow the ball. Base big, middle medium, head small. Build ${GOAL} snowmen.`],
    mobileHelp: ['Left thumb: move · Right side: drag to look', 'ACT: roll a snowball / drop it on a glowing ring / dress a snowman', 'Roll over fresh snow to grow the ball. Base big, middle medium, head small.', `Build ${GOAL} snowmen and dress them to order.`],
    touch: [{ label: 'ACT', code: 'KeyE' }, { label: 'JUMP', code: 'Space' }, { label: 'RUN', code: 'ShiftLeft' }],
    init(world) { w = world; w.dbg.pl = () => pl; cast = new Cast(w);
      disc = new Discoveries(w, 'forge'); disc.scatter(165, 18, 36); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.9, r = 70 + (i % 2) * 40; disc.landmark(Math.cos(a) * r, Math.sin(a) * r); }
      { let sx = NaN, sz = NaN; const plotT = () => { let b: Plot | null = null, bd = 1e9; for (const p of plots) { if (p.state !== 'empty') continue; const d = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z); if (d < bd) { bd = d; b = p; } } return b ? new THREE.Vector3(b.x, 0, b.z) : null; };
        guide = new Guide(w, 'forge', [
          { text: 'Move around: WASD', touchText: 'Drag the left side of the screen to move', done: () => { if (Number.isNaN(sx)) { sx = pl.pos.x; sz = pl.pos.z; } return Math.hypot(pl.pos.x - sx, pl.pos.z - sz) > 5; } },
          { text: 'Press E to start rolling a snowball, then walk to grow it', touchText: 'Tap ACT to start rolling, then walk to grow the ball', done: () => rolling !== null },
          { text: 'Keep rolling over fresh snow until the ball is big (BASE size)', done: () => (rolling?.r ?? 0) >= 1.4 || plots.some((p) => p.state !== 'empty' || p.layers.length > 0) },
          { text: 'Walk to a glowing ring and press E to drop it. Build big, medium, then small', touchText: 'Walk to a glowing ring and tap ACT to drop the ball', done: () => plots.some((p) => p.layers.length > 0), target: plotT },
        ]);
        guide.objective = () => { let b: Plot | null = null, bd = 1e9; for (const p of plots) { if (p.state === 'done') continue; const d = Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z); if (d < bd) { bd = d; b = p; } }
          const tg = b ? new THREE.Vector3(b.x, 0, b.z) : null; if (b && b.state === 'built') return { text: `Dress the snowman: pick up a glowing hat/scarf, then press E here (${built}/${GOAL} done)`, target: tg };
          return { text: `Build snowman ${built + 1}/${GOAL}: roll big, medium, small and stack them on a ring`, target: tg }; }; } ['maestro','pip','yeti','jingle','glimmer','nuggs'].forEach((id, i) => { const a = i * 1.05 + 0.9, d = 40 + i * 13; cast.place(id, Math.cos(a) * d, Math.sin(a) * d, { wander: 6 }); }); reset(); w.e.music('forge', 0.4); },
    update(dt) { tick(dt); },
  };
  function signTex(p: Plot) {
    const c = p.cv, g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(10,20,50,.82)'; g.beginPath(); g.roundRect(4, 4, c.width - 8, c.height - 8, 18); g.fill(); g.strokeStyle = p.state === 'done' ? '#7dff9a' : '#ffd36b'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#fff'; g.font = 'bold 28px system-ui'; g.textAlign = 'center';
    if (p.state === 'done') { g.fillText('✓ Delivered!', c.width / 2, 58); g.font = '22px system-ui'; g.fillText(`Quality ${p.quality}%`, c.width / 2, 92); }
    else { g.fillText('Customer order', c.width / 2, 40); g.font = '24px system-ui'; g.fillStyle = p.hatOn ? '#7dff9a' : '#ffd36b'; g.fillText(`${p.hatOn ? '✓' : '•'} ${HATS[p.hat].name}`, c.width / 2, 74); g.fillStyle = p.scarfOn ? '#7dff9a' : '#ffd36b'; g.fillText(`${p.scarfOn ? '✓' : '•'} ${SCARVES[p.scarf].name}`, c.width / 2, 104); }
    (p.sign.material as THREE.SpriteMaterial).map!.needsUpdate = true;
  }
  function reset() {
    disc?.reset();
    for (const p of plots) { w.scene.remove(p.g, p.ring, p.sign); } for (const i of items) w.scene.remove(i.m); for (const l of loose) w.scene.remove(l.m); if (rolling) w.scene.remove(rolling.m);
    plots = []; items = []; loose = []; rolling = null; hatHeld = scarfHeld = null; built = 0; score = 0; over = false; w.ended = false;
    if (!pl) { pl = new Walker(w, makeSnowman({ hat: 'beanie', scarf: 0xf2c230 })); pl.speed = 9; for (let i = 0; i < 120; i++) { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 14), trailM); m.rotation.x = -Math.PI / 2; m.visible = false; w.scene.add(m); trail.push(m); } }
    pl.pos.set(0, w.height(0, 0), 0); pl.vel.set(0, 0, 0); w.camYaw = 0; w.camPitch = 0.4; w.camera.position.set(0, 6, 9);
    const wanted: { hat: HatK; scarf: number }[] = [];
    for (let i = 0; i < GOAL; i++) {
      const a = (i / GOAL) * TAU + 0.5, x = Math.cos(a) * 24, z = Math.sin(a) * 24, y = w.height(x, z), hat = hatKeys[i % 3], scarf = (i * 3 + 1) % 4; wanted.push({ hat, scarf });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.14, 8, 40), new THREE.MeshBasicMaterial({ color: 0xffd36b })); ring.rotation.x = Math.PI / 2; ring.position.set(x, y + 0.15, z); w.scene.add(ring);
      const cv = document.createElement('canvas'); cv.width = 300; cv.height = 120; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false, transparent: true })); sp.scale.set(7, 2.8, 1); sp.position.set(x, y + 9.5, z); sp.renderOrder = 9; w.scene.add(sp);
      const g = new THREE.Group(); w.scene.add(g);
      const p: Plot = { x, z, ring, layers: [], hat, scarf, sign: sp, cv, state: 'empty', hatOn: false, scarfOn: false, quality: 0, top: y, g }; plots.push(p); signTex(p);
    }
    const mk = (kind: 'hat' | 'scarf', id: number) => { const a = rnd(0, TAU), d = rnd(8, 52), x = Math.cos(a) * d, z = Math.sin(a) * d, y = w.height(x, z); if (Math.hypot(x, z) > 18 && Math.hypot(x, z) < 30 && w.inObstacle(x, z, y)) return; const m = kind === 'hat' ? hatMesh(hatKeys[id], 1.1) : scarfMesh(SCARVES[id].c, 0.7); m.position.set(x, y + 1.2, z); const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: kind === 'hat' ? HATS[hatKeys[id]].c : SCARVES[id].c, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); halo.scale.setScalar(3.2); m.add(halo); w.scene.add(m); items.push({ kind, id, m, x, z, y, cd: 0 }); };
    for (const o of wanted) { mk('hat', hatKeys.indexOf(o.hat)); mk('scarf', o.scarf); }
    for (let i = 0; i < 8; i++) { mk('hat', i % 3); mk('scarf', i % 4); }
  }
  function layerOk(p: Plot, r: number) {
    const n = p.layers.length;
    if (n === 0) return r >= 1.4 || 'Too small for a base. Roll it bigger (at least 1.4).';
    const below = p.layers[n - 1].r;
    if (n === 1) return (r >= 0.8 && r <= below * 0.86) || (r > below * 0.86 ? 'Too big for the middle. It must be clearly smaller than the base.' : 'Too small for a middle. Roll it a bit more.');
    return (r >= 0.45 && r <= below * 0.86) || (r > below * 0.86 ? 'Too big for a head.' : 'Too small for a head.');
  }
  function placeOn(p: Plot, r: number, mesh: THREE.Mesh) {
    const y = p.layers.reduce((a, l) => a + l.r * 2 * 0.86, 0) + r; mesh.position.set(p.x, p.top + 0.1 + y, p.z); p.layers.push({ r, m: mesh });
    if (p.layers.length === 3) {
      const hy = mesh.position.y; const eye = new THREE.MeshStandardMaterial({ color: 0x15181f }), noseM = new THREE.MeshStandardMaterial({ color: 0xff8a2a });
      const fz = Math.atan2(pl.pos.x - p.x, pl.pos.z - p.z), grp = new THREE.Group(); grp.position.set(p.x, hy, p.z); grp.rotation.y = fz;
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r * 0.12, 8, 8), eye); e.position.set(sx * r * 0.34, r * 0.2, r * 0.9); grp.add(e); }
      const nose = new THREE.Mesh(new THREE.ConeGeometry(r * 0.14, r * 0.9, 8), noseM); nose.rotation.x = Math.PI / 2; nose.position.set(0, 0, r * 1.15); grp.add(nose);
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(p.layers[1].r * 0.1, 8, 8), eye); b.position.set(0, -r * 1.2 - 0.0 + 0, 0); b.position.set(0, -(r + p.layers[1].r * (0.9 - i * 0.55)) + 0.0, p.layers[1].r * 0.9 - i * 0.12); grp.add(b); }
      p.g.add(grp); p.state = 'built'; signTex(p);
      const [b, m, h] = p.layers.map((l) => l.r); const q = 100 - 140 * (Math.abs(m / b - 0.68) + Math.abs(h / m - 0.68)); p.quality = Math.round(clamp(q, 35, 100)); w.toast(`Snowman built! Proportions ${p.quality}%. Now dress it (hat + scarf).`, 2600); w.sfx('build'); w.burst(mesh.position, 0xffffff, 30, 8, 5);
    }
  }
  function dropBall() {
    const r = rolling!; let done = false;
    for (const p of plots) {
      if (p.state !== 'empty' || Math.hypot(p.x - r.m.position.x, p.z - r.m.position.z) > 3.4 + r.r * 0.3) continue;
      const ok = layerOk(p, r.r); if (ok !== true) { w.toast(ok, 2200); w.sfx('error'); break; }
      placeOn(p, r.r, r.m); done = true; w.sfx('place'); w.burst(r.m.position, 0xffffff, 12, 5); break;
    }
    if (!done) { r.m.position.y = w.height(r.m.position.x, r.m.position.z) + r.r; loose.push(r); w.sfx('land'); }
    rolling = null;
  }
  function dress(p: Plot) {
    const head = p.layers[2], mid = p.layers[1]; let did = false;
    if (!p.hatOn && hatHeld !== null) { if (hatHeld === hatKeys.indexOf(p.hat)) { const h = hatMesh(p.hat, head.r * 1.35); h.position.set(p.x, head.m.position.y + head.r * 0.82, p.z); p.g.add(h); p.hatOn = true; hatHeld = null; did = true; } else { w.toast(`They want a ${HATS[p.hat].name}, not that one.`, 1800); w.sfx('error'); return; } }
    if (!p.scarfOn && scarfHeld !== null) { if (scarfHeld === p.scarf) { const s = scarfMesh(SCARVES[p.scarf].c, head.r * 0.9); s.position.set(p.x, head.m.position.y - head.r * 0.82, p.z); s.scale.setScalar(1); p.g.add(s); p.scarfOn = true; scarfHeld = null; did = true; void mid; } else { w.toast(`They want a ${SCARVES[p.scarf].name}.`, 1800); w.sfx('error'); return; } }
    if (!did) { w.toast('Find the right hat and scarf first.', 1500); return; }
    w.sfx('upgrade'); signTex(p);
    if (p.hatOn && p.scarfOn) { p.state = 'done'; built++; score += 100 + p.quality * 3; w.popText(head.m.position.clone().setY(head.m.position.y + 3), `+${100 + p.quality * 3}`, '#ffd36b', 1.2); signTex(p); w.sfx('win'); w.burst(head.m.position, 0xffd36b, 60, 10, 6); w.burst(head.m.position, 0xff6a6a, 30, 8, 6); w.toast(`Order complete! +${100 + p.quality * 3} (${built}/${GOAL})`, 2400); if (built >= GOAL) finish(); }
  }
  function finish() { over = true; const b = best(); save.set('w3:forge', { score: Math.max(b.score, score), built: Math.max(b.built, built) }); w.end('Workshop Master!', [`All ${GOAL} orders delivered. Score ${score}.`, `Best: ${Math.max(b.score, score)}`], () => { reset(); w.resume(); }); w.sfx('win'); }
  function near(p: Plot, d = 5.5) { return Math.hypot(p.x - pl.pos.x, p.z - pl.pos.z) < d; }
  function tick(dt: number) {
    if (over) return; pickCd -= dt;
    w.lookUpdate(dt); pl.speed = 9 / (1 + (rolling ? rolling.r * 0.45 : 0)); const before = pl.pos.clone(); pl.update(dt); w.follow(pl.pos, dt, rolling ? 7 + rolling.r * 1.5 : 7);
    const moved = Math.hypot(pl.pos.x - before.x, pl.pos.z - before.z);
    if (rolling) {
      const r = rolling; r.r = clamp(r.r + (moved * 0.05) / r.r, 0.4, 3.0); r.m.scale.setScalar(r.r);
      const f = r.r + 0.9; r.m.position.set(pl.pos.x + Math.sin(pl.yaw) * f, w.height(pl.pos.x + Math.sin(pl.yaw) * f, pl.pos.z + Math.cos(pl.yaw) * f) + r.r * 0.95, pl.pos.z + Math.cos(pl.yaw) * f); r.m.rotation.x += moved / r.r * Math.cos(pl.yaw); r.m.rotation.z -= moved / r.r * Math.sin(pl.yaw);
      if (moved > 0.01 && Math.floor(w.time * 8) !== trailN) { trailN = Math.floor(w.time * 8); const t = trail[trailN % trail.length]; t.visible = true; t.position.set(pl.pos.x + Math.sin(pl.yaw) * f * 0.3, w.height(pl.pos.x, pl.pos.z) + 0.06, pl.pos.z + Math.cos(pl.yaw) * f * 0.3); t.scale.setScalar(r.r * 0.9); }
      for (const p of plots) if (p.state === 'empty' && Math.hypot(p.x - r.m.position.x, p.z - r.m.position.z) < 3.4) (p.ring.material as THREE.MeshBasicMaterial).color.setHex(0x7dff9a); else (p.ring.material as THREE.MeshBasicMaterial).color.setHex(p.state === 'done' ? 0x4a8a5a : 0xffd36b);
    }
    // pickups
    for (const it of items) {
      it.m.rotation.y += dt * 1.6; it.m.position.y = it.y + 1.3 + Math.sin(w.time * 2 + it.x) * 0.25; it.cd -= dt;
      if (it.cd <= 0 && pickCd <= 0 && Math.hypot(it.x - pl.pos.x, it.z - pl.pos.z) < 1.8) {
        const old = it.kind === 'hat' ? hatHeld : scarfHeld; if (it.kind === 'hat') hatHeld = it.id; else scarfHeld = it.id;
        if (old !== null) { w.scene.remove(it.m); const kind = it.kind, id = old; items.splice(items.indexOf(it), 1); const m = kind === 'hat' ? hatMesh(hatKeys[id], 1.1) : scarfMesh(SCARVES[id].c, 0.7); m.position.set(pl.pos.x + 2, it.y + 1.2, pl.pos.z + 2); w.scene.add(m); items.push({ kind, id, m, x: pl.pos.x + 2, z: pl.pos.z + 2, y: w.height(pl.pos.x + 2, pl.pos.z + 2), cd: 2 }); pickCd = 0.8; }
        else { w.scene.remove(it.m); items.splice(items.indexOf(it), 1); }
        w.sfx('coin'); w.toast(`Picked up ${it.kind === 'hat' ? HATS[hatKeys[it.kind === 'hat' ? (hatHeld as number) : 0]].name : SCARVES[scarfHeld as number].name}`, 1100); break;
      }
    }
    // E action
    hint = '';
    const np = plots.find((p) => near(p)), nb = loose.find((l) => Math.hypot(l.m.position.x - pl.pos.x, l.m.position.z - pl.pos.z) < l.r + 2.6);
    if (rolling) hint = 'E: drop the ball (on a glowing ring to stack it)';
    else if (np && np.state === 'built') hint = 'E: dress the snowman with what you carry';
    else if (nb) hint = 'E: pick up this snowball and keep rolling';
    else hint = 'E: start rolling a snowball';
    if (w.hit('KeyE')) {
      if (rolling) dropBall();
      else if (np && np.state === 'built') dress(np);
      else if (nb) { loose.splice(loose.indexOf(nb), 1); rolling = nb; w.sfx('click'); }
      else { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), snowM); m.castShadow = true; m.scale.setScalar(0.5); w.scene.add(m); rolling = { m, r: 0.5 }; w.sfx('click'); }
    }
    cast.update(dt, pl.pos, pl.vel); guide.update(dt, pl.pos);
    disc.update(dt, pl.pos, (kind) => { score += kind === 'shard' ? 20 : 120; if (kind === 'chest') w.toast('Treasure! +120 score', 2200); });
    w.setHud(hud() + cast.hud() + disc.hud() + disc.minimap(pl.pos, w.camYaw, 80, plots.filter((p) => p.state !== 'done').map((p) => ({ x: p.x, z: p.z, c: '#7dff9a' }))) + guide.html());
  }
  function hud() {
    const b = best(), r = rolling ? rolling.r : 0, want = r >= 1.4 ? 'BASE size' : r >= 0.8 ? 'MIDDLE size' : r >= 0.45 ? 'HEAD size' : 'tiny';
    const held = (hatHeld !== null ? HATS[hatKeys[hatHeld]].name : '—') + ' · ' + (scarfHeld !== null ? SCARVES[scarfHeld].name : '—');
    const orders = plots.map((p, i) => `<div style="opacity:${p.state === 'done' ? 0.45 : 1}">${p.state === 'done' ? '✓' : (i + 1) + '.'} ${HATS[p.hat].name} + ${SCARVES[p.scarf].name}${p.state === 'built' ? ' <span style="color:#ffd36b">(built)</span>' : ''}</div>`).join('');
    return `<div style="position:absolute;left:18px;top:14px"><div style="font-weight:700;font-size:20px">Snowmen ${built}/${GOAL} · Score ${score}</div><div style="font-size:15px;margin-top:6px;opacity:.9">Carrying: ${held}</div><div style="font-size:15px;margin-top:8px;line-height:1.5">${orders}</div></div>
    ${rolling ? `<div style="position:absolute;left:50%;top:14px;transform:translateX(-50%);text-align:center;font-size:18px">Ball ${r.toFixed(2)} — ${want}${w.bar('', r, 3, r >= 1.4 ? '#7dff9a' : r >= 0.8 ? '#ffd36b' : '#9ecbff')}</div>` : ''}
    <div style="position:absolute;left:50%;bottom:26px;transform:translateX(-50%);font-size:20px;background:#0b1430bb;padding:8px 18px;border-radius:0">${hint}</div><div style="position:absolute;right:110px;top:14px;font-size:14px;opacity:.7">Best ${b.score}</div>`;
  }
  return mode;
}
