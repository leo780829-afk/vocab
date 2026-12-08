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
  let lives = opts.lives;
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

  const shell = ctx.shell();
  const balloons = h('div.balloons');
  const clue = h('div.prompt-main');
  const slots = h('div.spell-slots');
  const input = h('div.tiles');
  const head = h('div.mem-turn');
  const stage = h('div.spell-stage', head, balloons, clue, slots, input);
  shell.body.append(h('div.spelling', stage));

  function renderLives() {
    clear(balloons);
    for (let i = 0; i < opts.lives; i++) {
      const b = h('div.balloon', emo(i < lives ? '🎈' : '💨'));
      if (i >= lives) b.classList.add('gone');
      balloons.appendChild(b);
    }
  }

  function renderHead() {
    clear(head);
    if (!classMode) teams.forEach((t, i) => {
      const b = teamBadge(t, scores[i]);
      if (i === turn) b.classList.add('on');
      head.appendChild(b);
    });
  }

  function newRound() {
    if (round >= opts.rounds || lives <= 0) return flow.roundEnd();
    round++;
    shell.setStatus(`第 ${round} / ${opts.rounds} 字`);
    busy = false;
    word = words[(round - 1) % words.length];
    stage.dataset.answer = word.en;
    stage.dataset.style = opts.style;
    const target = word.en.toLowerCase();
    filled = 0;
    revealed = target.split('').map((ch) => (ch === ' ' ? ' ' : null));
    if (opts.hint === 'first') revealed[0] = target[0];
    clear(clue);
    if (word.img) clue.appendChild(wordPic(word, 'prompt-pic small'));
    clue.append(h('div.prompt-zh small', word.zh), speakBtn(word, { label: '聽發音' }));
    renderHead();
    renderSlots();
    if (opts.style === 'tiles') renderTiles();
    else renderKeyboard();
    T.after(200, () => speak(word));
  }

  function renderSlots() {
    clear(slots);
    const target = word.en.toLowerCase();
    [...target].forEach((ch, i) => {
      if (ch === ' ') return slots.appendChild(h('div.slot.space'));
      const s = h('div.slot', revealed[i] ? revealed[i].toUpperCase() : '');
      if (revealed[i]) s.classList.add('filled');
      slots.appendChild(s);
    });
  }

  function renderTiles() {
    clear(input);
    const target = word.en.toLowerCase().replace(/ /g, '');
    letters = shuffle(target.split(''));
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
    if (busy) return;
    const idx = nextBlank();
    if (idx < 0) return;
    const target = word.en.toLowerCase();
    if (target[idx] === ch) {
      revealed[idx] = ch;
      tileEl.classList.add('used');
      sfx('tap');
      renderSlots();
      if (nextBlank() < 0) return solved();
    } else {
      loseLife();
      tileEl.classList.add('wrong-key');
      T.after(500, () => tileEl.classList.remove('wrong-key', 'used'));
    }
  }

  function renderKeyboard() {
    clear(input);
    [...ALPHA].forEach((ch) => {
      const t = h('button.tile', ch.toUpperCase());
      onTap(t, () => guessLetter(ch, t));
      input.appendChild(t);
    });
  }

  function guessLetter(ch, tileEl) {
    if (busy || tileEl.classList.contains('used') || tileEl.classList.contains('wrong-key')) return;
    const target = word.en.toLowerCase();
    if (target.includes(ch)) {
      let any = false;
      [...target].forEach((c, i) => {
        if (c === ch) {
          revealed[i] = ch;
          any = true;
        }
      });
      tileEl.classList.add('used');
      sfx('tap');
      renderSlots();
      if (!revealed.some((r, i) => target[i] !== ' ' && !r)) return solved();
    } else {
      tileEl.classList.add('wrong-key');
      loseLife();
    }
  }

  function loseLife() {
    lives--;
    sfx('wrong');
    sfx('balloon');
    renderLives();
    track.wrong(word);
    if (lives <= 0) {
      busy = true;
      T.after(900, () => flow.roundEnd());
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

  const flow = teamTurns({ shell, teams, scores, timer: T, onStart: (i) => { turn = i; round = 0; lives = opts.lives; renderLives(); newRound(); }, onSkip: () => { T.clearAll(); newRound(); }, onEnd: end });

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
