import { test, expect } from '@playwright/test';
import { watchErrors, gotoHome, startMode, shot, clickCorrect } from './helpers.js';

// Watercolor 2.5D race scene + map backdrop.
let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

const hd = (info) => info.project.name === 'hd';
const lane = (k) => `.lane[data-team="${k}"]`;
const visibleSprite = (page, k) =>
  page.locator(`${lane(k)} .lane-sprite`).evaluateAll((imgs) => imgs.filter((i) => getComputedStyle(i).visibility === 'visible').map((i) => i.className));
const translateX = (page, sel) =>
  page.locator(sel).evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);

// Every lane: scene + question fit inside the lane, options do not overlap each other.
async function assertLanesFit(page) {
  const report = await page.locator('.lane').evaluateAll((lanes) =>
    lanes.map((l) => {
      const lb = l.getBoundingClientRect();
      const inside = (r) => r.top >= lb.top - 1 && r.bottom <= lb.bottom + 1 && r.left >= lb.left - 1 && r.right <= lb.right + 1;
      const opts = [...l.querySelectorAll('.opt')].map((o) => o.getBoundingClientRect());
      const overlap = opts.some((a, i) => opts.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
      const track = l.querySelector('.lane-track').getBoundingClientRect();
      const body = l.querySelector('.lane-body');
      return {
        trackInside: inside(track),
        optsInside: opts.every(inside),
        overlap,
        bodyOverflow: body.scrollHeight > body.clientHeight + 1,
        bodyBelowScene: body.getBoundingClientRect().top >= track.bottom - 1,
        nOpts: opts.length,
      };
    }),
  );
  for (const r of report) {
    expect(r.nOpts).toBeGreaterThan(1);
    expect(r).toMatchObject({ trackInside: true, optsInside: true, overlap: false, bodyOverflow: false, bodyBelowScene: true });
  }
}

test('race scene: big sprites, run -> idle, parallax, cheer on win', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 3 });
  await expect(page.locator('.race-grid.n3')).toBeVisible();
  await expect(page.locator('.lane')).toHaveCount(3);

  // Big watercolor runner (old emoji was 2rem ≈ 40px at 1080p).
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  for (let k = 0; k < 3; k++) {
    await expect(page.locator(`${lane(k)} .lane-runner.is-sprite`)).toBeVisible();
    expect(await visibleSprite(page, k)).toEqual([expect.stringContaining('sprite-idle')]);
    const box = await page.locator(`${lane(k)} .lane-runner`).boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(7 * rem * 0.94 - 1);
    expect(box.height).toBeLessThanOrEqual(9.5 * rem);
  }
  const src = await page.locator(`${lane(0)} .sprite-run`).getAttribute('src');
  expect(src).toMatch(/art\/characters\/\w+_run\.webp$/);
  expect(await page.locator(`${lane(0)} .sprite-run`).evaluate((i) => i.complete && i.naturalWidth)).toBe(512);
  await expect(page.locator(`${lane(0)} .lane-goal img`)).toHaveAttribute('src', /art\/ui\/icon_1f3c1\.png$/);
  await assertLanesFit(page);

  const far0 = await translateX(page, `${lane(0)} .layer-far`);
  const near0 = await translateX(page, `${lane(0)} .layer-near`);
  const left0 = (await page.locator(`${lane(0)} .lane-runner`).boundingBox()).x;
  expect(far0).toBe(0);

  // Two correct answers on lane 0: run pose right away, idle again afterwards.
  for (let n = 1; n <= 2; n++) {
    expect(await clickCorrect(page, lane(0))).toBe(true);
    await expect(page.locator(`${lane(0)} .lane-runner`)).toHaveClass(/pose-run/);
    expect(await visibleSprite(page, 0)).toEqual([expect.stringContaining('sprite-run')]);
    await expect(page.locator(`${lane(0)} .lane-count`)).toHaveText(`${n}/5`);
    await expect(page.locator(`${lane(0)} .lane-runner`)).toHaveClass(/pose-idle/, { timeout: 2000 });
    expect(await visibleSprite(page, 0)).toEqual([expect.stringContaining('sprite-idle')]);
  }
  await page.waitForTimeout(500); // let the 0.4s eases settle
  expect(await page.locator(lane(0)).evaluate((el) => el.style.getPropertyValue('--p'))).toBe('0.4');
  const far1 = await translateX(page, `${lane(0)} .layer-far`);
  const mid1 = await translateX(page, `${lane(0)} .layer-mid`);
  const near1 = await translateX(page, `${lane(0)} .layer-near`);
  expect(far1).toBeLessThan(far0);
  // near moves fastest, far slowest
  expect(near1 - near0).toBeLessThan(mid1);
  expect(mid1).toBeLessThan(far1);
  expect((await page.locator(`${lane(0)} .lane-runner`).boundingBox()).x).toBeGreaterThan(left0 + 50);
  // untouched lanes stay put
  expect(await translateX(page, `${lane(1)} .layer-far`)).toBe(0);

  // a bit of progress on the other lanes for the review screenshot
  expect(await clickCorrect(page, lane(1))).toBe(true);
  await page.waitForTimeout(350);
  expect(await clickCorrect(page, lane(1))).toBe(true);
  expect(await clickCorrect(page, lane(2))).toBe(true);
  await page.waitForTimeout(900);
  await assertLanesFit(page);
  if (hd(info)) await shot(page, 'wc_race.png');

  // Lane 0 wins: cheer sprite + sparkles, above the trophy overlay; the others go back to idle.
  for (let n = 3; n <= 5; n++) {
    await page.waitForTimeout(350);
    expect(await clickCorrect(page, lane(0))).toBe(true);
  }
  await expect(page.locator(`${lane(0)}.winner`)).toBeVisible();
  await expect(page.locator(`${lane(0)}.is-over`)).toHaveCount(1);
  expect(await visibleSprite(page, 0)).toEqual([expect.stringContaining('sprite-cheer')]);
  await expect(page.locator(`${lane(0)} .sprite-cheer`)).toBeVisible();
  await expect(page.locator(`${lane(0)} .lane-sparkles`)).toBeVisible();
  expect(await page.locator(lane(0)).evaluate((el) => getComputedStyle(el, '::after').content)).toContain('🏆');
  expect(await page.locator(`${lane(0)} .lane-bob`).evaluate((el) => getComputedStyle(el).animationName)).toBe('runner-cheer');
  for (const k of [1, 2]) {
    await expect(page.locator(`${lane(k)}.is-over`)).toHaveCount(1);
    expect(await visibleSprite(page, k)).toEqual([expect.stringContaining('sprite-idle')]);
  }
  if (hd(info)) await shot(page, 'wc_race_win.png');
  await expect(page.locator('.result')).toBeVisible({ timeout: 10000 });
});

