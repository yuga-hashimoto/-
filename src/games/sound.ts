import { glide, sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { INK, W, circle, clamp, halftone, lerp, plates, print, ribbon, stroke, text, type Pt } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export interface SoundPuzzle {
  /** 等間隔の通過点。最低音 0、最高音 1 */
  knots: number[];
  dur: number;
  noise: number;
}

const TOL = 13;
const COLS = 64;
const BOX = { x0: 30, x1: W - 30, y0: 60, y1: 360 };

export function makeSound(rng: Rng, level: number): SoundPuzzle {
  const k = progressOf(level);
  const n = 3 + Math.round(k * 4);
  const raw = [rng.next()];
  while (raw.length < n) {
    const v = rng.next();
    if (Math.abs(v - raw[raw.length - 1]) > 0.28) raw.push(v);
  }
  const [lo, hi] = [Math.min(...raw), Math.max(...raw)];
  return { knots: raw.map((v) => (v - lo) / (hi - lo)), dur: lerp(2.2, 3, k), noise: level >= 5 ? lerp(0.05, 0.14, k) : 0 };
}

/** 時刻 u(0..1)での音の高さ */
export function contourAt(knots: readonly number[], u: number): number {
  const x = clamp(u, 0, 1) * (knots.length - 1);
  const i = Math.min(knots.length - 2, Math.floor(x));
  const t = x - i;
  return lerp(knots[i], knots[i + 1], t * t * (3 - 2 * t));
}

export function judgeSound(p: SoundPuzzle, drawn: readonly number[]): Verdict {
  let abs = 0;
  let sum = 0;
  drawn.forEach((y, i) => {
    const d = (y - contourAt(p.knots, i / (drawn.length - 1))) * 100;
    abs += Math.abs(d);
    sum += d;
  });
  return { gap: abs / drawn.length, bias: sum / drawn.length };
}

const toPt = (u: number, y: number): Pt => ({ x: lerp(BOX.x0, BOX.x1, u), y: lerp(BOX.y1, BOX.y0, y) });

export const sound: GameDef = {
  id: 'sound',
  name: '音スケッチ',
  sense: '聴覚 → 視覚',
  how: '上がったり下がったりする音を聴いて、その形を指で描いて。音が高いほど上。',
  tol: TOL,
  unit: '％',
  revealTime: 2.4,
  twists: [{ level: 5, label: '雑音まじり' }],
  habit: (b) => `音を実際より${b > 0 ? '高め' : '低め'}に描くクセ(${Math.abs(b).toFixed(1)}%)`,
  createScene(rng, level, host) {
    const p = makeSound(rng, level);
    const cols: (number | null)[] = Array(COLS).fill(null);
    let playAt = -99;
    let heard = 0;
    let last: Pt | null = null;
    let stop = () => {};
    const playing = () => host.now() - playAt < p.dur;
    const covered = () => cols.filter((c) => c !== null).length / COLS;
    const filled = (): number[] => {
      // 両はしの描き残しは、いちばん近い線の高さでのばす
      const first = cols.find((c) => c !== null) ?? 0.5;
      let prev = first;
      return cols.map((c) => (prev = c ?? prev));
    };
    const actions = () =>
      host.actions([
        { label: heard < 2 ? 'もう一度きく' : 'きけるのは2回まで', disabled: heard >= 2 || heard === 0, run: play },
        { label: '決める', primary: true, disabled: covered() < 0.8, run: () => host.submit() },
      ]);
    function play() {
      stop();
      heard++;
      playAt = host.now();
      stop = glide((u) => contourAt(p.knots, u), p.dur, p.noise);
      host.prompt('よく聴いて…');
      actions();
    }
    const put = (q: Pt) => {
      const col = (x: number) => clamp(Math.round(((x - BOX.x0) / (BOX.x1 - BOX.x0)) * (COLS - 1)), 0, COLS - 1);
      const from = last ?? q;
      const [a, b] = [col(from.x), col(q.x)];
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
        const t = a === b ? 1 : (i - a) / (b - a);
        cols[i] = clamp((BOX.y1 - lerp(from.y, q.y, t)) / (BOX.y1 - BOX.y0), 0, 1);
      }
      last = q;
    };
    const line = () => filled().map((y, i) => toPt(i / (COLS - 1), y));
    return {
      dark: () => false,
      busy: playing,
      start() {
        host.prompt('画面をタップすると音が鳴ります');
        actions();
      },
      down(q) {
        if (heard === 0) {
          sfx.tap();
          play();
          return;
        }
        if (playing()) return;
        cols.fill(null);
        last = null;
        put(q);
        buzz('light');
      },
      move(q) {
        if (last) put(q);
      },
      up() {
        if (!last) return;
        last = null;
        host.prompt(covered() < 0.8 ? '左はしから右はしまで描いてね' : '描きなおしもできます');
        actions();
      },
      ringAt(q) {
        const u = clamp((q.x - BOX.x0) / (BOX.x1 - BOX.x0), 0, 1);
        const y = toPt(u, filled()[Math.round(u * (COLS - 1))]).y;
        return (Math.abs(q.y - y) / (BOX.y1 - BOX.y0)) * 100;
      },
      verdict: () => judgeSound(p, filled()),
      explain: () => {
        const v = judgeSound(p, filled());
        return `線と音の高さのズレは、平均${v.gap.toFixed(1)}%。青が本当の音`;
      },
      reveal() {
        playAt = host.now();
        stop = glide((u) => contourAt(p.knots, u), p.dur, 0);
      },
      dispose: () => stop(),
      draw(g, f) {
        const el = f.now - playAt;
        g.fillStyle = INK.sheet;
        g.fillRect(BOX.x0 - 14, BOX.y0 - 14, BOX.x1 - BOX.x0 + 28, BOX.y1 - BOX.y0 + 28);
        g.fillStyle = halftone(g, INK.line, 15, 1);
        g.fillRect(BOX.x0 - 14, BOX.y0 - 14, BOX.x1 - BOX.x0 + 28, BOX.y1 - BOX.y0 + 28);
        text(g, 'いちばん高い音', BOX.x0 - 14, 30, 12, INK.soft, { align: 'left' });
        text(g, 'いちばん低い音', BOX.x0 - 14, 390, 12, INK.soft, { align: 'left' });
        text(g, '時間 →', BOX.x1 + 14, 390, 12, INK.soft, { align: 'right' });
        if (covered() > 0) {
          const pts = line();
          if (f.phase !== 'play') ribbon(g, pts, (f.ring / 100) * (BOX.y1 - BOX.y0), false);
          const shown = f.phase === 'play' ? pts.filter((_, i) => cols[i] !== null) : pts;
          plates(g, false, (l) => {
            stroke(l, shown, INK.pink, 9);
            if (f.phase === 'reveal') {
              const n = Math.round(clamp(el / p.dur, 0, 1) * 100);
              stroke(l, Array.from({ length: n + 1 }, (_, i) => toPt(i / 100, contourAt(p.knots, i / 100))), INK.blue, 9);
            }
          });
        } else if (heard > 0 && el > p.dur && f.phase === 'play') {
          text(g, 'ここに、左から右へ描く', W / 2, 210, 16, INK.soft, { weight: 700 });
        }
        const playing = el >= 0 && el < p.dur;
        if (playing) {
          const x = lerp(BOX.x0, BOX.x1, el / p.dur);
          g.fillStyle = INK.ink;
          g.fillRect(x - 1, BOX.y0 - 14, 2, BOX.y1 - BOX.y0 + 28);
        }
        if (heard === 0) {
          print(g, false, () => {
            g.fillStyle = INK.blue;
            circle(g, W / 2, 210, 56 + Math.sin(f.now * 3) * 3);
            g.fill();
          });
          g.fillStyle = INK.sheet;
          g.beginPath();
          g.moveTo(W / 2 - 15, 184);
          g.lineTo(W / 2 + 27, 210);
          g.lineTo(W / 2 - 15, 236);
          g.fill();
        }
      },
    };
  },
};
