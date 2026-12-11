import { test, expect } from '@playwright/test';
import { watchErrors, gotoHome, startMode, shot, clickCorrect } from './helpers.js';

// WC-004: memory card backs (watercolor art) + the watercolor tug-of-war scene.
let errors;
test.beforeEach(async ({ page }) => {
  errors = watchErrors(page);
});
test.afterEach(async () => {
  expect(errors, 'no console errors / failed requests').toEqual([]);
});

const hd = (info) => info.project.name === 'hd';
const FEET_PAD = 15 / 512; // transparent rows under the sprites' feet (see depth.spec.js)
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

// ---------------------------------------------------------------- tug of war

const moverX = (page) => page.locator('.rope-mover').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);

// Each puller: box bottom (= feet line) vs the grass ground line, sprite feet compensation, facing, inside the scene.
const tugFeet = (page) =>
  page.locator('.rope-track').evaluate(
    (track, [grass]) => {
      const tr = track.getBoundingClientRect();
      const near = track.querySelector('.tug-near').getBoundingClientRect();
      const ground = near.top + near.height * grass;
      return [...track.querySelectorAll('.puller')].map((p) => {
        const r = p.getBoundingClientRect();
        const img = [...p.querySelectorAll('.puller-sprite')].find((i) => getComputedStyle(i).visibility === 'visible');
        const sh = p.querySelector('.puller-shadow').getBoundingClientRect();
        return {
          side: p.parentElement.classList.contains('left') ? 'left' : 'right',
          bottom: r.bottom,
          ground,
          inside: r.left >= tr.left - 1 && r.right <= tr.right + 1 && r.top >= tr.top - 1,
          trackBottom: tr.bottom,
          imgH: img.offsetHeight,
          boxH: r.height,
          cssPad: parseFloat(getComputedStyle(img).getPropertyValue('--feet-pad')),
          imgShift: new DOMMatrixReadOnly(getComputedStyle(img).transform).m42,
          mirror: new DOMMatrixReadOnly(getComputedStyle(p).transform).a,
          shadow: [sh.top, sh.bottom],
        };
      });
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

test('tug: watercolor scene, pullers on the grass, rope shifts toward the scoring team, winner cheers', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 3, time: 180, teamCount: 2, grades: [3], types: ['zh-en'] });
  await expect(page.locator('.tug')).toBeVisible();
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));

  // scene pieces
  await expect(page.locator('.tug-scene .tug-layer')).toHaveCount(3);
  for (const k of ['far', 'mid', 'near']) expect(await page.locator(`.tug-${k}`).evaluate((e) => getComputedStyle(e).backgroundImage)).toContain(`art/bg/${k}.webp`);
  await expect(page.locator('.pullers.left.is-sprite .puller')).toHaveCount(3);
  await expect(page.locator('.pullers.right.is-sprite .puller')).toHaveCount(3);
  for (const sel of ['.rope-track', '.rope-mover', '.rope-line', '.rope-flag img', '.center-line', '.win-line.left', '.win-line.right', '.tug-mud', '.tug-label.left', '.tug-label.right']) {
    await expect(page.locator(sel).first(), sel).toBeVisible();
  }
  const rope = await page.locator('.rope-line').boundingBox();
  const rem = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(rope.height).toBeGreaterThanOrEqual(0.6 * rem); // a thick rope, not a thin line
  expect(await page.locator('.pullers.left .sprite-idle').first().getAttribute('src')).toMatch(/art\/characters\/\w+_idle\.webp$/);

  // feet on the grass line, contact shadow at the feet, right team mirrored, everything inside the scene
  const feet = await tugFeet(page);
  expect(feet).toHaveLength(6);
  for (const f of feet) {
    expect(Math.abs(f.bottom - f.ground), `${f.side} feet on the ground`).toBeLessThanOrEqual(3);
    expect(f.bottom).toBeLessThan(f.trackBottom - 4);
    expect(f.cssPad).toBeCloseTo(FEET_PAD, 3);
    expect(f.imgH).toBeCloseTo(f.boxH, 0);
    expect(f.imgShift).toBeCloseTo(f.boxH * FEET_PAD, 0);
    expect(f.shadow[0]).toBeLessThanOrEqual(f.bottom);
    expect(f.shadow[1]).toBeGreaterThanOrEqual(f.bottom);
    expect(f.mirror).toBe(f.side === 'right' ? -1 : 1);
    expect(f.inside).toBe(true);
  }
  // rope gripped: it spans from the back puller of one team to the back puller of the other, at paw height
  const pl = await page.locator('.pullers.left .puller.slot-2').boundingBox();
  const pr = await page.locator('.pullers.right .puller.slot-2').boundingBox();
  expect(rope.x).toBeGreaterThan(pl.x);
  expect(rope.x).toBeLessThan(pl.x + pl.width);
  expect(rope.x + rope.width).toBeGreaterThan(pr.x);
  expect(rope.x + rope.width).toBeLessThan(pr.x + pr.width);
  expect(rope.y).toBeGreaterThan(pl.y + pl.height * 0.4);
  expect(rope.y + rope.height).toBeLessThan(pl.y + pl.height);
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

  // idle strain wobble while playing
  expect(await page.locator('.pullers.left .puller-body').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('puller-strain');

  // a correct answer for the left team: rope + pullers shift left, jolt + dust puffs at the left feet
  const x0 = await moverX(page);
  expect(Math.abs(x0)).toBeLessThan(1);
  expect(await clickCorrect(page, '.half.side-0')).toBe(true);
  await expect(page.locator('.rope-track')).toHaveClass(/pull-left/);
  expect(await page.locator('.pullers.left .puff').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('dust-puff');
  expect(await page.locator('.pullers.left .sprite-run').first().evaluate((el) => getComputedStyle(el).visibility)).toBe('visible');
  await page.waitForTimeout(450);
  const x1 = await moverX(page);
  expect(x1).toBeLessThan(x0 - 10);
  // the far layer drifts the same way (parallax), less than the rope
  const far1 = await page.locator('.tug-far').evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);
  expect(far1).toBeLessThan(0);
  expect(far1).toBeGreaterThan(x1);
  // the right team answers: the rope comes back toward the right
  await expect(page.locator('.half.side-1 .opt[data-correct="1"]:not([disabled])')).toBeVisible();
  expect(await clickCorrect(page, '.half.side-1')).toBe(true);
  await page.waitForTimeout(450);
  expect(await moverX(page)).toBeGreaterThan(x1 + 10);
  expectFeetStill(await tugFeet(page));

  // left team pulls to a win
  for (let i = 0; i < 12 && !(await page.locator('.rope-track.won-left').count()); i++) {
    await clickCorrect(page, '.half.side-0');
    await page.waitForTimeout(400);
  }
  await expect(page.locator('.rope-track.won-left')).toHaveCount(1);
  for (const img of await page.locator('.pullers.left .puller-sprite').evaluateAll((els) => els.filter((e) => getComputedStyle(e).visibility === 'visible').map((e) => e.getAttribute('src')))) {
    expect(img).toMatch(/_cheer\.webp$/);
  }
  expect(await page.locator('.pullers.left .puller-body').first().evaluate((el) => getComputedStyle(el).animationName)).toBe('runner-cheer');
  await expect(page.locator('.pullers.left .tug-sparkles')).toBeVisible();
  // loser pulled over: rotated toward the centre
  const tumble = await page.locator('.pullers.right .puller.slot-0 .puller-body').evaluate((el) => {
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
    return (Math.atan2(m.b, m.a) * 180) / Math.PI;
  });
  expect(tumble).toBeGreaterThan(10);
  await page.waitForTimeout(450);
  // flag reached the winner's line, nobody left the scene
  const flag = await page.locator('.rope-knot').boundingBox();
  const line = await page.locator('.win-line.left').boundingBox();
  expect(Math.abs(flag.x + flag.width / 2 - (line.x + line.width / 2))).toBeLessThanOrEqual(6);
  for (const f of await tugFeet(page)) expect(f.inside).toBe(true);
  if (hd(info)) await shot(page, 'wc4_tug_win.png');
  await expect(page.locator('.result')).toBeVisible({ timeout: 8000 });
});

