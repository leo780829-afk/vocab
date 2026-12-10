import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { watchErrors, gotoHome, startMode, clickCorrect, multiTouch, centerOf } from './helpers.js';

// 像素森林（原型）: toggle, pixel race skin, pixel level map. Evidence screenshots (hd only) go to
// /workspace/vocab_pixel_proto_evidence.
const EVIDENCE = '/workspace/vocab_pixel_proto_evidence';
mkdirSync(EVIDENCE, { recursive: true });
const hd = (info) => info.project.name === 'hd';
const ev = (page, info, name) => (hd(info) ? page.screenshot({ path: `${EVIDENCE}/${name}` }) : null);

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

// Every pixel canvas must be shown at an exact integer multiple of its art buffer (crisp pixels).
async function canvasInfo(locator) {
  return locator.evaluateAll((cs) =>
    cs.map((c) => {
      const r = c.getBoundingClientRect();
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let opaque = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i]) opaque++;
      return { w: c.width, h: c.height, cssW: r.width, cssH: r.height, opaque, rendering: getComputedStyle(c).imageRendering };
    }),
  );
}
function expectCrisp(list) {
  expect(list.length).toBeGreaterThan(0);
  for (const c of list) {
    const k = c.cssW / c.w;
    expect(k, 'integer scale').toBe(Math.round(k));
    expect(c.cssH / c.h).toBe(k);
    expect(k).toBeGreaterThanOrEqual(1);
    expect(c.rendering).toBe('pixelated');
    expect(c.opaque, 'canvas actually drew something').toBeGreaterThan(100);
  }
}

test('pixel toggle: off by default, switches on/off, persists, ?pixel=1 flag', async ({ page }, info) => {
  await gotoHome(page);
  const toggle = page.locator('.px-toggle');
  await expect(toggle).toBeVisible();
  await expect(toggle).toContainText('像素森林（原型）');
  await expect(toggle).toHaveAttribute('data-on', '0');
  await expect(page.locator('.px-map-btn')).toHaveCount(0);
  const tb = await toggle.boundingBox();
  expect(tb.height).toBeGreaterThanOrEqual(96);
  await ev(page, info, 'home_pixel_off_original.png');

  await toggle.click();
  await expect(page.locator('.px-toggle')).toHaveAttribute('data-on', '1');
  await expect(page.locator('.px-map-btn')).toBeVisible();
  expect((await page.locator('.px-map-btn').boundingBox()).height).toBeGreaterThanOrEqual(96);
  await page.reload();
  await expect(page.locator('.px-toggle')).toHaveAttribute('data-on', '1');
  await ev(page, info, 'home_pixel_on_toggle.png');

  await page.locator('.px-toggle').click();
  await expect(page.locator('.px-toggle')).toHaveAttribute('data-on', '0');
  await expect(page.locator('.px-map-btn')).toHaveCount(0);

  await page.goto('/?pixel=1');
  await expect(page.locator('.px-toggle')).toHaveAttribute('data-on', '1');
  await page.goto('/?pixel=0');
  await expect(page.locator('.px-toggle')).toHaveAttribute('data-on', '0');
});

test('pixel OFF: race is the original (emoji track, no pixel canvas)', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 3, time: 180, teamCount: 4 });
  await expect(page.locator('.race-grid')).toBeVisible();
  await expect(page.locator('.lane-track')).toHaveCount(4);
  await expect(page.locator('.px-track, .px-canvas')).toHaveCount(0);
  await expect(page.locator('.race.pixel')).toHaveCount(0);
  await ev(page, info, 'race_pixel_off_original.png');
});

