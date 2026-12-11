import { h, clear, flash } from '../core/dom.js';
import { emo, spriteFor } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { questionSource } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, markCorrect, countdown, burstAt, medal } from '../core/ui.js';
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
  const lstats = teams.map(() => ({ right: 0, wrong: 0, back: 0 }));
  // Finishing order (lane indexes): 1st, 2nd, 3rd … The race goes on until only one lane is left (it takes the last place).
  const order = [];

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
    const lane = { el, src, body, runner, track: track_, head: el.querySelector('.lane-count'), q: null, buttons: [], locked: false, done: false, poseTimer: 0 };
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
      lstats[i].right++;
      lane.buttons[k].classList.add('right');
      sfx('step');
      progress[i]++;
      paint(lane, i);
      hop(lane);
      burstAt(lane.buttons[k], teams[i].color);
      if (progress[i] >= target) return laneFinish(lane, i);
      T.after(300, () => lane.next());
    } else {
      track.wrong(q.word);
      lstats[i].wrong++;
      sfx('wrong');
      revealOptions(lane.buttons, q, k);
      flash(lane.el, 'shake', 400);
      stepBack(lane, i);
      T.after(LOCK_MS, () => lane.next());
    }
  }

  function paint(lane, i) {
    lane.head.textContent = `${progress[i]}/${target}`;
    lane.el.style.setProperty('--p', String(Math.min(1, progress[i] / target)));
  }

  // A wrong answer costs one step (never below the start line): so random guessing does not pay.
  function stepBack(lane, i) {
    const moved = progress[i] > 0;
    if (moved) { progress[i]--; lstats[i].back++; }
    paint(lane, i);
    const tag = h('div.step-back-tag', moved ? '−1 步' : '還在起點');
    lane.track.append(tag);
    setTimeout(() => tag.remove(), 1300);
    flash(lane.el, 'stepped-back', 900);
    sfx('whoosh');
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

  const ordinal = (r) => `第 ${r} 名`;

  // A lane that crosses the line takes the next free place and stops answering; the others keep racing.
  function laneFinish(lane, i) {
    lane.done = true;
    const rank = order.push(i);
    lane.rank = rank;
    lane.el.classList.add('finished', rank === 1 ? 'winner' : 'on-podium');
    lane.el.dataset.rank = String(rank);
    clear(lane.head).append(medal(rank), ` ${ordinal(rank)}`);
    clear(lane.body);
    lane.body.append(h(`div.lane-rank.rank-${Math.min(rank, 4)}`, h('span.lane-rank-medal', medal(rank)), h('span.lane-rank-text', ordinal(rank))), h('div.lane-wait', '等其他隊伍衝線…'));
    sfx(rank === 1 ? 'win' : 'step');
    burstAt(lane.runner, teams[i].color);
    if (teams.length - order.length <= 1) finish();
  }

  function tick() {
    timeLeft--;
    const m = Math.floor(timeLeft / 60);
    const s = String(timeLeft % 60).padStart(2, '0');
    shell.setStatus(h('span', emo('⏱'), ` ${m}:${s}　`, emo('🏁'), ` ${target} 題`));
    if (timeLeft <= 10 && timeLeft > 0) sfx('tick');
    if (timeLeft <= 0) finish();
  }

  // Everybody who has not crossed the line is placed by distance (equal distance = equal place).
  function finish() {
    if (finished) return;
    finished = true;
    running = false;
    T.clearAll();
    lanes.forEach((l) => l.el.classList.add('is-over'));
    const rest = teams.map((_, i) => i).filter((i) => !order.includes(i)).sort((a, b) => progress[b] - progress[a]);
    const placeOf = new Array(teams.length).fill(0);
    order.forEach((i, r) => { placeOf[i] = r + 1; });
    rest.forEach((i, r) => { placeOf[i] = r > 0 && progress[i] === progress[rest[r - 1]] ? placeOf[rest[r - 1]] : order.length + r + 1; });
    const ranking = [...order, ...rest];
    const bonus = [3, 2, 1];
    const scores = progress.map((p, i) => p + (placeOf[i] <= 3 && (order.includes(i) || placeOf[i] === 1) ? bonus[placeOf[i] - 1] : 0));
    const topTie = placeOf.filter((p) => p === 1).length > 1;
    const winner = topTie ? -1 : ranking[0];
    // end poses (pure CSS): 1st cheers, the other finishers are happy too, the team that came last cries; a draw for 1st stays idle
    const lastPlace = Math.max(...placeOf);
    lanes.forEach((l, k) => {
      if (placeOf[k] === 1 && !topTie) { l.el.classList.add('winner'); return; }
      if (order.includes(k) && placeOf[k] < lastPlace) { l.el.classList.add('on-podium'); return; }
      if (!topTie || placeOf[k] > 1) l.el.classList.add('loser');
    });
    rest.forEach((k) => {
      const l = lanes[k];
      clear(l.head).append(medal(placeOf[k]), ` ${ordinal(placeOf[k])}`);
      clear(l.body);
      l.body.append(h(`div.lane-rank.rank-${Math.min(placeOf[k], 4)}.is-last`, h('span.lane-rank-medal', medal(placeOf[k])), h('span.lane-rank-text', ordinal(placeOf[k]))));
    });
    lanes.forEach((l) => l.body.querySelector('.lane-wait')?.remove());
    sfx('win');
    const stats = lstats.map((st, i) => `${ordinal(placeOf[i])}・答對 ${st.right} 題・答錯 ${st.wrong} 次${st.back ? `（退 ${st.back} 步）` : ''}`);
    ctx.finish({
      scores,
      winner,
      ranking,
      places: placeOf,
      poses: placeOf.map((_, i) => (lanes[i].el.classList.contains('loser') ? 'sad' : 'cheer')),
      teamNotes: stats,
      missed: track.missed,
      stats: track.stats,
      note: winner >= 0 ? `${teams[winner].name} ${order.length ? '先抵達終點' : '時間到，領先'}！（第 1 名 +3 分，第 2 名 +2 分，第 3 名 +1 分）` : '平手！',
      delay: 1800,
    });
  }

  teacherControls({ shell, timer: T, onSkip: () => lanes.forEach(l => l.next()), onEnd: () => finish() });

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
