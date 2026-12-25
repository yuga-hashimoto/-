import type { GameId } from '../games/ids';
import { GAME_IDS } from '../games/ids';
import { Rng, hashSeed } from './rng';

/** 第1回の日付(端末のカレンダー日付で数える) */
const EPOCH = Date.UTC(2026, 11, 25);
const DAY = 86_400_000;

/** 後半ほど少しむずかしく */
export const DAILY_LEVELS = [2, 3, 4, 5, 7] as const;
export const DAILY_COUNT = DAILY_LEVELS.length;

export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function dayNumber(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY) + 1;
}

export function dateLabel(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${m}月${d}日`;
}

/** key から n 日ずらした日付 */
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 遊べる日か。第1回からきょうまで */
export const isPlayable = (key: string, today: string): boolean =>
  /^\d{4}-\d\d-\d\d$/.test(key) && addDays(key, 0) === key && key <= today && (key === today || dayNumber(key) >= 1);

/** 2日で10種をひとまわりする。前半5種・後半5種に分けるので、同じ日に重複しない */
export function dailyGames(key: string, excluded: readonly GameId[] = []): GameId[] {
  const n = dayNumber(key);
  const block = Math.floor((n - 1) / 2);
  const order = new Rng(hashSeed(`zuretore-block-${block}`)).shuffle(GAME_IDS);
  const first = (((n - 1) % 2) + 2) % 2 === 0;
  const today = first ? order.slice(0, DAILY_COUNT) : order.slice(DAILY_COUNT);
  const spare = (first ? order.slice(DAILY_COUNT) : order.slice(0, DAILY_COUNT)).filter((g) => !excluded.includes(g));
  return today.map((g) => (excluded.includes(g) ? (spare.shift() ?? g) : g));
}

export function dailySeed(key: string, game: GameId): number {
  return hashSeed(`zuretore-${key}-${game}`);
}
