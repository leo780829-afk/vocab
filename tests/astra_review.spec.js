import { test, expect } from '@playwright/test';
import { gotoHome, startMode, clickCorrect } from './helpers.js';

// Regression tests for the four problems found by the external review (GPT-6.3 Astra, 2026-12-15):
//   P0-1 muted / broken audio still asked listening questions      P0-2 class-wide scoring counted a point twice
//   P1-3 5 teams played but the ranking showed only 4              P1-4 offline pronunciation "完成" with 0 files
const KEY = 'tianrui-vocab-v1';
const SHOTS = process.env.ASTRA_SHOTS || '/workspace/vocab_astra_fix/screens';
const TAG = process.env.ASTRA_TAG || 'after';
const hd = (info) => info.project.name === 'hd';
const snap = (page, info, name) => (hd(info) ? page.screenshot({ path: SHOTS + '/' + TAG + '_' + name + '.png' }) : null);
const LISTEN = /^listen-/;
const promptType = (page) => page.locator('.prompt').first().getAttribute('data-type');
const saved = async (page) => {
  await page.waitForTimeout(450); // the store saves 150 ms after a change
  return page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY);
};
const activeOf = (s) => s.classes.find((c) => c.id === s.activeClassId);
const classTotalOf = (c) => c.teamPoints.reduce((a, b) => a + (b || 0), 0) + (c.bonusPoints || 0);

