import * as THREE from 'three';
import type { Engine } from '../engine/engine';
import { saveSettings, save } from '../engine/save';
import { isCoarse, isMobile } from '../engine/device';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export type GfxLevel = 'potato' | 'low' | 'medium' | 'high' | 'ultra' | 'super';
export const GFX_LEVELS: GfxLevel[] = ['potato', 'low', 'medium', 'high', 'ultra', 'super'];
export interface GfxCfg { label: string; pr: number; aa: boolean; shadow: number; seg: number; trees: number; props: number; snow: number; bloom: boolean; tiers: number; radial: number; detail: number; glints: number; far: number }
/** ultra is roughly 10x the terrain vertices and ground clutter of the original map; super goes further. */
export const GFX: Record<GfxLevel, GfxCfg> = {
  potato: { label: 'Potato', pr: 0.55, aa: false, shadow: 0, seg: 0.3, trees: 0.25, props: 0, snow: 120, bloom: false, tiers: 2, radial: 5, detail: 0, glints: 0, far: 450 },
  low: { label: 'Low', pr: 0.8, aa: false, shadow: 0, seg: 0.5, trees: 0.45, props: 0.15, snow: 350, bloom: false, tiers: 2, radial: 6, detail: 0.2, glints: 0, far: 700 },
  medium: { label: 'Medium', pr: 1, aa: true, shadow: 1024, seg: 0.9, trees: 0.8, props: 0.5, snow: 800, bloom: false, tiers: 3, radial: 8, detail: 0.5, glints: 300, far: 1000 },
  high: { label: 'High', pr: 1.25, aa: true, shadow: 2048, seg: 1.8, trees: 1.5, props: 1.5, snow: 1400, bloom: false, tiers: 3, radial: 8, detail: 0.8, glints: 1500, far: 1500 },
  ultra: { label: 'Ultra', pr: 1.75, aa: true, shadow: 2048, seg: 3.2, trees: 2.6, props: 4, snow: 2600, bloom: true, tiers: 4, radial: 10, detail: 1, glints: 6000, far: 2200 },
  super: { label: 'Supercomputer', pr: 2, aa: true, shadow: 4096, seg: 5, trees: 4, props: 8, snow: 5000, bloom: true, tiers: 5, radial: 12, detail: 1.3, glints: 16000, far: 2500 },
};


export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export function hash2(x: number, z: number) { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, z: number) { let s = 0, a = 0.5; for (let i = 0; i < 4; i++) { s += a * vnoise(x, z); x *= 2.03; z *= 2.03; a *= 0.5; } return s; }

export interface WorldOpts {
  size: number; seg: number; amp: number; flat: number; freq?: number; seed?: number; trees?: number; villages?: number; treeClear?: number;
  cursor?: boolean; fog?: number; carve?: (x: number, z: number, h: number) => number; tint?: (x: number, z: number, c: THREE.Color) => void;
  noTreeAt?: (x: number, z: number) => boolean;
}
export interface Mode3D {
  id: string; title: string; opts: WorldOpts; help: string[]; mobileHelp?: string[]; touch?: { label: string; code: string }[];
  init(w: World): void; update(dt: number): void; dispose?(): void;
}
export interface Obstacle { x: number; z: number; r: number; h: number }

let dotTex: THREE.CanvasTexture | null = null;
export function dotTexture() {
  if (dotTex) return dotTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); dotTex = new THREE.CanvasTexture(c); return dotTex;
}

let bumpTex: THREE.CanvasTexture | null = null;
function snowBump() {
  if (bumpTex) return bumpTex; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!, d = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const v = 0.5 * vnoise(x / 6, y / 6) + 0.3 * vnoise(x / 2.5, y / 2.5) + 0.2 * hash2(x, y), k = Math.floor(v * 255), i = (y * 256 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = k; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); bumpTex = new THREE.CanvasTexture(c); bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping; bumpTex.anisotropy = 8; return bumpTex;
}

const M = {
  snow: new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 0.85, emissive: 0x2a3d70, emissiveIntensity: 0.55 }),
  coal: new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 0.6 }),
  carrot: new THREE.MeshStandardMaterial({ color: 0xff8a2a, roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 }),
};
export const mat = (color: number, emissive = 0, rough = 0.7) => new THREE.MeshStandardMaterial({ color, roughness: rough, emissive, emissiveIntensity: emissive ? 0.9 : 0 });

let blobTex: THREE.CanvasTexture | null = null;
/** Soft dark contact shadow that keeps characters from dissolving into the white snow. Place it on the ground each frame with placeBlob. */
export function blobShadow(size = 2.4, opacity = 0.55) {
  if (!blobTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(10,18,46,.95)'); gr.addColorStop(0.55, 'rgba(10,18,46,.55)'); gr.addColorStop(1, 'rgba(10,18,46,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); blobTex = new THREE.CanvasTexture(c); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(size); m.renderOrder = 1; m.userData.size = size; return m;
}
export function placeBlob(blob: THREE.Mesh, w: World, x: number, z: number, lift = 0.07, k = 1) {
  const y = w.height(x, z); blob.position.set(x, y + lift, z); blob.scale.setScalar(blob.userData.size * k);
  const dx = w.height(x + 1, z) - w.height(x - 1, z), dz = w.height(x, z + 1) - w.height(x, z - 1); blob.rotation.set(-Math.PI / 2 + Math.atan(dz / 2), 0, -Math.atan(dx / 2), 'XYZ');
}
const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1b2a5c, side: THREE.BackSide });
/** Adds an inverted-hull outline to every sphere in a group so white bodies stay readable against snow. */
export function outline(g: THREE.Object3D, grow = 1.07) {
  const add: THREE.Mesh[] = [];
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry instanceof THREE.SphereGeometry && !m.userData.noOutline) add.push(m); });
  for (const m of add) { const h = new THREE.Mesh(m.geometry, outlineMat); h.scale.setScalar(grow); h.userData.noOutline = true; m.add(h); }
}

export function makeSnowman(o: { hat?: 'top' | 'santa' | 'beanie' | 'none'; scarf?: number; scale?: number; hatColor?: number; tint?: number } = {}) {
  const g = new THREE.Group(), s = o.scale ?? 1;
  const sm = o.tint ? new THREE.MeshStandardMaterial({ color: o.tint, roughness: 0.85 }) : M.snow;
  const ball = (r: number, y: number) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), sm); m.position.y = y; m.castShadow = true; g.add(m); return m; };
  ball(0.7, 0.7); ball(0.52, 1.65); const head = ball(0.38, 2.4); g.userData.head = head;
  const eye = (x: number) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), M.coal); e.position.set(x, 2.46, 0.34); g.add(e); };
  eye(-0.13); eye(0.13);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.34, 8), M.carrot); nose.rotation.x = Math.PI / 2; nose.position.set(0, 2.38, 0.5); g.add(nose);
  for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), M.coal); b.position.set(0, 1.9 - i * 0.28, 0.48 - i * 0.02); g.add(b); }
  for (const sx of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.9, 6), M.wood); a.position.set(sx * 0.7, 1.8, 0); a.rotation.z = sx * -1.0; g.add(a); g.userData[sx < 0 ? 'armL' : 'armR'] = a; }
  if (o.scarf !== undefined) { const sc = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.09, 8, 20), mat(o.scarf)); sc.rotation.x = Math.PI / 2; sc.position.y = 2.06; g.add(sc); const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.05), mat(o.scarf)); tail.position.set(0.2, 1.85, 0.3); tail.rotation.z = 0.15; g.add(tail); }
  const hc = o.hatColor ?? 0x20232e;
  if (o.hat === 'top') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 16), mat(hc)); b.position.y = 2.72; const t = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.4, 16), mat(hc)); t.position.y = 2.95; g.add(b, t); }
  else if (o.hat === 'santa') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.7, 14), mat(0xd22b3a)); c.position.set(0, 2.98, -0.04); c.rotation.x = -0.15; const r = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 8, 18), M.snow); r.rotation.x = Math.PI / 2; r.position.y = 2.7; const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), M.snow); p.position.set(0, 3.3, -0.14); g.add(c, r, p); }
  else if (o.hat === 'beanie') { const c = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10, 0, TAU, 0, Math.PI / 2), mat(0x2aa68f)); c.position.y = 2.62; g.add(c); }
  outline(g); g.scale.setScalar(s); return g;
}

