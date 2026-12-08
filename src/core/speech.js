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
/**
 * Speak a word object ({en, id, a, ...}) or a plain string.
 * @returns {Promise<boolean>} whether any audio could be played
 */
export async function speak(word, { kind = 'word', speed } = {}) {
  stopSpeech();
  const text = typeof word === 'string' ? word : kind === 'sentence' ? word.s : word.en;
  if (!text) return false;
  if (typeof word === 'object' && settings().preferRecorded) {
    const ok = await playRecorded(audioUrl(word, kind, speed), speed);
    if (ok) return true;
  }
  const ok = await speakTTS(text, speed);
  if (!ok && typeof word === 'object') {
    const ok2 = await playRecorded(audioUrl(word, kind, speed), speed);
    if (ok2) return true;
  }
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
            const res = await fetch(abs);
            if (res.ok) await cache.put(abs, res);
          }
        } catch (e) {
          /* offline or missing — try again next time */
        }
        done++;
        if (onProgress && (done % 20 === 0 || done === urls.length)) onProgress(done, urls.length);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    prefetching = null;
    return done;
  })();
  return prefetching;
}
