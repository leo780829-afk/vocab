// 像素森林 skin for 分組競速 (race). Each lane gets a pixel forest track: the team's fawn (scarf in
// the team colour) walks along a dirt path toward a turning goal flag, sprite-stacked props
// (stump, mushroom, lantern, signpost) turn beside the path, flowers bloom at every step
// reached, and the winner's lane shows a big celebrating fawn.
// Purely visual: race.js keeps all game logic, input and scoring.
import { h } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { loadStacks, drawStack } from './stack.js';
import { fawnSheet, Fawn } from './sprite.js';
import { onTick } from './ticker.js';
import { C, ditherRect, bushLine, flower, tuft, pixelCanvas, artScale, hash, px, disc } from './scene.js';

const TH = 92; // track art height
const GROUND = 84; // fawn feet
const PROPS = [
  ['stump', 0.2, 0.6],
  ['mushroom', 0.42, -0.9],
  ['lantern', 0.63, 0.5],
  ['signpost', 0.84, -0.4],
];

export function createPixelRace({ teams, target }) {
  let assets = null;
  let off = null;
  const lanes = teams.map((team, i) => makeLane(team, i));
  const ready = Promise.all([loadStacks(['tree', 'pine', 'stump', 'mushroom', 'lantern', 'signpost', 'flag']), ...teams.map((t) => fawnSheet(t.color))])
    .then(([stacks, ...sheets]) => {
      assets = { stacks };
      lanes.forEach((l, i) => {
        l.fawn = new Fawn(sheets[i]);
        l.big = new Fawn(sheets[i]);
        l.big.play('celebrate');
        l.bg = null;
      });
      if (!off) off = onTick(tick);
    })
    .catch((e) => console.error(e));

  function makeLane(team, i) {
    const pc = pixelCanvas('px-canvas px-track-canvas');
    const el = h('div.px-track', { dataset: { team: i } }, pc.el);
    const lane = { team, i, el, pc, p: 0, x: null, W: 0, scale: 0, bg: null, done: false, turn: (i * 1.3) % 6.28, winEl: null, winPc: null };
    const ro = new ResizeObserver(() => fit(lane));
    ro.observe(el);
    lane.ro = ro;
    return lane;
  }

  function fit(l) {
    const s = artScale();
    const W = Math.max(120, Math.floor(l.el.clientWidth / s));
    if (W === l.W && s === l.scale) return;
    l.W = W;
    l.scale = s;
    l.pc.resize(W, TH, s);
    l.bg = null;
  }

  const startX = () => 30;
  const goalX = (l) => l.W - 34;
  const stepX = (l, k) => startX() + ((goalX(l) - startX()) * k) / target;

  function paintBg(l) {
    const c = document.createElement('canvas');
    c.width = l.W;
    c.height = TH;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const W = l.W;
    ditherRect(g, 0, 0, W, 30, C.sky[0], C.sky[1], 0.25, 3);
    bushLine(g, W, 30, 7 + l.i, [C.hill[1], C.hill[0], C.hill[0]], 8, 14);
    // back row of sprite-stacked trees, frozen at varied angles and cropped by the top edge
    const st = assets.stacks;
    for (let x = 10, k = 0; x < W + 20; x += 34 + Math.round(hash(x, l.i) * 16), k++) {
      drawStack(g, k % 2 ? st.pine : st.tree, x, 44 + (k % 2) * 2, hash(k, 9) * 6.28);
    }
    bushLine(g, W, 50, 11 + l.i, C.bush, 4, 8);
    ditherRect(g, 0, 48, W, 22, C.grass[0], C.grass[1], 0.22, 5);
    ditherRect(g, 0, 70, W, 18, C.path[0], C.path[1], 0.16, 6);
    g.fillStyle = `rgb(${C.pathEdge})`;
    g.fillRect(0, 70, W, 1);
    ditherRect(g, 0, 88, W, 4, C.grass[1], C.grass[0], 0.3, 8);
    for (let x = 3; x < W; x += 5 + Math.round(hash(x, 4) * 9)) tuft(g, x, 50 + Math.round(hash(x, 5) * 18));
    for (let x = 6; x < W; x += 13 + Math.round(hash(x, 6) * 20)) flower(g, x, 54 + Math.round(hash(x, 7) * 12), x % 2);
    for (let x = 2; x < W; x += 4 + Math.round(hash(x, 8) * 6)) tuft(g, x, 91);
    // start line + step pebbles
    for (let y = 72; y < 88; y += 2) px(g, startX() - 14, y, [250, 246, 236]);
    for (let k = 1; k <= target; k++) disc(g, stepX(l, k), 86, 1, C.pebble);
    return c;
  }

  function drawLane(l, dt) {
    if (!l.W || !l.fawn) return;
    if (!l.bg) l.bg = paintBg(l);
    const g = l.pc.g;
    g.clearRect(0, 0, l.W, TH);
    g.drawImage(l.bg, 0, 0);
    // flowers bloom on every step already reached
    for (let k = 1; k <= l.p; k++) flower(g, stepX(l, k), 84, k % 2);
    const st = assets.stacks;
    l.turn += dt * 0.0012;
    const items = PROPS.map(([name, f, spd]) => ({ y: 68, draw: () => drawStack(g, st[name], startX() + (goalX(l) - startX()) * f, 68, l.turn * spd + f * 3) }));
    items.push({ y: 74, draw: () => drawStack(g, st.flag, goalX(l) + 14, 74, l.turn * 1.4) });
    // fawn: walk toward its step, idle when there, celebrate after winning
    const tx = stepX(l, l.p);
    if (l.x == null) l.x = tx;
    const dx = tx - l.x;
    const speed = (dt / 1000) * 70;
    if (Math.abs(dx) > 0.5) {
      l.x += Math.sign(dx) * Math.min(Math.abs(dx), speed);
      l.fawn.play('walk');
    } else {
      l.x = tx;
      l.fawn.play(l.done ? 'celebrate' : 'idle');
    }
    l.fawn.update(dt);
    items.push({ y: GROUND, draw: () => l.fawn.draw(g, l.x, GROUND) });
    items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
    if (l.winPc) drawWinner(l, dt);
  }

  function drawWinner(l, dt) {
    const s = Math.max(2, artScale() * 2);
    const W = 140;
    const H = 104;
    if (l.winPc.scale !== s) l.winPc.resize(W, H, s);
    const g = l.winPc.g;
    g.clearRect(0, 0, W, H);
    disc(g, W / 2, 94, 40, C.grass[1], 0.22);
    disc(g, W / 2, 93, 36, C.grass[2], 0.18);
    for (let k = 0; k < 6; k++) flower(g, W / 2 - 30 + k * 12, 92 + (k % 2), k % 2);
    l.big.update(dt);
    l.big.draw(g, W / 2, 94);
  }

  function tick(dt) {
    lanes.forEach((l) => drawLane(l, dt));
  }

  return {
    ready,
    trackEl: (i) => lanes[i].el,
    setProgress(i, p) {
      lanes[i].p = Math.min(target, p);
    },
    // Winner overlay: a big celebrating fawn (replaces the emoji trophy in pixel mode).
    celebrate(i, laneEl) {
      const l = lanes[i];
      l.done = true;
      l.winPc = pixelCanvas('px-canvas px-winner-canvas');
      laneEl.append((l.winEl = h('div.px-winner', l.winPc.el, h('div.px-winner-text', emo('🏆'), h('span', '抵達終點！')))));
    },
    destroy() {
      if (off) off();
      off = null;
      lanes.forEach((l) => l.ro.disconnect());
    },
  };
}
