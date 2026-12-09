import { test, expect } from '@playwright/test';
import { watchErrors, gotoHome, startMode, shot, clickCorrect, multiTouch, centerOf } from './helpers.js';

let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

const hd = (info) => info.project.name === 'hd';

test('home + teacher tools render', async ({ page }, info) => {
  await gotoHome(page);
  await expect(page.locator('.mode-tile')).toHaveCount(12);
  if (hd(info)) await shot(page, '00_home.png');

  // setup screen
  await page.locator('.mode-tile[data-mode="buzzer"]').click();
  await expect(page.locator('.setup')).toBeVisible();
  if (hd(info)) await shot(page, '01_setup.png');
  await expect(page.locator('.character-slot')).toHaveCount(3);
  await page.locator('.character-slot').first().getByRole('button', { name: '第 1 隊選擇 Fox' }).click();
  await page.locator('.character-slot').first().locator('input').fill('Team Clever Fox');
  await expect(page.locator('.character-slot').first().locator('[aria-pressed="true"]')).toContainText('Fox');
  if (hd(info)) await shot(page, '08_character_select.png');
  await page.locator('.start-btn').click();
  await expect(page.locator('.buzzer')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.pad').first()).toContainText('Team Clever Fox');
  await page.goto('/');
  await expect(page.locator('.home')).toBeVisible();

  // teacher tools
  await page.locator('.tool-btn', { hasText: '班級' }).click();
  await expect(page.locator('.plain-screen')).toBeVisible();
  if (hd(info)) await shot(page, '02_classes.png');
  await page.locator('.btn.back').click();

  await page.locator('.tool-btn', { hasText: '單字庫' }).click();
  await expect(page.locator('.wb-grid')).toBeVisible();
  if (hd(info)) await shot(page, '03_wordbank.png');
  await page.locator('.btn.back').click();

  await page.locator('.tool-btn', { hasText: '自訂' }).click();
  if (hd(info)) await shot(page, '04_lists.png');
  await page.locator('.btn.back').click();

  await page.locator('.tool-btn', { hasText: '設定' }).click();
  if (hd(info)) await shot(page, '05_settings.png');
  await page.locator('.btn.back').click();

  // map + picker from tiles
  await page.locator('.mode-tile[data-mode="map"]').click();
  await expect(page.locator('.map-screen')).toBeVisible();
  if (hd(info)) await shot(page, '06_map.png');
  await page.locator('.btn.back').click();

  await page.locator('.mode-tile[data-mode="picker"]').click();
  await expect(page.locator('.picker-stage')).toBeVisible();
  if (hd(info)) await shot(page, '07_picker.png');
});

test('buzzer: teams buzz & answer to completion', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'buzzer', { rounds: 3, timer: 0, teamCount: 3 });
  await expect(page.locator('.buzzer')).toBeVisible();
  if (hd(info)) await shot(page, '10_buzzer.png');
  for (let i = 0; i < 30 && !(await page.locator('.result').isVisible()); i++) {
    // if a pad is open, buzz team 0
    if (await page.locator('.pad.ready').count()) {
      await page.locator('.pad[data-team="0"]').click({ force: true });
      await page.waitForTimeout(150);
    }
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 15000 });
});

test('buzzer: five teams (all five forest characters) play to completion', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'buzzer', { rounds: 2, timer: 0, teamCount: 5 });
  await expect(page.locator('.buzzer')).toBeVisible();
  await expect(page.locator('.pad[data-team]')).toHaveCount(5);
  if (hd(info)) await shot(page, '92_buzzer5.png');
  for (let i = 0; i < 30 && !(await page.locator('.result').isVisible()); i++) {
    if (await page.locator('.pad.ready').count()) {
      await page.locator('.pad[data-team="4"]').click({ force: true });
      await page.waitForTimeout(150);
    }
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 15000 });
});

test('quiz: whole-class to completion', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'quiz', { rounds: 3, timer: 0 });
  await expect(page.locator('.buzzer')).toBeVisible();
  if (hd(info)) await shot(page, '11_quiz.png');
  for (let i = 0; i < 20 && !(await page.locator('.result').isVisible()); i++) {
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 15000 });
});

