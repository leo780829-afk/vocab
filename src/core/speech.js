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

export const hasSpeechSynthesis = () => typeof window !== 'undefined' && !!window.speechSynthesis;

/* ---------- is listening usable right now? ----------
 * Listening questions (a play button and nothing else) only make sense while sound is on AND the device can really
 * play a pronunciation. Games ask audioUsable() before every question; an open listening question is converted in
 * place (see renderPrompt) when this turns false - the teacher mutes, or playback is found to be broken. */
let audioFailedAt = 0;
let refusedPlay = false; // the last play() was refused for lack of a user gesture (iOS): the device is fine, do not call it broken
const AUDIO_RETRY_MS = 60000;
export function audioUsable() {
  if (settings().muted) return false;
  return !(audioFailedAt && Date.now() - audioFailedAt < AUDIO_RETRY_MS);
}
function setAudioFailed(failed) {
  const was = audioFailedAt > 0;
  audioFailedAt = failed ? Date.now() : 0;
  if (was !== failed && typeof document !== 'undefined') document.dispatchEvent(new CustomEvent('audio-availability-changed'));
}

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
  if (finishCurrent) finishCurrent(false); // cut off: resolves the pending reading as 'not played' (never blacklists the file)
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

/* One persistent <audio> element for all recorded speech. iOS Safari only lets an element play() outside a tap if
 * that very element was started by a real user activation earlier; a fresh new Audio() per word (the old code)
 * can be refused (NotAllowedError) when the play comes from a timer ~250 ms after the tap, and the question
 * then stays silent. So we unlock this one element on the first touchend/click (unlockSpeechAudio, called from
 * sfx.unlockAudio) and just swap its src afterwards. */
const SILENT = (() => {
  const n = 800;
  const b = new Uint8Array(44 + n);
  const dv = new DataView(b.buffer);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true);
  dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true);
  b.fill(128, 44);
  let s = '';
  b.forEach((v) => (s += String.fromCharCode(v)));
  return 'data:audio/wav;base64,' + btoa(s);
})();
let speechEl = null;
let speechUnlocked = false;
let speechBusy = false;
let finishCurrent = null;
function getSpeechEl() {
  if (!speechEl) {
    speechEl = new Audio();
    speechEl.preload = 'auto';
    speechEl.setAttribute('playsinline', '');
  }
  return speechEl;
}
export function unlockSpeechAudio() {
  if (speechUnlocked || speechBusy) return;
  const a = getSpeechEl();
  try {
    a.src = SILENT;
    const p = a.play();
    if (p && p.then) p.then(() => { speechUnlocked = true; if (!speechBusy) a.pause(); }).catch(() => {});
    else speechUnlocked = true;
  } catch (e) {
    /* ignore */
  }
}

