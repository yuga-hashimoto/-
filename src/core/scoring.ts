/**
 * 採点。1問 100 点 = 正確さ 70 点 + 自信の輪 30 点。
 *
 * gap  : 正解とのズレ(ゲームごとの単位、％ や ポイント)
 * tol  : そのゲームでの「ふつうの人のズレ」の目安
 * ring : 自分で置いた自信の輪の半径(gap と同じ単位)
 *
 * 輪は「正解が入っていれば、小さいほど高得点。外れたら 0 点」。
 * 自分の誤差を正直に見積もったときに期待値が最大になる。
 */
export const RING_MAX = 3;
export const ACCURACY_POINTS = 70;
export const RING_POINTS = 30;

export interface Score {
  total: number;
  accuracy: number;
  ring: number;
  caught: boolean;
}

export function ringPoints(ring: number, tol: number): number {
  const ratio = Math.min(1, Math.max(0, ring / (RING_MAX * tol)));
  return Math.round(RING_POINTS * (1 - ratio));
}

export function scoreTrial(gap: number, ring: number, tol: number): Score {
  const accuracy = Math.round(ACCURACY_POINTS * 2 ** (-Math.max(0, gap) / tol));
  const caught = gap <= ring;
  const rp = caught ? ringPoints(ring, tol) : 0;
  return { total: accuracy + rp, accuracy, ring: rp, caught };
}

export type Grade = 'pita' | 'near' | 'slight' | 'off' | 'far';

export function gradeOf(gap: number, tol: number): Grade {
  const r = gap / tol;
  if (r <= 0.2) return 'pita';
  if (r <= 0.55) return 'near';
  if (r <= 1.1) return 'slight';
  if (r <= 2) return 'off';
  return 'far';
}

export const GRADE_LABEL: Record<Grade, string> = {
  pita: 'ピタリ!',
  near: 'ほぼピタ',
  slight: 'ちょいズレ',
  off: 'ズレてる',
  far: '大ズレ',
};

export const LEVEL_MIN = 1;
export const LEVEL_MAX = 10;

/** れんしゅうの結果でレベルを少しずつ動かす。6〜7割の手ごたえに落ちつく */
export function nextLevel(level: number, total: number): number {
  const step = total >= 85 ? 0.5 : total >= 65 ? 0.34 : total < 30 ? -0.34 : total < 45 ? -0.2 : 0;
  return Math.min(LEVEL_MAX, Math.max(LEVEL_MIN, Math.round((level + step) * 100) / 100));
}