test('quiz: scene + cloze questions show the picture, a blank sentence, and play through', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'quiz', { rounds: 3, timer: 0, grades: [3, 4, 5], types: ['scene-cloze'], ids: ['usually', 'well', 'which', 'whose', 'abroad', 'actually', 'either', 'else'] });
  await expect(page.locator('.buzzer')).toBeVisible();
  await expect(page.locator('.scene-pic').first()).toBeVisible();
  const src = await page.locator('.scene-pic').first().getAttribute('src');
  expect(src).toMatch(/art\/words\/cloze_.+\.webp$/);
  await expect(page.locator('.prompt-sentence').first()).toContainText('____');
  if (hd(info)) await shot(page, '11b_scene_cloze.png');
  for (let i = 0; i < 20 && !(await page.locator('.result').isVisible()); i++) {
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 15000 });
});

test('quiz: contrast-pair pictures show the golden-ring hint', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'quiz', { rounds: 2, timer: 0, grades: [1, 2, 3], types: ['pic-en'], ids: ['big', 'small', 'tall', 'short', 'bright', 'low', 'new', 'little'] });
  await expect(page.locator('.buzzer')).toBeVisible();
  await expect(page.locator('.prompt-ring-hint').first()).toBeVisible();
  if (hd(info)) await shot(page, '11c_ring_hint.png');
  for (let i = 0; i < 20 && !(await page.locator('.result').isVisible()); i++) {
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(500);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 15000 });
});

test('sign cards: picture prompt shows the fawn sign with Chinese; blank sign when Chinese is the answer', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'quiz', { rounds: 2, timer: 0, grades: [4, 5], types: ['pic-en'], ids: ['slim', 'cheap', 'wrong'] });
  await expect(page.locator('.buzzer')).toBeVisible();
  const src = await page.locator('.prompt-pic').first().getAttribute('src');
  expect(src).toMatch(/art\/words\/sign_.+\.webp$/);
  await page.waitForTimeout(300);
  await shot(page, hd(info) ? '11d_sign_card.png' : '11d_sign_card_uhd.png');
  // English -> Chinese: the sign must be blank so it does not print the answer
  await startMode(page, 'quiz', { rounds: 2, timer: 0, grades: [1, 2, 4, 5], types: ['en-zh'], ids: ['slim', 'cheap', 'wrong'] });
  await expect(page.locator('.buzzer')).toBeVisible();
  const pics = page.locator('.prompt-pic');
  if (await pics.count()) {
    const s2 = await pics.first().getAttribute('src');
    expect(s2).toMatch(/art\/signs\/.+\.webp$/);
  }
});

test('new sign cards (former text-only words): pic-en prompt shows the fawn sign', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'quiz', { rounds: 2, timer: 0, grades: [3, 4, 5, 6], types: ['pic-en'], ids: ['kilogram', 'r_o_c', 'second'] });
  await expect(page.locator('.buzzer')).toBeVisible();
  const src = await page.locator('.prompt-pic').first().getAttribute('src');
  expect(src).toMatch(/art\/words\/sign_(kilogram|r_o_c|second)\.webp$/);
  await page.waitForTimeout(300);
  await shot(page, hd(info) ? 'sign_card_textonly_ingame.png' : 'sign_card_textonly_ingame_uhd.png');
});

test('tug: two halves answer to a winner', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 3, time: 180 });
  await expect(page.locator('.tug')).toBeVisible();
  if (hd(info)) await shot(page, '12_tug.png');
  for (let i = 0; i < 40 && !(await page.locator('.result').isVisible()); i++) {
    await clickCorrect(page, '.half.side-0');
    // Let the first team pull ahead; equal correct answers cancel out.
    await page.waitForTimeout(400);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 20000 });
});

test('race: split-screen players reach the goal', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'race', { target: 3, time: 180, teamCount: 4 });
  await expect(page.locator('.race-grid')).toBeVisible();
  if (hd(info)) await shot(page, '13_race.png');
  for (let i = 0; i < 40 && !(await page.locator('.result').isVisible()); i++) {
    for (let k = 0; k < 4 && !(await page.locator('.result').isVisible()); k++) await clickCorrect(page, `.lane[data-team="${k}"]`);
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 20000 });
});