function playRecorded(url, speed) {
  return new Promise((resolve) => {
    if (!url || failedUrls.has(url)) return resolve(false);
    const a = getSpeechEl();
    speechBusy = true;
    let settled = false;
    let timer = 0;
    const done = (ok, hard = false) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      a.onended = a.onerror = null;
      if (finishCurrent === done) finishCurrent = null;
      speechBusy = false;
      if (!ok && hard) failedUrls.add(url); // only a real media error blacklists a file; a refused play() is retried next time
      resolve(ok);
    };
    finishCurrent?.(false); // a previous reading that was cut off is over
    finishCurrent = done;
    a.onended = () => done(true);
    a.onerror = () => done(false, true);
    currentAudio = a;
    a.preservesPitch = true;
    a.mozPreservesPitch = true;
    a.webkitPreservesPitch = true;
    a.src = url; // slow versions are genuinely slow readings, not sped-down audio
    a.playbackRate = 1;
    a.volume = settings().speechVolume;
    let tries = 0;
    const start = () => {
      const p = a.play();
      if (p && p.catch) {
        p.catch((e) => {
          if (e && e.name === 'NotAllowedError') refusedPlay = true;
          if (settled) return;
          if (tries++ < 2 && e && e.name !== 'AbortError') setTimeout(start, 250);
          else done(false);
        });
      }
    };
    start();
    timer = setTimeout(() => done(true), 12000);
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
  if (settings().muted) {
    document.dispatchEvent(new CustomEvent('speech-muted'));
    return false;
  }
  const my = token;
  const text = typeof word === 'string' ? word : kind === 'sentence' ? word.s : word.en;
  if (!text) return false;
  refusedPlay = false;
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
  if (ok) setAudioFailed(false);
  else if (!refusedPlay) setAudioFailed(true); // really cannot play (no usable recording and no voice): stop asking listening questions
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

/**
 * Offline audio pack. Every file is fetched, checked (HTTP 200 and not an HTML error/fallback page), written to the
 * 'vocab-audio' Cache API store and then read back from it - only files that really are in the cache count as done.
 * Resolves with an honest report; it never claims success it did not verify:
 *   { total, ok, alreadyCached, downloaded, failed: [url...], complete }
 * onProgress({ processed, total, ok, failed }) is called while it runs. A second caller joins the run in progress.
 */
let prefetching = null; // { promise, listeners }
export const isPrefetching = () => !!prefetching;
export const audioUrlsFor = (words) => [...new Set(words.flatMap(allAudioUrls))];

async function fetchIntoCache(cache, abs) {
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), 20000); // a dead connection must not hang the whole download
    try {
      res = await fetch(abs, ctl ? { signal: ctl.signal } : undefined);
    } catch (e) {
      return 'net'; // network error / timeout: counted as failed, the teacher can retry
    } finally {
      clearTimeout(timer);
    }
    if (res.ok) {
      if (/text\/html/i.test(res.headers.get('content-type') || '')) return false; // a host's "not found" fallback page is not audio
      if (res.headers.get('content-length') === '0') return false;
      await cache.put(abs, res);
      return !!(await cache.match(abs)); // verify it is really stored
    }
    if (res.status !== 429 && res.status !== 503) return false;
    // host rate limit (e.g. GitHub Pages burst): back off and retry
    await new Promise((r) => setTimeout(r, 1500 * (attempt + 1) + Math.random() * 1000));
  }
  return false;
}

export function prefetchAudio(words, onProgress) {
  if (prefetching) {
    if (onProgress) prefetching.listeners.add(onProgress);
    return prefetching.promise;
  }
  const urls = audioUrlsFor(words);
  const total = urls.length;
  const listeners = new Set(onProgress ? [onProgress] : []);
  const failed = [];
  let alreadyCached = 0;
  let downloaded = 0;
  let processed = 0;
  let streak = 0; // failures in a row, with nothing ever stored in this run: the connection is down, stop early
  let i = 0;
  const emit = () => {
    const p = { processed, total, ok: alreadyCached + downloaded, failed: failed.length };
    listeners.forEach((f) => { try { f(p); } catch (e) { /* a broken listener must not stop the download */ } });
  };
  const promise = (async () => {
    let cache = null;
    try {
      cache = await caches.open('vocab-audio');
    } catch (e) {
      console.warn('離線發音：無法開啟快取', e);
    }
    const worker = async () => {
      while (i < urls.length) {
        const url = urls[i++];
        const abs = new URL(url, location.href).href;
        try {
          if (!cache) throw new Error('no cache');
          if (await cache.match(abs)) { alreadyCached++; streak = 0; }
          else {
            const got = await fetchIntoCache(cache, abs);
            if (got === true) { downloaded++; streak = 0; }
            else { failed.push(url); streak = got === 'net' ? streak + 1 : 0; }
          }
        } catch (e) {
          failed.push(url); // offline, blocked, or the cache refused it: counted as failed, never as done
          streak++;
        }
        if (streak >= 12 && alreadyCached + downloaded === 0) {
          // 12 connection errors in a row and nothing ever stored: the network is down, the rest would fail too. Report them as not downloaded.
          while (i < urls.length) { failed.push(urls[i++]); processed++; }
        }
        processed++;
        if (processed % 20 === 0 || processed === total) emit();
      }
    };
    emit();
    await Promise.all(Array.from({ length: 4 }, worker));
    const ok = alreadyCached + downloaded;
    return { total, ok, alreadyCached, downloaded, failed, complete: total > 0 && failed.length === 0 && ok === total };
  })().finally(() => {
    prefetching = null;
  });
  prefetching = { promise, listeners };
  return promise;
}
