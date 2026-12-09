import { h, clear } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech, holdTimer } from '../core/speech.js';
import { questionSource, QTYPES } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, markCorrect, answerCaption, timerBar, countdown, celebrate } from '../core/ui.js';
import { onTap } from '../core/touch.js';
import { answerTracker, timers, teacherControls } from './common.js';

// Whole-class quick quiz. Also the review-round mode (source = wrong words).
export function startQuiz(ctx) {
  const { cfg, pool, opts } = ctx;
  const src = questionSource(pool, { types: cfg.types, allowAudio: true });
  const track = answerTracker();
  const T = timers();
  let round = 0;
  let right = 0;
  let q = null;
  let answered = false;
  let destroyed = false;

  const shell = ctx.shell();
  const qTimer = timerBar();
  const releaseHold = holdTimer(qTimer);
  const stage = h('section.bz-stage');
  const msg = h('div.bz-msg');
  shell.body.append(h('div.buzzer', stage));
  let optButtons = [];

  function setStatus() {
    shell.setStatus(h('span', `第 ${Math.min(round, opts.rounds)} / ${opts.rounds} 題　`, emo('✅'), ` ${right}`));
  }

  function next() {
    T.clearAll();
    stopSpeech();
    if (round >= opts.rounds) return end();
    round++;
    setStatus();
    q = src.next();
    answered = false;
    clear(stage);
    const wrap = h(`div.options.n${q.options.length}${q.options[0].img ? '.pics' : ''}`);
    optButtons = q.options.map((o, i) => {
      const b = renderOption(o);
      onTap(b, () => choose(i, b));
      wrap.appendChild(b);
      return b;
    });
    markCorrect(optButtons, q);
    msg.textContent = '';
    stage.append(qTimer.el, renderPrompt(q), wrap, msg);
    if (QTYPES[q.type].audio) T.after(250, () => speak(q.word));
    qTimer.start(opts.timer, () => resolve(-1));
  }

  function choose(i) {
    if (answered) return;
    resolve(i);
  }

  function resolve(idx) {
    if (answered) return;
    answered = true;
    qTimer.stop();
    const correct = idx === q.correct;
    revealOptions(optButtons, q, idx);
    if (correct) {
      right++;
      track.right(q.word);
      sfx('correct');
      msg.textContent = '答對了！';
    } else {
      track.wrong(q.word);
      sfx('wrong');
      msg.textContent = idx < 0 ? '時間到！' : '再想想～ 正確答案是：';
    }
    msg.after(answerCaption(q.word));
    speak(q.word);
    setStatus();
    T.after(correct ? 1500 : 2300, next);
  }

  function end() {
    T.clearAll();
    qTimer.stop();
    if (right >= opts.rounds * 0.6) celebrate(right === opts.rounds ? 'big' : 'small');
    ctx.finish({ scores: [], stats: track.stats, missed: track.missed, note: `答對 ${right} / ${opts.rounds} 題`, delay: 400 });
  }

  teacherControls({ shell, timer: T, onSkip: next, onEnd: end, onPause: () => qTimer.pause(), onResume: () => { if (!answered) qTimer.resume(); } });

  return {
    el: shell.el,
    mounted: async () => {
      await countdown(shell.body);
      if (!destroyed) next();
    },
    destroy: () => {
      destroyed = true;
      releaseHold();
      T.clearAll();
      qTimer.stop();
    },
  };
}
