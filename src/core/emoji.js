import { h } from './dom.js';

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
  if (ch === '⛶') return h('span', { class: `emo emo-text ${cls}` }, ch);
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

export function wordPic(w, cls = '') {
  if (!w || !w.img) return null;
  return emo(w.e, cls, w.img);
}
