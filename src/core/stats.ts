import type { GameId } from '../games/ids';

export interface Trial {
  g: GameId;
  at: number;
  gap: number;
  /** 向きのあるズレ。向きを決められないときは null */
  bias: number | null;
  ring: number;
  score: number;
  lv: number;
  m: 'daily' | 'practice';
}

export type Confidence = 'over' | 'fit' | 'under';

export interface Summary {
  n: number;
  gap: number;
  score: number;
  /** 正解を輪でつかまえた割合 0..1 */
  capture: number;
  confidence: Confidence | null;
  bias: number;
  /** ばらつきに対して十分はっきりした「クセ」があるか */
  biasClear: boolean;
}

export const MIN_TRIALS = 5;

const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);

/**
 * 輪の大きさと実際のズレを比べて、自信のかけ方を判定する。
 * 自分の誤差を正直に見積もると、つかまえる割合はおおむね 6〜9 割になる。
 */
export function confidenceOf(trials: readonly { gap: number; ring: number }[]): Confidence | null {
  if (trials.length < MIN_TRIALS) return null;
  const capture = trials.filter((t) => t.gap <= t.ring).length / trials.length;
  if (capture < 0.55) return 'over';
  const g = mean(trials.map((t) => t.gap));
  const r = mean(trials.map((t) => t.ring));
  return r > g * 2.6 ? 'under' : 'fit';
}

export function summarize(trials: readonly Trial[], recent = 20): Summary {
  const t = trials.slice(-recent);
  const signed = t.map((x) => x.bias).filter((x): x is number => x !== null);
  const bias = mean(signed);
  const sd = Math.sqrt(mean(signed.map((x) => (x - bias) ** 2)));
  const se = sd / Math.sqrt(Math.max(1, signed.length));
  return {
    n: t.length,
    gap: mean(t.map((x) => x.gap)),
    score: mean(t.map((x) => x.score)),
    capture: t.length ? t.filter((x) => x.gap <= x.ring).length / t.length : 0,
    confidence: confidenceOf(t),
    bias,
    biasClear: signed.length >= MIN_TRIALS && Math.abs(bias) > Math.max(0.5, se * 1.5),
  };
}

/** はじめの10回と最近の10回の平均ズレ。20回たまるまでは null */
export function progress(trials: readonly Trial[]): { first: number; last: number } | null {
  if (trials.length < 20) return null;
  return { first: mean(trials.slice(0, 10).map((t) => t.gap)), last: mean(trials.slice(-10).map((t) => t.gap)) };
}
