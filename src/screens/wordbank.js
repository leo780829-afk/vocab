import { h, clear } from '../core/dom.js';
import { emo, wordPic } from '../core/emoji.js';
import { go } from '../router.js';
import { BANK } from '../core/words.js';
import { THEMES, GRADE_NAMES, POS_ZH } from '../data/themes.js';
import { speak } from '../core/speech.js';
import { speakBtn, modal, muteButton } from '../core/ui.js';

export function renderWordBank() {
  let query = '';
  let grade = 0; // 0 = all
  let theme = ''; // '' = all

  const grid = h('div.wb-grid');
  const countEl = h('span.bank-count', { style: { color: 'var(--muted)' } });

  function filtered() {
    const q = query.trim().toLowerCase();
    return BANK.filter((w) => {
      if (grade && w.g !== grade) return false;
      if (theme && !(w.t || []).includes(theme)) return false;
      if (q && !(w.en.toLowerCase().includes(q) || w.zh.includes(query.trim()))) return false;
      return true;
    });
  }

  function renderGrid() {
    const list = filtered();
    clear(grid);
    countEl.textContent = `${list.length} 個單字`;
    list.slice(0, 400).forEach((w) => {
      const card = h(
        'div.wb-card',
        { onclick: () => openWord(w) },
        w.img ? wordPic(w, 'wb-pic') : h('div.wb-pic', emo('🔤')),
        h('div.wb-en', w.en),
        h('div.wb-zh', w.zh),
        h('div.wb-meta', h('span.wb-grade', GRADE_NAMES[w.g]), ' ', (w.t || []).map((t) => (THEMES.find((x) => x.key === t) || {}).name).filter(Boolean)[0] || ''),
      );
      grid.appendChild(card);
    });
    if (list.length > 400) grid.appendChild(h('div.result-note', { style: { color: 'var(--muted)', gridColumn: '1/-1' } }, '只顯示前 400 筆，請用搜尋縮小範圍。'));
  }

  function openWord(w) {
    modal({
      title: w.en,
      body: h(
        'div',
        { style: { textAlign: 'center' } },
        w.img ? wordPic(w, 'prompt-pic') : null,
        h('div.prompt-zh', w.zh),
        w.pos ? h('p.hint', w.pos.split('/').map((p) => POS_ZH[p] || p).join('・')) : null,
        w.s ? h('p', { style: { fontSize: '1.3rem', marginTop: '0.6rem' } }, w.s) : null,
        w.sz ? h('p.hint', w.sz) : null,
        h('div', { style: { marginTop: '0.8rem' } }, speakBtn(w, { label: '發音' }), w.s ? speakBtn(w, { kind: 'sentence', label: '唸句子' }) : null),
      ),
      actions: [{ label: '關閉', primary: true }],
    });
    speak(w);
  }

  function chip(label, active, fn) {
    return h(`button.chip${active ? '.on' : ''}`, { onclick: fn, style: { '--mc': '#3A86FF' } }, label);
  }

  function renderFilters() {
    clear(filters);
    filters.append(
      h('div.chips', chip('全部年級', !grade, () => ((grade = 0), renderFilters(), renderGrid())), [1, 2, 3, 4, 5, 6].map((g) => chip(GRADE_NAMES[g], grade === g, () => ((grade = g), renderFilters(), renderGrid())))),
      h('div.chips.themes', chip('全部主題', !theme, () => ((theme = ''), renderFilters(), renderGrid())), THEMES.map((t) => chip([emo(t.icon), t.name], theme === t.key, () => ((theme = t.key), renderFilters(), renderGrid())))),
    );
  }

  const search = h('input.search-input', { placeholder: '搜尋英文或中文…', oninput: (e) => ((query = e.target.value), renderGrid()) });
  const filters = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '0.5rem' } });

  const el = h(
    'div.screen.plain-screen',
    h('header.plain-header', h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'), h('h2', emo('📚'), '單字庫'), muteButton()),
    h('div.plain-body.allow-scroll', h('div.toolbar', search, countEl), filters, grid),
  );
  renderFilters();
  renderGrid();
  return { el };
}
