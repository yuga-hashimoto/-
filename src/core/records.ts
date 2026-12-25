import { GAMES } from '../games';
import type { GameId } from '../games/ids';
import { DAILY_COUNT, addDays, dayNumber } from './daily';
import { RING_MAX, gradeOf } from './scoring';
import type { DailyTrial, Save } from './store';

const mean = (a: readonly number[]) => a.reduce((s, x) => s + x, 0) / a.length;

export const isPita = (g: GameId, gap: number) => gradeOf(gap, GAMES[g].tol) === 'pita';

/** 通算の「ピタリ!」。数えはじめる前の記録は、残っている回答から数える */
export const pitaCount = (s: Save, g: GameId): number => s.pita[g] ?? s.trials.filter((t) => t.g === g && isPita(g, t.gap)).length;

/** 目安に対するズレの平均。0 = ぴったり、3 = めいっぱい */
export const driftOf = (trials: readonly { g: GameId; gap: number }[]): number =>
  trials.length ? mean(trials.map((t) => Math.min(3, t.gap / GAMES[t.g].tol))) : 0;

export const averageOf = (trials: readonly { score: number }[]): number => (trials.length ? Math.round(mean(trials.map((t) => t.score))) : 0);

const MIN_USUAL = 5;

/** そのゲームの、いつもの点。直前の skip 問を除いた最近20問の平均。少なければ null */
export function usualScore(s: Save, g: GameId, skip: number): number | null {
  const all = s.trials.filter((t) => t.g === g);
  const before = all.slice(0, all.length - skip).slice(-20);
  return before.length < MIN_USUAL ? null : averageOf(before);
}

export const isDone = (t: readonly DailyTrial[] | undefined): boolean => (t?.length ?? 0) >= DAILY_COUNT;

/** ほかの日の、いつものピタリ度。最近10枚の平均。3枚たまるまでは null */
export function usualDaily(s: Save, date: string): number | null {
  const others = Object.keys(s.daily)
    .filter((k) => k !== date && isDone(s.daily[k]))
    .sort()
    .slice(-10);
  return others.length < 3 ? null : Math.round(mean(others.map((k) => averageOf(s.daily[k]))));
}

/** きょうより前で、まだ刷り終えていないいちばん新しい日 */
export function unprintedDay(s: Save, today: string): string | null {
  for (let k = addDays(today, -1); dayNumber(k) >= 1; k = addDays(k, -1)) if (!isDone(s.daily[k])) return k;
  return null;
}

/** いちばんズレていたゲーム。次のれんしゅうにすすめる */
export const weakest = (trials: readonly { g: GameId; gap: number }[]): GameId =>
  trials.reduce((a, b) => (b.gap / GAMES[b.g].tol > a.gap / GAMES[a.g].tol ? b : a)).g;

/** 5問ぶんの輪の置きかたへの、ひとこと */
export function ringComment(trials: readonly Pick<DailyTrial, 'g' | 'gap' | 'ring' | 'caught'>[]): string {
  const hit = trials.filter((t) => t.caught).length;
  if (hit <= trials.length * 0.4) return '輪が小さすぎたみたい。自分の感覚を、すこし疑ってみて';
  // ズレにくらべて大きすぎる輪と、ほとんどちぢめていない輪
  const wide = trials.filter((t) => t.caught && (t.ring > Math.max(t.gap, 0.5) * 3 || t.ring > GAMES[t.g].tol * RING_MAX * 0.75)).length;
  if (wide > trials.length / 2) return 'もっと自分を信じていい。輪をちぢめれば、点がのびます';
  return '自信のかけ方がじょうず。自分の感覚をよくわかっています';
}