test('pixel ON: race runs to a winner with the pixel forest skin and celebrating fawn', async ({ page }, info) => {
  await page.goto('/?pixel=1');
  await expect(page.locator('.home')).toBeVisible();
  await startMode(page, 'race', { target: 3, time: 180, teamCount: 4 });
  await expect(page.locator('.race.pixel')).toBeVisible();
  await expect(page.locator('.px-track')).toHaveCount(4);
  await expect(page.locator('.lane-track')).toHaveCount(0);
  await page.waitForTimeout(400);
  expectCrisp(await canvasInfo(page.locator('.px-track-canvas')));
  // option buttons stay big enough for little fingers
  for (const b of await page.locator('.lane .opt').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(96);

  // mid-race: lanes at different progress, fawns walking
  await clickCorrect(page, '.lane[data-team="0"]');
  await page.waitForTimeout(450);
  await clickCorrect(page, '.lane[data-team="0"]');
  await clickCorrect(page, '.lane[data-team="2"]');
  await expect(page.locator('.lane[data-team="0"] .lane-count')).toHaveText('2/3');
  await page.waitForTimeout(250);
  await ev(page, info, 'race_pixel_mid.png');

  await page.waitForTimeout(400);
  await clickCorrect(page, '.lane[data-team="0"]');
  await expect(page.locator('.lane[data-team="0"] .px-winner')).toBeVisible();
  await expect(page.locator('.lane[data-team="0"] .px-winner')).toContainText('抵達終點');
  await page.waitForTimeout(500);
  expectCrisp(await canvasInfo(page.locator('.px-winner-canvas')));
  await ev(page, info, 'race_pixel_winner_celebrate.png');
  await expect(page.locator('.result')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.result h1')).toContainText('獲勝');
});

test('pixel ON: four simultaneous touches in four lanes all register', async ({ page }) => {
  await page.goto('/?pixel=1');
  await expect(page.locator('.home')).toBeVisible();
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 4 });
  await expect(page.locator('.race.pixel')).toBeVisible();
  const client = await page.context().newCDPSession(page);
  const pts = [];
  for (let k = 0; k < 4; k++) {
    const o = page.locator(`.lane[data-team="${k}"] .opt[data-correct="1"]`).first();
    await o.waitFor();
    pts.push(await centerOf(o));
  }
  await multiTouch(client, pts);
  for (let k = 0; k < 4; k++) await expect(page.locator(`.lane[data-team="${k}"] .lane-count`)).toHaveText('1/5');
});

test('pixel level map: renders, nodes >= 96px, locked nodes stay shut, tapping a node launches its game, stars saved', async ({ page }, info) => {
  await page.goto('/?pixel=1');
  await page.locator('.px-map-btn').click();
  await expect(page.locator('.px-map-screen')).toBeVisible();
  const nodes = page.locator('.px-node');
  await expect(nodes).toHaveCount(8);
  await page.waitForTimeout(1200);
  expectCrisp(await canvasInfo(page.locator('.px-map-bg')));
  for (const n of await nodes.all()) {
    const b = await n.locator('.px-node-badge').boundingBox();
    expect(b.width).toBeGreaterThanOrEqual(96);
    expect(b.height).toBeGreaterThanOrEqual(96);
    const fs = await n.locator('.px-node-name').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    if (hd(info)) expect(fs).toBeGreaterThanOrEqual(32);
  }
  expect((await page.locator('.px-back').boundingBox()).height).toBeGreaterThanOrEqual(96);
  await expect(page.locator('.px-node[data-locked="0"]')).toHaveCount(1);
  await ev(page, info, 'level_map.png');

  // a locked node does not launch anything
  await page.locator('.px-node[data-stage="3"]').click();
  await page.waitForTimeout(600);
  await expect(page.locator('.px-map-screen')).toBeVisible();

  // node 1 -> the fawn walks there, then the quiz starts
  await page.locator('.px-node[data-stage="0"]').click();
  await expect(page.locator('.game-wrap[data-mode="quiz"]')).toBeVisible({ timeout: 8000 });
  for (let i = 0; i < 40 && !(await page.locator('.result').isVisible()); i++) {
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: '回像素地圖' }).click();
  await expect(page.locator('.px-map-screen')).toBeVisible();
  await expect(page.locator('.px-node[data-stage="0"]')).toHaveClass(/cleared/);
  await expect(page.locator('.px-node[data-stage="0"] .px-node-stars')).toContainText('★');
  await expect(page.locator('.px-node[data-stage="1"]')).toHaveAttribute('data-locked', '0');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tianrui-pixel-stages')));
  expect(saved.stars.p1).toBeGreaterThanOrEqual(1);
  await page.waitForTimeout(2200); // fawn walks on to the newly opened node
  await ev(page, info, 'level_map_after_stage1.png');
  const at = await page.evaluate(() => JSON.parse(localStorage.getItem('tianrui-pixel-stages')).at);
  expect(at).toBe(1);
});

test('words unchanged: same count as words.json on master', async ({ page }) => {
  const master = JSON.parse(execSync('git show master:src/data/words.json', { maxBuffer: 64 * 1024 * 1024 }).toString()).length;
  const here = JSON.parse(execSync('cat src/data/words.json', { maxBuffer: 64 * 1024 * 1024 }).toString()).length;
  expect(here).toBe(master);
  await page.goto('/?pixel=1');
  await expect(page.locator('.home')).toBeVisible();
  expect(await page.evaluate(() => window.__vocabApp.BANK.length)).toBe(master);
  await expect(page.locator('.bank-count')).toContainText(String(master));
});
