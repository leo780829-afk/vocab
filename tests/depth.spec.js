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
    // runner is 62% of the 10rem scene (~6.2rem, later lanes x0.94): lower bound 5.5rem keeps it clearly bigger than the old 2rem emoji
    expect(box.height).toBeGreaterThanOrEqual(5.5 * rem - 1);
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

  // Lane 0 crosses the line first: 1st place, cheers — but the race goes on for the others (they have not finished yet).
  for (let n = 3; n <= 5; n++) {
    await page.waitForTimeout(350);
    expect(await clickCorrect(page, lane(0))).toBe(true);
  }
  await expect(page.locator(`${lane(0)}.winner.finished`)).toBeVisible();
  await expect(page.locator(`${lane(0)} .lane-rank.rank-1`)).toContainText('第 1 名');
  await expect(page.locator('.is-over')).toHaveCount(0);
  await expect(page.locator('.result')).toHaveCount(0);
  expect(await visibleSprite(page, 0)).toEqual([expect.stringContaining('sprite-cheer')]);
  await expect(page.locator(`${lane(0)} .sprite-cheer`)).toBeVisible();
  await expect(page.locator(`${lane(0)} .lane-sparkles`)).toBeVisible();
  expect(await page.locator(`${lane(0)} .lane-bob`).evaluate((el) => getComputedStyle(el).animationName)).toBe('runner-cheer');
  expect(await visibleSprite(page, 1)).toEqual([expect.stringContaining('sprite-idle')]);
  await page.waitForTimeout(700);

  // Lane 1 is 2nd -> only lane 2 is left, so the race ends: lane 2 (3rd/last) cries, the two finishers are happy.
  for (let n = 3; n <= 5; n++) {
    await page.waitForTimeout(350);
    expect(await clickCorrect(page, lane(1))).toBe(true);
  }
  await expect(page.locator(`${lane(2)}.is-over.loser`)).toBeVisible();
  await expect(page.locator(`${lane(1)}.on-podium`)).toBeVisible();
  expect(await visibleSprite(page, 2)).toEqual([expect.stringContaining('sprite-sad')]);
  expect(await page.locator(`${lane(2)} .sprite-sad`).getAttribute('src')).toMatch(/_sad\.webp$/);
  await expect(page.locator(`${lane(2)}.loser .sad-tears`)).toBeVisible();
  expect(await visibleSprite(page, 1)).toEqual([expect.stringContaining('sprite-cheer')]);
  expect(await page.locator(`${lane(0)} .sprite-cheer`).getAttribute('src')).toMatch(/_cheer\.webp$/);
  await expect(page.locator(`${lane(0)}.loser`)).toHaveCount(0);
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
  // 闖關地圖 was removed from the home grid (Leo 12/12); the screen itself is still reachable by route
  await page.evaluate(() => window.__test.go('map'));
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

// ---------------------------------------------------------------------------------------------
// WC-002: feet on the ground, fixed-size question area.

// Measured on the art (scripts/measure-sprite-feet.py): every idle/run/cheer sprite has 15/512 transparent
// rows under its lowest feet pixels; near.webp is opaque in every column from 84% of its height down.
const FEET_PAD = 15 / 512;
const GRASS_TOP = 0.84;

// For every lane: the visible sprite's feet (img rect minus its bottom padding) vs. the grass ground line
// (near layer rect + opaque-start ratio), and the contact shadow rect.
const laneFeet = (page) =>
  page.locator('.lane').evaluateAll(
    (lanes, [pad, grass]) =>
      lanes.map((l) => {
        const img = [...l.querySelectorAll('.lane-sprite')].find((i) => getComputedStyle(i).visibility === 'visible');
        const r = img.getBoundingClientRect();
        const near = l.querySelector('.layer-near').getBoundingClientRect();
        const sh = l.querySelector('.lane-shadow').getBoundingClientRect();
        return {
          feet: r.bottom - r.height * pad,
          ground: near.top + near.height * grass,
          imgX: [r.left, r.right],
          shadow: { top: sh.top, bottom: sh.bottom, left: sh.left, right: sh.right },
          cssPad: parseFloat(getComputedStyle(img).getPropertyValue('--feet-pad')),
          trackBottom: l.querySelector('.lane-track').getBoundingClientRect().bottom,
        };
      }),
    [FEET_PAD, GRASS_TOP],
  );

function expectOnGround(rows) {
  for (const r of rows) {
    expect(r.cssPad).toBeCloseTo(FEET_PAD, 3);
    // feet on the grass line (sunk at most ~1-2px, never floating)
    expect(Math.abs(r.feet - r.ground)).toBeLessThanOrEqual(3);
    expect(r.feet).toBeLessThan(r.trackBottom - 4); // and visibly inside the scene
    // contact shadow straddles the feet line, under the sprite
    expect(r.shadow.top).toBeLessThanOrEqual(r.feet);
    expect(r.shadow.bottom).toBeGreaterThanOrEqual(r.feet);
    expect(r.shadow.left).toBeGreaterThanOrEqual(r.imgX[0]);
    expect(r.shadow.right).toBeLessThanOrEqual(r.imgX[1]);
  }
}

