import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { hueDiff, oklch } from '../draw/color';
import { areaRatio, dist, pathLength, pointInPolygon, polygonArea, polygonCentroid, resample, solveCut } from '../draw/geometry';
import { H, W } from '../draw/ink';
import { centerOfMass, judgeBalance, makeBalance } from './balance';
import { judgeClock, makeClock } from './clock';
import { judgeColor, makeColor, targetHue } from './color';
import { judgeCups, makeCups, waterHeight } from './cups';
import { idealCut, judgeCut, lineOf, makeCut } from './cut';
import { COUNT_MAX, COUNT_MIN, countAt, judgeFirefly, makeFirefly } from './firefly';
import { judgeGhost, makeGhost } from './ghost';
import { GAMES, nextTwist, twistAt } from './index';
import { GAME_IDS } from './ids';
import { judgePath, makePath } from './path';
import { judgeRhythm, makeRhythm } from './rhythm';
import { contourAt, judgeSound, makeSound } from './sound';

/** 全レベル × 多数の種で確かめる */
function everywhere(fn: (rng: Rng, level: number) => void, seeds = 40) {
  for (let level = 1; level <= 10; level += 0.75) for (let s = 0; s < seeds; s++) fn(new Rng(s * 7919 + level * 100), level);
}

const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];

describe('図形の計算', () => {
  it('面積・重心・切り分け', () => {
    expect(Math.abs(polygonArea(square))).toBe(100);
    expect(polygonCentroid(square)).toEqual({ x: 5, y: 5 });
    expect(areaRatio(square, { x: 1, y: 0 }, 3)).toBeCloseTo(0.7);
    expect(solveCut(square, { x: 1, y: 0 }, 0.25)).toBeCloseTo(7.5);
  });

  it('へこんだ図形でも、両側を足すと全体になる', () => {
    const u = [{ x: 0, y: 0 }, { x: 9, y: 0 }, { x: 9, y: 9 }, { x: 6, y: 9 }, { x: 6, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 9 }, { x: 0, y: 9 }];
    expect(areaRatio(u, { x: 0, y: 1 }, 6)).toBeCloseTo(18 / 63);
    expect(areaRatio(u, { x: 0, y: 1 }, 6) + areaRatio(u, { x: 0, y: -1 }, -6)).toBeCloseTo(1);
  });

  it('線の置きなおしは、両はしと長さを保つ', () => {
    const r = resample([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 30 }], 41);
    expect(r).toHaveLength(41);
    expect(r[10]).toEqual({ x: 10, y: 0 });
    expect(pathLength(r)).toBeCloseTo(40);
  });

  it('色の計算', () => {
    expect(oklch(1, 0, 0)).toBe('#ffffff');
    expect(oklch(0.628, 0.2577, 29.23)).toMatch(/^#f[ef]0[0-3]0[0-3]$/);
    expect(hueDiff(10, 350)).toBe(20);
    expect(hueDiff(350, 10)).toBe(-20);
  });
});

