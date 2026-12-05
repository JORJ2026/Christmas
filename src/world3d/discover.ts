import * as THREE from 'three';
import { World, dotTexture, rnd, TAU, outline } from './core';
import { save } from '../engine/save';

interface Shard { m: THREE.Group; x: number; y: number; z: number; got: boolean; fly: boolean; ph: number }
interface Chest { g: THREE.Group; lid: THREE.Group; x: number; z: number; open: boolean; k: number }

/**
 * Things to find: frost shards (floating crystals), obelisks with chests, and a minimap.
 * Spaced so that something interesting is always within roughly 25 metres of wherever you are.
 */
export class Discoveries {
  shards: Shard[] = []; chests: Chest[] = []; obelisks: { x: number; z: number }[] = []; total = 0;
  private crystalG = new THREE.OctahedronGeometry(0.6, 0); private crystalM = new THREE.MeshStandardMaterial({ color: 0x8fe8ff, emissive: 0x2ab8ff, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.2, flatShading: true });
  private spriteM = new THREE.SpriteMaterial({ map: dotTexture(), color: 0x6fd8ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  constructor(private w: World, private key: string) { this.total = save.get<number>('w3:shards:' + key, 0); }

  private crystal(scale: number) {
    const g = new THREE.Group(); const m = new THREE.Mesh(this.crystalG, this.crystalM); m.scale.set(1, 1.9, 1); m.castShadow = true; g.add(m);
    const s = new THREE.Sprite(this.spriteM); s.scale.setScalar(3.2); g.add(s); g.scale.setScalar(scale); return g;
  }
  /** Scatter shards on the ground over a square of half-size `half` (skips the start area and ponds). */
  scatter(half: number, n: number, clear = 14) {
    const w = this.w; let k = 0, guard = 0; const cell = (half * 2) / Math.ceil(Math.sqrt(n * 1.4)); const pts: [number, number][] = [];
    for (let gx = -half + cell / 2; gx < half; gx += cell) for (let gz = -half + cell / 2; gz < half; gz += cell) pts.push([gx + rnd(-cell * 0.3, cell * 0.3), gz + rnd(-cell * 0.3, cell * 0.3)]);
    pts.sort(() => Math.random() - 0.5);
    for (const [x, z] of pts) { if (k >= n || guard++ > 400) break; if (Math.hypot(x, z) < clear || w.inPond(x, z)) continue; this.addShard(x, w.height(x, z) + 1.9, z); k++; }
  }
  addShard(x: number, y: number, z: number, fly = false) { const m = this.crystal(fly ? 2.6 : 1); m.position.set(x, y, z); this.w.scene.add(m); this.shards.push({ m, x, y, z, got: false, fly, ph: rnd(0, 6) }); }
  /** Obelisk with a chest beside it; visible from far away thanks to its beam. */
  landmark(x: number, z: number) {
    const w = this.w, y = w.height(x, z), g = new THREE.Group(); g.position.set(x, y, z);
    const stone = new THREE.MeshStandardMaterial({ color: 0x3a4a86, roughness: 0.5, emissive: 0x1a2a6a, emissiveIntensity: 0.5, flatShading: true });
    const ob = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.5, 12, 5), stone); ob.position.y = 6; ob.castShadow = true; g.add(ob);
    const tip = new THREE.Mesh(new THREE.OctahedronGeometry(1.2, 0), new THREE.MeshStandardMaterial({ color: 0xc8a0ff, emissive: 0x9a5aff, emissiveIntensity: 1.4 })); tip.position.y = 13.5; tip.scale.y = 1.6; g.add(tip);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.7, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xb890ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); beam.position.y = 40; g.add(beam);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4, st = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.2 + (i % 2), 5), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x2a8ad0, emissiveIntensity: 0.6, flatShading: true })); st.position.set(Math.cos(a) * 2.4, 1.1, Math.sin(a) * 2.4); st.rotation.z = Math.cos(a) * 0.3; st.rotation.x = Math.sin(a) * 0.3; g.add(st); }
    const cx = 4, cz = 1, ch = new THREE.Group(); ch.position.set(cx, 0, cz); const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.7 }), gold = new THREE.MeshStandardMaterial({ color: 0xffd36b, roughness: 0.3, metalness: 0.6, emissive: 0x6a4a0a, emissiveIntensity: 0.4 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.2), wood); body.position.y = 0.55; body.castShadow = true; ch.add(body); for (const sx of [-0.6, 0.6]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.14, 1.24), gold); b.position.set(sx, 0.55, 0); ch.add(b); }
    const lid = new THREE.Group(); lid.position.set(0, 1.1, -0.6); const lm = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.8, 10, 1, false, 0, Math.PI), wood); lm.rotation.z = Math.PI / 2; lm.rotation.y = Math.PI / 2; lm.position.z = 0.6; lid.add(lm); ch.add(lid);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffd36b, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); glow.scale.setScalar(4); glow.position.y = 1.4; ch.add(glow); g.add(ch); outline(ch, 1.03);
    w.scene.add(g); w.addObstacle({ x, z, r: 1.6, h: 14 }); this.obelisks.push({ x, z }); this.chests.push({ g: ch, lid, x: x + cx, z: z + cz, open: false, k: this.chests.length });
  }
  reset() { for (const s of this.shards) { s.got = false; s.m.visible = true; } for (const c of this.chests) { c.open = false; c.lid.rotation.x = 0; (c.g.children[c.g.children.length - 1] as THREE.Sprite).visible = true; } }
  count() { return this.shards.filter((s) => s.got).length; }
  update(dt: number, p: THREE.Vector3, onGet: (kind: 'shard' | 'chest', n: number) => void) {
    const w = this.w, t = w.time;
    for (const s of this.shards) {
      if (s.got) continue; s.m.rotation.y += dt * 1.6; s.m.position.y = s.y + Math.sin(t * 2 + s.ph) * 0.25;
      const dx = p.x - s.x, dz = p.z - s.z, r = s.fly ? 9 : 2.6;
      if (dx * dx + dz * dz < r * r && Math.abs(p.y + (s.fly ? 0 : 1) - s.m.position.y) < (s.fly ? 14 : 4)) {
        s.got = true; s.m.visible = false; this.total++; save.set('w3:shards:' + this.key, this.total); const n = this.count();
        w.sfx('coin', 1 + Math.min(0.5, n * 0.03)); w.burst(s.m.position, 0x8fe8ff, 18, 6, 3); w.popText(s.m.position.clone().setY(s.m.position.y + 1.5), `Shard ${n}/${this.shards.length}`, '#8fe8ff', 1.2); onGet('shard', n);
      }
    }
    for (const c of this.chests) {
      const sp = c.g.children[c.g.children.length - 1] as THREE.Sprite; if (!c.open) sp.scale.setScalar(3.6 + Math.sin(t * 3) * 0.5);
      if (c.open) { c.lid.rotation.x = Math.max(-1.7, c.lid.rotation.x - dt * 4); continue; }
      const wp = c.g.getWorldPosition(new THREE.Vector3());
      if (Math.hypot(p.x - wp.x, p.z - wp.z) < 3.2) { c.open = true; sp.visible = false; w.sfx('win'); w.burst(wp.clone().setY(wp.y + 1.2), 0xffd36b, 50, 9, 6); w.popText(wp.clone().setY(wp.y + 3), 'Treasure!', '#ffd36b', 1.5); onGet('chest', this.chests.filter((q) => q.open).length); }
    }
  }
  hud() {
    const n = this.count(), c = this.chests.filter((q) => q.open).length;
    return `<div style="position:absolute;left:18px;bottom:${this.w.touch ? 150 : 192}px;font-size:14px;background:rgba(32,34,48,.7);padding:4px 10px;border-left:3px solid #8fe8ff">◆ Shards ${n}/${this.shards.length}${this.chests.length ? ` · Chests ${c}/${this.chests.length}` : ''}</div>`;
  }
  /** Rotating minimap: player is centred, up is where the camera looks. */
  minimap(p: THREE.Vector3, yaw: number, range = 90, extra: { x: number; z: number; c: string }[] = []) {
    const s = this.w.touch ? 52 : 64; let dots = ''; const c = Math.cos(yaw), si = Math.sin(yaw);
    const add = (x: number, z: number, col: string, sz = 6) => { const dx = x - p.x, dz = z - p.z, rx = (dx * c - dz * si) / range, rz = -(dx * si + dz * c) / range; if (Math.abs(rx) < 1 && Math.abs(rz) < 1) dots += `<i style="position:absolute;left:${s + rx * s - sz / 2}px;top:${s + rz * s - sz / 2}px;width:${sz}px;height:${sz}px;background:${col}"></i>`; };
    for (const o of this.obelisks) add(o.x, o.z, '#b890ff', 8); for (const q of this.chests) if (!q.open) add(q.x, q.z, '#ffd36b', 6); for (const sh of this.shards) if (!sh.got) add(sh.x, sh.z, '#6fd8ff', 4); for (const e of extra) add(e.x, e.z, e.c);
    return `<div class="x" style="position:absolute;left:18px;bottom:18px;width:${s * 2}px;height:${s * 2}px;background:rgba(32,34,48,.72);border:1px solid rgba(255,255,255,.3);backdrop-filter:blur(8px)"><i style="position:absolute;left:${s - 4}px;top:${s - 4}px;width:8px;height:8px;background:#fff"></i>${dots}</div>`;
  }
}
