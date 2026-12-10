// Frame-based pixel fawn (tools/pixel/fawn_frames.py). One recoloured copy of the sheet per
// team colour: the magenta scarf key ramp is swapped for a 3-tone ramp of the team colour.
import { FAWN, loadImage } from './assets.js';

const sheets = new Map();

function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0xc45c74;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

export function scarfRamp(hex) {
  const c = hexRgb(hex);
  return [mix(c, [255, 246, 236], 0.45), mix(c, [255, 240, 230], 0.12), mix(c, [40, 20, 40], 0.22)];
}

export async function fawnSheet(teamColor = '#C45C74') {
  if (sheets.has(teamColor)) return sheets.get(teamColor);
  const p = loadImage(FAWN.url).then((img) => {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const id = g.getImageData(0, 0, c.width, c.height);
    const d = id.data;
    const ramp = scarfRamp(teamColor);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      for (let k = 0; k < 3; k++) {
        const key = FAWN.scarfKey[k];
        if (d[i] === key[0] && d[i + 1] === key[1] && d[i + 2] === key[2]) {
          [d[i], d[i + 1], d[i + 2]] = ramp[k];
          break;
        }
      }
    }
    g.putImageData(id, 0, 0);
    return c;
  });
  sheets.set(teamColor, p);
  return p;
}

// Animation state for one fawn. update(dt) advances frames; draw() blits the current frame with
// its feet (FAWN.ground) on art pixel (x, y). Facing left mirrors the frame.
export class Fawn {
  constructor(sheet) {
    this.sheet = sheet;
    this.anim = 'idle';
    this.frame = 0;
    this.t = Math.random() * 400;
    this.x = 0;
    this.y = 0;
    this.face = 1;
  }
  play(anim) {
    if (this.anim === anim) return;
    this.anim = anim;
    this.frame = 0;
    this.t = 0;
  }
  update(dt) {
    const a = FAWN.anims[this.anim];
    this.t += dt;
    while (this.t >= a.ms) {
      this.t -= a.ms;
      this.frame = (this.frame + 1) % a.frames;
    }
  }
  draw(g, x = this.x, y = this.y) {
    const a = FAWN.anims[this.anim];
    const sx = this.frame * FAWN.frameW;
    const sy = a.row * FAWN.frameH;
    const dx = Math.round(x - FAWN.frameW / 2);
    const dy = Math.round(y - FAWN.ground);
    if (this.face < 0) {
      g.save();
      g.translate(dx + FAWN.frameW, dy);
      g.scale(-1, 1);
      g.drawImage(this.sheet, sx, sy, FAWN.frameW, FAWN.frameH, 0, 0, FAWN.frameW, FAWN.frameH);
      g.restore();
    } else {
      g.drawImage(this.sheet, sx, sy, FAWN.frameW, FAWN.frameH, dx, dy, FAWN.frameW, FAWN.frameH);
    }
  }
}