/* ------------------------------------------------------------------ P0-1 */
test.describe('P0-1 no listening questions without sound', () => {
  test('muted from the start: quiz never shows a bare play button', async ({ page }, info) => {
    await gotoHome(page);
    await page.locator('.home-mini .mute-pill').click();
    await expect(page.locator('.home-mini .mute-pill')).toHaveClass(/off/);
    await startMode(page, 'quiz', { grades: [1], rounds: 6, timer: 0, types: ['listen-pic', 'listen-en'] });
    for (let i = 0; i < 6; i++) {
      expect(await promptType(page), 'round ' + (i + 1)).not.toMatch(LISTEN);
      await expect(page.locator('.prompt .speak-btn'), 'round ' + (i + 1) + ' has no play-only clue').toHaveCount(0);
      expect((await page.locator('.prompt-main').innerText()).trim().length + (await page.locator('.prompt-main img').count()), 'the question shows a clue').toBeGreaterThan(0);
      if (i === 0) await snap(page, info, 'p01_muted_quiz');
      await clickCorrect(page, '.bz-stage');
      await page.waitForTimeout(i < 5 ? 1700 : 100);
    }
  });

  test('muted: buzzer and bomb do not ask listening questions either', async ({ page }) => {
    await gotoHome(page);
    await page.locator('.home-mini .mute-pill').click();
    await startMode(page, 'buzzer', { grades: [1], rounds: 3, timer: 0, teamCount: 2, types: ['listen-pic', 'listen-en'] });
    expect(await promptType(page)).not.toMatch(LISTEN);
    await expect(page.locator('.prompt .speak-btn')).toHaveCount(0);
    await page.goto('/');
    await page.locator('.home-mini .mute-pill').click(); // a fresh page: the setting was saved, so this un-mutes...
    await page.locator('.home-mini .mute-pill').click(); // ...and this mutes again
    await expect(page.locator('.home-mini .mute-pill')).toHaveClass(/off/);
    await startMode(page, 'bomb', { grades: [1], teamCount: 2, types: ['listen-pic', 'listen-en'] });
    expect(await promptType(page)).not.toMatch(LISTEN);
    await expect(page.locator('.prompt .speak-btn')).toHaveCount(0);
  });

  test('muting while a listening question is open converts it in place; unmuting brings listening back', async ({ page }, info) => {
    await gotoHome(page);
    await startMode(page, 'quiz', { grades: [1], rounds: 8, timer: 0, types: ['listen-pic', 'listen-en'] });
    expect(await promptType(page)).toMatch(LISTEN);
    await expect(page.locator('.prompt .speak-btn')).toHaveCount(1);
    await snap(page, info, 'p01_mid_before_mute');
    const optionsBefore = await page.locator('.opt').allInnerTexts();
    await page.locator('.game-header .mute-pill').click();
    await expect.poll(() => promptType(page)).not.toMatch(LISTEN);
    await expect(page.locator('.prompt .speak-btn')).toHaveCount(0);
    expect((await page.locator('.prompt-main').innerText()).trim().length, 'readable clue instead of the play button').toBeGreaterThan(0);
    expect(await page.locator('.opt').allInnerTexts(), 'same answer options').toEqual(optionsBefore);
    await snap(page, info, 'p01_mid_after_mute');
    expect(await clickCorrect(page, '.bz-stage')).toBe(true);
    await expect(page.locator('.opt.right')).toHaveCount(1);
    await page.waitForTimeout(1700);
    expect(await promptType(page), 'next question while muted').not.toMatch(LISTEN);
    // un-mute: the next questions are listening questions again
    await page.locator('.game-header .mute-pill').click();
    await clickCorrect(page, '.bz-stage');
    await page.waitForTimeout(1700);
    expect(await promptType(page), 'after un-muting').toMatch(LISTEN);
    await expect(page.locator('.prompt .speak-btn')).toHaveCount(1);
  });

  test('question source follows the mute switch', async ({ page }) => {
    await gotoHome(page);
    const types = ['listen-pic', 'listen-en', 'en-zh'];
    const on = await page.evaluate((t) => window.__test.sampleTypes(t, 80, 1), types);
    expect(on.some((t) => LISTEN.test(t)), 'sound on: listening questions appear').toBe(true);
    await page.locator('.home-mini .mute-pill').click();
    const off = await page.evaluate((t) => window.__test.sampleTypes(t, 80, 1), types);
    expect(off.filter((t) => LISTEN.test(t)), 'muted: none').toEqual([]);
    const onlyListen = await page.evaluate(() => window.__test.sampleTypes(['listen-pic', 'listen-en'], 80, 1));
    expect(onlyListen.length).toBe(80);
    expect(onlyListen.filter((t) => LISTEN.test(t)), 'muted, only listening types chosen: silent stand-ins').toEqual([]);
  });

  test('setup screen tells the teacher listening is switched off while muted', async ({ page }) => {
    await gotoHome(page);
    await page.locator('.home-mini .mute-pill').click();
    await page.locator('.mode-tile[data-mode="quiz"]').click();
    await expect(page.locator('.mute-hint')).toContainText('靜音');
  });

  test('mole "listen" mode: muted shows the Chinese clue instead of a play button, also mid-round', async ({ page }, info) => {
    await gotoHome(page);
    await startMode(page, 'mole', { grades: [1], teamCount: 1, rounds: 2, speed: 'slow', label: 'pic', prompt: 'listen', timer: 0 });
    await page.getByText('準備好了').click();
    await expect(page.locator('.mole-head .speak-btn')).toHaveCount(1);
    await snap(page, info, 'p01_mole_listen');
    await page.locator('.game-header .mute-pill').click();
    await expect(page.locator('.mole-head .speak-btn')).toHaveCount(0);
    await expect(page.locator('.mole-head .bz-msg')).not.toBeEmpty();
    await snap(page, info, 'p01_mole_muted');
  });

  test.describe('audio cannot play on this device', () => {
    test.use({ serviceWorkers: 'block' });
    test('the open listening question and the next ones switch to silent questions', async ({ page }, info) => {
      await page.addInitScript(() => {
        try { delete window.speechSynthesis; } catch (e) { /* ignore */ }
        if (window.speechSynthesis) Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
      });
      await page.route('**/audio/**', (r) => r.abort());
      await gotoHome(page);
      await startMode(page, 'quiz', { grades: [1], rounds: 6, timer: 0, types: ['listen-pic', 'listen-en'] });
      await expect.poll(() => promptType(page), { timeout: 8000 }).not.toMatch(LISTEN);
      await expect(page.locator('.prompt .speak-btn')).toHaveCount(0);
      await snap(page, info, 'p01_audio_broken');
      await clickCorrect(page, '.bz-stage');
      await page.waitForTimeout(2300);
      expect(await promptType(page)).not.toMatch(LISTEN);
    });
  });
});

