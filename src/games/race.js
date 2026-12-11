import { h, clear, flash } from '../core/dom.js';
import { emo, spriteFor } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { questionSource } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, markCorrect, countdown, burstAt } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';

const LOCK_MS = 1000;
const RUN_MS = 600; // how long the _run pose + hop shows after a correct answer

// Lane runner: the big watercolor sprite (idle/run/cheer/sad stacked, the pose class picks one,
// so swapping poses never waits for a download), or the old emoji for custom-emoji teams.
function makeRunner(team) {
  const poses = ['idle', 'run', 'cheer', 'sad'].map((pose) => [pose, spriteFor(team, pose)]);
  if (poses.some(([, src]) => !src)) return h('div.lane-runner.is-emoji', h('div.lane-shadow'), h('div.lane-bob', emo(team.emoji)));
  return h(
    'div.lane-runner.is-sprite.pose-idle',
    h('div.lane-shadow'),
    h('div.lane-bob', ...poses.map(([pose, src]) => h(`img.lane-sprite.sprite-${pose}`, { src, alt: '', draggable: 'false' }))),
    h('div.lane-sparkles', ...['✦', '♥', '✧', '♥', '✦'].map((c, k) => h(`span.sp${k}`, c))),
    h('div.sad-tears', ...[0, 1, 2, 3].map((k) => h(`span.td${k}`))),
  );
}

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
  const grid = h(`div.race-grid.n${n}`);
  const lanes = teams.map((t, i) => makeLane(t, i));
  grid.append(...lanes.map((l) => l.el));
  shell.body.append(h('div.race', grid));

  function makeLane(team, i) {
    const src = questionSource(pool, { types: cfg.types, allowAudio: false });
    // In a 4-player layout the top row faces the far side of the board; flip it 180°.
    const flipped = false;
    const el = h(`div.lane${flipped ? '.flip' : ''}`, { style: { '--tc': team.color, '--p': 0, '--depth': i }, dataset: { team: i } });
    const runner = makeRunner(team);
    // 2.5D scene: far/mid/near watercolor layers slide with --p (runner progress 0..1) at different speeds.
    const track_ = h(
      'div.lane-track.lane-scene',
      ...['far', 'mid', 'near'].map((k) => h(`div.lane-layer.layer-${k}`, { style: { backgroundImage: `url(art/bg/${k}.webp)` } })),
      h('div.lane-goal', emo('🏁')),
      runner,
    );
    const body = h('div.lane-body');
    el.append(h('div.lane-head', emo(team.emoji), h('span.grow', team.name), h('span.lane-count', `0/${target}`)), track_, body);
    const lane = { el, src, body, runner, head: el.querySelector('.lane-count'), q: null, buttons: [], locked: false, done: false, poseTimer: 0 };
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
      lane.el.style.setProperty('--p', String(Math.min(1, progress[i] / target)));
      hop(lane);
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

  // Run pose + small hop/lean, then back to idle. The winner / time-up poses are pure CSS (.winner / .is-over).
  function hop(lane) {
    clearTimeout(lane.poseTimer);
    lane.runner.classList.remove('pose-idle', 'pose-run');
    void lane.runner.offsetWidth; // restart the hop animation on quick consecutive answers
    lane.runner.classList.add('pose-run');
    lane.poseTimer = setTimeout(() => {
      lane.runner.classList.remove('pose-run');
      lane.runner.classList.add('pose-idle');
    }, RUN_MS);
  }

  function laneWin(lane, i) {
    lane.done = true;
    lane.el.classList.add('winner');
    clear(lane.body);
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
    // end poses (pure CSS): the winner cheers, everybody who did not win cries; a draw stays idle
    if (winner >= 0) lanes.forEach((l, k) => l.el.classList.add(k === winner ? 'winner' : 'loser'));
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
      lanes.forEach((l) => clearTimeout(l.poseTimer));
      running = false;
      T.clearAll();
    },
  };
}
