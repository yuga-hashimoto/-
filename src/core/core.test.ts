import { describe, expect, it } from 'vitest';
import { GAME_IDS } from '../games/ids';
import { DAILY_COUNT, addDays, dailyGames, dailySeed, dateKey, dayNumber, isPlayable } from './daily';
import { averageOf, pitaCount, ringComment, unprintedDay, usualDaily, usualScore, weakest } from './records';
import { reminderTimes } from './reminder';
import { Rng } from './rng';
import { LEVEL_MAX, LEVEL_MIN, RING_MAX, gradeOf, nextLevel, scoreTrial } from './scoring';
import { confidenceOf, progress, summarize, type Trial } from './stats';
import { appendTrial, emptySave, excludedGames, parseSave, type DailyTrial, type Save } from './store';

const trial = (o: Partial<Trial> = {}): Trial => ({ g: 'clock', at: 0, gap: 5, bias: 5, ring: 8, score: 60, lv: 1, m: 'practice', ...o });

describe('採点', () => {
  it('ズレなし・最小の輪で満点に近く、大きな輪では自信ぶんが0点', () => {
    expect(scoreTrial(0, 0, 10).total).toBe(100);
    expect(scoreTrial(0, 10 * RING_MAX, 10)).toMatchObject({ total: 70, ring: 0, caught: true });
  });

  it('輪の外なら自信ボーナスはつかない', () => {
    expect(scoreTrial(9, 8, 10)).toMatchObject({ caught: false, ring: 0 });
    expect(scoreTrial(8, 8, 10).caught).toBe(true);
  });

  it('自分のばらつきに見合った輪がいちばん得で、欲張りも及び腰も損をする', () => {
    const rng = new Rng(1);
    const normal = () => Math.sqrt(-2 * Math.log(1 - rng.next())) * Math.cos(2 * Math.PI * rng.next());
    const gaps = Array.from({ length: 20000 }, () => Math.abs(normal()) * 10);
    const mean = (ring: number) => gaps.reduce((s, g) => s + scoreTrial(g, ring, 10).ring, 0) / gaps.length;
    const honest = mean(12);
    expect(honest).toBeGreaterThan(mean(4) * 1.2);
    expect(honest).toBeGreaterThan(mean(24) * 1.5);
    // そのとき正解をつかまえる割合が、トリセツの「ちょうどいい範囲」に入る
    const capture = gaps.filter((g) => g <= 12).length / gaps.length;
    expect(capture).toBeGreaterThan(0.55);
    expect(capture).toBeLessThan(0.9);
  });

  it('判定の言葉はズレの大きさ順', () => {
    expect([1, 4, 9, 18, 40].map((g) => gradeOf(g, 10))).toEqual(['pita', 'near', 'slight', 'off', 'far']);
  });

  it('レベルは範囲からはみ出さない', () => {
    expect(nextLevel(LEVEL_MAX, 100)).toBe(LEVEL_MAX);
    expect(nextLevel(LEVEL_MIN, 0)).toBe(LEVEL_MIN);
    expect(nextLevel(3, 90)).toBeGreaterThan(3);
    expect(nextLevel(3, 20)).toBeLessThan(3);
  });
});

describe('日替わり', () => {
  it('第1回は 2026-12-25', () => {
    expect(dayNumber('2026-12-25')).toBe(1);
    expect(dayNumber('2027-01-01')).toBe(8);
    expect(dateKey(new Date(2027, 0, 2, 23, 59))).toBe('2027-01-02');
  });

  it('同じ日は同じ問題、2日で10種すべてに会える', () => {
    for (let i = 0; i < 40; i += 2) {
      const a = dateKey(new Date(2026, 11, 25 + i));
      const b = dateKey(new Date(2026, 11, 26 + i));
      expect(dailyGames(a)).toEqual(dailyGames(a));
      expect(new Set([...dailyGames(a), ...dailyGames(b)]).size).toBe(GAME_IDS.length);
      expect(dailySeed(a, 'cut')).not.toBe(dailySeed(b, 'cut'));
    }
  });

  it('外したゲームは出ず、5問そろい、残りの並びは変わらない', () => {
    for (let i = 0; i < 20; i++) {
      const key = dateKey(new Date(2026, 11, 25 + i));
      const all = dailyGames(key);
      const some = dailyGames(key, ['sound', 'color']);
      expect(some).toHaveLength(DAILY_COUNT);
      expect(new Set(some).size).toBe(DAILY_COUNT);
      expect(some).not.toContain('sound');
      expect(some).not.toContain('color');
      all.forEach((g, j) => {
        if (g !== 'sound' && g !== 'color') expect(some[j]).toBe(g);
      });
    }
  });

  it('端末の時計が第1回より前でも壊れない', () => {
    expect(dailyGames('2026-12-01')).toHaveLength(DAILY_COUNT);
    expect(dailyGames('2026-12-02')).toHaveLength(DAILY_COUNT);
  });
});

