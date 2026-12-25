import { update } from '../core/store';
import { go } from './router';
import { Btn, Logo } from './ui';

export function Welcome() {
  return (
    <div className="shell welcome">
      <main>
        <h1>
          <Logo shift={9} size={76} />
        </h1>
        <p className="lead">
          あなたの感覚は、
          <br />
          どれくらいズレてる?
        </p>
        <ol className="steps">
          <li>
            <svg width="64" height="64" viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r="12" fill="var(--pink)" />
            </svg>
            <div>
              <b>感じたまま答える</b>
              <p>時間、音、色、重さ、数。計算も知識もいりません。</p>
            </div>
          </li>
          <li>
            <svg width="64" height="64" viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r="25" fill="var(--yellow)" />
              <circle cx="30" cy="30" r="12" fill="var(--pink)" />
            </svg>
            <div>
              <b>自信の輪を置く</b>
              <p>正解が入ると思う大きさまで、輪をちぢめます。</p>
            </div>
          </li>
          <li>
            <svg width="64" height="64" viewBox="0 0 60 60" aria-hidden="true">
              <circle cx="30" cy="30" r="25" fill="var(--yellow)" />
              <g className="plates">
                <circle cx="30" cy="30" r="12" fill="var(--pink)" />
                <circle cx="38" cy="25" r="12" fill="var(--blue)" />
              </g>
            </svg>
            <div>
              <b>ズレを見る</b>
              <p>青が正解。自分のクセと、自信のかけ方がわかります。</p>
            </div>
          </li>
        </ol>
        <Btn className="wide" onClick={() => go('play/try')}>
          ためしに1問
        </Btn>
        <Btn
          quiet
          className="wide"
          onClick={() => {
            update((s) => ({ ...s, onboarded: true }));
            go('');
          }}
        >
          説明をとばす
        </Btn>
      </main>
    </div>
  );
}
