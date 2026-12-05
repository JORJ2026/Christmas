import * as THREE from 'three';
import { World, blobShadow, placeBlob, dotTexture, rnd, clamp, TAU, outline } from './core';
import { save } from '../engine/save';

/**
 * The Lost Toys: an original cast of 17 characters (no characters from any film, show or book).
 * Each is built from primitives with its own idle animation. Find them in every 3D mode; the ones you
 * meet follow you around and are remembered in your save.
 */
type Tick = (t: number, run: number) => void;
export interface CastDef { id: string; name: string; line: string; scale: number; build: () => THREE.Group }

const M = (color: number, rough = 0.8, emissive = 0, ei = 0.6) => new THREE.MeshStandardMaterial({ color, roughness: rough, emissive, emissiveIntensity: emissive ? ei : 0 });
const sph = (r: number, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 16) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg - 4)), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; };
const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const cone = (r: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 10) => { const o = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; return o; };
const tor = (r: number, t: number, m: THREE.Material, x = 0, y = 0, z = 0, arc = TAU) => { const o = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 20, arc), m); o.position.set(x, y, z); return o; };
const eyeBall = (x: number, y: number, z: number, r = 0.07, col = 0x101418) => { const g = new THREE.Group(); g.add(sph(r, M(0xffffff, 0.3), 0, 0, 0, 1, 1, 0.6, 12), sph(r * 0.62, M(col, 0.2), 0, 0, r * 0.3, 1, 1, 0.6, 10)); g.position.set(x, y, z); return g; };
const stitch = (m: THREE.Material, pts: [number, number, number][], s = 0.018) => { const g = new THREE.Group(); pts.forEach((p, i) => { const b = box(s * 3, s, s, m, p[0], p[1], p[2]); b.rotation.z = i % 2 ? 0.5 : -0.5; g.add(b); }); return g; };
const tube = (pts: THREE.Vector3[], r: number, m: THREE.Material) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r, 6, false), m);
const glow = (color: number, size: number) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(size); return s; };
function noteSprite(ch: string, color: string) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.font = 'bold 48px serif'; g.fillStyle = color; g.textAlign = 'center'; g.fillText(ch, 32, 48); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); s.scale.setScalar(0.7); return s; }
const setTick = (g: THREE.Group, f: Tick) => { g.userData.tick = f; return g; };
const legs = (g: THREE.Group, pts: [number, number][], r: number, h: number, m: THREE.Material) => pts.map(([x, z]) => { const l = new THREE.Group(); l.position.set(x, h, z); l.add(cyl(r, r * 0.85, h, m, 0, -h / 2, 0, 8)); g.add(l); return l; });

