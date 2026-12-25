import { expect, test, type Page } from '@playwright/test';
import { playRound } from './player';

const skipIntro = (page: Page) =>
  page.addInitScript(() => {
    if (!localStorage.getItem('zuretore-save')) localStorage.setItem('zuretore-save', JSON.stringify({ v: 1, onboarded: true }));
  });

const save = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('zuretore-save')!));

test.beforeEach(({ page }) => {
  page.on('pageerror', (e) => {
    throw e;
  });
});

test('はじめての人は、説明 → ためしの1問 → ホームへ進める', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('どれくらいズレてる?')).toBeVisible();
  await page.getByRole('button', { name: 'ためしに1問' }).click();
  await playRound(page);
  await expect(page.getByRole('heading', { name: 'きょうの5問' })).toBeVisible();
  // ためしの1問は記録に残さない
  expect((await save(page)).trials).toEqual([]);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'きょうの5問' })).toBeVisible();
});

// 2日ぶんで10種すべてのゲームを通す
for (const day of ['2026-12-25', '2026-12-26']) {
  test(`きょうの5問を最後まで遊べる(${day})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.clock.setFixedTime(new Date(`${day}T12:00:00`));
    await skipIntro(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^はじめる/ }).click();
    const points = [await playRound(page), await playRound(page)];

    // 途中で閉じても、続きから。終えた問題はやり直せない
    await page.goto('/');
    await page.reload();
    await page.getByRole('button', { name: 'つづきから(2/5)' }).click();
    for (let i = 0; i < 3; i++) points.push(await playRound(page));

    const mean = Math.round(points.reduce((a, b) => a + b, 0) / 5);
    await expect(page.locator('.result-score')).toContainText(`${mean}`);
    await expect(page.locator('.result-list li')).toHaveCount(5);
    const s = await save(page);
    expect(s.daily[day]).toHaveLength(5);
    expect(s.trials).toHaveLength(5);
    expect(s.levels).toEqual({});

    await page.getByRole('button', { name: 'わたしのトリセツを見る' }).click();
    await expect(page.locator('.type-name')).toBeVisible();
    await page.getByRole('button', { name: 'あそぶ', exact: true }).click();
    await page.getByRole('button', { name: '結果を見る' }).click();
    await expect(page.locator('.result-score')).toContainText(`${mean}`);
  });
}

test('れんしゅうは、続けて遊ぶとレベルが動く', async ({ page }) => {
  await skipIntro(page);
  await page.goto('/');
  await page.getByRole('button', { name: /重さのまんなか/ }).click();
  const points: number[] = [];
  for (let i = 0; i < 5; i++) points.push(await playRound(page));
  await expect(page.locator('.result-level')).toBeVisible();
  const s = await save(page);
  expect(s.trials).toHaveLength(5);
  if (points.some((p) => p >= 65)) expect(s.levels.balance).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'もう5問' }).click();
  await expect(page.getByRole('heading', { name: '重さのまんなか' })).toBeVisible();
});

test('音を切ると、音のゲームは日替わりに出ない', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00'));
  await skipIntro(page);
  await page.goto('/');
  const row = page.locator('.today-row li');
  await expect(row).toHaveCount(5);
  await expect(row.filter({ hasText: '聴覚' })).toHaveCount(1);
  await page.getByRole('button', { name: '設定' }).click();
  await page.getByRole('switch', { name: /^音/ }).click();
  await page.getByRole('button', { name: 'あそぶ', exact: true }).click();
  await expect(row).toHaveCount(5);
  await expect(row.filter({ hasText: '聴覚' })).toHaveCount(0);
});

test('記録を消すには、確認がいる', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('zuretore-save'))
      localStorage.setItem('zuretore-save', JSON.stringify({ v: 1, onboarded: true, levels: { cut: 5 }, trials: [{ g: 'cut', at: 1, gap: 1, bias: 1, ring: 2, score: 90, lv: 1, m: 'practice' }] }));
  });
  await page.goto('/#/settings');
  await page.getByRole('button', { name: '記録をすべて消す' }).click();
  await page.getByRole('button', { name: 'やめる' }).click();
  expect((await save(page)).trials).toHaveLength(1);
  await page.getByRole('button', { name: '記録をすべて消す' }).click();
  await page.getByRole('button', { name: '記録を消す' }).click();
  await expect.poll(async () => (await save(page)).trials).toEqual([]);
});

test('一度ひらけば、オフラインでも動く', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'オフラインの再現は Chromium だけで行う');
  await skipIntro(page);
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50));
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'きょうの5問' })).toBeVisible();
  expect(await page.evaluate(() => document.fonts.load("40px 'Dela'", 'ズ').then((f) => f.length))).toBe(1);
  await page.getByRole('button', { name: /まっぷたつ/ }).click();
  await playRound(page);
});

test('結果のシェアは、共有できない環境ではコピーになり、答えを含まない', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'クリップボードの許可は Chromium だけで扱える');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.addInitScript(() => {
    const d = new Date();
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const t = ['clock', 'cups', 'color', 'cut', 'path'].map((g, i) => ({ g, gap: i * 3, ring: 8, score: 90 - i * 15, caught: i < 3 }));
    localStorage.setItem('zuretore-save', JSON.stringify({ v: 1, onboarded: true, daily: { [key]: t } }));
    Object.defineProperty(navigator, 'canShare', { value: undefined });
  });
  await page.goto('/#/play/daily');
  await page.getByRole('button', { name: '結果をシェア' }).click();
  await expect(page.getByText('結果をコピーしました')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('ピタリ度60');
  expect(text).toContain('自信の輪 3/5');
});
