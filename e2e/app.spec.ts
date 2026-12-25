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

    await expect(page.getByRole('img', { name: /の絵$/ })).toBeVisible();
    await page.getByRole('button', { name: 'トリセツを見る' }).click();
    await expect(page.locator('.type-name')).toBeVisible();
    await page.getByRole('button', { name: 'あそぶ', exact: true }).click();
    await page.getByRole('button', { name: '結果を見る' }).click();
    await expect(page.locator('.result-score')).toContainText(`${mean}`);
  });
}

/** ほかのアプリに切りかえて、戻ってくる */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);

test('開いたまま日付が変わっても、戻ってくればその日の問題になる', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T23:58:00'));
  await skipIntro(page);
  await page.goto('/');
  await expect(page.getByText('第2回')).toBeVisible();
  await setHidden(page, true);
  await page.clock.setFixedTime(new Date('2026-12-27T07:30:00'));
  await setHidden(page, false);
  await expect(page.getByText('第3回')).toBeVisible();
});

test('計っている途中で画面をはなれたら、同じ問題をはじめからやり直せる', async ({ page }) => {
  await skipIntro(page);
  await page.goto('/#/play/clock');
  // まだ始めていなければ、はなれても何も起きない
  await page.getByRole('button', { name: 'はじめる' }).click();
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.locator('canvas')).toBeVisible();
  await page.locator('canvas').click();
  await expect(page.locator('.play')).toHaveClass(/dark/);
  await setHidden(page, true);
  await setHidden(page, false);
  await expect(page.getByText('はじめからやり直します')).toBeVisible();
  expect((await save(page)).trials ?? []).toEqual([]);
  await playRound(page);
  expect((await save(page)).trials).toHaveLength(1);
});

test('遊ばなかった日の絵を、作品集からあとで刷れる', async ({ page }) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date('2027-01-02T12:00:00'));
  await skipIntro(page);
  await page.goto('/');
  await page.getByRole('button', { name: '作品集', exact: true }).click();
  await expect(page.getByRole('button', { name: /まだ刷っていない絵/ })).toHaveCount(2);
  await expect(page.getByRole('button', { name: '次の月' })).toBeDisabled();
  await page.getByRole('button', { name: '前の月' }).click();
  await expect(page.getByRole('button', { name: /まだ刷っていない絵/ })).toHaveCount(7);
  await page.getByRole('button', { name: /^12月25日/ }).click();
  await playRound(page);
  // やめると作品集へ戻り、とちゅうまでの絵が残っている
  await page.getByRole('button', { name: 'やめる' }).click();
  await page.getByRole('button', { name: '前の月' }).click();
  await page.getByRole('button', { name: /^12月25日 とちゅう\(1\/5\)/ }).click();
  for (let i = 0; i < 4; i++) await playRound(page);
  await expect(page.getByRole('heading', { name: 'もみの木' })).toBeVisible();
  const s = await save(page);
  expect(Object.keys(s.daily)).toEqual(['2026-12-25']);
  await page.getByRole('button', { name: '作品集へ' }).click();
  await expect(page.getByText('刷り上がった絵は1枚')).toBeVisible();
});

test('先の日付や、ありえない日付のアドレスでは、きょうの問題になる', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00'));
  await skipIntro(page);
  await page.goto('/#/play/daily/2027-05-05');
  await playRound(page);
  expect(Object.keys((await save(page)).daily)).toEqual(['2026-12-26']);
});

test('きょうの分を終えたら、ホームからもう1枚刷れる', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00'));
  await page.addInitScript(() => {
    const t = ['clock', 'cups', 'color', 'cut', 'path'].map((g) => ({ g, gap: 3, ring: 8, score: 70, caught: true }));
    localStorage.setItem('zuretore-save', JSON.stringify({ v: 1, onboarded: true, daily: { '2026-12-27': t, '2026-12-26': t } }));
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'もう1枚刷る(第1回)' }).click();
  await expect(page.getByRole('button', { name: 'はじめる' })).toBeVisible();
  expect(page.url()).toContain('2026-12-25');
});

test('画面が作れなくなっても、真っ白にならず開きなおせる', async ({ page }) => {
  page.removeAllListeners('pageerror');
  await skipIntro(page);
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '開きなおす' })).toBeVisible();
});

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

test('振動の設定は、振動できる端末にだけ出る。ほかの端末の説明は見せない', async ({ page }) => {
  await skipIntro(page);
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: () => true }));
  await page.goto('/#/settings');
  await expect(page.getByRole('switch', { name: '振動', exact: true })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/iPhone|Android/);

  await page.addInitScript(() => delete (Navigator.prototype as { vibrate?: unknown }).vibrate);
  await page.reload();
  await expect(page.getByRole('switch', { name: /^音/ })).toBeVisible();
  await expect(page.getByRole('switch', { name: '振動', exact: true })).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/iPhone|Android/);
});

test('毎日のお知らせは、アプリ版の設定にだけ出て、はじめは切ってある', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', '通知の許可は Chromium だけで扱える');
  await skipIntro(page);
  await page.goto('/#/settings');
  await expect(page.getByRole('switch')).toHaveCount(3);

  // アプリ版のふりをする(プラグインはブラウザ用の実装で動く)
  await page.addInitScript(() => Object.assign(window, { CapacitorCustomPlatform: { name: 'android', plugins: {} } }));
  await page.reload();
  const toggle = page.getByRole('switch', { name: /毎日のお知らせ/ });
  await expect(toggle).not.toBeChecked();
  await context.grantPermissions(['notifications']);
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.getByLabel(/^知らせる時刻/).fill('07:30');
  await expect(page.getByText('1時間ほど遅れることがあります')).toBeVisible();
  await page.screenshot({ path: `screens/${test.info().project.name}/settings-reminder.png` });
  expect((await save(page)).settings.reminder).toBe('07:30');
  await toggle.click();
  await expect(page.getByLabel(/^知らせる時刻/)).toHaveCount(0);
  expect((await save(page)).settings.reminder).toBeNull();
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
  await page.getByRole('button', { name: '絵をシェア' }).click();
  await expect(page.getByText('結果をコピーしました')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('ピタリ度60');
  expect(text).toContain('自信の輪 3/5');
});
