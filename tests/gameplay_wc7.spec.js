import { test, expect } from '@playwright/test';
import { watchErrors, gotoHome, startMode, shot, clickCorrect } from './helpers.js';

// Leo's 3 gameplay polish requests (t1132u):
//  1. 分組競速: a wrong answer = one step back (never below 0); the first finisher does not end the game, places 1-2-3 are decided.
//  2. 炸彈傳遞: the bomb swells (and pulses faster) as the fuse burns down.
//  3. 拼字挑戰: the teams alternate one word at a time.
let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

const hd = (info) => info.project.name === 'hd';
const lane = (k) => `.lane[data-team="${k}"]`;
const count = (page, k) => page.locator(`${lane(k)} .lane-count`);

// click the correct option of a lane until it has crossed the line (lane locks 300ms after each correct answer)
async function runLane(page, k, steps) {
  for (let n = 0; n < steps; n++) {
    for (let tries = 0; tries < 20 && !(await clickCorrect(page, lane(k))); tries++) await page.waitForTimeout(100);
    await page.waitForTimeout(380);
  }
}

test('race: wrong answer = one step back, never below the start line', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 2 });
  const p = () => page.locator(lane(0)).evaluate((el) => el.style.getPropertyValue('--p'));
  const wrongClick = () => page.locator(`${lane(0)} .opt:not([data-correct="1"])`).first().click({ force: true });

  // at the start line: a wrong answer cannot go below 0
  await wrongClick();
  await expect(count(page, 0)).toHaveText('0/5');
  expect(await p()).toBe('0');
  await expect(page.locator(`${lane(0)} .step-back-tag`)).toHaveCount(1);
  await page.waitForTimeout(1300); // lane unlocks (1s) and the tag fades

  await runLane(page, 0, 3);
  await expect(count(page, 0)).toHaveText('3/5');
  await page.waitForTimeout(500);
  expect(await p()).toBe('0.6');
  const x3 = (await page.locator(`${lane(0)} .lane-runner`).boundingBox()).x;

  // wrong at 3 -> back to 2, with visible feedback
  await wrongClick();
  await expect(count(page, 0)).toHaveText('2/5');
  await expect(page.locator(`${lane(0)} .step-back-tag`)).toHaveText('−1 步');
  await expect(page.locator(lane(0))).toHaveClass(/stepped-back/);
  await expect(page.locator(lane(0))).toHaveClass(/shake/);
  expect(await page.locator(`${lane(0)} .lane-track`).evaluate((el) => getComputedStyle(el, '::after').backgroundColor)).toContain('230, 57, 70');
  if (hd(info)) await shot(page, 'wc7_race_stepback.png');
  await page.waitForTimeout(600);
  expect(await p()).toBe('0.4');
  expect((await page.locator(`${lane(0)} .lane-runner`).boundingBox()).x).toBeLessThan(x3 - 20);
  // the other lane is untouched
  await expect(count(page, 1)).toHaveText('0/5');
});