describe('トリセツ', () => {
  it('5問たまるまで自信のタイプは出さない', () => {
    expect(confidenceOf([trial(), trial()])).toBeNull();
  });

  it('輪の外が多ければ自信過剰、輪が大きすぎれば慎重', () => {
    const many = (o: Partial<Trial>) => Array.from({ length: 10 }, () => trial(o));
    expect(confidenceOf(many({ gap: 9, ring: 3 }))).toBe('over');
    expect(confidenceOf(many({ gap: 3, ring: 20 }))).toBe('under');
    expect(confidenceOf(many({ gap: 5, ring: 8 }))).toBe('fit');
  });

  it('ばらつきに埋もれた偏りは、クセと言わない', () => {
    const noisy = [12, -11, 10, -12, 9, -7].map((bias) => trial({ bias, gap: Math.abs(bias) }));
    const steady = [6, 7, 5, 8, 6, 7].map((bias) => trial({ bias, gap: bias }));
    expect(summarize(noisy).biasClear).toBe(false);
    expect(summarize(steady)).toMatchObject({ biasClear: true, bias: 6.5 });
  });

  it('上達は20回たまってから、最初と最近の10回で比べる', () => {
    expect(progress(Array.from({ length: 19 }, () => trial()))).toBeNull();
    const t = [...Array.from({ length: 10 }, () => trial({ gap: 10 })), ...Array.from({ length: 12 }, () => trial({ gap: 4 }))];
    expect(progress(t)).toEqual({ first: 10, last: 4 });
  });
});

describe('保存', () => {
  it('壊れた記録や、知らない版の記録では初期状態に戻す', () => {
    expect(parseSave('{oops')).toEqual(emptySave());
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave('{"v":99}')).toEqual(emptySave());
  });

  it('読めない記録だけを捨てて、残りは活かす', () => {
    const good = trial();
    const s = parseSave(
      JSON.stringify({ v: 1, trials: [good, { g: 'なぞ', gap: 1 }, null, { ...good, gap: null }], daily: { '2026-12-25': five(50), '2026-12-26': 3, '2026-12-27': [{}], x: [] } }),
    );
    expect(s.trials).toEqual([good]);
    expect(Object.keys(s.daily)).toEqual(['2026-12-25']);
    expect(parseSave(JSON.stringify({ v: 1, daily: null })).daily).toEqual({});
  });

  it('あとから増えた設定項目は、初期値で補う', () => {
    const s = parseSave(JSON.stringify({ v: 1, onboarded: true, settings: { sound: false } }));
    expect(s.settings).toEqual({ sound: false, haptics: true, skipColor: false, reminder: null });
    expect(s.pita).toEqual({});
    expect(s.trials).toEqual([]);
    expect(excludedGames(s.settings)).toEqual(['sound']);
  });

  it('記録は1ゲーム200回まで。最初の10回と、ほかのゲームの記録は残る', () => {
    let t: Trial[] = [trial({ g: 'cut', at: -1 })];
    for (let i = 0; i < 230; i++) t = appendTrial(t, trial({ at: i }));
    const mine = t.filter((x) => x.g === 'clock').map((x) => x.at);
    expect(mine).toHaveLength(200);
    expect(mine.slice(0, 11)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 40]);
    expect(mine.at(-1)).toBe(229);
    expect(t.filter((x) => x.g === 'cut')).toHaveLength(1);
  });
});

const five = (score: number): DailyTrial[] => Array.from({ length: 5 }, () => ({ g: 'clock', gap: 5, ring: 8, score, caught: true }));
const saved = (o: Partial<Save>): Save => ({ ...emptySave(), ...o });

