import { useEffect, useMemo, useState } from 'react';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { DAILY_COUNT, DAILY_LEVELS, dailyGames, dailySeed, dateKey } from '../core/daily';
import { isDone, isPita, pitaCount } from '../core/records';
import { syncReminder } from '../core/reminder';
import { nextLevel } from '../core/scoring';
import { NO_TRIALS, appendTrial, excludedGames, getSave, levelOf, update, useSave } from '../core/store';
import { GAMES } from '../games';
import type { GameId } from '../games/ids';
import { PrintView } from './PrintView';
import { Result } from './Result';
import { Round, type RoundResult } from './Round';
import { go } from './router';

const PRACTICE_COUNT = 5;
const TRY_SEED = 20;

interface Props {
  kind: 'daily' | 'try' | GameId;
  query: URLSearchParams;
  /** 作品集から、前の日の絵を刷るとき */
  date?: string;
}

const randomSeed = () => Math.floor(Math.random() * 2 ** 32);

export function Play({ kind, query, date }: Props) {
  const save = useSave();
  const daily = kind === 'daily';
  const trial = kind === 'try';
  // 日付をまたいで遊んでも、始めた日の問題として最後まで続ける
  const [today] = useState(() => date ?? dateKey(new Date()));
  const past = date !== undefined;
  const exit = () => go(past ? 'prints' : '');
  const [setNo, setSetNo] = useState(0);
  const [index, setIndex] = useState(() => (daily ? (getSave().daily[today]?.length ?? 0) : 0));
  const [results, setResults] = useState<RoundResult[]>([]);
  const [dark, setDark] = useState(false);
  const [plan] = useState(() => {
    const s = getSave();
    return dailyGames(today, excludedGames(s.settings)).map((g, i) => s.daily[today]?.[i]?.g ?? g);
  });
  const startLevel = useMemo(() => (daily || trial ? 1 : levelOf(getSave(), kind as GameId)), [kind, setNo]);

  const count = daily ? DAILY_COUNT : trial ? 1 : PRACTICE_COUNT;
  const id: GameId = daily ? plan[Math.min(index, DAILY_COUNT - 1)] : trial ? 'cut' : (kind as GameId);
  const def = GAMES[id];
  const fixedLevel = Number(query.get('level')) || 0;
  const level = daily ? DAILY_LEVELS[Math.min(index, DAILY_COUNT - 1)] : trial ? 1 : fixedLevel || levelOf(save, id);
  // 1問のあいだにレベルが上がっても、出題中の問題は変えない
  const round = useMemo(
    () => ({
      level,
      seed: daily ? dailySeed(today, id) : trial ? TRY_SEED : Number(query.get('seed')) + index || randomSeed(),
    }),
    [index, setNo],
  );

  useEffect(() => {
    // 夜の画面では、時計や電池の表示も明るい色にする
    if (!Capacitor.isNativePlatform()) return;
    void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
    return () => void SystemBars.setStyle({ style: SystemBarsStyle.Light }).catch(() => {});
  }, [dark]);

  if (index >= count) {
    return (
      <Result
        kind={kind}
        date={today}
        past={past}
        fresh={results.length > 0}
        trials={daily ? (save.daily[today] ?? NO_TRIALS) : results}
        startLevel={startLevel}
        onAgain={() => {
          setResults([]);
          setSetNo((n) => n + 1);
          setIndex(0);
        }}
      />
    );
  }

  const scored = (r: RoundResult) => {
    setResults((a) => [...a, r]);
    if (trial) return;
    update((s) => ({
      ...s,
      trials: appendTrial(s.trials, {
        g: r.g,
        at: Date.now(),
        gap: r.gap,
        bias: r.bias,
        ring: r.ring,
        score: r.score,
        lv: r.lv,
        m: daily ? 'daily' : 'practice',
      }),
      levels: daily || fixedLevel ? s.levels : { ...s.levels, [r.g]: nextLevel(levelOf(s, r.g), r.score) },
      daily: daily
        ? { ...s.daily, [today]: [...(s.daily[today] ?? []), { g: r.g, gap: r.gap, ring: r.ring, score: r.score, caught: r.caught }] }
        : s.daily,
      pita: isPita(r.g, r.gap) ? { ...s.pita, [r.g]: pitaCount(s, r.g) + 1 } : s.pita,
    }));
    if (daily && isDone(getSave().daily[today])) {
      void syncReminder();
      // 作品集を、ブラウザの都合で消されないよう頼んでおく。Firefox は確認の窓を出すので頼まない
      if (!navigator.userAgent.includes('Firefox')) void navigator.storage?.persist?.().catch(() => {});
    }
  };

  const shown = daily ? (save.daily[today] ?? NO_TRIALS) : results;
  const last = index === count - 1;

  return (
    <div className={`play ${dark ? 'dark' : ''}`}>
      <header className="play-head">
        <button type="button" className="close" aria-label="やめる" onClick={exit}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M5 5l14 14M19 5L5 19" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </button>
        <b>{def.name}</b>
        <ol className="dots" aria-label={`${count}問中${index + 1}問目`}>
          {Array.from({ length: count }, (_, i) => (
            <li key={i} className={shown[i] ? 'done' : i === index ? 'now' : ''}>
              {shown[i] ? shown[i].score : ''}
            </li>
          ))}
        </ol>
      </header>
      <Round
        key={`${setNo}-${index}`}
        def={def}
        level={round.level}
        seed={round.seed}
        intro={daily || index === 0}
        coach={trial || !save.trials.length}
        pita={trial ? 0 : pitaCount(save, id)}
        art={daily && <PrintView date={today} trials={shown} pressFrom={results.length ? index - 1 : undefined} />}
        onDark={setDark}
        onScored={scored}
        onNext={() => {
          setDark(false);
          if (trial) {
            update((s) => ({ ...s, onboarded: true }));
            go('');
          } else setIndex(index + 1);
        }}
        nextLabel={trial ? 'わかった! きょうの5問へ' : last ? '結果を見る' : 'つぎへ'}
      />
    </div>
  );
}
