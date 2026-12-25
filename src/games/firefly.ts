import { sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { RING_MAX } from '../core/scoring';
import { DISPLAY, INK, W, circle, clamp, easeInOut, lerp, ruler, rulerRing, text, type Pt } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export interface FireflyPuzzle {
  spots: (Pt & { phase: number })[];
  decoys: (Pt & { phase: number })[];
  show: number;
  moving: boolean;
}

const TOL = 14;
export const COUNT_MIN = 3;
export const COUNT_MAX = 300;

export function makeFirefly(rng: Rng, level: number): FireflyPuzzle {
  const k = progressOf(level);
  const n = Math.round(Math.exp(rng.range(Math.log(lerp(9, 45, k)), Math.log(lerp(26, 150, k)))));
  const decoy = level >= 4 ? Math.round(n * rng.range(0.25, 0.6)) : 0;
  const all: (Pt & { phase: number })[] = [];
  let gap = 17;
  for (let tries = 0; all.length < n + decoy; tries++) {
    if (tries % 400 === 399) gap *= 0.9;
    const q = { x: rng.range(24, W - 24), y: rng.range(24, 300), phase: rng.range(0, 6.28) };
    if (all.every((o) => Math.hypot(o.x - q.x, o.y - q.y) > gap)) all.push(q);
  }
  return { spots: all.slice(0, n), decoys: all.slice(n), show: lerp(1.5, 0.8, k), moving: level >= 7 };
}

export function judgeFirefly(p: FireflyPuzzle, guess: number): Verdict {
  const bias = ((guess - p.spots.length) / p.spots.length) * 100;
  return { gap: Math.abs(bias), bias };
}

const TRACK = { x0: 34, x1: W - 34, y: 362 };
/** 数の感じ方は比率にちかいので、目もりは対数にする */
export const countAt = (x: number) =>
  Math.round(COUNT_MIN * (COUNT_MAX / COUNT_MIN) ** clamp((x - TRACK.x0) / (TRACK.x1 - TRACK.x0), 0, 1));
const xOf = (n: number) => TRACK.x0 + (Math.log(n / COUNT_MIN) / Math.log(COUNT_MAX / COUNT_MIN)) * (TRACK.x1 - TRACK.x0);

export const firefly: GameDef = {
  id: 'firefly',
  name: 'ホタルの数',
  sense: '数の感覚',
  how: 'ホタルが一瞬だけ光ります。数えずに、ざっと何匹いたか感じて。',
  tol: TOL,
  unit: '％',
  revealTime: 1.6,
  twists: [
    { level: 4, label: '青い光は数えない' },
    { level: 7, label: 'とびまわる' },
  ],
  habit: (b) => (b < 0 ? `ものの数を${Math.round(-b)}%少なく感じるクセ` : `ものの数を${Math.round(b)}%多く感じるクセ`),
  createScene(rng, level, host) {
    const p = makeFirefly(rng, level);
    let showAt = 0;
    let asked = false;
    let guess = 0;
    const at = (s: Pt & { phase: number }, now: number): Pt =>
      p.moving ? { x: s.x + Math.sin(now * 2.2 + s.phase) * 9, y: s.y + Math.cos(now * 1.7 + s.phase * 2) * 9 } : s;
    const actions = () => host.actions([{ label: '決める', primary: true, disabled: guess === 0, run: () => host.submit() }]);
    const set = (q: Pt) => {
      if (!asked) return;
      const n = countAt(q.x);
      if (n === guess) return;
      if (guess === 0) buzz('light');
      guess = n;
      actions();
    };
    return {
      dark: () => true,
      busy: () => showAt > 0 && !asked,
      start: () => host.prompt(p.decoys.length ? '黄色いホタルだけ。タップで光ります' : 'タップするとホタルが光ります'),
      down(q) {
        if (showAt === 0) {
          showAt = host.now();
          sfx.chime();
          host.prompt('');
        } else set(q);
      },
      move: set,
      ringAt: (q) => rulerRing(q, TOL * RING_MAX),
      verdict: () => judgeFirefly(p, guess),
      explain: () => `${p.spots.length}匹のところ、${guess}匹と答えた`,
      draw(g, f) {
        const el = showAt ? f.now - showAt : -1;
        if (f.phase === 'play' && showAt && !asked && el > p.show + 0.35) {
          asked = true;
          host.prompt('何匹いた? 左右になぞって答えて');
          actions();
        }
        let glow = 0;
        if (f.phase === 'reveal') glow = 1;
        else if (el >= 0) glow = clamp(Math.min(el / 0.15, (p.show + 0.15 - el) / 0.15), 0, 1);
        const lit = f.phase === 'reveal' ? Math.floor(p.spots.length * easeInOut(f.t / 1.3)) : p.spots.length;
        if (glow > 0) {
          const dot = (q: Pt, color: string) => {
            g.fillStyle = color;
            g.globalAlpha = glow * 0.25;
            circle(g, q.x, q.y, 8);
            g.fill();
            g.globalAlpha = glow;
            circle(g, q.x, q.y, 4);
            g.fill();
          };
          g.save();
          p.spots.forEach((s, i) => {
            if (i < lit) dot(at(s, f.now), f.phase === 'reveal' && Math.floor(i / 10) % 2 ? INK.sheet : INK.yellow);
          });
          for (const s of p.decoys) dot(at(s, f.now), INK.nightBlue);
          g.restore();
        }
        if (f.phase === 'play' && showAt === 0) {
          g.save();
          g.strokeStyle = INK.nightSoft;
          g.lineWidth = 3;
          circle(g, W / 2, 170, 52 + Math.sin(f.now * 3) * 4);
          g.stroke();
          g.restore();
          text(g, 'タップ', W / 2, 170, 18, INK.nightSoft, { weight: 700 });
        }
        if (asked && f.phase === 'play') {
          text(g, guess ? String(guess) : '?', W / 2, 180, 104, INK.yellow, { font: DISPLAY });
          text(g, '匹', W / 2, 250, 18, INK.nightSoft, { weight: 700 });
          g.save();
          g.strokeStyle = INK.nightSoft;
          g.lineWidth = 3;
          g.lineCap = 'round';
          g.beginPath();
          g.moveTo(TRACK.x0, TRACK.y);
          g.lineTo(TRACK.x1, TRACK.y);
          g.stroke();
          g.fillStyle = INK.yellow;
          circle(g, guess ? xOf(guess) : W / 2, TRACK.y, 15);
          g.fill();
          g.restore();
          text(g, 'すくない', TRACK.x0 - 10, TRACK.y + 34, 13, INK.nightSoft, { align: 'left' });
          text(g, 'おおい', TRACK.x1 + 10, TRACK.y + 34, 13, INK.nightSoft, { align: 'right' });
        }
        if (f.phase === 'ring') text(g, `${guess}匹`, W / 2, 170, 72, INK.yellow, { font: DISPLAY });
        if (f.phase !== 'play') {
          ruler(g, {
            y: 362,
            ring: f.ring,
            ringMax: TOL * RING_MAX,
            reveal: f.phase === 'reveal' ? (f.t - 0.7) / 0.8 : 0,
            offset: judgeFirefly(p, guess).bias!,
            left: '← もっと少ない',
            right: 'もっと多い →',
            dark: true,
          });
        }
      },
    };
  },
};
