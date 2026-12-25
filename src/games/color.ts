import type { Rng } from '../core/rng';
import { RING_MAX } from '../core/scoring';
import { hueDiff, oklch } from '../draw/color';
import { INK, W, circle, clamp, easeInOut, lerp, polygon, ruler, rulerRing, text, type G, type Pt } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export interface ColorPuzzle {
  left: number;
  /** 左の色から右の色までの色相の幅(向きつき) */
  span: number;
  /** 右の色をまぜる割合 */
  ratio: number;
  /** 見本が消えるまでの秒数。null なら消えない */
  vanish: number | null;
  startHue: number;
}

const TOL = 7;
const L = 0.76;
const C = 0.125;
const paint = (hue: number) => oklch(L, C, hue);
export const targetHue = (p: ColorPuzzle) => p.left + p.span * p.ratio;

export function makeColor(rng: Rng, level: number): ColorPuzzle {
  const k = progressOf(level);
  const left = rng.range(0, 360);
  const span = rng.sign() * rng.range(lerp(70, 100, k), lerp(95, 150, k));
  const ratio = level >= 4 ? rng.pick([0.25, 0.75, 0.33, 0.67]) : 0.5;
  return { left, span, ratio, vanish: level >= 7 ? 2.5 : null, startHue: left + span * ratio + rng.sign() * rng.range(95, 170) };
}

export function judgeColor(p: ColorPuzzle, hue: number): Verdict {
  const d = hueDiff(hue, targetHue(p));
  return { gap: Math.abs(d) / 1.8, bias: (d * Math.sign(p.span)) / 1.8 };
}

export const color: GameDef = {
  id: 'color',
  name: '色のまんなか',
  sense: '色',
  how: '左右の色をまぜたら何色? まんなかの丸を、左右になぞって色を合わせて。',
  tol: TOL,
  unit: '％',
  revealTime: 1.3,
  twists: [
    { level: 4, label: 'かたよった割合' },
    { level: 7, label: '見本が消える' },
  ],
  habit: (b) => `まぜた色が${b > 0 ? '右' : '左'}の色に${Math.abs(b).toFixed(1)}%寄るクセ`,
  createScene(rng, level, host) {
    const p = makeColor(rng, level);
    let hue = p.startHue;
    let lastX: number | null = null;
    let touched = false;
    let beganAt = 0;
    const share = Math.round(p.ratio * 100);
    const actions = () => host.actions([{ label: 'この色で決める', primary: true, disabled: !touched, run: () => host.submit() }]);

    const strip = (g: G, y: number, h: number, open: number) => {
      const n = 60;
      const w = (W - 48) * open;
      for (let i = 0; i < n; i++) {
        g.fillStyle = paint(p.left + (p.span * i) / (n - 1));
        g.fillRect(W / 2 - w / 2 + (w * i) / n, y, w / n + 0.6, h);
      }
    };

    return {
      dark: () => false,
      start() {
        beganAt = host.now();
        host.prompt(p.ratio === 0.5 ? '左右の色の、ちょうどまんなかの色は?' : `左${100 - share}%、右${share}%でまぜた色は?`);
        actions();
      },
      down(q) {
        lastX = q.x;
      },
      move(q) {
        if (lastX === null) return;
        hue += (q.x - lastX) * 0.7;
        lastX = q.x;
        if (!touched) {
          touched = true;
          actions();
        }
      },
      up() {
        lastX = null;
      },
      ringAt: (q: Pt) => rulerRing(q, TOL * RING_MAX),
      verdict: () => judgeColor(p, hue),
      explain: () => {
        const v = judgeColor(p, hue);
        const deg = Math.round(v.gap * 1.8);
        return deg < 2 ? 'つなぎ目が見えないほど、同じ色' : `色相で${deg}°、${v.bias! > 0 ? '右' : '左'}の色に寄った`;
      },
      draw(g, f) {
        const small = f.phase !== 'play';
        const y = small ? 128 : 190;
        const gone = p.vanish !== null && f.phase === 'play' ? clamp((f.now - beganAt - p.vanish) / 0.4, 0, 1) : 0;
        for (const [x, h] of [[74, p.left], [W - 74, p.left + p.span]] as const) {
          g.save();
          g.globalAlpha = 1 - gone;
          g.fillStyle = paint(h);
          circle(g, x, y, 62);
          g.fill();
          g.restore();
          if (gone > 0) {
            g.save();
            g.globalAlpha = gone;
            g.strokeStyle = INK.line;
            g.lineWidth = 3;
            g.setLineDash([4, 8]);
            circle(g, x, y, 60);
            g.stroke();
            g.restore();
          }
        }
        if (p.ratio !== 0.5) {
          text(g, `${100 - share}%`, 74, y + 82, 18, INK.ink, { weight: 700 });
          text(g, `${share}%`, W - 74, y + 82, 18, INK.ink, { weight: 700 });
        }
        g.save();
        g.fillStyle = INK.sheet;
        circle(g, W / 2, y, 72);
        g.fill();
        g.fillStyle = paint(hue);
        circle(g, W / 2, y, 64);
        g.fill();
        if (f.phase === 'reveal') {
          // 右半分に正解の色を出して、つなぎ目が見えるかどうかで確かめる
          const o = easeInOut((f.t - 0.2) / 0.5);
          g.fillStyle = paint(targetHue(p));
          g.beginPath();
          g.arc(W / 2, y, 64 * o, -Math.PI / 2, Math.PI / 2);
          g.fill();
        }
        g.restore();
        if (f.phase === 'reveal') {
          const o = easeInOut((f.t - 0.2) / 0.5);
          text(g, 'あなた', W / 2 - 30, y + 86, 12, INK.ink, { weight: 700, alpha: o });
          text(g, 'ほんとう', W / 2 + 32, y + 86, 12, INK.blue, { weight: 700, alpha: o });
        }
        if (!small) {
          const wob = touched ? 0 : Math.sin(f.now * 3) * 10;
          text(g, '←', W / 2 - 44 + wob, 330, 26, INK.ink, { weight: 700 });
          text(g, 'なぞる', W / 2 + wob, 330, 15, INK.ink, { weight: 700 });
          text(g, '→', W / 2 + 44 + wob, 330, 26, INK.ink, { weight: 700 });
        } else {
          const v = judgeColor(p, hue);
          if (f.phase === 'reveal') {
            strip(g, 234, 26, easeInOut(f.t / 0.7));
            // 色の帯の上で、どこを選んでいたか
            const pin = (u: number, y: number, d: number, c: string) => {
              const x = lerp(24, W - 24, clamp(u, 0, 1));
              polygon(g, [{ x, y }, { x: x - 8, y: y + d }, { x: x + 8, y: y + d }]);
              g.fillStyle = c;
              g.fill();
            };
            if (f.t > 0.7) {
              pin(p.ratio + (v.bias! * 1.8) / Math.abs(p.span), 235, -11, INK.pink);
              pin(p.ratio, 259, 11, INK.blue);
            }
          }
          ruler(g, {
            y: 336,
            ring: f.ring,
            ringMax: TOL * RING_MAX,
            reveal: f.phase === 'reveal' ? (f.t - 0.2) / 0.9 : 0,
            offset: v.bias!,
            left: '← 左の色へ',
            right: '右の色へ →',
          });
        }
      },
    };
  },
};
