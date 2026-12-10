// Sprite-stacking renderer (the sprite-stacking skill's step-3 loop), as a software rasterizer
// so the result is pixel-identical to the skill's render_stack_image():
//   for z in 0..count-1: rotate slice z about its symmetric centre ((w-1)/2, (h-1)/2) by `turn`,
//   squash y by 0.75, lift by round(z * 1.0), nearest sampling (Math.round).
// The single outer outline is traced once on the finished 1x buffer (never per slice).
// Bakes are cached per angle step, so a turning prop costs one drawImage per frame.
import { STACKS, OUTLINE, loadImage } from './assets.js';

export const SQUASH = 0.75;
export const SPACING = 1.0;
const STEPS = 72; // 5 degree steps for live turning

const loaded = new Map();
const OUT32 = (255 << 24) | (OUTLINE[2] << 16) | (OUTLINE[1] << 8) | OUTLINE[0];

export async function loadStack(name) {
  if (loaded.has(name)) return loaded.get(name);
  const def = STACKS[name];
  const img = await loadImage(def.url);
  if (img.width % def.count !== 0 || img.width / def.count !== def.w || img.height !== def.h) {
    throw new Error(`stack ${name}: ${img.width}x${img.height} does not match ${def.count} slices of ${def.w}x${def.h}`);
  }
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = new Uint32Array(g.getImageData(0, 0, img.width, img.height).data.buffer);
  const st = { name, ...def, data, bakes: new Map() };
  loaded.set(name, st);
  return st;
}

export function bake(st, turn) {
  const { w, h, count, data } = st;
  const stride = w * count;
  const D = Math.ceil(Math.hypot(w, h)) + 4;
  const lift = Math.round((count - 1) * SPACING);
  const cw = D + 2;
  const ch = Math.ceil(D * SQUASH) + lift + 4;
  const cx = Math.floor(cw / 2);
  const by = ch - Math.ceil((D * SQUASH) / 2) - 2;
  const out = new Uint32Array(cw * ch);
  const ca = Math.cos(turn);
  const sa = Math.sin(turn);
  const hcx = (w - 1) * 0.5;
  const hcy = (h - 1) * 0.5;
  const rad = D / 2 + 1;
  for (let z = 0; z < count; z++) {
    const ly = by - Math.round(z * SPACING);
    const y0 = Math.max(0, Math.floor(ly - rad * SQUASH));
    const y1 = Math.min(ch - 1, Math.ceil(ly + rad * SQUASH));
    for (let oy = y0; oy <= y1; oy++) {
      const dy = (oy - ly) / SQUASH;
      for (let ox = 0; ox < cw; ox++) {
        const dx = ox - cx;
        const sx = Math.round(dx * ca + dy * sa + hcx);
        const sy = Math.round(-dx * sa + dy * ca + hcy);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const p = data[sy * stride + z * w + sx];
        if (p >>> 24) out[oy * cw + ox] = p;
      }
    }
  }
  // one outer outline in dark warm brown
  const ring = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
      const i = y * cw + x;
      if (out[i]) continue;
      if ((x > 0 && out[i - 1]) || (x < cw - 1 && out[i + 1]) || (y > 0 && out[i - cw]) || (y < ch - 1 && out[i + cw])) ring[i] = 1;
    }
  for (let i = 0; i < ring.length; i++) if (ring[i]) out[i] = OUT32;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(out.buffer), cw, ch), 0, 0);
  return { canvas: c, ax: cx, ay: by };
}

export function bakeAt(st, turn) {
  const k = ((Math.round((turn / (Math.PI * 2)) * STEPS) % STEPS) + STEPS) % STEPS;
  let b = st.bakes.get(k);
  if (!b) {
    b = bake(st, (k / STEPS) * Math.PI * 2);
    st.bakes.set(k, b);
  }
  return b;
}

// Draw a stack with its ground-contact centre at art pixel (x, y) of a 1x art buffer.
export function drawStack(g, st, x, y, turn) {
  const b = bakeAt(st, turn);
  g.drawImage(b.canvas, Math.round(x - b.ax), Math.round(y - b.ay));
}

export function loadStacks(names) {
  return Promise.all(names.map(loadStack)).then((arr) => Object.fromEntries(arr.map((s) => [s.name, s])));
}
