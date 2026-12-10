// Shared pixel-forest painting helpers. Everything is drawn into a 1x art-pixel buffer that is
// shown at an integer CSS scale with image-rendering: pixelated (crisp, no smoothing).

export const C = {
  sky: [[226, 240, 230], [238, 244, 226]],
  hill: [[150, 192, 124], [132, 178, 110]],
  bush: [[70, 120, 84], [92, 146, 92], [122, 170, 98]],
  grass: [[156, 196, 104], [142, 186, 98], [170, 206, 116]],
  grassDark: [118, 164, 90],
  path: [[226, 190, 136], [212, 174, 120], [238, 208, 158]],
  pathEdge: [184, 140, 100],
  pebble: [176, 144, 112],
  flowerW: [252, 246, 236],
  flowerP: [244, 170, 180],
  flowerY: [248, 204, 92],
  outline: [74, 44, 36],
};
const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

export function hash(x, y, s = 1) {
  let n = (x * 374761393 + y * 668265263 + s * 982451653) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

// Ordered 2-colour dither inside a rect — clusters, not noise.
export function ditherRect(g, x0, y0, w, h, a, b, density = 0.12, seed = 1) {
  g.fillStyle = css(a);
  g.fillRect(x0, y0, w, h);
  g.fillStyle = css(b);
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) if (hash(x >> 1, y, seed) < density && (x + y) % 2 === 0) g.fillRect(x, y, 1, 1);
}

export function px(g, x, y, c) {
  g.fillStyle = css(c);
  g.fillRect(Math.round(x), Math.round(y), 1, 1);
}

export function disc(g, cx, cy, r, c, squash = 1) {
  g.fillStyle = css(c);
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)) + 0.3);
    g.fillRect(Math.round(cx - half), Math.round(cy + y * squash), half * 2 + 1, 1);
  }
}

// Row of soft round bushes / far trees (top edge lit, bottom shaded).
export function bushLine(g, W, baseY, seed, cols = C.bush, minR = 5, maxR = 10) {
  let x = -4;
  while (x < W + 8) {
    const r = Math.round(minR + hash(x, seed) * (maxR - minR));
    disc(g, x, baseY - r * 0.6, r, cols[0]);
    disc(g, x - 1, baseY - r * 0.6 - 1, r - 1, cols[1]);
    disc(g, x - 2, baseY - r * 0.6 - 2, Math.max(1, r - 4), cols[2]);
    x += Math.round(r * 1.3);
  }
}

export function flower(g, x, y, kind = 0) {
  const pet = kind ? C.flowerP : C.flowerW;
  px(g, x, y - 1, pet);
  px(g, x - 1, y, pet);
  px(g, x + 1, y, pet);
  px(g, x, y, C.flowerY);
  px(g, x, y + 1, C.grassDark);
}

export function tuft(g, x, y) {
  px(g, x, y, C.grassDark);
  px(g, x - 1, y - 1, C.grassDark);
  px(g, x + 1, y - 2, C.grassDark);
  px(g, x + 1, y - 1, C.grass[2]);
}

// A crisp canvas whose drawing buffer is the art buffer and whose CSS size is an exact integer
// multiple of it.
export function pixelCanvas(cls = 'px-canvas') {
  const c = document.createElement('canvas');
  c.className = cls;
  const g = c.getContext('2d');
  return {
    el: c,
    g,
    scale: 1,
    resize(artW, artH, scale) {
      this.scale = scale;
      if (c.width !== artW) c.width = artW;
      if (c.height !== artH) c.height = artH;
      c.style.width = `${artW * scale}px`;
      c.style.height = `${artH * scale}px`;
      g.imageSmoothingEnabled = false;
    },
  };
}

// Integer art scale for the current screen: 2 on a 1080p board, 4 on 4K.
export function artScale() {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / 960, window.innerHeight / 540)));
}
