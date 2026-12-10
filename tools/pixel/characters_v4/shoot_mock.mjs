// Screenshot docs/pixel-forest/mock/race_mock_v4.html at a real 1920x1080 with headless Chromium.
//   node tools/pixel/characters_v4/shoot_mock.mjs [outPath]
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
const page_ = pathToFileURL(path.join(root, 'docs', 'pixel-forest', 'mock', 'race_mock_v4.html')).href;
const out = process.argv[2] || path.join(root, 'docs', 'pixel-forest', 'assets', 'characters_v4', 'mock_race_1920x1080.png');

const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(page_);
await page.waitForFunction(() => document.body.dataset.ready, null, { timeout: 15000 });
const state = await page.evaluate(() => document.body.dataset.ready);
if (state !== '1') { console.error('mock failed:', state); process.exit(1); }
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out, clip: { x: 0, y: 0, width: 1920, height: 1080 } });
await browser.close();
console.log('wrote', out);