const BUILDERS: Record<string, () => THREE.Group> = {
  glimmer() {
    const g = new THREE.Group(), fur = M(0xc98a4b, 0.9), belly = M(0xf3dcb4, 0.95), dark = M(0x4a2e1c), amber = M(0xffc24a, 0.3, 0xffa020, 1.2);
    const body = sph(0.55, fur, 0, 1.15, 0, 0.8, 0.7, 1.35); g.add(body, sph(0.4, belly, 0, 0.98, 0.1, 0.7, 0.55, 1.1));
    for (let i = 0; i < 9; i++) g.add(sph(0.05, belly, Math.sin(i * 2.4) * 0.28, 1.46 - Math.abs(Math.sin(i * 2.4)) * 0.1, -0.5 + i * 0.12, 1, 0.35, 1, 8));
    const neck = new THREE.Group(); neck.position.set(0, 1.35, 0.72); g.add(neck);
    neck.add(cyl(0.17, 0.25, 0.62, fur, 0, 0.28, 0.08, 10)); neck.children[0].rotation.x = 0.35;
    const head = new THREE.Group(); head.position.set(0, 0.7, 0.28); neck.add(head);
    head.add(sph(0.26, fur, 0, 0, 0, 0.9, 0.95, 1.05), sph(0.17, belly, 0, -0.08, 0.2, 0.9, 0.75, 1.15), sph(0.06, dark, 0, -0.04, 0.38, 1.1, 0.85, 1, 10), eyeBall(-0.14, 0.07, 0.2, 0.06), eyeBall(0.14, 0.07, 0.2, 0.06));
    for (const sx of [-1, 1]) { const ear = cone(0.1, 0.34, fur, sx * 0.24, 0.22, -0.02, 8); ear.rotation.z = -sx * 0.9; head.add(ear); const inner = cone(0.06, 0.26, M(0xf6b8b0), sx * 0.24, 0.22, 0.02, 8); inner.rotation.z = -sx * 0.9; head.add(inner);
      const a = tube([new THREE.Vector3(sx * 0.1, 0.22, 0), new THREE.Vector3(sx * 0.2, 0.52, -0.05), new THREE.Vector3(sx * 0.34, 0.78, -0.02), new THREE.Vector3(sx * 0.3, 1.02, 0.06)], 0.028, dark); head.add(a);
      const b = tube([new THREE.Vector3(sx * 0.22, 0.54, -0.05), new THREE.Vector3(sx * 0.4, 0.62, 0.0), new THREE.Vector3(sx * 0.5, 0.8, 0.04)], 0.02, dark); head.add(b); }
    const lantern = sph(0.07, amber, 0.3, 1.04, 0.06, 1, 1.2, 1, 12); lantern.add(glow(0xffb040, 1.6)); head.add(lantern, sph(0.05, amber, -0.3, 1.04, 0.06, 1, 1.2, 1, 12));
    head.children[head.children.length - 1].add(glow(0xffb040, 1.6));
    const l = legs(g, [[-0.28, 0.62], [0.28, 0.62], [-0.28, -0.62], [0.28, -0.62]], 0.075, 0.95, fur); l.forEach((x) => x.add(sph(0.08, dark, 0, -0.97, 0.04, 1, 0.6, 1.4, 8)));
    const tail = sph(0.12, belly, 0, 1.3, -0.95, 1, 1, 1.3, 10); g.add(tail, tor(0.34, 0.05, M(0xd22b3a), 0, 1.34, 0.62, TAU).rotateX(Math.PI / 2));
    return setTick(g, (t, run) => { head.rotation.y = Math.sin(t * 0.8) * 0.4; head.rotation.x = Math.sin(t * 1.3) * 0.08 + 0.05; tail.rotation.y = Math.sin(t * 6) * 0.4; lantern.scale.setScalar(1 + Math.sin(t * 3) * 0.15); l.forEach((x, i) => { x.rotation.x = Math.sin(t * 9 + (i % 2 ? 0 : Math.PI) + (i > 1 ? Math.PI / 2 : 0)) * 0.5 * run; }); g.position.y = Math.abs(Math.sin(t * 9)) * 0.06 * run; });
  },
  maestro() {
    const g = new THREE.Group(), snow = M(0xf6faff, 0.85, 0x2a3d70, 0.4), wood = M(0x8a4b22, 0.5), brass = M(0xe0b040, 0.3);
    g.add(sph(0.75, snow, 0, 0.75, 0), sph(0.55, snow, 0, 1.8, 0), sph(0.4, snow, 0, 2.6, 0));
    g.add(cyl(0.42, 0.42, 0.06, M(0x20232e), 0, 2.98, 0, 18), cyl(0.28, 0.28, 0.5, M(0x20232e), 0, 3.22, 0, 18), cyl(0.285, 0.285, 0.09, M(0x8a1a28), 0, 3.02, 0, 18));
    g.add(eyeBall(-0.14, 2.68, 0.33, 0.06), eyeBall(0.14, 2.68, 0.33, 0.06)); const nose = cone(0.06, 0.4, M(0xff8a2a), 0, 2.6, 0.5); nose.rotation.x = Math.PI / 2; g.add(nose);
    g.add(tor(0.4, 0.1, M(0x2a9a5a), 0, 2.28, 0).rotateX(Math.PI / 2));
    for (let i = 0; i < 4; i++) g.add(sph(0.06, M(0x15181f), 0, 2.0 - i * 0.28, 0.52 - i * 0.01, 1, 1, 0.7, 8));
    const banjo = new THREE.Group(); banjo.position.set(0.55, 1.5, 0.5); banjo.rotation.set(0.2, 0, -0.5);
    const pot = cyl(0.36, 0.36, 0.12, wood, 0, 0, 0, 24); pot.rotation.x = Math.PI / 2; banjo.add(pot); const head = cyl(0.33, 0.33, 0.02, M(0xf4ead2, 0.6), 0, 0, 0.07, 24); head.rotation.x = Math.PI / 2; banjo.add(head);
    banjo.add(tor(0.36, 0.02, brass, 0, 0, 0.07).rotateY(0)); const neck = box(0.12, 1.1, 0.06, wood, 0, 0.9, -0.02); banjo.add(neck); for (let i = 0; i < 4; i++) banjo.add(box(0.012, 1.4, 0.01, M(0xdddddd, 0.2), -0.03 + i * 0.02, 0.62, 0.08));
    for (let i = 0; i < 4; i++) banjo.add(sph(0.025, brass, i % 2 ? 0.08 : -0.08, 1.3 + i * 0.07, -0.02)); g.add(banjo);
    const armL = cyl(0.03, 0.04, 1.0, M(0x6b4423), -0.7, 1.9, 0, 6); armL.rotation.z = 0.9; g.add(armL); const armR = cyl(0.03, 0.04, 0.9, M(0x6b4423), 0.65, 1.7, 0.3, 6); armR.rotation.set(0.9, 0, -0.9); g.add(armR);
    const notes = [noteSprite('♪', '#ffe27a'), noteSprite('♫', '#9be7ff'), noteSprite('♪', '#ff9ab0')]; notes.forEach((n) => g.add(n));
    outline(g, 1.05);
    return setTick(g, (t, run) => { banjo.rotation.z = -0.5 + Math.sin(t * 7) * 0.05; armR.rotation.z = -0.9 + Math.sin(t * 14) * 0.18; g.rotation.z = Math.sin(t * 2.4) * 0.05; notes.forEach((n, i) => { const k = (t * 0.6 + i / 3) % 1; n.position.set(0.9 + Math.sin(k * 6 + i) * 0.3, 2 + k * 1.6, 0.6); (n.material as THREE.SpriteMaterial).opacity = 1 - k; }); void run; });
  },
  pip() {
    const g = new THREE.Group(), skin = M(0xf2c39a), coat = M(0x2f8f5a), red = M(0xd22b3a), white = M(0xf8f8f8);
    for (let i = 0; i < 6; i++) { g.add(cyl(0.065, 0.065, 0.1, i % 2 ? white : red, -0.1, 0.1 + i * 0.1, 0, 8), cyl(0.065, 0.065, 0.1, i % 2 ? white : red, 0.1, 0.1 + i * 0.1, 0, 8)); }
    for (const sx of [-1, 1]) { const shoe = sph(0.1, M(0x5a3a1a), sx * 0.1, 0.05, 0.06, 1, 0.6, 1.6, 10); g.add(shoe); const curl = cone(0.04, 0.16, M(0x5a3a1a), sx * 0.1, 0.1, 0.24, 6); curl.rotation.x = -1.2; g.add(curl); g.add(sph(0.03, M(0xffd36b, 0.2, 0xffa000), sx * 0.1, 0.16, 0.32, 1, 1, 1, 6)); }
    g.add(cone(0.3, 0.72, coat, 0, 0.98, 0, 14), cyl(0.31, 0.31, 0.07, M(0x5a3a1a), 0, 0.82, 0, 14), box(0.1, 0.09, 0.02, M(0xffd36b, 0.3), 0, 0.82, 0.31));
    for (let i = 0; i < 3; i++) g.add(sph(0.025, white, 0, 1.2 + i * 0.12, 0.18 - i * 0.03, 1, 1, 0.6, 8));
    const head = new THREE.Group(); head.position.y = 1.55; g.add(head);
    head.add(sph(0.2, skin, 0, 0, 0, 1, 1, 0.95), eyeBall(-0.075, 0.03, 0.17, 0.045), eyeBall(0.075, 0.03, 0.17, 0.045), sph(0.04, M(0xe89a7a), 0, -0.03, 0.2, 1, 1, 1, 8), sph(0.03, M(0xf4a0a0), -0.12, -0.06, 0.15, 1.4, 1, 0.5, 8), sph(0.03, M(0xf4a0a0), 0.12, -0.06, 0.15, 1.4, 1, 0.5, 8));
    const smile = tor(0.06, 0.008, M(0x7a2a1a), 0, -0.08, 0.19, Math.PI); smile.rotation.z = Math.PI; head.add(smile);
    for (const sx of [-1, 1]) { const ear = cone(0.07, 0.32, skin, sx * 0.24, 0.03, 0, 8); ear.rotation.z = -sx * 1.3; head.add(ear); }
    head.add(cyl(0.2, 0.22, 0.06, white, 0, 0.17, 0, 16), cyl(0.24, 0.2, 0.2, white, 0, 0.3, 0, 16)); for (let i = 0; i < 5; i++) head.add(sph(0.12, white, Math.cos(i * 1.26) * 0.15, 0.48, Math.sin(i * 1.26) * 0.15, 1, 0.9, 1, 10)); head.add(sph(0.14, white, 0, 0.52, 0));
    const whisk = new THREE.Group(); whisk.position.set(0.34, 1.0, 0.18); for (let i = 0; i < 5; i++) { const w2 = tor(0.06, 0.005, M(0xcccccc, 0.2), 0, 0.14, 0); w2.rotation.y = i * 0.63; whisk.add(w2); } whisk.add(cyl(0.015, 0.015, 0.2, M(0x8a4b22), 0, 0, 0, 6)); g.add(whisk);
    const armL = cyl(0.04, 0.04, 0.4, coat, -0.34, 1.12, 0.02, 8); armL.rotation.z = 0.7; const armR = cyl(0.04, 0.04, 0.4, coat, 0.3, 1.1, 0.1, 8); armR.rotation.set(0.6, 0, -0.5); g.add(armL, armR);
    outline(g, 1.06);
    return setTick(g, (t, run) => { head.rotation.z = Math.sin(t * 1.6) * 0.08; whisk.rotation.y = t * 9; whisk.position.y = 1.0 + Math.sin(t * 9) * 0.02; armR.rotation.x = 0.6 + Math.sin(t * 9) * 0.2; g.position.y = Math.abs(Math.sin(t * 10)) * 0.07 * run; });
  },
  nuggs() {
    const g = new THREE.Group(), parka = M(0xb23a2a), fur = M(0xe8e2d4, 1), skin = M(0xe9a98a), dark = M(0x3a2a22);
    g.add(cyl(0.34, 0.4, 0.9, parka, 0, 0.9, 0, 14), cyl(0.41, 0.41, 0.1, fur, 0, 0.45, 0, 14), cyl(0.36, 0.36, 0.08, dark, 0, 0.98, 0, 14), box(0.12, 0.1, 0.02, M(0xe0b040, 0.3), 0, 0.98, 0.36));
    for (const sx of [-1, 1]) { g.add(cyl(0.11, 0.12, 0.5, M(0x40485a), sx * 0.14, 0.3, 0, 10), sph(0.14, dark, sx * 0.14, 0.06, 0.07, 1, 0.55, 1.6, 10)); }
    const head = new THREE.Group(); head.position.y = 1.62; g.add(head);
    head.add(sph(0.25, skin, 0, 0, 0), sph(0.06, M(0xdb8a6a), 0, -0.02, 0.24, 1, 1, 1, 8), eyeBall(-0.09, 0.07, 0.2, 0.045), eyeBall(0.09, 0.07, 0.2, 0.045));
    const gog = tor(0.075, 0.018, M(0x333333, 0.4), -0.09, 0.2, 0.18); gog.rotation.x = 0; const gog2 = tor(0.075, 0.018, M(0x333333, 0.4), 0.09, 0.2, 0.18); head.add(gog, gog2, sph(0.065, M(0x9be7ff, 0.1, 0x3a9ae0, 0.5), -0.09, 0.2, 0.17, 1, 1, 0.3, 10), sph(0.065, M(0x9be7ff, 0.1, 0x3a9ae0, 0.5), 0.09, 0.2, 0.17, 1, 1, 0.3, 10));
    for (let i = 0; i < 6; i++) head.add(cone(0.11 - i * 0.012, 0.26, i % 2 ? fur : M(0xcfc8b8, 1), Math.sin(i) * 0.04, -0.2 - i * 0.12, 0.17 - i * 0.02, 8).rotateX(Math.PI));
    head.add(sph(0.25, fur, 0, 0.17, -0.02, 1.05, 0.6, 1.05), cyl(0.27, 0.27, 0.1, fur, 0, 0.1, 0, 14), sph(0.08, fur, 0, 0.3, -0.04), cone(0.05, 0.12, fur, -0.27, 0.14, 0, 6).rotateZ(1.2), cone(0.05, 0.12, fur, 0.27, 0.14, 0, 6).rotateZ(-1.2));
    const pick = new THREE.Group(); pick.position.set(0.46, 1.05, 0.1); pick.add(cyl(0.025, 0.025, 1.3, M(0x7a4b22), 0, 0, 0, 6), box(0.7, 0.07, 0.07, M(0x8a93a8, 0.3), 0, 0.62, 0), cone(0.05, 0.2, M(0x8a93a8, 0.3), 0.42, 0.62, 0, 6).rotateZ(-Math.PI / 2), cone(0.05, 0.2, M(0x8a93a8, 0.3), -0.42, 0.62, 0, 6).rotateZ(Math.PI / 2)); g.add(pick);
    const pack = box(0.4, 0.5, 0.2, M(0x6a4a2a), 0, 1.0, -0.38); g.add(pack, cyl(0.12, 0.12, 0.04, M(0x8a93a8, 0.3), 0, 0.85, -0.5, 14).rotateX(Math.PI / 2), tor(0.2, 0.025, M(0x6a4a2a), 0, 1.3, -0.38), cyl(0.03, 0.03, 0.55, M(0x6a4a2a), -0.22, 1.0, -0.38, 6));
    const armL = cyl(0.07, 0.08, 0.55, parka, -0.42, 1.15, 0.05, 8); armL.rotation.z = 0.5; g.add(armL, sph(0.09, dark, -0.52, 0.92, 0.05, 1, 1, 1, 8), sph(0.09, dark, 0.52, 0.82, 0.2, 1, 1, 1, 8));
    outline(g, 1.04);
    return setTick(g, (t, run) => { head.rotation.y = Math.sin(t * 0.7) * 0.3; pick.rotation.z = Math.sin(t * 1.5) * 0.08; armL.rotation.z = 0.5 + Math.sin(t * 8) * 0.4 * run; g.position.y = Math.abs(Math.sin(t * 8)) * 0.05 * run; });
  },
  moonwhisker() {
    const g = new THREE.Group(), fur = M(0xf0e0b8, 0.95), mane = M(0xe8913a, 0.95), dark = M(0x6a3a1a), wingM = new THREE.MeshStandardMaterial({ color: 0xcfe0ff, roughness: 0.6, emissive: 0x4a6ab0, emissiveIntensity: 0.4, side: THREE.DoubleSide });
    g.add(sph(0.5, fur, 0, 0.8, 0, 0.9, 0.85, 1.3), sph(0.32, M(0xfff4dc), 0, 0.7, 0.2, 0.9, 0.6, 1.1));
    const head = new THREE.Group(); head.position.set(0, 1.35, 0.6); g.add(head);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; head.add(sph(0.13, i % 3 === 0 ? M(0xc8702a, 0.95) : mane, Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.08, 1, 1, 1.3, 10)); }
    head.add(sph(0.33, fur, 0, 0, 0, 1, 0.95, 0.95), sph(0.15, M(0xfff4dc), 0, -0.1, 0.28, 1.1, 0.8, 1, 10), sph(0.05, M(0x6a2a2a), 0, -0.04, 0.42, 1.2, 0.8, 1, 8), eyeBall(-0.14, 0.09, 0.28, 0.065, 0x2a6a3a), eyeBall(0.14, 0.09, 0.28, 0.065, 0x2a6a3a));
    for (const sx of [-1, 1]) { head.add(sph(0.1, fur, sx * 0.22, 0.28, 0.0, 1, 1.1, 0.6, 8)); for (let k = 0; k < 3; k++) head.add(box(0.3, 0.005, 0.005, M(0xffffff), sx * 0.26, -0.1 - k * 0.025, 0.4 - k * 0.02).rotateZ(sx * (0.15 - k * 0.15))); }
    for (let i = 0; i < 5; i++) { const sp = cone(0.04, 0.14, M(0xffd36b, 0.3, 0xffa000, 0.6), Math.cos(i * 0.9 - 1.8) * 0.2, 0.36 + Math.sin(i * 0.9 - 0.2) * 0.04, 0.05, 5); head.add(sp); }
    head.add(tor(0.2, 0.025, M(0xffd36b, 0.3, 0xffa000, 0.6), 0, 0.32, 0.03).rotateX(Math.PI / 2));
    const wings: THREE.Group[] = []; for (const sx of [-1, 1]) { const w = new THREE.Group(); w.position.set(sx * 0.35, 1.0, -0.1); for (let i = 0; i < 6; i++) { const f = box(0.14, 0.012, 0.9 - i * 0.08, wingM, sx * (0.3 + i * 0.16), 0.0 + i * 0.06, -0.3 - i * 0.04); f.rotation.y = sx * (0.1 + i * 0.1); f.rotation.z = sx * 0.1; w.add(f); } g.add(w); wings.push(w); }
    for (const [x, z] of [[-0.25, 0.4], [0.25, 0.4], [-0.25, -0.4], [0.25, -0.4]]) g.add(cyl(0.1, 0.09, 0.5, fur, x, 0.25, z, 8), sph(0.11, dark, x, 0.02, z + 0.04, 1, 0.6, 1.4, 8));
    const tail = tube([new THREE.Vector3(0, 0.8, -0.6), new THREE.Vector3(0, 0.6, -1.0), new THREE.Vector3(0.1, 0.9, -1.3)], 0.05, fur); g.add(tail, sph(0.12, mane, 0.1, 0.95, -1.32));
    return setTick(g, (t) => { wings[0].rotation.z = Math.sin(t * 3) * 0.5; wings[1].rotation.z = -Math.sin(t * 3) * 0.5; head.rotation.y = Math.sin(t * 0.9) * 0.3; g.position.y = Math.sin(t * 1.6) * 0.12; });
  },
  yeti() {
    const g = new THREE.Group(), fur = M(0x9fbbe6, 1, 0x2a3d70, 0.3), face = M(0x7fb4e8, 0.7), dark = M(0x3a5a8a);
    g.add(sph(1.1, fur, 0, 1.55, 0, 1, 1.15, 0.9), sph(0.7, fur, 0, 0.5, 0.0, 1.1, 0.8, 0.9));
    for (let i = 0; i < 70; i++) { const a = i * 2.399, y = 0.7 + (i % 14) * 0.17, r = 0.9 * Math.sqrt(1 - Math.pow((y - 1.55) / 1.4, 2)) || 0.3, t = cone(0.14, 0.5, fur, Math.cos(a) * r, y, Math.sin(a) * r * 0.85, 6); t.lookAt(t.position.clone().multiplyScalar(3).setY(y)); t.rotateX(Math.PI / 2); g.add(t); }
    const head = new THREE.Group(); head.position.set(0, 2.85, 0.1); g.add(head);
    head.add(sph(0.55, fur, 0, 0, 0), sph(0.38, face, 0, -0.02, 0.32, 1.05, 0.9, 0.5), eyeBall(-0.17, 0.08, 0.5, 0.09, 0x1a3a6a), eyeBall(0.17, 0.08, 0.5, 0.09, 0x1a3a6a), sph(0.07, dark, 0, -0.07, 0.62, 1.3, 0.8, 0.8, 8));
    const mouth = tor(0.15, 0.025, M(0x2a1a2a), 0, -0.22, 0.5, Math.PI); mouth.rotation.z = Math.PI; head.add(mouth); for (const sx of [-1, 1]) { const tusk = cone(0.045, 0.22, M(0xfff4dc, 0.4), sx * 0.12, -0.3, 0.52, 8); tusk.rotation.x = Math.PI; head.add(tusk); head.add(cone(0.09, 0.4, fur, sx * 0.4, 0.4, 0, 6).rotateZ(-sx * 0.5)); head.add(cone(0.08, 0.5, M(0xbfe6ff, 0.1, 0x3a9ae0, 0.6), sx * 0.2, 0.55, 0.1, 6).rotateZ(-sx * 0.2)); }
    const arms: THREE.Group[] = []; for (const sx of [-1, 1]) { const a = new THREE.Group(); a.position.set(sx * 1.05, 2.3, 0); a.add(cyl(0.28, 0.22, 1.5, fur, sx * 0.2, -0.7, 0, 10), sph(0.3, fur, sx * 0.28, -1.5, 0.05)); for (let k = 0; k < 3; k++) a.add(cone(0.05, 0.22, M(0xcfd8ee), sx * 0.28 + (k - 1) * 0.12, -1.75, 0.15, 6).rotateX(Math.PI)); a.rotation.z = sx * 0.2; g.add(a); arms.push(a); }
    for (const sx of [-1, 1]) g.add(sph(0.38, fur, sx * 0.5, 0.18, 0.2, 1, 0.55, 1.5));
    outline(g, 1.03);
    return setTick(g, (t, run) => { arms[0].rotation.x = Math.sin(t * 1.3) * 0.2 + run * Math.sin(t * 5) * 0.4; arms[1].rotation.x = -Math.sin(t * 1.3) * 0.2 - run * Math.sin(t * 5) * 0.4; head.rotation.y = Math.sin(t * 0.6) * 0.4; g.scale.y = 1 + Math.sin(t * 1.5) * 0.015; });
  },
  tumble() {
    const g = new THREE.Group(), orange = M(0xe0742a, 1), patch = M(0x4a7ac0, 1), cream = M(0xfff0d6, 1), thread = M(0x2a1a14), btn = M(0x1a1a1a, 0.3);
    g.add(sph(0.38, orange, 0, 0.62, 0, 0.95, 1, 1.15), sph(0.27, cream, 0, 0.56, 0.18, 0.9, 0.95, 0.8), sph(0.13, patch, -0.28, 0.75, -0.05, 1, 1, 0.3, 10), sph(0.09, M(0xc8d83a, 1), 0.25, 0.45, 0.2, 1, 1, 0.3, 10));
    g.add(stitch(thread, [[-0.28, 0.82, 0.04], [-0.28, 0.75, 0.05], [-0.28, 0.68, 0.05], [-0.36, 0.75, 0.05], [-0.2, 0.75, 0.05]]));
    const head = new THREE.Group(); head.position.set(0, 1.15, 0.12); g.add(head); head.add(sph(0.3, orange, 0, 0, 0, 1.05, 0.95, 1), sph(0.15, cream, 0, -0.08, 0.2, 1.1, 0.8, 1.3, 12), sph(0.045, btn, 0, -0.03, 0.4, 1.2, 0.9, 1, 8));
    head.add(cyl(0.05, 0.05, 0.02, btn, -0.13, 0.09, 0.27, 12).rotateX(Math.PI / 2), cyl(0.05, 0.05, 0.02, btn, 0.13, 0.09, 0.27, 12).rotateX(Math.PI / 2)); for (const sx of [-1, 1]) { head.add(box(0.025, 0.025, 0.01, thread, sx * 0.13, 0.09, 0.29).rotateZ(0.8), box(0.025, 0.025, 0.01, thread, sx * 0.13, 0.09, 0.29).rotateZ(-0.8)); const ear = cone(0.12, 0.3, orange, sx * 0.2, 0.3, 0, 4); ear.rotation.z = -sx * 0.25; head.add(ear, cone(0.06, 0.2, M(0xf6b0a0), sx * 0.2, 0.28, 0.04, 4).rotateZ(-sx * 0.25)); }
    head.add(sph(0.06, M(0xf6f0e0, 1), 0.28, 0.2, 0, 1.4, 0.4, 0.7, 6), stitch(thread, [[0, 0.28, 0.12], [0, 0.22, 0.2], [0, 0.15, 0.27]]));
    const tail = new THREE.Group(); tail.position.set(0, 0.55, -0.42); tail.add(sph(0.18, orange, 0, 0.1, -0.15, 0.8, 0.9, 1.7), sph(0.12, cream, 0, 0.12, -0.38, 0.8, 0.8, 1.2)); g.add(tail);
    const arms = [-1, 1].map((sx) => { const a = new THREE.Group(); a.position.set(sx * 0.36, 0.75, 0.1); a.add(sph(0.1, orange, sx * 0.04, -0.12, 0, 0.9, 1.7, 0.9), sph(0.07, cream, sx * 0.04, -0.3, 0.04)); g.add(a); return a; });
    const legsG = [-1, 1].map((sx) => { const a = new THREE.Group(); a.position.set(sx * 0.2, 0.3, 0.08); a.add(sph(0.13, orange, 0, -0.1, 0, 1, 1.5, 1.1), sph(0.1, cream, 0, -0.26, 0.08, 1, 0.5, 1.5)); g.add(a); return a; });
    g.add(sph(0.05, M(0xeeeeee, 1), 0.08, 0.98, -0.3, 1.5, 0.6, 1, 6), tor(0.22, 0.03, M(0x2a9a5a), 0, 0.98, 0.2).rotateX(Math.PI / 2));
    outline(g, 1.05);
    return setTick(g, (t, run) => { head.rotation.z = Math.sin(t * 1.4) * 0.12; tail.rotation.y = Math.sin(t * 5) * 0.4; arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 8 + i * Math.PI) * 0.6 * run; }); legsG.forEach((l, i) => { l.rotation.x = Math.sin(t * 8 + i * Math.PI + Math.PI) * 0.6 * run; }); g.position.y = Math.abs(Math.sin(t * 8)) * 0.06 * run; });
  },
  squeak() {
    const g = new THREE.Group(), grey = M(0x9aa3b4, 0.6), pink = M(0xf3a6b8, 0.8), metal = M(0xcfd6e6, 0.25);
    g.add(sph(0.28, grey, 0, 0.34, 0, 0.85, 0.8, 1.4), sph(0.17, grey, 0, 0.4, 0.38, 0.9, 0.9, 1.1), sph(0.045, pink, 0, 0.4, 0.58), eyeBall(-0.07, 0.48, 0.5, 0.04), eyeBall(0.07, 0.48, 0.5, 0.04));
    for (const sx of [-1, 1]) { g.add(cyl(0.16, 0.16, 0.025, grey, sx * 0.16, 0.62, 0.3, 18).rotateZ(0), cyl(0.12, 0.12, 0.03, pink, sx * 0.16, 0.62, 0.31, 18)); const w = cyl(0.12, 0.12, 0.08, M(0x333333, 0.5), sx * 0.26, 0.12, 0.0, 14); w.rotation.z = Math.PI / 2; g.add(w); const w2 = w.clone(); w2.position.z = -0.35; g.add(w2); for (let k = 0; k < 3; k++) g.add(box(0.025, 0.02, 0.4, M(0xffffff), sx * 0.075, 0.5 - k * 0.02, 0.5).rotateY(sx * (0.2 + k * 0.1)));
      g.add(cyl(0.012, 0.012, 0.04, metal, sx * 0.3, 0.12, 0, 6)); }
    const key = new THREE.Group(); key.position.set(0, 0.52, -0.2); key.add(cyl(0.02, 0.02, 0.2, metal, 0, 0.1, 0, 6), tor(0.07, 0.016, metal, -0.08, 0.22, 0), tor(0.07, 0.016, metal, 0.08, 0.22, 0)); key.children[1].rotation.y = 0; g.add(key);
    g.add(tube([new THREE.Vector3(0, 0.25, -0.35), new THREE.Vector3(0, 0.2, -0.65), new THREE.Vector3(0.12, 0.35, -0.85), new THREE.Vector3(0.05, 0.55, -0.95)], 0.02, pink));
    outline(g, 1.06); g.scale.setScalar(1.1);
    return setTick(g, (t, run) => { key.rotation.y = t * (3 + run * 6); g.rotation.z = Math.sin(t * 9) * 0.04 * (0.3 + run); });
  },
  bramble() {
    const g = new THREE.Group(), skin = M(0xf2cf9e, 1), dress = M(0xb04a8a, 1), yarn = M(0xe07a1a, 1), cloth = M(0xe8d8a8, 1), th = M(0x2a1a14);
    for (const sx of [-1, 1]) { for (let i = 0; i < 4; i++) g.add(cyl(0.055, 0.055, 0.1, i % 2 ? M(0xffffff, 1) : M(0x3a8a9a, 1), sx * 0.1, 0.07 + i * 0.1, 0, 8)); g.add(sph(0.09, M(0x4a2a1a), sx * 0.1, 0.02, 0.05, 1, 0.6, 1.5, 8)); }
    g.add(cone(0.34, 0.8, dress, 0, 0.88, 0, 14), cyl(0.2, 0.28, 0.06, cloth, 0, 0.5, 0, 14), box(0.14, 0.14, 0.02, M(0x3a8a9a, 1), -0.14, 0.75, 0.3), box(0.12, 0.12, 0.02, M(0xe0b040, 1), 0.12, 0.6, 0.33), stitch(th, [[-0.2, 0.75, 0.31], [-0.14, 0.75, 0.31], [-0.08, 0.75, 0.31]]));
    const head = new THREE.Group(); head.position.y = 1.5; g.add(head);
    head.add(sph(0.24, skin, 0, 0, 0), sph(0.04, M(0xe89a7a), 0, -0.03, 0.23, 1, 1, 1, 8), cyl(0.045, 0.045, 0.02, M(0x1a1a1a, 0.3), -0.09, 0.05, 0.22, 12).rotateX(Math.PI / 2), cyl(0.06, 0.06, 0.02, M(0x2a8a4a, 0.3), 0.09, 0.05, 0.21, 12).rotateX(Math.PI / 2), sph(0.035, M(0xf4a0a0), -0.14, -0.05, 0.18, 1.4, 1, 0.5, 8), sph(0.035, M(0xf4a0a0), 0.14, -0.05, 0.18, 1.4, 1, 0.5, 8));
    const sm = tor(0.07, 0.01, th, 0, -0.1, 0.22, Math.PI); sm.rotation.z = Math.PI; head.add(sm, stitch(th, [[-0.08, -0.1, 0.23], [0.0, -0.13, 0.23], [0.08, -0.1, 0.23]]));
    const hair: THREE.Mesh[] = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, t = tube([new THREE.Vector3(Math.cos(a) * 0.2, 0.15, Math.sin(a) * 0.2), new THREE.Vector3(Math.cos(a) * 0.32, 0.0, Math.sin(a) * 0.32), new THREE.Vector3(Math.cos(a) * 0.34, -0.25 - (i % 3) * 0.1, Math.sin(a) * 0.34)], 0.025, i % 2 ? yarn : M(0xc85a10, 1)); head.add(t); hair.push(t); }
    head.add(sph(0.22, yarn, 0, 0.12, -0.02, 1, 0.55, 1), tor(0.1, 0.03, M(0xd22b3a), 0.2, 0.22, 0.05), tor(0.1, 0.03, M(0xd22b3a), 0.34, 0.22, 0.05));
    const armL = new THREE.Group(), armR = new THREE.Group(); armL.position.set(-0.32, 1.1, 0); armR.position.set(0.32, 1.1, 0); armL.add(cyl(0.05, 0.05, 0.4, skin, 0, -0.2, 0, 8), sph(0.06, skin, 0, -0.42)); armR.add(cyl(0.05, 0.05, 0.4, skin, 0, -0.2, 0, 8), sph(0.06, skin, 0, -0.42)); g.add(armL, armR);
    outline(g, 1.05);
    return setTick(g, (t, run) => { head.rotation.z = Math.sin(t * 1.2) * 0.1; armL.rotation.z = 0.3 + Math.sin(t * 2) * 0.1 + Math.sin(t * 9) * 0.5 * run; armR.rotation.z = -0.3 - Math.sin(t * 2.3) * 0.1 - Math.sin(t * 9) * 0.5 * run; hair.forEach((h, i) => { h.rotation.z = Math.sin(t * 3 + i) * 0.04; }); g.position.y = Math.abs(Math.sin(t * 9)) * 0.06 * run; });
  },
  barnaby() {
    const g = new THREE.Group(), fur = M(0x8a5a32, 1), light = M(0xd8b88a, 1), th = M(0x2a1a14);
    g.add(sph(0.62, fur, 0, 0.95, 0, 0.95, 1.05, 0.9), sph(0.42, light, 0, 0.88, 0.32, 0.9, 1, 0.5), sph(0.2, M(0x4a7ac0, 1), 0.38, 0.65, 0.4, 1, 1, 0.3, 10), stitch(th, [[0.3, 0.65, 0.55], [0.38, 0.65, 0.55], [0.46, 0.65, 0.55]]));
    const head = new THREE.Group(); head.position.set(0, 1.78, 0.1); g.add(head); head.add(sph(0.42, fur, 0, 0, 0), sph(0.2, light, 0, -0.1, 0.32, 1, 0.8, 1), sph(0.06, M(0x1a1a1a, 0.3), 0, -0.02, 0.5, 1.3, 1, 1, 8), eyeBall(-0.16, 0.1, 0.36, 0.06), cyl(0.06, 0.06, 0.02, M(0x1a1a1a, 0.3), 0.16, 0.1, 0.38, 12).rotateX(Math.PI / 2));
    head.add(box(0.07, 0.015, 0.01, th, 0.16, 0.1, 0.4).rotateZ(0.8), box(0.07, 0.015, 0.01, th, 0.16, 0.1, 0.4).rotateZ(-0.8));
    const mouth = tor(0.08, 0.012, th, 0, -0.2, 0.4, Math.PI); mouth.rotation.z = Math.PI; head.add(mouth, sph(0.15, fur, -0.3, 0.34, 0, 1, 1, 0.6), sph(0.15, M(0xb04a3a, 1), 0.3, 0.34, 0, 1, 1, 0.6), sph(0.08, light, -0.3, 0.34, 0.06, 1, 1, 0.4), box(0.12, 0.1, 0.02, M(0x3a8a9a, 1), 0.3, 0.36, 0.1), stitch(th, [[0.25, 0.36, 0.115], [0.3, 0.36, 0.115], [0.35, 0.36, 0.115]]));
    for (const sx of [-1, 1]) { g.add(sph(0.2, fur, sx * 0.62, 1.1, 0.08, 1, 1.8, 1), sph(0.14, light, sx * 0.62, 0.8, 0.14), sph(0.22, fur, sx * 0.3, 0.2, 0.1, 1, 1.5, 1.2), sph(0.16, light, sx * 0.3, 0.05, 0.3, 1.1, 0.5, 1.2)); }
    g.add(tor(0.4, 0.09, M(0xd22b3a), 0, 1.48, 0.1).rotateX(Math.PI / 2), box(0.2, 0.7, 0.08, M(0xd22b3a), 0.3, 1.2, 0.45), box(0.2, 0.08, 0.08, M(0xffffff), 0.3, 0.92, 0.45), box(0.2, 0.08, 0.08, M(0xffffff), 0.3, 1.1, 0.45));
    outline(g, 1.04);
    return setTick(g, (t, run) => { head.rotation.z = Math.sin(t * 1.1) * 0.06; head.rotation.y = Math.sin(t * 0.7) * 0.25; g.scale.y = 1 + Math.sin(t * 1.6) * 0.015; g.position.y = Math.abs(Math.sin(t * 7)) * 0.08 * run; });
  },
  bolt() {
    const g = new THREE.Group(), tin = M(0xb8c6dc, 0.3), blue = M(0x3a6ab0, 0.4), cyan = M(0x7fffe0, 0.2, 0x20ffc0, 1.3), rivet = M(0x8a97ae, 0.3);
    g.add(box(0.7, 0.8, 0.5, tin, 0, 0.95, 0), box(0.72, 0.18, 0.52, blue, 0, 0.62, 0), cyl(0.2, 0.2, 0.04, M(0x20232e), 0, 1.0, 0.26, 20).rotateX(Math.PI / 2));
    const dial = box(0.025, 0.2, 0.02, M(0xff4a4a, 0.3, 0xff2020, 1), 0, 1.04, 0.29); g.add(dial); for (let i = 0; i < 12; i++) g.add(sph(0.025, rivet, Math.cos(i * 0.52) * 0.3, 0.95 + Math.sin(i * 0.52) * 0.33, 0.26, 1, 1, 1, 6));
    for (const sx of [-1, 1]) { for (let k = 0; k < 4; k++) g.add(sph(0.025, rivet, sx * 0.34, 0.65 + k * 0.2, 0.2, 1, 1, 1, 6)); }
    const head = new THREE.Group(); head.position.y = 1.62; g.add(head); head.add(box(0.55, 0.42, 0.42, tin, 0, 0, 0), box(0.46, 0.14, 0.03, M(0x0a1020, 0.2), 0, 0.04, 0.22), sph(0.06, cyan, -0.12, 0.04, 0.23, 1, 1, 0.5, 10), sph(0.06, cyan, 0.12, 0.04, 0.23, 1, 1, 0.5, 10), box(0.26, 0.04, 0.03, M(0x20232e), 0, -0.12, 0.22), cyl(0.015, 0.015, 0.3, rivet, 0, 0.35, 0, 6), sph(0.05, M(0xff5a5a, 0.2, 0xff2020, 1), 0, 0.52, 0, 1, 1, 1, 10));
    head.children[head.children.length - 1].add(glow(0xff4040, 0.9)); head.children[3].add(glow(0x40ffd0, 0.6)); head.children[4].add(glow(0x40ffd0, 0.6));
    const arms = [-1, 1].map((sx) => { const a = new THREE.Group(); a.position.set(sx * 0.5, 1.2, 0); a.add(sph(0.1, rivet, 0, 0, 0), cyl(0.06, 0.06, 0.5, tin, 0, -0.28, 0, 10), box(0.14, 0.1, 0.1, blue, 0, -0.58, 0), box(0.04, 0.1, 0.04, tin, -0.04, -0.68, 0), box(0.04, 0.1, 0.04, tin, 0.04, -0.68, 0)); g.add(a); return a; });
    for (const sx of [-1, 1]) { g.add(cyl(0.07, 0.07, 0.4, tin, sx * 0.2, 0.3, 0, 8)); const tread = box(0.26, 0.16, 0.5, M(0x20232e, 0.8), sx * 0.2, 0.08, 0); g.add(tread); }
    outline(g, 1.02);
    return setTick(g, (t, run) => { head.rotation.y = Math.sin(t * 1.2) * 0.35; dial.rotation.z = Math.sin(t * 2) * 0.8; arms[0].rotation.x = Math.sin(t * 6) * 0.5 * run; arms[1].rotation.x = -Math.sin(t * 6) * 0.5 * run; (cyan as THREE.MeshStandardMaterial).emissiveIntensity = 1 + Math.sin(t * 5) * 0.3; g.position.y = Math.sin(t * 20) * 0.01 * run; });
  },
  wagon() {
    const g = new THREE.Group(), red = M(0xd22b3a, 0.4), wood = M(0x8a5a2a, 0.7), tin = M(0xcfd6e6, 0.3);
    g.add(box(1.0, 0.1, 1.5, wood, 0, 0.55, 0)); for (const [x, z, w, d] of [[-0.5, 0, 0.08, 1.5], [0.5, 0, 0.08, 1.5], [0, -0.75, 1.0, 0.08], [0, 0.75, 1.0, 0.08]] as number[][]) g.add(box(w, 0.35, d, red, x, 0.78, z));
    const wheels: THREE.Mesh[] = []; for (const [x, z] of [[-0.55, 0.5], [0.55, 0.5], [-0.55, -0.5], [0.55, -0.5]]) { const w = box(0.1, 0.5, 0.5, M(0xf2c230, 0.5), x, 0.28, z); g.add(w); wheels.push(w); g.add(cyl(0.05, 0.05, 0.14, tin, x, 0.28, z, 8).rotateZ(Math.PI / 2)); }
    const handle = tube([new THREE.Vector3(0, 0.5, 0.75), new THREE.Vector3(0, 0.5, 1.4), new THREE.Vector3(0, 0.95, 1.8)], 0.035, tin); g.add(handle, tor(0.18, 0.03, tin, 0, 0.95, 1.8));
    for (const sx of [-1, 1]) g.add(eyeBall(sx * 0.18, 0.95, 0.78, 0.09), sph(0.04, M(0xff9a9a), sx * 0.3, 0.84, 0.78, 1, 1, 0.5, 8));
    const smile = tor(0.14, 0.015, M(0x3a1a14), 0, 0.78, 0.78, Math.PI); smile.rotation.z = Math.PI; g.add(smile);
    const gift = box(0.4, 0.4, 0.4, M(0x2aa68f), 0, 1.0, -0.3), rib = box(0.42, 0.08, 0.42, M(0xffffff), 0, 1.0, -0.3), rib2 = box(0.08, 0.42, 0.42, M(0xffffff), 0, 1.0, -0.3); g.add(gift, rib, rib2, tor(0.1, 0.03, M(0xffffff), -0.06, 1.28, -0.3), tor(0.1, 0.03, M(0xffffff), 0.06, 1.28, -0.3));
    outline(g, 1.0);
    return setTick(g, (t, run) => { wheels.forEach((w) => { w.rotation.x = t * (2 + run * 6); }); g.position.y = (Math.abs(Math.sin(t * (4 + run * 8))) * 0.05) * (0.4 + run); g.rotation.z = Math.sin(t * (3 + run * 6)) * 0.03; gift.rotation.y = Math.sin(t * 2) * 0.1; });
  },
  dotty() {
    const g = new THREE.Group(), teal = M(0x35b5b0, 0.6), cream = M(0xfdf0d0, 0.7), dots = M(0xf2c230, 0.6), pink = M(0xf49ab0, 0.7);
    const body = sph(0.7, teal, 0, 0.85, 0, 1.1, 0.9, 1.4); g.add(body);
    for (let i = 0; i < 26; i++) { const a = i * 2.399, y = Math.cos(i * 0.5) * 0.6, r = Math.sqrt(1 - y * y), n = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), d = cyl(0.09 + (i % 3) * 0.02, 0.09 + (i % 3) * 0.02, 0.02, i % 2 ? dots : M(0xff7a9a, 0.6), n.x * 0.77, 0.85 + n.y * 0.63, n.z * 0.98, 12); d.lookAt(d.position.clone().add(n)); d.rotateX(Math.PI / 2); g.add(d); }
    const head = new THREE.Group(); head.position.set(0, 1.2, 0.95); g.add(head); head.add(sph(0.38, teal, 0, 0, 0, 1.05, 0.95, 1), sph(0.3, pink, 0, -0.12, 0.3, 1.1, 0.7, 0.9), sph(0.05, M(0x6a2a4a), -0.12, -0.05, 0.55, 1, 1.4, 0.8, 8), sph(0.05, M(0x6a2a4a), 0.12, -0.05, 0.55, 1, 1.4, 0.8, 8), eyeBall(-0.18, 0.2, 0.3, 0.075), eyeBall(0.18, 0.2, 0.3, 0.075));
    for (const sx of [-1, 1]) { head.add(sph(0.09, teal, sx * 0.3, 0.32, -0.05, 1, 1, 0.6), sph(0.05, pink, sx * 0.3, 0.32, -0.02, 1, 1, 0.5), sph(0.04, M(0xfff4dc, 0.3), sx * 0.1, -0.26, 0.5, 1, 1.4, 1, 8), sph(0.035, M(0xf4a0a0), sx * 0.3, 0.02, 0.28, 1.4, 1, 0.5, 8)); }
    head.add(cone(0.15, 0.32, M(0xd22b3a), 0, 0.46, 0.02, 10), sph(0.05, M(0xffffff), 0, 0.64, 0.02, 1, 1, 1, 8));
    const lg = legs(g, [[-0.4, 0.5], [0.4, 0.5], [-0.4, -0.5], [0.4, -0.5]], 0.17, 0.55, teal); lg.forEach((l) => l.add(cyl(0.18, 0.18, 0.06, cream, 0, -0.52, 0, 10)));
    const tail = sph(0.1, teal, 0, 1.05, -1.0, 1, 1, 1.5, 8); g.add(tail);
    outline(g, 1.03);
    return setTick(g, (t, run) => { head.rotation.y = Math.sin(t * 0.9) * 0.3; head.rotation.x = Math.sin(t * 1.5) * 0.06; body.scale.y = 0.9 + Math.sin(t * 1.6) * 0.02; lg.forEach((l, i) => { l.rotation.x = Math.sin(t * 6 + (i % 2) * Math.PI) * 0.4 * run; }); tail.rotation.y = Math.sin(t * 5) * 0.5; g.position.y = Math.abs(Math.sin(t * 6)) * 0.07 * run; });
  },
  jingle() {
    const g = new THREE.Group(), boxM = M(0x3a6ab0, 0.6), trim = M(0xf2c230, 0.4), skin = M(0xf6dcc0, 0.7);
    g.add(box(0.9, 0.7, 0.9, boxM, 0, 0.35, 0), box(0.94, 0.08, 0.94, trim, 0, 0.7, 0), box(0.94, 0.08, 0.94, trim, 0, 0.04, 0), cyl(0.05, 0.05, 1.0, M(0xcccccc, 0.3), 0.55, 0.5, 0.55, 6)); const crank = tor(0.14, 0.02, trim, 0.46, 0.35, 0.0); crank.rotation.y = Math.PI / 2; g.add(crank, sph(0.04, trim, 0.5, 0.35, 0.12));
    for (let i = 0; i < 4; i++) g.add(sph(0.07, trim, -0.3 + i * 0.2, 0.38, 0.46, 1, 1, 0.4, 8), tor(0.06, 0.01, M(0xd22b3a), -0.3 + i * 0.2, 0.18, 0.46));
    const lid = box(0.92, 0.06, 0.92, trim, -0.6, 0.9, 0); lid.rotation.z = 1.2; lid.position.set(-0.7, 0.9, 0); g.add(lid);
    const spring = new THREE.Group(); spring.position.y = 0.7; const pts: THREE.Vector3[] = []; for (let i = 0; i <= 60; i++) { const a = i * 0.5; pts.push(new THREE.Vector3(Math.cos(a) * 0.14, (i / 60) * 1.0, Math.sin(a) * 0.14)); } spring.add(tube(pts, 0.025, M(0xcfd6e6, 0.2))); g.add(spring);
    const head = new THREE.Group(); head.position.y = 1.0; spring.add(head); head.add(sph(0.3, skin, 0, 0.3, 0), eyeBall(-0.11, 0.36, 0.25, 0.06), eyeBall(0.11, 0.36, 0.25, 0.06), sph(0.07, M(0xd22b3a), 0, 0.26, 0.29, 1, 1, 1, 10), sph(0.045, M(0xf4a0a0), -0.18, 0.24, 0.22, 1.4, 1, 0.5, 8), sph(0.045, M(0xf4a0a0), 0.18, 0.24, 0.22, 1.4, 1, 0.5, 8));
    const sm = tor(0.12, 0.014, M(0x7a1a1a), 0, 0.2, 0.26, Math.PI); sm.rotation.z = Math.PI; head.add(sm, cone(0.2, 0.5, M(0xd22b3a), 0, 0.78, 0, 12), sph(0.07, M(0xffffff), 0, 1.07, 0, 1, 1, 1, 8), tor(0.2, 0.025, M(0xffffff), 0, 0.58, 0).rotateX(Math.PI / 2));
    for (let i = 0; i < 6; i++) head.add(sph(0.12, M([0x2aa68f, 0xf2c230, 0xd22b3a][i % 3], 0.8), Math.cos(i * 1.05) * 0.3, 0.05, Math.sin(i * 1.05) * 0.15, 1, 1, 1, 8)); for (let i = 0; i < 6; i++) head.add(sph(0.06, trim, Math.cos(i * 1.05) * 0.34, 0.0, Math.sin(i * 1.05) * 0.2, 1, 1, 1, 6));
    outline(g, 1.04);
    return setTick(g, (t) => { const k = Math.sin(t * 3); spring.scale.y = 0.7 + Math.abs(k) * 0.5; head.rotation.z = Math.sin(t * 3 + 1) * 0.3; lid.rotation.z = 1.2 + Math.sin(t * 3) * 0.1; crank.rotation.x = t * 2; });
  },
  reed() {
    const g = new THREE.Group(), fur = M(0x6a4a2e, 1), belly = M(0xcfb08a, 1), tub = M(0xa6b0c0, 0.3), wood = M(0x8a5a2a, 0.7);
    g.add(sph(0.3, fur, 0, 0.45, 0, 0.9, 1, 1.1), sph(0.2, belly, 0, 0.4, 0.12, 0.9, 0.95, 0.8));
    const head = new THREE.Group(); head.position.set(0, 0.9, 0.05); g.add(head); head.add(sph(0.22, fur, 0, 0, 0, 1, 0.95, 1.05), sph(0.12, belly, 0, -0.05, 0.16, 1, 0.8, 1.1, 10), sph(0.04, M(0x3a1a1a), 0, -0.02, 0.28, 1, 1, 1, 8), eyeBall(-0.09, 0.07, 0.17, 0.05), eyeBall(0.09, 0.07, 0.17, 0.05));
    for (const sx of [-1, 1]) { head.add(sph(0.1, fur, sx * 0.17, 0.2, 0, 1, 1, 0.5, 10), sph(0.06, M(0xf0b8b0), sx * 0.17, 0.2, 0.03, 1, 1, 0.5, 8)); for (let k = 0; k < 3; k++) head.add(box(0.22, 0.004, 0.004, M(0xffffff), sx * 0.2, -0.05 - k * 0.02, 0.2).rotateZ(sx * (0.2 - k * 0.2))); }
    head.add(cyl(0.2, 0.22, 0.06, M(0x2a4a6a), 0, 0.2, 0, 14), cyl(0.12, 0.2, 0.1, M(0x2a4a6a), 0, 0.26, 0, 14));
    const tubG = new THREE.Group(); tubG.position.set(0.55, 0.5, 0.2); const drum = cyl(0.38, 0.32, 0.45, tub, 0, 0, 0, 24); tubG.add(drum, tor(0.38, 0.03, M(0x8a93a8, 0.3), 0, 0.22, 0).rotateX(Math.PI / 2), tor(0.33, 0.03, M(0x8a93a8, 0.3), 0, -0.2, 0).rotateX(Math.PI / 2), cyl(0.025, 0.025, 1.5, wood, 0, 0.9, -0.05, 6)); const str = cyl(0.005, 0.005, 1.1, M(0xeeeeee, 0.2), 0, 0.55, 0.02, 4); tubG.add(str); tubG.rotation.z = -0.05; g.add(tubG);
    const arm = new THREE.Group(); arm.position.set(0.25, 0.65, 0.1); arm.add(cyl(0.05, 0.05, 0.35, fur, 0.13, -0.05, 0.05, 8).rotateZ(-1.2)); g.add(arm);
    for (const sx of [-1, 1]) g.add(sph(0.1, fur, sx * 0.14, 0.08, 0.06, 1, 0.8, 1.5, 8)); g.add(tube([new THREE.Vector3(0, 0.3, -0.3), new THREE.Vector3(0, 0.2, -0.6), new THREE.Vector3(0, 0.4, -0.8)], 0.025, fur));
    const notes = [noteSprite('♪', '#9be7ff'), noteSprite('♩', '#ffe27a')]; notes.forEach((n) => g.add(n));
    outline(g, 1.05);
    return setTick(g, (t, run) => { arm.rotation.z = Math.sin(t * 8) * 0.25; str.scale.x = 1 + Math.sin(t * 40) * 0.5; tubG.rotation.z = -0.05 + Math.sin(t * 4) * 0.03; head.rotation.z = Math.sin(t * 4) * 0.08; notes.forEach((n, i) => { const k = (t * 0.7 + i / 2) % 1; n.position.set(0.8 + Math.sin(k * 5) * 0.2, 1.1 + k * 1.2, 0.3); (n.material as THREE.SpriteMaterial).opacity = 1 - k; }); g.position.y = Math.abs(Math.sin(t * 9)) * 0.05 * run; });
  },
  quill() {
    const g = new THREE.Group(), skin = M(0xd8b48a, 1), spike = M(0x5a4030, 0.9), tip = M(0xe8d8b8, 0.9), jugM = M(0x4a6a9a, 0.4);
    g.add(sph(0.32, skin, 0, 0.4, 0, 1, 0.9, 1.2));
    for (let i = 0; i < 46; i++) { const a = (i * 2.399) % TAU, u = 0.2 + (i % 9) / 11, p = new THREE.Vector3(Math.sin(a) * 0.3 * (1 - u * 0.2), 0.45 + Math.cos(a * 0.7) * 0.18 + u * 0.1, -0.15 - u * 0.25 + Math.cos(a) * 0.1); const c = cone(0.04, 0.3, i % 3 ? spike : tip, p.x, p.y, p.z, 5); c.rotation.set(-1.2 - u * 0.4, 0, -p.x * 2); g.add(c); }
    const head = new THREE.Group(); head.position.set(0, 0.45, 0.32); g.add(head); head.add(sph(0.22, skin, 0, 0, 0, 0.9, 0.85, 1.1), cone(0.13, 0.3, skin, 0, -0.04, 0.26, 10).rotateX(Math.PI / 2), sph(0.045, M(0x1a1a1a, 0.3), 0, -0.04, 0.42, 1, 1, 1, 8), eyeBall(-0.1, 0.07, 0.15, 0.05), eyeBall(0.1, 0.07, 0.15, 0.05), sph(0.09, M(0xc89a6a), -0.14, 0.14, -0.02, 1, 1, 0.5, 8), sph(0.09, M(0xc89a6a), 0.14, 0.14, -0.02, 1, 1, 0.5, 8), cyl(0.2, 0.22, 0.05, M(0xd22b3a), 0, 0.2, 0, 14), cone(0.16, 0.26, M(0xd22b3a), 0, 0.34, 0, 12));
    const jug = new THREE.Group(); jug.position.set(0.3, 0.5, 0.35); jug.add(cyl(0.16, 0.2, 0.34, jugM, 0, 0, 0, 14), sph(0.17, jugM, 0, 0.2, 0, 1, 0.8, 1), cyl(0.05, 0.07, 0.15, jugM, 0, 0.36, 0, 10), tor(0.1, 0.02, M(0x20232e), 0.22, 0.05, 0, Math.PI), cyl(0.045, 0.045, 0.02, M(0x20232e), 0, 0.44, 0, 10)); g.add(jug);
    for (const sx of [-1, 1]) g.add(sph(0.1, skin, sx * 0.15, 0.06, 0.12, 1, 0.8, 1.5, 8)); const arm = cyl(0.045, 0.045, 0.3, skin, 0.18, 0.4, 0.3, 8); arm.rotation.z = -0.8; g.add(arm);
    const notes = [noteSprite('♫', '#ff9ab0')]; notes.forEach((n) => g.add(n));
    outline(g, 1.05);
    return setTick(g, (t, run) => { jug.rotation.z = Math.sin(t * 5) * 0.06; jug.position.y = 0.5 + Math.abs(Math.sin(t * 5)) * 0.02; head.rotation.y = Math.sin(t * 1.1) * 0.3; notes.forEach((n) => { const k = (t * 0.8) % 1; n.position.set(0.5, 1.0 + k, 0.5); (n.material as THREE.SpriteMaterial).opacity = 1 - k; }); g.position.y = Math.abs(Math.sin(t * 9)) * 0.04 * run; });
  },
  fenn() {
    const g = new THREE.Group(), green = M(0x4a9a3a, 0.5), light = M(0xcfe8a0, 0.6), vest = M(0x8a2a3a, 0.8);
    g.add(sph(0.38, green, 0, 0.42, 0, 1, 0.85, 1.05), sph(0.26, light, 0, 0.36, 0.12, 0.9, 0.8, 0.8), cyl(0.3, 0.34, 0.3, vest, 0, 0.5, 0, 14));
    for (let i = 0; i < 3; i++) g.add(sph(0.025, M(0xe0b040, 0.3), 0, 0.62 - i * 0.1, 0.34, 1, 1, 0.7, 6));
    const head = new THREE.Group(); head.position.set(0, 0.86, 0.14); g.add(head); head.add(sph(0.3, green, 0, 0, 0, 1.25, 0.8, 1));
    for (const sx of [-1, 1]) { head.add(sph(0.12, green, sx * 0.2, 0.2, 0.04, 1, 1, 1, 10), eyeBall(sx * 0.2, 0.22, 0.12, 0.09, 0x3a1a00)); head.children[head.children.length - 1].scale.set(1, 1, 1); head.add(sph(0.025, M(0x1a3a1a), sx * 0.05, 0.03, 0.3, 1, 1, 1, 6)); }
    const m2 = tor(0.2, 0.014, M(0x2a3a1a), 0, -0.05, 0.22, Math.PI); m2.rotation.z = Math.PI; head.add(m2); const sac = sph(0.12, light, 0, -0.18, 0.12, 1, 0.8, 0.8, 12); head.add(sac);
    const kazoo = cone(0.05, 0.22, M(0xcfd6e6, 0.2), 0, -0.04, 0.34, 8); kazoo.rotation.x = Math.PI / 2; head.add(kazoo);
    for (const sx of [-1, 1]) { g.add(sph(0.14, green, sx * 0.32, 0.1, 0.32, 1, 0.5, 1.6, 8), sph(0.16, green, sx * 0.36, 0.18, -0.2, 1, 1.2, 1.4, 8)); const arm = cyl(0.045, 0.045, 0.3, green, sx * 0.34, 0.45, 0.15, 8); arm.rotation.z = -sx * 0.6; g.add(arm); }
    for (let i = 0; i < 3; i++) g.add(sph(0.025, M(0x2a5a2a), -0.15 + i * 0.15, 0.7, -0.1 - Math.abs(i - 1) * 0.05, 1, 1, 1, 6));
    outline(g, 1.05);
    return setTick(g, (t, run) => { sac.scale.setScalar(0.8 + Math.abs(Math.sin(t * 6)) * 0.45); head.rotation.x = Math.sin(t * 6) * 0.04; g.scale.y = 1 + Math.sin(t * 2.4) * 0.03; g.position.y = Math.max(0, Math.sin(t * 7)) * 0.25 * run; });
  },
};

