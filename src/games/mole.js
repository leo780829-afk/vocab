import { h, clear, shuffle, pick } from '../core/dom.js';
import { emo, wordPic } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech, audioUsable } from '../core/speech.js';
import { speakBtn, teamBadge, countdown, burstAt, celebrate } from '../core/ui.js';
import { pickDistractors } from '../core/words.js';
import { answerTracker, timers, teamTurns } from './common.js';

const HOLES = 6;
const SPEED = { slow: 2600, normal: 1800, fast: 1100 };

// Hear/See a word, then whack the mole holding the matching answer.
export function startMole(ctx) {
  const { pool, teams, opts } = ctx;
  const track = answerTracker();
  const T = timers();
  const scores = teams.map(() => 0);
  const classMode = teams.length === 1;
  let turn = 0;
  let round = 0;
  const roundWords = Array.from({ length: opts.rounds }, () => pick(pool));
  let target = null;
  let moles = [];
  let solved = false;
  let destroyed = false;

  // "listen" rounds need working sound: decided at the start of every round, and switched to the Chinese clue at once
  // if the teacher mutes (or the speaker breaks) in the middle of a round.
  let useListen = false;
  const wantsListen = () => opts.prompt === 'listen' && audioUsable();
  const showPic = opts.label === 'pic' || (opts.label === 'auto' && (ctx.cfg.maxGrade || 3) <= 2);

  const shell = ctx.shell();
  const head = h('div.mole-head');
  const field = h('div.mole-field');
  shell.body.append(h('div.mole-game', head, field));

  const holeEls = Array.from({ length: HOLES }, () => {
    const mole = h('div.mole');
    const hole = h('div.mole-hole', mole);
    const hp = { hole, mole, word: null, up: false };
    onTap(mole, () => whack(hp));
    return hp;
  });
  field.append(...holeEls.map((x) => x.hole));

  function fillMole(hp) {
    clear(hp.mole);
    const sign = h('div.mole-sign');
    if (showPic && hp.word.img) sign.appendChild(wordPic(hp.word, 'mole-pic', { blankSign: !useListen }));
    else sign.appendChild(h('span', hp.word.en));
    hp.mole.append(h('div.mole-body', emo('🐹')), sign);
  }

  const onSoundChange = () => {
    if (!useListen || audioUsable() || destroyed) return;
    useListen = false;
    stopSpeech();
    if (target) { holeEls.forEach((hp) => hp.word && fillMole(hp)); renderHead(); }
  };
  document.addEventListener('settings-changed', onSoundChange);
  document.addEventListener('audio-availability-changed', onSoundChange);

  function setStatus() {
    shell.setStatus(`第 ${Math.min(round, opts.rounds)} / ${opts.rounds} 題`);
  }

  function renderHead() {
    clear(head);
    if (!classMode) teams.forEach((t, i) => {
      const b = teamBadge(t, scores[i]);
      if (i === turn) b.classList.add('on');
      head.appendChild(b);
    });
    if (useListen) head.append(speakBtn(target, { big: false, label: '再聽一次' }));
    else head.append(h('div.bz-msg', target.zh));
  }

  function newRound() {
    T.clearAll();
    if (round >= opts.rounds) return flow.roundEnd();
    round++;
    setStatus();
    solved = false;
    useListen = wantsListen();
    target = roundWords[round - 1];
    const distractors = pickDistractors(target, HOLES - 1, pool, { needImg: showPic });
    const words = shuffle([target, ...distractors]).slice(0, HOLES);
    while (words.length < HOLES) words.push(pick(pool));
    holeEls.forEach((hp, i) => {
      hp.word = words[i];
      fillMole(hp);
      hp.mole.className = 'mole';
      hp.mole.dataset.correct = hp.word.id === target.id ? '1' : '0';
      hp.up = false;
    });
    renderHead();
    if (useListen) T.after(300, () => speak(target));
    bob();
  }

  function bob() {
    holeEls.forEach((hp) => {
      const cycle = () => {
        if (solved || destroyed) return;
        hp.up = !hp.up;
        hp.mole.classList.toggle('up', hp.up);
        T.after(SPEED[opts.speed] * (0.5 + Math.random()), cycle);
      };
      T.after(Math.random() * SPEED[opts.speed], cycle);
    });
  }

  function whack(hp) {
    if (solved || !hp.up) return;
    if (hp.word.id === target.id) {
      solved = true;
      T.clearAll();
      scores[turn]++;
      track.right(target);
      sfx('whack');
      sfx('correct');
      setTimeout(() => sfx('point'), 260);
      const splat = h('div.mole-splat', '💥');
      hp.hole.appendChild(splat);
      burstAt(hp.hole, teams[turn].color);
      renderHead();
      T.after(1100, () => {
        splat.remove();
        newRound();
      });
    } else {
      track.wrong(target);
      sfx('wrong');
      hp.mole.classList.add('bonked');
      hp.hole.classList.add('shake');
      T.after(400, () => hp.hole.classList.remove('shake'));
    }
  }

  const flow = teamTurns({ shell, teams, scores, timer: T, onStart: (i) => { turn = i; round = 0; newRound(); }, onSkip: () => { solved = true; T.clearAll(); newRound(); }, onEnd: end });

  function end() {
    const best = Math.max(...scores);
    if (best > 0) celebrate('small');
    ctx.finish({ scores, missed: track.missed, stats: track.stats, note: classMode ? `答對 ${scores[0]} 題` : null, delay: 400 });
  }

  return {
    el: shell.el,
    mounted: async () => {
      if (!destroyed) flow.intro();
    },
    destroy: () => {
      destroyed = true;
      document.removeEventListener('settings-changed', onSoundChange);
      document.removeEventListener('audio-availability-changed', onSoundChange);
      T.clearAll();
      stopSpeech();
    },
  };
}
