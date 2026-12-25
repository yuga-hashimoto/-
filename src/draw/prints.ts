import { DAILY_COUNT, dayNumber } from '../core/daily';
import { Rng, hashSeed } from '../core/rng';
import { ringPoints } from '../core/scoring';
import type { DailyTrial } from '../core/store';
import { GAMES } from '../games';
import type { GameId } from '../games/ids';
import { INK, clamp, halftone, lerp, snap, type G } from './ink';
import { SPECIALS, SUBJECTS, type Part, type Subject } from './subjects';

/** 刷り上がった1枚の大きさ。絵は中央の 300×300 */
export const SHEET = 340;
const PAD = 20;

/** その日の絵。ひとまわりするまで同じ絵は出ない */
export function subjectOf(date: string): Subject {
  const special = SPECIALS[date.slice(5)];
  if (special) return special;
  const n = dayNumber(date) - 1;
  const lap = Math.floor(n / SUBJECTS.length);
  return new Rng(hashSeed(`zuretore-prints-${lap}`)).shuffle(SUBJECTS)[n - lap * SUBJECTS.length];
}

/** 出来ばえの呼び名。低くても、だめとは言わない */
export function finishOf(trials: readonly DailyTrial[]): string {
  const avg = trials.reduce((s, t) => s + t.score, 0) / (trials.length || 1);
  if (avg >= 80) return '会心の刷り';
  if (avg >= 65) return 'よい刷り';
  if (avg >= 45) return '味のある刷り';
  return '大胆な刷り';
}

type Plate = Pick<DailyTrial, 'g' | 'gap' | 'ring' | 'caught'>;

/** ピンクの版のずれ(絵の座標)。目安ぶんのズレで 8 */
export const shiftOf = (t: { g: GameId; gap: number }) => Math.min(3, t.gap / GAMES[t.g].tol) * 8;

const paths = new Map<string, Path2D>();
function path(d: string): Path2D {
  let p = paths.get(d);
  if (!p) paths.set(d, (p = new Path2D(d)));
  return p;
}

/** 地の模様。日ごとに変わり、まだ刷っていない紙にも見えている */
function ground(g: G, rng: Rng): void {
  const kind = rng.int(0, 5);
  g.save();
  g.globalAlpha = 0.13;
  g.strokeStyle = g.fillStyle = INK.blue;
  g.beginPath();
  if (kind === 0) {
    const x = rng.pick([60, 150, 240]);
    for (let i = 0; i < 24; i += 2) {
      const a = (i / 24) * Math.PI * 2;
      const b = ((i + 1) / 24) * Math.PI * 2;
      g.moveTo(x, 150);
      g.lineTo(x + Math.cos(a) * 420, 150 + Math.sin(a) * 420);
      g.lineTo(x + Math.cos(b) * 420, 150 + Math.sin(b) * 420);
    }
    g.fill();
  } else if (kind === 1) {
    for (let y = 0; y < 300; y += 30) for (let x = 0; x < 300; x += 30) if ((x + y) % 60 === 0) g.rect(x, y, 30, 30);
    g.fill();
  } else if (kind === 2) {
    for (let x = 0; x < 300; x += 40) g.rect(x, 0, 20, 300);
    g.fill();
  } else if (kind === 3) {
    g.lineWidth = 7;
    for (let y = 10; y < 320; y += 24) {
      g.moveTo(-10, y);
      for (let x = -10; x < 310; x += 40) {
        g.quadraticCurveTo(x + 10, y - 14, x + 20, y);
        g.quadraticCurveTo(x + 30, y + 14, x + 40, y);
      }
    }
    g.stroke();
  } else if (kind === 4) {
    g.lineWidth = 6;
    for (let r = 20; r < 420; r += 22) {
      g.moveTo(150 + r, 300);
      g.arc(150, 300, r, 0, Math.PI, true);
    }
    g.stroke();
  } else {
    for (let y = 15; y < 300; y += 30) {
      for (let x = y % 60 === 15 ? 15 : 30; x < 300; x += 30) {
        g.moveTo(x + 6, y);
        g.arc(x, y, 6, 0, Math.PI * 2);
      }
    }
    g.fill();
  }
  g.restore();
}