let clayTex: THREE.CanvasTexture | null = null;
/** Plasticine surface: soft pits plus thumb-print ridges, used as colour and bump. */
function clayTexture() {
  if (clayTex) return clayTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#f4f0ec'; g.fillRect(0, 0, 256, 256);
  let seed = 11; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i++) { const x = r() * 256, y = r() * 256, rx = 10 + r() * 22, ry = rx * (0.6 + r() * 0.3), rot = r() * 3; for (let k = 0; k < 4; k++) { g.strokeStyle = `rgba(150,130,120,${0.07 + r() * 0.06})`; g.lineWidth = 1.4; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g.beginPath(); g.ellipse(x + ox, y + oy, rx * (1 - k * 0.2), ry * (1 - k * 0.2), rot, 0.4, 5.6); g.stroke(); } } }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,100,90,${0.05 + r() * 0.1})`; g.beginPath(); g.arc(r() * 256, r() * 256, 0.6 + r() * 1.4, 0, TAU); g.fill(); }
  clayTex = new THREE.CanvasTexture(c); clayTex.wrapS = clayTex.wrapT = THREE.RepeatWrapping; clayTex.colorSpace = THREE.SRGBColorSpace; return clayTex;
}
let paintTex: THREE.CanvasTexture | null = null;
/** Soft hand-painted brush strokes with a felt-like weave, tiled; multiplies the base colour. */
function paintTexture() {
  if (paintTex) return paintTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 256, 256);
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 520; i++) { const x = r() * 256, y = r() * 256, a = r() * Math.PI, l = 16 + r() * 34, w = 3 + r() * 6, v = 214 + Math.floor(r() * 42); g.strokeStyle = `rgba(${v},${v},${v},${0.18 + r() * 0.25})`; g.lineWidth = w; g.lineCap = 'round'; for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
  const d = g.getImageData(0, 0, 256, 256); for (let i = 0; i < d.data.length; i += 4) { const n = (((i >> 2) % 3) - 1) * 3 + (((i >> 2) >> 8) % 2 ? 2 : -2); d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
  paintTex = new THREE.CanvasTexture(c); paintTex.wrapS = paintTex.wrapT = THREE.RepeatWrapping; paintTex.colorSpace = THREE.SRGBColorSpace; return paintTex;
}
export class World {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  root: HTMLDivElement; hud: HTMLDivElement; overlay: HTMLDivElement; toastEl: HTMLDivElement;
  keys = new Set<string>(); pressed = new Set<string>(); mouse = [false, false, false]; mouseClick = [false, false, false]; mx = 0; my = 0; ndc = new THREE.Vector2();
  lookX = 0; lookY = 0; wheel = 0; locked = false; running = false; ended = false; stick = { x: 0, z: 0 }; touchBtn = new Set<string>();
  camYaw = 0; camPitch = 0.35; camDist = 7; time = 0; fps = 60; frameMs = 0; fpsAcc = 0; fpsN = 0;
  terrain!: THREE.Mesh; trees: Obstacle[] = []; obstacles: Obstacle[] = []; grid = new Map<string, Obstacle[]>();
  sun!: THREE.DirectionalLight; dome!: THREE.Mesh; aurora!: THREE.Mesh; snowPts!: THREE.Points; snowPos!: Float32Array;
  parts!: THREE.Points; partData: { v: THREE.Vector3; life: number; max: number }[] = []; partPos!: Float32Array; partCol!: Float32Array;
  groundFn: ((x: number, z: number, y: number) => number | null) | null = null;
  raf = 0; last = 0; auroraMat!: THREE.ShaderMaterial; lights: THREE.Points | null = null; touch = false; testMode = false;
  mobile = false; basePR = 1; prScale = 1; hudAt = 0; slowT = 0; fastT = 0; tickers: ((dt: number) => void)[] = []; onExit: () => void; gl: GfxLevel; gfx: GfxCfg; composer: EffectComposer | null = null; restart: (() => void) | null = null; lowT = 0; warned = false;
  constructor(public e: Engine, public mode: Mode3D, onExit: () => void) {
    this.touch = isCoarse; this.mobile = isMobile; this.onExit = onExit; this.gl = (GFX_LEVELS.includes(e.settings.gfx) ? e.settings.gfx : 'medium'); this.gfx = GFX[this.gl];
    this.root = document.createElement('div'); this.root.id = 'w3d';
    this.root.style.cssText = 'position:fixed;inset:0;z-index:10;background:#0b1430;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",system-ui,sans-serif;color:#fff;user-select:none;-webkit-user-select:none;touch-action:none';
    document.body.appendChild(this.root);
    this.renderer = new THREE.WebGLRenderer({ antialias: this.gfx.aa, powerPreference: 'high-performance' });
    this.basePR = this.mobile ? Math.min(window.devicePixelRatio, this.gfx.pr + 0.5, 2.5) : Math.min(window.devicePixelRatio * (this.gfx.pr > 1 ? 1 : this.gfx.pr), this.gfx.pr); this.renderer.setPixelRatio(this.basePR);
    this.renderer.shadowMap.enabled = this.gfx.shadow > 0; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = this.gfx.bloom ? 0.95 : 1.25;
    this.renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; this.root.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(65, 1, 0.1, this.gfx.far);
    if (this.gfx.bloom) { this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene, this.camera)); this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.7, 0.82)); this.composer.addPass(new OutputPass()); }
    const st = document.createElement('style'); st.textContent = '.w3hud>div:not(.x){background:rgba(32,34,48,.58);border:1px solid rgba(255,255,255,.14);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);padding:6px 10px;box-shadow:0 4px 16px rgba(0,0,0,.3)}.w3hud>div[style*="border-left"]{border-left:3px solid #ffd36b}'; this.root.appendChild(st); st.textContent += '@keyframes w3in{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}@keyframes w3pulse{0%,100%{box-shadow:0 0 0 0 rgba(255,211,107,.0)}50%{box-shadow:0 0 0 4px rgba(255,211,107,.7)}}@keyframes w3fade{from{opacity:0}to{opacity:1}}.w3hud{font-variant-numeric:tabular-nums}button{outline:none;transition:filter .12s,transform .08s}button:active{filter:brightness(1.25);transform:scale(.98)}button:hover{filter:brightness(1.12)}';
    this.hud = document.createElement('div'); this.hud.className = 'w3hud'; this.hud.style.cssText = this.touch ? 'position:absolute;left:env(safe-area-inset-left);top:env(safe-area-inset-top);width:calc((100% - env(safe-area-inset-left) - env(safe-area-inset-right)) / 0.78);height:calc((100% - env(safe-area-inset-top) - env(safe-area-inset-bottom)) / 0.78);transform:scale(0.78);transform-origin:0 0;pointer-events:none;font-size:18px;text-shadow:0 2px 4px #000a' : 'position:absolute;inset:0;pointer-events:none;font-size:18px;text-shadow:0 2px 4px #000a';
    this.toastEl = document.createElement('div'); this.toastEl.style.cssText = 'position:absolute;left:50%;top:16%;transform:translateX(-50%);max-width:86%;font-size:' + (this.touch ? 14 : 17) + 'px;font-weight:600;opacity:0;transition:opacity .3s;text-align:center;padding:10px 18px;background:rgba(32,34,48,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border:1px solid rgba(255,255,255,.18);box-shadow:0 8px 28px rgba(0,0,0,.45);pointer-events:none';
    this.overlay = document.createElement('div'); this.overlay.style.cssText = 'z-index:7;overflow:auto;position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,.42);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);text-align:center;gap:10px;padding:20px';
    this.root.append(this.hud, this.toastEl, this.overlay);
    const menu = document.createElement('button'); menu.textContent = this.touch ? '☰' : '☰ Menu'; menu.style.cssText = 'position:absolute;right:calc(12px + env(safe-area-inset-right));top:calc(10px + env(safe-area-inset-top));z-index:6;padding:' + (this.touch ? '6px 12px' : '8px 14px') + ';font-size:' + (this.touch ? 18 : 15) + 'px;-webkit-tap-highlight-color:transparent;border-radius:0;border:1px solid rgba(255,255,255,.2);background:rgba(32,34,48,.7);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);font-weight:600;color:#fff;cursor:pointer'; menu.onclick = (ev) => { ev.stopPropagation(); this.pause(); };
    this.root.appendChild(menu);
    this.buildSky(); this.build(); this.bindInput();
    this.resize(); window.addEventListener('resize', this.resize); window.addEventListener('orientationchange', this.resize); window.visualViewport?.addEventListener('resize', this.resize);
    mode.init(this); this.cozy(); this.showOverlay(true);
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  // ---------- input ----------
  bindInput() {
    const cv = this.renderer.domElement;
    this.kd = (ev: KeyboardEvent) => { if (!ev.repeat) this.pressed.add(ev.code); this.keys.add(ev.code); if (this.running && /^(Space|Arrow|Tab)/.test(ev.code)) ev.preventDefault(); if (ev.code === 'Escape' && this.running && !this.locked) this.pause(); };
    this.ku = (ev: KeyboardEvent) => { this.keys.delete(ev.code); };
    this.md = (ev: MouseEvent) => { if (!this.running) return; this.mouse[ev.button] = true; this.mouseClick[ev.button] = true; if (!this.mode.opts.cursor && !this.locked && !this.touch) this.lock(); };
    this.mu = (ev: MouseEvent) => { this.mouse[ev.button] = false; };
    this.mm = (ev: MouseEvent) => {
      const r = cv.getBoundingClientRect(); this.mx = ev.clientX - r.left; this.my = ev.clientY - r.top; this.ndc.set((this.mx / r.width) * 2 - 1, -(this.my / r.height) * 2 + 1);
      if (!this.running) return;
      if (this.locked || (this.mode.opts.cursor && (this.mouse[2] || this.mouse[1]))) { this.lookX += ev.movementX; this.lookY += ev.movementY; }
    };
    this.wh = (ev: WheelEvent) => { this.wheel += ev.deltaY; };
    this.pl = () => { this.locked = document.pointerLockElement === cv; if (!this.locked && this.running && !this.ended && !this.mode.opts.cursor && !this.testMode) this.pause(); };
    this.cm = (ev: Event) => ev.preventDefault();
    window.addEventListener('keydown', this.kd); window.addEventListener('keyup', this.ku); this.root.addEventListener('mousedown', this.md); window.addEventListener('mouseup', this.mu);
    window.addEventListener('mousemove', this.mm); this.root.addEventListener('wheel', this.wh, { passive: true }); document.addEventListener('pointerlockchange', this.pl); this.root.addEventListener('contextmenu', this.cm);
    this.bindTouch();
  }
  kd!: (e: KeyboardEvent) => void; ku!: (e: KeyboardEvent) => void; md!: (e: MouseEvent) => void; mu!: (e: MouseEvent) => void; mm!: (e: MouseEvent) => void; wh!: (e: WheelEvent) => void; pl!: () => void; cm!: (e: Event) => void;
  bindTouch() {
    if (!this.touch) return; const r = this.root, cursor = !!this.mode.opts.cursor;
    const mk = (css: string) => { const d = document.createElement('div'); d.style.cssText = css; return d; };
    if (cursor) { this.bindGestures(); } else {
      let sid = -1, sx = 0, sy = 0, lid = -1, lx = 0, ly = 0;
      const stickEl = mk('position:absolute;left:0;bottom:0;width:42%;height:70%;z-index:2'), lookEl = mk('position:absolute;right:0;top:0;width:58%;height:100%;z-index:1');
      const base = mk('position:absolute;width:110px;height:110px;margin:-55px;border-radius:0;border:2px solid rgba(255,255,255,.4);background:rgba(255,255,255,.12);display:none;pointer-events:none;z-index:3'), knob = mk('position:absolute;width:54px;height:54px;margin:-27px;border-radius:0;background:rgba(255,255,255,.5);display:none;pointer-events:none;z-index:3');
      r.append(lookEl, stickEl, base, knob);
      const rect = () => r.getBoundingClientRect();
      stickEl.addEventListener('touchstart', (ev) => { const t = ev.changedTouches[0]; sid = t.identifier; sx = t.clientX; sy = t.clientY; const q = rect(); base.style.cssText += `;display:block;left:${sx - q.left}px;top:${sy - q.top}px`; knob.style.cssText += `;display:block;left:${sx - q.left}px;top:${sy - q.top}px`; ev.preventDefault(); }, { passive: false });
      stickEl.addEventListener('touchmove', (ev) => { for (const t of Array.from(ev.changedTouches)) if (t.identifier === sid) { const dx = clamp((t.clientX - sx) / 48, -1, 1), dz = clamp((t.clientY - sy) / 48, -1, 1); this.stick.x = Math.abs(dx) < 0.12 ? 0 : dx; this.stick.z = Math.abs(dz) < 0.12 ? 0 : dz; const q = rect(); knob.style.left = `${sx - q.left + dx * 40}px`; knob.style.top = `${sy - q.top + dz * 40}px`; } ev.preventDefault(); }, { passive: false });
      const endStick = (ev: TouchEvent) => { for (const t of Array.from(ev.changedTouches)) if (t.identifier === sid) { sid = -1; this.stick.x = this.stick.z = 0; base.style.display = knob.style.display = 'none'; } };
      stickEl.addEventListener('touchend', endStick); stickEl.addEventListener('touchcancel', endStick);
      lookEl.addEventListener('touchstart', (ev) => { const t = ev.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; ev.preventDefault(); }, { passive: false });
      lookEl.addEventListener('touchmove', (ev) => { for (const t of Array.from(ev.changedTouches)) if (t.identifier === lid) { this.lookX += (t.clientX - lx) * 1.5; this.lookY += (t.clientY - ly) * 1.5; lx = t.clientX; ly = t.clientY; } ev.preventDefault(); }, { passive: false });
      const endLook = (ev: TouchEvent) => { for (const t of Array.from(ev.changedTouches)) if (t.identifier === lid) lid = -1; }; lookEl.addEventListener('touchend', endLook); lookEl.addEventListener('touchcancel', endLook);
    }
    const slots = [[24, 34, 82], [118, 26, 68], [24, 128, 68], [110, 112, 68]];
    (this.mode.touch ?? (cursor ? [] : [{ label: 'JUMP', code: 'Space' }, { label: 'FIRE', code: 'Mouse0' }, { label: 'ACT', code: 'KeyE' }])).forEach((bt, i) => {
      const [rt, bm, sz] = slots[i]; const b = mk(`position:absolute;right:calc(${rt}px + env(safe-area-inset-right));bottom:calc(${bm}px + env(safe-area-inset-bottom));width:${sz}px;height:${sz}px;border-radius:0;background:rgba(32,34,48,.55);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.4);box-shadow:0 4px 14px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${i === 0 ? 15 : 12}px;z-index:4;-webkit-tap-highlight-color:transparent`); b.textContent = bt.label;
      const on = (ev: Event) => { navigator.vibrate?.(6); this.keys.add(bt.code); this.pressed.add(bt.code); if (bt.code === 'Mouse0') { this.mouse[0] = true; this.mouseClick[0] = true; } b.style.background = 'rgba(10,132,255,.85)'; ev.preventDefault(); ev.stopPropagation(); };
      const off = () => { this.keys.delete(bt.code); if (bt.code === 'Mouse0') this.mouse[0] = false; b.style.background = 'rgba(32,34,48,.55)'; };
      b.addEventListener('touchstart', on, { passive: false }); b.addEventListener('touchend', off); b.addEventListener('touchcancel', off); r.appendChild(b);
    });
  }
  /** One finger drags the map, a tap clicks, two fingers pinch to zoom and twist to rotate (used by cursor-mode games). */
  bindGestures() {
    const cv = this.renderer.domElement; let t0 = 0, sx = 0, sy = 0, lx = 0, ly = 0, moved = false, pd = 0, pa = 0, two = false;
    const setNdc = (x: number, y: number) => { const q = cv.getBoundingClientRect(); this.mx = x - q.left; this.my = y - q.top; this.ndc.set((this.mx / q.width) * 2 - 1, -(this.my / q.height) * 2 + 1); };
    const info = (ev: TouchEvent) => { const a = ev.touches[0], b = ev.touches[1]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), a: Math.atan2(b.clientY - a.clientY, b.clientX - a.clientX) }; };
    cv.addEventListener('touchstart', (ev) => { ev.preventDefault(); if (ev.touches.length === 1) { const t = ev.touches[0]; t0 = performance.now(); sx = lx = t.clientX; sy = ly = t.clientY; moved = false; two = false; setNdc(sx, sy); } else if (ev.touches.length === 2) { two = true; const i = info(ev); pd = i.d; pa = i.a; } }, { passive: false });
    cv.addEventListener('touchmove', (ev) => { ev.preventDefault(); if (ev.touches.length >= 2) { const i = info(ev); this.wheel += (pd - i.d) * 1.1; let da = i.a - pa; da = Math.atan2(Math.sin(da), Math.cos(da)); this.lookX -= da * 220; pd = i.d; pa = i.a; two = true; return; } const t = ev.touches[0]; if (two) return; if (Math.hypot(t.clientX - sx, t.clientY - sy) > 10) moved = true; if (moved) { this.pan.x += t.clientX - lx; this.pan.y += t.clientY - ly; } lx = t.clientX; ly = t.clientY; setNdc(t.clientX, t.clientY); }, { passive: false });
    cv.addEventListener('touchend', (ev) => { ev.preventDefault(); if (ev.touches.length === 0 && !moved && !two && performance.now() - t0 < 450) { this.mouseClick[0] = true; } if (ev.touches.length === 0) two = false; }, { passive: false });
  }
  pan = { x: 0, y: 0 };
  lock() { try { const p: unknown = this.renderer.domElement.requestPointerLock(); if (p && typeof (p as Promise<void>).catch === 'function') (p as Promise<void>).catch(() => undefined); } catch { /* ignore */ } }
  down(c: string) { return this.keys.has(c); }
  hit(c: string) { return this.pressed.has(c); }
  click(b = 0) { return this.mouseClick[b]; }
  axis() {
    let x = (this.down('KeyD') ? 1 : 0) - (this.down('KeyA') ? 1 : 0) + this.stick.x, z = (this.down('KeyS') ? 1 : 0) - (this.down('KeyW') ? 1 : 0) + this.stick.z;
    const l = Math.hypot(x, z); if (l > 1) { x /= l; z /= l; } return { x, z };
  }
  // ---------- overlay ----------
  showOverlay(first: boolean, title?: string, lines?: string[], btns?: { label: string; fn: () => void }[]) {
    const o = this.overlay; o.innerHTML = ''; o.style.display = 'flex'; o.style.animation = 'w3fade .18s ease-out'; this.running = false;
    const sheet = document.createElement('div'); sheet.style.cssText = `animation:w3in .18s ease-out;width:min(${this.touch ? 440 : 560}px,92vw);max-height:94%;overflow:auto;background:rgba(32,34,48,.88);border:1px solid rgba(255,255,255,.18);box-shadow:0 24px 60px rgba(0,0,0,.55);padding:${this.touch ? '14px 16px' : '22px 26px'};display:flex;flex-direction:column;gap:${this.touch ? 8 : 12}px;text-align:center`; o.appendChild(sheet);
    const h = document.createElement('div'); h.style.cssText = `font-size:${this.touch ? 22 : 30}px;font-weight:700;letter-spacing:-.3px`; h.textContent = title ?? (first ? this.mode.title + ' 3D' : 'Paused'); sheet.appendChild(h);
    const p = document.createElement('div'); p.style.cssText = `line-height:1.45;font-size:${this.touch ? 13 : 15}px;color:rgba(235,235,245,.7);text-align:left;background:rgba(118,118,128,.2);padding:${this.touch ? '8px 12px' : '12px 16px'}`; p.innerHTML = (lines ?? (this.touch && this.mode.mobileHelp ? this.mode.mobileHelp : this.mode.help)).join('<br>'); sheet.appendChild(p);
    const mk = (label: string, fn: () => void, primary = false) => { const b = document.createElement('button'); b.textContent = label; b.style.cssText = `padding:${this.touch ? '11px 16px' : '14px 20px'};font-size:${this.touch ? 16 : 18}px;-webkit-tap-highlight-color:transparent;font-weight:600;border-radius:0;border:1px solid rgba(255,255,255,.14);cursor:pointer;background:${primary ? '#0a84ff' : 'rgba(118,118,128,.36)'};color:#fff;width:100%`; b.onclick = (ev) => { ev.stopPropagation(); navigator.vibrate?.(8); fn(); }; sheet.appendChild(b); return b; };
    const list = btns ?? [{ label: first ? 'Play' : 'Resume', fn: () => this.resume() }, { label: `Graphics: ${this.gfx.label}  ›`, fn: () => { const i = GFX_LEVELS.indexOf(this.gl); this.e.settings.gfx = GFX_LEVELS[(i + 1) % GFX_LEVELS.length]; saveSettings(this.e.settings); this.restart?.(); } }, { label: 'Exit to menu', fn: () => this.exit() }];
    list.forEach((b, i) => mk(b.label, b.fn, i === 0)); this.e.audio.sfx('click');
  }
  resume() { this.overlay.style.display = 'none'; this.running = true; this.e.audio.ctx?.resume?.(); if (!this.mode.opts.cursor && !this.touch) this.lock(); this.last = performance.now(); }
  pause() { if (!this.running || this.ended) return; if (document.pointerLockElement) document.exitPointerLock(); this.showOverlay(false); }
  end(title: string, lines: string[], again: () => void) { this.ended = true; if (document.pointerLockElement) document.exitPointerLock(); this.showOverlay(false, title, lines, [{ label: 'Play again', fn: again }, { label: 'Exit to menu', fn: () => this.exit() }]); }
  toast(msg: string, ms = 1800) { this.toastEl.textContent = msg; this.toastEl.style.opacity = '1'; this.toastEl.style.top = '16%'; clearTimeout((this as unknown as { tt: number }).tt); (this as unknown as { tt: number }).tt = window.setTimeout(() => { this.toastEl.style.opacity = '0'; }, ms); }
  sfx(n: string, p = 1) { this.e.audio.sfx(n, p); }
  setHud(html: string) { if (html === this.lastHud) return; const t = performance.now(); if (this.touch && t - this.hudAt < 140) return; this.hudAt = t; this.hud.innerHTML = html; this.lastHud = html; }
  lastHud = '';
  bar(label: string, v: number, max: number, color: string) { return `<div style="margin:3px 0"><span style="display:inline-block;width:64px">${label}</span><span style="display:inline-block;width:150px;height:12px;background:#0009;border:1px solid rgba(255,255,255,.22);box-sizing:border-box;vertical-align:middle;overflow:hidden"><span style="display:block;height:100%;width:${clamp(v / max, 0, 1) * 100}%;background:${color}"></span></span></div>`; }
  crosshair() { return '<div class="x" style="position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px;border:2px solid #fff9;border-radius:0"></div>'; }
  exit() { this.dispose(); this.onExit(); }
  // ---------- world ----------
  height(x: number, z: number) {
    const o = this.mode.opts, r = Math.hypot(x, z), b = smooth(o.flat, o.flat + o.size * 0.18, r), s = (o.seed ?? 0) * 37.1;
    let h = vnoise(x * 0.18 + s, z * 0.18) * 0.28 + (fbm(x * (o.freq ?? 0.011) + s, z * (o.freq ?? 0.011) + s) - 0.42) * o.amp * b;
    const dm = this.gfx.detail; if (dm > 0) h += (vnoise(x * 0.9 + s, z * 0.9) - 0.5) * 0.22 * dm + (vnoise(x * 2.7, z * 2.7 + s) - 0.5) * 0.08 * dm + Math.abs(Math.sin(x * 0.35 + vnoise(x * 0.1, z * 0.1) * 6)) * 0.05 * dm;
    for (const pd of this.ponds) { const d = Math.hypot(x - pd.x, z - pd.z); if (d < pd.r * 1.25) h = lerp(h, pd.y, smooth(pd.r * 1.25, pd.r * 0.7, d)); }
    if (o.carve) h = o.carve(x, z, h); return h;
  }
  ponds: { x: number; z: number; r: number; y: number }[] = [];
  groundAt(x: number, z: number, y: number) { let h = this.height(x, z); if (this.groundFn) { const g = this.groundFn(x, z, y); if (g !== null && g > h) h = g; } return h; }
  build() {
    const o = this.mode.opts, sc = this.scene;
    sc.fog = new THREE.FogExp2(0x2a2a54, o.fog ?? 0.0075);
    const hemi = new THREE.HemisphereLight(0x9fb2e8, 0xf0c9a0, 1.0); sc.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffd9a8, 1.7); this.sun.position.set(-40, 70, 30); this.sun.castShadow = this.renderer.shadowMap.enabled;
    const sh = this.sun.shadow; sh.mapSize.set(this.gfx.shadow || 1024, this.gfx.shadow || 1024); sh.camera.left = -45; sh.camera.right = 45; sh.camera.top = 45; sh.camera.bottom = -45; sh.camera.near = 1; sh.camera.far = 220; sh.bias = -0.0006; sc.add(this.sun, this.sun.target);
    this.makePonds(); const sg = Math.min(900, Math.round(o.seg * this.gfx.seg)), geo = new THREE.PlaneGeometry(o.size, o.size, sg, sg); geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position as THREE.BufferAttribute, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) p.setY(i, this.height(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals(); const n = geo.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i), slope = 1 - n.getY(i), v = vnoise(x * 0.5, z * 0.5) * 0.07 + (vnoise(x * 2.1, z * 2.1) - 0.5) * 0.05 * this.gfx.detail;
      c.setRGB(0.86 - v, 0.91 - v * 0.8, 1.0); for (const pd of this.ponds) { const d = Math.hypot(x - pd.x, z - pd.z); if (d < pd.r * 1.3) c.lerp(new THREE.Color(0.55, 0.75, 0.95), smooth(pd.r * 1.3, pd.r * 0.9, d)); } if (slope > 0.12) c.lerp(new THREE.Color(0.46, 0.52, 0.64), smooth(0.12, 0.4, slope)); if (y < -3) c.lerp(new THREE.Color(0.62, 0.8, 1), smooth(-3, -9, y));
      o.tint?.(x, z, c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }); if (this.gfx.detail >= 0.5) { tm.bumpMap = snowBump(); tm.bumpScale = 1.4 * this.gfx.detail; const uv = geo.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.size / 6, uv.getY(i) * o.size / 6); }
    this.terrain = new THREE.Mesh(geo, tm); this.terrain.receiveShadow = true; sc.add(this.terrain);
    this.scatter(); this.makeSnow(); this.makeParts();
  }
  addObstacle(ob: Obstacle) { this.obstacles.push(ob); const k = `${Math.floor(ob.x / 8)},${Math.floor(ob.z / 8)}`; (this.grid.get(k) ?? this.grid.set(k, []).get(k)!).push(ob); }
  collide(p: THREE.Vector3, r: number, y = 0) {
    const cx = Math.floor(p.x / 8), cz = Math.floor(p.z / 8);
    for (let ix = cx - 1; ix <= cx + 1; ix++) for (let iz = cz - 1; iz <= cz + 1; iz++) {
      const l = this.grid.get(`${ix},${iz}`); if (!l) continue;
      for (const ob of l) { if (y > this.height(ob.x, ob.z) + ob.h) continue; const dx = p.x - ob.x, dz = p.z - ob.z, d = Math.hypot(dx, dz), m = ob.r + r; if (d < m && d > 1e-4) { p.x = ob.x + (dx / d) * m; p.z = ob.z + (dz / d) * m; } }
    }
  }
  inObstacle(x: number, z: number, y: number, r = 0) {
    const l = this.grid.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`); if (!l) return false;
    for (const ob of l) if (Math.hypot(x - ob.x, z - ob.z) < ob.r + r && y < this.height(ob.x, ob.z) + ob.h) return true; return false;
  }
  scatter() {
    const o = this.mode.opts, g = this.gfx, half = o.size / 2 - 6, nT = Math.max(20, Math.floor((o.trees ?? 500) * g.trees)), T = g.tiers;
    const cone = new THREE.ConeGeometry(1, 1, g.radial), trunkG = new THREE.CylinderGeometry(0.18, 0.28, 1, 6);
    const green = new THREE.MeshStandardMaterial({ color: 0x1f6b4a, roughness: 0.85 }), snowc = new THREE.MeshStandardMaterial({ color: 0xe8f1ff, roughness: 0.9 });
    const tr = new THREE.InstancedMesh(trunkG, M.wood, nT), c1 = new THREE.InstancedMesh(cone, green, nT * T), c2 = new THREE.InstancedMesh(cone, snowc, nT * 2);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), lp: number[] = [], lc: number[] = []; let n = 0;
    for (let t = 0; t < nT * 4 && n < nT; t++) {
      const x = rnd(-half, half), z = rnd(-half, half), r = Math.hypot(x, z); if (r < (o.treeClear ?? o.flat * 0.8)) continue; if (o.noTreeAt?.(x, z) || this.inPond(x, z, 3)) continue;
      const y = this.height(x, z); if (y < -4) continue; const s = rnd(2.2, 4.8) * (hash2(x * 7, z * 7) > 0.9 ? 1.5 : 1), lean = rnd(-0.05, 0.05);
      q.setFromEuler(new THREE.Euler(lean, rnd(0, TAU), lean));
      m.compose(new THREE.Vector3(x, y + s * 0.4, z), q, new THREE.Vector3(1, s * 0.8, 1)); tr.setMatrixAt(n, m);
      for (let k = 0; k < T; k++) { const f = k / (T - 1 || 1), sc = s * (1.25 - f * 0.78), yy = y + s * (0.55 + f * (T > 3 ? 1.75 : 1.4)); m.compose(new THREE.Vector3(x, yy + sc * 0.5, z), q, new THREE.Vector3(sc * 0.64, sc, sc * 0.64)); c1.setMatrixAt(n * T + k, m); m.compose(new THREE.Vector3(x, yy + sc * 0.62, z), q, new THREE.Vector3(sc * 0.5, sc * 0.55, sc * 0.5)); if (k < 2) c2.setMatrixAt(n * 2 + k, m); }
      this.trees.push({ x, z, r: 0.5 * s * 0.4, h: 99 }); this.addObstacle(this.trees[this.trees.length - 1]);
      if (hash2(x * 3, z * 3) > 0.62) for (let k = 0; k < 4 + T; k++) { const a = k * 1.7 + x, rr = s * (0.62 - k * 0.07); lp.push(x + Math.cos(a) * rr * 0.6, y + s * (0.9 + k * 0.32), z + Math.sin(a) * rr * 0.6); const hc = [[1, 0.3, 0.3], [1, 0.85, 0.3], [0.4, 0.8, 1], [0.5, 1, 0.5]][(k + n) % 4]; lc.push(...hc); }
      n++;
    }
    tr.count = n; c1.count = n * T; c2.count = n * 2; tr.castShadow = c1.castShadow = this.renderer.shadowMap.enabled; c1.frustumCulled = c2.frustumCulled = tr.frustumCulled = false;
    this.scene.add(tr, c1, c2);
    if (lp.length) { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); gg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); this.lights = new THREE.Points(gg, new THREE.PointsMaterial({ size: 0.9, map: dotTexture(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); this.lights.frustumCulled = false; this.scene.add(this.lights); }
    const scatterMesh = (geo: THREE.BufferGeometry, material: THREE.Material, count: number, place: (x: number, z: number, y: number, i: number) => [THREE.Vector3, THREE.Quaternion, THREE.Vector3] | null, minR = 0, shadow = false) => {
      count = Math.floor(count); if (count < 1) return null; const im = new THREE.InstancedMesh(geo, material, count); let k = 0;
      for (let t = 0; t < count * 3 && k < count; t++) { const x = rnd(-half, half), z = rnd(-half, half); if (Math.hypot(x, z) < minR || this.inPond(x, z)) continue; const y = this.height(x, z); const r = place(x, z, y, k); if (!r) continue; m.compose(r[0], r[1], r[2]); im.setMatrixAt(k++, m); }
      im.count = k; im.castShadow = shadow && this.renderer.shadowMap.enabled; im.receiveShadow = true; im.frustumCulled = false; this.scene.add(im); return im;
    };
    const P = g.props, yq = () => q.setFromEuler(new THREE.Euler(0, rnd(0, TAU), 0)).clone(), tilt = (a: number) => q.setFromEuler(new THREE.Euler(rnd(-a, a), rnd(0, TAU), rnd(-a, a))).clone(), clearR = o.treeClear ?? o.flat * 0.8;
    scatterMesh(new THREE.IcosahedronGeometry(1, g.detail > 0.6 ? 2 : 1), new THREE.MeshStandardMaterial({ color: 0xe3ecfa, roughness: 1, flatShading: g.detail > 0.6 }), 90 + 70 * P, (x, z, y) => { const s = rnd(0.5, 2.4); return [new THREE.Vector3(x, y + s * 0.1, z), yq(), new THREE.Vector3(s * 1.4, s * 0.6, s)]; }, 0, true);
    if (P < 0.1) { for (let v = 0; v < (o.villages ?? 0); v++) this.village(v); return; }
    scatterMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshStandardMaterial({ color: 0xf2f7ff, roughness: 1, emissive: 0x1a2a50, emissiveIntensity: 0.5 }), 40 * P, (x, z, y) => { const s = rnd(2.5, 7); return [new THREE.Vector3(x, y - s * 0.08, z), yq(), new THREE.Vector3(s * 1.6, s * 0.28, s)]; }, clearR * 0.7);
    const tuft = new THREE.ConeGeometry(0.05, 0.42, 4); tuft.translate(0, 0.21, 0);
    scatterMesh(tuft, new THREE.MeshStandardMaterial({ color: 0xb8a35a, roughness: 1 }), 2600 * P, (x, z, y) => { const s = rnd(0.6, 1.5); return [new THREE.Vector3(x, y - 0.05, z), tilt(0.3), new THREE.Vector3(s, s, s)]; }, 6);
    scatterMesh(tuft, new THREE.MeshStandardMaterial({ color: 0x4f7a5a, roughness: 1 }), 1400 * P, (x, z, y) => { const s = rnd(0.8, 2); return [new THREE.Vector3(x, y - 0.05, z), tilt(0.4), new THREE.Vector3(s, s * 1.2, s)]; }, 6);
    scatterMesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0x6b7385, roughness: 0.9, flatShading: true }), 1800 * P, (x, z, y) => { const s = rnd(0.5, 1.6); return [new THREE.Vector3(x, y, z), yq(), new THREE.Vector3(s, s * 0.7, s)]; }, 4, true);
    const shard = new THREE.ConeGeometry(0.18, 1.4, 5); shard.translate(0, 0.7, 0);
    scatterMesh(shard, new THREE.MeshStandardMaterial({ color: 0x9be7ff, emissive: 0x3a9ae0, emissiveIntensity: 0.9, roughness: 0.15, transparent: true, opacity: 0.88 }), 380 * P, (x, z, y) => { const s = rnd(0.6, 2.2); return [new THREE.Vector3(x, y - 0.1, z), tilt(0.25), new THREE.Vector3(s, s, s)]; }, clearR * 0.6);
    scatterMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x2a6a4a, roughness: 0.9, flatShading: true }), 140 * P, (x, z, y) => { const s = rnd(0.7, 1.6); return [new THREE.Vector3(x, y + s * 0.4, z), yq(), new THREE.Vector3(s * 1.3, s * 0.8, s * 1.1)]; }, clearR * 0.6, true);
    const cane = new THREE.CylinderGeometry(0.1, 0.1, 2.2, 8); cane.translate(0, 1.1, 0);
    scatterMesh(cane, new THREE.MeshStandardMaterial({ color: 0xe8383d, emissive: 0x500808, roughness: 0.4 }), 70 * P, (x, z, y) => [new THREE.Vector3(x, y - 0.1, z), tilt(0.1), new THREE.Vector3(1, rnd(0.8, 1.6), 1)], clearR * 0.9, true);
    [0xd22b3a, 0x2aa68f, 0xf2c230, 0x3a7bd5].forEach((c, i) => scatterMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.18, roughness: 0.5 }), 14 * P, (x, z, y) => { const s = rnd(0.6, 1.4); return [new THREE.Vector3(x, y + s * 0.5, z), yq(), new THREE.Vector3(s, s, s)]; }, clearR * 0.9 + i, true));
    const nS = Math.floor(30 * P); if (nS > 0) {
      const body = new THREE.SphereGeometry(1, 14, 10), sm = new THREE.MeshStandardMaterial({ color: 0xf6faff, roughness: 0.85, emissive: 0x2a3d70, emissiveIntensity: 0.5 });
      const b1 = new THREE.InstancedMesh(body, sm, nS), b2 = new THREE.InstancedMesh(body, sm, nS), b3 = new THREE.InstancedMesh(body, sm, nS), hat = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 10), M.coal, nS); let k = 0;
      for (let t = 0; t < nS * 4 && k < nS; t++) { const x = rnd(-half, half), z = rnd(-half, half); if (Math.hypot(x, z) < clearR * 0.9 || this.inPond(x, z, 2)) continue; const y = this.height(x, z), s = rnd(0.9, 1.6), qq = new THREE.Quaternion();
        m.compose(new THREE.Vector3(x, y + 0.7 * s, z), qq, new THREE.Vector3(0.75 * s, 0.75 * s, 0.75 * s)); b1.setMatrixAt(k, m); m.compose(new THREE.Vector3(x, y + 1.75 * s, z), qq, new THREE.Vector3(0.55 * s, 0.55 * s, 0.55 * s)); b2.setMatrixAt(k, m); m.compose(new THREE.Vector3(x, y + 2.55 * s, z), qq, new THREE.Vector3(0.4 * s, 0.4 * s, 0.4 * s)); b3.setMatrixAt(k, m); m.compose(new THREE.Vector3(x, y + 3.1 * s, z), qq, new THREE.Vector3(s, s, s)); hat.setMatrixAt(k, m); k++; }
      for (const im of [b1, b2, b3, hat]) { im.count = k; im.castShadow = this.renderer.shadowMap.enabled; im.frustumCulled = false; this.scene.add(im); }
    }
    for (const pd of this.ponds) { const disc = new THREE.Mesh(new THREE.CircleGeometry(pd.r, 40), new THREE.MeshStandardMaterial({ color: 0x8ad0ff, roughness: 0.08, metalness: 0.55, emissive: 0x123a66, emissiveIntensity: 0.6 })); disc.rotation.x = -Math.PI / 2; disc.position.set(pd.x, pd.y + 0.08, pd.z); disc.receiveShadow = true; this.scene.add(disc); }
    if (g.glints > 0) {
      const gp = new Float32Array(g.glints * 3); for (let i = 0; i < g.glints; i++) { const x = rnd(-half, half), z = rnd(-half, half); gp[i * 3] = x; gp[i * 3 + 1] = this.height(x, z) + 0.12; gp[i * 3 + 2] = z; }
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3)); this.glint = new THREE.Points(gg, new THREE.PointsMaterial({ size: 0.34, map: dotTexture(), color: 0xcfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); this.glint.frustumCulled = false; this.scene.add(this.glint);
    }
    for (let v = 0; v < (o.villages ?? 0); v++) this.village(v);
  }
  glint: THREE.Points | null = null;
  inPond(x: number, z: number, pad = 0) { for (const pd of this.ponds) if (Math.hypot(x - pd.x, z - pd.z) < pd.r * 1.25 + pad) return true; return false; }
  makePonds() {
    const o = this.mode.opts, n = Math.floor(this.gfx.props * 1.5); if (n < 1) return; const half = o.size / 2 - 40; let tries = 0;
    while (this.ponds.length < n && tries++ < 200) { const x = rnd(-half, half), z = rnd(-half, half), r = rnd(7, 18); if (Math.hypot(x, z) < o.flat + 30 + r) continue; if (this.ponds.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 20)) continue; const y = this.height(x, z) - 0.3; this.ponds.push({ x, z, r, y }); }
  }
  village(seed: number) {
    const o = this.mode.opts, a = seed * 2.4 + 0.7, d = o.size * 0.3, cx = Math.cos(a) * d, cz = Math.sin(a) * d, n = Math.max(6, Math.round(14 * Math.min(2.2, 0.5 + this.gfx.props * 0.3)));
    const bodyG = new THREE.BoxGeometry(1, 1, 1), roofG = new THREE.ConeGeometry(0.8, 0.7, 4), bm = new THREE.InstancedMesh(bodyG, new THREE.MeshStandardMaterial({ color: 0x8b4a3a, roughness: 0.9 }), n), rm = new THREE.InstancedMesh(roofG, new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.9 }), n), win: number[] = [];
    const m = new THREE.Matrix4(), qq = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const x = cx + rnd(-34, 34), z = cz + rnd(-34, 34), y = this.height(x, z), w = rnd(4.5, 7), h = rnd(3.5, 6), ry = Math.round(rnd(0, 3)) * (Math.PI / 2) + rnd(-0.1, 0.1); qq.setFromEuler(new THREE.Euler(0, ry, 0));
      m.compose(new THREE.Vector3(x, y + h / 2, z), qq, new THREE.Vector3(w, h, w * 0.9)); bm.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(x, y + h + w * 0.28, z), qq.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0))), new THREE.Vector3(w * 1.08, w * 0.8, w * 1.08)); rm.setMatrixAt(i, m);
      const wx = Math.sin(ry), wz = Math.cos(ry); for (const s of [-1, 1]) win.push(x + wz * s * w * 0.22 + wx * w * 0.46, y + h * 0.55, z - wx * s * w * 0.22 + wz * w * 0.46);
      this.addObstacle({ x, z, r: w * 0.65, h: h + 3 });
    }
    bm.castShadow = this.renderer.shadowMap.enabled; this.scene.add(bm, rm);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(win, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 3.4, map: dotTexture(), color: 0xffc66a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
  }
  buildSky() {
    const sc = this.scene;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){ float t = clamp(d.y*1.4+0.12,0.,1.); vec3 c = mix(vec3(.16,.24,.5), vec3(.02,.04,.14), pow(t,.6));
        vec3 q = floor(d*260.); float s = step(.9975, h(q)) * smoothstep(.05,.4,d.y); c += vec3(s)*(.6+.4*h(q+3.)); gl_FragColor = vec4(c,1.); }`,
    })); sc.add(this.dome);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(55, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff8e6, fog: false })); moon.position.set(-700, 800, -900); this.dome.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0x9db8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); halo.scale.setScalar(520); halo.position.copy(moon.position); this.dome.add(halo);
    this.auroraMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float t; void main(){ float w = sin(u.x*14.+t*.4)*.5+sin(u.x*31.-t*.6)*.25; float band = smoothstep(0.,.3,u.y)*smoothstep(1.,.35,u.y+w*.12);
        vec3 c = mix(vec3(.1,1.,.55), vec3(.55,.3,1.), u.y+w*.2); float a = band*(.5+.5*sin(u.x*70.+t))*.55+band*.15; gl_FragColor = vec4(c*a, 1.); }`,
    });
    this.aurora = new THREE.Mesh(new THREE.CylinderGeometry(1500, 1500, 520, 64, 1, true, 3.6, 2.4), this.auroraMat); this.aurora.position.y = 520; sc.add(this.aurora);
  }
  makeSnow() {
    const n = this.gfx.snow; this.snowPos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.snowPos[i * 3] = rnd(-40, 40); this.snowPos[i * 3 + 1] = rnd(0, 30); this.snowPos[i * 3 + 2] = rnd(-40, 40); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.snowPos, 3));
    this.snowPts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.28, map: dotTexture(), transparent: true, depthWrite: false, color: 0xffffff, opacity: 0.9 })); this.snowPts.frustumCulled = false; this.scene.add(this.snowPts);
  }
  makeParts() {
    const n = 500; this.partPos = new Float32Array(n * 3).fill(-9999); this.partCol = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.partData.push({ v: new THREE.Vector3(), life: 0, max: 1 });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.partPos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.partCol, 3));
    this.parts = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.55, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.parts.frustumCulled = false; this.scene.add(this.parts);
  }
  /** Damage multiplier from the Difficulty setting (Easy 0.6, Normal 1, Hard 1.35). */
  get dm() { return ({ easy: 0.6, normal: 1, hard: 1.35 } as Record<string, number>)[this.e.settings.difficulty] ?? 1; }
  /** Floating feedback number/word that rises and fades above a world point. */
  pops: { s: THREE.Sprite; t: number }[] = []; popTex = new Map<string, THREE.CanvasTexture>();
  popText(p: THREE.Vector3, text: string, color = '#ffffff', size = 1) {
    const key = text + color; let tex = this.popTex.get(key);
    if (!tex) { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d')!; g.font = '800 54px -apple-system, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = 'rgba(10,16,40,.9)'; g.strokeText(text, 128, 50); g.fillStyle = color; g.fillText(text, 128, 50); tex = new THREE.CanvasTexture(c); if (this.popTex.size > 80) this.popTex.clear(); this.popTex.set(key, tex); }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.scale.set(3.6 * size, 1.35 * size, 1); s.position.copy(p); s.renderOrder = 12; this.scene.add(s); this.pops.push({ s, t: 0 });
  }
  updatePops(dt: number) { for (const q of this.pops) { q.t += dt; q.s.position.y += dt * 2.2; (q.s.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - Math.max(0, q.t - 0.5) / 0.7); } this.pops = this.pops.filter((q) => { if (q.t < 1.2) return true; this.scene.remove(q.s); q.s.material.dispose(); return false; }); }
  burst(p: THREE.Vector3, color: number, n = 14, speed = 6, up = 3) {
    const c = new THREE.Color(color); let k = 0;
    for (let i = 0; i < this.partData.length && k < n; i++) { const d = this.partData[i]; if (d.life > 0) continue; d.life = d.max = rnd(0.4, 0.9); d.v.set(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.3, 1) * speed); d.v.y += up; this.partPos.set([p.x, p.y, p.z], i * 3); this.partCol.set([c.r, c.g, c.b], i * 3); k++; }
  }
  updateParts(dt: number) {
    for (let i = 0; i < this.partData.length; i++) {
      const d = this.partData[i]; if (d.life <= 0) continue; d.life -= dt; d.v.y -= 12 * dt;
      if (d.life <= 0) { this.partPos[i * 3 + 1] = -9999; continue; }
      this.partPos[i * 3] += d.v.x * dt; this.partPos[i * 3 + 1] += d.v.y * dt; this.partPos[i * 3 + 2] += d.v.z * dt;
    }
    (this.parts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true; (this.parts.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
  // ---------- camera ----------
  lookUpdate(dt: number) {
    const sens = 0.0024; this.camYaw -= this.lookX * sens; this.camPitch = clamp(this.camPitch + this.lookY * sens, -0.5, 1.3);
    this.camYaw += ((this.down('ArrowLeft') ? 1 : 0) - (this.down('ArrowRight') ? 1 : 0)) * 2 * dt; this.camPitch = clamp(this.camPitch + ((this.down('ArrowDown') ? 1 : 0) - (this.down('ArrowUp') ? 1 : 0)) * 1.4 * dt, -0.5, 1.3);
    this.lookX = this.lookY = 0;
  }
  follow(target: THREE.Vector3, dt: number, dist = this.camDist, lift = 1.6, snap = false) {
    const cy = Math.cos(this.camPitch), tx = target.x + Math.sin(this.camYaw) * cy * dist, tz = target.z + Math.cos(this.camYaw) * cy * dist; let ty = target.y + lift + Math.sin(this.camPitch) * dist;
    ty = Math.max(ty, this.height(tx, tz) + 0.9); const k = snap ? 1 : 1 - Math.pow(0.0008, dt);
    this.camera.position.lerp(new THREE.Vector3(tx, ty, tz), k); this.camera.lookAt(target.x, target.y + lift, target.z);
  }
  aimDir(out = new THREE.Vector3()) { return this.camera.getWorldDirection(out); }
  resize = () => { const q = this.root.getBoundingClientRect(), w = Math.max(2, Math.round(q.width || window.innerWidth)), h = Math.max(2, Math.round(q.height || window.innerHeight)); this.renderer.setSize(w, h, false); this.composer?.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };
  frame = (now: number) => {
    if (this.disposed) return; this.raf = requestAnimationFrame(this.frame);
    const t0 = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.fpsAcc += dt; this.fpsN++; if (this.fpsAcc > 0.5) { this.fps = Math.round(this.fpsN / this.fpsAcc); this.fpsAcc = 0; this.fpsN = 0; }
    if (this.running) {
      this.time += dt;
      try { this.mode.update(dt); this.updatePops(dt); for (const t of this.tickers) t(dt); } catch (err) { console.error(err); }
      this.updateParts(dt);
    }
    // ambient
    const cp = this.camera.position, sp = this.snowPos, drift = this.running ? dt : 0;
    for (let i = 0; i < sp.length; i += 3) {
      sp[i + 1] -= (2.2 + (i % 5) * 0.25) * drift; sp[i] += Math.sin(this.time * 0.6 + i) * 0.4 * drift;
      const rx = sp[i] - cp.x, rz = sp[i + 2] - cp.z; if (rx > 40) sp[i] -= 80; else if (rx < -40) sp[i] += 80; if (rz > 40) sp[i + 2] -= 80; else if (rz < -40) sp[i + 2] += 80;
      if (sp[i + 1] < cp.y - 12) sp[i + 1] += 40; else if (sp[i + 1] > cp.y + 28) sp[i + 1] -= 40;
    }
    (this.snowPts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.dome.position.copy(cp); this.auroraMat.uniforms.t.value = now / 1000; this.aurora.position.x = cp.x; this.aurora.position.z = cp.z;
    if (this.lights) (this.lights.material as THREE.PointsMaterial).opacity = 0.7 + 0.3 * Math.sin(now / 400);
    this.sun.position.set(cp.x - 40, 70, cp.z + 30); this.sun.target.position.set(cp.x, 0, cp.z);
    if (this.glint) (this.glint.material as THREE.PointsMaterial).opacity = 0.55 + 0.35 * Math.sin(now / 230);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    if (this.running) {
      const fpsNow = dt > 0 ? 1 / dt : 60; if (fpsNow < 30) { this.slowT += dt; this.fastT = 0; } else if (fpsNow > 56) { this.fastT += dt; this.slowT = Math.max(0, this.slowT - dt); } else { this.slowT = Math.max(0, this.slowT - dt * 0.5); this.fastT = 0; }
      if (this.slowT > 2.5 && this.prScale > 0.5) { this.prScale = Math.max(0.5, this.prScale * 0.82); this.applyPR(); this.slowT = 0; } else if (this.fastT > 12 && this.prScale < 1) { this.prScale = Math.min(1, this.prScale * 1.15); this.applyPR(); this.fastT = 0; }
    }
    if (this.running && !this.warned) { if (dt > 0.045) this.lowT += dt; else this.lowT = Math.max(0, this.lowT - dt * 0.5); if (this.lowT > 6) { this.warned = true; this.toast('Running slowly? Open ☰ Menu and lower Graphics.', 4200); } }
    this.pressed.clear(); this.mouseClick[0] = this.mouseClick[1] = this.mouseClick[2] = false; this.frameMs = this.frameMs * 0.9 + (performance.now() - t0) * 0.1;
  };
  /** Hand-made, storybook feel: matte felt-like materials, warm tones, soft vignette and grain. */
  cozy() {
    const clay = save.get<boolean>('clay', false); if (clay) { this.sun.shadow.radius = 5; this.sun.intensity *= 0.9; }
    const seen = new Set<THREE.Material>(), soft = new Map<string, THREE.BufferGeometry>();
    this.scene.traverse((o) => {
      const me = o as THREE.Mesh;
      if (me.isMesh && !(o as THREE.InstancedMesh).isInstancedMesh && me.geometry instanceof THREE.BoxGeometry) { // chunkier, softer edges: bevel every box
        const p = me.geometry.parameters, mn = Math.min(p.width, p.height, p.depth);
        if (mn > 0.04 && Math.max(p.width, p.height, p.depth) < 40) { const k = `${p.width}|${p.height}|${p.depth}`; let g = soft.get(k); if (!g) { g = new RoundedBoxGeometry(p.width, p.height, p.depth, 2, Math.min(mn * 0.22, 0.25)); soft.set(k, g); } me.geometry = g; }
      }
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (!m) return;
      for (const mat of Array.isArray(m) ? m : [m]) {
        if (seen.has(mat)) continue; seen.add(mat);
        const sm = mat as THREE.MeshStandardMaterial;
        if (sm.isMeshStandardMaterial && clay) { // Blender-style plasticine: matte, saturated, thumb-printed, soft shadows
          sm.roughness = 0.95; sm.metalness = 0; sm.envMapIntensity = 0.3;
          if (sm.color && !sm.vertexColors) { const hsl = { h: 0, s: 0, l: 0 }; sm.color.getHSL(hsl); sm.color.setHSL(hsl.h, Math.min(1, hsl.s * 1.25 + 0.04), Math.min(0.92, hsl.l * 1.06)); }
          if (!sm.vertexColors) { if (!sm.map) sm.map = clayTexture(); }
          if (!sm.bumpMap) { sm.bumpMap = clayTexture(); sm.bumpScale = 1.4; } sm.needsUpdate = true;
        } else if (sm.isMeshStandardMaterial) { sm.roughness = Math.max(sm.roughness, 0.78); sm.metalness = Math.min(sm.metalness, 0.12); sm.envMapIntensity = 0.4; if (!sm.map && !sm.vertexColors && this.gfx.detail >= 0.3 && !(o as THREE.Mesh).userData.glow) { sm.map = paintTexture(); if (!sm.bumpMap) { sm.bumpMap = paintTexture(); sm.bumpScale = 0.6; } } sm.needsUpdate = true; if (sm.color && !sm.vertexColors && !(o as THREE.Mesh).userData.glow) sm.color.lerp(new THREE.Color(0xffe6c8), 0.07); }
      }
    });
    if (!this.root.querySelector('.cozy')) {
      const v = document.createElement('div'); v.className = 'cozy x'; v.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:3;background:radial-gradient(ellipse at center,rgba(0,0,0,0) 55%,rgba(40,16,10,.38) 100%),linear-gradient(rgba(255,170,90,.05),rgba(255,170,90,.05));mix-blend-mode:multiply';
      const gr = document.createElement('div'); gr.className = 'cozy x'; gr.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:3;opacity:.07;mix-blend-mode:overlay;background-image:url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='160' height='160' filter='url(%23n)'/></svg>\")";
      this.root.appendChild(v); this.root.appendChild(gr);
    }
  }
  applyPR() { this.renderer.setPixelRatio(this.basePR * this.prScale); this.composer?.setPixelRatio(this.basePR * this.prScale); this.resize(); }
  disposed = false; dbg: Record<string, unknown> = {};
  dispose() {
    if (this.disposed) return; this.disposed = true; cancelAnimationFrame(this.raf); this.mode.dispose?.();
    window.removeEventListener('keydown', this.kd); window.removeEventListener('keyup', this.ku); window.removeEventListener('mouseup', this.mu); window.removeEventListener('mousemove', this.mm); window.removeEventListener('resize', this.resize); window.removeEventListener('orientationchange', this.resize); window.visualViewport?.removeEventListener('resize', this.resize); document.removeEventListener('pointerlockchange', this.pl);
    if (document.pointerLockElement) document.exitPointerLock();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); });
    this.renderer.dispose(); this.renderer.forceContextLoss(); this.root.remove();
  }
}

/** Third-person walking controller shared by the on-foot modes. */
export class Walker {
  pos = new THREE.Vector3(); vel = new THREE.Vector3(); yaw = 0; onGround = true; jumps = 0; coyote = 0; speed = 9; jumpV = 11; maxJumps = 1; slip = 0; radius = 0.7; lastGround = 0; landed = false;
  blob: THREE.Mesh; squash = 0; phase = 0;
  constructor(public w: World, public body: THREE.Object3D) { w.scene.add(body); this.blob = blobShadow(2.6); w.scene.add(this.blob); }
  update(dt: number, canMove = true, sprint = 1) {
    const w = this.w, a = canMove ? w.axis() : { x: 0, z: 0 }, s = this.speed * (w.down('ShiftLeft') ? 1.5 : 1) * sprint, cy = Math.cos(w.camYaw), sy = Math.sin(w.camYaw);
    const wx = a.x * cy + a.z * sy, wz = -a.x * sy + a.z * cy, acc = this.onGround ? (this.slip ? 3 : 18) : 7;
    this.vel.x += (wx * s - this.vel.x) * Math.min(1, acc * dt); this.vel.z += (wz * s - this.vel.z) * Math.min(1, acc * dt);
    if (Math.hypot(wx, wz) > 0.1) { const ty = Math.atan2(wx, wz); let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, 14 * dt); }
    this.coyote = this.onGround ? 0.12 : this.coyote - dt;
    if (canMove && w.hit('Space') && (this.coyote > 0 || this.jumps < this.maxJumps)) { if (this.coyote <= 0) this.jumps++; else this.jumps = 1; this.vel.y = this.jumpV; this.onGround = false; this.coyote = 0; w.sfx('jump'); }
    this.vel.y -= 30 * dt; this.pos.addScaledVector(this.vel, dt); w.collide(this.pos, this.radius, this.pos.y);
    const lim = w.mode.opts.size / 2 - 4, r = Math.hypot(this.pos.x, this.pos.z); if (r > lim) { this.pos.x *= lim / r; this.pos.z *= lim / r; }
    const g = w.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6); this.landed = false;
    if (this.pos.y <= g + 0.02 && this.vel.y <= 0) { if (!this.onGround && this.vel.y < -6) { this.landed = true; w.sfx('land'); } this.pos.y = g; this.vel.y = 0; this.onGround = true; this.jumps = 0; this.lastGround = g; } else this.onGround = false;
    this.body.position.copy(this.pos); this.body.rotation.y = this.yaw;
    const mv = Math.hypot(this.vel.x, this.vel.z), run = Math.min(1, mv / 6); this.phase += dt * (6 + mv * 0.9);
    if (this.landed) this.squash = 1; this.squash = Math.max(0, this.squash - dt * 5);
    this.body.position.y += Math.abs(Math.sin(this.phase)) * 0.1 * run * (this.onGround ? 1 : 0);
    this.body.rotation.z = Math.sin(this.phase) * 0.05 * run; this.body.rotation.x = run * 0.1 + (this.onGround ? 0 : clamp(-this.vel.y * 0.01, -0.15, 0.15));
    const sq = 1 - this.squash * 0.18 + (this.onGround ? 0 : clamp(this.vel.y * 0.006, -0.05, 0.1)); this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    const aL = this.body.userData.armL as THREE.Object3D | undefined, aR = this.body.userData.armR as THREE.Object3D | undefined;
    if (aL) aL.rotation.z = 1.0 + Math.sin(this.phase) * 0.7 * run + (this.onGround ? 0 : 0.5);
    if (aR && !this.body.userData.armBusy) aR.rotation.z = -1.0 - Math.sin(this.phase) * 0.7 * run - (this.onGround ? 0 : 0.5);
    placeBlob(this.blob, w, this.pos.x, this.pos.z, 0.07, this.onGround ? 1 : clamp(1 - (this.pos.y - w.height(this.pos.x, this.pos.z)) * 0.08, 0.4, 1));
  }
}
