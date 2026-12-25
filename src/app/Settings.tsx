import { useState } from 'react';
import { buzz } from '../core/haptics';
import { sfx } from '../core/audio';
import { emptySave, update, useSave, type Settings as S } from '../core/store';
import { Btn, Shell } from './ui';

const ITEMS: { key: keyof S; label: string; text: string }[] = [
  { key: 'sound', label: '音', text: 'オフにすると、日替わりから「音スケッチ」が外れます' },
  { key: 'haptics', label: '振動', text: 'iPhoneのブラウザ版は、振動に対応していません' },
  { key: 'skipColor', label: '色のゲームを外す', text: '色の見分けがむずかしい人向け。日替わりに出なくなります' },
];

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
                <small>{text}</small>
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
      </ul>

      <section className="about">
        <h2 className="section-title">点数のしくみ</h2>
        <p>1問100点。正確さが70点、自信の輪が30点です。輪は、正解が入っていれば小さいほど高得点。外れると0点なので、自分のズレを正直に見積もるのがいちばん得です。</p>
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
              <b>{save.trials.length}問ぶんの記録とレベルがすべて消えます。元には戻せません。</b>
            </p>
            <div className="actions">
              <Btn quiet onClick={() => setAsking(false)}>
                やめる
              </Btn>
              <Btn
                onClick={() => {
                  update((s) => ({ ...emptySave(), onboarded: true, settings: s.settings }));
                  setAsking(false);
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
