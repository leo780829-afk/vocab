// Pronunciation: bundled recordings first (offline-reliable), then the Web Speech API (en-US),
// and if neither works the games still show the written word.
import { settings } from './store.js';

let voices = [];
let currentAudio = null;
const failedUrls = new Set();

function loadVoices() {
  if (!('speechSynthesis' in window)) return;
  voices = window.speechSynthesis.getVoices() || [];
}
if ('speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

export function englishVoices() {
  loadVoices();
  return voices.filter((v) => /^en[-_]/i.test(v.lang));
}

function bestVoice() {
  const list = englishVoices();
  const chosen = settings().voiceURI && list.find((v) => v.voiceURI === settings().voiceURI);
  if (chosen) return chosen;
  const us = list.filter((v) => /en[-_]US/i.test(v.lang));
  const prefs = [/Google US English/i, /Jenny|Aria|Ava|Samantha|Zira/i, /Natural/i, /Google/i];
  for (const re of prefs) {
    const v = us.find((x) => re.test(x.name));
    if (v) return v;
  }
  return us.find((v) => v.localService) || us[0] || list[0] || null;
}

export const hasSpeechSynthesis = () => 'speechSynthesis' in window;

function rate(speed) {
  const s = settings();
  return (speed || s.speechSpeed) === 'slow' ? s.rateSlow : s.rateNormal;
}

export function stopSpeech() {
  token++;
  setActive(false);
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  if (hasSpeechSynthesis()) window.speechSynthesis.cancel();
}

// Recordings: audio/w (word), audio/ws (word read slowly), audio/s (sentence), audio/ss (sentence read slowly).
const isSlow = (speed) => (speed || settings().speechSpeed) === 'slow';
export function audioUrl(word, kind = 'word', speed) {
  if (!word || !word.id) return null;
  const slow = isSlow(speed) ? 's' : '';
  if (kind === 'word' && word.a) return `audio/w${slow}/${word.id}.mp3`;
  if (kind === 'sentence' && word.as) return `audio/s${slow}/${word.id}.mp3`;
  return null;
}
const allAudioUrls = (word) => [
  word.a && `audio/w/${word.id}.mp3`, word.a && `audio/ws/${word.id}.mp3`,
  word.as && `audio/s/${word.id}.mp3`, word.as && `audio/ss/${word.id}.mp3`,
].filter(Boolean);

function playRecorded(url, speed) {
  return new Promise((resolve) => {
    if (!url || failedUrls.has(url)) return resolve(false);
    const a = new Audio(url);
    a.preservesPitch = true;
    a.mozPreservesPitch = true;
    a.webkitPreservesPitch = true;
    a.playbackRate = 1; // slow versions are genuinely slow readings, not sped-down audio
    a.volume = settings().speechVolume;
    currentAudio = a;
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      if (!ok) failedUrls.add(url);
      resolve(ok);
    };
    a.addEventListener('ended', () => done(true));
    a.addEventListener('error', () => done(false));
    a.play().catch(() => done(false));
    setTimeout(() => done(true), 8000);
  });
}

function speakTTS(text, speed) {
  return new Promise((resolve) => {
    if (!hasSpeechSynthesis()) return resolve(false);
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = bestVoice();
      if (v) u.voice = v;
      u.lang = (v && v.lang) || 'en-US';
      u.rate = rate(speed);
      u.volume = settings().speechVolume;
      let settled = false;
      const done = (ok) => {
        if (!settled) {
          settled = true;
          resolve(ok);
        }
      };
      u.onend = () => done(true);
      u.onerror = () => done(false);
      synth.speak(u);
      setTimeout(() => done(true), 1500 + text.length * 150);
    } catch (e) {
      resolve(false);
    }
  });
}

let warned = false;

/* ---------- slow-then-normal double reading (Leo t1050u) ----------
 * Every pronunciation plays the slow take, a short pause, then the normal take.
 * Recordings: audio/ws + audio/w (words), audio/ss + audio/s (sentences) are separate
 * natural-pitch takes from the TTS engine, so no playbackRate tricks are needed.
 * Timers: while a reading is in progress, registered game timers (see holdTimer) are paused,
 * so the longer audio does not eat into the answer time. */
