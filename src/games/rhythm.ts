import { sfx } from '../core/audio';
import { buzz } from '../core/haptics';
import type { Rng } from '../core/rng';
import { RING_MAX } from '../core/scoring';
import { DISPLAY, INK, W, circle, clamp, print, ruler, rulerRing, text } from '../draw/ink';
import { progressOf, type GameDef, type Verdict } from './types';

export type RhythmMode = 'same' | 'fast' | 'reverse';

export interface RhythmPuzzle {
  /** きかせる間隔(秒) */
  heard: number[];
  /** 正解の間隔(秒) */
  target: number[];
  mode: RhythmMode;
}

const TOL = 13;
const FAST = 1.5;

export function makeRhythm(rng: Rng, level: number): RhythmPuzzle {
  const n = 3 + Math.round(progressOf(level) * 3);
  const mode: RhythmMode = level >= 7 ? rng.pick(['reverse', 'fast']) : level >= 4 ? 'fast' : 'same';
  const unit = rng.range(0.24, 0.3);
  let heard: number[];
  do heard = Array.from({ length: n }, () => unit * rng.pick([1, 1.5, 2, 3]));
  while (new Set(heard).size < 2 || (mode === 'reverse' && heard.every((v, i) => v === heard[n - 1 - i])));
  const target = mode === 'fast' ? heard.map((v) => v / FAST) : mode === 'reverse' ? [...heard].reverse() : heard;
  return { heard, target, mode };
}

export function judgeRhythm(p: RhythmPuzzle, played: readonly number[]): Verdict {
  const total = p.target.reduce((s, v) => s + v, 0);
  const abs = p.target.reduce((s, v, i) => s + Math.abs(played[i] - v), 0);
  const sum = p.target.reduce((s, v, i) => s + (played[i] - v), 0);
  return { gap: (abs / total) * 100, bias: (sum / total) * 100 };
}

const ASK: Record<RhythmMode, string> = {
  same: '同じリズムを、同じ速さでタップ',
  fast: `同じリズムを、${FAST}倍の速さでタップ`,
  reverse: 'うしろから逆の順番でタップ',
};

const cumulative = (a: readonly number[]) => a.reduce((s, v) => [...s, s[s.length - 1] + v], [0]);

