import { test, expect } from '@playwright/test';
import { watchErrors, gotoHome, startMode, shot, clickCorrect } from './helpers.js';

// WC-004/005: memory card backs + board fit, the watercolor seesaw scene (mode id 'tug'), one-line options.
let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

const hd = (info) => info.project.name === 'hd';
// multi-word phrases of the word bank (longest options): 'junior high school', 'elementary school', ...
const PHRASES = ['junior_high_school', 'senior_high_school', 'elementary_school', 'department_store', 'dining_room', 'living_room', 'post_office', 'ice_cream'];
const GRASS_TOP = 0.84; // near.webp is opaque from 84% of its height down

// ---------------------------------------------------------------- memory

const memoryBoard = (page) =>
  page.evaluate(() => {
    const board = document.querySelector('.memory-board').getBoundingClientRect();
    const turn = document.querySelector('.mem-turn').getBoundingClientRect();
    return {
      board: { top: board.top, bottom: board.bottom, left: board.left, right: board.right },
      turnBottom: turn.bottom,
      vw: innerWidth,
      vh: innerHeight,
      cards: [...document.querySelectorAll('.mem-card')].map((c) => {
        const r = c.getBoundingClientRect();
        const back = c.querySelector('.mem-back');
        const front = c.querySelector('.mem-front');
        const bs = getComputedStyle(back);
        const fs = getComputedStyle(front);
        return {
          r: { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height },
          backImg: bs.backgroundImage,
          backSize: bs.backgroundSize,
          backColor: bs.backgroundColor,
          backEmo: back.querySelectorAll('.emo, img').length,
          backRadius: parseFloat(bs.borderTopLeftRadius),
          frontImg: fs.backgroundImage,
          frontColor: fs.backgroundColor,
        };
      }),
    };
  });

test('memory: every card back is the watercolor card art, 3:4, distinct from the white face; flip still works', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'memory', { pairs: 8, pairType: 'pic', teamCount: 2 });
  await expect(page.locator('.memory-board')).toBeVisible();
  // the art itself loads at full resolution (crisp at 4K: card <= ~450px wide)
  const natural = await page.evaluate(
    () =>
      new Promise((res) => {
        const i = new Image();
        i.onload = () => res([i.naturalWidth, i.naturalHeight]);
        i.onerror = () => res(null);
        i.src = 'art/ui/card_back.webp';
      }),
  );
  expect(natural).toEqual([864, 1152]);
  const m = await memoryBoard(page);
  expect(m.cards).toHaveLength(16);
  for (const c of m.cards) {
    expect(c.backImg).toContain('art/ui/card_back.webp');
    expect(c.backImg).toContain('linear-gradient'); // dark teal fallback under the art
    expect(c.backSize).toMatch(/^cover(, cover)?$/);
    expect(c.backEmo).toBe(0); // no tiny icon any more
    expect(c.backRadius).toBeGreaterThan(4);
    expect(c.r.w / c.r.h).toBeCloseTo(0.75, 2);
    expect(c.frontImg).toBe('none'); // face-up side stays a plain light card
    expect(c.frontColor).not.toBe(c.backColor);
    expect(natural[0]).toBeGreaterThanOrEqual(c.r.w * 1.9); // >= ~2x the drawn size
  }
  // flip: back turns away, the white face shows
  const first = page.locator('.mem-card[data-i="0"]');
  await first.click({ force: true });
  await expect(first).toHaveClass(/\bup\b/);
  await page.waitForTimeout(450);
  expect(await first.locator('.mem-inner').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m11)).toBeLessThan(-0.99);
  // match one pair + leave one card up for the screenshot
  const keys = await page.locator('.mem-card').evaluateAll((els) => els.map((e) => e.dataset.key));
  const partner = keys.findIndex((k, i) => i > 0 && k === keys[0]);
  await page.locator(`.mem-card[data-i="${partner}"]`).click({ force: true });
  await expect(page.locator('.mem-card.done')).toHaveCount(2, { timeout: 3000 });
  const other = keys.findIndex((k) => k !== keys[0]);
  await page.locator(`.mem-card[data-i="${other}"]`).click({ force: true });
  await page.waitForTimeout(700);
  if (hd(info)) await shot(page, 'wc5_memory.png');
});

