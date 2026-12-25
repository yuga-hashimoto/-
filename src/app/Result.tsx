import { useState } from 'react';
import { dayNumber } from '../core/daily';
import { shareResult } from '../core/share';
import { levelOf, useSave } from '../core/store';
import { GAMES, nextTwist, twistAt } from '../games';
import type { GameId } from '../games/ids';
import { go } from './router';
import { Btn, GameIcon } from './ui';

interface Item {
  g: GameId;
  gap: number;
  ring: number;
  score: number;
  caught: boolean;
}

interface Props {
  kind: 'daily' | 'try' | GameId;
  date: string;
  trials: readonly Item[];
  startLevel: number;
  onAgain(): void;
}

/** 5問ぶんの輪の置きかたへの、ひとこと */
export function ringComment(trials: readonly Pick<Item, 'gap' | 'ring' | 'caught'>[]): string {
  const hit = trials.filter((t) => t.caught).length;
  if (hit <= trials.length * 0.4) return '輪が小さすぎたみたい。自分の感覚を、すこし疑ってみて';
  const wide = trials.filter((t) => t.caught && t.ring > Math.max(t.gap, 0.5) * 3).length;
  if (wide > trials.length / 2) return 'もっと自分を信じていい。輪をちぢめれば、点がのびます';
  return '自信のかけ方がじょうず。自分の感覚をよくわかっています';
}

export function Result({ kind, date, trials, startLevel, onAgain }: Props) {
  const save = useSave();
  const [note, setNote] = useState('');
  const daily = kind === 'daily';
  const avg = Math.round(trials.reduce((s, t) => s + t.score, 0) / trials.length);
  const drift = trials.reduce((s, t) => s + Math.min(3, t.gap / GAMES[t.g].tol), 0) / trials.length;
  const hit = trials.filter((t) => t.caught).length;
  const def = daily ? null : GAMES[kind as GameId];
  const level = def ? levelOf(save, def.id) : 0;
  const unlocked = def && Math.floor(level) > Math.floor(startLevel) ? twistAt(def, level) : null;
  const fresh = unlocked && unlocked.level > startLevel ? unlocked : null;
  const coming = def && nextTwist(def, level);

  return (
    <div className="result">
      <p className="result-kind">{daily ? `きょうの5問 第${dayNumber(date)}回` : `れんしゅう ${def!.name}`}</p>
      <p className="result-score" style={{ '--shift': `${drift * 7}px` } as React.CSSProperties}>
        <small>ピタリ度</small>
        <span className="logo">
          <span aria-hidden="true">{avg}</span>
          <span>{avg}</span>
        </span>
      </p>
      <ul className="result-list">
        {trials.map((t, i) => (
          <li key={i}>
            <GameIcon id={t.g} size={44} shift={Math.min(3, t.gap / GAMES[t.g].tol) * 2.5} />
            <span>
              <b>{daily ? GAMES[t.g].name : `${i + 1}問目`}</b>
              <small>
                ズレ {t.gap.toFixed(1)}
                {GAMES[t.g].unit === '％' ? '%' : 'ポイント'}・{t.caught ? '輪の中' : '輪の外'}
              </small>
            </span>
            <b className="num">{t.score}</b>
          </li>
        ))}
      </ul>
      <p className="result-ring">
        <b>
          自信の輪 {hit}/{trials.length}
        </b>
        {ringComment(trials)}
      </p>
      {def && (
        <p className="result-level">
          Lv.{Math.floor(level)}
          {fresh ? ` 新しい変化「${fresh.label}」が出ます` : coming ? ` Lv.${coming.level}で「${coming.label}」` : ''}
        </p>
      )}
      <div className="result-actions">
        {daily ? (
          <Btn
            className="wide"
            onClick={async () => {
              const r = await shareResult(dayNumber(date), trials);
              setNote({ shared: '', canceled: '', copied: '結果をコピーしました', failed: 'この環境では共有できませんでした' }[r]);
            }}
          >
            結果をシェア
          </Btn>
        ) : (
          <Btn className="wide" onClick={onAgain}>
            もう5問
          </Btn>
        )}
        <p role="status" className="note">
          {note}
        </p>
        <Btn quiet className="wide" onClick={() => go('manual')}>
          わたしのトリセツを見る
        </Btn>
        <Btn quiet className="wide" onClick={() => go('')}>
          ホームへ
        </Btn>
      </div>
    </div>
  );
}
