import { h } from './dom.js';
import { CHARACTERS, characterForTeam } from './characters.js';
import { uiArtForEmoji } from './art.js';
const availableArt = new Set(Object.keys(import.meta.glob('/public/art/**/*.png')).map(path => path.replace('/public/', '')));
// Full-body character sprites (webp) are only looked up through spriteFor(); emoji/portrait resolution above is png-only.
const availableSprites = new Set(Object.keys(import.meta.glob('/public/art/characters/*.webp')).map(path => path.replace('/public/', '')));

/** Path of a team's full-body sprite for a pose ('idle' | 'run' | 'cheer'), or null (custom emoji teams). */
export function spriteFor(team, pose) {
  const path = characterForTeam(team)?.art?.[pose];
  return path && availableSprites.has(path) ? path : null;
}

// Twemoji file name for an emoji: lowercase hex code points joined by "-",
// dropping FE0F unless the sequence contains a ZWJ (Twemoji's own convention).
export function emojiFile(ch) {
  if (!ch) return '';
  const cps = Array.from(ch).map((c) => c.codePointAt(0));
  const hasZwj = cps.includes(0x200d);
  return cps
    .filter((cp) => hasZwj || cp !== 0xfe0f)
    .map((cp) => cp.toString(16))
    .join('-');
}

/** <img> for an emoji (bundled Twemoji SVG) with text-emoji fallback. */
export function emo(ch, cls = '', file) {
  if (file && String(file).startsWith('art:')) {
    // Original word illustration (public/art/words/<id>.webp); falls back to text.
    const img = h('img', { class: `emo word-art ${cls}`, src: `art/words/${String(file).slice(4)}.webp`, alt: ch || '', draggable: 'false', loading: 'lazy' });
    img.addEventListener('error', () => img.replaceWith(ch ? emo(ch, cls) : h('span', { class: `emo emo-text ${cls}` }, '')), { once: true });
    return img;
  }
  if (ch === '⛶') return h('span', { class: `emo emo-text ${cls}` }, ch);
  const character = !file && CHARACTERS.find(c => c.emoji === ch);
  const art = !file && (character ? character.art.portrait : uiArtForEmoji(ch)?.path);
  if (art && availableArt.has(art)) {
    const img = h('img', { class: `emo ${cls}`, src: art, alt: ch || '', draggable: 'false', loading: 'lazy' });
    img.addEventListener('error', () => img.replaceWith(emo(ch, cls, emojiFile(ch))), { once: true });
    return img;
  }
  const f = file || emojiFile(ch);
  const img = h('img', { class: `emo ${cls}`, src: `emoji/${f}.svg`, alt: ch || '', draggable: 'false', loading: 'lazy' });
  img.addEventListener(
    'error',
    () => {
      const alt = String(f).includes('fe0f') ? f.replace(/-fe0f/g, '') : null;
      if (alt && !img.dataset.retried) {
        img.dataset.retried = '1';
        img.src = `emoji/${alt}.svg`;
        return;
      }
      img.replaceWith(h('span', { class: `emo emo-text ${cls}` }, ch || ''));
    },
    { once: false },
  );
  return img;
}

// Sign cards: the fawn holds a sign with the Chinese meaning. When the Chinese meaning
// itself is being asked (or has to be recalled), pass { blankSign: true } to show the blank sign.
export function wordPic(w, cls = '', opts = {}) {
  if (!w) return null;
  if (opts.blankSign && w.sign) return emo(w.e, cls, `art:../signs/${w.sign}`);
  if (!w.img) return null;
  return emo(w.e, cls, w.img);
}