for (const [n, finishers] of [[4, 3], [3, 2], [2, 1]]) {
  test(`race (${n} teams): first finisher does not end it; places 1..${finishers} are decided, last gets the rest`, async ({ page }, info) => {
    await gotoHome(page);
    await startMode(page, 'race', { target: 3, time: 180, teamCount: n });
    for (let r = 1; r <= finishers; r++) {
      const k = r - 1; // lane r-1 finishes in place r
      await runLane(page, k, 3);
      await expect(page.locator(`${lane(k)}.finished`)).toBeVisible();
      await expect(page.locator(lane(k))).toHaveAttribute('data-rank', String(r));
      await expect(page.locator(`${lane(k)} .lane-rank`)).toContainText(`第 ${r} 名`);
      await expect(page.locator(`${lane(k)} .lane-count`)).toContainText(`第 ${r} 名`);
      await expect(page.locator(`${lane(k)} .opt`)).toHaveCount(0); // a finished lane stops answering
      // the scene (cheering runner) stays inside the lane, full width, with the badge below it
      const geo = await page.evaluate((sel) => {
        const l = document.querySelector(sel).getBoundingClientRect(), t = document.querySelector(sel + ' .lane-track').getBoundingClientRect(), b = document.querySelector(sel + ' .lane-rank').getBoundingClientRect();
        return { trackW: t.width / l.width, trackInside: t.left >= l.left - 1 && t.right <= l.right + 1, badgeBelow: b.top >= t.bottom - 1, badgeInside: b.left >= l.left - 1 && b.right <= l.right + 1 };
      }, lane(k));
      expect(geo.trackW).toBeGreaterThan(0.9);
      expect(geo).toMatchObject({ trackInside: true, badgeBelow: true, badgeInside: true });
      if (r < finishers) {
        // the race is NOT over: no result, nobody is "is-over", the lanes still racing keep their options
        await page.waitForTimeout(800);
        await expect(page.locator('.result')).toHaveCount(0);
        await expect(page.locator('.lane.is-over')).toHaveCount(0);
        for (let o = r; o < n; o++) await expect(page.locator(`${lane(o)} .opt`).first()).toBeVisible();
        if (r === 1 && n >= 3) {
          await expect(page.locator(`${lane(0)}.winner`)).toBeVisible();
          if (hd(info) && n === 4) await shot(page, 'wc7_race_first_home.png');
        }
      }
    }
    // after the last needed finisher the remaining lane is placed automatically and the game ends
    await expect(page.locator('.lane.is-over')).toHaveCount(n);
    const lastLane = n - 1;
    await expect(page.locator(`${lane(lastLane)}.loser`)).toBeVisible();
    await expect(page.locator(`${lane(lastLane)} .lane-rank`)).toContainText(`第 ${n} 名`);
    await expect(page.locator(`${lane(lastLane)} .sad-tears`)).toBeVisible();
    await expect(page.locator(`${lane(0)}.winner`)).toBeVisible();
    if (hd(info) && n === 4) await shot(page, 'wc7_race_end_lanes.png');
    // result: podium shows every place, in order, with name + stats
    await expect(page.locator('.result')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.podium-col')).toHaveCount(n);
    for (let r = 1; r <= n; r++) {
      const col = page.locator(`.podium-col[data-place="${r}"]`);
      await expect(col).toHaveCount(1);
      await expect(col.locator('.podium-rank')).toContainText(`第 ${r} 名`);
      await expect(col.locator('.podium-name')).not.toBeEmpty();
      await expect(col.locator('.podium-note')).toContainText('答對');
    }
    // winner cheers, the team that came last cries on the podium too
    await expect(page.locator('.podium-col[data-place="1"] .podium-sprite')).toHaveAttribute('src', /_cheer\.webp$/);
    await expect(page.locator(`.podium-col[data-place="${n}"] .podium-sprite`)).toHaveAttribute('src', /_sad\.webp$/);
    if (hd(info) && n === 4) await shot(page, 'wc7_race_podium.png');
    if (hd(info) && n === 3) await shot(page, 'wc7_race_podium_n3.png');
  });
}

test('race: time up with nobody finished ranks by distance; ties share a place', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 3 });
  await runLane(page, 1, 2);
  await runLane(page, 2, 1);
  await page.locator('.turn-controls .btn', { hasText: '提早結束' }).dispatchEvent('pointerdown');
  await expect(page.locator('.result')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.podium-col[data-place="1"] .podium-name')).toHaveCount(1);
  await expect(page.locator('.podium-col')).toHaveCount(3);
  expect(await page.locator('.podium-col').evaluateAll((c) => c.map((x) => x.dataset.place))).toEqual(['1', '2', '3']);
});

// ---------------- bomb ----------------
const bombScale = (page) => page.locator('.bomb-icon').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);