/** 断ち落としの目印と、1問ごとの色のたしかめ(黄=輪の中、ピンクと青のはなれ=ズレ) */
function margin(g: G, trials: readonly (Plate | undefined)[], count: number): void {
  g.save();
  g.strokeStyle = INK.ink;
  g.lineWidth = 1.2;
  g.beginPath();
  for (const [x, y, sx, sy] of [[PAD, PAD, -1, -1], [SHEET - PAD, PAD, 1, -1], [PAD, SHEET - PAD, -1, 1], [SHEET - PAD, SHEET - PAD, 1, 1]]) {
    g.moveTo(x + sx * 4, y);
    g.lineTo(x + sx * 15, y);
    g.moveTo(x, y + sy * 4);
    g.lineTo(x, y + sy * 15);
  }
  g.stroke();
  g.globalCompositeOperation = 'multiply';
  const dot = (x: number, r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(x, SHEET - PAD / 2, r, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < DAILY_COUNT; i++) {
    const x = SHEET / 2 + (i - (DAILY_COUNT - 1) / 2) * 30;
    const t = i < count ? trials[i] : undefined;
    if (!t) {
      dot(x, 2.5, INK.line);
      continue;
    }
    if (t.caught) dot(x, 7.5, INK.yellow);
    dot(x, 4, INK.pink);
    dot(x + shiftOf(t) * 0.45, 4, INK.blue);
  }
  g.restore();
}

export interface PrintOptions {
  /** 刷りはじめてからの秒数。省くと刷り上がり */
  t?: number;
  /** この番号より前は、はじめから刷ってあるものとする */
  from?: number;
  marks?: boolean;
}

export const PRESS_TIME = 0.55;

/** 1枚を (0,0) から size×size に刷る。まだ答えていない部分は白いまま */
export function drawPrint(g: G, size: number, date: string, trials: readonly (Plate | undefined)[], o: PrintOptions = {}): void {
  const s = subjectOf(date);
  const rng = new Rng(hashSeed(`zuretore-print-${date}`));
  const flip = !SPECIALS[date.slice(5)] && rng.next() < 0.5;
  const dirs = Array.from({ length: DAILY_COUNT }, () => rng.range(0, Math.PI * 2));
  const marks = o.marks ?? true;
  g.save();
  g.scale(size / SHEET, size / SHEET);
  g.fillStyle = INK.sheet;
  g.fillRect(0, 0, SHEET, SHEET);
  if (marks) margin(g, trials, o.t === undefined ? DAILY_COUNT : (o.from ?? 0) + Math.floor(o.t / PRESS_TIME));
  const pad = marks ? PAD : 0;
  const k = (SHEET - pad * 2) / 300;
  g.translate(pad, pad);
  g.scale(k, k);
  g.beginPath();
  g.rect(0, 0, 300, 300);
  g.clip();
  ground(g, rng);
  if (flip) {
    g.translate(300, 0);
    g.scale(-1, 1);
  }
  const order = s.order ?? [0, 1, 2, 3, 4];
  s.parts.forEach((part, at) => {
    const i = order.indexOf(at);
    const t = trials[i];
    if (!t) return;
    const u = o.t === undefined ? 1 : clamp((o.t - Math.max(0, i - (o.from ?? 0)) * PRESS_TIME) / PRESS_TIME, 0, 1);
    const done = i < (o.from ?? 0) || u >= 1;
    if (!done && u <= 0) return;
    const far = shiftOf(t);
    const d = done ? far : lerp(90, far, snap(u));
    const fill = (p: string | undefined, style: string | CanvasPattern) => {
      if (!p) return;
      g.fillStyle = style;
      g.fill(path(p));
    };
    const line = (p: string | undefined, color: string) => {
      if (!p) return;
      g.strokeStyle = color;
      g.lineWidth = 5;
      g.lineCap = g.lineJoin = 'round';
      g.stroke(path(p));
    };
    const ghost = !part.p && !part.pd && !part.top;
    // 輪が小さいほど、黄色が濃く刷れる
    const strong = ringPoints(t.ring, GAMES[t.g].tol) >= 10;
    const press = (q: Part) => {
      g.save();
      g.globalCompositeOperation = 'multiply';
      if (t.caught) fill(q.y, strong ? INK.yellow : halftone(g, INK.yellow, 7, 2.7));
      g.save();
      g.translate(Math.cos(dirs[i]) * d, Math.sin(dirs[i]) * d);
      fill(q.p, INK.pink);
      fill(q.pd, halftone(g, INK.pink, 7, 2));
      if (ghost) {
        // ピンクの面がない部分にも、ズレがわかるだけのピンクを刷る
        fill(q.bd ?? q.b, halftone(g, INK.pink, 7, 1.3));
        line(q.l, INK.pink);
      }
      g.restore();
      fill(q.b, INK.blue);
      fill(q.bd, halftone(g, INK.blue, 7, 2));
      line(q.l, INK.blue);
      g.restore();
    };
    g.save();
    if (!done) g.globalAlpha = clamp(u * 3, 0, 1);
    fill(part.k, INK.sheet);
    press(part);
    fill(part.w, INK.sheet);
    if (part.top) press(part.top);
    g.restore();
  });
  g.restore();
}
