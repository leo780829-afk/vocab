import { h, clear, uid } from '../core/dom.js';
import { emo, emojiFile } from '../core/emoji.js';
import { go } from '../router.js';
import { getState, saveCustomList, deleteCustomList } from '../core/store.js';
import { findBankWord } from '../core/words.js';
import { modal, toast, confirmDialog } from '../core/ui.js';

// Parse pasted text / CSV into [{en, zh, emoji}]. One word per line.
// Accepts "word", "word,meaning", "word,meaning,emoji" (comma or tab separated).
// Auto-fills meaning/emoji from the bank when the word is known.
function parseList(text) {
  const out = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/\t|,/).map((s) => s.trim());
    const en = parts[0];
    if (!en) continue;
    let zh = parts[1] || '';
    let emoji = parts[2] || '';
    const b = findBankWord(en);
    if (b) {
      if (!zh) zh = b.zh;
      if (!emoji && b.e) emoji = b.e;
    }
    out.push({ en, zh, emoji });
  }
  return out;
}

export function renderLists() {
  const body = h('div.plain-body.allow-scroll');

  function render() {
    const st = getState();
    clear(body);
    body.append(
      h('div.toolbar', h('button.btn.primary', { onclick: () => editList(null) }, emo('➕'), h('span', '新增單字表'))),
      h('p.hint', '把單字貼上即可（每行一個）。格式可以是「word」、「word,中文」或「word,中文,emoji」。認得的字會自動補上中文與圖案。建立後可在任何遊戲的「單字來源」選用。'),
    );
    if (!st.customLists.length) {
      body.append(h('div.result-note', { style: { color: 'var(--muted)', marginTop: '1rem' } }, '還沒有自訂單字表。'));
    }
    st.customLists.forEach((l) => {
      body.append(
        h(
          'div.row-card',
          h('div.grow', h('b', l.name), h('br'), h('small', `${l.words.length} 個單字・${l.words.map((w) => w.en).slice(0, 6).join('、')}${l.words.length > 6 ? '…' : ''}`)),
          h(
            'div.row-actions',
            h('button.btn.small', { onclick: () => go('setup', { mode: 'quiz', preset: { source: { type: 'custom', listId: l.id } } }) }, '▶ 開始'),
            h('button.btn.small', { onclick: () => editList(l) }, '編輯'),
            h('button.btn.small.danger', { onclick: async () => (await confirmDialog(`刪除單字表「${l.name}」？`, { danger: true, ok: '刪除' })) && (deleteCustomList(l.id), render()) }, '刪除'),
          ),
        ),
      );
    });
  }

  function editList(list) {
    const nameIn = h('input.text-input', { value: list ? list.name : '', placeholder: '單字表名稱（例如：第五課）', style: { width: '100%', marginBottom: '0.6rem' } });
    const textIn = h('textarea.text-input', { placeholder: 'apple,蘋果,🍎\nbanana\nrun,跑步' }, list ? list.words.map((w) => [w.en, w.zh, w.emoji].filter(Boolean).join(',')).join('\n') : '');
    const preview = h('p.hint');
    const updatePreview = () => {
      const ws = parseList(textIn.value);
      preview.textContent = `將建立 ${ws.length} 個單字`;
    };
    textIn.addEventListener('input', updatePreview);
    updatePreview();
    modal({
      title: list ? '編輯單字表' : '新增單字表',
      wide: true,
      body: h('div', nameIn, textIn, preview),
      actions: [
        { label: '取消' },
        {
          label: '儲存',
          primary: true,
          onClick: () => {
            const words = parseList(textIn.value);
            if (!words.length) {
              toast('請至少輸入一個單字');
              return false;
            }
            const name = nameIn.value.trim() || '我的單字表';
            saveCustomList({ id: list ? list.id : uid(), name, words, created: list ? list.created : Date.now() });
            render();
          },
        },
      ],
    });
  }

  const el = h('div.screen.plain-screen', h('header.plain-header', h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'), h('h2', emo('✏️'), '自訂單字表')), body);
  render();
  return { el };
}
