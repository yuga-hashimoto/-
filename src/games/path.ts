import { sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { dist, pathLength, resample, smooth } from '../draw/geometry';
import { INK, W, circle, clamp, easeInOut, lerp, plates, polygon, ribbon, stroke, text, truthMark, type G, type Pt } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export type PathMode = 'same' | 'turn' | 'mirror';

export interface PathPuzzle {
  shown: Pt[];
  /** 描いてほしい道(回転・鏡うつしの後) */
  target: Pt[];
  mode: PathMode;
  show: number;
}

const TOL = 7;
const SIZE = 300;
const C = { x: W / 2, y: 215 };

export const TRANSFORM: Record<PathMode, (q: Pt) => Pt> = {
  same: (q) => q,
  turn: (q) => ({ x: C.x - (q.y - C.y), y: C.y + (q.x - C.x) }),
  mirror: (q) => ({ x: 2 * C.x - q.x, y: q.y }),
};

export function makePath(rng: Rng, level: number): PathPuzzle {
  const k = progressOf(level);
  const n = 4 + Math.round(k * 2);
  const half = SIZE / 2 - 28;
  const spot = () => ({ x: C.x + rng.range(-half, half), y: C.y + rng.range(-half, half) });
  let knots: Pt[] = [];
  // 近すぎる点や、鋭く折り返す道を避ける
  const sharp = (a: Pt, b: Pt, c: Pt) => ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (dist(a, b) * dist(b, c)) < -0.45;
  for (let tries = 0; tries < 500; tries++) {
    knots = [spot()];
    for (let i = 0; knots.length < n && i < 200; i++) {
      const q = spot();
      const d = dist(q, knots[knots.length - 1]);
      const last = knots.length - 1;
      if (d > 85 && d < 190 && knots.every((o) => dist(o, q) > 60) && (last < 1 || !sharp(knots[last - 1], knots[last], q))) knots.push(q);
    }
    if (knots.length === n && dist(knots[0], knots[n - 1]) > 90) break;
  }
  const bound = (q: Pt): Pt => ({ x: clamp(q.x, C.x - 140, C.x + 140), y: clamp(q.y, C.y - 140, C.y + 140) });
  const shown = smooth(knots).map(bound);
  const mode: PathMode = level >= 7 ? rng.pick(['mirror', 'turn']) : level >= 4 ? 'turn' : 'same';
  return { shown, target: shown.map(TRANSFORM[mode]), mode, show: lerp(2.6, 1.8, k) };
}

export function judgePath(p: PathPuzzle, drawn: readonly Pt[]): Verdict {
  const a = resample(drawn, 64);
  const b = resample(p.target, 64);
  const gap = (a.reduce((s, q, i) => s + dist(q, b[i]), 0) / a.length / SIZE) * 100;
  return { gap, bias: (pathLength(drawn) / pathLength(p.target) - 1) * 100 };
}

const ASK: Record<PathMode, string> = {
  same: '白い点から、覚えた道を指でたどって',
  turn: '右に90°まわった道を、白い点からたどって',
  mirror: '左右が鏡うつしの道を、白い点からたどって',
};

export const path: GameDef = {
  id: 'path',
  name: 'やみの道',
  sense: '空間記憶',
  how: '光った道を覚えて、まっ暗な中を指でたどって。描いた線は見えません。',
  tol: TOL,
  unit: '％',
  revealTime: 1.5,
  twists: [
    { level: 4, label: '90°まわる' },
    { level: 7, label: '鏡うつし' },
  ],
  habit: (b) => (b < 0 ? `道のりを${Math.round(-b)}%短く覚えるクセ` : `道のりを${Math.round(b)}%長く覚えるクセ`),
  createScene(rng, level, host) {
    const p = makePath(rng, level);
    let showAt = 0;
    let asked = false;
    let drawn: Pt[] = [];
    let drawing = false;
    const enough = () => pathLength(drawn) > pathLength(p.target) * 0.35;
    const actions = () =>
      host.actions([
        { label: 'たどりなおす', disabled: !drawn.length, run: reset },
        { label: '決める', primary: true, disabled: !enough(), run: () => host.submit() },
      ]);
    function reset() {
      drawn = [];
      host.prompt(ASK[p.mode]);
      actions();
    }
    const ends = (g: G, a: Pt, b: Pt) => {
      g.fillStyle = INK.sheet;
      circle(g, a.x, a.y, 11);
      g.fill();
      truthMark(g, b.x, b.y, 9, INK.sheet);
    };
    /** 向きがわかるように、かどに印をつけた枠 */
    const frame = (g: G, turn: number, flip: number) => {
      g.save();
      g.translate(C.x, C.y);
      g.rotate((turn * Math.PI) / 2);
      g.scale(1 - 2 * flip || 0.001, 1);
      g.strokeStyle = INK.nightSoft;
      g.lineWidth = 2;
      g.strokeRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
      g.fillStyle = INK.nightSoft;
      polygon(g, [
        { x: -SIZE / 2, y: -SIZE / 2 },
        { x: -SIZE / 2 + 26, y: -SIZE / 2 },
        { x: -SIZE / 2, y: -SIZE / 2 + 26 },
      ]);
      g.fill();
      g.restore();
    };
    return {
      dark: () => true,
      busy: () => showAt > 0 && !asked,
      start: () => host.prompt('タップすると道が光ります'),
      down(q) {
        if (showAt === 0) {
          showAt = host.now();
          sfx.start();
          host.prompt(p.mode === 'same' ? '道を覚えて…' : `道を覚えて… このあと${p.mode === 'turn' ? '右に90°まわします' : '鏡うつしにします'}`);
          return;
        }
        if (!asked) return;
        drawn = [q];
        drawing = true;
        buzz('light');
      },
      move(q) {
        if (drawing && dist(q, drawn[drawn.length - 1]) > 2) drawn.push(q);
      },
      up() {
        if (!drawing) return;
        drawing = false;
        if (!enough()) host.prompt('印のついたゴールまで、ひと筆でたどって');
        actions();
      },
      ringAt: (q) => (Math.min(...drawn.map((d) => dist(d, q))) / SIZE) * 100,
      verdict: () => judgePath(p, drawn),
      explain: () => {
        const v = judgePath(p, drawn);
        return `道からのズレは平均${v.gap.toFixed(1)}%。道のりは${Math.abs(v.bias!).toFixed(0)}%${v.bias! < 0 ? '短い' : '長い'}`;
      },
      draw(g, f) {
        const el = showAt ? f.now - showAt : -1;
        const turning = easeInOut((el - p.show - 0.15) / 0.6);
        const wait = p.mode === 'same' ? 0.15 : 0.85;
        if (f.phase === 'play' && showAt && !asked && el > p.show + wait) {
          asked = true;
          host.prompt(ASK[p.mode]);
          actions();
        }
        frame(g, p.mode === 'turn' ? turning : 0, p.mode === 'mirror' ? turning : 0);
        if (showAt === 0) {
          text(g, 'タップ', C.x, C.y, 18, INK.nightSoft, { weight: 700 });
          return;
        }
        if (f.phase === 'play' && !asked) {
          const o = clamp((p.show - el) / 0.15, 0, 1);
          if (o > 0) {
            g.save();
            g.globalAlpha = o;
            stroke(g, p.shown, INK.nightBlue, 12);
            ends(g, p.shown[0], p.shown[p.shown.length - 1]);
            g.restore();
          }
          return;
        }
        if (f.phase !== 'play') {
          ribbon(g, drawn, (f.ring / 100) * SIZE, true);
          plates(g, true, (l) => {
            stroke(l, drawn, INK.nightPink, 9);
            if (f.phase === 'reveal') stroke(l, p.target.slice(0, Math.round(p.target.length * easeInOut(f.t / 1.2))), INK.nightBlue, 9);
          });
        } else if (drawing) {
          const q = drawn[drawn.length - 1];
          g.save();
          g.globalAlpha = 0.35;
          g.fillStyle = INK.nightPink;
          circle(g, q.x, q.y, 26);
          g.fill();
          g.restore();
        }
        ends(g, p.target[0], p.target[p.target.length - 1]);
      },
    };
  },
};
