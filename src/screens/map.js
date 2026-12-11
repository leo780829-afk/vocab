import { h } from '../core/dom.js';
import { emo, spriteFor } from '../core/emoji.js';
import { go } from '../router.js';
import { activeClass, classTotal } from '../core/store.js';
import { muteButton, toggleFullscreen, iconBtn, modal } from '../core/ui.js';
import { sfx } from '../core/sfx.js';

// A semester-long journey. The class avatar advances as the class earns points
// from every game (classTotal). Each stage suggests a game to play next.
const STAGES = [
  { name: '出發村莊', icon: '🏡', cost: 0, mode: 'quiz' },
  { name: '字母森林', icon: '🌳', cost: 15, mode: 'memory' },
  { name: '搶答山丘', icon: '⛰️', cost: 35, mode: 'buzzer' },
  { name: '翹翹板溪谷', icon: '🪢', cost: 60, mode: 'tug' },
  { name: '地鼠洞穴', icon: '🕳️', cost: 90, mode: 'mole' },
  { name: '賓果市集', icon: '🎪', cost: 125, mode: 'bingo' },
  { name: '競速賽道', icon: '🏁', cost: 165, mode: 'race' },
  { name: '拼字高塔', icon: '🗼', cost: 210, mode: 'spelling' },
  { name: '炸彈峽谷', icon: '🌋', cost: 260, mode: 'bomb' },
  { name: '寶藏之城', icon: '🏰', cost: 320, mode: 'quiz' },
];

export function renderMap() {
  const c = activeClass();
  const total = classTotal(c);
  const reached = STAGES.filter((s) => total >= s.cost).length - 1; // index of current stage

  const path = h('div.map-path', { style: { height: `${STAGES.length * 9}rem` } });

  // positions: zigzag down
  const pos = STAGES.map((s, i) => ({
    x: i % 2 === 0 ? 28 : 72,
    y: ((i + 0.5) / STAGES.length) * 100,
  }));

  // connecting line
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'map-lines');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('viewBox', '0 0 100 100');
  let d = '';
  pos.forEach((p, i) => (d += `${i ? 'L' : 'M'}${p.x} ${p.y} `));
  const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  line.setAttribute('d', d);
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', 'rgba(13,37,67,0.25)');
  line.setAttribute('stroke-width', '1.2');
  line.setAttribute('stroke-dasharray', '2 2');
  line.setAttribute('vector-effect', 'non-scaling-stroke');
  svg.appendChild(line);
  path.appendChild(svg);

  STAGES.forEach((s, i) => {
    const unlocked = total >= s.cost;
    const done = i < reached;
    const current = i === reached;
    const stage = h(
      `div.map-stage${done ? '.done' : ''}${current ? '.current' : ''}${!unlocked ? '.locked' : ''}`,
      { style: { left: `${pos[i].x}%`, top: `${pos[i].y}%` } },
      h('div.bubble', unlocked ? emo(s.icon) : emo('🔒')),
      h('div.label', s.name, unlocked ? '' : ` ${s.cost}分`),
    );
    stage.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (!unlocked) {
        sfx('wrong');
        modal({ title: s.name, body: h('p.confirm-text', `再累積 ${s.cost - total} 分就能解鎖這一關！繼續玩遊戲賺分數吧。`), actions: [{ label: '好', primary: true }] });
        return;
      }
      sfx('tap');
      openStage(s);
    });
    path.appendChild(stage);
  });

  // avatar marker at current stage
  const cur = pos[Math.max(0, reached)];
  // Class avatars: the big idle watercolor sprite where the team has one (emoji otherwise),
  // each on a soft ground shadow with a gentle staggered bob.
  const marker = h(
    'div.map-marker',
    { style: { left: `${cur.x}%`, top: `${cur.y}%` } },
    activeClass().teams.map((t, k) => {
      const idle = spriteFor(t, 'idle');
      return h(
        `span.map-avatar${idle ? '.is-sprite' : ''}`,
        { title: t.name, style: { color: t.color, '--k': k } },
        h('i.map-shadow'),
        idle ? h('img.map-sprite', { src: idle, alt: t.name, draggable: 'false' }) : emo(t.emoji),
      );
    }),
  );
  path.appendChild(marker);

  function openStage(s) {
    modal({
      title: `${s.name}`,
      body: h('div', { style: { textAlign: 'center' } }, h('div', { style: { fontSize: '3rem' } }, emo(s.icon)), h('p.confirm-text', '在這一關挑戰遊戲，為全班賺取分數前進地圖！')),
      actions: [
        { label: '關閉' },
        { label: '開始挑戰', primary: true, onClick: () => go('setup', { mode: s.mode, preset: { mapChallenge: true } }) },
      ],
    });
  }

  // Watercolor backdrop (far hills / tree row / meadow). Scrolling the map slides the layers
  // sideways at different speeds (rAF-throttled) for a light parallax feel.
  const LAYERS = [
    ['far', 0.08, 2048 / 456],
    ['mid', 0.2, 2048 / 270],
    ['near', 0.45, 2048 / 181],
  ];
  const layerEls = LAYERS.map(([k]) => h(`div.map-layer.map-layer-${k}`, { style: { backgroundImage: `url(art/bg/${k}.webp)` } }));
  const backdrop = h('div.map-backdrop', { 'aria-hidden': 'true' }, ...layerEls);
  const body = h('div.map-body.allow-scroll', h('div.map-points', `${c.name}　${total} 分`), path);
  let tiles = LAYERS.map(() => 0);
  let raf = 0;
  function measure() {
    // one image tile is (layer height x aspect) wide; the layer is one tile wider than the view so a shift of up to a tile never shows a gap
    tiles = layerEls.map((l, k) => {
      const w = Math.ceil(l.getBoundingClientRect().height * LAYERS[k][2]) || 0;
      l.style.width = `calc(100% + ${w}px)`;
      return w;
    });
    paint();
  }
  function paint() {
    raf = 0;
    const y = body.scrollTop;
    layerEls.forEach((l, k) => {
      const shift = tiles[k] ? (y * LAYERS[k][1]) % tiles[k] : 0;
      l.style.transform = `translate3d(${-shift.toFixed(1)}px, 0, 0)`;
    });
  }
  const onScroll = () => {
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const onResize = () => requestAnimationFrame(measure);

  const el = h(
    'div.screen.map-screen',
    h(
      'header.plain-header',
      h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'),
      h('h2', emo('🗺️'), '闖關地圖'),
      iconBtn('⛶', '全螢幕', toggleFullscreen),
      muteButton(),
    ),
    h('div.map-view', backdrop, body),
  );
  return {
    el,
    mounted: () => {
      marker.scrollIntoView({ block: 'center', behavior: 'smooth' });
      measure();
      body.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);
    },
    destroy: () => {
      body.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      cancelAnimationFrame(raf);
    },
  };
}