for (const n of [2, 3, 4]) {
  test(`race: runners stand on the grass ground line, shadow touching the feet (${n} players)`, async ({ page }) => {
    await gotoHome(page);
    await startMode(page, 'race', { target: 5, time: 180, teamCount: n });
    await expect(page.locator('.lane')).toHaveCount(n);
    await page.evaluate(() => Promise.all([...document.querySelectorAll('.lane-sprite')].map((i) => i.decode().catch(() => {}))));
    // idle breath: sample a few phases, the feet never lift
    for (let k = 0; k < 4; k++) {
      expectOnGround(await laneFeet(page));
      await page.waitForTimeout(330);
    }
    // later lanes are drawn slightly smaller (depth) but on the same ground
    const sizes = await page.locator('.lane-runner').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    for (let k = 1; k < n; k++) expect(sizes[k]).toBeLessThan(sizes[k - 1]);
    // after a correct answer the runner hops (leaves the ground) and lands back on it in idle
    expect(await clickCorrect(page, lane(0))).toBe(true);
    await expect(page.locator(`${lane(0)} .lane-runner`)).toHaveClass(/pose-idle/, { timeout: 2000 });
    await page.waitForTimeout(500);
    expectOnGround(await laneFeet(page));
    expect(await page.locator(`${lane(0)} .lane-bob`).evaluate((el) => getComputedStyle(el).animationName)).toBe('runner-idle');
  });
}

test('map: class avatars stand on their ground patch with contact shadows', async ({ page }, info) => {
  await gotoHome(page);
  // 闖關地圖 was removed from the home grid (Leo 12/12); the screen itself is still reachable by route
  await page.evaluate(() => window.__test.go('map'));
  await expect(page.locator('.map-screen')).toBeVisible();
  await expect.poll(() => page.locator('.map-sprite').first().evaluate((i) => i.complete && i.naturalWidth)).toBe(512);
  for (let k = 0; k < 3; k++) {
    const r = await page.locator('.map-marker').evaluate((m, pad) => {
      const mb = m.getBoundingClientRect().bottom;
      return [...m.querySelectorAll('.map-avatar.is-sprite')].map((a) => {
        const img = a.querySelector('.map-sprite').getBoundingClientRect();
        const sh = a.querySelector('.map-shadow').getBoundingClientRect();
        return { mb, feet: img.bottom - img.height * pad, shTop: sh.top, shBottom: sh.bottom };
      });
    }, FEET_PAD);
    expect(r.length).toBeGreaterThan(0);
    for (const a of r) {
      expect(Math.abs(a.feet - a.mb)).toBeLessThanOrEqual(2);
      expect(a.shTop).toBeLessThanOrEqual(a.feet);
      expect(a.shBottom).toBeGreaterThanOrEqual(a.feet);
    }
    await page.waitForTimeout(500);
  }
  // the avatars stand above the current stage bubble, not on top of it
  const bubbleTop = (await page.locator('.map-stage.current .bubble').boundingBox()).y;
  const markerBottom = await page.locator('.map-marker').evaluate((m) => m.getBoundingClientRect().bottom);
  expect(markerBottom).toBeLessThanOrEqual(bubbleTop + 1);
  if (hd(info)) await shot(page, 'wc2_map.png');
});

// Prompt box + option buttons of one question area (race: lane 0).
async function questionRects(page, mode) {
  const scope = mode === 'race' ? `${lane(0)} .lane-body` : mode === 'tug' ? '.half >> nth=0' : mode === 'bomb' ? '.bomb-q' : '.bz-stage';
  const area = page.locator(scope);
  await expect(area.locator('.opt').first()).toBeVisible();
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
  return area.evaluate((el) => {
    const R = (e) => {
      const r = e.getBoundingClientRect();
      return [r.left, r.top, r.width, r.height];
    };
    const prompt = el.querySelector(':scope > .prompt');
    return {
      type: prompt.dataset.type,
      prompt: R(prompt),
      options: R(el.querySelector('.options')),
      opts: [...el.querySelectorAll('.opt')].map(R),
      pics: el.querySelectorAll('.opt-pic').length,
      overflow: prompt.scrollHeight > prompt.clientHeight + 1 || el.scrollHeight > el.clientHeight + 1,
    };
  });
}
const expectSameRects = (a, b) => {
  expect(a.length).toBe(b.length);
  a.forEach((r, i) => r.forEach((v, j) => expect(Math.abs(v - b[i][j]), `rect ${i}[${j}]`).toBeLessThanOrEqual(1)));
};

