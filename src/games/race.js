import { h, clear, flash } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { questionSource } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, markCorrect, countdown, burstAt } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';
import { pixelOn } from '../pixel/flag.js';
import { createPixelRace } from '../pixel/raceTrack.js';

const LOCK_MS = 1000;

// 2–4 players, each in their own screen region, answering at the same time.
// Every region owns its DOM + questionSource; answers fire on pointerdown so
// several fingers in different regions register independently (true multi-touch).
export function startRace(ctx) {
  const { cfg, pool, teams, opts } = ctx;
  const n = teams.length;
  const target = opts.target;
  const track = answerTracker();
  const T = timers();
  let running = false;
  let destroyed = false;
  let timeLeft = opts.time;
  let finished = false;
  const progress = teams.map(() => 0);

  const shell = ctx.shell();
  // 像素森林（原型）: visual skin only (pixel tracks + celebrating fawn); off = original look.
  const px = pixelOn() ? createPixelRace({ teams, target }) : null;
  const grid = h(`div.race-grid.n${n}`);
  const lanes = teams.map((t, i) => makeLane(t, i));
  grid.append(...lanes.map((l) => l.el));
  shell.body.append(h(`div.race${px ? '.pixel' : ''}`, grid));

  function makeLane(team, i) {
    const src = questionSource(pool, { types: cfg.types, allowAudio: false });
    // In a 4-player layout the top row faces the far side of the board; flip it 180°.
    const flipped = false;
    const el = h(`div.lane${flipped ? '.flip' : ''}`, { style: { '--tc': team.color }, dataset: { team: i } });
    const runner = h('div.lane-runner', emo(team.emoji));
    const track_ = px ? px.trackEl(i) : h('div.lane-track', runner, h('div.lane-goal', emo('🏁')));
    const body = h('div.lane-body');
    el.append(h('div.lane-head', emo(team.emoji), h('span.grow', team.name), h('span.lane-count', `0/${target}`)), track_, body);
    const lane = { el, src, body, runner, head: el.querySelector('.lane-count'), q: null, buttons: [], locked: false, done: false };
    lane.next = () => {
      if (!running || lane.done) return;
      lane.q = src.next();
      clear(body);
      const wrap = h(`div.options.compact.n${lane.q.options.length}${lane.q.options[0].img ? '.pics' : ''}`);
      lane.buttons = lane.q.options.map((o, k) => {
        const b = renderOption(o, { compact: true });
        onTap(b, () => answer(lane, i, k));
        wrap.appendChild(b);
        return b;
      });
      markCorrect(lane.buttons, lane.q);
      body.append(renderPrompt(lane.q, { compact: true }), wrap);
      lane.locked = false;
    };
    return lane;
  }

  function answer(lane, i, k) {
    if (!running || lane.locked || lane.done) return;
    lane.locked = true;
    const q = lane.q;
    if (k === q.correct) {
      track.right(q.word);
      lane.buttons[k].classList.add('right');
      sfx('step');
      progress[i]++;
      lane.head.textContent = `${progress[i]}/${target}`;
      lane.runner.style.left = `${Math.min(100, (progress[i] / target) * 100)}%`;
      if (px) px.setProgress(i, progress[i]);
      burstAt(lane.buttons[k], teams[i].color);
      if (progress[i] >= target) return laneWin(lane, i);
      T.after(300, () => lane.next());
    } else {
      track.wrong(q.word);
      sfx('wrong');
      revealOptions(lane.buttons, q, k);
      flash(lane.el, 'shake', 400);
      T.after(LOCK_MS, () => lane.next());
    }
  }

  function laneWin(lane, i) {
    lane.done = true;
    lane.el.classList.add('winner');
    clear(lane.body);
    if (px) px.celebrate(i, lane.el);
    finish(i);
  }

  function tick() {
    timeLeft--;
    const m = Math.floor(timeLeft / 60);
    const s = String(timeLeft % 60).padStart(2, '0');
    shell.setStatus(h('span', emo('⏱'), ` ${m}:${s}　`, emo('🏁'), ` ${target} 題`));
    if (timeLeft <= 10 && timeLeft > 0) sfx('tick');
    if (timeLeft <= 0) finish(-1);
  }

  function finish(winner) {
    if (finished) return;
    finished = true;
    running = false;
    T.clearAll();
    lanes.forEach((l) => l.el.classList.add('is-over'));
    const scores = progress.slice();
    if (winner < 0) {
      // time up: the furthest player wins
      winner = scores.indexOf(Math.max(...scores));
      if (scores.filter((x) => x === scores[winner]).length > 1) winner = -1;
    }
    if (winner >= 0) scores[winner] += 3;
    sfx('win');
    ctx.finish({
      scores,
      winner,
      missed: track.missed,
      stats: track.stats,
      note: winner >= 0 ? `${teams[winner].name} 先抵達終點！（+3 分）` : '平手！',
      delay: 1400,
    });
  }

  teacherControls({ shell, timer: T, onSkip: () => lanes.forEach(l => l.next()), onEnd: () => finish(-1) });

  return {
    el: shell.el,
    mounted: async () => {
      shell.setStatus(h('span', emo('🏁'), ` ${target} 題`));
      await countdown(shell.body);
      if (destroyed) return;
      running = true;
      lanes.forEach((l) => l.next());
      T.every(1000, tick);
    },
    destroy: () => {
      destroyed = true;
      running = false;
      T.clearAll();
      if (px) px.destroy();
    },
  };
}
