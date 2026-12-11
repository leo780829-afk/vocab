import { h } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import { MODES } from '../games/index.js';
import { getState, activeClass, setActiveClass, wrongWordIds, classTotal } from '../core/store.js';
import { muteButton, toggleFullscreen, modal } from '../core/ui.js';
import { BANK } from '../core/words.js';
import { sfx } from '../core/sfx.js';
import { GRADE_NAMES } from '../data/themes.js';

export function renderHome() {
  const cls = activeClass();
  const wrongN = wrongWordIds(cls).length;

  const classBtn = h(
    'button.class-switch',
    { onclick: () => openClassPicker() },
    emo('🏫'),
    h('span.cs-text', h('small', '目前班級'), h('b', cls.name)),
    h('span.cs-caret', '▾'),
  );

  const tile = (m) =>
    h(
      'button.mode-tile',
      {
        style: { '--mc': m.color },
        dataset: { mode: m.id },
        onclick: () => {
          sfx('tap');
          go('setup', { mode: m.id });
        },
      },
      h('div.mt-icon', emo(m.icon)),
      h('div.mt-name', m.name),
      h('div.mt-desc', m.desc),
    );

  const extraTile = (id, icon, name, desc, color, fn) =>
    h('button.mode-tile', { style: { '--mc': color }, dataset: { mode: id }, onclick: () => (sfx('tap'), fn()) }, h('div.mt-icon', emo(icon)), h('div.mt-name', name), h('div.mt-desc', desc));

  const gameModes = MODES.filter((m) => !['flashcards', 'quiz'].includes(m.id));
  const tiles = [
    ...gameModes.map(tile),
    extraTile('map', '🗺️', '闖關地圖', `全班累積 ${classTotal(cls)} 分，一起往寶藏前進！`, '#2A9D8F', () => go('map')),
    tile(MODES.find((m) => m.id === 'quiz')),
    tile(MODES.find((m) => m.id === 'flashcards')),
    extraTile('picker', '🎯', '隨機抽籤', '抽學生、抽隊伍、隨機分組', '#EC4899', () => go('picker')),
  ];

  // Decorative watercolor forest (same layers as the game scenes) and the five friends on the sidebar grass.
  const forest = h(
    'div.home-forest',
    { 'aria-hidden': 'true' },
    ['far', 'mid', 'near'].map((k) => h(`div.home-layer.home-${k}`, { style: { backgroundImage: `url(art/bg/${k}.webp)` } })),
  );
  const friends = h(
    'div.home-friends',
    { 'aria-hidden': 'true', style: { backgroundImage: 'url(art/bg/near.webp), url(art/bg/mid.webp), url(art/bg/far.webp)' } },
    ['fox', 'squirrel', 'deer', 'rabbit', 'bird'].map((k) => h(`img.home-friend.hf-${k}`, { src: `art/characters/${k}_idle.webp`, alt: '', draggable: 'false' })),
  );

  const el = h(
    'div.screen.home',
    { style: { '--home-paper': 'url(art/ui/paper.webp)' } },
    forest,
    h(
      'aside.home-side',
      h('div.brand', h('img.brand-logo', { src: 'img/logo.png', alt: '天睿學習秘境', draggable: 'false' }), h('div.brand-text', h('div.brand-sub', '天睿學習秘境'), h('h1.brand-title', '英語單字大冒險'), h('div.brand-en', 'Vocabulary Adventure'))),
      classBtn,
      wrongN
        ? h(
            'button.review-banner',
            {
              onclick: () =>
                go('setup', {
                  mode: 'quiz',
                  preset: { source: { type: 'wrong' } },
                }),
            },
            emo('📝'),
            h('span', h('b', `${wrongN} 個`), ' 上次答錯的字', h('br'), h('small', '點這裡快速複習')),
          )
        : null,
      friends,
      h(
        'nav.home-tools',
        toolBtn('📚', '單字庫', () => go('wordbank')),
        toolBtn('✏️', '自訂單字表', () => go('lists')),
        toolBtn('🏆', '班級・計分板', () => go('classes')),
        toolBtn('⚙️', '設定', () => go('settings')),
      ),
      h('div.home-mini', h('button.icon-btn', { onclick: toggleFullscreen, 'aria-label': '全螢幕' }, emo('⛶'), h('span.icon-btn-label', '全螢幕')), muteButton(), h('span.bank-count', `字庫 ${BANK.length} 字`)),
    ),
    h('section.mode-grid', tiles),
  );

  return { el };
}

function toolBtn(icon, label, fn) {
  return h('button.tool-btn', { onclick: fn }, emo(icon), h('span', label));
}

function openClassPicker() {
  const st = getState();
  const list = h(
    'div.class-list',
    st.classes.map((c) =>
      h(
        `button.class-item${c.id === st.activeClassId ? '.active' : ''}`,
        {
          onclick: () => {
            setActiveClass(c.id);
            m.close();
            go('home', {}, { replace: true });
          },
        },
        h('b', c.name),
        h('small', `${GRADE_NAMES[c.grade] || ''}・累積 ${classTotal(c)} 分`),
      ),
    ),
  );
  const m = modal({
    title: '選擇班級',
    body: list,
    actions: [
      {
        label: '管理班級…',
        onClick: () => go('classes'),
      },
      { label: '關閉', primary: true },
    ],
  });
}
