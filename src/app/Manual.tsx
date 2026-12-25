import { MIN_TRIALS, progress, summarize, type Confidence, type Trial } from '../core/stats';
import { pitaCount } from '../core/records';
import { RING_MAX } from '../core/scoring';
import { useSave } from '../core/store';
import { GAMES } from '../games';
import { GAME_IDS, type GameId } from '../games/ids';
import { go } from './router';
import { Btn, GameIcon, Shell } from './ui';

const TYPE: Record<Confidence, { name: string; text: string }> = {
  over: { name: '自信過剰タイプ', text: '輪を小さくしすぎて、正解を逃しがち。「思ったよりズレているかも」と考えると、ちょうどよくなります。' },
  fit: { name: '自分を知るタイプ', text: '自分がどれくらいズレるかを、よくわかっています。むずかしいレベルでも保てるか、試してみて。' },
  under: { name: '慎重タイプ', text: '感覚は合っているのに、輪が大きめ。もっと自分を信じても大丈夫です。' },
};

/** 直近のズレを1本の線に並べた図。中央の青が正解、ピンクの点が1回ごとの答え */
function Strip({ id, trials }: { id: GameId; trials: Trial[] }) {
  const max = GAMES[id].tol * RING_MAX;
  const shown = trials.slice(-20).filter((t) => t.bias !== null);
  const x = (b: number) => 160 + Math.max(-1, Math.min(1, b / max)) * 148;
  const mean = shown.reduce((s, t) => s + t.bias!, 0) / (shown.length || 1);
  return (
    <svg className="strip" viewBox="0 0 320 44" role="img" aria-label={`${GAMES[id].name}の最近${shown.length}回のズレ。平均${mean.toFixed(1)}`}>
      <path d="M8 22H312" stroke="var(--line)" strokeWidth="1.5" />
      <path d="M160 4V40" stroke="var(--blue)" strokeWidth="4" strokeLinecap="round" />
      {shown.map((t) => (
        <circle key={t.at} cx={x(t.bias!)} cy="22" r="6" fill="var(--pink)" className="dot">
          <title>{`${new Date(t.at).toLocaleDateString('ja-JP')} ズレ ${t.bias! > 0 ? '+' : ''}${t.bias!.toFixed(1)}`}</title>
        </circle>
      ))}
      {shown.length >= MIN_TRIALS && <path d={`M${x(mean) - 6} 2h12l-6 9z`} fill="var(--ink)" />}
    </svg>
  );
}

export function Manual() {
  const save = useSave();
  const all = summarize(save.trials, 40);
  const by = GAME_IDS.map((id) => ({ id, trials: save.trials.filter((t) => t.g === id) }));
  const known = by.filter((b) => b.trials.length >= MIN_TRIALS);
  const learning = by.filter((b) => b.trials.length < MIN_TRIALS);
  const type = all.confidence && TYPE[all.confidence];

  return (
    <Shell tab="manual">
      <header className="page-head">
        <h1>わたしのトリセツ</h1>
        <p>遊んだ記録からわかった、あなたの感覚のクセです。</p>
      </header>

      <section className="type-card">
        <h2>自信のかけ方</h2>
        {type ? (
          <>
            <p className="type-name">{type.name}</p>
            <p>{type.text}</p>
            <div className="gauge" role="img" aria-label={`正解を輪でつかまえた割合 ${Math.round(all.capture * 100)}%。めやすは55から90%`}>
              <i className="zone" />
              <i className="pin" style={{ left: `${all.capture * 100}%` }} />
            </div>
            <p className="gauge-text">
              <span>輪でつかまえた割合 {Math.round(all.capture * 100)}%</span>
              <span>黄色がちょうどいい範囲</span>
            </p>
          </>
        ) : (
          <p>あと{MIN_TRIALS - save.trials.length}問でわかります。</p>
        )}
      </section>

      {known.length > 0 && (
        <section>
          <h2 className="section-title">感覚のクセ</h2>
          <p className="legend">
            <span>
              <i className="key-you" />
              あなた(1回ごと)
            </span>
            <span>
              <i className="key-truth" />
              ほんとう
            </span>
            <span>
              <i className="key-mean" />
              平均
            </span>
          </p>
          <ul className="habits">
            {known.map(({ id, trials }) => {
              const s = summarize(trials);
              const p = progress(trials);
              const better = p && p.last < p.first * 0.95;
              return (
                <li key={id}>
                  <div className="habit-head">
                    <GameIcon id={id} size={40} />
                    <div>
                      <h3>{GAMES[id].name}</h3>
                      <p>{s.biasClear ? GAMES[id].habit(s.bias) : 'はっきりした偏りなし。バランスのいい感覚です'}</p>
                    </div>
                  </div>
                  {trials.some((t) => t.bias !== null) && <Strip id={id} trials={trials} />}
                  <dl>
                    <div>
                      <dt>平均のズレ</dt>
                      <dd>
                        {s.gap.toFixed(1)}
                        {GAMES[id].unit === '％' ? '%' : 'pt'}
                      </dd>
                    </div>
                    <div>
                      <dt>輪の中</dt>
                      <dd>{Math.round(s.capture * 100)}%</dd>
                    </div>
                    <div>
                      <dt>ピタリ!</dt>
                      <dd>{pitaCount(save, id)}回</dd>
                    </div>
                    <div>
                      <dt>はじめの頃とくらべて</dt>
                      <dd>{p ? (better ? `ズレ${Math.round((1 - p.last / p.first) * 100)}%減` : 'ほぼ同じ') : `あと${20 - trials.length}回`}</dd>
                    </div>
                  </dl>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {learning.length > 0 && (
        <section>
          <h2 className="section-title">まだわからない感覚</h2>
          <p className="section-note">{MIN_TRIALS}回遊ぶと、クセが見えてきます。</p>
          <ul className="unknown">
            {learning.map(({ id, trials }) => (
              <li key={id}>
                <GameIcon id={id} size={36} />
                <span>
                  {GAMES[id].name}
                  <small>
                    {trials.length}/{MIN_TRIALS}回
                  </small>
                </span>
                <Btn quiet onClick={() => go(`play/${id}`)}>
                  遊ぶ
                </Btn>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Shell>
  );
}
