import { h, clear, shuffle } from '../core/dom.js';
import { emo, wordPic } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { iconBtn, speakBtn } from '../core/ui.js';
import { POS_ZH } from '../data/themes.js';
import { timers } from './common.js';

// Teaching flashcards: big picture / word / meaning / sentence, flip & navigate.
export function startFlashcards(ctx) {
  const { pool, opts } = ctx;
  const cards = shuffle(pool);
  const T = timers();
  let i = 0;
  let flipped = false;
  let auto = false;
  let destroyed = false;

  const shell = ctx.shell();
  const card = h('div.flash-card');
  const count = h('div.flash-count');
  const autoBtn = iconBtn('▶️', '自動', () => toggleAuto());

  function render() {
    const w = cards[i];
    clear(card);
    const front = opts.front;
    const showPic = flipped ? !!w.img : front === 'pic' && w.img;
    const showEn = flipped || front === 'en';
    const showZh = flipped || front === 'zh';
    // front = picture: a sign card would print the Chinese answer before the flip -> blank sign
    if (showPic) card.appendChild(wordPic(w, 'flash-pic', { blankSign: !flipped && front === 'pic' }));
    else if (front === 'pic') card.appendChild(h('div.flash-en', w.en));
    if (showEn) card.appendChild(h('div.flash-en', w.en));
    if (flipped && w.pos) card.appendChild(h('div.flash-pos', (w.pos.split('/').map((p) => POS_ZH[p] || p).join('・'))));
    if (showZh) card.appendChild(h('div.flash-zh', w.zh));
    if (flipped && w.s) card.appendChild(h('div.flash-sentence', w.s));
    card.appendChild(speakBtn(w, { big: false, label: '發音' }));
    card.appendChild(h('div.flash-flip-hint', flipped ? '點卡片翻回正面' : '點卡片看答案'));
    count.textContent = `${i + 1} / ${cards.length}`;
    if (!flipped && (front === 'pic' || front === 'en')) speak(w);
  }

  function flip() {
    flipped = !flipped;
    sfx('flip');
    render();
  }
  function go(d) {
    stopSpeech();
    i = (i + d + cards.length) % cards.length;
    flipped = false;
    sfx('tap');
    render();
  }
  function toggleAuto() {
    auto = !auto;
    clear(autoBtn);
    autoBtn.appendChild(emo(auto ? '⏸️' : '▶️'));
    autoBtn.appendChild(h('span.icon-btn-label', auto ? '暫停' : '自動'));
    if (auto) loop();
    else T.clearAll();
  }
  function loop() {
    T.clearAll();
    const step = () => {
      if (!auto) return;
      if (!flipped) {
        flip();
        T.after((opts.autoplay || 4) * 700, step);
      } else {
        go(1);
        T.after((opts.autoplay || 4) * 1000, step);
      }
    };
    T.after((opts.autoplay || 4) * 700, step);
  }

  onTap(card, flip);
  const nav = h(
    'div.flash-nav',
    h('button.btn.big', { onclick: () => go(-1) }, '‹'),
    count,
    h('button.btn.big', { onclick: () => go(1) }, '›'),
    opts.autoplay ? autoBtn : null,
  );
  shell.body.append(h('div.flashcards', card, nav));

  return {
    el: shell.el,
    mounted: () => {
      render();
      if (opts.autoplay) toggleAuto();
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      stopSpeech();
    },
  };
}
