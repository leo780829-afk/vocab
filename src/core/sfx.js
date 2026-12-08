// Synthesized sound effects (Web Audio API) — no audio files needed, works offline.
import { settings } from './store.js';

let ctx = null;
let master = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  master.gain.value = settings().sfxVolume;
  return ctx;
}

// Browsers only allow audio after a user gesture.
export function unlockAudio() {
  const c = ac();
  if (!c) return;
  const b = c.createBuffer(1, 1, 22050);
  const s = c.createBufferSource();
  s.buffer = b;
  s.connect(master);
  s.start(0);
}

function tone(freq, start, dur, { type = 'sine', vol = 0.3, slide = 0, attack = 0.005 } = {}) {
  const c = ctx;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(master);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(start, dur, { vol = 0.4, filter = 1200, q = 0.7, decay = true } = {}) {
  const c = ctx;
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (decay ? Math.pow(1 - i / len, 2) : 1);
  const s = c.createBufferSource();
  s.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = filter;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = vol;
  s.connect(f);
  f.connect(g);
  g.connect(master);
  s.start(start);
}

const SOUNDS = {
  tap(t) {
    tone(660, t, 0.06, { type: 'triangle', vol: 0.15 });
  },
  correct(t) {
    tone(784, t, 0.12, { type: 'triangle', vol: 0.3 });
    tone(1047, t + 0.1, 0.25, { type: 'triangle', vol: 0.3 });
    tone(1568, t + 0.1, 0.25, { type: 'sine', vol: 0.08 });
  },
  wrong(t) {
    tone(220, t, 0.18, { type: 'sawtooth', vol: 0.12, slide: -60 });
    tone(165, t + 0.16, 0.28, { type: 'sawtooth', vol: 0.12, slide: -50 });
  },
  buzz(t) {
    tone(440, t, 0.35, { type: 'square', vol: 0.12 });
    tone(554, t, 0.35, { type: 'square', vol: 0.08 });
  },
  flip(t) {
    noise(t, 0.08, { vol: 0.25, filter: 3000 });
    tone(500, t, 0.08, { type: 'sine', vol: 0.08, slide: 300 });
  },
  match(t) {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.07, 0.18, { type: 'triangle', vol: 0.22 }));
  },
  whack(t) {
    noise(t, 0.12, { vol: 0.6, filter: 900 });
    tone(180, t, 0.15, { type: 'sine', vol: 0.4, slide: -100 });
  },
  pop(t) {
    tone(300, t, 0.1, { type: 'sine', vol: 0.25, slide: 500 });
  },
  balloon(t) {
    noise(t, 0.15, { vol: 0.5, filter: 5000 });
  },
  tick(t) {
    tone(1500, t, 0.03, { type: 'square', vol: 0.06 });
  },
  tock(t) {
    tone(1000, t, 0.03, { type: 'square', vol: 0.06 });
  },
  beep(t) {
    tone(880, t, 0.15, { type: 'sine', vol: 0.25 });
  },
  go(t) {
    tone(1320, t, 0.4, { type: 'sine', vol: 0.3 });
  },
  boom(t) {
    noise(t, 1.6, { vol: 1, filter: 400, q: 1 });
    noise(t, 0.4, { vol: 0.6, filter: 2500 });
    tone(90, t, 1.0, { type: 'sine', vol: 0.6, slide: -60 });
  },
  whoosh(t) {
    const c = ctx;
    const len = Math.floor(c.sampleRate * 0.45);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len);
    const s = c.createBufferSource();
    s.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.5;
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + 0.4);
    const g = c.createGain();
    g.gain.value = 0.5;
    s.connect(f);
    f.connect(g);
    g.connect(master);
    s.start(t);
  },
  pull(t) {
    tone(200, t, 0.18, { type: 'triangle', vol: 0.3, slide: 120 });
    noise(t, 0.12, { vol: 0.2, filter: 800 });
  },
  stamp(t) {
    noise(t, 0.08, { vol: 0.5, filter: 1500 });
    tone(250, t, 0.1, { type: 'square', vol: 0.12, slide: -80 });
  },
  bingo(t) {
    [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.1, 0.2, { type: 'square', vol: 0.12 }));
  },
  win(t) {
    const notes = [523, 523, 523, 659, 784, 659, 784, 1047];
    const times = [0, 0.12, 0.24, 0.36, 0.6, 0.8, 0.92, 1.1];
    notes.forEach((f, i) => {
      tone(f, t + times[i], 0.22, { type: 'triangle', vol: 0.28 });
      tone(f / 2, t + times[i], 0.22, { type: 'sine', vol: 0.1 });
    });
    tone(1047, t + 1.1, 0.8, { type: 'triangle', vol: 0.25 });
  },
  step(t) {
    tone(520, t, 0.08, { type: 'triangle', vol: 0.2 });
    tone(780, t + 0.08, 0.1, { type: 'triangle', vol: 0.2 });
  },
  levelup(t) {
    [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.09, 0.25, { type: 'triangle', vol: 0.25 }));
  },
  drum(t) {
    noise(t, 0.05, { vol: 0.35, filter: 1800 });
  },
  ding(t) {
    tone(1318, t, 0.6, { type: 'sine', vol: 0.25 });
    tone(2637, t, 0.3, { type: 'sine', vol: 0.05 });
  },
};

export function sfx(name) {
  if (settings().muted) return;
  const c = ac();
  if (!c || !SOUNDS[name]) return;
  try {
    SOUNDS[name](c.currentTime + 0.01);
  } catch (e) {
    /* ignore audio glitches */
  }
}