/* ------------------------------------------------------------------ P0-2 */
const classCfg = (mode) => ({ mode, teams: [{ name: '全班', color: '#0D2543', emoji: '🌟', classWide: true }], opts: {}, types: [] });
const showResult = (page, cfg, result) => page.evaluate(([c, r]) => { window.__r = r; window.__test.go('result', { cfg: c, pool: [], result: r }); }, [cfg, result]);

test.describe('P0-2 class-wide scoring counts once', () => {
  test('mole, whole class: 1 right answer = 1 class point, nothing for team 1', async ({ page }, info) => {
    await gotoHome(page);
    await startMode(page, 'mole', { grades: [3], teamCount: 1, rounds: 1, speed: 'fast', label: 'en', prompt: 'zh', timer: 0 });
    await page.getByText('準備好了').click();
    for (let i = 0; i < 120 && !(await page.getByText('回合成績').count()); i++) {
      const up = page.locator('.mole.up[data-correct="1"]').first();
      if (await up.count()) await up.click({ force: true }).catch(() => {});
      await page.waitForTimeout(150);
    }
    await page.locator('.turn-card .btn').click(); // 查看最終排名
    await expect(page.locator('.result')).toBeVisible({ timeout: 10000 });
    const c = activeOf(await saved(page));
    expect({ team1: c.teamPoints[0], teams: c.teamPoints, bonus: c.bonusPoints, total: classTotalOf(c) }).toEqual({ team1: 0, teams: [0, 0, 0, 0, 0], bonus: 1, total: 1 });
    expect(c.history[0].scores).toEqual([1]);
    await page.evaluate(() => window.__test.go('classes'));
    await expect(page.locator('.plain-body')).toContainText('總分 1');
    await expect(page.locator('.plain-body')).toContainText('全班模式累積：1 分');
    await snap(page, info, 'p02_classes_after_one_answer');
  });

  for (const mode of ['mole', 'memory', 'spelling']) {
    test(mode + ' whole class result adds the class score once (also when the result is shown again)', async ({ page }) => {
      await gotoHome(page);
      await showResult(page, classCfg(mode), { scores: [3], stats: { right: 3, wrong: 2 }, missed: [] });
      await expect(page.locator('.result')).toBeVisible();
      await page.evaluate(() => window.__test.go('result', { cfg: { mode: 'mole', teams: [{ name: '全班', color: '#0D2543', emoji: '🌟', classWide: true }], opts: {}, types: [] }, pool: [], result: window.__r }));
      const c = activeOf(await saved(page));
      expect(c.teamPoints).toEqual([0, 0, 0, 0, 0]);
      expect(c.bonusPoints).toBe(3);
      expect(c.history.length, 'one history entry').toBe(1);
    });
  }

  test('team games still add each team its own score (no change)', async ({ page }) => {
    await gotoHome(page);
    const teams = ['A', 'B', 'C'].map((n, i) => ({ name: n, color: '#' + (i + 4) + '0a0e0', emoji: '🦊' }));
    await showResult(page, { mode: 'buzzer', teams, opts: {}, types: [] }, { scores: [2, 1, 0], stats: { right: 3, wrong: 0 }, missed: [] });
    const c = activeOf(await saved(page));
    expect(c.teamPoints.slice(0, 3)).toEqual([2, 1, 0]);
    expect(c.bonusPoints || 0).toBe(0);
  });

  test('no-team modes (quiz) add their right answers once as class points', async ({ page }) => {
    await gotoHome(page);
    await showResult(page, { mode: 'quiz', teams: [], opts: {}, types: [] }, { scores: [], stats: { right: 4, wrong: 1 }, missed: [] });
    const c = activeOf(await saved(page));
    expect(c.teamPoints).toEqual([0, 0, 0, 0, 0]);
    expect(c.bonusPoints).toBe(4);
  });
});

/* ------------------------------------------------------------------ P1-3 */
const fiveTeams = Array.from({ length: 5 }, (_, i) => ({ name: 'Team ' + (i + 1), color: ['#E63946', '#3A86FF', '#22B573', '#FFB000', '#8E5CF7'][i], emoji: '🦊' }));

