import { h, clear, shuffle, pick } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import { activeClass } from '../core/store.js';
import { sfx } from '../core/sfx.js';
import { celebrate, toast, muteButton } from '../core/ui.js';
import { timers } from '../games/common.js';

export function renderPicker() {
  const c = activeClass();
  const T = timers();
  let mode = 'student';
  let spinning = false;

  const result = h('div.picker-result', '🎯');
  const sub = h('div.result-note', { style: { color: 'var(--muted)' } }, '選擇模式後按「開始抽」');

  function setMode(m) {
    mode = m;
    renderTabs();
    clear(result);
    result.textContent = m === 'group' ? '👥' : '🎯';
    sub.textContent = m === 'student' ? `從 ${c.students.length} 位學生中抽` : m === 'team' ? `從 ${c.teams.length} 隊中抽` : '把學生隨機分成小組';
  }

  const tabs = h('div.chips');
  function renderTabs() {
    clear(tabs);
    const chip = (id, label) => h(`button.chip${mode === id ? '.on' : ''}`, { style: { '--mc': '#EC4899' }, onclick: () => setMode(id) }, label);
    tabs.append(chip('student', [emo('🧒'), ' 抽學生']), chip('team', [emo('🚩'), ' 抽隊伍']), chip('group', [emo('👥'), ' 隨機分組']));
  }

  function spin() {
    if (spinning) return;
    const pool = mode === 'team' ? c.teams.map((t) => `${t.name}`) : c.students.slice();
    if (mode !== 'group' && !pool.length) {
      toast(mode === 'student' ? '請先到「班級」加入學生名單' : '沒有隊伍');
      return;
    }
    if (mode === 'group') return doGroups();
    spinning = true;
    result.classList.add('spin');
    let n = 0;
    const total = 18 + Math.floor(Math.random() * 8);
    const step = () => {
      result.textContent = pick(pool);
      sfx('tick');
      n++;
      if (n < total) T.after(60 + n * 6, step);
      else land(pick(pool));
    };
    step();
  }

  function land(winner) {
    result.classList.remove('spin');
    result.textContent = winner;
    spinning = false;
    sfx('ding');
    celebrate('small');
  }

  function doGroups() {
    if (!c.students.length) {
      toast('請先到「班級」加入學生名單');
      return;
    }
    const nGroups = Math.min(4, Math.max(2, Math.round(c.students.length / 4)));
    const shuffled = shuffle(c.students);
    const groups = Array.from({ length: nGroups }, () => []);
    shuffled.forEach((s, i) => groups[i % nGroups].push(s));
    clear(result);
    result.style.fontSize = '1.4rem';
    result.appendChild(
      h(
        'div',
        { style: { display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' } },
        groups.map((g, i) => h('div.setup-block', { style: { minWidth: '10rem' } }, h('b', `第 ${i + 1} 組`), h('br'), g.join('、'))),
      ),
    );
    sfx('ding');
    celebrate('small');
  }

  setMode('student');
  const el = h(
    'div.screen.plain-screen',
    h('header.plain-header', h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'), h('h2', emo('🎯'), '隨機抽籤'), muteButton()),
    h('div.plain-body', { style: { display: 'flex', flexDirection: 'column' } }, tabs, h('div.picker-stage', result, sub, h('button.btn.primary.big', { onclick: spin }, emo('🎲'), h('span', '開始抽')))),
  );
  return { el, destroy: () => T.clearAll() };
}
