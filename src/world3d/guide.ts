import * as THREE from 'three';
import { World, dotTexture } from './core';
import { save } from '../engine/save';

/** One tutorial step: shown in a card until `done()` returns true. */
export interface Step { text: string; touchText?: string; done: () => boolean; target?: () => THREE.Vector3 | null }
export interface Objective { text: string; target?: THREE.Vector3 | null }

/**
 * First-minute tutorial plus a permanent objective line with a guide arrow and beacon.
 * Tutorial progress is saved per mode, so it only appears on the first run (press T to skip, or it never shows again once finished).
 */
export class Guide {
  idx = 0; flash = 0; idle = 0; pulse = 0; doneAll: boolean; objective: () => Objective = () => ({ text: '' });
  private arrow: THREE.Mesh; private beam: THREE.Mesh; private dir = new THREE.Vector3(); private tgt: THREE.Vector3 | null = null; private dist = 0;
  constructor(private w: World, private id: string, private steps: Step[], opt: { beam?: boolean } = {}) {
    this.doneAll = save.get<boolean>('w3:tut:' + id, false);
    const am = new THREE.MeshBasicMaterial({ color: 0xffd36b, depthTest: false, transparent: true, opacity: 0.95 });
    const cg = new THREE.ConeGeometry(0.55, 1.5, 4); cg.rotateX(Math.PI / 2); this.arrow = new THREE.Mesh(cg, am); this.arrow.renderOrder = 9; this.arrow.visible = false; w.scene.add(this.arrow);
    const bm = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 70, 10, 1, true), bm); this.beam.visible = false; if (opt.beam !== false) w.scene.add(this.beam);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture(), color: 0xffd36b, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); halo.scale.setScalar(5); halo.position.y = -34; this.beam.add(halo);
  }
  get active() { return !this.doneAll && this.idx < this.steps.length; }
  update(dt: number, from: THREE.Vector3) {
    const w = this.w;
    if (this.active) {
      if (w.hit('KeyT') && !w.touch) this.finish(true);
      else if (this.steps[this.idx].done()) { this.idx++; this.flash = 0.7; this.idle = 0; w.sfx('click'); if (this.idx >= this.steps.length) this.finish(false); }
    }
    const moving = w.keys.size > 0 || w.mouse[0] || Math.abs(w.stick.x) + Math.abs(w.stick.z) > 0.1;
    this.idle = moving ? 0 : this.idle + dt; this.pulse = this.idle > 10 ? this.pulse + dt : 0; this.flash = Math.max(0, this.flash - dt);
    if (this.idle > 10 && this.idle - dt <= 10) w.sfx('click');
    const t = this.active ? this.steps[this.idx].target?.() ?? null : this.objective().target ?? null;
    this.tgt = t; this.dist = t ? Math.hypot(t.x - from.x, t.z - from.z) : 0;
    const show = !!t && this.dist > 9;
    this.arrow.visible = show && !(this.w.mode.opts as { cursor?: boolean }).cursor;
    if (show && t) {
      this.dir.set(t.x - from.x, 0, t.z - from.z).normalize(); const bob = Math.sin(w.time * 5) * 0.2;
      this.arrow.position.set(from.x + this.dir.x * 3, from.y + 3.6 + bob, from.z + this.dir.z * 3); this.arrow.lookAt(t.x, this.arrow.position.y, t.z);
    }
    this.beam.visible = !!t && !(this.w.mode.opts as { cursor?: boolean }).cursor && this.beam.parent !== null;
    if (t) { this.beam.position.set(t.x, w.height(t.x, t.z) + 35, t.z); (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.22 + 0.1 * Math.sin(w.time * 3); }
  }
  finish(skipped: boolean) { this.doneAll = true; this.idx = this.steps.length; save.set('w3:tut:' + this.id, true); this.w.toast(skipped ? 'Tutorial skipped. Your objective is in the top corner.' : 'Tutorial complete. Follow the objective and the golden arrow!', 3200); }
  html() {
    const w = this.w, base = `position:absolute;right:${w.touch ? 56 : 14}px;top:${w.touch ? 6 : 54}px;width:${w.touch ? 210 : 270}px;padding:10px 12px;background:rgba(32,34,48,.86);border:1px solid ${this.flash > 0 ? '#30d158' : 'rgba(255,255,255,.18)'};box-shadow:0 8px 24px rgba(0,0,0,.4);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);text-align:left`;
    const blink = this.pulse > 0 ? 'animation:w3pulse .9s infinite;' : '';
    if (this.active) {
      const s = this.steps[this.idx], txt = w.touch && s.touchText ? s.touchText : s.text, sq = this.steps.map((_, i) => `<i style="display:inline-block;width:14px;height:4px;margin-right:3px;background:${i < this.idx ? '#30d158' : i === this.idx ? '#0a84ff' : 'rgba(255,255,255,.25)'}"></i>`).join('');
      return `<div class="x" style="${base};${blink}"><div style="font-size:11px;letter-spacing:.08em;color:#0a84ff;font-weight:700">TUTORIAL ${this.idx + 1}/${this.steps.length}</div><div style="font-size:${w.touch ? 14 : 16}px;font-weight:600;margin:4px 0 6px;line-height:1.3">${txt}</div><div>${sq}</div>${this.dist > 9 ? `<div style="font-size:12px;opacity:.7;margin-top:5px">${Math.round(this.dist)} m away · follow the golden arrow</div>` : ''}${w.touch ? '' : '<div style="font-size:11px;opacity:.5;margin-top:4px">T: skip tutorial</div>'}</div>`;
    }
    const o = this.objective(); if (!o.text) return '';
    return `<div class="x" style="${base};${blink}"><div style="font-size:11px;letter-spacing:.08em;color:#ffd36b;font-weight:700">OBJECTIVE</div><div style="font-size:${w.touch ? 14 : 16}px;font-weight:600;margin-top:3px;line-height:1.3">${o.text}</div>${this.tgt && this.dist > 9 ? `<div style="font-size:12px;opacity:.7;margin-top:4px">${Math.round(this.dist)} m · golden arrow points the way</div>` : ''}</div>`;
  }
}
