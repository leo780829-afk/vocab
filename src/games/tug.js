import { h, clear, flash } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { questionSource } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, markCorrect, countdown, burstAt } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';

const LOCK_MS = 1200;

export function startTug(ctx) {
  const { cfg, pool, teams, opts } = ctx;
  const steps = opts.steps;
  const track = answerTracker();
  const T = timers();
  let pos = 0; // negative = toward team 0 (left), positive = toward team 1 (right)
  let running = false;
  let destroyed = false;
  let timeLeft = opts.time;
  const correct = [0, 0];

  const shell = ctx.shell();
  const rope = h('div.rope', h('div.rope-line'), h('div.rope-flag', emo('🚩')));
  const pullers = (t, side) => h(`div.pullers.${side}`, [0, 1, 2].map(() => emo(t.emoji, 'puller')));
  const leftP = pullers(teams[0], 'left');
  const rightP = pullers(teams[1], 'right');
  const ropeTrack = h('div.rope-track', { style: { '--steps': steps } }, h('div.win-line.left', { style: { '--tc': teams[0].color } }), h('div.center-line'), h('div.win-line.right', { style: { '--tc': teams[1].color } }), h('div.rope-mover', leftP, rope, rightP));
  const scene = h('section.tug-scene', h('div.tug-label.left', { style: { '--tc': teams[0].color } }, teams[0].name), ropeTrack, h('div.tug-label.right', { style: { '--tc': teams[1].color } }, teams[1].name));

  const halves = teams.map((t, i) => makeHalf(t, i));
  shell.body.append(h('div.tug', scene, h('section.tug-halves', halves.map((x) => x.el))));

  function makeHalf(team, i) {
    const src = questionSource(pool, { types: cfg.types, allowAudio: false });
    const el = h(`div.half.side-${i}`, { style: { '--tc': team.color }, dataset: { team: i } });
    const lockOv = h('div.half-lock', '再試一次…');
    const half = { el, src, q: null, buttons: [], locked: false };
    half.next = () => {
      if (!running) return;
      half.q = src.next();
      clear(el);
      const optsWrap = h(`div.options.compact.n${half.q.options.length}${half.q.options[0].img ? '.pics' : ''}`);
      half.buttons = half.q.options.map((o, k) => {
        const b = renderOption(o, { compact: true });
        onTap(b, () => answer(half, i, k));
        optsWrap.appendChild(b);
        return b;
      });
      markCorrect(half.buttons, half.q);
      el.append(h('div.half-team', emo(team.emoji), team.name, h('span.half-score', String(correct[i]))), renderPrompt(half.q, { compact: true }), optsWrap, lockOv);
      half.locked = false;
      el.classList.remove('is-locked');
    };
    return half;
  }

  function answer(half, i, k) {
    if (!running || half.locked) return;
    half.locked = true;
    const q = half.q;
    if (k === q.correct) {
      correct[i]++;
      track.right(q.word);
      half.buttons[k].classList.add('right');
      sfx('pull');
      pos += i === 0 ? -1 : 1;
      updateRope();
      burstAt(half.buttons[k], teams[i].color);
      if (Math.abs(pos) >= steps) return finish(i);
      T.after(350, () => half.next());
    } else {
      track.wrong(q.word);
      sfx('wrong');
      revealOptions(half.buttons, q, k);
      half.el.classList.add('is-locked');
      flash(half.el, 'shake', 500);
      T.after(LOCK_MS, () => half.next());
    }
  }

  function updateRope() {
    const pct = (pos / steps) * 32; // percent of track width the rope can travel each way
    ropeTrack.style.setProperty('--pos', `${pct}%`);
    ropeTrack.classList.toggle('lean-left', pos < 0);
    ropeTrack.classList.toggle('lean-right', pos > 0);
    flash(ropeTrack, 'tug-jolt', 300);
  }

  function tick() {
    timeLeft--;
    const m = Math.floor(timeLeft / 60);
    const s = String(timeLeft % 60).padStart(2, '0');
    shell.setStatus(h('span', emo('⏱'), ` ${m}:${s}`));
    if (timeLeft <= 10 && timeLeft > 0) sfx('tick');
    if (timeLeft <= 0) finish(pos < 0 ? 0 : pos > 0 ? 1 : -1);
  }

  function finish(winner) {
    if (!running) return;
    running = false;
    T.clearAll();
    halves.forEach((x) => x.el.classList.add('is-over'));
    const scores = correct.slice();
    if (winner >= 0) {
      scores[winner] += 3;
      ropeTrack.classList.add(winner === 0 ? 'won-left' : 'won-right');
    }
    sfx('win');
    ctx.finish({
      scores,
      winner,
      missed: track.missed,
      stats: track.stats,
      note: winner >= 0 ? `${teams[winner].name} 把繩子拉過來了！（獲勝隊伍額外 +3 分）` : '平手！兩隊一樣強！',
      delay: 1600,
    });
  }

  teacherControls({ shell, timer: T, onSkip: () => halves.forEach(x => x.next()), onEnd: () => finish(pos < 0 ? 0 : pos > 0 ? 1 : -1) });

  return {
    el: shell.el,
    mounted: async () => {
      shell.setStatus(h('span', emo('⏱'), ` ${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`));
      await countdown(shell.body);
      if (destroyed) return;
      running = true;
      halves.forEach((x) => x.next());
      T.every(1000, tick);
    },
    destroy: () => {
      destroyed = true;
      running = false;
      T.clearAll();
    },
  };
}
