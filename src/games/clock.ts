import { sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { DISPLAY, INK, W, circle, easeOut, lerp, print, ruler, rulerRing, text } from '../draw/ink';
import { RING_MAX } from '../core/scoring';
import { progressOf, type GameDef, type Verdict } from './types';

export interface ClockPuzzle {
  target: number;
  /** にせの秒針の間隔(秒)。null なら無音 */
  tick: number | null;
  /** 1回ごとに間隔へ掛ける倍率 */
  drift: number;
}

const TOL = 10;

export function makeClock(rng: Rng, level: number): ClockPuzzle {
  const k = progressOf(level);
  const raw = rng.range(lerp(3, 6, k), lerp(6, 14, k));
  return {
    target: level < 3 ? Math.round(raw) : Math.round(raw * 10) / 10,
    tick: level >= 3 ? rng.pick([0.62, 0.74, 1.3, 1.46]) : null,
    drift: level >= 6 ? rng.pick([0.95, 1.05]) : 1,
  };
}

export function judgeClock(p: ClockPuzzle, elapsed: number): Verdict {
  const bias = ((elapsed - p.target) / p.target) * 100;
  return { gap: Math.abs(bias), bias };
}

export const clock: GameDef = {
  id: 'clock',
  name: 'くらやみ時計',
  sense: '時間',
  how: '画面が暗くなったら、指定の秒数がたったと思うところでタップ。',
  tol: TOL,
  unit: '％',
  revealTime: 1.1,
  twists: [
    { level: 3, label: 'にせの秒針' },
    { level: 6, label: 'くるっていく秒針' },
  ],
  habit: (b) => `あなたの体内の1秒は、本当の${(1 + b / 100).toFixed(2)}秒`,
  createScene(rng, level, host) {
    const p = makeClock(rng, level);
    let startAt = 0;
    let elapsed = 0;
    let nextTick = Infinity;
    let gapTick = p.tick ?? 0;
    let pulse = -9;
    const running = () => startAt > 0 && elapsed === 0;
    const stop = () => {
      elapsed = host.now() - startAt;
      buzz('medium');
      host.submit();
    };
    const tap = () => {
      if (startAt === 0) {
        startAt = host.now();
        if (p.tick) nextTick = startAt + p.tick;
        sfx.start();
        buzz('light');
        host.prompt(`${p.target.toFixed(1)}秒たったと思ったらタップ`);
      } else if (running() && host.now() - startAt > 0.6) stop();
    };
    return {
      dark: running,
      busy: running,
      start: () => host.prompt('画面をタップするとスタート'),
      down: tap,
      key: tap,
      ringAt: (q) => rulerRing(q, TOL * RING_MAX),
      verdict: () => judgeClock(p, elapsed),
      explain: () => {
        const d = elapsed - p.target;
        return `${p.target.toFixed(1)}秒のところ、${elapsed.toFixed(2)}秒。${Math.abs(d).toFixed(2)}秒${d > 0 ? 'おそい' : 'はやい'}`;
      },
      draw(g, f) {
        if (running()) {
          if (f.now >= nextTick) {
            sfx.tick();
            pulse = f.now;
            gapTick *= p.drift;
            nextTick += gapTick;
          }
          if (f.now - startAt > p.target * 3) return stop();
          const a = f.now * 0.7;
          print(g, true, () => {
            g.globalAlpha = 0.5;
            g.fillStyle = INK.nightSoft;
            circle(g, W / 2 + Math.cos(a) * 46, 200 + Math.sin(a * 1.3) * 34, 5);
            g.fill();
          });
          const q = 1 - (f.now - pulse) / 0.3;
          if (q > 0) {
            g.save();
            g.globalAlpha = q * 0.7;
            g.strokeStyle = INK.nightSoft;
            g.lineWidth = 3;
            circle(g, W / 2, 200, 70 + (1 - q) * 20);
            g.stroke();
            g.restore();
          }
          return;
        }
        const show = f.phase === 'reveal' ? elapsed * easeOut(f.t / 0.9) : p.target;
        const y = f.phase === 'play' ? 200 : 140;
        print(g, false, () => {
          g.fillStyle = INK.yellow;
          g.globalAlpha = f.phase === 'play' ? 1 : 0.35;
          circle(g, W / 2, y, f.phase === 'play' ? 120 : 92);
          g.fill();
        });
        text(g, show.toFixed(f.phase === 'reveal' ? 2 : 1), W / 2, y - 4, f.phase === 'play' ? 84 : 50, INK.ink, { font: DISPLAY });
        text(g, f.phase === 'reveal' ? '秒で止めた' : '秒', W / 2, y + (f.phase === 'play' ? 58 : 44), 16, INK.ink, { weight: 700 });
        if (f.phase !== 'play') {
          ruler(g, {
            y: 320,
            ring: f.ring,
            ringMax: TOL * RING_MAX,
            reveal: f.phase === 'reveal' ? f.t / 0.9 : 0,
            offset: judgeClock(p, elapsed).bias!,
            left: '← もっと短い',
            right: 'もっと長い →',
          });
        }
      },
    };
  },
};