function expectFeetStill(rows) {
  for (const f of rows) expect(Math.abs(f.bottom - f.ground)).toBeLessThanOrEqual(3);
}

test('tug: mid-game screenshot (rope shifted, dust puffs)', async ({ page }, info) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 6, time: 180, teamCount: 2, grades: [3], types: ['zh-en'] });
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
  for (const side of [0, 0, 1, 0]) {
    await expect(page.locator(`.half.side-${side} .opt[data-correct="1"]:not([disabled])`)).toBeVisible();
    await clickCorrect(page, `.half.side-${side}`);
    await page.waitForTimeout(side === 0 ? 450 : 500);
  }
  await expect(page.locator(`.half.side-0 .opt[data-correct="1"]:not([disabled])`)).toBeVisible();
  // Evidence shot only: the jolt lasts 0.55s, shorter than a screenshot round-trip, so keep the pull class on and
  // freeze its animations at their peak (~0.2s) while the picture is taken.
  await page.evaluate(() => {
    const cl = document.querySelector('.rope-track').classList;
    const remove = cl.remove.bind(cl);
    cl.remove = (...c) => (c.includes('pull-left') ? undefined : remove(...c));
    window.__unfreezeTug = () => {
      delete cl.remove;
      remove('pull-left');
    };
  });
  await clickCorrect(page, '.half.side-0');
  await expect(page.locator('.rope-track')).toHaveClass(/pull-left/);
  await page.evaluate(() =>
    document.getAnimations().forEach((a) => {
      if (/dust-puff|rope-jolt/.test(a.animationName)) {
        a.pause();
        a.currentTime = 200;
      }
    }),
  );
  await page.waitForTimeout(400);
  expect(await moverX(page)).toBeLessThan(-10);
  if (hd(info)) await shot(page, 'wc4_tug.png');
  await page.evaluate(() => window.__unfreezeTug());
});