// Picture prompts (pic-en), a scene + sentence prompt, picture options (en-pic) and text-only prompts
// (zh-en / en-zh) must give the same prompt box and the same option buttons.
// Picture words (no function words, which would fall back to a scene question).
const PIC_IDS = ['afternoon', 'airplane', 'airport', 'bakery', 'bank', 'baseball'];
const LAYOUT_CASES = [
  { types: ['pic-en'], ids: PIC_IDS },
  { types: ['zh-en'] },
  { types: ['en-zh'] },
  { types: ['en-pic'], ids: PIC_IDS, pics: true },
  { types: ['scene-cloze'], ids: ['about', 'a_lot', 'after', 'again', 'all', 'also', 'and', 'before'] },
  { types: ['spell-choice'], ids: PIC_IDS }, // pin single-word picture words: phrases fall back to listen-en
];
for (const mode of ['race', 'quiz', 'tug', 'bomb', 'buzzer']) {
  test(`${mode}: prompt box and option buttons have a fixed size for every question type`, async ({ page }, info) => {
    test.setTimeout(150_000);
    await gotoHome(page);
    let base = null;
    for (const c of LAYOUT_CASES) {
      const params = { target: 5, time: 180, rounds: 5, grades: [3], types: c.types, ...(c.ids ? { ids: c.ids } : {}) };
      if (mode === 'race') params.teamCount = 3;
      if (mode === 'tug' || mode === 'bomb' || mode === 'buzzer') params.teamCount = 2;
      await startMode(page, mode, params);
      const r = await questionRects(page, mode);
      expect(r.type).toBe(c.types[0]);
      expect(r.opts.length).toBe(4);
      if (c.pics) expect(r.pics).toBe(4);
      expect(r.overflow, `${c.types[0]} fits its box`).toBe(false);
      if (!base) base = r;
      else {
        expectSameRects([r.prompt, r.options], [base.prompt, base.options]);
        expectSameRects(r.opts, base.opts);
      }
      if (hd(info) && mode === 'quiz' && c.types[0] === 'pic-en') await shot(page, 'wc2_quiz_pic.png');
      if (hd(info) && mode === 'quiz' && c.types[0] === 'zh-en') await shot(page, 'wc2_quiz_text.png');
      await page.evaluate(() => window.__test.go('home'));
      await expect(page.locator('.home')).toBeVisible();
    }
    // A 3-option question keeps the same button size/position (the 4th slot just stays empty).
    await startMode(page, mode, { target: 5, time: 180, rounds: 5, grades: [3], types: ['zh-en'], teamCount: mode === 'race' ? 3 : 2 });
    const four = await questionRects(page, mode);
    const scope = mode === 'race' ? `${lane(0)} .lane-body` : mode === 'tug' ? '.half >> nth=0' : mode === 'bomb' ? '.bomb-q' : '.bz-stage';
    await page.locator(scope).evaluate((el) => {
      const o = el.querySelector('.options');
      o.lastElementChild.remove();
      o.classList.replace('n4', 'n3');
    });
    const three = await questionRects(page, mode);
    expectSameRects(three.opts, four.opts.slice(0, 3));
  });
}

test('race: image-card lane and text-only lane side by side have identical question areas', async ({ page }, info) => {
  await gotoHome(page);
  // pic-en + zh-en mixed: retry until the 3 lanes show both kinds at once (random per lane)
  let rects = null;
  for (let tries = 0; tries < 8 && !rects; tries++) {
    await startMode(page, 'race', { target: 5, time: 180, teamCount: 3, grades: [3], ids: PIC_IDS, types: ['pic-en', 'zh-en'] });
    const types = await page.locator('.lane .prompt').evaluateAll((ps) => ps.map((p) => p.dataset.type));
    if (types.includes('pic-en') && types.includes('zh-en')) {
      rects = await page.locator('.lane-body').evaluateAll((bodies) =>
        bodies.map((b) => {
          const lb = b.getBoundingClientRect();
          const rel = (e) => {
            const r = e.getBoundingClientRect();
            return [r.left - lb.left, r.top - lb.top, r.width, r.height];
          };
          return { prompt: rel(b.querySelector('.prompt')), opts: [...b.querySelectorAll('.opt')].map(rel) };
        }),
      );
    } else {
      await page.evaluate(() => window.__test.go('home'));
    }
  }
  expect(rects, 'got a picture lane and a text lane').not.toBeNull();
  for (const r of rects.slice(1)) {
    expectSameRects([r.prompt], [rects[0].prompt]);
    expectSameRects(r.opts, rects[0].opts);
  }
  await assertLanesFit(page);
  if (hd(info)) await shot(page, 'wc2_race.png');
});
