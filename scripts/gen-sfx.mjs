// Self-synthesized sound effects (royalty-free by construction: pure maths, no samples).
// Run:  node scripts/gen-sfx.mjs   -> public/sfx/<name>.mp3  (needs ffmpeg)
// Style: soft marimba / wood / bell tones, no harsh square-wave buzzers, peak-normalised so every
// effect sits at a similar loudness; the in-game "音效音量" slider scales them.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SR = 32000;
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sfx');
const TMP = fs.mkdtempSync('/tmp/sfx-');
fs.mkdirSync(OUT, { recursive: true });

let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1; // deterministic noise

const mk = (sec) => new Float32Array(Math.ceil(sec * SR));
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

/** additive tone with exponential decay. partials: [[ratio, amp], ...]. slide: end freq (exponential glide). */
function tone(buf, t, dur, f, { vol = 0.5, partials = [[1, 1]], attack = 0.004, decay = 6, slide = 0, vib = 0, tail = 0 } = {}) {
  const n = Math.floor(dur * SR), s0 = Math.floor(t * SR);
  let ph = partials.map(() => 0);
  for (let i = 0; i < n && s0 + i < buf.length; i++) {
    const x = i / SR;
    const fr = slide ? f * Math.pow(slide / f, x / dur) : f;
    const f2 = vib ? fr * (1 + vib * Math.sin(2 * Math.PI * 5.5 * x)) : fr;
    let env = Math.min(1, x / attack) * Math.exp(-decay * x);
    if (tail && x > dur - tail) env *= (dur - x) / tail; // fade-out to avoid a click on long notes
    let v = 0;
    partials.forEach(([r, a], k) => { ph[k] += (2 * Math.PI * f2 * r) / SR; v += a * Math.sin(ph[k]); });
    buf[s0 + i] += v * env * vol;
  }
}
/** one-pole filtered noise burst. type: lp | hp | bp (bp = hp-of-lp). */
function noise(buf, t, dur, { vol = 0.4, lp = 0, hp = 0, decay = 20, attack = 0.002 } = {}) {
  const n = Math.floor(dur * SR), s0 = Math.floor(t * SR);
  let a = lp ? 1 - Math.exp((-2 * Math.PI * lp) / SR) : 1, b = hp ? 1 - Math.exp((-2 * Math.PI * hp) / SR) : 0;
  let yl = 0, yh = 0;
  for (let i = 0; i < n && s0 + i < buf.length; i++) {
    const x = i / SR;
    let v = rnd();
    yl += a * (v - yl); v = yl;
    if (hp) { yh += b * (v - yh); v -= yh; }
    buf[s0 + i] += v * vol * Math.min(1, x / attack) * Math.exp(-decay * x);
  }
}
/** swept band noise (whoosh) */
function sweep(buf, t, dur, f0, f1, vol = 0.4) {
  const n = Math.floor(dur * SR), s0 = Math.floor(t * SR);
  let lo = 0, lo2 = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n, f = f0 * Math.pow(f1 / f0, x), a = 1 - Math.exp((-2 * Math.PI * f) / SR);
    lo += a * (rnd() - lo); lo2 += a * (lo - lo2);
    const bp = lo - lo2;
    buf[s0 + i] += bp * vol * 6 * Math.sin(Math.PI * x);
  }
}

const MARIMBA = [[1, 1], [4, 0.28], [10, 0.07]];
const BELL = [[1, 1], [2.76, 0.45], [5.4, 0.2], [8.9, 0.08]];
const SOFT = [[1, 1], [2, 0.18], [3, 0.06]];
const marimba = (b, t, midiNote, vol = 0.5, decay = 9) => tone(b, t, 0.5, midi(midiNote), { vol, partials: MARIMBA, decay });

