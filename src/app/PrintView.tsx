import { useEffect, useRef } from 'react';
import { sfx } from '../core/audio';
import { DAILY_COUNT } from '../core/daily';
import { buzz } from '../core/haptics';
import type { DailyTrial } from '../core/store';
import { PRESS_TIME, drawPrint, subjectOf } from '../draw/prints';

interface Props {
  date: string;
  trials: readonly DailyTrial[];
  /** この番号の版から、1枚ずつ刷る動きを見せる。省くと刷り上がりだけ */
  pressFrom?: number;
  /** 断ち落としの目印をつけるか。小さく並べるときは外す */
  marks?: boolean;
  className?: string;
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** きょうの1枚。答えた問題のぶんだけ刷られている */
export function PrintView({ date, trials, pressFrom, marks = true, className = '' }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const count = trials.length;

  useEffect(() => {
    const el = ref.current!;
    const g = el.getContext('2d')!;
    let raf = 0;
    let began = -1;
    let pressed = pressFrom ?? count;
    const paint = (t?: number) => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      drawPrint(g, el.width, date, trials, { marks, t, from: pressFrom });
    };
    const fit = () => {
      const w = Math.round(el.clientWidth * Math.min(3, devicePixelRatio || 1));
      if (!w || w === el.width) return;
      el.width = el.height = w;
      if (!raf) paint();
    };
    const step = (now: number) => {
      if (began < 0) began = now + 350;
      const t = Math.max(0, (now - began) / 1000);
      // 版が紙に当たるところで、音とふるえを返す
      while (pressed < count && t >= (pressed - pressFrom! + 0.55) * PRESS_TIME) {
        pressed++;
        sfx.press(pressed);
        buzz(pressed === DAILY_COUNT ? 'heavy' : 'light');
        if (pressed === DAILY_COUNT) sfx.chime();
      }
      if (t < (count - pressFrom!) * PRESS_TIME + 0.1) {
        paint(t);
        raf = requestAnimationFrame(step);
      } else {
        raf = 0;
        paint();
      }
    };
    if (pressFrom !== undefined && pressFrom < count && !still()) raf = requestAnimationFrame(step);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [date, trials, pressFrom, marks, count]);

  // 刷り上がるまで、何の絵かは明かさない
  const label = count >= DAILY_COUNT ? `「${subjectOf(date).name}」の絵` : `刷りかけの絵(${count}/${DAILY_COUNT})`;
  return <canvas ref={ref} className={`print ${className}`} role="img" aria-label={label} width={0} height={0} />;
}
