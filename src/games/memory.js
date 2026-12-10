import { h, clear, shuffle, sample } from '../core/dom.js';
import { wordPic } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { teamBadge, countdown, burstAt, celebrate } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';

// Card back: the watercolor fawn-forest art over a dark teal gradient (still a proper back if the image
// fails to load). Set inline so the relative URL resolves against the page (base './', file:// builds).
const CARD_BACK = 'url(art/ui/card_back.webp), linear-gradient(160deg, #2c7a70, #0e3f3b)';

// Memory match. Each word becomes two cards (an English card + a picture/Chinese
// card) sharing a key. Teams take turns; a match keeps the turn.
export function startMemory(ctx) {
  const { pool, teams, opts } = ctx;
  const track = answerTracker();
  const T = timers();
  const nPairs = opts.pairs;
  const scores = teams.map(() => 0);
  let turn = 0;
  let firstCard = null;
  let busy = false;
  let matched = 0;
  let destroyed = false;

  // choose words; prefer ones with pictures when pairType needs them
  const needPic = opts.pairType === 'pic';
  let candidates = pool.slice();
  if (needPic) candidates = candidates.filter((w) => w.img);
  if (candidates.length < nPairs) candidates = pool.slice();
  const words = sample(candidates, nPairs);

  const cards = [];
  words.forEach((w, idx) => {
    let mode = opts.pairType;
    if (mode === 'mix') mode = w.img && idx % 2 === 0 ? 'pic' : 'zh';
    if (mode === 'pic' && !w.img) mode = 'zh';
    cards.push({ key: w.id, word: w, kind: 'en' });
    cards.push({ key: w.id, word: w, kind: mode });
  });
  const deck = shuffle(cards);

  // Columns: the count giving the biggest 3:4 cards for the screen shape; the cards themselves are sized in CSS
  // from the board's own box (container query units), so every row always fits on screen.
  const aspect = innerWidth / Math.max(1, innerHeight * 0.85);
  let cols = 1;
  let best = 0;
  for (let c = 1; c <= deck.length; c++) {
    const size = Math.min(aspect / c, (1 / Math.ceil(deck.length / c)) * 0.75);
    if (size > best + 1e-9) [best, cols] = [size, c];
  }
  const rows = Math.ceil(deck.length / cols);
  const shell = ctx.shell();
  const board = h('div.memory-board', { style: { '--cols': cols, '--rows': rows, gridTemplateColumns: `repeat(${cols}, auto)` } });
  const turnBar = h('div.mem-turn');
  shell.body.append(h('div.memory', turnBar, board));

  const els = deck.map((c, i) => {
    const front = h('div.mem-face.mem-front');
    if (c.kind === 'en') front.appendChild(h('span', c.word.en));
    else if (c.kind === 'pic') front.appendChild(wordPic(c.word, 'mem-pic') || h('span', c.word.zh));
    else front.appendChild(h('span', c.word.zh));
    const cardEl = h('div.mem-card', { style: { '--tc': teams[turn].color }, dataset: { i, key: c.key } }, h('div.mem-inner', h('div.mem-face.mem-back', { style: { backgroundImage: CARD_BACK } }), front));
    onTap(cardEl, () => flip(i, cardEl, c));
    board.appendChild(cardEl);
    return cardEl;
  });

  function renderTurn() {
    clear(turnBar);
    if (teams.length > 1 || !teams[0].classWide) {
      teams.forEach((t, i) => {
        const b = teamBadge(t, scores[i]);
        if (i === turn) b.classList.add('on');
        turnBar.appendChild(b);
      });
    } else {
      turnBar.appendChild(h('div.bz-msg', `配對成功 ${matched} / ${nPairs}`));
    }
  }

  function flip(i, el, c) {
    if (busy || el.classList.contains('up') || el.classList.contains('done')) return;
    el.classList.add('up');
    sfx('flip');
    if (c.kind === 'en') speak(c.word);
    if (!firstCard) {
      firstCard = { i, el, c };
      return;
    }
    busy = true;
    const a = firstCard;
    const b = { i, el, c };
    firstCard = null;
    if (a.c.key === b.c.key) {
      T.after(350, () => {
        a.el.classList.add('done');
        b.el.classList.add('done');
        matched++;
        scores[turn]++;
        track.right(c.word);
        sfx('match');
        burstAt(b.el, teams[turn].color);
        renderTurn();
        busy = false;
        if (matched >= nPairs) return win();
        // same team keeps playing on a match
      });
    } else {
      track.wrong(c.word);
      T.after(900, () => {
        a.el.classList.remove('up');
        b.el.classList.remove('up');
        a.el.classList.add('miss');
        b.el.classList.add('miss');
        T.after(250, () => {
          a.el.classList.remove('miss');
          b.el.classList.remove('miss');
        });
        turn = (turn + 1) % teams.length;
        els.forEach((e) => e.style.setProperty('--tc', teams[turn].color));
        sfx('tap');
        renderTurn();
        busy = false;
      });
    }
  }

  function win() {
    celebrate('big');
    ctx.finish({ scores, missed: track.missed, stats: track.stats, delay: 1200 });
  }

  teacherControls({ shell, timer: T, onSkip: null, onEnd: win });

  return {
    el: shell.el,
    mounted: async () => {
      renderTurn();
      await countdown(shell.body);
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      stopSpeech();
    },
  };
}
