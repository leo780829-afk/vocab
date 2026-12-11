import { test, expect } from '@playwright/test';
import { watchErrors, SHOTS } from './helpers.js';

// 幸運大轉盤 replaces 闖關地圖 on the home grid (Leo 12/12).
let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});
const hd = (info) => info.project.name === 'hd';

async function openWheel(page) {
  await page.goto('/');
  await expect(page.locator('.home')).toBeVisible();
  await page.locator('.mode-tile[data-mode="wheel"]').click();
  await expect(page.locator('.wheel-screen')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const labels = (page) => page.locator('.wheel-label').allTextContents();

// which slice sits under the top pointer, from the rotor angle
async function sliceUnderPointer(page) {
  return page.evaluate(() => {
    const rot = Number(document.querySelector('.wheel-box').dataset.rotation);
    const n = document.querySelectorAll('.wheel-label').length;
    const step = 360 / n;
    return Math.floor((((-rot % 360) + 360) % 360) / step) % n;
  });
}

test('home: 12 tiles, no 闖關地圖, has 幸運大轉盤 with a clean icon', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('.mode-grid .mode-tile')).toHaveCount(12);
  await expect(page.locator('.mode-tile[data-mode="map"]')).toHaveCount(0);
  await expect(page.locator('.home')).not.toContainText('闖關地圖');
  const tile = page.locator('.mode-tile[data-mode="wheel"]');
  await expect(tile).toContainText('幸運大轉盤');
  await page.waitForFunction(() => [...document.querySelectorAll('.home img')].every((i) => i.complete && i.naturalWidth > 0));
  await expect(tile.locator('.mt-icon img')).toHaveAttribute('src', /art\/ui\/icon_1f3a1\.png$/);
  const grid = await page.evaluate(() => document.querySelector('.mode-grid').scrollHeight - document.querySelector('.mode-grid').clientHeight);
  expect(grid).toBeLessThanOrEqual(1);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/wc8_home_wheel_tile${hd(info) ? '' : '_4k'}.png` });
});

test('wheel: presets, spin lands and shows the result, editing persists', async ({ page }, info) => {
  await openWheel(page);
  // default = reward pack, 8 slices
  await expect(page.locator('.wheel-preset.on')).toHaveAttribute('data-preset', 'reward');
  expect(await labels(page)).toEqual(['加 1 分', '加 2 分', '加 3 分', '貼紙 1 張', '貼紙 2 張', '免背 1 字', '全隊加 1 分', '再轉一次']);

  // layout: wheel big, labels inside the wheel, panel does not overlap the wheel
  const lay = await page.evaluate(() => {
    const r = (s) => document.querySelector(s).getBoundingClientRect();
    const box = r('.wheel-box'), panel = r('.wheel-panel'), btn = r('.wheel-spin');
    const labels = [...document.querySelectorAll('.wheel-label')].map((t) => t.getBoundingClientRect());
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2, rad = box.width * 0.44;
    const inside = labels.every((l) => [[l.left, l.top], [l.right, l.top], [l.left, l.bottom], [l.right, l.bottom]].every(([x, y]) => Math.hypot(x - cx, y - cy) <= rad + 2));
    return { wheelH: box.height / innerHeight, panelOverlap: panel.left < box.right - 1, btnBelow: btn.top >= box.bottom - 1, btnInside: btn.bottom <= innerHeight, inside, panelInside: panel.right <= innerWidth + 1 && panel.bottom <= innerHeight + 1 };
  });
  expect(lay.wheelH).toBeGreaterThan(0.6);
  expect(lay).toMatchObject({ panelOverlap: false, btnBelow: true, btnInside: true, inside: true, panelInside: true });
  await page.screenshot({ path: `${SHOTS}/wc8_wheel_screen${hd(info) ? '' : '_4k'}.png` });

  // preset switch
  await page.locator('.wheel-preset[data-preset="fun"]').click();
  expect(await labels(page)).toEqual(['深蹲 5 下', '大聲唸單字 3 遍', '幫老師擦黑板', '模仿小動物 3 秒', '安全過關！', '全班鼓掌']);
  await page.locator('.wheel-preset[data-preset="mixed"]').click();
  expect((await labels(page)).length).toBe(8);
  await page.locator('.wheel-preset[data-preset="reward"]').click();

  // spin -> result
  await page.locator('.wheel-spin').click();
  await expect(page.locator('.wheel-spin')).toBeDisabled();
  await expect(page.locator('.wheel-result')).toBeVisible({ timeout: 9000 });
  const winner = Number(await page.locator('.wheel-result').getAttribute('data-winner'));
  const label = await page.locator('.wheel-result').getAttribute('data-label');
  expect(await sliceUnderPointer(page)).toBe(winner);
  expect((await labels(page))[winner]).toBe(label);
  await expect(page.locator('.wheel-result-label')).toHaveText(label);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/wc8_wheel_result${hd(info) ? '' : '_4k'}.png` });

  // a points slice offers team buttons that add to the scoreboard
  if (/^加 \d 分$/.test(label)) {
    await expect(page.locator('.wheel-team')).toHaveCount(5);
    await page.locator('.wheel-team').first().click();
    await expect(page.locator('.wheel-result')).toHaveCount(0);
  } else {
    await page.locator('.wheel-result-actions .btn', { hasText: '關閉' }).click();
    await expect(page.locator('.wheel-result')).toHaveCount(0);
  }

  // edit: rename, add, delete, persist across reload, restore default
  await page.locator('.wheel-edit-toggle').click();
  const first = page.locator('.wheel-input').first();
  await first.fill('加 5 分');
  await first.press('Tab');
  await page.locator('.wheel-add').click();
  expect((await labels(page)).length).toBe(9);
  expect((await labels(page))[0]).toBe('加 5 分');
  await page.locator('.wheel-del').last().click();
  expect((await labels(page)).length).toBe(8);
  // leave and come back (a hard reload would abort in-flight audio/favicon requests and trip the error watcher)
  await page.locator('.btn.back').click();
  await expect(page.locator('.home')).toBeVisible();
  await page.locator('.mode-tile[data-mode="wheel"]').click();
  await expect(page.locator('.wheel-screen')).toBeVisible();
  expect((await labels(page))[0]).toBe('加 5 分');
  await page.locator('.wheel-edit-toggle').click();
  await page.locator('.wheel-reset').click();
  await page.locator('.modal .btn', { hasText: '確定' }).click();
  expect((await labels(page))[0]).toBe('加 1 分');

  // back home
  await page.locator('.btn.back').click();
  await expect(page.locator('.home')).toBeVisible();
});
