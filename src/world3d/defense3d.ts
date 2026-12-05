import * as THREE from 'three';
import { Mode3D, World, mat, clamp, TAU, dotTexture } from './core';
import { save } from '../engine/save';
import { Cast } from './cast';
import { Guide } from './guide';

interface TDef { name: string; cost: number; range: number; rate: number; dmg: number; color: number; desc: string }
const TOWERS: TDef[] = [
  { name: 'Snowball Cannon', cost: 50, range: 22, rate: 0.7, dmg: 3, color: 0xf2f7ff, desc: 'Fast, reliable' },
  { name: 'Ice Spire', cost: 75, range: 19, rate: 0.9, dmg: 1.5, color: 0x7fd4ff, desc: 'Slows enemies' },
  { name: 'Candy Mortar', cost: 120, range: 36, rate: 2.2, dmg: 8, color: 0xff5a7a, desc: 'Splash damage, long range' },
  { name: 'Star Lantern', cost: 130, range: 25, rate: 1.3, dmg: 5, color: 0xffd36b, desc: 'Chain lightning' },
];
interface Tower { def: number; lvl: number; g: THREE.Group; head: THREE.Object3D; x: number; z: number; cd: number; ring: THREE.Mesh; spent: number }
interface Foe { g: THREE.Group; kind: 'nut' | 'bot' | 'tank' | 'boss'; hp: number; max: number; s: number; path: number; speed: number; slow: number; bar: THREE.Sprite; val: number; pos: THREE.Vector3 }
interface Shot { m: THREE.Mesh; t: Foe; dmg: number; splash: number; slow: number; v: number; arc: boolean; y0: number }
const WAVES = 10;

