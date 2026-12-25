import { useState } from 'react';
import { DAILY_COUNT, dateLabel, dayNumber } from '../core/daily';
import { averageOf, driftOf, ringComment, usualDaily, usualScore, weakest } from '../core/records';
import { shareResult } from '../core/share';
import { levelOf, useSave, type DailyTrial } from '../core/store';
import { finishOf, subjectOf } from '../draw/prints';
import { GAMES, nextTwist, twistAt } from '../games';
import type { GameId } from '../games/ids';
import { PrintView } from './PrintView';
import { go } from './router';
import { Btn, GameIcon, LevelBar } from './ui';

interface Props {
  kind: 'daily' | 'try' | GameId;
  date: string;
  /** きょうではない日の絵か */
  past: boolean;
  /** いま刷り終えたところか(最後の版を刷る動きを見せる) */
  fresh: boolean;
  trials: readonly DailyTrial[];
  startLevel: number;
  onAgain(): void;
}

function Score({ value, drift }: { value: number; drift: number }) {
  return (
    <p className="result-score" style={{ '--shift': `${drift}px` } as React.CSSProperties}>
      <small>ピタリ度</small>
      <span className="logo">
        <span aria-hidden="true">{value}</span>
        <span>{value}</span>
      </span>
    </p>
  );
}

/** ふだんの自分とくらべる。下回った日は、数字だけを静かに出す */
function Usual({ score, usual }: { score: number; usual: number | null }) {
  if (usual === null) return null;
  return (
    <p className="usual">
      いつもの平均は{usual}
      {score > usual && <b>+{score - usual}</b>}
    </p>
  );
}

export function Result({ kind, date, past, fresh, trials, startLevel, onAgain }: Props) {
  const save = useSave();
  const [note, setNote] = useState('');
  const avg = averageOf(trials);
  const drift = driftOf(trials);
  const hit = trials.filter((t) => t.caught).length;
  const def = kind === 'daily' ? null : GAMES[kind as GameId];
  const level = def ? levelOf(save, def.id) : 0;
  const up = Math.floor(level) > Math.floor(startLevel);
  const unlocked = def && up ? twistAt(def, level) : null;
  const newTwist = unlocked && unlocked.level > startLevel ? unlocked : null;
  const coming = def && nextTwist(def, level);
  const weak = weakest(trials);

  return (
    <div className="result">
      {def ? (
        <>
          <p className="result-kind">れんしゅう {def.name}</p>
          <Score value={avg} drift={drift * 7} />
          <Usual score={avg} usual={usualScore(save, def.id, trials.length)} />
          <div className="result-level">
            {up && <b>レベルアップ!</b>}
            <LevelBar level={level} />
            {newTwist ? <p>新しい変化「{newTwist.label}」が出ます</p> : coming && <p>{`Lv.${coming.level}で「${coming.label}」`}</p>}
          </div>
        </>
      ) : (
        <>
          <p className="result-kind">
            第{dayNumber(date)}回 {dateLabel(date)}
          </p>
          <PrintView date={date} trials={trials} pressFrom={fresh ? DAILY_COUNT - 1 : undefined} />
          <div className="result-print">
            <div>
              <h1>{subjectOf(date).name}</h1>
              <p>{finishOf(trials)}</p>
            </div>
            <Score value={avg} drift={drift * 4} />
          </div>
          <Usual score={avg} usual={usualDaily(save, date)} />
        </>
      )}
      <ul className="result-list">
        {trials.map((t, i) => (
          <li key={i}>
            <GameIcon id={t.g} size={44} shift={Math.min(3, t.gap / GAMES[t.g].tol) * 2.5} />
            <span>
              <b>{def ? `${i + 1}問目` : GAMES[t.g].name}</b>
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
      <div className="result-actions">
        {def ? (
          <Btn className="wide" onClick={onAgain}>
            もう5問
          </Btn>
        ) : (
          <>
            <Btn
              className="wide"
              onClick={async () => {
                const r = await shareResult(date, trials);
                setNote({ shared: '', canceled: '', copied: '結果をコピーしました', failed: 'この環境では共有できませんでした' }[r]);
              }}
            >
              絵をシェア
            </Btn>
            <p role="status" className="note">
              {note}
            </p>
            <Btn quiet className="wide" onClick={() => go(`play/${weak}`)}>
              「{GAMES[weak].name}」をれんしゅう
            </Btn>
          </>
        )}
        <div className="actions">
          <Btn quiet onClick={() => go('manual')}>
            トリセツを見る
          </Btn>
          <Btn quiet onClick={() => go(past ? 'prints' : '')}>
            {past ? '作品集へ' : 'ホームへ'}
          </Btn>
        </div>
      </div>
    </div>
  );
}
