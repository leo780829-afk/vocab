import { h, clear, shuffle, pick, flash } from '../core/dom.js';
import { emo, wordPic } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { speakBtn, teamBadge, countdown, celebrate, burstAt } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';

const ALPHA = 'abcdefghijklmnopqrstuvwxyz';

// Spell the word. Letter tiles (in order).
// Teams ALTERNATE one word at a time (A, B, A, B … / all teams in a cycle). Every team gets `rounds` words and its own balloons;
// a wrong spelling pops a balloon, shows the answer and passes the turn. A team with no balloons left is skipped.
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
  let turn = -1;
  let round = 0; // words asked so far, over all teams
  const asked = teams.map(() => 0); // words asked per team
  const rightN = teams.map(() => 0);
  let justSwitched = false;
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
  const banner = h('div.spell-turn-banner');
  shell.body.append(h('div.spelling', stage, banner));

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
      if (i === turn) b.classList.add('on', ...(justSwitched ? ['switched'] : []));
      if (lives[i] <= 0) b.classList.add('out');
      if (i === turn && teams.length > 1) b.append(h('span.tb-turn', '輪到我'));
      head.appendChild(b);
    });
  }

  // next team in the cycle that still has balloons and words left (null = game over)
  function nextTeam(from) {
    for (let k = 1; k <= teams.length; k++) {
      const i = (from + k + teams.length) % teams.length;
      if (lives[i] > 0 && asked[i] < opts.rounds) return i;
    }
    return null;
  }

  function nextTurn() {
    const i = nextTeam(turn);
    if (i == null) return end();
    const changed = i !== turn;
    turn = i;
    asked[i]++;
    renderLives();
    justSwitched = changed && teams.length > 1;
    if (justSwitched) showBanner(i);
    newRound();
  }

  function showBanner(i) {
    const t = teams[i];
    clear(banner);
    banner.style.setProperty('--tc', t.color);
    banner.append(emo(t.emoji), h('span', ` 輪到 ${t.name}！`));
    flash(banner, 'show', 1500);
  }

  function newRound() {
    round++;
    shell.setStatus(teams.length > 1 ? `${teams[turn].name} 第 ${asked[turn]} / ${opts.rounds} 字・${{ easy: '簡單', normal: '普通', hard: '困難' }[difficulty]}` : `第 ${round} / ${opts.rounds} 字・${{ easy: '簡單', normal: '普通', hard: '困難' }[difficulty]}`);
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
    justSwitched = false;
    renderSlots();
    renderTiles();
    clear(actions);
    const undo = h('button.btn.big', '↩ 復原');
    const reset = h('button.btn.big', '清除');
    const confirm = h('button.btn.primary.big', '確認');
    onTap(undo, () => { if (busy) return; const entry = placed.pop(); if (entry) { revealed[entry.idx] = null; entry.tile.classList.remove('used'); renderSlots(); } });
    onTap(reset, () => { if (busy) return; while (placed.length) { const entry = placed.pop(); revealed[entry.idx] = null; entry.tile.classList.remove('used'); } renderSlots(); });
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
    if (classMode && lives[turn] > 0) return; // whole class: keep trying the same word
    // a team: show the answer, then the turn passes on
    busy = true;
    revealed = word.en.toLowerCase().split('');
    renderSlots();
    T.after(1600, nextTurn);
  }

  function solved() {
    busy = true;
    scores[turn]++;
    rightN[turn]++;
    track.right(word);
    sfx('correct');
    setTimeout(() => sfx('point'), 260);
    burstAt(slots, teams[turn].color);
    renderHead();
    T.after(1200, nextTurn);
  }

  teacherControls({ shell, timer: T, onSkip: () => { if (turn < 0) return; T.clearAll(); asked[turn]--; nextTurn(); }, onEnd: end });

  function end() {
    T.clearAll();
    if (Math.max(...scores) > 0) celebrate('small');
    const notes = teams.map((_, i) => `拼對 ${rightN[i]} / ${asked[i]} 個字・剩 ${lives[i]} 顆氣球`);
    ctx.finish({ scores, missed: track.missed, stats: track.stats, note: classMode ? `拼對 ${scores[0]} 個字` : '兩隊輪流拼字，一人一題！', teamNotes: classMode ? null : notes, delay: 400 });
  }

  return {
    el: shell.el,
    mounted: async () => {
      if (destroyed) return;
      await countdown(shell.body);
      if (!destroyed) nextTurn();
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      stopSpeech();
    },
  };
}
