import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { GAMES } from '../games';
import { BODY, DISPLAY, INK, circle, plates, polygon, youMark } from '../draw/ink';
import type { DailyTrial } from './store';

/** ブラウザ版なら遊んでいるそのページ、アプリ版なら配布ページ */
const appUrl = () =>
  Capacitor.isNativePlatform() ? 'https://github.com/yuga-hashimoto/-/releases/latest' : location.origin + location.pathname;

const block = (t: DailyTrial) => (t.score >= 80 ? '🟣' : t.score >= 55 ? '🔵' : t.score >= 30 ? '🟡' : '⚪️');

/** ネタバレしない共有文。輪の中なら◎ */
export function shareText(no: number, trials: readonly DailyTrial[]): string {
  const avg = Math.round(trials.reduce((s, t) => s + t.score, 0) / trials.length);
  const rows = trials.map((t) => `${block(t)}${t.caught ? '◎' : '・'} ${GAMES[t.g].name}`);
  return [`ズレトレ 第${no}回 ピタリ度${avg}`, ...rows, `自信の輪 ${trials.filter((t) => t.caught).length}/${trials.length}`].join('\n');
}

/** 結果カード。5問ぶんの版ズレを、そのまま丸の重なりで見せる */
export async function shareCard(no: number, trials: readonly DailyTrial[]): Promise<Blob> {
  await Promise.all([document.fonts.load("40px 'Dela'", 'ズ0'), document.fonts.load("700 30px 'BIZ'", 'ズ0')]);
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const g = c.getContext('2d')!;
  g.fillStyle = INK.paper;
  g.fillRect(0, 0, 1080, 1350);
  const avg = Math.round(trials.reduce((s, t) => s + t.score, 0) / trials.length);
  const drift = trials.reduce((s, t) => s + Math.min(3, t.gap / GAMES[t.g].tol), 0) / trials.length;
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
  plate('ズレトレ', 80, 190, 120, drift * 9);
  g.fillStyle = INK.ink;
  g.font = `700 40px ${BODY}`;
  g.textAlign = 'right';
  g.fillText(`第${no}回`, 1000, 180);
  g.textAlign = 'left';
  g.fillText('ピタリ度', 86, 330);
  plate(String(avg), 70, 610, 330, drift * 14);
  trials.forEach((t, i) => {
    const y = 730 + i * 108;
    // 目安(tol)1つぶんを 30px とする。青の中心が黄色の内側にあれば、輪の中
    const unit = (v: number) => Math.min(3, v / GAMES[t.g].tol) * 30;
    g.fillStyle = INK.yellow;
    circle(g, 150, y, Math.min(52, unit(t.ring)));
    g.fill();
    plates(g, false, (l) => {
      youMark(l, 150, y, 18, INK.pink);
      youMark(l, 150 + unit(t.gap), y, 18, INK.blue);
    });
    g.fillStyle = INK.ink;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `700 44px ${BODY}`;
    g.fillText(GAMES[t.g].name, 290, y);
    g.textAlign = 'right';
    g.font = `60px ${DISPLAY}`;
    g.fillText(String(t.score), 1000, y);
    g.textBaseline = 'alphabetic';
    if (i) {
      g.strokeStyle = INK.line;
      g.lineWidth = 2;
      polygon(g, [{ x: 80, y: y - 54 }, { x: 1000, y: y - 54 }], false);
      g.stroke();
    }
  });
  g.fillStyle = INK.soft;
  g.textAlign = 'left';
  g.font = `400 30px ${BODY}`;
  g.fillText('ピンク=わたし 青=ほんとう 黄=自信', 80, 1300);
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
export async function shareResult(no: number, trials: readonly DailyTrial[]): Promise<'shared' | 'copied' | 'canceled' | 'failed'> {
  const text = `${shareText(no, trials)}\n${appUrl()}`;
  try {
    const blob = await shareCard(no, trials);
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
