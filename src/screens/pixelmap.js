import { h } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import { muteButton, toggleFullscreen, toast } from '../core/ui.js';
import { sfx } from '../core/sfx.js';
import { STAGES, loadProgress, saveProgress, isUnlocked, totalStars, launchStage } from '../pixel/stages.js';
import { loadStacks, drawStack } from '../pixel/stack.js';
import { fawnSheet, Fawn } from '../pixel/sprite.js';
import { onTick } from '../pixel/ticker.js';
import { C, ditherRect, bushLine, flower, tuft, pixelCanvas, artScale, hash, disc, px } from '../pixel/scene.js';

// 像素闖關地圖 (prototype): a pixel forest path with level nodes. The fawn walks node to node;
// each node launches an existing game mode on a themed word set; stars persist in localStorage.
const NODES = [
  [0.07, 0.8],
  [0.2, 0.5],
  [0.33, 0.76],
  [0.46, 0.42],
  [0.58, 0.74],
  [0.7, 0.4],
  [0.82, 0.68],
  [0.93, 0.34],
];
const WALK_SPEED = 190; // art px per second
const FAWN_LIFT = 24; // art px above the node centre

export function renderPixelMap({ from } = {}) {
  const prog = loadProgress();
  const nodeLayer = h('div.px-map-nodes');
  const bg = pixelCanvas('px-canvas px-map-bg');
  const fg = pixelCanvas('px-canvas px-map-fg');
  const stage = h('div.px-map-stage', bg.el, nodeLayer, fg.el);
  const starsEl = h('span.px-map-stars', `★ ${totalStars(prog)} / ${STAGES.length * 3}`);

  const el = h(
    'div.screen.px-map-screen',
    h(
      'header.px-map-header',
      h('button.px-btn.px-back', { onclick: () => go('home') }, '‹ 回首頁'),
      h('h2.px-map-title', emo('🗺️'), h('span', '像素闖關地圖'), h('small', '（原型）')),
      starsEl,
      h('button.px-btn.px-icon', { onclick: toggleFullscreen, 'aria-label': '全螢幕' }, '⛶'),
      muteButton(),
    ),
    stage,
  );

  let W = 0;
  let H = 0;
  let pts = []; // sampled path points (art px)
  let nodeAt = []; // index into pts for every node
  let assets = null;
  let bgImg = null;
  let decor = [];
  let fawn = null;
  let walk = null; // { path: [...pts], k, onDone }
  let fpos = null;
  let off = null;
  let busy = false;
  let t = 0;

  const buttons = STAGES.map((s, i) => {
    const open = isUnlocked(prog, i);
    const stars = prog.stars[s.id] || 0;
    const b = h(
      `button.px-node${open ? '' : '.locked'}${stars ? '.cleared' : ''}`,
      { dataset: { stage: i, locked: open ? '0' : '1' }, 'aria-label': `第 ${i + 1} 關 ${s.name}` },
      h('span.px-node-badge', open ? emo(s.icon) : emo('🔒'), h('b.px-node-num', String(i + 1))),
      h('span.px-node-name', s.name),
      h('span.px-node-stars', '★★★'.slice(0, stars) + '☆☆☆'.slice(stars)),
    );
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      tapNode(i);
    });
    nodeLayer.append(b);
    return b;
  });

  function tapNode(i) {
    if (busy) return;
    if (!isUnlocked(prog, i)) {
      sfx('wrong');
      buttons[i].classList.remove('shake');
      void buttons[i].offsetWidth;
      buttons[i].classList.add('shake');
      toast(`先完成第 ${i} 關「${STAGES[i - 1].name}」才能打開這一關！`, 2500);
      return;
    }
    sfx('tap');
    busy = true;
    buttons[i].classList.add('chosen');
    walkTo(i, () => {
      prog.at = i;
      saveProgress(prog);
      launchStage(STAGES[i]);
    });
  }

  function walkTo(i, onDone) {
    if (!pts.length || !fawn) {
      onDone();
      return;
    }
    const a = nodeAt[prog.at] ?? 0;
    const b = nodeAt[i];
    const path = [];
    if (a <= b) for (let k = a; k <= b; k++) path.push(pts[k]);
    else for (let k = a; k >= b; k--) path.push(pts[k]);
    walk = { path, k: 0, onDone };
    fawn.play('walk');
  }

  function layout() {
    const s = artScale();
    const r = stage.getBoundingClientRect();
    const nw = Math.max(200, Math.floor(r.width / s));
    const nh = Math.max(120, Math.floor(r.height / s));
    if (nw === W && nh === H && bg.scale === s) return;
    W = nw;
    H = nh;
    bg.resize(W, H, s);
    fg.resize(W, H, s);
    // centre the crisp canvases + node layer on the exact integer-scaled area
    const ox = Math.floor((r.width - W * s) / 2);
    const oy = Math.floor((r.height - H * s) / 2);
    for (const e of [bg.el, fg.el, nodeLayer]) {
      e.style.left = `${ox}px`;
      e.style.top = `${oy}px`;
    }
    nodeLayer.style.width = `${W * s}px`;
    nodeLayer.style.height = `${H * s}px`;
    buildPath();
    buttons.forEach((b, i) => {
      const p = pts[nodeAt[i]];
      b.style.left = `${p.x * s}px`;
      b.style.top = `${p.y * s}px`;
    });
    bgImg = null;
    if (fpos == null || !walk) {
      const p = pts[nodeAt[prog.at]];
      fpos = { x: p.x, y: p.y };
    }
  }

  function buildPath() {
    const P = NODES.map(([x, y]) => ({ x: x * W, y: 0.16 * H + y * 0.82 * H }));
    pts = [];
    nodeAt = [];
    const cr = (p0, p1, p2, p3, u) => 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)];
      const p1 = P[i];
      const p2 = P[i + 1];
      const p3 = P[Math.min(P.length - 1, i + 2)];
      nodeAt[i] = pts.length;
      const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const n = Math.max(8, Math.round(len / 2));
      for (let k = 0; k < n; k++) {
        const u = k / n;
        pts.push({ x: cr(p0.x, p1.x, p2.x, p3.x, u), y: cr(p0.y, p1.y, p2.y, p3.y, u) });
      }
    }
    nodeAt[P.length - 1] = pts.length;
    pts.push(P[P.length - 1]);
  }

  function nearPath(x, y, d) {
    for (let k = 0; k < pts.length; k += 3) if (Math.abs(pts[k].x - x) < d && Math.abs(pts[k].y - y) < d * 0.8) return true;
    return false;
  }

  function paintBg() {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    ditherRect(g, 0, 0, W, Math.round(H * 0.14), C.sky[0], C.sky[1], 0.25, 2);
    bushLine(g, W, Math.round(H * 0.12), 3, [C.hill[1], C.hill[0], C.hill[0]], 12, 22);
    ditherRect(g, 0, Math.round(H * 0.12), W, H, C.grass[0], C.grass[1], 0.2, 4);
    // pond
    const pondX = W * 0.36;
    const pondY = H * 0.3;
    disc(g, pondX, pondY, 30, C.pathEdge, 0.42);
    disc(g, pondX, pondY, 28, [120, 182, 196], 0.4);
    disc(g, pondX - 4, pondY - 2, 20, [150, 204, 212], 0.36);
    for (let k = 0; k < 5; k++) g.fillRect(Math.round(pondX - 12 + k * 6), Math.round(pondY - 4 + (k % 2) * 4), 3, 1);
    // path: soft edge, dirt, highlights
    for (const [r, col] of [
      [9, C.pathEdge],
      [8, C.path[1]],
      [6, C.path[0]],
    ])
      for (let k = 0; k < pts.length; k += 1) disc(g, pts[k].x, pts[k].y, r, col, 0.6);
    for (let k = 0; k < pts.length; k += 7) px(g, pts[k].x + (hash(k, 1) * 6 - 3), pts[k].y + (hash(k, 2) * 4 - 2), C.path[2]);
    for (let y = Math.round(H * 0.16); y < H; y += 3)
      for (let x = (y * 7) % 11; x < W; x += 9 + Math.round(hash(x, y) * 14)) {
        if (nearPath(x, y, 12)) continue;
        const r = hash(x, y, 3);
        if (r < 0.08) flower(g, x, y, (x + y) % 2);
        else if (r < 0.4) tuft(g, x, y);
      }
    return c;
  }

  function placeDecor() {
    decor = [];
    const st = assets.stacks;
    let seed = 1;
    for (let tries = 0; tries < 900 && decor.length < 26; tries++) {
      const x = 10 + hash(tries, 7) * (W - 20);
      const y = H * 0.2 + hash(tries, 8) * H * 0.78;
      if (nearPath(x, y, 34)) continue;
      if (Math.abs(x - W * 0.36) < 44 && Math.abs(y - H * 0.3) < 22) continue;
      if (decor.some((d) => Math.abs(d.x - x) < 22 && Math.abs(d.y - y) < 12)) continue;
      const r = hash(tries, 9);
      const name = r < 0.42 ? 'tree' : r < 0.74 ? 'pine' : r < 0.86 ? 'mushroom' : 'stump';
      decor.push({ st: st[name], x, y, base: hash(seed++, 3) * 6.28, sway: name === 'tree' || name === 'pine' ? 0.18 : 0, spin: name === 'mushroom' ? 0.6 : 0 });
    }
    // props at the nodes: signpost at the start, lanterns beside cleared nodes, the goal flag at the end
    NODES.forEach((_, i) => {
      const p = pts[nodeAt[i]];
      const name = i === 0 ? 'signpost' : i === NODES.length - 1 ? 'flag' : 'lantern';
      decor.push({ st: st[name], x: p.x + 44, y: p.y + 2, base: i, sway: 0, spin: 0.5, node: i });
    });
  }

  function tick(dt) {
    t += dt;
    layout();
    if (!assets || !W) return;
    if (!bgImg) {
      bgImg = paintBg();
      placeDecor();
    }
    // move the fawn along the path
    if (walk) {
      let step = (dt / 1000) * WALK_SPEED;
      while (step > 0 && walk) {
        const tgt = walk.path[walk.k];
        const dx = tgt.x - fpos.x;
        const dy = tgt.y - fpos.y;
        const d = Math.hypot(dx, dy);
        if (Math.abs(dx) > 0.3) fawn.face = dx < 0 ? -1 : 1;
        if (d <= step) {
          fpos = { x: tgt.x, y: tgt.y };
          step -= d;
          walk.k++;
          if (walk.k >= walk.path.length) {
            const done = walk.onDone;
            walk = null;
            fawn.play('idle');
            done && done();
          }
        } else {
          fpos.x += (dx / d) * step;
          fpos.y += (dy / d) * step;
          step = 0;
        }
      }
    }
    fawn.update(dt);

    const g = bg.g;
    g.clearRect(0, 0, W, H);
    g.drawImage(bgImg, 0, 0);
    const items = decor.map((d) => ({
      y: d.y,
      draw: () => drawStack(g, d.st, d.x, d.y, d.base + Math.sin(t / 1400 + d.base) * d.sway + (t / 1000) * d.spin),
    }));
    items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());

    // fawn on the overlay canvas (above the node buttons, never catches taps), beside the node
    const f = fg.g;
    f.clearRect(0, 0, W, H);
    // the fawn stands on top of the node badge it is at (badge radius ~ 30 art px at 2x)
    fawn.draw(f, fpos.x + 2, fpos.y - FAWN_LIFT);
  }

  return {
    el,
    mounted: () => {
      layout();
      Promise.all([loadStacks(['tree', 'pine', 'mushroom', 'stump', 'lantern', 'signpost', 'flag']), fawnSheet('#4E8F6A')])
        .then(([stacks, sheet]) => {
          assets = { stacks };
          fawn = new Fawn(sheet);
          // just finished a stage? walk on to the next one that is now open
          const done = STAGES.findIndex((s) => s.id === from);
          if (done >= 0) {
            prog.at = done;
            const p = pts[nodeAt[done]];
            fpos = { x: p.x, y: p.y };
            const next = done + 1;
            if (next < STAGES.length && isUnlocked(prog, next)) {
              setTimeout(() => {
                if (!off) return;
                walkTo(next, () => {
                  prog.at = next;
                  saveProgress(prog);
                  fawn.play('celebrate');
                  setTimeout(() => fawn && !walk && fawn.play('idle'), 1800);
                });
              }, 500);
            } else fawn.play('celebrate');
          }
          off = onTick(tick);
        })
        .catch((e) => console.error(e));
    },
    destroy: () => {
      if (off) off();
      off = null;
    },
  };
}