test.describe('P1-3 five teams are all in the final ranking', () => {
  test('score podium shows 5 columns, all inside the screen, each with a rank badge', async ({ page }, info) => {
    await gotoHome(page);
    await showResult(page, { mode: 'buzzer', teams: fiveTeams, opts: {}, types: [] }, { scores: [5, 4, 3, 2, 1], stats: { right: 15, wrong: 0 }, missed: [] });
    await expect(page.locator('.podium-col')).toHaveCount(5);
    await expect(page.locator('.podium-name')).toHaveText(['Team 1', 'Team 2', 'Team 3', 'Team 4', 'Team 5']);
    await expect(page.locator('.podium-rank .medal')).toHaveCount(5);
    const vw = page.viewportSize().width;
    for (const b of await page.locator('.podium-col').evaluateAll((cols) => cols.map((c) => { const r = c.getBoundingClientRect(); return { l: r.left, r: r.right }; }))) {
      expect(b.l).toBeGreaterThanOrEqual(0);
      expect(b.r).toBeLessThanOrEqual(vw);
    }
    await snap(page, info, 'p13_podium_5teams');
  });

  test('ties: 5 teams with equal scores all appear and share places', async ({ page }) => {
    await gotoHome(page);
    await showResult(page, { mode: 'buzzer', teams: fiveTeams, opts: {}, types: [] }, { scores: [3, 3, 2, 1, 1], stats: { right: 10, wrong: 0 }, missed: [] });
    expect(await page.locator('.podium-col').evaluateAll((c) => c.map((x) => x.dataset.place))).toEqual(['1', '1', '3', '4', '4']);
  });

  test('ranked podium (race style, explicit places) shows 5 places', async ({ page }, info) => {
    await gotoHome(page);
    await showResult(page, { mode: 'race', teams: fiveTeams, opts: {}, types: [] }, { scores: [9, 8, 7, 6, 5], places: [1, 2, 3, 4, 5], ranking: [0, 1, 2, 3, 4], teamNotes: fiveTeams.map(() => '答對 5 題'), stats: { right: 5, wrong: 0 }, missed: [] });
    await expect(page.locator('.podium-col')).toHaveCount(5);
    expect(await page.locator('.podium-col').evaluateAll((c) => c.map((x) => x.dataset.place))).toEqual(['1', '2', '3', '4', '5']);
    await expect(page.locator('.podium-col[data-place="5"] .podium-rank')).toContainText('第 5 名');
    const vw = page.viewportSize().width;
    const right = await page.locator('.podium-col').last().evaluate((c) => c.getBoundingClientRect().right);
    expect(right).toBeLessThanOrEqual(vw);
    await snap(page, info, 'p13_podium_ranked_5');
  });

  for (const mode of ['buzzer', 'bomb']) {
    test(mode + ': a real 5-team game ends with 5 teams in the ranking', async ({ page }) => {
      await gotoHome(page);
      await startMode(page, mode, { grades: [1], rounds: 3, timer: 0, teamCount: 5 });
      await page.locator('.game-header .btn', { hasText: '提早結束' }).click();
      await expect(page.locator('.result')).toBeVisible({ timeout: 10000 });
      await expect(page.locator('.podium-col')).toHaveCount(5);
    });
  }
});