describe('前の日の絵', () => {
  it('遊べるのは第1回からきょうまで。ありえない日付は受けつけない', () => {
    expect(isPlayable('2026-12-25', '2027-01-03')).toBe(true);
    expect(isPlayable('2027-01-03', '2027-01-03')).toBe(true);
    for (const bad of ['2026-12-24', '2027-01-04', '2027-02-30', 'x', '2026-12-25T00']) expect(isPlayable(bad, '2027-01-03')).toBe(false);
  });

  it('月と年をまたいで日付をずらせる', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('まだ刷っていない、いちばん新しい日をすすめる', () => {
    const daily = { '2026-12-27': five(50), '2026-12-26': five(50).slice(0, 2) };
    expect(unprintedDay(saved({ daily }), '2026-12-28')).toBe('2026-12-26');
    expect(unprintedDay(saved({}), '2026-12-25')).toBeNull();
  });
});

describe('いつもの自分とくらべる', () => {
  it('ピタリの通算は、数えはじめる前の記録も引きつぐ', () => {
    const trials = [trial({ gap: 1 }), trial({ gap: 2 }), trial({ gap: 3 }), trial({ g: 'cut', gap: 0.1 })];
    expect(pitaCount(saved({ trials }), 'clock')).toBe(2);
    expect(pitaCount(saved({ trials, pita: { clock: 9 } }), 'clock')).toBe(9);
  });

  it('いま遊んだ5問は、いつもの点にふくめない', () => {
    const before = Array.from({ length: 6 }, () => trial({ score: 40 }));
    const now = Array.from({ length: 5 }, () => trial({ score: 100 }));
    expect(usualScore(saved({ trials: [...before, ...now] }), 'clock', 5)).toBe(40);
    expect(usualScore(saved({ trials: now }), 'clock', 5)).toBeNull();
  });

  it('きょうの5問は、ほかの日が3枚たまってから、途中の日を除いてくらべる', () => {
    const daily: Save['daily'] = { '2026-12-25': five(40), '2026-12-26': five(50), '2026-12-28': five(99) };
    expect(usualDaily(saved({ daily }), '2026-12-28')).toBeNull();
    daily['2026-12-27'] = five(60);
    daily['2026-12-29'] = five(0).slice(0, 3);
    expect(usualDaily(saved({ daily }), '2026-12-28')).toBe(50);
    expect(averageOf([])).toBe(0);
  });

  it('次のれんしゅうには、目安に対していちばんズレたゲームをすすめる', () => {
    // まっぷたつは目安が小さいので、同じズレでも重い
    expect(weakest([{ g: 'clock', gap: 9 }, { g: 'cut', gap: 8 }, { g: 'sound', gap: 10 }])).toBe('cut');
  });
});

describe('輪へのひとこと', () => {
  const rounds = (gap: number, ring: number) => Array.from({ length: 5 }, () => ({ g: 'clock' as const, gap, ring, caught: gap <= ring }));

  it('ちぢめていない輪を、じょうずとは言わない', () => {
    expect(ringComment(rounds(18, 30))).toContain('もっと自分を信じていい');
    expect(ringComment(rounds(2, 12))).toContain('もっと自分を信じていい');
    expect(ringComment(rounds(6, 10))).toContain('じょうず');
    expect(ringComment(rounds(12, 5))).toContain('疑ってみて');
  });
});

describe('お知らせ', () => {
  const on = (daily: Save['daily'] = {}) => saved({ daily, settings: { ...emptySave().settings, reminder: '20:00' } });

  it('はじめは切ってある', () => {
    expect(reminderTimes(emptySave(), new Date(2026, 11, 26, 9))).toEqual([]);
  });

  it('過ぎた時刻と、もう刷った日は知らせない。2週間で止まる', () => {
    const morning = reminderTimes(on(), new Date(2026, 11, 26, 9));
    expect(morning).toHaveLength(14);
    expect(morning[0]).toEqual(new Date(2026, 11, 26, 20));
    expect(morning.at(-1)).toEqual(new Date(2027, 0, 8, 20));
    expect(reminderTimes(on(), new Date(2026, 11, 26, 21))[0]).toEqual(new Date(2026, 11, 27, 20));
    expect(reminderTimes(on({ '2026-12-26': five(50) }), new Date(2026, 11, 26, 9))[0]).toEqual(new Date(2026, 11, 27, 20));
  });
});
