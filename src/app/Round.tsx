import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { gapChord, sfx } from '../core/audio';
import { buzzGap } from '../core/haptics';
import { Rng } from '../core/rng';
import { GRADE_LABEL, RING_MAX, gradeOf, ringPoints, scoreTrial, type Score } from '../core/scoring';
import type { Trial } from '../core/stats';
import { twistAt } from '../games';
import type { Action, GameDef, Phase, Verdict } from '../games/types';
import { Stage } from './Stage';
import { Btn, GameIcon } from './ui';

export type RoundResult = Omit<Trial, 'at' | 'm'> & { caught: boolean };

interface Props {
  def: GameDef;
  level: number;
  seed: number;
  /** あそびかたの札を出すか */
  intro: boolean;
  /** はじめての人向けに、輪の説明をくわしくする */
  coach: boolean;
  /** このゲームの「ピタリ!」の通算。0 なら出さない */
  pita: number;
  /** あそびかたの札の上に出す、刷りかけの絵 */
  art?: ReactNode;
  onDark(d: boolean): void;
  /** 種明かしと同時に記録する。ここで閉じてもやり直せないように */
  onScored(r: RoundResult): void;
  onNext(): void;
  nextLabel: string;
}

export function Round({ def, level, seed, intro, coach, pita, art, onDark, onScored, onNext, nextLabel }: Props) {
  const [phase, setPhase] = useState<Phase | 'intro'>(intro ? 'intro' : 'play');
  const [prompt, setPrompt] = useState('');
  const [actions, setActions] = useState<Action[]>([]);
  const max = def.tol * RING_MAX;
  const [ring, setRing] = useState(max);
  const [result, setResult] = useState<(Score & Verdict) | null>(null);
  const [open, setOpen] = useState(false);
  // 中断のたびに増やし、同じ問題をはじめから作りなおす
  const [attempt, setAttempt] = useState(0);
  const submitted = useRef(false);
  const panel = useRef<HTMLDivElement>(null);

  const scene = useMemo(
    () =>
      def.createScene(new Rng(seed), level, {
        now: () => performance.now() / 1000,
        prompt: setPrompt,
        actions: setActions,
        submit: () => {
          if (submitted.current) return;
          submitted.current = true;
          setActions([]);
          setPhase('ring');
        },
      }),
    [def, seed, level, attempt],
  );

  const started = phase !== 'intro';
  useEffect(() => {
    if (started) scene.start();
  }, [scene, started]);
  useEffect(() => () => scene.dispose?.(), [scene]);

  useEffect(() => {
    if (phase !== 'play' || !scene.key) return;
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      scene.key!();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [phase, scene]);

  useEffect(() => {
    if (phase !== 'play') return;
    const hidden = () => {
      if (document.visibilityState !== 'hidden' || !scene.busy?.()) return;
      setActions([]);
      setAttempt((n) => n + 1);
      setPhase('intro');
      onDark(false);
    };
    document.addEventListener('visibilitychange', hidden);
    return () => document.removeEventListener('visibilitychange', hidden);
  }, [phase, scene, onDark]);

  const setR = (r: number) => setRing(Math.min(max, Math.max(def.tol * 0.1, r)));

  const reveal = () => {
    const v = scene.verdict();
    const s = scoreTrial(v.gap, ring, def.tol);
    setResult({ ...v, ...s });
    setPhase('reveal');
    scene.reveal?.();
    const ratio = v.gap / def.tol;
    setTimeout(
      () => {
        if (def.id !== 'sound') gapChord(ratio, v.bias ?? 1);
        buzzGap(ratio);
      },
      Math.min(900, def.revealTime * 600),
    );
    setTimeout(() => setOpen(true), def.revealTime * 1000);
    onScored({ g: def.id, gap: v.gap, bias: v.bias, ring, score: s.total, lv: level, caught: s.caught });
  };

  useEffect(() => {
    if (open) panel.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [open]);

  if (phase === 'intro') {
    const twist = twistAt(def, level);
    return (
      <div className="intro">
        {art || <GameIcon id={def.id} size={148} shift={2} />}
        <div className="intro-title">
          {art && <GameIcon id={def.id} size={60} shift={2} />}
          <div>
            <p className="sense">{def.sense}</p>
            <h2>{def.name}</h2>
          </div>
        </div>
        <p className="how">{def.how}</p>
        {twist && <p className="twist">{twist.label}</p>}
        {attempt > 0 && (
          <p className="paused" role="status">
            とちゅうで画面をはなれたので、この問題をはじめからやり直します。
          </p>
        )}
        <Btn
          className="wide"
          autoFocus
          onClick={() => {
            sfx.tap();
            setPhase('play');
          }}
        >
          はじめる
        </Btn>
      </div>
    );
  }

  const grade = gradeOf(result?.gap ?? 0, def.tol);

  return (
    <>
      <Stage scene={scene} phase={phase} ring={ring} onRing={setR} onDark={onDark} />
      <div className="foot">
        {phase === 'play' && (
          <>
            <p className="prompt" role="status">
              {prompt}
            </p>
            <div className="actions">
              {actions.map((a) => (
                <Btn key={a.label} quiet={!a.primary} disabled={a.disabled} onClick={a.run}>
                  {a.label}
                </Btn>
              ))}
            </div>
          </>
        )}
        {phase === 'ring' && (
          <>
            <p className="prompt" role="status">
              {coach ? '黄色い輪が、あなたの「自信」。\n正解が入るぎりぎりまで、ちぢめてみて' : 'どこまで自信ある?\n正解が入るぎりぎりまで、輪をちぢめて'}
            </p>
            <label className="slider">
              <span>自信あり</span>
              <input
                type="range"
                aria-label="自信の輪の大きさ"
                min={def.tol * 0.1}
                max={max}
                step={max / 100}
                value={ring}
                onChange={(e) => setR(Number(e.target.value))}
              />
              <span>自信なし</span>
            </label>
            <div className="actions">
              <Btn onClick={reveal}>
                この輪で勝負 <small>入れば +{ringPoints(ring, def.tol)}</small>
              </Btn>
            </div>
          </>
        )}
        {phase === 'reveal' && result && (
          <div className={`verdict ${open ? 'open' : ''}`} aria-live="polite" ref={panel}>
            <div className="verdict-top">
              <b className="grade">
                {GRADE_LABEL[grade]}
                {grade === 'pita' && pita > 0 && <small>通算{pita}回目</small>}
              </b>
              <span className="points">
                <b>{result.total}</b>点
              </span>
            </div>
            <p>{scene.explain()}</p>
            <p className="ring-line">
              <i className={result.caught ? 'hit' : 'miss'} />
              {result.caught ? `輪の中! 自信ボーナス +${result.ring}` : '正解は輪の外。自信ボーナスなし'}
              {coach && (result.caught ? ' もっと小さくできたかも?' : ' ちょっと自信過剰だったかも?')}
            </p>
            <Btn className="wide" disabled={!open} onClick={onNext}>
              {nextLabel}
            </Btn>
          </div>
        )}
      </div>
    </>
  );
}