export const CAST: CastDef[] = [
  { id: 'glimmer', name: 'Glimmer the Lantern Fawn', line: 'My antlers glow when someone brave is nearby!', scale: 1.1, build: BUILDERS.glimmer },
  { id: 'maestro', name: 'Maestro Flurry', line: 'A snowman with a banjo never has a cold heart.', scale: 1, build: BUILDERS.maestro },
  { id: 'pip', name: 'Pip the Baker Elf', line: 'Toys are fine, but have you tried a gingerbread?', scale: 1.4, build: BUILDERS.pip },
  { id: 'nuggs', name: 'Captain Nuggs', line: 'Gold? No. But I did find a very nice icicle!', scale: 1.1, build: BUILDERS.nuggs },
  { id: 'moonwhisker', name: 'Moonwhisker, Queen of Lost Toys', line: 'Every toy belongs somewhere. Help me find them.', scale: 1.2, build: BUILDERS.moonwhisker },
  { id: 'yeti', name: 'Hoarfrost the Gentle Yeti', line: 'Big paws, soft heart. Hug?', scale: 1, build: BUILDERS.yeti },
  { id: 'tumble', name: 'Tumble the Patchwork Fox', line: 'I lost my stuffing but not my spirit!', scale: 1.5, build: BUILDERS.tumble },
  { id: 'squeak', name: 'Squeak the Wind-Up Mouse', line: 'Wind me up and watch me go!', scale: 1.8, build: BUILDERS.squeak },
  { id: 'bramble', name: 'Bramble the Rag Doll', line: 'My buttons never match, and I like it.', scale: 1.4, build: BUILDERS.bramble },
  { id: 'barnaby', name: 'Old Barnaby', line: 'Seen forty winters, mended thirty times.', scale: 1.2, build: BUILDERS.barnaby },
  { id: 'bolt', name: 'Bolt the Tin Robot', line: 'BEEP. Hello, friend. Happiness level: high.', scale: 1.2, build: BUILDERS.bolt },
  { id: 'wagon', name: 'Rattle the Square-Wheel Wagon', line: 'Bumpy? Maybe. Fun? Absolutely.', scale: 1.3, build: BUILDERS.wagon },
  { id: 'dotty', name: 'Dotty the Spotted Hippo', line: 'I counted my spots. Twenty-six!', scale: 1.1, build: BUILDERS.dotty },
  { id: 'jingle', name: 'Jingle in the Box', line: 'Surprise! It was me all along!', scale: 1.5, build: BUILDERS.jingle },
  { id: 'reed', name: 'Reed the Washtub Vole', line: 'Plink plonk! Join the riverbank band!', scale: 1.7, build: BUILDERS.reed },
  { id: 'quill', name: 'Quill the Jug Hedgehog', line: 'Hoo-hoo-hoo! It is all in the breath.', scale: 1.7, build: BUILDERS.quill },
  { id: 'fenn', name: 'Fenn the Kazoo Frog', line: 'Bzzzzzt! That was a high C. Probably.', scale: 1.8, build: BUILDERS.fenn },
];
export const CAST_BY_ID = new Map(CAST.map((c) => [c.id, c]));

