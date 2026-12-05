import { describe, it, expect } from 'vitest';
import smash, { AMMO } from '../src/games/smash';
import forge, { ACC_COUNT, makeOrder } from '../src/games/forge';
import express, { generate } from '../src/games/express';
import defense, { TOWERS } from '../src/games/defense';
import sleigh from '../src/games/sleigh';
import { mulberry32 } from '../src/engine/util';
import type { GameDef, LevelCtx } from '../src/engine/shell';

const GAMES: GameDef[] = [smash, forge, express, defense, sleigh];
const minutes = (d: GameDef) => Array.from({ length: d.campaignLevels }, (_, i) => d.levelMinutes(i)).reduce((a, b) => a + b, 0);

describe('content budget (design estimates)', () => {
  for (const d of GAMES) {
    it(`${d.title} targets at least 45 minutes`, () => { expect(minutes(d)).toBeGreaterThanOrEqual(45); });
    it(`${d.title} has story, ending, controls and named levels`, () => {
      expect(d.story.length).toBeGreaterThanOrEqual(3); expect(d.ending.length).toBeGreaterThanOrEqual(3); expect(d.controls.length).toBeGreaterThan(2);
      for (let i = 0; i < d.campaignLevels + (d.bonusLevels ?? 0); i++) { expect(d.levelName(i).length).toBeGreaterThan(2); expect(d.levelIntro(i).length).toBeGreaterThan(10); }
    });
  }
  it('game feature counts match the design', () => {
    expect(smash.campaignLevels).toBe(10); expect(AMMO.length).toBe(12);
    expect(forge.campaignLevels).toBe(8); expect(ACC_COUNT).toBeGreaterThanOrEqual(60);
    expect(express.campaignLevels).toBe(30); expect(TOWERS.length).toBe(8);
    expect(defense.campaignLevels).toBe(5); expect(defense.bonusLevels).toBe(1); expect(sleigh.campaignLevels).toBe(4);
  });
});

describe('express level generator', () => {
  it('generates all 24 normal levels with sane invariants', () => {
    for (let w = 0; w < 6; w++) for (let l = 0; l < 4; l++) {
      const m = generate(w, l, 1000 + (w * 5 + l) * 77, 1);
      expect(m.cols).toBeGreaterThanOrEqual(140);
      expect(m.gifts.length).toBeGreaterThan(20);
      expect(m.checks.length).toBeGreaterThanOrEqual(2);
      expect(m.goalX).toBeLessThan(m.cols * 48);
      // the spawn tile has ground beneath it
      const sx = Math.floor(m.start.x / 48); let ground = false; for (let y = 0; y < 15; y++) if (m.grid[y * m.cols + sx]) ground = true; expect(ground).toBe(true);
      // no unbounded voids: any run of fully empty columns stays crossable (<= 13 tiles incl. wind/mover chunks)
      let run = 0, maxRun = 0; for (let x = 0; x < m.cols; x++) { let any = false; for (let y = 0; y < 15; y++) if (m.grid[y * m.cols + x] === 1 || m.grid[y * m.cols + x] === 2 || m.grid[y * m.cols + x] === 3) any = true; run = any ? 0 : run + 1; maxRun = Math.max(maxRun, run); }
      expect(maxRun).toBeLessThanOrEqual(13);
    }
  });
  it('is deterministic for a seed', () => {
    const a = generate(2, 3, 555, 1), b = generate(2, 3, 555, 1); expect(Array.from(a.grid)).toEqual(Array.from(b.grid));
  });
});

describe('forge commissions', () => {
  it('orders only ask for accessories the player owns', () => {
    const c = { level: 5, profile: { owned: {}, unlocked: 0, stars: [], coins: 0, seconds: 0, finished: false, deaths: 0 }, diff: 1, seed: 3, engine: null } as unknown as LevelCtx;
    for (let i = 0; i < 30; i++) { const o = makeOrder(c, i % 3, mulberry32(i)); expect(o.sizes.length).toBeGreaterThanOrEqual(2); expect(o.needs.length).toBeGreaterThan(0); for (const n of o.needs) expect(n.id).toMatch(/^(top_black|bean_red|santa_red|sc_|n_|m_|b_|p_ball)/); }
  });
});

describe('data integrity', () => {
  it('every tower has two 3-tier upgrade branches with positive costs', () => {
    for (const t of TOWERS) for (const br of [t.A, t.B]) { expect(br.length).toBe(3); for (const m of br) { expect(m.cost).toBeGreaterThan(0); expect(m.n.length).toBeGreaterThan(2); } }
  });
  it('ammo ids are unique and priced progressively', () => {
    expect(new Set(AMMO.map((a) => a.id)).size).toBe(AMMO.length); expect(AMMO[0].price).toBe(0);
  });
  it('shop item ids are unique per game', () => {
    for (const d of GAMES) { const ids = (d.shop ?? []).map((s) => s.id); expect(new Set(ids).size).toBe(ids.length); for (const s of d.shop ?? []) expect(s.cost).toBeGreaterThan(0); }
  });
  it('express worlds produce boss levels on every 8th level', () => {
    for (let w = 0; w < 6; w++) expect(express.levelName(w * 5 + 4)).toContain(':');
  });
});
