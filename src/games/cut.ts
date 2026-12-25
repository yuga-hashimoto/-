import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { areaRatio, blob, dist, solveCut } from '../draw/geometry';
import { DISPLAY, H, INK, W, clamp, easeInOut, halftone, lerp, polygon, print, ruler, rulerRing, text, type G, type Pt } from '../draw/ink';
import { RING_MAX } from '../core/scoring';
import { progressOf, type GameDef, type Verdict } from './types';

export interface CutPuzzle {
  shapes: Pt[][];
  /** 小さいほうの面積の割合(%) */
  target: number;
}
export interface CutLine {
  n: Pt;
  c: number;
}

const TOL = 4;

export function makeCut(rng: Rng, level: number): CutPuzzle {
  const k = progressOf(level);
  const wobble = lerp(0.2, 0.46, k);
  if (level >= 7) {
    return { shapes: [blob(rng, 118, 118, 84, wobble), blob(rng, 246, 292, 80, wobble)], target: 50 };
  }
  return { shapes: [blob(rng, W / 2, 200, 138, wobble)], target: level >= 4 ? rng.pick([25, 30, 40]) : 50 };
}

export function lineOf(a: Pt, b: Pt): CutLine {
  const d = dist(a, b) || 1;
  const n = { x: -(b.y - a.y) / d, y: (b.x - a.x) / d };
  return { n, c: n.x * a.x + n.y * a.y };
}

/** 線の n 側にある面積(%)。図形ごと */
export const sides = (p: CutPuzzle, l: CutLine) => p.shapes.map((s) => areaRatio(s, l.n, l.c) * 100);

export function judgeCut(p: CutPuzzle, l: CutLine): Verdict {
  const s = sides(p, l);
  const gap = s.reduce((sum, v) => sum + Math.abs(Math.min(v, 100 - v) - p.target), 0) / s.length;
  // 「左右どちらを大きく切るか」のクセ。縦に近い半分切りのときだけ意味がある
  const vertical = Math.abs(l.n.x) > 0.7;
  const left = l.n.x > 0 ? 100 - s[0] : s[0];
  return { gap, bias: p.shapes.length === 1 && p.target === 50 && vertical ? left - 50 : null };
}

/** お手本の線。1枚なら同じ向きのまま、2枚なら両方を同時に半分にできる線を探す */
export function idealCut(p: CutPuzzle, l: CutLine): CutLine {
  if (p.shapes.length === 1) {
    const [v] = sides(p, l);
    const ratio = (v <= 50 ? p.target : 100 - p.target) / 100;
    return { n: l.n, c: solveCut(p.shapes[0], l.n, ratio) };
  }
  const base = Math.atan2(l.n.y, l.n.x);
  const at = (th: number): CutLine & { off: number } => {
    const n = { x: Math.cos(th), y: Math.sin(th) };
    const c = solveCut(p.shapes[0], n, 0.5);
    return { n, c, off: areaRatio(p.shapes[1], n, c) - 0.5 };
  };
  // 1枚目を半分にしたまま線を回すと、半回転で2枚目の過不足が必ず入れかわる。
  // その入れかわりのうち、引いた線の向きにいちばん近いものを二分探索でつめる
  const step = Math.PI / 90;
  for (let i = 0; i < 45; i++) {
    for (const from of [base + i * step, base - (i + 1) * step]) {
      let lo = from;
      let hi = from + step;
      const sign = Math.sign(at(lo).off);
      if (sign === Math.sign(at(hi).off)) continue;
      for (let k = 0; k < 20; k++) {
        const mid = (lo + hi) / 2;
        if (Math.sign(at(mid).off) === sign) lo = mid;
        else hi = mid;
      }
      return at(lo);
    }
  }
  return l;
}