for (const pairs of [6, 8, 10, 12]) {
  test(`memory: the board fits the screen with ${pairs} pairs`, async ({ page }) => {
    await gotoHome(page);
    await startMode(page, 'memory', { pairs, pairType: 'mix', teamCount: 2 });
    const m = await memoryBoard(page);
    expect(m.cards).toHaveLength(pairs * 2);
    for (const c of m.cards) {
      expect(c.r.top).toBeGreaterThanOrEqual(m.turnBottom - 1); // never under the turn bar
      expect(c.r.bottom).toBeLessThanOrEqual(Math.min(m.board.bottom, m.vh) + 1);
      expect(c.r.left).toBeGreaterThanOrEqual(-1);
      expect(c.r.right).toBeLessThanOrEqual(m.vw + 1);
      expect(c.r.w / c.r.h).toBeCloseTo(0.75, 2);
      expect(c.r.w).toBeGreaterThan(m.vh * 0.1); // still big cards
    }
    const overlap = m.cards.some((a, i) => m.cards.some((b, j) => j > i && a.r.left < b.r.right - 1 && b.r.left < a.r.right - 1 && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1));
    expect(overlap).toBe(false);
    // WC-005: the cards fill the board's height (no wide empty bands above / below the grid)
    const avail = Math.min(m.board.bottom, m.vh) - m.turnBottom;
    const span = Math.max(...m.cards.map((c) => c.r.bottom)) - Math.min(...m.cards.map((c) => c.r.top));
    expect(span / avail, `${pairs * 2} cards fill the height`).toBeGreaterThanOrEqual(0.8);
    expect(m.cards[0].r.h).toBeGreaterThanOrEqual(m.vh * 0.25); // card height at least a quarter of the screen
    // short last row is centred
    const rowsTop = [...new Set(m.cards.map((c) => Math.round(c.r.top)))];
    const last = m.cards.filter((c) => Math.round(c.r.top) === rowsTop[rowsTop.length - 1]);
    const mid = (Math.min(...last.map((c) => c.r.left)) + Math.max(...last.map((c) => c.r.right))) / 2;
    expect(Math.abs(mid - (m.board.left + m.board.right) / 2)).toBeLessThanOrEqual(m.cards[0].r.w * 0.6);
  });
}

// ---------------------------------------------------------------- seesaw (mode id 'tug', WC-005)

const plankAngle = (page) =>
  page.locator('.ss-plank').evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return (Math.atan2(m.b, m.a) * 180) / Math.PI;
  });
const friendCount = (page, side) => page.locator(`.ss-side.${side} .ss-friend`).count();
// visible sprite src of every friend on a side
const visibleSrcs = (page, side) =>
  page.locator(`.ss-side.${side} .ss-sprite`).evaluateAll((els) => els.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.getAttribute('src')));

// Geometry of the scene: ground line, stump, plank, every friend (layout box relative to the plank = feet line).
const seesaw = (page) =>
  page.locator('.ss-track').evaluate(
    (tr, [grass]) => {
      const R = (e) => {
        const r = e.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height };
      };
      const t = R(tr);
      const near = tr.querySelector('.tug-near').getBoundingClientRect();
      const ground = near.top + near.height * grass;
      const stump = R(tr.querySelector('.ss-stump'));
      const plankEl = tr.querySelector('.ss-plank');
      const plank = R(plankEl);
      const bounce = tr.querySelector('.ss-bounce');
      return {
        track: t,
        ground,
        stump,
        stumpTop: stump.top + stump.h * 0.27, // centre of the stump's top face in the art
        stumpRoots: stump.top + stump.h * 0.78, // where the trunk meets the grass in the art
        plank,
        plankLayout: { bottom: plankEl.offsetTop + plankEl.offsetHeight, w: plankEl.offsetWidth, h: plankEl.offsetHeight, left: plankEl.offsetLeft },
        friends: [...tr.querySelectorAll('.ss-friend')].map((f) => {
          const img = [...f.querySelectorAll('.ss-sprite')].find((i) => getComputedStyle(i).visibility === 'visible');
          const pose = f.querySelector('.ss-pose');
          return {
            side: f.closest('.ss-side').classList.contains('left') ? 'left' : 'right',
            rect: R(f),
            // layout (untransformed) position on the plank: box bottom vs the plank's top surface, centre x
            feetOnPlank: f.offsetTop + f.offsetHeight,
            cx: f.offsetLeft + f.offsetWidth / 2 - bounce.offsetWidth / 2,
            w: f.offsetWidth,
            h: f.offsetHeight,
            cssPad: img ? parseFloat(getComputedStyle(img).getPropertyValue('--feet-pad')) : null,
            imgShift: img ? new DOMMatrixReadOnly(getComputedStyle(img).transform).m42 : null,
            mirror: new DOMMatrixReadOnly(getComputedStyle(pose).transform).a,
          };
        }),
      };
    },
    [GRASS_TOP],
  );

