import { h, clear, flash } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech, holdTimer } from '../core/speech.js';
import { questionSource, QTYPES } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, countdown, celebrate } from '../core/ui.js';
import { answerTracker, timers, teacherControls } from './common.js';

const SWELL_MS = 50;
const FUSE = { short: [15, 30], normal: [25, 45], long: [40, 70] };

// Hot potato. Answer correctly to pass the bomb on before it blows up in your hands.
export function startBomb(ctx) {
  const { cfg, pool, teams, opts } = ctx;
  const src = questionSource(pool, { types: cfg.types, allowAudio: true });
  const track = answerTracker();
  const T = timers();
  const releaseHold = holdTimer(T);
  const scores = teams.map(() => 0);
  let holder = 0;
  let bombNo = 0;
  const eliminated = [];
  let starter = 0;
  let q = null;
  let fuseId = 0;
  let swellId = null;
  let exploded = false;
  let locked = false;
  let destroyed = false;

  const shell = ctx.shell();
  const holderLabel = h('div.bomb-holder');
  const bombIcon = h('div.bomb-icon', emo('💣'));
  // fixed-height slot: the bomb swells inside it (transform only), so the question and the buttons never move
  const bombSlot = h('div.bomb-slot', h('div.bomb-glow'), bombIcon);
  const qArea = h('div.bomb-q');
  const ring = h('div.bomb-ring');
  const stage = h('div.bomb-stage', holderLabel, bombSlot, qArea, ring);
  shell.body.append(h('div.bomb', stage));

  function renderRing() {
    clear(ring);
    teams.forEach((t, i) => {
      const b = h('div.bomb-team', { style: { '--tc': t.color } }, emo(t.emoji), t.name, eliminated.includes(i) ? h('strong.bomb-stamp', '淘汰') : null);
      if (eliminated.includes(i)) b.classList.add('out');
      else if (i === holder) b.classList.add('holding');
      ring.appendChild(b);
    });
  }

  function setStatus() {
    shell.setStatus(`第 ${bombNo} 回合・剩下 ${teams.length - eliminated.length} 隊`);
  }

  function startBomb() {
    if (eliminated.length === teams.length - 1) return end();
    bombNo++;
    setStatus();
    exploded = false;
    bombIcon.classList.remove('fast');
    const [lo, hi] = FUSE[opts.fuse];
    const fuse = (lo + Math.random() * (hi - lo)) * 1000;
    fuseId = T.after(fuse, explode);
    T.after(Math.max(0, fuse - 5000), () => !exploded && bombIcon.classList.add('fast'));
    // the bomb swells as the fuse burns: --bp goes 0 -> 1 (ticks count only while the game is running, so Pause freezes it)
    T.cancel(swellId);
    let burned = 0;
    let nextTick = 0;
    setSwell(0);
    swellId = T.every(SWELL_MS, () => {
      burned += SWELL_MS;
      const p = Math.min(1, burned / fuse);
      setSwell(p);
      // fuse ticking that speeds up (and rises in pitch) as the bomb is about to blow
      if (burned >= nextTick) {
        sfx('fuse', { rate: 0.85 + 0.55 * p, gain: 0.55 + 0.45 * p });
        nextTick = burned + 700 - 590 * (0.25 * p + 0.75 * p * p);
      }
    });
    renderRing();
    nextQuestion();
  }

  function nextQuestion() {
    if (exploded) return;
    locked = false;
    q = src.next();
    clear(qArea);
    holderLabel.innerHTML = '';
    holderLabel.append(emo(teams[holder].emoji), `${teams[holder].name} 作答`);
    holderLabel.style.color = teams[holder].color;
    const wrap = h(`div.options.n${q.options.length}${q.options[0].img ? '.pics' : ''}`);
    q.options.forEach((o, i) => {
      const b = renderOption(o);
      b.dataset.correct = i === q.correct ? '1' : '0';
      onTap(b, () => answer(i, b, wrap));
      wrap.appendChild(b);
    });
    qArea.append(renderPrompt(q, { compact: true }), wrap);
    if (QTYPES[q.type].audio) T.after(200, () => speak(q.word));
  }

  function answer(i, btn, wrap) {
    if (locked || exploded) return;
    if (i === q.correct) {
      locked = true;
      scores[holder]++;
      track.right(q.word);
      sfx('correct');
      sfx('whoosh');
      [...wrap.children].forEach((c, k) => k === i && c.classList.add('right'));
      do { holder = (holder + 1) % teams.length; } while (eliminated.includes(holder));
      renderRing();
      T.after(450, nextQuestion);
    } else {
      track.wrong(q.word);
      sfx('wrong');
      btn.classList.add('wrong');
      locked = true;
      flash(stage, 'shake', 400);
      T.after(500, nextQuestion);
    }
  }

  // p: 0..1 of the fuse. Scale 1 -> 1.9 (accelerating), pulse faster, shake and glow stronger.
  function setSwell(p) {
    const e = 0.3 * p + 0.7 * p * p; // visible growth from the first seconds, then it balloons
    const st = bombSlot.style;
    st.setProperty('--bp', p.toFixed(3));
    st.setProperty('--bs', (1 + 0.9 * e).toFixed(3));
    st.setProperty('--bw', `${(0.6 - 0.46 * e).toFixed(3)}s`);
    bombSlot.dataset.swell = p.toFixed(2);
  }

  function explode() {
    exploded = true;
    T.cancel(fuseId);
    T.cancel(swellId);
    sfx('boom');
    const victim = holder;
    eliminated.push(victim);
    scores[victim] = eliminated.length;
    const flashEl = h('div.boom-flash', '💥');
    stage.appendChild(flashEl);
    renderRing();
    T.after(1100, () => {
      flashEl.remove();
      const overlay = h('div.turn-overlay', h('div.turn-card',
        h('h1', `${teams[victim].name} 淘汰！`),
        h('p', `剩下 ${teams.length - eliminated.length} 隊`),
        h('button.btn.primary.big', { onclick: () => {
          overlay.remove();
          if (eliminated.length === teams.length - 1) return end();
          do { starter = (starter + 1) % teams.length; } while (eliminated.includes(starter));
          holder = starter;
          startBomb();
        } }, '下一回合')));
      shell.body.append(overlay);
    });
  }

  function end() {
    const winner = teams.findIndex((_, i) => !eliminated.includes(i));
    T.clearAll(); exploded = true;
    scores[winner] = teams.length;
    celebrate('big');
    const overlay = h('div.turn-overlay.bomb-champion', h('div.turn-card', h('h1', emo('🏆'), ` 冠軍 ${teams[winner].name}！`), h('p', '恭喜最後留下的隊伍！'), h('button.btn.primary.big', { onclick: () => ctx.finish({ scores, winner, missed: track.missed, stats: track.stats }) }, '查看最終排名')));
    shell.body.append(overlay);
  }

  teacherControls({ shell, timer: T, onSkip: nextQuestion, onEnd: () => { T.clearAll(); exploded = true; teams.forEach((_, i) => { if (!eliminated.includes(i)) scores[i] = teams.length; }); ctx.finish({ scores, missed: track.missed, stats: track.stats, note: '老師提早結束，存活隊伍並列。' }); } });

  return {
    el: shell.el,
    mounted: async () => {
      renderRing();
      await countdown(shell.body);
      if (!destroyed) startBomb();
    },
    destroy: () => {
      destroyed = true;
      releaseHold();
      T.clearAll();
      stopSpeech();
    },
  };
}