test('memory: match all pairs', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'memory', { pairs: 6, pairType: 'pic', teamCount: 2 });
  await expect(page.locator('.memory-board')).toBeVisible();
  if (hd(info)) await shot(page, '14_memory.png');
  // group cards by key and flip each pair
  const keys = await page.locator('.mem-card').evaluateAll((els) => els.map((e) => e.dataset.key));
  const byKey = {};
  keys.forEach((k, i) => (byKey[k] = byKey[k] || []).push(i));
  for (const k of Object.keys(byKey)) {
    if (await page.locator('.result').isVisible()) break;
    const [a, b] = byKey[k];
    await page.locator(`.mem-card[data-i="${a}"]`).click({ force: true });
    await page.waitForTimeout(120);
    await page.locator(`.mem-card[data-i="${b}"]`).click({ force: true });
    await page.waitForTimeout(600);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 20000 });
});

test('mole: whack the right mole each round', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'mole', { rounds: 3, speed: 'fast', label: 'en', prompt: 'zh', timer: 0 });
  await expect(page.locator('.turn-card h1')).toContainText('turn!');
  if (hd(info)) await shot(page, '15_mole_turn.png');
  await page.getByText('準備好了').click();
  await expect(page.locator('.mole-field')).toBeVisible();
  await expect(page.locator('.mole.up').first()).toBeVisible();
  await page.waitForTimeout(350);
  if (hd(info)) await shot(page, '15_mole.png');
  let roundResults = 0;
  for (let i = 0; i < 90 && !(await page.locator('.result').isVisible()); i++) {
    if (await page.getByText('回合成績', { exact: false }).count()) {
      roundResults++;
      if (hd(info)) await shot(page, '20_turn_result.png');
      await page.locator('.turn-card .btn').click();
    }
    if (await page.getByText('準備好了').count()) await page.getByText('準備好了').click();
    const up = page.locator('.mole.up[data-correct="1"]').first();
    if (await up.count()) await up.click({ force: true }).catch(() => {});
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 30000 });
  expect(roundResults).toBe(2);
  await expect(page.locator('.podium-col')).toHaveCount(2);
  if (hd(info)) await shot(page, '21_final_ranking.png');
});

test('bingo: teams mark called words until a line', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'bingo', { size: 3, lines: 1, auto: 0, cell: 'en', teamCount: 2 });
  await expect(page.locator('.bingo-cards')).toBeVisible();
  if (hd(info)) await shot(page, '16_bingo_shuffle.png');
  await page.locator('.bc-shuffle').nth(0).click();
  await page.locator('.bc-ready').nth(0).click();
  await page.locator('.bc-ready').nth(1).click();
  if (hd(info)) await shot(page, '16_bingo.png');
  for (let i = 0; i < 30 && !(await page.locator('.result').isVisible()); i++) {
    const call = await page.locator('.bingo-call').getAttribute('data-call');
    if (call) {
      // mark that word on every card
      const cells = page.locator(`.bc-cell[data-wid="${call}"]`);
      const n = await cells.count();
      for (let j = 0; j < n; j++) await cells.nth(j).click({ force: true });
    }
    await page.waitForTimeout(150);
    const next = page.locator('.btn.primary', { hasText: '叫下一個' });
    if (await next.count()) await next.click({ force: true });
    await page.waitForTimeout(250);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 25000 });
});

test('bomb: pass by answering correctly', async ({ page }, info) => {
  // Short fuse is random 15–30 s and three fuses must burn; allow the worst case (same assertions).
  test.setTimeout(240000);
  await gotoHome(page);
  await startMode(page, 'bomb', { bombs: 1, fuse: 'short', teamCount: 4 });
  await expect(page.locator('.bomb')).toBeVisible();
  if (hd(info)) await shot(page, '17_bomb.png');
  const firstHolder = await page.locator('.bomb-holder').textContent();
  expect(await clickCorrect(page, '.bomb-q')).toBe(true);
  await expect(page.locator('.bomb-holder')).not.toHaveText(firstHolder);
  for (let round = 0; round < 3; round++) {
    await expect(page.locator('.bomb-team.out')).toHaveCount(round + 1, { timeout: 45000 });
    if (round === 0 && hd(info)) await shot(page, '17_bomb_eliminated.png');
    await expect(page.locator('.turn-card', { hasText: '淘汰！' })).toBeVisible();
    await page.locator('.turn-card .btn').click();
  }
  await expect(page.locator('.bomb-champion')).toHaveCount(1);
  await page.locator('.bomb-champion .btn').click();
  await expect(page.locator('.result')).toBeVisible();
});

