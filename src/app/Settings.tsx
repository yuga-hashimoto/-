import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { buzz, canBuzz } from '../core/haptics';
import { sfx } from '../core/audio';
import { askReminder, canRemind, syncReminder } from '../core/reminder';
import { emptySave, update, useSave } from '../core/store';
import { Btn, Shell } from './ui';

type Switch = 'sound' | 'haptics' | 'skipColor';

const ITEMS: { key: Switch; label: string; text?: string }[] = [
  { key: 'sound', label: '音', text: 'オフにすると、日替わりから「音スケッチ」が外れます' },
  // 効かない端末では、説明を添えるのではなく設定ごと出さない
  ...(canBuzz ? [{ key: 'haptics', label: '振動' } as const] : []),
  { key: 'skipColor', label: '色のゲームを外す', text: '色の見分けがむずかしい人向け。日替わりに出なくなります' },
];

/** 毎日のお知らせ。はじめは切ってあり、許可もここで入れたときにだけたずねる */
function Reminder() {
  const { reminder } = useSave().settings;
  const [refused, setRefused] = useState(false);
  const set = (at: string | null) => {
    update((s) => ({ ...s, settings: { ...s.settings, reminder: at } }));
    void syncReminder();
  };
  return (
    <li>
      <label>
        <span>
          <b>毎日のお知らせ</b>
          <small>
            {refused ? '通知が許可されていません。端末の設定で「ズレトレ」の通知を許可してください' : 'その日の絵をまだ刷っていないときだけ、1回知らせます。2週間開かなければ止まります'}
          </small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={reminder !== null}
          onChange={async (e) => {
            if (!e.target.checked) return set(null);
            const ok = await askReminder();
            setRefused(!ok);
            if (ok) set('20:00');
          }}
        />
      </label>
      {reminder !== null && (
        <label className="time">
          <span>
            <b>知らせる時刻</b>
            {Capacitor.getPlatform() === 'android' && <small>電池を節約するため、1時間ほど遅れることがあります</small>}
          </span>
          <input type="time" value={reminder} onChange={(e) => e.target.value && set(e.target.value)} />
        </label>
      )}
    </li>
  );
}

export function Settings() {
  const save = useSave();
  const [asking, setAsking] = useState(false);
  return (
    <Shell tab="settings">
      <header className="page-head">
        <h1>設定</h1>
      </header>
      <ul className="switches">
        {ITEMS.map(({ key, label, text }) => (
          <li key={key}>
            <label>
              <span>
                <b>{label}</b>
                {text && <small>{text}</small>}
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={save.settings[key]}
                onChange={(e) => {
                  const on = e.target.checked;
                  update((s) => ({ ...s, settings: { ...s.settings, [key]: on } }));
                  if (key === 'sound' && on) sfx.chime();
                  if (key === 'haptics' && on) buzz('heavy');
                }}
              />
            </label>
          </li>
        ))}
        {canRemind && <Reminder />}
      </ul>

      <section className="about">
        <h2 className="section-title">点数のしくみ</h2>
        <p>1問100点。正確さが70点、自信の輪が30点です。輪は、正解が入っていれば小さいほど高得点。外れると0点なので、自分のズレを正直に見積もるのがいちばん得です。</p>
        <h2 className="section-title">絵のしくみ</h2>
        <p>きょうの5問では、1問こたえるごとに版が1枚刷られます。答えがズレたぶんだけピンクの版がずれ、正解が輪に入ると黄色も刷られます。絵の下の5つの丸は、1問ごとのズレと輪です。</p>
        <h2 className="section-title">このアプリについて</h2>
        <p>
          感覚のズレと、自信の持ちかたを遊びながら知るためのゲームです。記録はゲームの中での上達を示すもので、認知症の予防や、病気の診断・治療の効果を示すものではありません。
        </p>
        <p>記録はこの端末の中だけに保存されます。広告も、ログインも、データの送信もありません。</p>
        <p className="version">バージョン {__APP_VERSION__}</p>
      </section>

      <section className="danger">
        {asking ? (
          <>
            <p>
              <b>刷った絵、{save.trials.length}問ぶんの記録、レベルがすべて消えます。元には戻せません。</b>
            </p>
            <div className="actions">
              <Btn quiet onClick={() => setAsking(false)}>
                やめる
              </Btn>
              <Btn
                onClick={() => {
                  update((s) => ({ ...emptySave(), onboarded: true, settings: s.settings }));
                  setAsking(false);
                  void syncReminder();
                }}
              >
                記録を消す
              </Btn>
            </div>
          </>
        ) : (
          <Btn quiet onClick={() => setAsking(true)}>
            記録をすべて消す
          </Btn>
        )}
      </section>
    </Shell>
  );
}