export const cut: GameDef = {
  id: 'cut',
  name: 'まっぷたつ',
  sense: '空間・面積',
  how: '指で線を引いて、かたちを指定の大きさに切り分けて。',
  tol: TOL,
  unit: 'ポイント',
  revealTime: 1.4,
  twists: [
    { level: 4, label: 'かたよった割合' },
    { level: 7, label: '2枚いっぺんに' },
  ],
  habit: (b) => `半分に切ると、${b > 0 ? '左' : '右'}が${Math.abs(b).toFixed(1)}ポイント大きくなるクセ`,
  createScene(rng, level, host) {
    const p = makeCut(rng, level);
    let from: Pt | null = null;
    let to: Pt | null = null;
    let ideal: CutLine | null = null;
    const line = () => lineOf(from!, to!);
    const valid = () => {
      if (!from || !to || dist(from, to) < 30) return false;
      return sides(p, line()).every((v) => v > 0.5 && v < 99.5);
    };
    const actions = () => host.actions([{ label: 'ここで切る', primary: true, disabled: !valid(), run: () => host.submit() }]);
    const half = (g: G, l: CutLine, side: 1 | -1) => {
      const t = { x: -l.n.y, y: l.n.x };
      const o = { x: l.n.x * l.c, y: l.n.y * l.c };
      const k = 900;
      polygon(g, [
        { x: o.x + t.x * k, y: o.y + t.y * k },
        { x: o.x - t.x * k, y: o.y - t.y * k },
        { x: o.x - t.x * k + l.n.x * side * k, y: o.y - t.y * k + l.n.y * side * k },
        { x: o.x + t.x * k + l.n.x * side * k, y: o.y + t.y * k + l.n.y * side * k },
      ]);
    };
    const paint = (g: G) => {
      for (const s of p.shapes) {
        polygon(g, s);
        g.fillStyle = INK.sheet;
        g.fill();
        g.fillStyle = halftone(g, INK.blue, 8, 2.3);
        g.fill();
        g.strokeStyle = INK.ink;
        g.lineWidth = 3.5;
        g.stroke();
      }
    };
    const drawLine = (g: G, l: CutLine, color: string, w: number, o = 1) => {
      const t = { x: -l.n.y, y: l.n.x };
      const m = { x: l.n.x * l.c, y: l.n.y * l.c };
      print(g, false, () => {
        g.globalAlpha = o;
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(m.x - t.x * 900, m.y - t.y * 900);
        g.lineTo(m.x + t.x * 900, m.y + t.y * 900);
        g.stroke();
      });
    };
    return {
      dark: () => false,
      start() {
        host.prompt(
          p.shapes.length > 1
            ? '1本の線で、2枚とも半分ずつに切って'
            : p.target === 50
              ? 'ぴったり半分になる線を引いて'
              : `小さいほうが${p.target}%になる線を引いて`,
        );
        actions();
      },
      down(q) {
        from = q;
        to = null;
      },
      move(q) {
        if (from) to = q;
      },
      up() {
        if (valid()) buzz('light');
        actions();
      },
      ringAt: (q) => rulerRing(q, TOL * RING_MAX),
      verdict: () => judgeCut(p, line()),
      explain: () => {
        const s = sides(p, line()).map((v) => Math.min(v, 100 - v));
        if (s.length > 1) return `小さいほうは ${s.map((v) => `${v.toFixed(1)}%`).join(' と ')}(目標はどちらも50%)`;
        return `${s[0].toFixed(1)}% と ${(100 - s[0]).toFixed(1)}%。目標は ${p.target}% と ${100 - p.target}%`;
      },
      reveal() {
        ideal = idealCut(p, line());
      },
      draw(g, f) {
        const small = f.phase !== 'play';
        g.save();
        if (small) {
          g.translate(W / 2, 4);
          g.scale(0.72, 0.72);
          g.translate(-W / 2, 0);
        }
        if (f.phase === 'reveal') {
          const l = line();
          const open = easeInOut(f.t / 0.5) * 9;
          const s = sides(p, l);
          for (const side of [1, -1] as const) {
            g.save();
            g.translate(l.n.x * side * open, l.n.y * side * open);
            g.save();
            half(g, l, side);
            g.clip();
            paint(g);
            g.restore();
            g.restore();
          }
          if (ideal) {
            g.save();
            g.beginPath();
            g.rect(0, 0, W, 400);
            g.clip();
            drawLine(g, ideal, INK.blue, 5, easeInOut((f.t - 0.5) / 0.4));
            g.restore();
          }
          p.shapes.forEach((shape, i) => {
            const cx = shape.reduce((a, q) => a + q.x, 0) / shape.length;
            const cy = shape.reduce((a, q) => a + q.y, 0) / shape.length;
            const off = l.n.x * cx + l.n.y * cy - l.c;
            const reach = p.shapes.length > 1 ? 42 : 66;
            const o = easeInOut((f.t - 0.3) / 0.3);
            for (const side of [1, -1] as const) {
              const v = side === 1 ? s[i] : 100 - s[i];
              const x = clamp(cx - l.n.x * off + l.n.x * side * reach, 40, W - 40);
              const y = cy - l.n.y * off + l.n.y * side * reach;
              g.save();
              g.globalAlpha = o;
              g.fillStyle = INK.sheet;
              g.beginPath();
              g.roundRect(x - 38, y - 17, 76, 34, 8);
              g.fill();
              text(g, `${v.toFixed(1)}%`, x, y, 21, INK.ink, { font: DISPLAY });
              g.restore();
            }
          });
        } else {
          paint(g);
          if (from && to) {
            g.save();
            g.beginPath();
            g.rect(0, 0, W, small ? 400 : H);
            g.clip();
            drawLine(g, line(), INK.pink, 6);
            g.restore();
          }
        }
        g.restore();
        if (small) {
          const v = judgeCut(p, line());
          const s = sides(p, line());
          const mean = s.reduce((a, x) => a + Math.min(x, 100 - x), 0) / s.length;
          ruler(g, {
            y: 354,
            ring: f.ring,
            ringMax: TOL * RING_MAX,
            reveal: f.phase === 'reveal' ? (f.t - 0.4) / 0.8 : 0,
            offset: (mean >= p.target ? 1 : -1) * v.gap,
            left: '← もっと小さく',
            right: 'もっと大きく →',
          });
        }
      },
    };
  },
};