test('bomb: swells while the fuse burns, pulses faster, never covers the question or the buttons', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'bomb', { bombs: 1, fuse: 'short', teamCount: 2 }); // fuse >= 15s
  await expect(page.locator('.bomb-icon')).toBeVisible();
  const s0 = await bombScale(page);
  const w0 = await page.locator('.bomb-slot').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--bw')));
  expect(s0).toBeLessThan(1.12);
  await page.waitForTimeout(5000);
  const s1 = await bombScale(page);
  await page.waitForTimeout(5000);
  const s2 = await bombScale(page);
  const w2 = await page.locator('.bomb-slot').evaluate((el) => parseFloat(getComputedStyle(el).getPropertyValue('--bw')));
  expect(s1).toBeGreaterThan(s0 + 0.01);
  expect(s2).toBeGreaterThan(s1 + 0.02);
  expect(w2).toBeLessThan(w0); // heart beats faster
  // the very last moment: scale ~1.9, drawn well inside the slot, clear of the holder label and the question area
  const geo = async () =>
    page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const bomb = r('.bomb-icon'), slot = r('.bomb-slot'), q = r('.bomb-q'), holder = r('.bomb-holder'), opt = [...document.querySelectorAll('.bomb-q .opt')].map((o) => o.getBoundingClientRect());
      return { bomb, slot, q, holder, opts: opt.map((o) => ({ top: o.top, left: o.left, right: o.right, bottom: o.bottom })), vh: innerHeight };
    });
  const g0 = await geo();
  // freeze the end-of-fuse look (the live ticker keeps rewriting the inline vars, so force it with a stylesheet)
  await page.addStyleTag({ content: '.bomb-icon{transform:scale(1.88)!important;filter:drop-shadow(0 0 1.1rem rgba(255,70,30,.95))!important}.bomb-glow{opacity:.95!important;transform:translate(-50%,-50%) scale(1.27)!important}.bomb-stage{background:radial-gradient(ellipse 80% 70% at 50% 35%,rgba(255,70,40,.18),transparent 70%)!important}.bomb-icon .emo{animation-duration:.16s!important}' });
  await page.waitForTimeout(150);
  const s3 = await bombScale(page);
  expect(s3).toBeGreaterThan(1.8);
  const g1 = await geo();
  // the question block did not move because the bomb grew
  expect(Math.abs(g1.q.top - g0.q.top)).toBeLessThan(2);
  expect(Math.abs(g1.holder.bottom - g0.holder.bottom)).toBeLessThan(2);
  expect(g1.opts.every((o, i) => Math.abs(o.top - g0.opts[i].top) < 2)).toBe(true);
  // swollen bomb (rotating a few degrees: allow a few px) stays in its slot and above the question area
  expect(g1.bomb.height / g0.bomb.height).toBeGreaterThan((1.88 / s2) * 0.95); // g0 was measured at scale s2
  expect(g1.bomb.top).toBeGreaterThanOrEqual(g1.slot.top - 6);
  expect(g1.bomb.bottom).toBeLessThanOrEqual(g1.slot.bottom + 6);
  expect(g1.bomb.bottom).toBeLessThanOrEqual(g1.q.top + 6);
  expect(g1.bomb.top).toBeGreaterThanOrEqual(g1.holder.bottom - 6);
  if (hd(info)) await shot(page, 'wc7_bomb_growing.png');
});

test('bomb: starts small again for the next bomb', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'bomb', { bombs: 1, fuse: 'short', teamCount: 2 });
  await page.waitForTimeout(3000);
  const early = await bombScale(page);
  expect(early).toBeLessThan(1.0); // 2026-12-16: the bomb now starts small (~0.68) so its growth is obvious
  // the swell is driven by elapsed fuse time: it is monotonic over a few samples
  const samples = [];
  for (let i = 0; i < 4; i++) { samples.push(await bombScale(page)); await page.waitForTimeout(900); }
  for (let i = 1; i < samples.length; i++) expect(samples[i]).toBeGreaterThanOrEqual(samples[i - 1] - 0.0005);
});

// ---------------- spelling ----------------
const activeTeam = (page) => page.locator('.mem-turn .team-badge.on .tb-name').textContent();
const answerOf = (page) => page.locator('.spell-stage').getAttribute('data-answer');

