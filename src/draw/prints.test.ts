import { describe, expect, it } from 'vitest';
import { addDays, dayNumber } from '../core/daily';
import { GAMES } from '../games';
import { finishOf, shiftOf, subjectOf } from './prints';
import { SPECIALS, SUBJECTS } from './subjects';

describe('きょうの1枚', () => {
  it('特別な日をのぞき、ひとまわりするまで同じ絵は出ない', () => {
    // 特別な日は、その回りの1枚と入れかわる
    for (let lap = 0; lap < 10; lap++) {
      const names = SUBJECTS.map((_, i) => addDays('2026-12-25', lap * SUBJECTS.length + i))
        .filter((k) => !SPECIALS[k.slice(5)])
        .map((k) => subjectOf(k).name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it('決まった日には特別な絵が出て、第1回より前でも壊れない', () => {
    expect(subjectOf('2026-12-25').name).toBe('もみの木');
    expect(subjectOf('2027-01-01').name).toBe('はつひので');
    expect(dayNumber('2026-11-01')).toBeLessThan(1);
    expect(subjectOf('2026-11-01').name).toBeTruthy();
  });

  it('どの絵も5つの部分からなり、刷る順に抜けがない', () => {
    for (const s of [...SUBJECTS, ...Object.values(SPECIALS)]) {
      expect(s.parts).toHaveLength(5);
      expect([...(s.order ?? [0, 1, 2, 3, 4])].sort()).toEqual([0, 1, 2, 3, 4]);
      for (const p of s.parts) expect(Object.values(p).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v))).join('')).not.toMatch(/NaN|undefined/);
    }
  });

  it('版のずれは、目安に対するズレに比例し、行きすぎない', () => {
    expect(shiftOf({ g: 'cut', gap: 0 })).toBe(0);
    expect(shiftOf({ g: 'cut', gap: GAMES.cut.tol })).toBe(shiftOf({ g: 'clock', gap: GAMES.clock.tol }));
    expect(shiftOf({ g: 'cut', gap: 999 })).toBe(24);
  });

  it('出来ばえの呼び名は点で変わる', () => {
    const at = (score: number) => finishOf([{ g: 'cut', gap: 1, ring: 1, score, caught: true }]);
    expect([95, 70, 50, 10].map(at)).toEqual(['会心の刷り', 'よい刷り', '味のある刷り', '大胆な刷り']);
  });
});
