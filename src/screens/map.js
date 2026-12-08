import { h } from '../core/dom.js';
import { emo } from '../core/emoji.js';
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
  { name: '拔河溪谷', icon: '🪢', cost: 60, mode: 'tug' },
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
  const marker = h('div.map-marker', { style: { left: `${cur.x}%`, top: `${cur.y}%` } }, activeClass().teams.map(t => h('span', { title: t.name, style: { color: t.color } }, emo(t.emoji))));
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

  const el = h(
    'div.screen.map-screen',
    h(
      'header.plain-header',
      h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'),
      h('h2', emo('🗺️'), '闖關地圖'),
      iconBtn('⛶', '全螢幕', toggleFullscreen),
      muteButton(),
    ),
    h('div.map-body.allow-scroll', h('div.map-points', `${c.name}　${total} 分`), path),
  );
  return {
    el,
    mounted: () => marker.scrollIntoView({ block: 'center', behavior: 'smooth' }),
  };
}