test('spelling: build words with tiles', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'spelling', { rounds: 3, lives: 7, style: 'tiles', hint: 'none', grades: [3] });
  await page.getByText('準備好了').click();
  await expect(page.locator('.spelling')).toBeVisible();
  if (hd(info)) await shot(page, '18_spelling.png');
  const beforeLives = await page.locator('.mem-turn').textContent();
  const answer0 = await page.locator('.spell-stage').getAttribute('data-answer');
  for (let i = 0; i < answer0.length; i++) { const tile = page.locator('.tiles .tile:not(.used)').last(); if (await tile.count()) await tile.click(); }
  expect(await page.locator('.mem-turn').textContent()).toBe(beforeLives);
  await page.getByText('清除', { exact: true }).click();
  // Deliberately fill the first position with a different letter, then submit.
  const wrong = page.locator('.tiles .tile').filter({ hasNotText: new RegExp(`^${answer0[0]}$`, 'i') }).first();
  await wrong.click();
  for (let i = 1; i < answer0.length; i++) await page.locator('.tiles .tile:not(.used)').first().click();
  expect(await page.locator('.mem-turn').textContent()).toBe(beforeLives);
  await page.getByText('確認', { exact: true }).click();
  await expect(page.locator('.mem-turn [data-lives]').nth(0)).toHaveAttribute('data-lives', '4');
  await expect(page.locator('.mem-turn [data-lives]').nth(1)).toHaveAttribute('data-lives', '5');
  await page.getByText('清除', { exact: true }).click();
  for (let i = 0; i < 20 && !(await page.locator('.result').isVisible()); i++) {
    if (await page.locator('.turn-card').count()) await page.locator('.turn-card .btn').click();
    const answer = (await page.locator('.spell-stage').getAttribute('data-answer')) || ''; 
    for (const ch of answer.toLowerCase().replace(/ /g, '')) {
      const tile = page.locator(`.tiles .tile:not(.used)`, { hasText: new RegExp(`^${ch}$`, 'i') }).first();
      if (await tile.count()) await tile.click({ force: true });
      await page.waitForTimeout(80);
    }
    if (await page.locator('.spell-actions .primary').count()) await page.locator('.spell-actions .primary').click({ force: true });
    await page.waitForTimeout(1400);
  }
  await expect(page.locator('.result')).toBeVisible({ timeout: 20000 });
});

test('flashcards: navigate and flip', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'flashcards', { front: 'pic', autoplay: 0 });
  await expect(page.locator('.flash-card')).toBeVisible();
  if (hd(info)) await shot(page, '19_flashcards.png');
  await page.locator('.flash-card').click();
  await page.waitForTimeout(300);
  await page.locator('.flash-nav .btn.big', { hasText: '›' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('.flash-card')).toBeVisible();
});

test('pronunciation plays slow then normal (double reading), and replay repeats both', async ({ page }, info) => {
  await gotoHome(page);
  await page.evaluate(() => { window.__speechLog = []; });
  await startMode(page, 'flashcards', { front: 'en' });
  const btn = page.locator('.speak-btn').first();
  await expect(btn).toBeVisible();
  await page.evaluate(() => { window.__speechLog = []; });
  await btn.click();
  await expect.poll(() => page.evaluate(() => (window.__speechLog || []).length), { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(1500);
  const log = await page.evaluate(() => window.__speechLog);
  expect(log.map((e) => e.speed)).toEqual(['slow', 'normal']);
  expect(log[1].t - log[0].t).toBeGreaterThanOrEqual(600);
  // replay: both again
  await page.evaluate(() => { window.__speechLog = []; });
  await btn.click();
  await expect.poll(() => page.evaluate(() => (window.__speechLog || []).length), { timeout: 15000 }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(1500);
  const log2 = await page.evaluate(() => window.__speechLog);
  expect(log2.map((e) => e.speed)).toEqual(['slow', 'normal']);
});