test('race scene: wrong answer does not move the runner', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 2 });
  const wrong = page.locator(`${lane(0)} .opt:not([data-correct="1"])`).first();
  await wrong.click({ force: true });
  await expect(page.locator(lane(0))).toHaveClass(/shake/);
  await expect(page.locator(`${lane(0)} .lane-count`)).toHaveText('0/5');
  expect(await page.locator(lane(0)).evaluate((el) => el.style.getPropertyValue('--p'))).toBe('0');
  await expect(page.locator(`${lane(0)} .lane-runner`)).toHaveClass(/pose-idle/);
});

for (const n of [2, 3, 4]) {
  test(`race scene layout fits with ${n} players`, async ({ page }, info) => {
    await gotoHome(page);
    await startMode(page, 'race', { target: 5, time: 180, teamCount: n });
    await expect(page.locator(`.race-grid.n${n}`)).toBeVisible();
    for (let k = 0; k < n; k++) await clickCorrect(page, lane(k));
    await page.waitForTimeout(900);
    await assertLanesFit(page);
    const scene = await page.locator(`${lane(0)} .lane-track`).boundingBox();
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    expect(scene.height).toBeGreaterThanOrEqual(9 * rem);
    expect(scene.height).toBeLessThanOrEqual(11 * rem + 1);
    if (hd(info)) await shot(page, `wc_race_n${n}.png`);
    else await shot(page, `wc_race_n${n}_uhd.png`);
  });
}

