import { test, expect } from '@playwright/test';
import { watchErrors, gotoHome, startMode, multiTouch, centerOf } from './helpers.js';

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

// Two players answering at the SAME TIME in their own regions must each register.
test('race: concurrent touches in two lanes both register', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 5, time: 180, teamCount: 4 });
  await expect(page.locator('.race-grid')).toBeVisible();
  const client = await page.context().newCDPSession(page);
  const o0 = page.locator('.lane[data-team="0"] .opt[data-correct="1"]').first();
  const o1 = page.locator('.lane[data-team="1"] .opt[data-correct="1"]').first();
  await o0.waitFor();
  await o1.waitFor();
  const p0 = await centerOf(o0);
  const p1 = await centerOf(o1);
  const p2 = await centerOf(page.locator('.lane[data-team="2"] .opt[data-correct="1"]').first());
  const p3 = await centerOf(page.locator('.lane[data-team="3"] .opt[data-correct="1"]').first());
  await multiTouch(client, [p0, p1, p2, p3]); // four simultaneous independent touches
  // Each lane must independently register exactly its own correct answer. Use
  // auto-retrying assertions (not a one-shot textContent read) so the check is
  // robust to the small delay before each lane repaints its counter.
  await expect(page.locator('.lane[data-team="0"] .lane-count')).toHaveText('1/5');
  await expect(page.locator('.lane[data-team="1"] .lane-count')).toHaveText('1/5');
  await expect(page.locator('.lane[data-team="2"] .lane-count')).toHaveText('1/5');
  await expect(page.locator('.lane[data-team="3"] .lane-count')).toHaveText('1/5');
});

test('tug: both halves score from a single simultaneous two-finger press', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 7, time: 180 });
  await expect(page.locator('.tug')).toBeVisible();
  const client = await page.context().newCDPSession(page);
  const a = page.locator('.half.side-0 .opt[data-correct="1"]').first();
  const b = page.locator('.half.side-1 .opt[data-correct="1"]').first();
  await a.waitFor();
  await b.waitFor();
  await multiTouch(client, [await centerOf(a), await centerOf(b)]);
  await page.waitForTimeout(700);
  await expect(page.locator('.half.side-0 .half-score')).toHaveText('1');
  await expect(page.locator('.half.side-1 .half-score')).toHaveText('1');
});

test('bingo: two teams stamp their own cards at the same time', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'bingo', { size: 3, lines: 3, auto: 0, cell: 'en', teamCount: 2 });
  await expect(page.locator('.bingo-cards')).toBeVisible();
  const before = await page.locator('.bingo-card').evaluateAll(cards => cards.map(c => [...c.querySelectorAll('.bc-cell')].map(x => x.dataset.wid).join(',')));
  const client = await page.context().newCDPSession(page);
  await multiTouch(client, [await centerOf(page.locator('.bc-shuffle').nth(0)), await centerOf(page.locator('.bc-shuffle').nth(1))]);
  const after = await page.locator('.bingo-card').evaluateAll(cards => cards.map(c => [...c.querySelectorAll('.bc-cell')].map(x => x.dataset.wid).join(',')));
  expect(after[0]).not.toBe(before[0]); expect(after[1]).not.toBe(before[1]);
  await multiTouch(client, [await centerOf(page.locator('.bc-ready').nth(0)), await centerOf(page.locator('.bc-ready').nth(1))]);

  const call = await page.locator('.bingo-call').getAttribute('data-call');
  const cells = page.locator(`.bc-cell[data-wid="${call}"]`);
  await expect(cells).toHaveCount(2);
  await expect(page.locator('.bingo-card').nth(0).locator(`.bc-cell[data-wid="${call}"]`)).toHaveCount(1);
  await expect(page.locator('.bingo-card').nth(1).locator(`.bc-cell[data-wid="${call}"]`)).toHaveCount(1);
  await multiTouch(client, [await centerOf(cells.nth(0)), await centerOf(cells.nth(1))]);
  await page.waitForTimeout(300);
  await expect(cells.nth(0)).toHaveClass(/marked/);
  await expect(cells.nth(1)).toHaveClass(/marked/);
});

test('buzzer: simultaneous buzz on two pads registers exactly one winner (no merge/crash)', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'buzzer', { rounds: 3, timer: 0, teamCount: 3 });
  await expect(page.locator('.pad.ready').first()).toBeVisible();
  const client = await page.context().newCDPSession(page);
  const p0 = await centerOf(page.locator('.pad[data-team="0"]'));
  const p1 = await centerOf(page.locator('.pad[data-team="1"]'));
  await multiTouch(client, [p0, p1]);
  await page.waitForTimeout(300);
  await expect(page.locator('.pad.active')).toHaveCount(1);
});
