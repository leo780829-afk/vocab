import { h, clear, flash } from '../core/dom.js';
import { emo, spriteFor } from '../core/emoji.js';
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
  // Watercolor SEESAW scene (WC-005; mode id stays 'tug'). Forest layers, a tree stump as the fulcrum and a plank
  // that tilts with the lead (pos / steps): the team that is ahead presses its side down. Every correct answer
  // makes one forest friend of that team jump onto its half of the plank, so each side shows that team's real
  // number of correct answers (capped at `steps` figures + a "+N" pill). Presentation only: classes / CSS vars.
  // figures per side: the winner always has >= steps correct answers, so room for steps + 2 (more -> "+N")
  const cap = steps + 2;
  const S = cap <= 7 ? 40 : cap <= 9 ? 36 : 31; // sprite box, cqh of the scene (the sprites fill ~97% of it)
  const R = 135; // half plank length, cqh
  const MAX_TILT = 9; // deg at a full lead (= the win); more would lift the raised side's friends out of the scene
  // slot k of n: k = 0 at the outer end of the plank, the next ones further in, evenly spread over the half
  // (at most 0.75 sprite apart, so a few friends stand side by side; many overlap evenly), never on the stump
  const outer = R - 0.4 * S;
  const inner = 13 + 0.3 * S;
  const slotX = (k, n) => outer - k * (n > 1 ? Math.min(0.75 * S, (outer - inner) / (n - 1)) : 0);
  const placeFriends = (i) => {
    const fs = sides[i].friends;
    fs.forEach((f, k) => f.style.setProperty('--x', `${((i ? 1 : -1) * slotX(k, fs.length)).toFixed(2)}cqh`));
  };
  const sides = teams.map((t, i) => {
    const poses = ['idle', 'run', 'cheer', 'sad'].map((pose) => [pose, spriteFor(t, pose)]);
    const art = poses.every(([, src]) => src);
    const el = h(`div.ss-side.${i ? 'right' : 'left'}.${art ? 'is-sprite' : 'is-emoji'}`, { style: { '--tc': t.color } });
    const more = h(`div.ss-more.${i ? 'right' : 'left'}`, { style: { '--tc': t.color } });
    const sparkles = h(`div.ss-sparkles.${i ? 'right' : 'left'}`, ...['✦', '♥', '✧', '♥', '✦', '✧'].map((c, k) => h(`span.sp${k}`, c)));
    return { team: t, el, more, sparkles, art, poses, friends: [] };
  });
  // one forest friend: positioned on the plank's top surface (box bottom = plank top = feet line)
  function addFriend(i) {
    const side = sides[i];
    const k = side.friends.length;
    const body = side.art
      ? h('div.ss-pose', ...side.poses.map(([pose, src]) => h(`img.ss-sprite.sprite-${pose}`, { src, alt: '', draggable: 'false' })), h('div.sad-tears', ...[0, 1, 2, 3].map((n) => h(`span.td${n}`))))
      : h('div.ss-pose', emo(side.team.emoji, 'ss-emo'));
    const f = h(
      `div.ss-friend.slot-${k}.is-new`,
      { style: { '--k': k } },
      h('div.ss-shadow'),
      h('div.ss-jump', h('div.ss-body', body)),
      h('span.puff.p0'),
      h('span.puff.p1'),
    );
    side.el.append(f);
    side.friends.push(f);
    placeFriends(i);
    setTimeout(() => f.classList.remove('is-new'), 700);
  }
  const plank = h(
    'div.ss-plank',
    h('div.ss-idle', h('div.ss-bounce', h('img.ss-plank-img', { src: 'art/ui/seesaw_plank.webp', alt: '', draggable: 'false' }), sides[0].el, sides[1].el)),
  );
  const stage = h(
    'div.ss-track.ss-play',
    { style: { '--tilt': '0deg', '--S': `${S}cqh`, '--R': `${R}cqh`, '--max-tilt': `${MAX_TILT}deg` } },
    ...['far', 'mid', 'near'].map((k) => h(`div.tug-layer.tug-${k}`, { style: { backgroundImage: `url(art/bg/${k}.webp)` } })),
    h('div.ss-stump-shadow'),
    h('img.ss-stump', { src: 'art/ui/seesaw_stump.webp', alt: '', draggable: 'false' }),
    plank,
    sides[0].sparkles,
    sides[1].sparkles,
    sides[0].more,
    sides[1].more,
  );
  const scene = h('section.tug-scene.seesaw-scene', stage, h('div.tug-label.left', { style: { '--tc': teams[0].color } }, teams[0].name), h('div.tug-label.right', { style: { '--tc': teams[1].color } }, teams[1].name));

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
      jumpOn(i);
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

  // a friend jumps onto side i (if a slot is free, else the "+N" count grows); the plank follows the lead after
  // the landing (transition delay in CSS) with a dip on that side and a wobble for the other side's friends
  function jumpOn(i) {
    if (sides[i].friends.length < cap) addFriend(i);
    const extra = correct[i] - sides[i].friends.length;
    sides[i].more.textContent = extra > 0 ? `+${extra}` : '';
    sides[i].more.classList.toggle('on', extra > 0);
    updateTilt();
    flash(stage, i === 0 ? 'land-left' : 'land-right', 1100);
  }
  // lead -1..1 (negative = team 0 / left side down)
  function updateTilt(lead = Math.max(-1, Math.min(1, pos / steps))) {
    stage.style.setProperty('--tilt', `${(lead * MAX_TILT).toFixed(2)}deg`);
    stage.classList.toggle('lead-left', pos < 0);
    stage.classList.toggle('lead-right', pos > 0);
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
      // winner's side pressed to the ground (full tilt + bounce): they cheer; the losers up in the air cry
      updateTilt(winner === 0 ? -1 : 1);
      stage.classList.add(winner === 0 ? 'won-left' : 'won-right');
      confettiOver(sides[winner].el, teams[winner].color);
    } else {
      updateTilt(0); // draw: level
      stage.classList.add('is-draw');
    }
    stage.classList.remove('ss-play', 'land-left', 'land-right');
    sfx('win');
    ctx.finish({
      scores,
      winner,
      missed: track.missed,
      stats: track.stats,
      note: winner >= 0 ? `${teams[winner].name} 把翹翹板壓到底了！（獲勝隊伍額外 +3 分）` : '平手！翹翹板平平的，兩隊一樣強！',
      delay: 2600, // long enough to see the seesaw's end pose (winners cheering, losers crying)
    });
  }

  // a few confetti bursts over the winning side while the end pose shows
  function confettiOver(el, color) {
    [0, 450, 900].forEach((ms) => setTimeout(() => !destroyed && burstAt(el, color), ms));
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
