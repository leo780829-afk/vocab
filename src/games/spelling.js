import { h, clear, shuffle, pick } from '../core/dom.js';
import { emo, wordPic } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { speakBtn, teamBadge, countdown, celebrate, burstAt } from '../core/ui.js';
import { answerTracker, timers, teamTurns } from './common.js';

const ALPHA = 'abcdefghijklmnopqrstuvwxyz';

// Spell the word. Letter tiles (in order) or a 26-letter keyboard (hangman).
// Wrong guesses pop balloons; when they're all gone the game ends.
export function startSpelling(ctx) {
  const { pool, teams, opts } = ctx;
  const track = answerTracker();
  const T = timers();
  const scores = teams.map(() => 0);
  const classMode = teams.length === 1;
  const difficulty = opts.difficulty || 'normal';
  const maxLives = { easy: 7, normal: 5, hard: 3 }[difficulty];
  const lives = teams.map(() => maxLives);
  let placed = [];
  let turn = 0;
  let round = 0;
  let word = null;
  let letters = [];
  let filled = 0;
  let revealed = [];
  let destroyed = false;
  let busy = false;

  // only spellable words (letters only)
  const words = shuffle(pool.filter((w) => /^[a-z]+$/i.test(w.en) && w.en.length >= 2 && w.en.length <= 12));
  if (!words.length) words.push(...pool);
  if (difficulty === 'hard') words.sort((a, b) => b.en.length - a.en.length || (b.g || 0) - (a.g || 0));

  const shell = ctx.shell();
  const balloons = h('div.balloons');
  const clue = h('div.prompt-main');
  const slots = h('div.spell-slots');
  const input = h('div.tiles');
  const head = h('div.mem-turn');
  const actions = h('div.spell-actions');
  const stage = h('div.spell-stage', head, balloons, clue, slots, input, actions);
  shell.body.append(h('div.spelling', stage));

  function renderLives() {
    clear(balloons);
    for (let i = 0; i < maxLives; i++) {
      const b = h('div.balloon', emo(i < lives[turn] ? '🎈' : '💨'));
      if (i >= lives[turn]) b.classList.add('gone');
      balloons.appendChild(b);
    }
  }

  function renderHead() {
    clear(head);
    teams.forEach((t, i) => {
      const b = teamBadge(t, scores[i]);
      b.dataset.lives = lives[i];
      b.append(emo('🎈'), h('span', ` ${lives[i]} / ${maxLives}`));
      if (i === turn) b.classList.add('on');
      head.appendChild(b);
    });
  }

  function newRound() {
    if (round >= opts.rounds || lives[turn] <= 0) return flow.roundEnd();
    round++;
    shell.setStatus(`第 ${round} / ${opts.rounds} 字・${{ easy: '簡單', normal: '普通', hard: '困難' }[difficulty]}`);
    busy = false;
    word = words[(round - 1) % words.length];
    stage.dataset.answer = word.en;
    stage.dataset.style = opts.style;
    const target = word.en.toLowerCase();
    filled = 0;
    revealed = target.split('').map((ch) => (ch === ' ' ? ' ' : null));
    if (difficulty === 'easy') revealed[0] = target[0];
    placed = [];
    clear(clue);
    if (word.img) clue.appendChild(wordPic(word, 'prompt-pic small'));
    clue.append(h('div.prompt-zh', word.zh), speakBtn(word, { label: '聽發音' }));
    renderHead();
    renderSlots();
    renderTiles();
    clear(actions);
    const undo = h('button.btn.big', '↩ 復原');
    const reset = h('button.btn.big', '清除');
    const confirm = h('button.btn.primary.big', '確認');
    onTap(undo, () => { const entry = placed.pop(); if (entry) { revealed[entry.idx] = null; entry.tile.classList.remove('used'); renderSlots(); } });
    onTap(reset, () => { while (placed.length) { const entry = placed.pop(); revealed[entry.idx] = null; entry.tile.classList.remove('used'); } renderSlots(); });
    onTap(confirm, submit);
    actions.append(undo, reset, confirm);
    T.after(200, () => speak(word));
  }

  function renderSlots() {
    clear(slots);
    const target = word.en.toLowerCase();
    [...target].forEach((ch, i) => {
      if (ch === ' ') return slots.appendChild(h('div.slot.space'));
      const s = h('div.slot', revealed[i] ? revealed[i].toUpperCase() : '');
      onTap(s, () => { const at = placed.findIndex(e => e.idx === i); if (at >= 0 && !busy) { placed[at].tile.classList.remove('used'); placed.splice(at, 1); revealed[i] = null; renderSlots(); } });
      if (revealed[i]) s.classList.add('filled');
      slots.appendChild(s);
    });
  }

  function renderTiles() {
    clear(input);
    const target = word.en.toLowerCase().replace(/ /g, '');
    const needed = target.split('').filter((_, i) => !revealed[i]);
    const extra = { easy: 0, normal: 2, hard: 4 }[difficulty];
    letters = shuffle([...needed, ...Array.from({ length: extra }, () => pick(ALPHA.split('')))]);
    letters.forEach((ch) => {
      const t = h('button.tile', ch.toUpperCase());
      onTap(t, () => tapTile(ch, t));
      input.appendChild(t);
    });
  }

  function nextBlank() {
    const target = word.en.toLowerCase();
    for (let i = 0; i < target.length; i++) if (target[i] !== ' ' && !revealed[i]) return i;
    return -1;
  }

  function tapTile(ch, tileEl) {
    if (busy || tileEl.classList.contains('used')) return;
    const idx = nextBlank();
    if (idx < 0) return;
    revealed[idx] = ch;
    placed.push({ idx, tile: tileEl });
    tileEl.classList.add('used');
    sfx('tap');
    renderSlots();
  }

  function submit() {
    if (busy || nextBlank() >= 0) return;
    const target = word.en.toLowerCase();
    if (revealed.join('') === target) return solved();
    [...slots.children].forEach((slot, i) => { if (revealed[i] !== target[i]) slot.classList.add('wrong-key'); });
    loseLife();
  }

  function loseLife() {
    lives[turn]--;
    sfx('wrong');
    sfx('balloon');
    renderLives();
    renderHead();
    track.wrong(word);
    if (lives[turn] <= 0) {
      busy = true;
      revealed = word.en.toLowerCase().split(''); renderSlots();
      T.after(1600, () => flow.roundEnd());
    }
  }

  function solved() {
    busy = true;
    scores[turn]++;
    track.right(word);
    sfx('correct');
    burstAt(slots, teams[turn].color);
    renderHead();
    T.after(1200, newRound);
  }

  const flow = teamTurns({ shell, teams, scores, timer: T, onStart: (i) => { turn = i; round = 0; renderLives(); newRound(); }, onSkip: () => { T.clearAll(); newRound(); }, onEnd: end });

  function end() {
    if (Math.max(...scores) > 0) celebrate('small');
    ctx.finish({ scores, missed: track.missed, stats: track.stats, note: classMode ? `拼對 ${scores[0]} 個字` : null, delay: 400 });
  }

  return {
    el: shell.el,
    mounted: async () => {
      renderLives();
      if (!destroyed) flow.intro();
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      stopSpeech();
    },
  };
}