test('race: custom emoji team falls back to the emoji runner', async ({ page }) => {
  await gotoHome(page);
  // teamPatch (test harness only) swaps lane 1 to a custom emoji with no character art
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 2, teamPatch: [null, { id: 'custom', emoji: '🐼', name: 'Team Panda' }] });
  await expect(page.locator(`${lane(0)} .lane-runner.is-sprite`)).toBeVisible();
  await expect(page.locator(`${lane(1)} .lane-runner.is-emoji`)).toBeVisible();
  await expect(page.locator(`${lane(1)} .lane-sprite`)).toHaveCount(0);
  await expect(page.locator(`${lane(1)} .lane-runner img.emo`)).toBeVisible();
  expect(await clickCorrect(page, lane(1))).toBe(true);
  await expect(page.locator(`${lane(1)} .lane-count`)).toHaveText('1/5');
  await page.waitForTimeout(500);
  expect(await page.locator(lane(1)).evaluate((el) => el.style.getPropertyValue('--p'))).toBe('0.2');
});

test('race scene respects prefers-reduced-motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHome(page);
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 2 });
  expect(await page.locator(`${lane(0)} .lane-bob`).evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  expect(await visibleSprite(page, 0)).toEqual([expect.stringContaining('sprite-idle')]);
});

test('map: watercolor backdrop layers, sprite avatars, scroll parallax', async ({ page }, info) => {
  await gotoHome(page);
  await page.locator('.mode-tile[data-mode="map"]').click();
  await expect(page.locator('.map-screen')).toBeVisible();
  await expect(page.locator('.map-backdrop .map-layer')).toHaveCount(3);
  for (const k of ['far', 'mid', 'near']) {
    const bg = await page.locator(`.map-layer-${k}`).evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bg).toContain(`art/bg/${k}.webp`);
    const ok = await page.evaluate(async (u) => (await fetch(u)).ok, `art/bg/${k}.webp`);
    expect(ok).toBe(true);
  }
  const sprites = page.locator('.map-marker .map-sprite');
  expect(await sprites.count()).toBeGreaterThan(0);
  await expect(sprites.first()).toHaveAttribute('src', /art\/characters\/\w+_idle\.webp$/);
  await expect.poll(() => sprites.first().evaluate((i) => i.complete && i.naturalWidth)).toBe(512);
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect((await sprites.first().boundingBox()).height).toBeGreaterThanOrEqual(6 * rem);
  expect(await page.locator('.map-avatar').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('map-bob');
  // stages still clickable (modal opens)
  await page.locator('.map-stage').first().dispatchEvent('pointerdown');
  await expect(page.locator('.modal')).toBeVisible();
  await page.locator('.modal .btn', { hasText: '關閉' }).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(page.locator('.map-screen')).toBeVisible();

  // Scroll parallax: layers slide sideways, near faster than far.
  const body = page.locator('.map-body');
  expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await body.evaluate((el) => el.scrollTo(0, 0));
  await expect.poll(() => translateX(page, '.map-layer-near')).toBe(0);
  await body.evaluate((el) => el.scrollTo(0, 300));
  await expect.poll(() => translateX(page, '.map-layer-near')).toBeLessThan(-1);
  const far = await translateX(page, '.map-layer-far');
  const mid = await translateX(page, '.map-layer-mid');
  const near = await translateX(page, '.map-layer-near');
  expect(far).toBeLessThan(0);
  expect(near).toBeLessThan(mid);
  expect(mid).toBeLessThan(far);
  await body.evaluate((el) => el.scrollTo(0, 0));
  await page.waitForTimeout(400);
  if (hd(info)) await shot(page, 'wc_map.png');
});
