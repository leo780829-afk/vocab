import { test, expect } from '@playwright/test';
import { watchErrors, SHOTS } from './helpers.js';

// WC-006: watercolor home screen with big mode icons. Layout checks at hd + uhd, plus the evidence shots.
let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

const KEY = 'tianrui-vocab-v1';

async function homeWithWrongWords(page) {
  // a class with a few wrong words so the review banner is shown too (load() fills in everything else)
  await page.addInitScript((key) => {
    if (localStorage.getItem(key)) return;
    const t = Date.now();
    const wrong = { apple: { w: 2, r: 0, t }, banana: { w: 1, r: 0, t }, cat: { w: 1, r: 0, t } };
    localStorage.setItem(key, JSON.stringify({ version: 1, classes: [{ id: 'c1', name: '三年甲班', grade: 3, wrong }], activeClassId: 'c1' }));
  }, KEY);
  await page.goto('/');
  await expect(page.locator('.home .review-banner')).toBeVisible();
  // every image on the home screen loaded (icons are lazy)
  await page.waitForFunction(() => [...document.querySelectorAll('.home img')].every((i) => i.complete && i.naturalWidth > 0));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

test('home: 12 big watercolor tiles fit without scrolling', async ({ page }, info) => {
  await homeWithWrongWords(page);
  await expect(page.locator('.mode-grid .mode-tile[data-mode]')).toHaveCount(12);

  const m = await page.evaluate(() => {
    const r = (el) => el.getBoundingClientRect();
    const grid = document.querySelector('.mode-grid');
    const side = document.querySelector('.home-side');
    const de = document.documentElement;
    const tiles = [...document.querySelectorAll('.mode-tile')].map((t) => {
      const tr = r(t);
      const icon = r(t.querySelector('.mt-icon .emo'));
      const inside = ['.mt-icon', '.mt-name', '.mt-desc'].every((s) => {
        const b = r(t.querySelector(s));
        return b.top >= tr.top - 0.5 && b.bottom <= tr.bottom + 0.5 && b.left >= tr.left - 0.5 && b.right <= tr.right + 0.5;
      });
      const desc = t.querySelector('.mt-desc');
      return { mode: t.dataset.mode, iconH: icon.height, inside, descClipped: desc.scrollHeight > desc.clientHeight + 1 || desc.scrollWidth > desc.clientWidth + 1 };
    });
    const buttons = [...document.querySelectorAll('.home button')].map(r);
    const friends = [...document.querySelectorAll('.home-friend')].map(r);
    const hits = [];
    for (const f of friends)
      for (const b of buttons) if (f.left < b.right - 1 && f.right > b.left + 1 && f.top < b.bottom - 1 && f.bottom > b.top + 1) hits.push([f, b]);
    const visibleFriends = friends.filter((f) => f.height > 0).length;
    return {
      vh: innerHeight,
      gridScroll: grid.scrollHeight - grid.clientHeight,
      sideScroll: side.scrollHeight - side.clientHeight,
      docOverflowX: de.scrollWidth - innerWidth,
      docOverflowY: de.scrollHeight - innerHeight,
      tiles,
      hits: hits.length,
      visibleFriends,
      friendsPointer: [...document.querySelectorAll('.home-friends, .home-forest')].map((e) => getComputedStyle(e).pointerEvents + '/' + e.getAttribute('aria-hidden')),
    };
  });

  await page.screenshot({ path: `${SHOTS}/${info.project.name === 'hd' ? 'wc6_home_1080p.png' : 'wc6_home_4k.png'}` });

  expect(m.gridScroll, 'no scrolling in .mode-grid').toBeLessThanOrEqual(1);
  expect(m.sideScroll, 'no scrolling in the sidebar').toBeLessThanOrEqual(1);
  expect(m.docOverflowX).toBeLessThanOrEqual(0);
  expect(m.docOverflowY).toBeLessThanOrEqual(0);
  for (const t of m.tiles) {
    expect(t.iconH, `${t.mode} icon >= 8% of the viewport height`).toBeGreaterThanOrEqual(0.08 * m.vh);
    expect(t.inside, `${t.mode} icon/name/desc inside the tile`).toBe(true);
    expect(t.descClipped, `${t.mode} desc not clipped`).toBe(false);
  }
  expect(m.visibleFriends, 'the five friends are shown').toBe(5);
  expect(m.hits, 'decorative friends never cover a button').toBe(0);
  expect(m.friendsPointer.every((p) => p === 'none/true')).toBe(true);

  // tiles still navigate
  await page.locator('.mode-tile[data-mode="tug"]').click();
  await expect(page.locator('.setup')).toBeVisible();
});

test('home without wrong words: no review banner, sidebar still balanced', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.locator('.home')).toBeVisible();
  await expect(page.locator('.home .review-banner')).toHaveCount(0);
  await page.waitForFunction(() => [...document.querySelectorAll('.home img')].every((i) => i.complete && i.naturalWidth > 0));
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const side = document.querySelector('.home-side');
    const grid = document.querySelector('.mode-grid');
    const mini = document.querySelector('.home-mini').getBoundingClientRect();
    const sr = side.getBoundingClientRect();
    return { sideScroll: side.scrollHeight - side.clientHeight, gridScroll: grid.scrollHeight - grid.clientHeight, gapBelowMini: sr.bottom - mini.bottom, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) };
  });
  await page.screenshot({ path: `${SHOTS}/${info.project.name === 'hd' ? 'wc6_home_nobanner_1080p.png' : 'wc6_home_nobanner_4k.png'}` });
  expect(m.sideScroll).toBeLessThanOrEqual(1);
  expect(m.gridScroll).toBeLessThanOrEqual(1);
  // the tools stay at the foot of the panel (no big empty band under them)
  expect(m.gapBelowMini).toBeLessThan(2 * m.rem);
});
