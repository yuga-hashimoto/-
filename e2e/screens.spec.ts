import { expect, test, type Page } from '@playwright/test';
import { GAME_IDS } from '../src/games/ids';
import { playRound } from './player';

/** 画面の外へのはみ出しと、図と文字の重なりを探す */
const flaws = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth) found.push('横にはみ出している');
    const text: { rect: DOMRect; words: string }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      // 下のタブは画面に固定され、スクロールする中身の上に重なるのが正しい
      if (!n.textContent!.trim() || n.parentElement!.closest('svg, script, style, nav')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const rect of range.getClientRects()) text.push({ rect, words: n.textContent!.trim() });
    }
    for (const svg of document.querySelectorAll('svg')) {
      const a = svg.getBoundingClientRect();
      if (a.left < -1 || a.right > innerWidth + 1) found.push(`図がはみ出している: ${svg.outerHTML.slice(0, 80)}`);
      for (const { rect: b, words } of text) {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) found.push(`図が「${words}」に重なっている`);
      }
    }
    return found;
  });

const look = async (page: Page, name: string) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `screens/${test.info().project.name}/${name}.png` });
  expect(await flaws(page), name).toEqual([]);
};

test('どの画面も、図と文字が重ならず、横にはみ出さない', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'ためしに1問' })).toBeInViewport({ ratio: 1 });
  await look(page, 'welcome');

  await page.evaluate((ids) => {
    const trials = ids.flatMap((g, i) =>
      Array.from({ length: 8 }, (_, k) => ({ g, at: 1e12 + k * 1e6, gap: 2 + k, bias: (k % 3) - 1 + i / 3, ring: 6, score: 60 + k * 4, lv: 3, m: 'practice' })),
    );
    localStorage.setItem('zuretore-save', JSON.stringify({ v: 1, onboarded: true, trials }));
  }, GAME_IDS);
  await page.reload();
  for (const [name, tab] of [['home', 'あそぶ'], ['manual', 'トリセツ'], ['settings', '設定']]) {
    await page.getByRole('button', { name: tab, exact: true }).click();
    await look(page, name);
  }
});

for (const id of GAME_IDS) {
  test(`ゲームの画面が崩れない: ${id}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('zuretore-save', JSON.stringify({ v: 1, onboarded: true })));
    await page.goto(`/#/play/${id}?level=5&seed=3`);
    await look(page, `${id}-1-intro`);
    await playRound(page, (scene) => look(page, `${id}-${scene === 'ring' ? '2-ring' : '3-reveal'}`));
  });
}
