import { h, clear, flash } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { questionSource, QTYPES } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, markCorrect, answerCaption, timerBar, burstAt, countdown } from '../core/ui.js';
import { answerTracker, timers } from './common.js';

const LETTERS = ['A', 'B', 'C', 'D'];
const ANSWER_SECONDS = 10;

export function startBuzzer(ctx) {
  const { cfg, pool, teams, opts } = ctx;
  const judge = opts.answerMode === 'judge';
  const src = questionSource(pool, { types: cfg.types, allowAudio: true });
  const track = answerTracker();
  const T = timers();
  const scores = teams.map(() => 0);
  let round = 0;
  let q = null;
  let state = 'idle'; // idle | open | answering | done | paused
  let buzzed = -1;
  let locked = new Set();
  let optButtons = [];
  let paused = false;
  let destroyed = false;

  const shell = ctx.shell({ onPause: () => togglePause() });
  const qTimer = timerBar();
  const stage = h('section.bz-stage');
  const msg = h('div.bz-msg');
  const pads = teams.map((t, i) => {
    const score = h('div.pad-score', '0');
    const sub = h('div.pad-sub', '搶答！');
    const ans = h('div.pad-timer');
    const pad = h('button.pad', { style: { '--tc': t.color }, dataset: { team: i } }, h('div.pad-top', emo(t.emoji, 'pad-emo'), h('div.pad-name', t.name)), score, sub, ans);
    onTap(pad, () => buzz(i));
    return { pad, score, sub, ans };
  });
  const padRow = h('section.bz-pads', { style: { '--n': teams.length } }, pads.map((p) => p.pad));
  shell.body.append(h('div.buzzer', stage, padRow));

  const onKey = (e) => {
    if (e.repeat) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= teams.length) buzz(n - 1);
    const li = LETTERS.indexOf(e.key.toUpperCase());
    if (li >= 0 && optButtons[li]) choose(li);
  };
  window.addEventListener('keydown', onKey);

  function setStatus() {
    shell.setStatus(`第 ${Math.min(round, opts.rounds)} / ${opts.rounds} 題`);
  }

  function padState() {
    pads.forEach((p, i) => {
      p.pad.classList.toggle('ready', state === 'open' && !locked.has(i));
      p.pad.classList.toggle('active', state === 'answering' && buzzed === i);
      p.pad.classList.toggle('locked', locked.has(i));
      p.pad.classList.toggle('waiting', state === 'answering' && buzzed !== i);
      p.sub.textContent = locked.has(i) ? '✖ 本題暫停' : state === 'answering' && buzzed === i ? '請作答！' : state === 'open' ? '搶答！' : '準備…';
    });
  }

  function nextQuestion() {
    T.clearAll();
    stopSpeech();
    if (round >= opts.rounds) return end();
    round++;
    setStatus();
    q = src.next();
    buzzed = -1;
    locked = new Set();
    state = 'idle';
    clear(stage);
    const optsWrap = h(`div.options.n${q.options.length}${q.options[0].img ? '.pics' : ''}`);
    optButtons = q.options.map((o, i) => {
      const b = renderOption(o);
      b.prepend(h('span.opt-letter', LETTERS[i]));
      onTap(b, () => choose(i));
      optsWrap.appendChild(b);
      return b;
    });
    markCorrect(optButtons, q);
    optsWrap.classList.toggle('hidden-judge', judge);
    msg.textContent = '';
    stage.append(qTimer.el, renderPrompt(q), judge ? judgePanel() : optsWrap, msg);
    stage.classList.add('locked-opts');
    padState();
    if (QTYPES[q.type].audio) T.after(300, () => speak(q.word));
    T.after(QTYPES[q.type].audio ? 900 : 600, () => {
      state = 'open';
      padState();
      qTimer.start(opts.timer, timeUp);
    });
  }

  function judgePanel() {
    const reveal = h('div.judge-answer.hidden', answerCaption(q.word));
    const show = h('button.btn.small', { onclick: () => reveal.classList.toggle('hidden') }, '👀 老師看答案');
    const yes = h('button.judge-btn.yes', emo('✅'), '答對');
    const no = h('button.judge-btn.no', emo('❌'), '答錯');
    onTap(yes, () => state === 'answering' && resolveAnswer(true));
    onTap(no, () => state === 'answering' && resolveAnswer(false));
    const panel = h('div.judge-panel', h('p.judge-hint', '搶到的隊伍請用說的回答，老師按對或錯'), h('div.judge-row', no, yes), show, reveal);
    return panel;
  }

  function buzz(i) {
    if (paused) return;
    if (state !== 'open' || locked.has(i)) {
      if (state === 'idle' && !locked.has(i)) flash(pads[i].pad, 'shake', 400);
      return;
    }
    state = 'answering';
    buzzed = i;
    sfx('buzz');
    qTimer.pause();
    stage.classList.remove('locked-opts');
    stage.style.setProperty('--tc', teams[i].color);
    msg.textContent = `${teams[i].name} 搶到了！`;
    padState();
    let left = ANSWER_SECONDS;
    pads[i].ans.textContent = left;
    const id = T.every(1000, () => {
      left--;
      pads[i].ans.textContent = left > 0 ? left : '';
      if (left <= 3 && left > 0) sfx('tick');
      if (left <= 0) {
        T.cancel(id);
        if (state === 'answering' && buzzed === i) resolveAnswer(false, -1);
      }
    });
    pads[i].timerId = id;
  }

  function choose(idx) {
    if (paused || state !== 'answering' || judge) return;
    if (optButtons[idx].disabled) return;
    resolveAnswer(idx === q.correct, idx);
  }

  function resolveAnswer(correct, idx) {
    const i = buzzed;
    if (pads[i].timerId) T.cancel(pads[i].timerId);
    pads[i].ans.textContent = '';
    if (correct) {
      state = 'done';
      scores[i]++;
      pads[i].score.textContent = scores[i];
      flash(pads[i].score, 'bump');
      track.right(q.word);
      sfx('correct');
      burstAt(pads[i].pad, teams[i].color);
      revealOptions(optButtons, q, idx);
      msg.textContent = `${teams[i].name} 答對了！+1`;
      showAnswer();
      padState();
      T.after(2200, nextQuestion);
    } else {
      sfx('wrong');
      locked.add(i);
      flash(pads[i].pad, 'shake', 500);
      if (idx >= 0 && optButtons[idx]) {
        optButtons[idx].classList.add('wrong');
        optButtons[idx].disabled = true;
      }
      buzzed = -1;
      if (locked.size >= teams.length) {
        state = 'done';
        track.wrong(q.word);
        revealOptions(optButtons, q, -1);
        msg.textContent = '大家都答錯了，答案是：';
        showAnswer();
        padState();
        T.after(2600, nextQuestion);
      } else {
        state = 'open';
        stage.classList.add('locked-opts');
        msg.textContent = `答錯了！其他隊可以搶答`;
        padState();
        qTimer.resume();
      }
    }
  }

  function showAnswer() {
    qTimer.stop();
    const cap = answerCaption(q.word);
    msg.after(cap);
    speak(q.word);
  }

  function timeUp() {
    if (state !== 'open') return;
    state = 'done';
    sfx('wrong');
    track.wrong(q.word);
    revealOptions(optButtons, q, -1);
    msg.textContent = '時間到！答案是：';
    showAnswer();
    padState();
    T.after(2600, nextQuestion);
  }

  let pauseOv = null;
  function togglePause() {
    paused = !paused;
    if (paused) {
      qTimer.pause();
      pauseOv = h('div.pause-overlay', h('div.pause-box', h('h2', '暫停中'), h('button.btn.primary.big', { onclick: togglePause }, '▶ 繼續')));
      shell.el.appendChild(pauseOv);
    } else {
      pauseOv && pauseOv.remove();
      if (state === 'open') qTimer.resume();
    }
  }

  function end() {
    state = 'done';
    qTimer.stop();
    ctx.finish({ scores, missed: track.missed, stats: track.stats, delay: 300 });
  }

  return {
    el: shell.el,
    mounted: async () => {
      await countdown(shell.body);
      if (destroyed) return;
      nextQuestion();
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      qTimer.stop();
      window.removeEventListener('keydown', onKey);
    },
  };
}
