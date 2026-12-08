// Copy only the Twemoji SVGs the app actually references (word pictures + every
// emoji written in the source) into public/emoji/, so the PWA bundles them for
// offline use without shipping the entire 3,700-file Twemoji set.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP = join(__dirname, '..');
const TWEMOJI = join(APP, 'node_modules', '@twemoji', 'svg');
const OUT = join(APP, 'public', 'emoji');

// Match flags (RI pairs), keycaps, and pictographic (ZWJ) sequences.
const EMOJI_RE =
  /(?:\p{RI}\p{RI})|(?:[0-9#*]️?⃣)|(?:\p{Extended_Pictographic}️?(?:‍\p{Extended_Pictographic}️?)*)/gu;

function emojiFile(seq) {
  const cps = Array.from(seq).map((c) => c.codePointAt(0));
  const hasZwj = cps.includes(0x200d);
  return cps
    .filter((cp) => hasZwj || cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('-');
}

const names = new Set();

// 1) word picture emojis from the data file
try {
  const words = JSON.parse(readFileSync(join(APP, 'src', 'data', 'words.json'), 'utf8'));
  for (const w of words) if (w.img && !String(w.img).startsWith('art:')) names.add(w.img);
} catch (e) {
  console.warn('words.json not found yet — run build:data first for word pictures.');
}

// 2) every emoji literal written anywhere in the source
function walk(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === 'data') continue;
      walk(p);
    } else if (/\.(js|mjs|css|html)$/.test(ent.name)) {
      const txt = readFileSync(p, 'utf8');
      for (const m of txt.matchAll(EMOJI_RE)) names.add(emojiFile(m[0]));
    }
  }
}
walk(join(APP, 'src'));
walk(join(APP, 'index.html').replace(/index\.html$/, '')); // picks up index.html via src? no-op guard
try {
  const idx = readFileSync(join(APP, 'index.html'), 'utf8');
  for (const m of idx.matchAll(EMOJI_RE)) names.add(emojiFile(m[0]));
} catch {}

mkdirSync(OUT, { recursive: true });
// clean stale
for (const f of existsSync(OUT) ? readdirSync(OUT) : []) rmSync(join(OUT, f));

let copied = 0;
const missing = [];
for (const name of names) {
  if (!name) continue;
  const src = join(TWEMOJI, name + '.svg');
  if (existsSync(src)) {
    writeFileSync(join(OUT, name + '.svg'), readFileSync(src));
    copied++;
  } else {
    missing.push(name);
  }
}
console.log(`copy-emoji: ${copied} svg copied to public/emoji (${names.size} referenced)`);
if (missing.length) console.warn(`copy-emoji: ${missing.length} missing in Twemoji:`, missing.slice(0, 30));