describe('どのゲームも、正解を答えるとズレ0になる', () => {
  it('くらやみ時計', () =>
    everywhere((r, lv) => {
      const p = makeClock(r, lv);
      expect(p.target).toBeGreaterThanOrEqual(3);
      expect(p.target).toBeLessThanOrEqual(14);
      expect(judgeClock(p, p.target).gap).toBe(0);
      expect(judgeClock(p, p.target * 1.1).bias).toBeCloseTo(10);
    }));

  it('みえない水', () =>
    everywhere((r, lv) => {
      const p = makeCups(r, lv);
      expect(judgeCups(p, p.cups.map((c) => c.fill)).gap).toBe(0);
      expect(p.coverAt).toBeLessThan(Math.min(...p.cups.map((c) => c.fill)) * 0.5);
      // 速さの差があり、同時に止めるだけでは正解にならない
      const f = p.cups.map((c) => c.fill).sort((a, b) => a - b);
      expect(f[1] / f[0]).toBeGreaterThan(1.3);
    }));

  it('すぼんだコップは、はじめ速く、あとで遅く水面が上がる', () => {
    expect(waterHeight(0.3, 0.35)).toBeGreaterThan(0.4);
    expect(waterHeight(1, 0.35)).toBe(1);
    expect(waterHeight(0.3, 1)).toBe(0.3);
  });

  it('音スケッチ', () =>
    everywhere((r, lv) => {
      const p = makeSound(r, lv);
      const truth = Array.from({ length: 64 }, (_, i) => contourAt(p.knots, i / 63));
      expect(Math.min(...p.knots)).toBe(0);
      expect(Math.max(...p.knots)).toBe(1);
      expect(judgeSound(p, truth).gap).toBeCloseTo(0);
      expect(judgeSound(p, truth.map((y) => y + 0.1)).bias).toBeCloseTo(10);
      // まんなかに直線を引くだけでは、良い点にならない
      expect(judgeSound(p, truth.map(() => 0.5)).gap).toBeGreaterThan(GAMES.sound.tol);
    }));

  it('ふるえの写し', () =>
    everywhere((r, lv) => {
      const p = makeRhythm(r, lv);
      expect(judgeRhythm(p, p.target).gap).toBe(0);
      expect(judgeRhythm(p, p.target.map((v) => v * 0.9)).bias).toBeCloseTo(-10);
      expect(Math.min(...p.target)).toBeGreaterThan(0.15);
      if (p.mode === 'reverse') expect(judgeRhythm(p, p.heard).gap).toBeGreaterThan(5);
    }));

  it('色のまんなか', () =>
    everywhere((r, lv) => {
      const p = makeColor(r, lv);
      expect(judgeColor(p, targetHue(p)).gap).toBeCloseTo(0);
      expect(judgeColor(p, targetHue(p) + 360).gap).toBeCloseTo(0);
      expect(judgeColor(p, p.left).bias).toBeLessThan(0);
      expect(judgeColor(p, p.left + p.span).bias).toBeGreaterThan(0);
      expect(judgeColor(p, p.startHue).gap).toBeGreaterThan(GAMES.color.tol * 3);
    }));

  it('ゆうれいボール', () =>
    everywhere((r, lv) => {
      const p = makeGhost(r, lv);
      const t = p.tracks[p.ask];
      expect(judgeGhost(p, t[t.length - 1]).gap).toBe(0);
      expect(t.length).toBeGreaterThanOrEqual(Math.round(p.stopAt * 60));
      for (const q of p.tracks.flat()) expect(q.x > 0 && q.x < W && q.y > 0 && q.y < H).toBe(true);
      // 消えた場所をそのまま答えても、当たらない
      expect(dist(t[Math.round(p.hideAt * 60)], t[t.length - 1])).toBeGreaterThan(0);
    }));

  it('重さのまんなか', () =>
    everywhere((r, lv) => {
      const p = makeBalance(r, lv);
      expect(judgeBalance(p, centerOfMass(p)).gap).toBe(0);
      expect(p.weights).toHaveLength(lv >= 7 ? 2 : lv >= 4 ? 1 : 0);
      for (const w of p.weights) expect(pointInPolygon(w, p.shape)).toBe(true);
      for (const q of p.shape) expect(q.x > 0 && q.x < W && q.y > 0 && q.y < H).toBe(true);
    }));

  it('まっぷたつ(お手本の線は、2枚いっぺんでも成り立つ)', () =>
    everywhere((r, lv) => {
      const p = makeCut(r, lv);
      const mine = lineOf({ x: r.range(40, 320), y: 0 }, { x: r.range(40, 320), y: H });
      expect(judgeCut(p, idealCut(p, mine)).gap).toBeLessThan(0.05);
      for (const q of p.shapes.flat()) expect(q.x > 0 && q.x < W && q.y > 0 && q.y < H).toBe(true);
    }, 12));

  it('やみの道', () =>
    everywhere((r, lv) => {
      const p = makePath(r, lv);
      expect(judgePath(p, p.target).gap).toBeCloseTo(0);
      for (const q of p.target) expect(q.x > 20 && q.x < 340 && q.y > 60 && q.y < 370).toBe(true);
      expect(dist(p.target[0], p.target[p.target.length - 1])).toBeGreaterThan(50);
      if (p.mode !== 'same') expect(judgePath(p, p.shown).gap).toBeGreaterThan(5);
    }));

  it('ホタルの数', () =>
    everywhere((r, lv) => {
      const p = makeFirefly(r, lv);
      const n = p.spots.length;
      expect(judgeFirefly(p, n).gap).toBe(0);
      expect(n).toBeGreaterThan(COUNT_MIN);
      expect(n).toBeLessThan(COUNT_MAX);
      expect(p.decoys.length > 0).toBe(lv >= 4);
    }, 10));
});

describe('ゲームの一覧', () => {
  it('目もりの両はしと、ならび順', () => {
    expect(countAt(0)).toBe(COUNT_MIN);
    expect(countAt(W)).toBe(COUNT_MAX);
    expect(countAt(180)).toBeGreaterThan(countAt(150));
  });

  it('クセの文は、左右どちらの向きでも作れる', () => {
    for (const id of GAME_IDS) {
      const g = GAMES[id];
      expect(g.id).toBe(id);
      expect(g.habit(6)).not.toBe(g.habit(-6));
      expect(`${g.habit(6)}${g.habit(-6)}`).not.toMatch(/NaN|undefined|-\d/);
    }
  });

  it('レベルに応じて変化が出る', () => {
    expect(twistAt(GAMES.path, 1)).toBeNull();
    expect(twistAt(GAMES.path, 4.5)?.label).toBe('90°まわる');
    expect(nextTwist(GAMES.path, 4.5)?.level).toBe(7);
    expect(nextTwist(GAMES.path, 9)).toBeNull();
  });
});
