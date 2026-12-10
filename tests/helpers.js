import { expect } from '@playwright/test';

export const SHOTS = process.env.SHOTS_DIR || '/workspace/en_vocab_game/screenshots_review';

// Attach console/page error collectors. Resource 404s are surfaced separately so
// the test can assert on them too.
export function watchErrors(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push('console: ' + m.text());
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (/\.(svg|png|mp3|woff2?|json|js|css)$/.test(u)) errors.push('requestfailed: ' + u + ' ' + (r.failure()?.errorText || ''));
  });
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url());
  });
  return errors;
}

export async function gotoHome(page) {
  await page.goto('/');
  await expect(page.locator('.home')).toBeVisible();
  await page.waitForTimeout(300);
}

export async function startMode(page, modeId, opts = {}) {
  await page.evaluate(([m, o]) => window.__test.startMode(m, o), [modeId, opts]);
  // wait past the 3-2-1 countdown
  await page.waitForTimeout(3200);
}

export async function shot(page, name) {
  await page.screenshot({ path: `${SHOTS}/${name}` });
}

export const isResult = (page) => page.locator('.result').isVisible().catch(() => false);

// Click the correct MCQ option inside a scope selector; returns true if clicked.
export async function clickCorrect(page, scope = '') {
  const sel = `${scope} .opt[data-correct="1"]:not([disabled])`.trim();
  const loc = page.locator(sel).first();
  // The result screen may replace the option between lookup and action.
  if (!(await loc.count())) return false;
  try {
    await loc.click({ timeout: 1000, force: true });
    return true;
  } catch (error) {
    if (await isResult(page)) return false;
    // Race: when a lane finishes, the trophy overlay covers its options; the click is then impossible, just skip it.
    if (/not visible|intercepts pointer/i.test(String(error && error.message))) return false;
    throw error;
  }
}

// Multi-touch via CDP: press all points at once, then release.
export async function multiTouch(client, points) {
  await client.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: points.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: i })),
  });
  await new Promise((r) => setTimeout(r, 60));
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function centerOf(locator) {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