test('tug: draw = both teams idle upright; custom-emoji team falls back to emoji pullers', async ({ page }) => {
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 5, time: 180, teamCount: 2, teamPatch: [{ emoji: '🐯', id: 'tiger' }] });
  await expect(page.locator('.pullers.left.is-emoji .puller .emo')).toHaveCount(3);
  await expect(page.locator('.pullers.right.is-sprite .puller')).toHaveCount(3);
  await page.getByText('提早結束').click();
  await expect(page.locator('.rope-track.is-draw')).toHaveCount(1);
  await page.waitForTimeout(400);
  const rot = await page.locator('.puller-body').evaluateAll((els) =>
    els.map((el) => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return Math.abs((Math.atan2(m.b, m.a) * 180) / Math.PI);
    }),
  );
  for (const r of rot) expect(r).toBeLessThan(1.5);
});

test('tug: reduced motion = static poses, no wobble, no puffs', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await gotoHome(page);
  await startMode(page, 'tug', { steps: 5, time: 180, teamCount: 2, grades: [3], types: ['zh-en'] });
  const anims = () =>
    page.evaluate(() => [...document.querySelectorAll('.puller-body, .rope-line, .rope-flag')].map((el) => getComputedStyle(el).animationName));
  for (const a of await anims()) expect(a).toBe('none');
  expect(await clickCorrect(page, '.half.side-0')).toBe(true);
  await expect(page.locator('.rope-track')).toHaveClass(/pull-left/);
  expect(await page.locator('.pullers.left .puff').first().evaluate((el) => getComputedStyle(el).display)).toBe('none');
  for (const a of await anims()) expect(a).toBe('none');
  await page.waitForTimeout(200);
  expect(await moverX(page)).toBeLessThan(-10); // still shows who is ahead
});

// ---------------------------------------------------------------- one-line option labels (WC-005)

// Only multi-word phrases in the pool, so every option is one: the longest ones ('junior high school',
// 'elementary school', 'department store') must stay on a single line, shrunk only as much as needed.
const PHRASES = ['junior_high_school', 'senior_high_school', 'elementary_school', 'department_store', 'dining_room', 'living_room', 'post_office', 'ice_cream'];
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
