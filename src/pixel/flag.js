// 像素森林（原型）toggle. Stored in its own localStorage key so the main app state is untouched;
// with the flag off nothing in src/pixel is drawn or loaded and every screen behaves as before.
const KEY = 'tianrui-pixel-forest';

export function pixelOn() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setPixel(on) {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* private mode: toggle lasts for this page only */
  }
  document.documentElement.classList.toggle('pixel-forest', !!on);
  document.dispatchEvent(new CustomEvent('pixel-forest-changed', { detail: { on: !!on } }));
}

// `?pixel=1` turns the prototype on (and remembers it), `?pixel=0` turns it off.
export function initPixelFlag() {
  const q = new URLSearchParams(location.search).get('pixel');
  if (q === '1' || q === '0') setPixel(q === '1');
  document.documentElement.classList.toggle('pixel-forest', pixelOn());
}