function label(text: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = 'rgba(11,20,48,.85)'; g.fillRect(0, 0, 512, 64); g.strokeStyle = '#ffd36b'; g.lineWidth = 3; g.strokeRect(2, 2, 508, 60);
  g.fillStyle = '#fff'; g.font = 'bold 28px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 34);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false })); s.scale.set(5.2, 0.65, 1); s.renderOrder = 10; return s;
}

interface Npc { def: CastDef; g: THREE.Group; blob: THREE.Mesh; tag: THREE.Sprite; ring: THREE.Mesh; home: THREE.Vector3; tgt: THREE.Vector3; vel: THREE.Vector3; yaw: number; wander: number; fly: number; follow: boolean; met: boolean; phase: number; wait: number; fixedY?: number }

/** Lost-toys manager shared by every 3D mode. */
export class Cast {
  npcs: Npc[] = []; saved: Set<string>; session = 0; onMeet: ((def: CastDef) => void) | null = null; followers: Npc[] = [];
  constructor(public w: World) { this.saved = new Set(save.get<string[]>('w3:cast', [])); }
  /** Place a character. fly > 0 makes it hover that high and orbit (used by the sleigh mode). */
  place(id: string, x: number, z: number, opt: { wander?: number; fly?: number; y?: number } = {}) {
    const def = CAST_BY_ID.get(id); if (!def) return; const w = this.w, g = def.build(); g.scale.setScalar(def.scale * 1.35);
    const holder = new THREE.Group(); holder.add(g); const y = opt.y ?? (w.height(x, z) + (opt.fly ?? 0)); holder.position.set(x, y, z); w.scene.add(holder);
    const blob = blobShadow(2.4 * def.scale); if (!opt.fly) w.scene.add(blob);
    const tag = label(def.name); tag.position.set(x, y + 3.8 * def.scale * 0.6 + 1.4, z); tag.visible = false; w.scene.add(tag);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.5, 32), new THREE.MeshBasicMaterial({ color: 0xffd36b, side: THREE.DoubleSide, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.scale.setScalar(def.scale * 1.3); w.scene.add(ring);
    const met = this.saved.has(id); (ring.material as THREE.MeshBasicMaterial).color.setHex(met ? 0x7dff9a : 0xffd36b);
    this.npcs.push({ def, g: holder, blob, tag, ring, home: new THREE.Vector3(x, y, z), tgt: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), yaw: Math.random() * TAU, wander: opt.wander ?? 0, fly: opt.fly ?? 0, follow: false, met, phase: Math.random() * 10, wait: rnd(0, 3), fixedY: opt.y });
  }
  clear() { for (const n of this.npcs) this.w.scene.remove(n.g, n.blob, n.tag, n.ring); this.npcs = []; this.followers = []; this.session = 0; }
  total() { return CAST.length; }
  hud() { return `<div style="position:absolute;left:18px;bottom:${this.w.touch ? 150 : 160}px;font-size:14px;background:#0b1430aa;padding:4px 10px;border-left:3px solid #ffd36b">Lost toys ${this.saved.size}/${CAST.length}${this.session ? ` · +${this.session} today` : ''}</div>`; }
  update(dt: number, p: THREE.Vector3, v: THREE.Vector3, meetR = 4) {
    const w = this.w, t = w.time;
    this.followers.forEach((n, i) => {
      const back = new THREE.Vector3(Math.sin(w.camYaw + Math.PI) * 0, 0, 0); void back;
      const a = (i + 1) * 0.9 * (i % 2 ? 1 : -1), d = 2.2 + Math.floor(i / 2) * 1.6, sp = Math.hypot(v.x, v.z), hd = sp > 0.5 ? Math.atan2(v.x, v.z) : n.yaw;
      const tx = p.x - Math.sin(hd + a * 0.6) * d, tz = p.z - Math.cos(hd + a * 0.6) * d; n.tgt.set(tx, 0, tz);
    });
    for (const n of this.npcs) {
      const gp = n.g.position; n.phase += dt; let run = 0;
      if (n.follow) { const dx = n.tgt.x - gp.x, dz = n.tgt.z - gp.z, d = Math.hypot(dx, dz), sp = clamp(d * 3.2, 0, 13); if (d > 0.4) { n.vel.x += (dx / d * sp - n.vel.x) * Math.min(1, dt * 6); n.vel.z += (dz / d * sp - n.vel.z) * Math.min(1, dt * 6); } else { n.vel.x *= 0.8; n.vel.z *= 0.8; } gp.x += n.vel.x * dt; gp.z += n.vel.z * dt; run = clamp(Math.hypot(n.vel.x, n.vel.z) / 6, 0, 1); if (d > 40) { gp.x = n.tgt.x; gp.z = n.tgt.z; } if (run > 0.1) n.yaw = Math.atan2(n.vel.x, n.vel.z); else n.yaw += (Math.atan2(p.x - gp.x, p.z - gp.z) - n.yaw) * Math.min(1, dt * 4); }
      else if (n.fly) { const a = n.phase * 0.35 + n.home.x, r = 26; gp.x = n.home.x + Math.cos(a) * r; gp.z = n.home.z + Math.sin(a) * r; gp.y = n.home.y + Math.sin(n.phase * 1.1) * 4; n.yaw = Math.atan2(-Math.sin(a), Math.cos(a)); run = 0.5; }
      else if (n.wander > 0) {
        n.wait -= dt; const dx = n.tgt.x - gp.x, dz = n.tgt.z - gp.z, d = Math.hypot(dx, dz);
        if (d < 0.5 && n.wait <= 0) { const a = rnd(0, TAU), r = rnd(2, n.wander); n.tgt.set(n.home.x + Math.cos(a) * r, 0, n.home.z + Math.sin(a) * r); n.wait = rnd(2, 6); }
        if (d > 0.5) { const sp = 2.2; gp.x += (dx / d) * sp * dt; gp.z += (dz / d) * sp * dt; n.yaw += (Math.atan2(dx, dz) - n.yaw + Math.PI * 4) % TAU - Math.PI > 0 ? 0 : 0; let da = Math.atan2(dx, dz) - n.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); n.yaw += da * Math.min(1, dt * 5); run = 0.6; }
      } else { let da = Math.atan2(p.x - gp.x, p.z - gp.z) - n.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.hypot(p.x - gp.x, p.z - gp.z) < 18) n.yaw += da * Math.min(1, dt * 2.5); }
      if (!n.fly) { gp.y = n.fixedY ?? w.height(gp.x, gp.z); if (n.fixedY === undefined) placeBlob(n.blob, w, gp.x, gp.z, 0.07, 1); else n.blob.position.set(gp.x, gp.y + 0.07, gp.z); }
      n.g.rotation.y = n.yaw; const tick = n.g.children[0].userData.tick as Tick | undefined; tick?.(n.phase + t * 0, run);
      n.ring.position.set(gp.x, (n.fly ? gp.y : gp.y) + (n.fly ? -2 : 0.12), gp.z); n.ring.visible = !n.met; n.ring.rotation.z += dt; (n.ring.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.3 * Math.sin(t * 3 + n.phase);
      const d = Math.hypot(p.x - gp.x, p.z - gp.z), near = d < 26; n.tag.visible = near; if (near) n.tag.position.set(gp.x, gp.y + n.def.scale * 2.6 + 1.2, gp.z);
      if (!n.met && d < meetR * (n.fly ? 4 : 1) * Math.max(1, n.def.scale * 0.7) && Math.abs(p.y - gp.y) < (n.fly ? 18 : 5)) this.meet(n);
    }
  }
  meet(n: Npc) {
    const w = this.w; n.met = true; this.saved.add(n.def.id); this.session++; save.set('w3:cast', [...this.saved]);
    w.sfx('win'); w.burst(n.g.position.clone().setY(n.g.position.y + 1.5), 0xffd36b, 40, 9, 5); w.burst(n.g.position.clone().setY(n.g.position.y + 1.5), 0xffffff, 20, 6, 4);
    w.toast(`${n.def.name}: “${n.def.line}”  (${this.saved.size}/${CAST.length})`, 4200); (n.ring.material as THREE.MeshBasicMaterial).color.setHex(0x7dff9a);
    if (!n.fly && n.fixedY === undefined && this.followers.length < 5) { n.follow = true; this.followers.push(n); }
    this.onMeet?.(n.def);
  }
}