const SOUNDS = {
  tap() { const b = mk(0.12); tone(b, 0, 0.1, 880, { vol: 0.55, partials: [[1, 1], [2.4, 0.3]], decay: 55 }); noise(b, 0, 0.012, { vol: 0.15, hp: 2000, decay: 200 }); return b; },
  correct() { const b = mk(0.7); marimba(b, 0, 79, 0.5, 8); marimba(b, 0.09, 84, 0.5, 7); tone(b, 0.09, 0.5, midi(96), { vol: 0.06, decay: 8 }); return b; },
  wrong() { const b = mk(0.5); tone(b, 0, 0.3, midi(60), { vol: 0.5, partials: SOFT, decay: 7, slide: midi(57) }); tone(b, 0.13, 0.35, midi(55), { vol: 0.5, partials: SOFT, decay: 7, slide: midi(52) }); return b; },
  buzz() { const b = mk(0.35); tone(b, 0, 0.3, midi(72), { vol: 0.35, partials: SOFT, decay: 8, slide: midi(79) }); tone(b, 0, 0.3, midi(84), { vol: 0.18, decay: 8 }); noise(b, 0, 0.03, { vol: 0.2, hp: 1500, decay: 90 }); return b; },
  flip() { const b = mk(0.22); sweep(b, 0, 0.14, 1500, 6000, 0.45); tone(b, 0.1, 0.1, 1200, { vol: 0.25, decay: 40, partials: [[1, 1], [2.4, 0.3]] }); return b; },
  match() { const b = mk(0.9); [72, 76, 79, 84].forEach((n, i) => marimba(b, i * 0.075, n, 0.45, 7)); tone(b, 0.3, 0.5, midi(96), { vol: 0.05, decay: 6 }); return b; },
  whack() { const b = mk(0.3); tone(b, 0, 0.2, 220, { vol: 0.7, decay: 18, slide: 70 }); noise(b, 0, 0.06, { vol: 0.5, lp: 3000, decay: 50 }); tone(b, 0, 0.05, 1500, { vol: 0.2, decay: 80 }); return b; },
  pop() { const b = mk(0.2); tone(b, 0, 0.12, 400, { vol: 0.6, decay: 25, slide: 1000 }); return b; },
  balloon() { const b = mk(0.35); noise(b, 0, 0.18, { vol: 0.8, hp: 700, lp: 6000, decay: 22 }); tone(b, 0, 0.12, 180, { vol: 0.5, decay: 25, slide: 70 }); return b; },
  tick() { const b = mk(0.1); tone(b, 0, 0.06, 1900, { vol: 0.5, partials: [[1, 1], [2.3, 0.35]], decay: 90 }); return b; },
  tock() { const b = mk(0.1); tone(b, 0, 0.06, 1250, { vol: 0.5, partials: [[1, 1], [2.3, 0.35]], decay: 90 }); return b; },
  beep() { const b = mk(0.4); tone(b, 0, 0.3, 880, { vol: 0.55, partials: SOFT, decay: 9, attack: 0.008 }); return b; },
  go() { const b = mk(0.8); tone(b, 0, 0.7, 1318, { vol: 0.5, partials: [[1, 1], [2, 0.3], [3, 0.1]], decay: 4.5, attack: 0.008 }); tone(b, 0, 0.7, 659, { vol: 0.25, decay: 4.5 }); return b; },
  boom() {
    const b = mk(2.0);
    tone(b, 0, 1.2, 150, { vol: 0.95, decay: 3.2, slide: 32, partials: [[1, 1], [2, 0.25]] });
    noise(b, 0, 1.9, { vol: 1.0, lp: 520, decay: 2.6 });
    noise(b, 0, 0.35, { vol: 0.9, lp: 4500, decay: 12 });
    noise(b, 0, 0.02, { vol: 0.9, hp: 800, decay: 120 });
    noise(b, 0.07, 1.2, { vol: 0.35, lp: 1500, decay: 4, attack: 0.05 }); // rumble tail
    return b;
  },
  whoosh() { const b = mk(0.5); sweep(b, 0, 0.45, 400, 3500, 0.7); return b; },
  pull() { const b = mk(0.3); tone(b, 0, 0.2, 200, { vol: 0.6, partials: SOFT, decay: 12, slide: 330 }); noise(b, 0, 0.1, { vol: 0.25, lp: 900, decay: 25 }); return b; },
  stamp() { const b = mk(0.3); noise(b, 0, 0.1, { vol: 0.7, lp: 1600, decay: 35 }); tone(b, 0, 0.18, 160, { vol: 0.6, decay: 22, slide: 80 }); return b; },
  bingo() { const b = mk(1.3); [72, 76, 79, 76, 79, 84].forEach((n, i) => tone(b, i * 0.09, 0.6, midi(n), { vol: 0.4, partials: BELL, decay: 5 })); return b; },
  win() { // short happy fanfare: rising arpeggio then a sustained, shimmering C-major chord
    const b = mk(2.6);
    [60, 64, 67, 72].forEach((n, i) => tone(b, i * 0.13, 0.45, midi(n), { vol: 0.38, partials: [[1, 1], [2, 0.4], [3, 0.2], [4, 0.1]], decay: 5, attack: 0.012 }));
    [72, 76, 79, 84].forEach((n) => tone(b, 0.55, 1.9, midi(n), { vol: 0.2, partials: [[1, 1], [2, 0.3], [3, 0.12]], decay: 1.7, attack: 0.02, vib: 0.004, tail: 0.3 }));
    [96, 100, 103, 108].forEach((n, i) => tone(b, 0.6 + i * 0.09, 0.7, midi(n), { vol: 0.07, decay: 4 }));
    return b;
  },
  step() { const b = mk(0.3); marimba(b, 0, 72, 0.5, 14); marimba(b, 0.07, 79, 0.5, 12); return b; },
  levelup() { const b = mk(0.9); [67, 72, 76, 79, 84].forEach((n, i) => marimba(b, i * 0.08, n, 0.45, 7)); return b; },
  drum() { const b = mk(0.35); tone(b, 0, 0.3, 190, { vol: 0.8, decay: 14, slide: 85 }); noise(b, 0, 0.03, { vol: 0.35, hp: 1800, decay: 90 }); return b; },
  ding() { const b = mk(1.4); tone(b, 0, 1.3, 1318, { vol: 0.5, partials: BELL, decay: 3.2 }); return b; },
  point() { const b = mk(0.8); tone(b, 0, 0.12, 988, { vol: 0.45, partials: [[1, 1], [2, 0.3]], decay: 18 }); tone(b, 0.07, 0.6, 1319, { vol: 0.5, partials: BELL, decay: 6 }); return b; },
  fuse() { const b = mk(0.14); tone(b, 0, 0.08, 620, { vol: 0.5, partials: [[1, 1], [2.1, 0.4]], decay: 70 }); noise(b, 0, 0.05, { vol: 0.28, hp: 2500, lp: 7000, decay: 80 }); return b; },
};

