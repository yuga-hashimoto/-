import { DAILY_COUNT, dailyGames, dayNumber } from '../core/daily';
import { averageOf, driftOf, isDone, unprintedDay } from '../core/records';
import { NO_TRIALS, excludedGames, levelOf, useSave } from '../core/store';
import { subjectOf } from '../draw/prints';
import { GAMES } from '../games';
import { GAME_IDS } from '../games/ids';
import { PrintView } from './PrintView';
import { go } from './router';
import { useToday } from './today';
import { Btn, GameIcon, LevelBar, Logo, Shell } from './ui';

export function Home() {
  const save = useSave();
  const today = useToday();
  const done = save.daily[today] ?? NO_TRIALS;
  const finished = isDone(done);
  // 途中まで遊んだ日に設定を変えても、済んだぶんの並びは変えない
  const games = dailyGames(today, excludedGames(save.settings)).map((g, i) => done[i]?.g ?? g);
  const recent = save.trials.slice(-20);
  const missed = finished ? unprintedDay(save, today) : null;
  const newcomer = !Object.values(save.daily).some(isDone);

  return (
    <Shell tab="">
      <header className="home-head">
        <h1>
          <Logo shift={(recent.length ? driftOf(recent) : 1) * 4.5} size={56} />
        </h1>
        <p>{recent.length >= 5 ? 'ロゴのズレは、いまのあなたのズレ' : '感覚のズレで遊ぶ脳トレ'}</p>
      </header>

      <section className="today">
        <div className="today-title">
          <h2>{finished ? subjectOf(today).name : 'きょうの5問'}</h2>
          <span>第{dayNumber(today)}回</span>
        </div>
        <button type="button" className="today-print" aria-label={finished ? 'きょうの絵を見る' : 'きょうの絵を刷る'} onClick={() => go('play/daily')}>
          <PrintView date={today} trials={done} />
        </button>
        {newcomer && <p className="today-note">5問こたえると、きょうの絵が刷り上がります。答えがズレたぶんだけ、版もずれます。</p>}
        {finished ? (
          <>
            <div className="today-done">
              <p>
                ピタリ度 <b>{averageOf(done)}</b>
              </p>
              <Btn onClick={() => go('play/daily')}>結果を見る</Btn>
            </div>
            <p className="today-note">次の絵は、日付が変わると届きます。</p>
            {missed && (
              <Btn quiet className="wide" onClick={() => go(`play/daily/${missed}`)}>
                もう1枚刷る(第{dayNumber(missed)}回)
              </Btn>
            )}
          </>
        ) : (
          <>
            <ol className="today-row">
              {games.map((g, i) => (
                <li key={g} className={done[i] ? 'done' : ''}>
                  <GameIcon id={g} size={40} shift={done[i] ? Math.min(3, done[i].gap / GAMES[g].tol) * 2.5 : 1.5} />
                  <span>{done[i] ? done[i].score : GAMES[g].sense.split(/[ ・]/)[0]}</span>
                </li>
              ))}
            </ol>
            <Btn className="wide" onClick={() => go('play/daily')}>
              {done.length ? `つづきから(${done.length}/${DAILY_COUNT})` : 'はじめる(約3分)'}
            </Btn>
          </>
        )}
      </section>

      <section>
        <h2 className="section-title">ひとつずつ、れんしゅう</h2>
        <ul className="game-grid">
          {GAME_IDS.map((id) => (
            <li key={id}>
              <button type="button" onClick={() => go(`play/${id}`)}>
                <GameIcon id={id} size={56} />
                <b>{GAMES[id].name}</b>
                <span>{GAMES[id].sense}</span>
                <LevelBar level={levelOf(save, id)} />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}