export const rhythm: GameDef = {
  id: 'rhythm',
  name: 'ふるえの写し',
  sense: '触覚・リズム',
  how: 'ふるえと音のリズムを覚えて、そのままタップで写して。目を閉じても遊べます。',
  tol: TOL,
  unit: '％',
  revealTime: 1.4,
  twists: [
    { level: 4, label: '1.5倍の速さで' },
    { level: 7, label: 'さかさまに' },
  ],
  habit: (b) => (b < 0 ? `リズムが${Math.round(-b)}%走る(速くなる)クセ` : `リズムが${Math.round(b)}%もたる(遅くなる)クセ`),
  createScene(rng, level, host) {
    const p = makeRhythm(rng, level);
    const cues = cumulative(p.heard);
    let playAt = 0;
    let fired = 0;
    let pulse = -9;
    let taps: number[] = [];
    const state = () => (playAt === 0 ? 'idle' : fired < cues.length || host.now() - playAt < cues[cues.length - 1] + 0.4 ? 'cue' : 'tap');
    let asked = false;
    const played = () => taps.slice(1).map((t, i) => t - taps[i]);
    const hit = () => {
      pulse = host.now();
      sfx.thump();
      buzz('heavy');
    };
    const tap = () => {
      const s = state();
      if (s === 'idle') {
        playAt = host.now() + 0.5;
        host.prompt(p.mode === 'same' ? 'リズムを覚えて…' : `覚えて… あとで${p.mode === 'fast' ? '速く' : '逆から'}写します`);
      } else if (s === 'tap') {
        const now = host.now();
        if (taps.length && now - taps[taps.length - 1] < 0.06) return;
        taps.push(now);
        hit();
        if (taps.length === cues.length) host.submit();
        else
          host.actions([
            {
              label: 'はじめから打ちなおす',
              run: () => {
                taps = [];
                host.actions([]);
              },
            },
          ]);
      }
    };
    return {
      dark: () => false,
      busy: () => state() === 'cue' || taps.length > 0,
      multi: true,
      start: () => host.prompt('タップするとリズムが流れます'),
      down: tap,
      key: tap,
      ringAt: (q) => rulerRing(q, TOL * RING_MAX),
      verdict: () => judgeRhythm(p, played()),
      explain: () => {
        const v = judgeRhythm(p, played());
        const b = v.bias!;
        return `間隔のズレは${v.gap.toFixed(1)}%。全体では${Math.abs(b).toFixed(1)}%${b < 0 ? '速かった' : '遅かった'}`;
      },
      draw(g, f) {
        if (f.phase === 'play') {
          const s = state();
          while (s === 'cue' && fired < cues.length && f.now >= playAt + cues[fired]) {
            fired++;
            hit();
          }
          if (s === 'tap' && !asked) {
            asked = true;
            host.prompt(ASK[p.mode]);
          }
          const q = clamp(1 - (f.now - pulse) / 0.28, 0, 1);
          const mine = s === 'tap';
          print(g, false, () => {
            g.fillStyle = mine ? INK.pink : INK.blue;
            circle(g, W / 2, 200, 74 + q * 34);
            g.fill();
          });
          g.save();
          g.strokeStyle = INK.ink;
          g.lineWidth = 3;
          g.globalAlpha = q;
          circle(g, W / 2, 200, 112 + (1 - q) * 40);
          g.stroke();
          g.restore();
          text(g, s === 'idle' ? 'きく' : s === 'cue' ? '♪' : 'タップ', W / 2, 200, 30, INK.sheet, { font: DISPLAY });
          const total = cues.length;
          const count = mine ? taps.length : fired;
          for (let i = 0; i < total; i++) {
            const x = W / 2 + (i - (total - 1) / 2) * 26;
            g.beginPath();
            g.arc(x, 370, 7, 0, Math.PI * 2);
            g.fillStyle = i < count ? (mine ? INK.pink : INK.blue) : INK.line;
            g.fill();
          }
          return;
        }
        // 楽譜のように、自分と正解の打点を並べて重ねる
        const mine = cumulative(played());
        const truth = cumulative(p.target);
        const span = Math.max(mine[mine.length - 1], truth[truth.length - 1]);
        const x = (t: number) => 34 + (t / span) * (W - 68);
        const o = f.phase === 'reveal' ? clamp(f.t / 0.7, 0, 1) : 0;
        g.fillStyle = INK.sheet;
        g.fillRect(16, 60, W - 32, 150);
        print(g, false, () => {
          g.fillStyle = INK.pink;
          for (const t of mine) {
            g.beginPath();
            g.roundRect(x(t) - 6, 84, 12, 74, 6);
            g.fill();
          }
          g.fillStyle = INK.blue;
          if (o > 0)
            for (const t of truth) {
              g.beginPath();
              g.roundRect(x(t) - 6, 230 - 118 * o, 12, 74, 6);
              g.globalAlpha = o;
              g.fill();
            }
        });
        text(g, 'あなた', 34, 72, 12, INK.ink, { weight: 700, align: 'left' });
        if (o > 0.9) text(g, 'ほんとう', 34, 199, 12, INK.blue, { weight: 700, align: 'left' });
        const v = judgeRhythm(p, played());
        ruler(g, {
          y: 320,
          ring: f.ring,
          ringMax: TOL * RING_MAX,
          reveal: f.phase === 'reveal' ? (f.t - 0.4) / 0.9 : 0,
          offset: (Math.sign(v.bias!) || 1) * v.gap,
          left: '← もっと速く',
          right: 'もっと遅く →',
        });
      },
    };
  },
};
