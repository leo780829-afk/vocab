import { h, clear } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import {
  getState,
  activeClass,
  setActiveClass,
  addClass,
  removeClass,
  save,
  adjustTeamPoints,
  classTotal,
  wrongWordIds,
  clearWrong,
} from '../core/store.js';
import { GRADE_NAMES } from '../data/themes.js';
import { modal, toast, confirmDialog, muteButton } from '../core/ui.js';

export function renderClasses() {
  const body = h('div.plain-body.allow-scroll');

  function render() {
    const st = getState();
    const c = activeClass();
    clear(body);

    // class switcher
    const switcher = h(
      'div.toolbar',
      h(
        'select.text-input',
        { onchange: (e) => (setActiveClass(e.target.value), render()) },
        st.classes.map((x) => h('option', { value: x.id, selected: x.id === c.id }, `${x.name}（${GRADE_NAMES[x.grade] || ''}）`)),
      ),
      h('button.btn.small', { onclick: () => editClass(null) }, emo('➕'), h('span', '新班級')),
      h('button.btn.small', { onclick: () => editClass(c) }, emo('✏️'), h('span', ' 改名／年級')),
      st.classes.length > 1 ? h('button.btn.small.danger', { onclick: () => removeCls(c) }, '刪除班級') : null,
    );

    // scoreboard
    const scoreboard = h(
      'div',
      h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', margin: '0.6rem 0' } }, emo('🏆'), ` 計分板　總分 ${classTotal(c)}`),
      c.teams.map((t, i) =>
        h(
          'div.row-card',
          { style: { borderLeft: `0.4rem solid ${t.color}` } },
          emo(t.emoji),
          h('div.grow', h('b', t.name)),
          h('button.btn.small', { onclick: () => (adjustTeamPoints(i, -1), render()) }, '－'),
          h('b', { style: { minWidth: '3rem', textAlign: 'center', fontSize: '1.6rem' } }, String(c.teamPoints[i] || 0)),
          h('button.btn.small', { onclick: () => (adjustTeamPoints(i, 1), render()) }, '＋'),
        ),
      ),
      c.bonusPoints ? h('p.hint', `全班模式累積：${c.bonusPoints} 分`) : null,
      h('button.btn.small', { onclick: async () => (await confirmDialog('把這個班級所有隊伍分數歸零？')) && resetPoints(c) }, '分數歸零'),
    );

    // students
    const tags = h('div.name-tags');
    const renderTags = () => {
      clear(tags);
      c.students.forEach((name, i) =>
        tags.appendChild(h('div.name-tag', name, h('button', { onclick: () => (c.students.splice(i, 1), save(), renderTags()) }, '×'))),
      );
      if (!c.students.length) tags.appendChild(h('small', { style: { color: 'var(--muted)' } }, '還沒有學生名單，加入後可用「隨機抽籤」抽人。'));
    };
    renderTags();
    const nameInput = h('input.text-input', { placeholder: '學生姓名，按 Enter 新增', onkeydown: (e) => {
      if (e.key === 'Enter' && e.target.value.trim()) {
        c.students.push(e.target.value.trim());
        save();
        e.target.value = '';
        renderTags();
      }
    } });
    const students = h(
      'div',
      h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', margin: '0.8rem 0 0.4rem' } }, emo('🧒'), ` 學生名單（${c.students.length}）`),
      tags,
      h('div.toolbar', nameInput, h('button.btn.small', { onclick: () => bulkAdd(c, renderTags) }, '批次貼上')),
    );

    // wrong words
    const wrongN = wrongWordIds(c).length;
    const wrongBox = h(
      'div',
      h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', margin: '0.8rem 0 0.4rem' } }, emo('📝'), ` 答錯的字（${wrongN}）`),
      wrongN
        ? h('div.toolbar', h('button.btn.primary.small', { onclick: () => go('setup', { mode: 'quiz', preset: { source: { type: 'wrong' } } }) }, '▶ 複習這些字'), h('button.btn.small', { onclick: async () => (await confirmDialog('清空答錯紀錄？')) && (clearWrong(c), render()) }, '清空'))
        : h('p.hint', '目前沒有答錯紀錄，繼續加油！'),
    );

    // history
    const history = c.history.length
      ? h(
          'div',
          h('h3', { style: { fontFamily: 'var(--fredoka)', color: 'var(--navy)', margin: '0.8rem 0 0.4rem' } }, emo('🕑'), ' 最近戰績'),
          c.history.slice(0, 8).map((e) => h('div.row-card', h('div.grow', h('b', e.modeName), h('br'), h('small', e.teams.map((t, i) => `${t} ${e.scores[i] ?? 0}`).join('　'))))),
        )
      : null;

    body.append(switcher, scoreboard, students, wrongBox, history);
  }

  function bulkAdd(c, cb) {
    const ta = h('textarea.text-input', { placeholder: '一行一個名字，或用逗號分隔' });
    modal({
      title: '批次加入學生',
      body: ta,
      actions: [
        { label: '取消' },
        {
          label: '加入',
          primary: true,
          onClick: () => {
            const names = ta.value.split(/\r?\n|,|、/).map((s) => s.trim()).filter(Boolean);
            c.students.push(...names);
            save();
            cb();
            render();
          },
        },
      ],
    });
  }

  function editClass(cls) {
    const nameIn = h('input.text-input', { value: cls ? cls.name : '', placeholder: '班級名稱', style: { width: '100%', marginBottom: '0.6rem' } });
    const gradeSel = h('select.text-input', [1, 2, 3, 4, 5, 6].map((g) => h('option', { value: g, selected: cls && cls.grade === g }, GRADE_NAMES[g])));
    modal({
      title: cls ? '編輯班級' : '新增班級',
      body: h('div', nameIn, h('div.field-label', '預設年級'), gradeSel),
      actions: [
        { label: '取消' },
        {
          label: '儲存',
          primary: true,
          onClick: () => {
            const name = nameIn.value.trim() || '新班級';
            const grade = parseInt(gradeSel.value, 10);
            if (cls) {
              cls.name = name;
              cls.grade = grade;
              save();
            } else {
              addClass(name, grade);
            }
            render();
          },
        },
      ],
    });
  }

  function removeCls(c) {
    confirmDialog(`刪除班級「${c.name}」？所有分數與紀錄都會消失。`, { danger: true, ok: '刪除' }).then((ok) => {
      if (ok) {
        removeClass(c.id);
        render();
      }
    });
  }

  function resetPoints(c) {
    c.teamPoints = c.teams.map(() => 0);
    c.bonusPoints = 0;
    save();
    render();
    toast('分數已歸零');
  }

  const el = h('div.screen.plain-screen', h('header.plain-header', h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'), h('h2', emo('🏆'), '班級・計分板'), muteButton()), body);
  render();
  return { el };
}
