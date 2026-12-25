import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { GAMES } from '../games';
import { BODY, DISPLAY, INK } from '../draw/ink';
import { drawPrint, finishOf, subjectOf } from '../draw/prints';
import { dateLabel, dayNumber } from './daily';
import { averageOf, driftOf } from './records';
import type { DailyTrial } from './store';

/** ブラウザ版なら遊んでいるそのページ、アプリ版なら配布ページ */
const appUrl = () =>
  Capacitor.isNativePlatform() ? 'https://github.com/yuga-hashimoto/-/releases/latest' : location.origin + location.pathname;

const block = (t: DailyTrial) => (t.score >= 80 ? '🟣' : t.score >= 55 ? '🔵' : t.score >= 30 ? '🟡' : '⚪️');

/** ネタバレしない共有文。輪の中なら◎ */
export function shareText(no: number, trials: readonly DailyTrial[]): string {
  const rows = trials.map((t) => `${block(t)}${t.caught ? '◎' : '・'} ${GAMES[t.g].name}`);
  return [`ズレトレ 第${no}回 ピタリ度${averageOf(trials)}`, ...rows, `自信の輪 ${trials.filter((t) => t.caught).length}/${trials.length}`].join('\n');
}

/** 結果カード。刷り上がった絵を、そのまま大きく見せる */
export async function shareCard(date: string, trials: readonly DailyTrial[]): Promise<Blob> {
  await Promise.all([document.fonts.load("40px 'Dela'", 'ズ0'), document.fonts.load("700 30px 'BIZ'", 'ズ0')]);
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d')!;
  g.fillStyle = INK.paper;
  g.fillRect(0, 0, 1080, 1350);
  const drift = driftOf(trials);
  const plate = (s: string, x: number, y: number, size: number, d: number, align: CanvasTextAlign = 'left') => {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.font = `${size}px ${DISPLAY}`;
    g.textAlign = align;
    g.fillStyle = INK.pink;
    g.fillText(s, x - d, y - d * 0.5);
    g.fillStyle = INK.blue;
    g.fillText(s, x + d, y + d * 0.5);
    g.restore();
  };
  plate('ズレトレ', 60, 126, 76, drift * 5);
  g.fillStyle = INK.ink;
  g.font = `700 36px ${BODY}`;
  g.textAlign = 'right';
  g.fillText(`第${dayNumber(date)}回 ${dateLabel(date)}`, 1020, 118);
  g.save();
  g.translate(60, 170);
  g.beginPath();
  g.rect(0, 0, 960, 960);
  g.clip();
  drawPrint(g, 960, date, trials);
  g.restore();
  g.fillStyle = INK.ink;
  g.textAlign = 'left';
  g.font = `56px ${DISPLAY}`;
  g.fillText(subjectOf(date).name, 60, 1218);
  g.font = `700 32px ${BODY}`;
  g.fillText(finishOf(trials), 60, 1278);
  const score = String(averageOf(trials));
  plate(score, 1004, 1278, 128, drift * 5, 'right');
  g.font = `128px ${DISPLAY}`;
  const left = 1004 - g.measureText(score).width - drift * 5 - 24;
  g.font = `700 32px ${BODY}`;
  g.textAlign = 'right';
  g.fillText('ピタリ度', left, 1278);
  g.fillStyle = INK.soft;
  g.textAlign = 'left';
  g.font = `400 26px ${BODY}`;
  g.fillText('感覚がズレたぶんだけ、版がズレる', 60, 1324);
  return new Promise((ok, ng) => c.toBlob((b) => (b ? ok(b) : ng(new Error('画像を作れませんでした'))), 'image/png'));
}

const toBase64 = (b: Blob) =>
  new Promise<string>((ok, ng) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => ng(r.error);
    r.readAsDataURL(b);
  });

const canceled = (e: unknown) => /abort|cancel/i.test(`${(e as Error)?.name} ${(e as Error)?.message}`);

/** 使える手段から順に試し、何をしたかを返す */
export async function shareResult(date: string, trials: readonly DailyTrial[]): Promise<'shared' | 'copied' | 'canceled' | 'failed'> {
  const no = dayNumber(date);
  const text = `${shareText(no, trials)}\n${appUrl()}`;
  try {
    const blob = await shareCard(date, trials);
    if (Capacitor.isNativePlatform()) {
      const f = await Filesystem.writeFile({ path: `zuretore-${no}.png`, data: await toBase64(blob), directory: Directory.Cache });
      await Share.share({ text, files: [f.uri] });
      return 'shared';
    }
    const files = [new File([blob], `zuretore-${no}.png`, { type: 'image/png' })];
    if (navigator.canShare?.({ files })) {
      await navigator.share({ text, files });
      return 'shared';
    }
  } catch (e) {
    if (canceled(e)) return 'canceled';
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}
