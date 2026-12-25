import { useState } from 'react';
import { DAILY_COUNT, addDays, dateLabel, dayNumber } from '../core/daily';
import { averageOf, isDone } from '../core/records';
import { NO_TRIALS, useSave } from '../core/store';
import { subjectOf } from '../draw/prints';
import { PrintView } from './PrintView';
import { go } from './router';
import { useToday } from './today';
import { Shell } from './ui';

const monthOf = (key: string) => key.slice(0, 7);

/** 作品集。月ごとに、新しい日から並べる */
export function Prints() {
  const save = useSave();
  const today = useToday();
  const [month, setMonth] = useState(() => monthOf(today));
  const first = addDays(today, 1 - Math.max(1, dayNumber(today)));
  const days: string[] = [];
  for (let k = today; k >= first; k = addDays(k, -1)) if (monthOf(k) === month) days.push(k);
  const total = Object.values(save.daily).filter(isDone).length;
  const [y, m] = month.split('-').map(Number);
  const move = (n: number) => setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));

  return (
    <Shell tab="prints">
      <header className="page-head">
        <h1>作品集</h1>
        <p>{total ? `刷り上がった絵は${total}枚。同じ日の絵でも、ズレ方は人それぞれです。` : 'きょうの5問に答えると、1枚ずつ絵がたまります。'}</p>
      </header>
      <section>
        <div className="month">
          <button type="button" aria-label="前の月" disabled={month <= monthOf(first)} onClick={() => move(-1)}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M15 4l-8 8 8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h2>
            {y}年{m}月
          </h2>
          <button type="button" aria-label="次の月" disabled={month >= monthOf(today)} onClick={() => move(1)}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <ul className="print-grid">
          {days.map((k) => {
            const t = save.daily[k] ?? NO_TRIALS;
            const done = isDone(t);
            const state = done ? `${subjectOf(k).name}、ピタリ度${averageOf(t)}` : t.length ? `とちゅう(${t.length}/${DAILY_COUNT})` : 'まだ刷っていない絵';
            return (
              <li key={k}>
                <button type="button" aria-label={`${dateLabel(k)} ${state}`} onClick={() => go(`play/daily/${k}`)}>
                  <PrintView date={k} trials={t} marks={false} className={done ? '' : 'blank'} />
                  <span>
                    {Number(k.slice(8))}日<b>{done ? averageOf(t) : '刷る'}</b>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="section-note under">遊ばなかった日の絵も、いつでもあとから刷れます。</p>
      </section>
    </Shell>
  );
}
