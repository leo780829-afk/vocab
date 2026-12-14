import WORDS from '../data/words.json';
import { THEME_BY_KEY } from '../data/themes.js';
import { getState, activeClass, wrongWordIds } from './store.js';
import { shuffle, sample, pick } from './dom.js';
import { emojiFile } from './emoji.js';
import { audioUsable } from './speech.js';

export const BANK = WORDS;
export const BANK_BY_ID = new Map(BANK.map((w) => [w.id, w]));
const BANK_BY_EN = new Map();
for (const w of BANK) {
  const k = w.en.toLowerCase();
  if (!BANK_BY_EN.has(k)) BANK_BY_EN.set(k, w);
  for (const a of w.alt || []) if (!BANK_BY_EN.has(a.toLowerCase())) BANK_BY_EN.set(a.toLowerCase(), w);
}

export const findBankWord = (en) => BANK_BY_EN.get(String(en).trim().toLowerCase()) || null;

export function emojiSrc(file) {
  return `emoji/${file}.svg`;
}

/* ---------------- question types ---------------- */
const lettersOnly = (w) => /^[a-z][a-z' -]*[a-z]$/i.test(w.en);
export const canBlank = (w) => !!w.s && new RegExp(`(^|[^A-Za-z])${escapeRe(w.en)}([^A-Za-z]|$)`, 'i').test(w.s);

export const QTYPES = {
  'pic-en': { name: '看圖選英文', short: '看圖', audio: false, needs: (w) => !!w.img },
  'en-pic': { name: '看英文選圖', short: '讀字', audio: false, needs: (w) => !!w.img },
  'listen-pic': { name: '聽音選圖', short: '聽圖', audio: true, needs: (w) => !!w.img },
  'listen-en': { name: '聽音選英文', short: '聽字', audio: true, needs: () => true },
  'en-zh': { name: '英文選中文', short: '英→中', audio: false, needs: () => true },
  'spell-choice': { name: '選出正確拼字', short: '拼字', audio: false, needs: (w) => /^[a-z]{3,}$/i.test(w.en) },
  'zh-en': { name: '中文選英文', short: '中→英', audio: false, needs: () => true },
  sentence: { name: '句子填空', short: '填空', audio: false, needs: canBlank },
  'scene-cloze': { name: '看圖填空', short: '圖填空', audio: false, needs: (w) => !!w.simg && canBlank(w) },
};
const PIC_TYPES = ['pic-en', 'en-pic', 'listen-pic'];

/**
 * A silent stand-in for a listening question (sound muted, or the device cannot play audio). It must keep the SAME
 * answer options, so an open question can be converted in place: listen-pic (pick the picture) -> en-pic (read the word,
 * pick the picture); listen-en (pick the word) -> zh-en (read the Chinese, pick the word), or a picture when a custom
 * word has no Chinese. Returns null only if nothing silent fits (then the caller falls back to a text question).
 */
export function silentSubstitute(word, type) {
  const prefs = type === 'listen-pic' ? ['en-pic'] : type === 'listen-en' ? [word.zh ? 'zh-en' : null, 'pic-en', 'sentence', 'spell-choice'] : [];
  return prefs.find((t) => t && QTYPES[t] && QTYPES[t].needs(word)) || null;
}

export function defaultTypesForGrade(maxGrade) {
  const t = ['pic-en', 'en-pic', 'listen-pic', 'listen-en', 'en-zh'];
  if (maxGrade >= 3) t.push('spell-choice');
  if (maxGrade >= 5) t.push('zh-en', 'sentence');
  return t;
}

/** Recommended (enabled by default) subset — keeps lower grades picture/listening based. */
export function recommendedTypes(maxGrade) {
  if (maxGrade <= 2) return ['pic-en', 'en-pic', 'listen-pic', 'listen-en', 'scene-cloze'];
  if (maxGrade <= 4) return ['pic-en', 'listen-pic', 'listen-en', 'en-zh', 'spell-choice', 'scene-cloze'];
  return ['listen-en', 'en-zh', 'spell-choice', 'zh-en', 'sentence', 'scene-cloze'];
}

/* ---------------- pools ---------------- */
export function customListWords(list) {
  return list.words.map((cw, i) => {
    const b = findBankWord(cw.en);
    if (b)
      return {
        ...b,
        zh: cw.zh || b.zh,
        e: cw.emoji || b.e,
        img: cw.emoji ? emojiFile(cw.emoji) : b.img,
        custom: true,
      };
    const img = cw.emoji ? emojiFile(cw.emoji) : '';
    return {
      id: `c-${list.id}-${i}`,
      en: cw.en,
      zh: cw.zh || '',
      pos: cw.pos || '',
      g: 0,
      t: [],
      e: cw.emoji || '',
      img,
      custom: true,
    };
  });
}

export function themeOf(w) {
  return THEME_BY_KEY[w.t && w.t[0]];
}

/**
 * source: { type: 'bank', grades:[1..6], themes:[keys], extended:bool }
 *       | { type: 'custom', listId } | { type: 'wrong' }
 */
export function buildPool(source) {
  if (!source) return BANK.filter((w) => w.l === 'b');
  if (source.type === 'custom') {
    const list = getState().customLists.find((l) => l.id === source.listId);
    return list ? customListWords(list).filter((w) => w.en) : [];
  }
  if (source.type === 'wrong') {
    return wrongWordIds(activeClass())
      .map((id) => BANK_BY_ID.get(id) || findCustomWordById(id))
      .filter(Boolean);
  }
  const grades = source.grades && source.grades.length ? source.grades : [1, 2, 3, 4, 5, 6];
  const themes = source.themes || [];
  return BANK.filter((w) => {
    if (!grades.includes(w.g)) return false;
    if (!source.extended && w.l !== 'b') return false;
    if (themes.length) return w.t.some((t) => themes.includes(t));
    return !(w.t.length === 1 && w.t[0] === 'grammar');
  });
}

function findCustomWordById(id) {
  if (!id.startsWith('c-')) return null;
  for (const list of getState().customLists) {
    const ws = customListWords(list);
    const w = ws.find((x) => x.id === id);
    if (w) return w;
  }
  return null;
}

export function poolGradeRange(pool) {
  const gs = pool.map((w) => w.g).filter(Boolean);
  if (!gs.length) return [1, 6];
  return [Math.min(...gs), Math.max(...gs)];
}

/* ---------------- distractors ---------------- */
function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function distractorScore(w, c) {
  let s = Math.random() * 1.5;
  if (c.t && w.t && c.t[0] === w.t[0]) s += 3;
  else if (c.t && w.t && c.t.some((t) => w.t.includes(t))) s += 1.5;
  if (c.pos && w.pos && c.pos.split('/')[0] === w.pos.split('/')[0]) s += 1;
  if (w.g && c.g) s -= Math.abs(w.g - c.g) * 0.4;
  return s;
}

export function pickDistractors(word, n, pool, { needImg = false } = {}) {
  const seenEn = new Set([word.en.toLowerCase(), ...(word.alt || []).map((a) => a.toLowerCase())]);
  const seenZh = new Set([word.zh]);
  const seenImg = new Set([word.img]);
  const candidates = [];
  const consider = (c) => {
    if (!c || c.id === word.id) return;
    if (seenEn.has(c.en.toLowerCase())) return;
    if (needImg && (!c.img || seenImg.has(c.img))) return;
    candidates.push(c);
  };
  pool.forEach(consider);
  if (candidates.length < 12) {
    const g = word.g || 3;
    sample(
      BANK.filter((b) => Math.abs(b.g - g) <= 1 && !(b.t.length === 1 && b.t[0] === 'grammar')),
      200,
    ).forEach(consider);
  }
  candidates.sort((a, b) => distractorScore(word, b) - distractorScore(word, a));
  const out = [];
  for (const c of candidates) {
    if (out.length >= n) break;
    const en = c.en.toLowerCase();
    if (seenEn.has(en) || seenZh.has(c.zh) || (needImg && seenImg.has(c.img))) continue;
    seenEn.add(en);
    seenZh.add(c.zh);
    if (c.img) seenImg.add(c.img);
    out.push(c);
  }
  return out;
}

/* ---------------- misspellings ---------------- */
const VOWELS = 'aeiou';
const CONFUSE = [
  ['c', 'k'],
  ['s', 'c'],
  ['ee', 'ea'],
  ['i', 'e'],
  ['ph', 'f'],
  ['ck', 'k'],
  ['er', 'ar'],
  ['or', 'er'],
  ['ou', 'ow'],
  ['ai', 'ay'],
  ['b', 'd'],
  ['m', 'n'],
  ['tion', 'shun'],
];
export function misspellings(word, n = 3) {
  const w = word.toLowerCase();
  const out = new Set();
  const ops = [
    () => {
      const i = 1 + Math.floor(Math.random() * (w.length - 2));
      return w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
    },
    () => {
      const i = 1 + Math.floor(Math.random() * (w.length - 1));
      return w.slice(0, i) + w.slice(i + 1);
    },
    () => {
      const i = Math.floor(Math.random() * w.length);
      return w.slice(0, i + 1) + w[i] + w.slice(i + 1);
    },
    () => {
      const idx = [...w].map((c, i) => (VOWELS.includes(c) ? i : -1)).filter((i) => i >= 0);
      if (!idx.length) return w;
      const i = pick(idx);
      const nv = pick(VOWELS.replace(w[i], '').split(''));
      return w.slice(0, i) + nv + w.slice(i + 1);
    },
    () => {
      const pairs = shuffle(CONFUSE);
      for (const [a, b] of pairs) {
        if (w.includes(a)) return w.replace(a, b);
        if (w.includes(b)) return w.replace(b, a);
      }
      return w;
    },
  ];
  let guard = 0;
  while (out.size < n && guard++ < 200) {
    const m = pick(ops)();
    if (m && m !== w && m.length >= 2 && !BANK_BY_EN.has(m)) out.add(m);
  }
  const cap = word[0] === word[0].toUpperCase() && word[0] !== word[0].toLowerCase();
  return [...out].map((m) => (cap ? m[0].toUpperCase() + m.slice(1) : m));
}

/* ---------------- question generation ---------------- */
export function blankSentence(w) {
  if (!w.s) return '';
  return w.s.replace(new RegExp(`(^|[^A-Za-z])${escapeRe(w.en)}(?=[^A-Za-z]|$)`, 'i'), (m, pre) => `${pre}_____`);
}

export function makeQuestion(word, type, pool, nOptions = 4) {
  const q = { type, word, prompt: {}, options: [], correct: 0 };
  const needImg = type === 'listen-pic' || type === 'en-pic';
  let ds;
  if (type === 'spell-choice') {
    q.options = shuffle([word.en, ...misspellings(word.en, nOptions - 1)]).map((s) => ({ label: s, en: true, key: s }));
    q.correct = q.options.findIndex((o) => o.label === word.en);
    return q;
  }
  ds = pickDistractors(word, nOptions - 1, pool, { needImg });
  const all = shuffle([word, ...ds]);
  q.correct = all.indexOf(word);
  q.options = all.map((w) => {
    if (type === 'listen-pic' || type === 'en-pic') return { img: w.img, emoji: w.e, key: w.id, word: w };
    if (type === 'en-zh') return { label: w.zh, key: w.id, word: w };
    return { label: w.en, en: true, key: w.id, word: w };
  });
  return q;
}

/**
 * Endless question source cycling through the pool without repeats until exhausted.
 * opts: { types:[...], nOptions, allowAudio }
 */
export function questionSource(pool, opts = {}) {
  const chosen = (opts.types && opts.types.length ? opts.types : ['en-zh']).filter(
    (t) => QTYPES[t] && (opts.allowAudio !== false || !QTYPES[t].audio),
  );
  let queue = [];
  let last = null;
  return {
    next(forceWord) {
      if (!queue.length) {
        queue = shuffle(pool);
        if (queue.length > 1 && queue[queue.length - 1] === last) queue.unshift(queue.pop());
      }
      const word = forceWord || queue.pop();
      last = word;
      // Listening questions are only asked while sound is on and playable - checked for EVERY question, so muting
      // (or a broken speaker) takes effect from the next question on.
      const audioOk = opts.allowAudio !== false && audioUsable();
      const types = chosen.filter((t) => audioOk || !QTYPES[t].audio);
      const fallback = audioOk ? ['listen-en', 'en-zh'] : ['en-zh', 'zh-en'];
      let valid = types.filter((t) => QTYPES[t].needs(word));
      if (!valid.length && types.length < chosen.length) {
        // everything the teacher picked for this word was a listening type: ask the silent equivalent instead
        valid = [...new Set(chosen.filter((t) => QTYPES[t].audio).map((t) => silentSubstitute(word, t)).filter(Boolean))];
      }
      // Function words have no picture of their own; when picture questions are on, ask them as a scene + cloze instead.
      if (!valid.some((t) => PIC_TYPES.includes(t) || t === 'scene-cloze') && types.some((t) => PIC_TYPES.includes(t)) && QTYPES['scene-cloze'].needs(word)) valid.push('scene-cloze');
      if (!valid.length) valid = fallback.filter((t) => QTYPES[t].needs(word));
      return makeQuestion(word, pick(valid), pool, opts.nOptions || 4);
    },
  };
}

export function promptTitle(type) {
  return (
    {
      'pic-en': '這是什麼？',
      'en-pic': '哪一張圖？',
      'listen-pic': '聽一聽，選圖片',
      'listen-en': '聽一聽，選單字',
      'en-zh': '是什麼意思？',
      'spell-choice': '哪個拼字正確？',
      'zh-en': '英文怎麼說？',
      sentence: '填入正確的單字',
      'scene-cloze': '看圖，選出句子缺的字',
    }[type] || ''
  );
}