// Option / prompt boxes of the tug halves, as a fraction of the viewport (pre-WC4 baseline at 1080p and 4K:
// options 455x120 / 910x240, prompts 926x302 / 1852x605 -> the scene must not take any space from them).
const halfRects = (page) =>
  page.evaluate(() => {
    const R = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left / innerWidth, r.top / innerHeight, r.width / innerWidth, r.height / innerHeight];
    };
    return { opts: [...document.querySelectorAll('.half .opt')].map(R), prompts: [...document.querySelectorAll('.half > .prompt')].map(R) };
  });

function expectSceneSane(g) {
  const th = g.track.h;
  // stump on the grass, plank resting on the stump's top
  expect(Math.abs(g.stumpRoots - g.ground), 'stump roots on the grass').toBeLessThanOrEqual(th * 0.04);
  expect(g.stumpRoots).toBeLessThan(g.track.bottom - 2); // (the image box itself has transparent rows below the roots)
  // the plank never goes through the grass, and stays inside the scene
  expect(g.plank.bottom).toBeLessThanOrEqual(g.ground + 2);
  expect(g.plank.left).toBeGreaterThan(g.track.left);
  expect(g.plank.right).toBeLessThan(g.track.right);
  for (const f of g.friends) {
    // feet on the board: layout box bottom = the plank's top surface (sunk 0.5cqh into the wood)
    expect(Math.abs(f.feetOnPlank - th * 0.005), `${f.side} feet on the plank`).toBeLessThanOrEqual(1.5);
    // on its own team's half, never over the stump, never past the plank end
    expect(f.side === 'left' ? f.cx < -th * 0.1 : f.cx > th * 0.1).toBe(true);
    expect(Math.abs(f.cx)).toBeLessThanOrEqual(g.plankLayout.w / 2);
    // big enough to read from the back of the room
    expect(f.h).toBeGreaterThanOrEqual(th * 0.25);
    // inside the scene (rotated box)
    expect(f.rect.top).toBeGreaterThanOrEqual(g.track.top - 1);
    expect(f.rect.left).toBeGreaterThanOrEqual(g.track.left - 1);
    expect(f.rect.right).toBeLessThanOrEqual(g.track.right + 1);
    expect(f.mirror).toBe(f.side === 'right' ? -1 : 1); // both teams face the stump
    if (f.cssPad != null) expect(f.imgShift).toBeCloseTo(f.h * f.cssPad, 0);
  }
}