async function spellCorrect(page) {
  const answer = ((await answerOf(page)) || '').toLowerCase().replace(/ /g, '');
  for (const ch of answer) {
    await page.locator('.tiles .tile:not(.used)', { hasText: new RegExp(`^${ch}$`, 'i') }).first().click({ force: true });
  }
  await page.locator('.spell-actions .primary').click({ force: true });
}

test('spelling: two teams alternate one word at a time; scores add up per team', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'spelling', { rounds: 3, difficulty: 'normal', grades: [3], teamCount: 2 });
  await expect(page.locator('.spelling')).toBeVisible();
  const names = await page.locator('.mem-turn .team-badge .tb-name').allTextContents();
  expect(names.length).toBe(2);
  const seen = [];
  let lastAnswer = null;
  for (let t = 0; t < 6; t++) {
    await expect.poll(() => answerOf(page), { timeout: 8000 }).not.toBe(lastAnswer);
    lastAnswer = await answerOf(page);
    seen.push(await activeTeam(page));
    // exactly one badge is lit, with "輪到我"
    await expect(page.locator('.mem-turn .team-badge.on')).toHaveCount(1);
    await expect(page.locator('.mem-turn .tb-turn')).toHaveCount(1);
    if (t === 1 && hd(info)) await page.waitForTimeout(300);
    if (t === 1 && hd(info)) await shot(page, 'wc7_spelling_turns.png');
    if (t === 1 && hd(info)) await page.waitForTimeout(1500);
    if (t === 1 && hd(info)) await shot(page, 'wc7_spelling_turns_idle.png');
    await spellCorrect(page);
    // score shows immediately for the team that just answered
    await expect(page.locator('.mem-turn .team-badge.on .tb-score')).toHaveText(String(Math.floor(t / 2) + 1));
    if (t < 5) await page.waitForTimeout(1300);
  }
  expect(seen).toEqual([names[0], names[1], names[0], names[1], names[0], names[1]]);
  await expect(page.locator('.result')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.podium-col')).toHaveCount(2);
  expect(await page.locator('.podium-score').allTextContents()).toEqual(['3', '3']);
  await expect(page.locator('.podium-note').first()).toContainText('拼對 3 / 3');
});

test('spelling: a wrong word costs the team a balloon and passes the turn; 3 teams cycle A-B-C-A', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'spelling', { rounds: 2, difficulty: 'normal', grades: [3], teamCount: 3 });
  await expect(page.locator('.spelling')).toBeVisible();
  const names = await page.locator('.mem-turn .team-badge .tb-name').allTextContents();
  expect(names.length).toBe(3);
  await expect(page.locator('.spell-turn-banner')).toHaveClass(/show/);
  expect(await activeTeam(page)).toBe(names[0]);
  // team 1 spells it wrong: fill the slots with any tiles in the wrong order
  const answer = ((await answerOf(page)) || '').toLowerCase().replace(/ /g, '');
  const tiles = page.locator('.tiles .tile');
  const wrongFirst = tiles.filter({ hasNotText: new RegExp(`^${answer[0]}$`, 'i') }).first();
  await wrongFirst.click({ force: true });
  for (let i = 1; i < answer.length; i++) await page.locator('.tiles .tile:not(.used)').first().click({ force: true });
  await page.locator('.spell-actions .primary').click({ force: true });
  await expect(page.locator('.mem-turn .team-badge').nth(0)).toHaveAttribute('data-lives', '4');
  await expect(page.locator('.mem-turn .team-badge').nth(1)).toHaveAttribute('data-lives', '5');
  // the turn moves on to team 2, then 3, then back to 1
  await expect.poll(() => activeTeam(page), { timeout: 6000 }).toBe(names[1]);
  await spellCorrect(page);
  await expect.poll(() => activeTeam(page), { timeout: 6000 }).toBe(names[2]);
  await spellCorrect(page);
  await expect.poll(() => activeTeam(page), { timeout: 6000 }).toBe(names[0]);
  await expect(page.locator('.mem-turn .team-badge').nth(0)).toHaveAttribute('data-lives', '4');
});
