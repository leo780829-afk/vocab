import { h, clear, shuffle, sample } from '../core/dom.js';
import { emo, wordPic } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { speakBtn, countdown, celebrate, burstAt } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';

// Team bingo. Each team has its own card; the app calls words aloud and teams
// tap the matching cell on their own card (true simultaneous multi-touch).
export function startBingo(ctx) {
  const { pool, teams, opts } = ctx;
  const track = answerTracker();
  const T = timers();
  const size = opts.size;
  const perCard = size * size;
  const scores = teams.map(() => 0);
  let called = [];
  let current = null;
  let queue = [];
  let destroyed = false;
  let over = false;
  let started = false;

  const cellMode = opts.cell === 'auto' ? ((ctx.cfg.maxGrade || 3) <= 2 ? 'pic' : 'en') : opts.cell;

  const shell = ctx.shell();
  const callWord = h('div.bingo-call');
  const calledWrap = h('div.bingo-called');
  const nextBtn = h('button.btn.primary.big', { onclick: callNext }, emo('📣'), h('span', '叫下一個'));
  const force = h('button.btn.primary.big', { onclick: begin }, '老師強制開始');
  const top = h('div.bingo-top', callWord, opts.auto ? null : nextBtn, force);
  nextBtn.hidden = true;
  callWord.textContent = '各隊洗牌並準備';
  const cardsWrap = h('div.bingo-cards', { style: { gridTemplateColumns: `repeat(${teams.length}, 1fr)` } });
  shell.body.append(h('div.bingo', top, cardsWrap, calledWrap));

  const cardWords = sample(pool, perCard);
  const cards = teams.map((t, i) => makeCard(t, i));

  function makeCard(team, ti) {
    const words = shuffle(cardWords);
    const grid = h('div.bc-grid', { style: { gridTemplateColumns: `repeat(${size}, 1fr)`, gridTemplateRows: `repeat(${size}, 1fr)` } });
    const cells = words.map((w, idx) => {
      const cell = h('div.bc-cell', { dataset: { idx, wid: w.id } });
      if (cellMode === 'pic' && w.img) cell.appendChild(wordPic(w, 'bc-pic'));
      else cell.appendChild(h('span', cellMode === 'zh' ? w.zh : w.en));
      onTap(cell, () => mark(ti, idx));
      grid.appendChild(cell);
      return { el: cell, word: w, marked: false };
    });
    const shuffleBtn = h('button.btn.big.bc-shuffle', emo('🔀'), h('span', ' 洗牌'));
    const readyBtn = h('button.btn.primary.big.bc-ready', '準備好了');
    const el = h('div.bingo-card', { style: { '--tc': team.color } }, h('div.bc-head', emo(team.emoji), team.name), grid, h('div.bc-actions', shuffleBtn, readyBtn));
    onTap(shuffleBtn, () => { if (started || readyBtn.disabled) return; const previous = cells.map(c => c.word); let order = shuffle(previous); if (order.every((w, j) => w.id === previous[j].id) && order.length > 1) order = [...order.slice(1), order[0]]; cells.forEach((c, j) => { c.word = order[j]; c.el.dataset.wid = order[j].id; clear(c.el); if (cellMode === 'pic' && order[j].img) c.el.appendChild(wordPic(order[j], 'bc-pic')); else c.el.appendChild(h('span', cellMode === 'zh' ? order[j].zh : order[j].en)); }); grid.classList.remove('reshuffle'); void grid.offsetWidth; grid.classList.add('reshuffle'); });
    onTap(readyBtn, () => { readyBtn.disabled = true; readyBtn.textContent = '已準備'; if (cards.every(c => c.readyBtn.disabled)) begin(); });
    cardsWrap.appendChild(el);
    return { team, el, cells, readyBtn, lines: 0 };
  }

  function begin() {
    if (started) return;
    started = true; force.remove(); nextBtn.hidden = false;
    cards.forEach(c => c.el.querySelector('.bc-actions').remove());
    callNext();
    if (opts.auto) T.every(opts.auto * 1000, callNext);
  }

  function renderCalled() {
    clear(calledWrap);
    called.slice(-14).forEach((w) => calledWrap.appendChild(h('span.called-chip', w.en)));
  }

  function callNext() {
    if (over || !started) return;
    if (!queue.length) {
      const all = new Map();
      cards.forEach((c) => c.cells.forEach((cell) => all.set(cell.word.id, cell.word)));
      queue = shuffle([...all.values()].filter((w) => !called.find((c) => c.id === w.id)));
    }
    if (!queue.length) return end(-1);
    current = queue.pop();
    called.push(current);
    callWord.dataset.call = current.id;
    sfx('drum');
    clear(callWord);
    callWord.append(h('div.big', current.en), h('div', current.zh), speakBtn(current, { label: '再聽' }));
    speak(current);
    renderCalled();
  }

  function mark(ti, idx) {
    if (over || !started) return;
    const card = cards[ti];
    const cell = card.cells[idx];
    if (cell.marked) return;
    const isCalled = called.find((w) => w.id === cell.word.id);
    if (!isCalled) {
      sfx('wrong');
      cell.el.classList.add('bad');
      T.after(400, () => cell.el.classList.remove('bad'));
      return;
    }
    cell.marked = true;
    cell.el.classList.add('marked');
    sfx('stamp');
    track.right(cell.word);
    const lines = countLines(card);
    if (lines > card.lines) {
      card.lines = lines;
      scores[ti] = lines;
      sfx('bingo');
      burstAt(cell.el, card.team.color);
      if (lines >= opts.lines) return end(ti);
    }
  }

  function countLines(card) {
    const m = card.cells.map((c) => c.marked);
    const at = (r, c) => m[r * size + c];
    let lines = 0;
    for (let r = 0; r < size; r++) if (Array.from({ length: size }, (_, c) => at(r, c)).every(Boolean)) lines++;
    for (let c = 0; c < size; c++) if (Array.from({ length: size }, (_, r) => at(r, c)).every(Boolean)) lines++;
    if (Array.from({ length: size }, (_, i) => at(i, i)).every(Boolean)) lines++;
    if (Array.from({ length: size }, (_, i) => at(i, size - 1 - i)).every(Boolean)) lines++;
    return lines;
  }

  function end(winner) {
    if (over) return;
    over = true;
    T.clearAll();
    if (winner >= 0) {
      cards[winner].el.classList.add('won');
      scores[winner] = Math.max(scores[winner], opts.lines) + 2; // bonus for the win
      celebrate('big');
    }
    ctx.finish({
      scores,
      winner,
      missed: track.missed,
      stats: track.stats,
      note: winner >= 0 ? `${teams[winner].name} 賓果！連成 ${opts.lines} 線 🎉` : '單字叫完了！',
      delay: 1400,
    });
  }

  teacherControls({ shell, timer: T, onSkip: callNext, onEnd: () => end(-1) });

  return {
    el: shell.el,
    mounted: async () => {
      // Each team chooses its layout before the first call.
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      stopSpeech();
    },
  };
}
