import { DAILY_COUNT, dailyGames, dateKey, dayNumber } from '../core/daily';
import { excludedGames, levelOf, useSave } from '../core/store';
import { GAMES } from '../games';
import { GAME_IDS } from '../games/ids';
import { go } from './router';
import { Btn, GameIcon, Logo, Shell } from './ui';

export function Home() {
  const save = useSave();
  const today = dateKey(new Date());
  const done = save.daily[today] ?? [];
  const finished = done.length >= DAILY_COUNT;
  // 途中まで遊んだ日に設定を変えても、済んだぶんの並びは変えない
  const games = dailyGames(today, excludedGames(save.settings)).map((g, i) => done[i]?.g ?? g);
  const recent = save.trials.slice(-20);
  const drift = recent.length ? recent.reduce((s, t) => s + Math.min(3, t.gap / GAMES[t.g].tol), 0) / recent.length : 1;
  const total = done.reduce((s, t) => s + t.score, 0);

  return (
    <Shell tab="">
      <header className="home-head">
        <h1>
          <Logo shift={drift * 4.5} size={64} />
        </h1>
        <p>{recent.length >= 5 ? 'ロゴのズレは、いまのあなたのズレ' : '感覚のズレで遊ぶ脳トレ'}</p>
      </header>

      <section className="today">
        <div className="today-title">
          <h2>きょうの5問</h2>
          <span>第{dayNumber(today)}回</span>
        </div>
        <ol className="today-row">
          {games.map((g, i) => (
            <li key={g} className={done[i] ? 'done' : ''}>
              <GameIcon id={g} size={52} shift={done[i] ? Math.min(3, done[i].gap / GAMES[g].tol) * 2.5 : 1.5} />
              <span>{done[i] ? done[i].score : GAMES[g].sense.split(/[ ・]/)[0]}</span>
            </li>
          ))}
        </ol>
        {finished ? (
          <div className="today-done">
            <p>
              ピタリ度 <b>{Math.round(total / DAILY_COUNT)}</b>
            </p>
            <Btn onClick={() => go('play/daily')}>結果を見る</Btn>
            <small>次の5問は、日付が変わると届きます</small>
          </div>
        ) : (
          <Btn className="wide" onClick={() => go('play/daily')}>
            {done.length ? `つづきから(${done.length}/${DAILY_COUNT})` : 'はじめる(約3分)'}
          </Btn>
        )}
      </section>

      <section>
        <h2 className="section-title">ひとつずつ、れんしゅう</h2>
        <ul className="game-grid">
          {GAME_IDS.map((id) => {
            const level = levelOf(save, id);
            return (
              <li key={id}>
                <button type="button" onClick={() => go(`play/${id}`)}>
                  <GameIcon id={id} size={56} />
                  <b>{GAMES[id].name}</b>
                  <span>{GAMES[id].sense}</span>
                  <span className="level" aria-label={`レベル${Math.floor(level)}`}>
                    <i>Lv.{Math.floor(level)}</i>
                    <i className="bar">
                      <i style={{ width: `${level >= 10 ? 100 : (level % 1) * 100}%` }} />
                    </i>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </Shell>
  );
}