export const DOUBLE_GAP_MS = 600;
let token = 0;
let active = false;
const holds = new Set(); // { pause, resume, speechPaused }
function setActive(on) {
  if (active === on) return;
  active = on;
  for (const h of holds) {
    if (on) {
      if (!h.isPaused()) { h.pause(); h.speechPaused = true; }
    } else if (h.speechPaused) {
      h.speechPaused = false;
      h.resume();
    }
  }
  if (typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('speech-active', { detail: { active: on } }));
}
export const isSpeechActive = () => active;
/**
 * Register a pausable timer: { pause(), resume(), isPaused() }.
 * isPaused() must report whether the timer is currently paused (e.g. by the teacher),
 * so a reading never resumes a timer the teacher paused.
 */
export function holdTimer(t) {
  const h = { ...t, speechPaused: false };
  holds.add(h);
  if (active && !h.isPaused()) { h.pause(); h.speechPaused = true; }
  return () => holds.delete(h);
}
const sleep = (ms, my) => new Promise((r) => setTimeout(() => r(my === token), ms));

function logPlay(kind, speed, source) {
  if (typeof window === 'undefined') return;
  (window.__speechLog ||= []).push({ t: Math.round(performance.now()), kind, speed, source });
}
async function playOne(word, text, kind, speed, my) {
  if (my !== token) return false;
  if (typeof word === 'object' && settings().preferRecorded) {
    const ok = await playRecorded(audioUrl(word, kind, speed), speed);
    if (ok) logPlay(kind, speed, 'recorded');
    if (my !== token) return false;
    if (ok) return true;
  }
  const ok = await speakTTS(text, speed);
  if (ok) logPlay(kind, speed, 'tts');
  if (my !== token) return false;
  if (!ok && typeof word === 'object') {
    const ok2 = await playRecorded(audioUrl(word, kind, speed), speed);
    if (my !== token) return false;
    if (ok2) return true;
  }
  return ok;
}

/**
 * Speak a word object ({en, id, a, ...}) or a plain string.
 * Plays slow, pauses ~0.6 s, then plays normal speed (unless { double: false }).
 * @returns {Promise<boolean>} whether any audio could be played
 */
export async function speak(word, { kind = 'word', speed, double = true } = {}) {
  stopSpeech();
  const my = token;
  const text = typeof word === 'string' ? word : kind === 'sentence' ? word.s : word.en;
  if (!text) return false;
  setActive(true);
  let ok = false;
  try {
    if (double && !speed) {
      const a = await playOne(word, text, kind, 'slow', my);
      if (my !== token) return a;
      await sleep(DOUBLE_GAP_MS, my);
      if (my !== token) return a;
      const b = await playOne(word, text, kind, 'normal', my);
      ok = a || b;
    } else {
      ok = await playOne(word, text, kind, speed, my);
    }
  } finally {
    if (my === token) setActive(false);
  }
  if (my !== token) return ok;
  if (!ok && !warned) {
    warned = true;
    document.dispatchEvent(new CustomEvent('speech-unavailable'));
  }
  return ok;
}

/* ---------- offline audio pack ---------- */
export const canCacheAudio = () => location.protocol.startsWith('http') && 'caches' in window && 'serviceWorker' in navigator;

export async function cachedAudioCount() {
  if (!('caches' in window)) return 0;
  try {
    const c = await caches.open('vocab-audio');
    return (await c.keys()).length;
  } catch (e) {
    return 0;
  }
}

let prefetching = null;
export function prefetchAudio(words, onProgress) {
  if (prefetching) return prefetching;
  const urls = [];
  for (const w of words) {
    urls.push(...allAudioUrls(w));
  }
  let done = 0;
  let i = 0;
  prefetching = (async () => {
    const cache = await caches.open('vocab-audio');
    const worker = async () => {
      while (i < urls.length) {
        const url = urls[i++];
        try {
          const abs = new URL(url, location.href).href;
          if (!(await cache.match(abs))) {
            for (let attempt = 0; attempt < 4; attempt++) {
              const res = await fetch(abs);
              if (res.ok) { await cache.put(abs, res); break; }
              if (res.status !== 429 && res.status !== 503) break;
              // host rate limit (e.g. GitHub Pages burst): back off and retry
              await new Promise((r) => setTimeout(r, 1500 * (attempt + 1) + Math.random() * 1000));
            }
          }
        } catch (e) {
          /* offline or missing — try again next time */
        }
        done++;
        if (onProgress && (done % 20 === 0 || done === urls.length)) onProgress(done, urls.length);
      }
    };
    await Promise.all(Array.from({ length: 3 }, worker));
    prefetching = null;
    return done;
  })();
  return prefetching;
}