/* ------------------------------------------------------------------ P1-4 */
test.describe('P1-4 offline pronunciation download is honest', () => {
  test.use({ serviceWorkers: 'block' }); // so page.route can see the audio requests
  const openSettings = async (page) => {
    await gotoHome(page);
    await page.locator('.tool-btn', { hasText: '設定' }).click();
    await expect(page.locator('.setting-row', { hasText: '立即下載全部發音' })).toBeVisible();
  };
  const downloadBtn = (page) => page.locator('.setting-row', { hasText: '立即下載全部發音' }).locator('button');
  const totalFiles = (page) => page.evaluate(() => window.__vocabApp.BANK.reduce((n, w) => n + (w.a ? 2 : 0) + (w.as ? 2 : 0), 0));
  const cachedKeys = (page) => page.evaluate(async () => (await (await caches.open('vocab-audio')).keys()).length);

  test('every file fails (connection error): shows failure, 0 stored, retry offered - never "完成"', async ({ page }, info) => {
    await page.route('**/audio/**', (r) => r.abort());
    await openSettings(page);
    await downloadBtn(page).click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'failed', { timeout: 60000 });
    await expect(page.locator('.audio-pack-msg')).toContainText('0 /');
    await expect(downloadBtn(page)).toHaveText('重試');
    await expect(page.locator('body')).not.toContainText('發音下載完成');
    expect(await cachedKeys(page)).toBe(0);
    await snap(page, info, 'p14_offline_pack_failed');
  });

  test('server answers 404 for every file: still a failure, not "完成"', async ({ page }) => {
    await page.route('**/audio/**', (r) => r.fulfill({ status: 404, body: 'not found' }));
    await openSettings(page);
    await downloadBtn(page).click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'failed', { timeout: 60000 });
    expect(await cachedKeys(page)).toBe(0);
  });

  test('a fallback HTML page (200) is not stored as audio', async ({ page }) => {
    await page.route('**/audio/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>spa fallback</html>' }));
    await openSettings(page);
    await downloadBtn(page).click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'failed', { timeout: 60000 });
    expect(await cachedKeys(page)).toBe(0);
  });

  test('some files fail: partial state with true counts, retry fetches only the rest and ends complete', async ({ page }, info) => {
    test.skip(!hd(info), 'heavy: runs at 1080p only');
    test.setTimeout(240000);
    const flaky = (r) => (/[aeiou]\.mp3$/.test(r.request().url()) ? r.abort() : r.continue());
    await page.route('**/audio/**', flaky);
    await openSettings(page);
    const total = await totalFiles(page);
    await downloadBtn(page).click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'partial', { timeout: 120000 });
    const stored = await cachedKeys(page);
    expect(stored).toBeGreaterThan(0);
    expect(stored).toBeLessThan(total);
    await expect(page.locator('.audio-pack-msg')).toContainText('只完成 ' + stored + ' / ' + total);
    await expect(page.locator('.setting-row', { hasText: '已快取發音' })).toContainText(stored + ' / ' + total);
    await expect(downloadBtn(page)).toHaveText('重試');
    await snap(page, info, 'p14_offline_pack_partial');
    await page.unroute('**/audio/**', flaky);
    await downloadBtn(page).click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'complete', { timeout: 120000 });
    expect(await cachedKeys(page)).toBe(total);
    await expect(page.locator('.audio-pack-msg')).toContainText(total + ' / ' + total);
  });

  test('full success: every file verified in the cache, count matches', async ({ page }, info) => {
    test.skip(!hd(info), 'heavy: runs at 1080p only');
    test.setTimeout(240000);
    await openSettings(page);
    const total = await totalFiles(page);
    await downloadBtn(page).click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'complete', { timeout: 150000 });
    expect(await cachedKeys(page)).toBe(total);
    await expect(page.locator('.setting-row', { hasText: '已快取發音' })).toContainText(total + ' / ' + total);
    await snap(page, info, 'p14_offline_pack_complete');
  });
});

test.describe('P1-4 the downloaded pack really works offline (service worker + Cache API)', () => {
  test('after the download, a pronunciation file is served with the network off', async ({ page, context }, info) => {
    test.skip(!hd(info), 'heavy: runs at 1080p only');
    test.setTimeout(240000);
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    await page.locator('.tool-btn', { hasText: '設定' }).click();
    await page.locator('.setting-row', { hasText: '立即下載全部發音' }).locator('button').click();
    await expect(page.locator('.audio-pack')).toHaveAttribute('data-state', 'complete', { timeout: 150000 });
    await context.setOffline(true);
    const ok = await page.evaluate(async () => {
      const w = window.__vocabApp.BANK.find((x) => x.a);
      const res = await fetch('audio/w/' + w.id + '.mp3');
      return res.ok && (await res.arrayBuffer()).byteLength > 500;
    });
    expect(ok).toBe(true);
    await context.setOffline(false);
  });
});
