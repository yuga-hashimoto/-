import { sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { dist } from '../draw/geometry';
import { H, INK, W, circle, clamp, easeInOut, halftone, lerp, plates, print, text, truthMark, youMark, type G, type Pt } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export interface GhostPuzzle {
  /** 1/60 秒ごとの位置。ボールごと */
  tracks: Pt[][];
  /** 答えるボール */
  ask: number;
  /** 霧に隠れる時刻 */
  hideAt: number;
  stopAt: number;
}

const TOL = 10;
const R = 14;
const BOX = { x0: 16 + R, x1: W - 16 - R, y0: 16 + R, y1: H - 16 - R };

export function simulate(p: Pt, v: Pt, gravity: number, time: number): Pt[] {
  const out = [{ ...p }];
  const [q, u] = [{ ...p }, { ...v }];
  const sub = 8;
  const dt = 1 / 60 / sub;
  for (let i = 1; i <= Math.round(time * 60); i++) {
    for (let s = 0; s < sub; s++) {
      u.y += gravity * dt;
      q.x += u.x * dt;
      q.y += u.y * dt;
      if (q.x < BOX.x0 || q.x > BOX.x1) {
        q.x = clamp(q.x, BOX.x0, BOX.x1);
        u.x = -u.x;
      }
      if (q.y < BOX.y0 || q.y > BOX.y1) {
        q.y = clamp(q.y, BOX.y0, BOX.y1);
        u.y = -u.y;
      }
    }
    out.push({ ...q });
  }
  return out;
}

export function makeGhost(rng: Rng, level: number): GhostPuzzle {
  const k = progressOf(level);
  const hideAt = lerp(1.7, 1.3, k);
  const stopAt = hideAt + lerp(0.7, 1.7, k) + rng.range(-0.1, 0.2);
  const speed = lerp(150, 230, k);
  const gravity = level >= 7 ? 170 : 0;
  const tracks = Array.from({ length: level >= 4 ? 2 : 1 }, () => {
    const th = rng.int(0, 3) * (Math.PI / 2) + rng.range(0.35, 1.2);
    const start = { x: rng.range(60, W - 60), y: rng.range(60, H - 60) };
    return simulate(start, { x: Math.cos(th) * speed, y: Math.sin(th) * speed }, gravity, stopAt);
  });
  return { tracks, ask: rng.int(0, tracks.length - 1), hideAt, stopAt };
}

export function judgeGhost(p: GhostPuzzle, a: Pt): Verdict {
  const tr = p.tracks[p.ask];
  const end = tr[tr.length - 1];
  const before = tr[tr.length - 5];
  const len = dist(end, before) || 1;
  const dir = { x: (end.x - before.x) / len, y: (end.y - before.y) / len };
  return {
    gap: (dist(a, end) / W) * 100,
    bias: (((a.x - end.x) * dir.x + (a.y - end.y) * dir.y) / W) * 100,
  };
}

const at = (tr: readonly Pt[], time: number): Pt => {
  const x = clamp(time * 60, 0, tr.length - 1);
  const i = Math.min(tr.length - 2, Math.floor(x));
  return { x: lerp(tr[i].x, tr[i + 1].x, x - i), y: lerp(tr[i].y, tr[i + 1].y, x - i) };
};

function ball(g: G, q: Pt, square: boolean, color: string): void {
  g.fillStyle = color;
  if (square) g.fillRect(q.x - R + 1, q.y - R + 1, R * 2 - 2, R * 2 - 2);
  else {
    circle(g, q.x, q.y, R);
    g.fill();
  }
}

export const ghost: GameDef = {
  id: 'ghost',
  name: 'ゆうれいボール',
  sense: '予測',
  how: 'ボールが霧に消えても、動きつづけます。合図が鳴った瞬間、どこにいた?',
  tol: TOL,
  unit: '％',
  revealTime: 1.6,
  twists: [
    { level: 4, label: 'ボール2つ' },
    { level: 7, label: '重力あり' },
  ],
  habit: (b) => (b > 0 ? `動くものの${b.toFixed(1)}%先を読みすぎるクセ` : `動くものを${(-b).toFixed(1)}%遅れて追うクセ`),
  createScene(rng, level, host) {
    const p = makeGhost(rng, level);
    const two = p.tracks.length > 1;
    let startAt = 0;
    let stopped = false;
    let you: Pt | null = null;
    const place = (q: Pt) => {
      if (!stopped) return;
      if (!you) buzz('light');
      you = { x: clamp(q.x, BOX.x0, BOX.x1), y: clamp(q.y, BOX.y0, BOX.y1) };
      actions();
    };
    const actions = () => host.actions([{ label: 'ここに決める', primary: true, disabled: !you, run: () => host.submit() }]);
    return {
      dark: () => false,
      busy: () => startAt > 0 && !stopped,
      start: () => host.prompt(two ? '丸と四角、どちらを聞かれるかは後で。タップで開始' : 'タップするとボールが動きます'),
      down(q) {
        if (startAt === 0) {
          startAt = host.now();
          sfx.start();
          host.prompt('目で追って…');
        } else place(q);
      },
      move: place,
      ringAt: (q) => (dist(q, you!) / W) * 100,
      verdict: () => judgeGhost(p, you!),
      explain: () => {
        const v = judgeGhost(p, you!);
        if (v.gap < 2) return 'ほとんど同じ場所。みごとな先読み';
        return `画面の幅の${v.gap.toFixed(1)}%はなれていた。${v.bias! > 0 ? '先を読みすぎ' : '追うのが遅れぎみ'}`;
      },
      draw(g, f) {
        const el = startAt ? f.now - startAt : 0;
        g.fillStyle = INK.sheet;
        g.beginPath();
        g.roundRect(16, 16, W - 32, H - 32, 10);
        g.fill();
        if (f.phase === 'play' && startAt && !stopped && el >= p.stopAt) {
          stopped = true;
          sfx.chime();
          buzz('heavy');
          host.prompt(two ? `いま止まりました。${p.ask ? '四角' : '丸'}はどこ?` : 'いま止まりました。どこにいる?');
          actions();
        }
        let truth: Pt | null = null;
        const fog = f.phase === 'reveal' ? 1 - easeInOut(f.t / 0.5) : easeInOut((el - p.hideAt) / 0.2);
        if (f.phase === 'reveal') {
          const t = lerp(p.hideAt, p.stopAt, easeInOut((f.t - 0.3) / 1.1));
          const tr = p.tracks[p.ask];
          g.save();
          g.strokeStyle = INK.blue;
          g.globalAlpha = 0.5;
          g.lineWidth = 3;
          g.setLineDash([2, 8]);
          g.lineCap = 'round';
          g.beginPath();
          for (let i = 0; i <= t * 60; i++) g.lineTo(tr[Math.min(i, tr.length - 1)].x, tr[Math.min(i, tr.length - 1)].y);
          g.stroke();
          g.restore();
          truth = at(tr, t);
        } else if (fog < 1) {
          p.tracks.forEach((tr, i) => {
            g.save();
            g.globalAlpha = 1 - fog;
            ball(g, at(tr, el), i === 1, INK.blue);
            g.restore();
          });
        }
        if (fog > 0) {
          g.save();
          g.globalAlpha = fog;
          g.fillStyle = INK.sheet;
          g.beginPath();
          g.roundRect(16, 16, W - 32, H - 32, 10);
          g.fill();
          g.fillStyle = halftone(g, INK.blue, 9, 1.7);
          g.fill();
          g.restore();
        }
        g.strokeStyle = stopped && f.phase === 'play' ? INK.pink : INK.ink;
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(16, 16, W - 32, H - 32, 10);
        g.stroke();
        if (you) {
          const q = you;
          if (f.phase !== 'play')
            print(g, false, () => {
              g.fillStyle = INK.yellow;
              circle(g, q.x, q.y, (f.ring / 100) * W);
              g.fill();
            });
          const t = truth;
          plates(g, false, (l) => {
            youMark(l, q.x, q.y, R, INK.pink);
            if (t) {
              l.globalAlpha = 1 - fog;
              ball(l, t, p.ask === 1, INK.blue);
            }
          });
        }
        if (f.phase === 'reveal' && f.t > 1.35) {
          const tr = p.tracks[p.ask];
          truthMark(g, tr[tr.length - 1].x, tr[tr.length - 1].y, R + 3, INK.blue);
        }
        if (startAt === 0) text(g, 'タップで開始', W / 2, H - 50, 15, INK.soft, { weight: 700 });
      },
    };
  },
};