test('seesaw: scene, friends jump on per correct answer, plank tilts toward the leader, winners cheer + losers cry', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 3, time: 180, teamCount: 2, grades: [3], types: ['zh-en'] });
  await expect(page.locator('.tug')).toBeVisible();
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
  // the displayed name
  await expect(page.locator('.gh-title')).toContainText('翹翹板');

  // scene pieces
  await expect(page.locator('.tug-scene .tug-layer')).toHaveCount(3);
  for (const k of ['far', 'mid', 'near']) expect(await page.locator(`.tug-${k}`).evaluate((e) => getComputedStyle(e).backgroundImage)).toContain(`art/bg/${k}.webp`);
  for (const sel of ['.ss-track', '.ss-stump', '.ss-plank-img', '.ss-stump-shadow', '.tug-label.left', '.tug-label.right']) await expect(page.locator(sel).first(), sel).toBeVisible();
  expect(await page.locator('.ss-stump').getAttribute('src')).toBe('art/ui/seesaw_stump.webp');
  expect(await page.locator('.ss-plank-img').getAttribute('src')).toBe('art/ui/seesaw_plank.webp');
  await expect(page.locator('.rope-line, .rope-flag, .tug-mud, .puller')).toHaveCount(0);
  // empty, level board at the start; nobody is sad yet
  expect(await friendCount(page, 'left')).toBe(0);
  expect(await friendCount(page, 'right')).toBe(0);
  expect(Math.abs(await plankAngle(page))).toBeLessThan(0.6); // idle wobble only
  expect(await page.locator('.ss-idle').evaluate((el) => getComputedStyle(el).animationName)).toBe('ss-idle');
  let g = await seesaw(page);
  expectSceneSane(g);
  expect(Math.abs(g.plank.bottom - g.stumpTop), 'plank resting on the stump top').toBeLessThanOrEqual(g.track.h * 0.03);
  expect(await page.locator('.tug-scene').evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // the question area keeps its pre-WC4 size and position
  const rects = await halfRects(page);
  expect(rects.opts).toHaveLength(8);
  for (const o of rects.opts) {
    expect(o[2]).toBeCloseTo(455 / 1920, 2);
    expect(o[3]).toBeCloseTo(120 / 1080, 2);
  }
  expect(rects.opts[0][1]).toBeCloseTo(808 / 1080, 2);
  for (const p of rects.prompts) {
    expect(p[2]).toBeCloseTo(926 / 1920, 2);
    expect(p[3]).toBeCloseTo(302 / 1080, 2);
    expect(p[1]).toBeCloseTo(494 / 1080, 2);
  }

  // left team answers: a friend jumps onto the left half (run pose in the air, jump-in arc, dust puffs on landing)
  expect(await clickCorrect(page, '.half.side-0')).toBe(true);
  await expect(page.locator('.ss-side.left .ss-friend')).toHaveCount(1);
  await expect(page.locator('.ss-side.left .ss-friend.is-new')).toHaveCount(1);
  expect(await page.locator('.ss-side.left .ss-jump').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('ss-jump-in');
  expect(await page.locator('.ss-side.left .puff').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('ss-puff');
  expect(await visibleSrcs(page, 'left')).toEqual([expect.stringMatching(/art\/characters\/\w+_run\.webp$/)]);
  await expect(page.locator('.ss-track')).toHaveClass(/land-left/);
  await page.waitForTimeout(1500);
  expect(await visibleSrcs(page, 'left')).toEqual([expect.stringMatching(/_idle\.webp$/)]);
  const a1 = await plankAngle(page);
  expect(a1, 'left side down').toBeLessThan(-2.5);
  // right team answers: back to level
  await expect(page.locator('.half.side-1 .opt[data-correct="1"]:not([disabled])')).toBeVisible();
  expect(await clickCorrect(page, '.half.side-1')).toBe(true);
  await page.waitForTimeout(1500);
  expect(await friendCount(page, 'right')).toBe(1);
  expect(Math.abs(await plankAngle(page))).toBeLessThan(0.8);
  // left again (2 : 1) -> left down again
  await expect(page.locator('.half.side-0 .opt[data-correct="1"]:not([disabled])')).toBeVisible();
  expect(await clickCorrect(page, '.half.side-0')).toBe(true);
  await page.waitForTimeout(1500);
  expect(await friendCount(page, 'left')).toBe(2);
  expect(await plankAngle(page)).toBeLessThan(-2.5);
  g = await seesaw(page);
  expectSceneSane(g);
  // a friend per correct answer, matching the score shown in each half
  for (const [i, side] of [[0, 'left'], [1, 'right']]) expect(String(await friendCount(page, side))).toBe(await page.locator(`.half.side-${i} .half-score`).textContent());

  // right again (2 : 2), then the left team presses its side down to a win (5 : 2)
  await expect(page.locator('.half.side-1 .opt[data-correct="1"]:not([disabled])')).toBeVisible();
  expect(await clickCorrect(page, '.half.side-1')).toBe(true);
  await page.waitForTimeout(500);
  for (let i = 0; i < 12 && !(await page.locator('.ss-track.won-left').count()); i++) {
    await clickCorrect(page, '.half.side-0');
    await page.waitForTimeout(450);
  }
  await expect(page.locator('.ss-track.won-left')).toHaveCount(1);
  expect(await friendCount(page, 'left')).toBe(5);
  expect(await friendCount(page, 'right')).toBe(2);
  await page.waitForTimeout(1250);
  // winners: cheer sprite, jumping; losers (raised side): crying sad sprite, dangling, tear drops
  const win = await visibleSrcs(page, 'left');
  expect(win).toHaveLength(5);
  for (const src of win) expect(src).toMatch(/_cheer\.webp$/);
  const lose = await visibleSrcs(page, 'right');
  expect(lose).toHaveLength(2);
  for (const src of lose) expect(src).toMatch(/_sad\.webp$/);
  expect(await page.locator('.ss-side.left .ss-body').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('runner-cheer');
  expect(await page.locator('.ss-side.right .ss-body').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('ss-dangle');
  await expect(page.locator('.ss-side.right .sad-tears').first()).toBeVisible();
  await expect(page.locator('.ss-side.left .sad-tears').first()).toBeHidden();
  await expect(page.locator('.ss-sparkles.left')).toBeVisible();
  await expect(page.locator('.ss-sparkles.right')).toBeHidden();
  // fully pressed: max tilt, the pressed end just above the grass, the raised side's friends still in the scene
  expect(await plankAngle(page)).toBeLessThan(-8.5); // max tilt 9deg
  g = await seesaw(page);
  expectSceneSane(g);
  expect(g.ground - g.plank.bottom, 'pressed end close to the grass').toBeLessThan(g.track.h * 0.08);
  if (hd(info)) await shot(page, 'wc5_seesaw_win.png');
  await expect(page.locator('.result')).toBeVisible({ timeout: 8000 });
});

test('seesaw: mid-game screenshot (friends on both sides, tilted, one-line phrase options)', async ({ page }, info) => {
  await gotoHome(page);
  // phrases + a few short words: zh-en options are English, so long phrases show up as options
  const ids = [...PHRASES, 'apple', 'book', 'cat', 'dog'];
  await startMode(page, 'tug', { steps: 5, time: 180, teamCount: 2, grades: [1, 2, 3, 4, 5, 6], ids, types: ['zh-en'] });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
  for (const side of [0, 1, 0, 0, 1, 0]) {
    await expect(page.locator(`.half.side-${side} .opt[data-correct="1"]:not([disabled])`)).toBeVisible();
    await clickCorrect(page, `.half.side-${side}`);
    await page.waitForTimeout(700);
  }
  await page.waitForTimeout(1300);
  expect(await friendCount(page, 'left')).toBe(4);
  expect(await friendCount(page, 'right')).toBe(2);
  expect(await plankAngle(page)).toBeLessThan(-3);
  expectSceneSane(await seesaw(page));
  // wait for a long phrase among the options (re-roll the right half until one shows)
  for (let i = 0; i < 8; i++) {
    const texts = await page.locator('.half .opt-en > span').allTextContents();
    if (texts.some((t) => t.length >= 16)) break;
    await page.getByText('跳過').click().catch(() => {});
    await page.waitForTimeout(500);
  }
  if (hd(info)) await shot(page, 'wc5_seesaw.png');
});

test('seesaw: draw = level board, everybody idle (nobody sad); custom-emoji team falls back to emoji friends', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 5, time: 180, teamCount: 2, teamPatch: [{ emoji: '🐯', id: 'tiger' }] });
  expect(await clickCorrect(page, '.half.side-0')).toBe(true);
  await expect(page.locator('.half.side-1 .opt[data-correct="1"]:not([disabled])')).toBeVisible();
  expect(await clickCorrect(page, '.half.side-1')).toBe(true);
  await expect(page.locator('.ss-side.left.is-emoji .ss-friend .emo')).toHaveCount(1);
  await expect(page.locator('.ss-side.right.is-sprite .ss-friend')).toHaveCount(1);
  await page.waitForTimeout(1500);
  await page.getByText('提早結束').click();
  await expect(page.locator('.ss-track.is-draw')).toHaveCount(1);
  await page.waitForTimeout(1300);
  expect(Math.abs(await plankAngle(page))).toBeLessThan(0.3);
  expect(await visibleSrcs(page, 'right')).toEqual([expect.stringMatching(/_idle\.webp$/)]);
  await expect(page.locator('.sad-tears:visible')).toHaveCount(0);
  expectSceneSane(await seesaw(page));
});