export function defense3d(): Mode3D {
  let w!: World;
  const WORKSHOP = new THREE.Vector3(68, 0, -5);
  const paths: THREE.Vector3[][] = [], steps: number[] = [];
  let towers: Tower[] = [], foes: Foe[] = [], shots: Shot[] = [], bolts: { l: THREE.Line; t: number }[] = [];
  let sel = 0, picked: Tower | null = null, coins = 220, lives = 20, wave = 0, spawnQ: { kind: Foe['kind']; path: number }[] = [], spawnT = 0, nextT = 25, over = false, kills = 0, score = 0;
  const focus = new THREE.Vector3(10, 0, 0); let dist = 85, ghost!: THREE.Group, ghostRing!: THREE.Mesh, bar: HTMLDivElement, infoEl: HTMLDivElement;
  const pathPts = [
    [[-100, -55], [-66, -50], [-42, -18], [-58, 20], [-24, 48], [18, 40], [36, 6], [WORKSHOP.x, WORKSHOP.z]],
    [[-5, -100], [8, -62], [30, -40], [46, -22], [WORKSHOP.x, WORKSHOP.z]],
  ];
  const best = () => save.get<{ wave: number; score: number }>('w3:defense', { wave: 0, score: 0 });
  let cast!: Cast, guide!: Guide; const zeroV = new THREE.Vector3();
  const mode: Mode3D = {
    id: 'defense', title: 'Elf Defense',
    opts: { size: 380, seg: 130, amp: 16, flat: 130, trees: 320, villages: 2, treeClear: 105, cursor: true, fog: 0.004 },
    help: ['Toy soldiers are marching on the Workshop! Build towers anywhere beside the paths.', '1-4 choose a tower · Click to build · Click a tower to select it (U upgrade, X sell)', 'WASD pan · Q/E or right-drag rotate · Wheel zoom · Space calls the next wave early', `Survive ${WAVES} waves. Bosses arrive on waves 5 and 10. Every 3 waves you choose a perk.`],
    mobileHelp: ['Tap the ground to build the selected tower · Tap a tower to upgrade or sell it', 'Drag to pan · Pinch to zoom · Twist two fingers to rotate', 'Choose a tower from the bar at the bottom. Next wave starts the next attack early for bonus coins.', `Survive ${WAVES} waves. Bosses arrive on waves 5 and 10. Every 3 waves you choose a perk.`],
    init(world) { w = world; cast = new Cast(w);
      guide = new Guide(w, 'defense', [
        { text: 'Pick a tower from the bar at the bottom (keys 1-4)', touchText: 'Tap a tower in the bar at the bottom', done: () => w.keys.has('Digit1') || w.keys.has('Digit2') || w.keys.has('Digit3') || w.keys.has('Digit4') || towers.length > 0 || sel > 0 },
        { text: 'Click the ground next to a path to build it', touchText: 'Tap the ground next to a path to build', done: () => towers.length >= 1 },
        { text: 'Build a second tower. More towers means a stronger defense', done: () => towers.length >= 2 },
        { text: 'Start the first wave: press Space or the green button', touchText: 'Tap the Start button', done: () => wave >= 1 },
        { text: 'Click a tower, then U to upgrade it (or the Upgrade button)', touchText: 'Tap a tower, then Upgrade', done: () => towers.some((t) => t.lvl > 0) },
      ]);
      guide.objective = () => wave === 0 ? { text: 'Build towers beside the paths, then start wave 1' } : wave >= WAVES && foes.length === 0 ? { text: 'You held the Workshop!' } : { text: `Hold the line! Wave ${wave}/${WAVES} · ${lives} lives · ${coins} coins to spend. Upgrade towers between waves` }; ['glimmer','maestro','yeti','jingle','dotty','bramble'].forEach((id, i) => { const a = i * 1.05 + 0.5, d = 28 + (i % 3) * 14; cast.place(id, 10 + Math.cos(a) * d, Math.sin(a) * d, { wander: 6 }); }); build(); reset(); w.e.music('defense', 0.5); },
    update(dt) { tick(dt); },
    dispose() { bar?.remove(); infoEl?.remove(); },
  };
  function pathDist(x: number, z: number) { let d = 1e9; for (const p of paths) for (let i = 0; i < p.length; i += 2) d = Math.min(d, Math.hypot(p[i].x - x, p[i].z - z)); return d; }
  function build() {
    for (const pp of pathPts) {
      const curve = new THREE.CatmullRomCurve3(pp.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'catmullrom', 0.4), pts = curve.getSpacedPoints(300); pts.forEach((p) => { p.y = w.height(p.x, p.z); }); paths.push(pts); { let l = 0; for (let k = 1; k < pts.length; k++) l += pts[k].distanceTo(pts[k - 1]); steps.push(l / (pts.length - 1)); }
      const pos: number[] = [], idx: number[] = [], col: number[] = [];
      for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
        for (const [s, c] of [[-3.8, 0.88], [-2.6, 0.45], [2.6, 0.45], [3.8, 0.88]] as const) { pos.push(pts[i].x + nx * s, pts[i].y + 0.08, pts[i].z + nz * s); if (c > 0.8) col.push(0.8, 0.85, 0.95); else col.push(0.5, 0.4, 0.34); }
        if (i < pts.length - 1) for (let k = 0; k < 3; k++) { const q = i * 4 + k; idx.push(q, q + 4, q + 1, q + 1, q + 4, q + 5); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })); m.receiveShadow = true; w.scene.add(m);
      for (let i = 4; i < pts.length; i += 8) { const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: [0xff5a5a, 0xffd36b, 0x5aff8a, 0x6ab4ff][(i >> 3) % 4] })); lamp.position.set(pts[i].x + 4.4, pts[i].y + 0.6, pts[i].z); w.scene.add(lamp); }
    }
    WORKSHOP.y = w.height(WORKSHOP.x + 6, WORKSHOP.z);
    const ws = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(12, 7, 10), mat(0xb03a3a, 0x300808)), roof = new THREE.Mesh(new THREE.ConeGeometry(9.5, 5, 4), mat(0xf4f8ff)); body.position.y = 3.5; roof.position.y = 9.5; roof.rotation.y = Math.PI / 4; ws.add(body, roof);
    const win = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffc66a, blending: THREE.AdditiveBlending, transparent: true })); win.scale.setScalar(14); win.position.set(-6.3, 3.5, 0); ws.add(win);
    for (let i = 0; i < 5; i++) { const gf = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), mat([0xd22b3a, 0x2aa68f, 0xf2c230][i % 3], 0x222222)); gf.position.set(-7.5 - (i % 3) * 1.6, 0.7 + (i > 2 ? 1.4 : 0), -3 + i); ws.add(gf); }
    ws.position.set(WORKSHOP.x + 8, WORKSHOP.y, WORKSHOP.z); ws.traverse((o) => { o.castShadow = true; }); w.scene.add(ws);
    ghost = new THREE.Group(); ghostRing = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), new THREE.MeshBasicMaterial({ color: 0x7dff9a, side: THREE.DoubleSide, transparent: true, opacity: 0.8 })); ghostRing.rotation.x = -Math.PI / 2; w.scene.add(ghost, ghostRing);
    bar = document.createElement('div'); bar.style.cssText = 'position:absolute;left:50%;bottom:calc(10px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:' + (w.touch ? 6 : 8) + 'px;z-index:3'; w.root.appendChild(bar);
    TOWERS.forEach((t, i) => { const b = document.createElement('button'); b.dataset.i = String(i); b.style.cssText = w.touch ? 'padding:8px 10px;border-radius:0;border:1px solid rgba(255,255,255,.2);background:rgba(32,34,48,.78);backdrop-filter:blur(10px);color:#fff;font-size:12px;min-width:68px;text-align:center;-webkit-tap-highlight-color:transparent' : 'padding:8px 12px;border-radius:0;border:1px solid rgba(255,255,255,.2);background:rgba(32,34,48,.78);backdrop-filter:blur(10px);color:#fff;font-size:14px;cursor:pointer;min-width:132px;text-align:left'; b.onclick = () => { sel = i; picked = null; refreshBar(); }; bar.appendChild(b); });
    const nb = document.createElement('button'); nb.id = 'nw'; nb.style.cssText = '-webkit-tap-highlight-color:transparent;padding:8px 14px;border-radius:0;border:1px solid rgba(255,255,255,.2);background:#0a84ff;color:#fff;font-size:15px;font-weight:700;cursor:pointer'; nb.onclick = () => callWave(); bar.appendChild(nb);
    infoEl = document.createElement('div'); infoEl.style.cssText = 'position:absolute;right:calc(14px + env(safe-area-inset-right));bottom:calc(' + (w.touch ? 76 : 70) + 'px + env(safe-area-inset-bottom));width:' + (w.touch ? 180 : 220) + 'px;background:rgba(32,34,48,.85);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(10px);border-radius:0;padding:10px 12px;font-size:' + (w.touch ? 12 : 14) + 'px;display:none;z-index:3'; w.root.appendChild(infoEl);
  }
  function refreshBar() { bar.querySelectorAll('button').forEach((b) => { const i = Number((b as HTMLElement).dataset.i); if (b.id === 'nw') { b.textContent = wave >= WAVES && foes.length === 0 ? '' : wave === 0 ? (w.touch ? '▶ Start' : '▶ Start wave 1 (Space)') : w.touch ? `▶ Wave ${Math.max(0, Math.ceil(nextT))}s` : `▶ Next wave (${Math.max(0, Math.ceil(nextT))}s)`; return; } const t = TOWERS[i]; b.innerHTML = w.touch ? `<b>${t.name.split(' ')[0]}</b><br>${t.cost}◉` : `<b>${i + 1}. ${t.name}</b><br><span style="opacity:.85">${t.cost}◉ · ${t.desc}</span>`; (b as HTMLElement).style.borderColor = i === sel && !picked ? '#ffd36b' : '#fff4'; (b as HTMLElement).style.opacity = coins >= t.cost ? '1' : '0.55'; }); }
  function mkTower(def: number, x: number, z: number) {
    const g = new THREE.Group(), t = TOWERS[def], y = w.height(x, z), base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 1.2, 14), mat(0x6b4423)); base.position.y = 0.6; g.add(base); let head: THREE.Object3D = new THREE.Group();
    if (def === 0) { const b = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), mat(t.color, 0x223355)), barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 2.2, 10), mat(0x20232e)); barrel.rotation.x = Math.PI / 2; barrel.position.z = 1.4; head.add(b, barrel); head.position.y = 2.2; }
    else if (def === 1) { for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.8 - i * 0.12, 3.4 + i * 0.9, 6), new THREE.MeshStandardMaterial({ color: t.color, emissive: 0x2a8acc, emissiveIntensity: 0.7, transparent: true, opacity: 0.9 })); c.position.set(Math.cos(i * 2.1) * 0.6, 2.8 + i * 0.4, Math.sin(i * 2.1) * 0.6); c.rotation.z = Math.cos(i * 2.1) * 0.15; head.add(c); } }
    else if (def === 2) { const b = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.7, 1.6, 14), mat(0xffffff)), s = new THREE.Mesh(new THREE.CylinderGeometry(1.52, 1.72, 0.5, 14), mat(t.color)), barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 3, 10), mat(t.color)); barrel.rotation.x = -1.0; barrel.position.set(0, 1.7, 0.9); s.position.y = 0.2; head.add(b, s, barrel); head.position.y = 2; }
    else { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 5, 8), mat(0xb8860b)), o = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffe28a })), h = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffd36b, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); p.position.y = 2.5; o.position.y = 5.4; h.position.y = 5.4; h.scale.setScalar(9); head.add(p, o, h); }
    g.add(head); g.position.set(x, y, z); g.traverse((o) => { o.castShadow = true; }); w.scene.add(g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffd36b, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })); ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.2, z); ring.visible = false; w.scene.add(ring);
    return { def, lvl: 1, g, head, x, z, cd: 0.5, ring, spent: t.cost } as Tower;
  }
  let pDmg = 1, pRange = 1, pRate = 1, perkWave = 0;
  const PERKS: { name: string; desc: string; apply: () => void }[] = [
    { name: 'Sharp ice', desc: '+25% tower damage', apply: () => { pDmg *= 1.25; } },
    { name: 'Eagle eyes', desc: '+15% tower range', apply: () => { pRange *= 1.15; } },
    { name: 'Quick hands', desc: 'Towers fire 15% faster', apply: () => { pRate *= 0.85; } },
    { name: 'Gift fund', desc: '+150 coins now', apply: () => { coins += 150; } },
    { name: 'Mend the gates', desc: '+5 lives', apply: () => { lives += 5; } },
  ];
  function offerPerk() {
    perkWave = wave; const pool = PERKS.slice(); const pick: typeof PERKS = []; while (pick.length < 3) pick.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    w.showOverlay(false, `Wave ${wave} cleared!`, ['Choose one perk for the rest of this run.'], pick.map((u) => ({ label: `${u.name}: ${u.desc}`, fn: () => { u.apply(); w.toast(`${u.name} acquired`, 1400); w.sfx('win'); refreshBar(); w.resume(); } })));
  }
  const stat = (t: Tower) => { const d = TOWERS[t.def], m = 1 + (t.lvl - 1) * 0.35; return { range: d.range * pRange * (1 + (t.lvl - 1) * 0.08), dmg: d.dmg * pDmg * m, rate: d.rate * pRate * (1 - (t.lvl - 1) * 0.1) }; };
  function reset() {
    for (const t of towers) w.scene.remove(t.g, t.ring); for (const f of foes) w.scene.remove(f.g); for (const s of shots) w.scene.remove(s.m);
    pDmg = 1; pRange = 1; pRate = 1; perkWave = 0; towers = []; foes = []; shots = []; sel = 0; picked = null; coins = w.dm < 1 ? 320 : w.dm > 1 ? 170 : 220; lives = 20; wave = 0; spawnQ = []; nextT = 30; over = false; kills = 0; score = 0; w.ended = false; focus.set(10, 0, 0); dist = 62; w.camYaw = 0.5; w.camPitch = 1.0; refreshBar();
  }
  function makeFoe(kind: Foe['kind'], path: number): Foe {
    const g = new THREE.Group(), s = kind === 'boss' ? 2.6 : kind === 'tank' ? 1.5 : 1;
    if (kind === 'nut') { const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2, 0.9), mat(0xc2263a)), h = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), mat(0xf0c8a0)), hat = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 1, 10), mat(0x20232e)); b.position.y = 1.3; h.position.y = 2.6; hat.position.y = 3.4; g.add(b, h, hat); }
    else if (kind === 'bot') { const b = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.2, 1.4), mat(0x3a7bd5, 0x0a1a40)), h = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.9), mat(0xbfd4ee)), a = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 4), mat(0xffffff)); b.position.y = 0.9; h.position.y = 1.9; a.position.y = 2.5; g.add(b, h, a); }
    else if (kind === 'tank') { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.8), mat(0xb8743a)), ic = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.3, 2.9), mat(0xffffff)), h = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 10), mat(0xb8743a)); b.position.y = 1.2; ic.position.y = 2.1; h.position.y = 2.9; g.add(b, ic, h); }
    else { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.4, 1.6), mat(0x2a1a3a, 0x300a40)), h = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), mat(0x8a2a3a, 0x300000)); b.position.y = 1.6; h.position.y = 3.4; for (const sx of [-1, 1]) { const hn = new THREE.Mesh(new THREE.ConeGeometry(0.25, 1.2, 6), mat(0xeadfc0)); hn.position.set(sx * 0.6, 4.2, 0); hn.rotation.z = -sx * 0.4; g.add(hn); } g.add(b, h); }
    g.scale.setScalar(s); g.traverse((o) => { o.castShadow = true; });
    const hpv = ({ nut: 12, bot: 7, tank: 55, boss: 360 })[kind] * (1 + wave * 0.28), bar = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x5aff8a, depthTest: false, transparent: true })); bar.scale.set(2.4, 0.3, 1); bar.position.y = (kind === 'boss' ? 5.4 : kind === 'tank' ? 4 : 4.1) / s; bar.renderOrder = 8; g.add(bar);
    w.scene.add(g); return { g, kind, hp: hpv, max: hpv, s: 0, path, speed: ({ nut: 6, bot: 10, tank: 3.6, boss: 3 })[kind], slow: 0, bar, val: ({ nut: 8, bot: 7, tank: 25, boss: 200 })[kind], pos: new THREE.Vector3() };
  }
  function callWave() {
    if (over || spawnQ.length || wave >= WAVES) return; { if (wave > 0) coins += Math.max(0, Math.ceil(nextT)) * 2; wave++; const q: { kind: Foe['kind']; path: number }[] = [];
      for (let i = 0; i < 6 + wave * 2; i++) { const r = (i * 7 + wave * 3) % 10; q.push({ kind: wave >= 4 && r < 2 ? 'tank' : r < 5 ? 'bot' : 'nut', path: i % 2 }); }
      if (wave % 5 === 0) q.splice(Math.floor(q.length / 2), 0, { kind: 'boss', path: 0 }); spawnQ = q; nextT = 28; spawnT = 0; w.toast(wave % 5 === 0 ? `Wave ${wave}: KRAMPUS MECH!` : `Wave ${wave} / ${WAVES}`, 2000); w.sfx('jingle'); refreshBar(); }
  }
  function groundPoint() { const r = new THREE.Raycaster(); r.setFromCamera(w.ndc, w.camera); const o = r.ray.origin, d = r.ray.direction; if (d.y > -0.01) return null; const t = -o.y / d.y; return new THREE.Vector3(o.x + d.x * t, 0, o.z + d.z * t); }
  function canBuild(x: number, z: number) { if (Math.hypot(x, z) > 120) return false; if (pathDist(x, z) < 6.4) return false; if (Math.hypot(x - WORKSHOP.x - 8, z - WORKSHOP.z) < 12) return false; return !towers.some((t) => Math.hypot(t.x - x, t.z - z) < 5); }
  function killFoe(f: Foe) { w.scene.remove(f.g); foes.splice(foes.indexOf(f), 1); coins += f.val; kills++; score += f.val * 2; w.popText(f.pos.clone().setY(f.pos.y + 3.5), `+${f.val}◉`, '#ffd36b', 1); w.burst(f.pos.clone().setY(f.pos.y + 1.5), f.kind === 'boss' ? 0xffd36b : 0xffffff, f.kind === 'boss' ? 70 : 16, 8, 4); w.sfx(f.kind === 'boss' ? 'boom' : 'pop', 0.9 + Math.random() * 0.3); }
  function hurt(f: Foe, d: number) { f.hp -= d; const r = clamp(f.hp / f.max, 0, 1); f.bar.scale.x = Math.max(0.01, 2.4 * r); (f.bar.material as THREE.SpriteMaterial).color.setHex(r > 0.5 ? 0x5aff8a : r > 0.25 ? 0xffd36b : 0xff5a5a); if (f.hp <= 0 && foes.includes(f)) killFoe(f); }
  function fire(t: Tower, f: Foe) {
    const s = stat(t), d = t.def, o = t.g.position.clone(); o.y += d === 3 ? 5.4 : 3; w.sfx(d === 2 ? 'boom' : d === 3 ? 'zap' : d === 1 ? 'pop' : 'throw', 0.9 + Math.random() * 0.25);
    if (d === 3) { // chain lightning
      let cur = f, pts = [o.clone(), cur.pos.clone().setY(cur.pos.y + 1.5)]; const hit = new Set<Foe>([cur]); hurt(cur, s.dmg);
      for (let i = 0; i < 2 + t.lvl; i++) { let n: Foe | null = null, nd = 14; for (const e of foes) if (!hit.has(e)) { const dd = e.pos.distanceTo(cur.pos); if (dd < nd) { nd = dd; n = e; } } if (!n) break; hit.add(n); pts.push(n.pos.clone().setY(n.pos.y + 1.5)); hurt(n, s.dmg * 0.8); cur = n; }
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xfff3a0 })); w.scene.add(l); bolts.push({ l, t: 0.15 }); return;
    }
    const m = new THREE.Mesh(new THREE.SphereGeometry(d === 2 ? 0.7 : 0.42, 10, 8), new THREE.MeshBasicMaterial({ color: d === 1 ? 0x9be7ff : d === 2 ? 0xff5a7a : 0xffffff })); m.position.copy(o); w.scene.add(m);
    shots.push({ m, t: f, dmg: s.dmg, splash: d === 2 ? 6 : 0, slow: d === 1 ? 0.5 + t.lvl * 0.08 : 0, v: d === 2 ? 28 : 46, arc: d === 2, y0: o.y });
  }
  function tick(dt: number) {
    if (over) return;
    // camera
    const a = w.axis(), sp = (28 + dist * 0.35) * dt, cy = Math.cos(w.camYaw), sy = Math.sin(w.camYaw);
    focus.x += (a.x * cy + a.z * sy) * sp; focus.z += (-a.x * sy + a.z * cy) * sp; focus.x = clamp(focus.x, -120, 120); focus.z = clamp(focus.z, -120, 120);
    w.camYaw -= w.lookX * 0.005 + ((w.down('KeyE') ? 1 : 0) - (w.down('KeyQ') ? 1 : 0)) * 1.6 * dt; w.camPitch = clamp(w.camPitch + w.lookY * 0.004, 0.35, 1.45); w.lookX = w.lookY = 0; dist = clamp(dist + w.wheel * 0.05, 30, 160); w.wheel = 0;
    if (w.pan.x || w.pan.y) { const k = dist * 0.0021; focus.x -= (w.pan.x * cy - w.pan.y * sy) * k; focus.z -= (w.pan.x * sy + w.pan.y * cy) * k; focus.x = clamp(focus.x, -120, 120); focus.z = clamp(focus.z, -120, 120); w.pan.x = w.pan.y = 0; }
    focus.y = w.height(focus.x, focus.z); const cp = Math.cos(w.camPitch); w.camera.position.set(focus.x + Math.sin(w.camYaw) * cp * dist, focus.y + Math.sin(w.camPitch) * dist, focus.z + Math.cos(w.camYaw) * cp * dist); w.camera.lookAt(focus);
    for (let i = 0; i < 4; i++) if (w.hit('Digit' + (i + 1))) { sel = i; picked = null; refreshBar(); }
    if (w.hit('Space')) callWave(); if (w.hit('Escape')) { picked = null; }
    // waves
    if (spawnQ.length) { spawnT -= dt; if (spawnT <= 0) { const n = spawnQ.shift()!; foes.push(makeFoe(n.kind, n.path)); spawnT = n.kind === 'boss' ? 3 : Math.max(0.5, 1.5 - wave * 0.06); } }
    else if (wave > 0 && wave < WAVES && wave % 3 === 0 && perkWave !== wave && foes.length === 0) { offerPerk(); }
    else if (wave > 0 && wave < WAVES) { nextT -= dt; if (nextT <= 0) callWave(); } else if (wave >= WAVES && foes.length === 0) return win();
    if (Math.floor(w.time * 2) !== Math.floor((w.time - dt) * 2)) refreshBar();
    // enemies
    for (const f of foes.slice()) {
      f.slow = Math.max(0, f.slow - dt); const pts = paths[f.path], sp2 = f.speed * (f.slow > 0 ? 0.5 : 1); f.s += sp2 * dt;
      const idx = clamp(f.s / steps[f.path], 0, pts.length - 1), i0 = Math.floor(idx), i1 = Math.min(pts.length - 1, i0 + 1), fr = idx - i0; f.pos.lerpVectors(pts[i0], pts[i1], fr); f.g.position.copy(f.pos);
      f.g.rotation.y = Math.atan2(pts[i1].x - pts[i0].x, pts[i1].z - pts[i0].z); f.g.rotation.z = Math.sin(w.time * 9 + f.max) * 0.08;
      if (idx >= pts.length - 1) { w.scene.remove(f.g); foes.splice(foes.indexOf(f), 1); lives -= f.kind === 'boss' ? 6 : 1; w.sfx('hurt'); w.e.shake(0.4); flashRed(); if (lives <= 0) return lose(); }
    }
    // towers
    for (const t of towers) {
      t.cd -= dt; const s = stat(t); let tgt: Foe | null = null;
      for (const f of foes) { const d = Math.hypot(f.pos.x - t.x, f.pos.z - t.z); if (d <= s.range && !(t.def === 2 && d < 8)) if (!tgt || f.s > tgt.s) tgt = f; }
      if (tgt) { t.head.rotation.y += (Math.atan2(tgt.pos.x - t.x, tgt.pos.z - t.z) - t.head.rotation.y) * Math.min(1, dt * 12); if (t.cd <= 0) { fire(t, tgt); t.cd = s.rate; } }
      if (t.def === 3) t.head.rotation.y += dt * 0.5;
    }
    // shots
    for (const s of shots.slice()) {
      if (!foes.includes(s.t)) { w.scene.remove(s.m); shots.splice(shots.indexOf(s), 1); continue; }
      const tp = s.t.pos.clone(); tp.y += 1.5; const d = tp.distanceTo(s.m.position); const step = s.v * dt;
      if (d <= step + 0.4) {
        w.scene.remove(s.m); shots.splice(shots.indexOf(s), 1);
        if (s.splash) { w.burst(tp, 0xff8aa0, 26, 9, 3); w.sfx('boom'); for (const f of foes.slice()) if (f.pos.distanceTo(s.t.pos) < s.splash) hurt(f, s.dmg * (f === s.t ? 1 : 0.6)); } else { hurt(s.t, s.dmg); w.burst(tp, 0xdff0ff, 6, 4); if (s.slow) s.t.slow = 2; }
      } else s.m.position.add(tp.sub(s.m.position).normalize().multiplyScalar(step));
      if (s.arc) s.m.position.y += Math.sin(Math.min(1, d / 30) * Math.PI) * 0.35;
    }
    for (const b of bolts.slice()) { b.t -= dt; if (b.t <= 0) { w.scene.remove(b.l); b.l.geometry.dispose(); bolts.splice(bolts.indexOf(b), 1); } }
    // placement
    const gp = groundPoint(); const hov = gp ? towers.find((t) => Math.hypot(t.x - gp.x, t.z - gp.z) < 3) : undefined; ghost.visible = ghostRing.visible = false;
    if (gp && !picked) {
      const ok = canBuild(gp.x, gp.z) && coins >= TOWERS[sel].cost && !hov; ghost.visible = ghostRing.visible = !hov; ghost.clear();
      const pv = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.8, 3, 12), new THREE.MeshBasicMaterial({ color: ok ? 0x7dff9a : 0xff5a5a, transparent: true, opacity: 0.5 })); pv.position.y = 1.5; ghost.add(pv); ghost.position.set(gp.x, w.height(gp.x, gp.z), gp.z);
      ghostRing.position.set(gp.x, w.height(gp.x, gp.z) + 0.3, gp.z); ghostRing.scale.setScalar(TOWERS[sel].range); (ghostRing.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0x7dff9a : 0xff5a5a);
      if (w.click(0) && w.my < w.renderer.domElement.clientHeight - 80) { if (ok) { const t = mkTower(sel, gp.x, gp.z); towers.push(t); coins -= TOWERS[sel].cost; w.popText(new THREE.Vector3(gp.x, w.height(gp.x, gp.z) + 6, gp.z), `-${TOWERS[sel].cost}◉`, '#ff8a8a', 1); w.sfx('place'); w.burst(t.g.position, 0xffffff, 16, 5); refreshBar(); } else { w.sfx('error'); w.toast(coins < TOWERS[sel].cost ? 'Not enough coins' : 'Cannot build there', 900); } }
    }
    if (gp && w.click(0) && hov) { picked = hov; w.sfx('click'); } else if (w.click(0) && gp && !hov && picked) picked = null;
    for (const t of towers) { t.ring.visible = t === picked; if (t === picked) t.ring.scale.setScalar(stat(t).range); }
    if (picked) { if (w.hit('KeyU')) upgrade(); if (w.hit('KeyX')) sell(); }
    infoEl.style.display = picked ? 'block' : 'none';
    if (picked) { const d = TOWERS[picked.def], s = stat(picked), up = Math.round(d.cost * 0.75 * picked.lvl), html = `<b>${d.name} L${picked.lvl}</b><br>Damage ${s.dmg.toFixed(1)} · Range ${s.range.toFixed(0)}<div style="margin-top:6px;display:flex;gap:6px">${picked.lvl < 3 ? `<button id="tu" style="flex:1;padding:7px;border-radius:0;border:0;background:${coins >= up ? '#2a9a5a' : '#555'};color:#fff;font-weight:700">Upgrade ${up}◉</button>` : '<span>Max level</span>'}<button id="ts" style="flex:1;padding:7px;border-radius:0;border:0;background:#8a2a3a;color:#fff;font-weight:700">Sell ${Math.round(picked.spent * 0.7)}◉</button></div>`; if (infoEl.dataset.h !== html) { infoEl.dataset.h = html; infoEl.innerHTML = html; (infoEl.querySelector('#tu') as HTMLElement | null)?.addEventListener('click', upgrade); (infoEl.querySelector('#ts') as HTMLElement).addEventListener('click', sell); } }
    cast.update(dt, focus, zeroV, 7); guide.update(dt, focus);
    w.setHud(cast.hud() + guide.html() + `<div style="position:absolute;left:18px;top:14px;font-size:20px;font-weight:700">♥ ${lives} &nbsp; ◉ ${coins}<div style="font-size:16px;font-weight:400;margin-top:4px">Wave ${wave}/${WAVES} · ${foes.length + spawnQ.length} toys</div></div><div style="position:absolute;right:110px;top:14px;font-size:14px;opacity:.7">Best wave ${best().wave}</div>`);
  }
  function upgrade() { const t = picked; if (!t || t.lvl >= 3) return; const up = Math.round(TOWERS[t.def].cost * 0.75 * t.lvl); if (coins < up) { w.sfx('error'); w.toast('Not enough coins', 900); return; } coins -= up; t.spent += up; t.lvl++; w.sfx('upgrade'); w.burst(t.g.position, 0xffd36b, 24, 6, 5); t.g.scale.setScalar(1 + (t.lvl - 1) * 0.12); refreshBar(); }
  function sell() { const t = picked; if (!t) return; coins += Math.round(t.spent * 0.7); w.scene.remove(t.g, t.ring); towers.splice(towers.indexOf(t), 1); picked = null; w.sfx('coin'); refreshBar(); }
  function flashRed() { const o = document.createElement('div'); o.style.cssText = 'position:absolute;inset:0;background:radial-gradient(transparent 50%,rgba(255,40,40,.45));transition:opacity .5s;pointer-events:none'; w.root.appendChild(o); requestAnimationFrame(() => (o.style.opacity = '0')); setTimeout(() => o.remove(), 600); }
  function win() { over = true; const b = best(); save.set('w3:defense', { wave: WAVES, score: Math.max(b.score, score + lives * 50) }); w.end('The Workshop is Safe!', [`All ${WAVES} waves repelled with ${lives} lives left.`, `${kills} toys defeated.`], () => { reset(); w.resume(); }); w.sfx('win'); }
  function lose() { over = true; const b = best(); save.set('w3:defense', { wave: Math.max(b.wave, wave), score: Math.max(b.score, score) }); w.end('The Workshop Fell', [`You held out until wave ${wave}.`, `${kills} toys defeated.`], () => { reset(); w.resume(); }); w.sfx('lose'); }
  void TAU;
  return mode;
}
