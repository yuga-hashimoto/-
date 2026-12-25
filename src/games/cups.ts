import { sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { RING_MAX } from '../core/scoring';
import { DISPLAY, H, INK, W, clamp, easeInOut, halftone, lerp, print, ruler, rulerRing, text, type G } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export interface Cup {
  /** 満杯になるまでの秒数 */
  fill: number;
  /** 底の半径 ÷ 口の半径。1 ならまっすぐ */
  taper: number;
}
export interface CupsPuzzle {
  cups: Cup[];
  /** 幕がおりる時刻(秒) */
  coverAt: number;
}

const TOL = 12;

export function makeCups(rng: Rng, level: number): CupsPuzzle {
  const k = progressOf(level);
  const n = level >= 5 ? 3 : 2;
  const base = rng.range(4.2, 5.2);
  const ratio = lerp(1.35, 1.6, rng.next());
  const cups = rng.shuffle(
    Array.from({ length: n }, (_, i) => ({ fill: base * ratio ** i, taper: level >= 7 && i !== 1 ? 0.35 : 1 })),
  );
  return { cups, coverAt: Math.min(...cups.map((c) => c.fill)) * lerp(0.45, 0.28, k) };
}

/** 入った水の量 v(1 = 満杯)から、水面の高さ 0..1(あふれたら1超)を求める */
export function waterHeight(v: number, taper: number): number {
  if (v >= 1 || taper === 1) return v;
  const vol = (h: number) => ((taper + (1 - taper) * h) ** 3 - taper ** 3) / (1 - taper ** 3);
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (vol(m) < v) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

export function judgeCups(p: CupsPuzzle, stops: readonly number[]): Verdict {
  const e = stops.map((s, i) => (s / p.cups[i].fill - 1) * 100);
  return {
    gap: e.reduce((s, x) => s + Math.abs(x), 0) / e.length,
    bias: e.reduce((s, x) => s + x, 0) / e.length,
  };
}

const TOP = 96;
const BOTTOM = 272;

export const cups: GameDef = {
  id: 'cups',
  name: 'みえない水',
  sense: '時間 × 分割注意',
  how: 'コップに水がたまる途中で幕がおります。満杯になったと思ったコップからタップして止めて。',
  tol: TOL,
  unit: '％',
  revealTime: 1.7,
  twists: [
    { level: 5, label: 'コップ3つ' },
    { level: 7, label: 'すぼんだコップ' },
  ],
  habit: (b) => (b > 0 ? `水を平均${Math.round(b)}%あふれさせる、待ちすぎのクセ` : `満杯の${Math.round(-b)}%手前で止める、早めのクセ`),
  createScene(rng, level, host) {
    const p = makeCups(rng, level);
    const n = p.cups.length;
    const cw = n === 2 ? 104 : 84;
    const cx = (i: number) => W / 2 + (i - (n - 1) / 2) * (n === 2 ? 150 : 112);
    const stops: number[] = Array(n).fill(0);
    let startAt = 0;
    const done = () => stops.every((s) => s > 0);
    const halt = (i: number) => {
      if (stops[i] || host.now() - startAt < 0.4) return;
      stops[i] = host.now() - startAt;
      sfx.tap();
      buzz('medium');
      if (done()) host.submit();
    };

    const drawCup = (g: G, i: number, v: number) => {
      const c = p.cups[i];
      const x = cx(i);
      const h = BOTTOM - TOP;
      const half = (y: number) => (cw / 2) * (c.taper + (1 - c.taper) * y);
      const level01 = clamp(waterHeight(v, c.taper), 0, 1);
      print(g, false, () => {
        g.fillStyle = INK.blue;
        g.beginPath();
        g.moveTo(x - half(0), BOTTOM);
        g.lineTo(x + half(0), BOTTOM);
        g.lineTo(x + half(level01), BOTTOM - h * level01);
        g.lineTo(x - half(level01), BOTTOM - h * level01);
        g.fill();
        if (v > 1) {
          // あふれた量だけ、ふちから垂れて足もとに広がる
          const over = clamp((v - 1) * 2.2, 0.12, 1);
          for (const s of [-1, 1]) {
            g.beginPath();
            g.roundRect(x + s * (half(1) + 4) - 4, TOP - 3, 8, h * over + 3, 4);
            g.fill();
          }
          g.beginPath();
          g.ellipse(x, BOTTOM + 5, half(1) + 10 * over, 5, 0, 0, Math.PI * 2);
          g.fill();
        }
      });
      g.save();
      g.strokeStyle = INK.ink;
      g.lineWidth = 4;
      g.lineJoin = g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - half(1), TOP);
      g.lineTo(x - half(0), BOTTOM);
      g.lineTo(x + half(0), BOTTOM);
      g.lineTo(x + half(1), TOP);
      g.stroke();
      g.setLineDash([3, 7]);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x - half(1) + 6, TOP);
      g.lineTo(x + half(1) - 6, TOP);
      g.stroke();
      g.restore();
    };

    return {
      dark: () => false,
      busy: () => startAt > 0 && !done(),
      multi: true,
      start: () => host.prompt('タップすると水が出ます。点線が満杯'),
      down(q) {
        if (startAt === 0) {
          startAt = host.now();
          sfx.start();
          host.prompt('満杯になったと思ったコップをタップ');
          return;
        }
        let best = 0;
        for (let i = 1; i < n; i++) if (Math.abs(q.x - cx(i)) < Math.abs(q.x - cx(best))) best = i;
        halt(best);
      },
      ringAt: (q) => rulerRing(q, TOL * RING_MAX),
      verdict: () => judgeCups(p, stops),
      explain: () => `水の量は ${stops.map((s, i) => `${Math.round((s / p.cups[i].fill) * 100)}%`).join(' と ')}(満杯が100%)`,
      draw(g, f) {
        const el = startAt ? f.now - startAt : 0;
        if (f.phase === 'play' && startAt) {
          p.cups.forEach((c, i) => {
            if (!stops[i] && el > c.fill * 2) halt(i);
          });
        }
        const up = f.phase === 'reveal' ? easeInOut(f.t / 0.5) : 0;
        const fall = easeInOut((el - p.coverAt) / 0.35);
        p.cups.forEach((c, i) => {
          const at = f.phase === 'reveal' ? lerp(p.coverAt, stops[i], easeInOut((f.t - 0.45) / 1)) : stops[i] || el;
          const pouring = f.phase === 'play' && startAt > 0 && !stops[i];
          const x = cx(i);
          if (pouring) {
            print(g, false, () => {
              g.fillStyle = INK.blue;
              g.fillRect(x - 4, 52, 8, BOTTOM - 54);
            });
          }
          g.fillStyle = INK.ink;
          g.beginPath();
          g.roundRect(x - 15, 34, 30, 20, 5);
          g.fill();
          drawCup(g, i, at / c.fill);
          if (f.phase === 'reveal' && f.t > 1.3) {
            text(g, `${Math.round((stops[i] / c.fill) * 100)}%`, x, 20, 20, INK.ink, { font: DISPLAY });
          }
        });
        // 幕
        const h = (BOTTOM + 14 - 64) * fall * (1 - up);
        if (h > 0) {
          g.fillStyle = INK.sheet;
          g.fillRect(14, 64, W - 28, h);
          g.fillStyle = halftone(g, INK.blue, 7, 2.1);
          g.fillRect(14, 64, W - 28, h);
          g.fillStyle = INK.ink;
          g.fillRect(14, 60, W - 28, 6);
          if (f.phase === 'play') {
            p.cups.forEach((_, i) => {
              const s = stops[i] > 0;
              g.fillStyle = s ? INK.pink : INK.sheet;
              g.beginPath();
              g.arc(cx(i), 176, 34, 0, Math.PI * 2);
              g.fill();
              g.strokeStyle = INK.ink;
              g.lineWidth = 3;
              g.stroke();
              text(g, s ? 'とめた' : 'とめる', cx(i), 176, 14, INK.ink, { weight: 700, alpha: fall });
            });
          }
        }
        if (f.phase !== 'play') {
          const v = judgeCups(p, stops);
          ruler(g, {
            y: 354,
            ring: f.ring,
            ringMax: TOL * RING_MAX,
            reveal: f.phase === 'reveal' ? (f.t - 0.8) / 0.8 : 0,
            offset: Math.sign(v.bias ?? 1) * v.gap,
            left: '← もっと少ない',
            right: 'もっと多い →',
          });
        } else if (startAt === 0) {
          text(g, 'それぞれ、水の出る速さがちがいます', W / 2, H - 90, 14, INK.soft);
        }
      },
    };
  },
};