test('seesaw: more correct answers than slots -> figures stay on the plank, "+N" shows the rest', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 5, time: 180, teamCount: 2, grades: [3], types: ['zh-en'] });
  // 8 each: 7 slots (steps + 2) per side + "+1"
  for (let n = 0; n < 8; n++) {
    for (const side of [0, 1]) {
      await expect(page.locator(`.half.side-${side} .opt[data-correct="1"]:not([disabled])`)).toBeVisible();
      await clickCorrect(page, `.half.side-${side}`);
    }
    await page.waitForTimeout(450);
  }
  await page.waitForTimeout(1300);
  expect(await friendCount(page, 'left')).toBe(7);
  expect(await friendCount(page, 'right')).toBe(7);
  await expect(page.locator('.ss-more.left')).toHaveText('+1');
  await expect(page.locator('.ss-more.right')).toHaveText('+1');
  const g = await seesaw(page);
  expectSceneSane(g);
  // slots: evenly spaced, no two friends on the same spot
  for (const side of ['left', 'right']) {
    const xs = g.friends.filter((f) => f.side === side).map((f) => f.cx).sort((a, b) => a - b);
    for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1]).toBeGreaterThan(g.friends[0].w * 0.3);
  }
});

test('seesaw: reduced motion = static tilt and poses, no wobble, no puffs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 3, time: 180, teamCount: 2, grades: [3], types: ['zh-en'] });
  const anims = () => page.evaluate(() => [...document.querySelectorAll('.ss-idle, .ss-bounce, .ss-body, .ss-jump')].map((el) => getComputedStyle(el).animationName));
  for (const a of await anims()) expect(a).toBe('none');
  expect(await clickCorrect(page, '.half.side-0')).toBe(true);
  await expect(page.locator('.ss-side.left .ss-friend')).toHaveCount(1);
  expect(await page.locator('.ss-side.left .puff').first().evaluate((el) => getComputedStyle(el).display)).toBe('none');
  for (const a of await anims()) expect(a).toBe('none');
  await page.waitForTimeout(100);
  expect(await plankAngle(page)).toBeLessThan(-2.5); // still shows who is ahead, without a transition
  // win: static cheer / sad poses, no tear particles
  for (let i = 0; i < 8 && !(await page.locator('.ss-track.won-left').count()); i++) {
    await clickCorrect(page, '.half.side-0');
    await page.waitForTimeout(400);
  }
  await expect(page.locator('.ss-track.won-left')).toHaveCount(1);
  for (const a of await anims()) expect(a).toBe('none');
  await expect(page.locator('.sad-tears:visible')).toHaveCount(0);
});

