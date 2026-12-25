import { expect, type Page } from '@playwright/test';

type XY = [number, number];

/** 舞台の座標(360×440)で操作する */
async function stage(page: Page) {
  const box = (await page.locator('canvas').boundingBox())!;
  const at = ([x, y]: XY): XY => [box.x + (x / 360) * box.width, box.y + (y / 440) * box.height];
  return {
    tap: async (p: XY) => page.mouse.click(...at(p)),
    drag: async (pts: XY[]) => {
      await page.mouse.move(...at(pts[0]));
      await page.mouse.down();
      for (const p of pts.slice(1)) await page.mouse.move(...at(p), { steps: 5 });
      await page.mouse.up();
    },
  };
}

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name });

/** 各ゲームを、人と同じ手順で答えまで進める */
const PLAY: Record<string, (page: Page) => Promise<void>> = {
  くらやみ時計: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await expect(page.locator('.play')).toHaveClass(/dark/);
    await page.waitForTimeout(1500);
    await s.tap([180, 200]);
  },
  みえない水: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await page.waitForTimeout(1500);
    for (const x of [68, 105, 180, 255, 292]) await s.tap([x, 200]);
  },
  音スケッチ: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await expect(async () => {
      await s.drag([[30, 300], [120, 100], [220, 300], [332, 120]]);
      await expect(button(page, '決める')).toBeEnabled({ timeout: 200 });
    }).toPass({ timeout: 8000 });
    await button(page, '決める').click();
  },
  ふるえの写し: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await expect(page.getByRole('status')).toHaveText(/タップ$/, { timeout: 10_000 });
    for (let i = 0; i < 8 && !(await button(page, /この輪で勝負/).isVisible()); i++) {
      await s.tap([180, 200]);
      await page.waitForTimeout(220);
    }
  },
  色のまんなか: async (page) => {
    await (await stage(page)).drag([[100, 300], [240, 300]]);
    await button(page, 'この色で決める').click();
  },
  ゆうれいボール: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await expect(page.getByRole('status')).toHaveText(/いま止まりました/, { timeout: 8000 });
    await s.tap([200, 240]);
    await button(page, 'ここに決める').click();
  },
  重さのまんなか: async (page) => {
    await (await stage(page)).tap([180, 215]);
    await button(page, 'ここで支える').click();
  },
  まっぷたつ: async (page) => {
    await (await stage(page)).drag([[120, 20], [250, 400]]);
    await button(page, 'ここで切る').click();
  },
  やみの道: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await expect(page.getByRole('status')).toHaveText(/たどって$/, { timeout: 8000 });
    await s.drag([[80, 120], [250, 160], [120, 280], [290, 330]]);
    await button(page, '決める').click();
  },
  ホタルの数: async (page) => {
    const s = await stage(page);
    await s.tap([180, 200]);
    await expect(page.getByRole('status')).toHaveText(/何匹いた/, { timeout: 5000 });
    await s.drag([[60, 362], [180, 362]]);
    await button(page, '決める').click();
  },
};

/** 出題中のゲームを見分けて1問遊び、点数を返す。look は、輪を置く場面と答え合わせの場面で呼ばれる */
export async function playRound(page: Page, look?: (scene: 'ring' | 'reveal') => Promise<void>): Promise<number> {
  const name = (await page.locator('.play-head > b').textContent())!;
  const start = button(page, 'はじめる');
  if (await start.isVisible()) await start.click();
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(150);
  await PLAY[name](page);
  await expect(button(page, /この輪で勝負/)).toBeVisible();
  const slider = page.getByLabel('自信の輪の大きさ');
  await slider.focus();
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowLeft');
  await look?.('ring');
  await button(page, /この輪で勝負/).click();
  const next = page.locator('.verdict .btn');
  await expect(next).toBeEnabled({ timeout: 6000 });
  const points = Number(await page.locator('.points b').textContent());
  expect(points).toBeGreaterThanOrEqual(0);
  expect(points).toBeLessThanOrEqual(100);
  await expect(page.locator('.verdict')).not.toContainText(/NaN|undefined|Infinity/);
  await look?.('reveal');
  await next.click();
  return points;
}
