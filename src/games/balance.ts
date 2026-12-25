import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { blob, dist, pointInPolygon, polygonArea, polygonCentroid } from '../draw/geometry';
import { INK, W, circle, clamp, halftone, lerp, polygon, print, text, truthMark, youMark, type Pt } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export interface Weight extends Pt {
  r: number;
}
export interface BalancePuzzle {
  shape: Pt[];
  weights: Weight[];
}

const TOL = 8;
/** おもりは、板の同じ面積の何倍の重さか */
const HEAVY = 4;

export function centerOfMass(p: BalancePuzzle): Pt {
  const c = polygonCentroid(p.shape);
  let m = Math.abs(polygonArea(p.shape));
  let x = c.x * m;
  let y = c.y * m;
  for (const w of p.weights) {
    const extra = (HEAVY - 1) * Math.PI * w.r ** 2;
    m += extra;
    x += w.x * extra;
    y += w.y * extra;
  }
  return { x: x / m, y: y / m };
}

export function makeBalance(rng: Rng, level: number): BalancePuzzle {
  const k = progressOf(level);
  const shape = blob(rng, W / 2, 215, 140, lerp(0.22, 0.5, k));
  const weights: Weight[] = [];
  const want = level >= 7 ? 2 : level >= 4 ? 1 : 0;
  for (let i = 0; weights.length < want && i < 4000; i++) {
    const r = lerp(30, 18, i / 4000) * (want === 2 && weights.length ? 0.75 : 1);
    const q = { x: rng.range(50, W - 50), y: rng.range(80, 350), r };
    const inside = Array.from({ length: 12 }, (_, a) => ({ x: q.x + Math.cos((a * Math.PI) / 6) * (r + 5), y: q.y + Math.sin((a * Math.PI) / 6) * (r + 5) }));
    if (inside.every((c) => pointInPolygon(c, shape)) && weights.every((w) => dist(w, q) > w.r + r + 30)) weights.push(q);
  }
  return { shape, weights };
}

const sizeOf = (p: BalancePuzzle) => Math.sqrt(Math.abs(polygonArea(p.shape)));

export function judgeBalance(p: BalancePuzzle, a: Pt): Verdict {
  const c = centerOfMass(p);
  return { gap: (dist(a, c) / sizeOf(p)) * 100, bias: ((a.x - c.x) / sizeOf(p)) * 100 };
}

export const balance: GameDef = {
  id: 'balance',
  name: '重さのまんなか',
  sense: '空間・重さ',
  how: 'この板を指1本で支えるなら、どこ? つりあう一点をタップ。',
  tol: TOL,
  unit: '％',
  revealTime: 1.7,
  twists: [
    { level: 4, label: 'おもり入り' },
    { level: 7, label: 'おもり2つ' },
  ],
  habit: (b) => `重さの中心を${Math.abs(b).toFixed(1)}%${b > 0 ? '右' : '左'}に感じるクセ`,
  createScene(rng, level, host) {
    const p = makeBalance(rng, level);
    const c = centerOfMass(p);
    let you: Pt | null = null;
    const actions = () => host.actions([{ label: 'ここで支える', primary: true, disabled: !you, run: () => host.submit() }]);
    const place = (q: Pt) => {
      if (!you) buzz('light');
      you = { x: clamp(q.x, 20, W - 20), y: clamp(q.y, 20, 420) };
      actions();
    };
    return {
      dark: () => false,
      start() {
        host.prompt(p.weights.length ? '濃い丸は、板の4倍重いおもり。どこで支える?' : '板がつりあう一点をタップ');
        actions();
      },
      down: place,
      move: place,
      ringAt: (q) => (dist(q, you!) / sizeOf(p)) * 100,
      verdict: () => judgeBalance(p, you!),
      explain: () => {
        const v = judgeBalance(p, you!);
        if (v.gap < 2) return 'ぐらりともしない。ほぼ完璧なつりあい';
        const dx = c.x - you!.x;
        const dy = c.y - you!.y;
        const side = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? '右' : '左') : dy > 0 ? '手前' : '奥';
        return `板は${side}へかたむいた。中心は${v.gap.toFixed(1)}%${side}寄り`;
      },
      draw(g, f) {
        const reveal = f.phase === 'reveal';
        const tilt = () => {
          if (!reveal) return;
          // 支点を中心に、重いほうへ板がかたむく(その方向に縮めて奥行きを出す)
          const v = judgeBalance(p, you!);
          const th = Math.atan2(c.y - you!.y, c.x - you!.x);
          const amount = clamp(v.gap / (TOL * 2), 0, 1) * 0.34;
          const t = clamp((f.t - 0.3) / 1.3, 0, 1);
          const sway = f.t < 0.3 ? 0 : amount * (1 - Math.exp(-5 * t) * Math.cos(t * 13));
          g.translate(you!.x, you!.y);
          g.rotate(th);
          g.scale(1 - sway, 1);
          g.rotate(-th);
          g.translate(-you!.x, -you!.y);
        };
        g.save();
        tilt();
        g.save();
        g.translate(6, 8);
        polygon(g, p.shape);
        g.fillStyle = INK.line;
        g.fill();
        g.restore();
        polygon(g, p.shape);
        g.fillStyle = INK.sheet;
        g.fill();
        g.fillStyle = halftone(g, INK.blue, 8, 2);
        g.fill();
        g.strokeStyle = INK.ink;
        g.lineWidth = 3.5;
        g.stroke();
        for (const w of p.weights) {
          g.fillStyle = INK.ink;
          circle(g, w.x, w.y, w.r);
          g.fill();
          text(g, '重', w.x, w.y, w.r * 0.8, INK.sheet, { weight: 700 });
        }
        g.restore();
        if (you) {
          const q = you;
          if (f.phase !== 'play')
            print(g, false, () => {
              g.fillStyle = INK.yellow;
              circle(g, q.x, q.y, (f.ring / 100) * sizeOf(p));
              g.fill();
            });
          g.fillStyle = INK.sheet;
          circle(g, q.x, q.y, 14);
          g.fill();
          youMark(g, q.x, q.y, 11, INK.pink);
        }
        if (reveal && f.t > 0.7) {
          g.save();
          tilt();
          g.globalAlpha = clamp((f.t - 0.7) / 0.3, 0, 1);
          g.fillStyle = INK.sheet;
          circle(g, c.x, c.y, 15);
          g.globalAlpha *= 0.75;
          g.fill();
          g.globalAlpha = clamp((f.t - 0.7) / 0.3, 0, 1);
          truthMark(g, c.x, c.y, 13, INK.blue);
          g.restore();
        }
      },
    };
  },
};