// ---------------------------------------------------------------- one-line option labels (WC-005)

// Only multi-word phrases in the pool, so every option is one: the longest ones ('junior high school',
// 'elementary school', 'department store') must stay on a single line, shrunk only as much as needed.
const optionLines = (page) =>
  page.locator('.opt.opt-en').evaluateAll((els) =>
    els.map((b) => {
      const span = b.querySelector(':scope > span');
      const cs = getComputedStyle(span);
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2;
      const br = b.getBoundingClientRect();
      const sr = span.getBoundingClientRect();
      return {
        text: span.textContent,
        h: sr.height,
        lh,
        font: parseFloat(cs.fontSize),
        inside: sr.left >= br.left - 1 && sr.right <= br.right + 1,
        wrap: b.classList.contains('fit-wrap'),
        shrunk: b.classList.contains('fit-shrunk'),
      };
    }),
  );

for (const mode of ['tug', 'race', 'quiz']) {
  test(`options: two-word phrases stay on one line (${mode})`, async ({ page }, info) => {
    await gotoHome(page);
    await startMode(page, mode, { grades: [2, 3, 4, 5, 6], ids: PHRASES, types: ['zh-en'], teamCount: mode === 'quiz' ? undefined : 2, time: 180 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
    const seen = new Set();
    let shrunkSeen = false;
    for (let round = 0; round < 6; round++) {
      const rows = await optionLines(page);
      expect(rows.length).toBeGreaterThanOrEqual(4);
      for (const r of rows) {
        seen.add(r.text);
        expect(r.wrap, r.text).toBe(false);
        expect(r.h, `${r.text}: one line`).toBeLessThan(1.6 * r.lh);
        expect(r.inside, `${r.text}: inside its button`).toBe(true);
        expect(r.font, `${r.text}: readable`).toBeGreaterThanOrEqual(1.1 * rem - 0.5);
      }
      // short phrases are not shrunk with the long ones
      for (const r of rows.filter((x) => x.text.length <= 9)) expect(r.shrunk, `${r.text} keeps its full size`).toBe(false);
      if (mode === 'tug') shrunkSeen ||= rows.some((r) => r.shrunk);
      // next question
      const scope = mode === 'tug' ? '.half.side-0' : mode === 'race' ? '.lane[data-team="0"]' : '';
      await clickCorrect(page, scope);
      await page.waitForTimeout(mode === 'quiz' ? 2600 : 700);
      if (await page.locator('.result').count()) break;
    }
    expect([...seen].some((t) => t === 'elementary school' || t === 'junior high school' || t === 'senior high school')).toBe(true);
    if (mode === 'tug' && hd(info)) expect(shrunkSeen, 'the long phrases were fitted (they used to wrap here)').toBe(true);
  });
}