let total = 0;
for (const [name, fn] of Object.entries(SOUNDS)) {
  seed = 12345;
  const buf = fn();
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const g = (name === 'boom' ? 0.92 : name === 'win' ? 0.8 : 0.75) / (peak || 1);
  const pcm = Buffer.alloc(buf.length * 2);
  // gentle 4 ms fade-in / 8 ms fade-out so nothing clicks
  const fi = Math.floor(0.002 * SR), fo = Math.floor(0.012 * SR);
  for (let i = 0; i < buf.length; i++) {
    let v = buf[i] * g;
    if (i < fi) v *= i / fi;
    if (i > buf.length - fo) v *= (buf.length - i) / fo;
    pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767))), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  const wav = path.join(TMP, name + '.wav');
  fs.writeFileSync(wav, Buffer.concat([h, pcm]));
  const out = path.join(OUT, name + '.mp3');
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-ac', '1', '-ar', String(SR), '-codec:a', 'libmp3lame', '-b:a', '56k', out]);
  if (r.status !== 0) { console.error('ffmpeg failed', name, String(r.stderr)); process.exit(1); }
  total += fs.statSync(out).size;
  console.log(name.padEnd(8), (buf.length / SR).toFixed(2) + 's', fs.statSync(out).size + 'B');
}
console.log('total', total, 'bytes,', Object.keys(SOUNDS).length, 'sounds');
fs.rmSync(TMP, { recursive: true, force: true });
