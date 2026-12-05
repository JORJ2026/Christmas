import { describe, it, expect, beforeEach } from 'vitest';
import { mulberry32, Tweens, ease, clamp, circleRect, fmtTime, ri } from '../src/engine/util';
import { save, defaultSettings } from '../src/engine/save';
import { Input, DEFAULT_KEYS } from '../src/engine/input';
import { FX } from '../src/engine/fx';
import { loadProfile } from '../src/engine/shell';

describe('util', () => {
  it('mulberry32 is deterministic and in [0,1)', () => {
    const a = mulberry32(42), b = mulberry32(42);
    for (let i = 0; i < 100; i++) { const x = a(); expect(x).toBe(b()); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1); }
  });
  it('ri stays within inclusive bounds', () => {
    const r = mulberry32(7); for (let i = 0; i < 500; i++) { const v = ri(r, 3, 6); expect(v).toBeGreaterThanOrEqual(3); expect(v).toBeLessThanOrEqual(6); }
  });
  it('tweens reach their target and fire done', () => {
    const tw = new Tweens(); let v = -1, done = false;
    tw.add(0, 10, 1, (x) => (v = x), ease.linear, () => (done = true));
    tw.update(0.5); expect(v).toBeCloseTo(5); tw.update(0.6); expect(v).toBeCloseTo(10); expect(done).toBe(true); expect(tw.list.length).toBe(0);
  });
  it('clamp, circleRect, fmtTime', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(circleRect(0, 0, 5, { x: 3, y: 0, w: 4, h: 4 })).toBe(true);
    expect(circleRect(0, 0, 2, { x: 3, y: 0, w: 4, h: 4 })).toBe(false);
    expect(fmtTime(125)).toBe('2:05');
  });
});

describe('save', () => {
  beforeEach(() => { try { localStorage.clear(); } catch {} });
  it('round-trips values and falls back to defaults', () => {
    expect(save.get('nope', 5)).toBe(5);
    save.set('k', { a: [1, 2, 3] }); expect(save.get('k', null)).toEqual({ a: [1, 2, 3] });
    save.clear('k'); expect(save.get('k', 'gone')).toBe('gone');
  });
  it('profiles are created with one star slot per level and persist', () => {
    const p = loadProfile('testgame', 7); expect(p.stars.length).toBe(7); expect(p.unlocked).toBe(0);
    p.coins = 99; save.set('game:testgame', p); expect(loadProfile('testgame', 7).coins).toBe(99);
  });
  it('default settings are accessible-friendly', () => { const s = defaultSettings(); expect(s.reducedMotion).toBe(false); expect(s.master).toBeGreaterThan(0); });
});

describe('input', () => {
  it('binds both arrows and WASD by default and supports remapping', () => {
    const i = new Input();
    i.keys.add('KeyA'); expect(i.down('left')).toBe(true); expect(i.axisX()).toBe(-1);
    i.keys.clear(); i.keys.add('ArrowRight'); expect(i.axisX()).toBe(1);
    i.setBindings({ jump: ['KeyQ'] }); i.keys.clear(); i.keys.add('Space'); expect(i.down('jump')).toBe(false); i.keys.add('KeyQ'); expect(i.down('jump')).toBe(true);
    expect(DEFAULT_KEYS.jump).toContain('Space');
  });
  it('key presses are edge-triggered through the buffer', () => {
    const i = new Input(); i.keyBuf.add('Escape'); expect(i.pressed('pause')).toBe(true); i.endTick(); expect(i.pressed('pause')).toBe(false);
  });
});

describe('fx', () => {
  it('particles expire and respect reduced motion', () => {
    const fx = new FX(); fx.burst(0, 0, 20, { max: 0.2 }); expect(fx.parts.length).toBe(20); fx.update(1); expect(fx.parts.length).toBe(0);
    fx.reduced = true; fx.burst(0, 0, 20); expect(fx.parts.length).toBeLessThan(20);
  });
});
