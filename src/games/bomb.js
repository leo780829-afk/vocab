import { h, clear, flash } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { onTap } from '../core/touch.js';
import { sfx } from '../core/sfx.js';
import { speak, stopSpeech } from '../core/speech.js';
import { questionSource, QTYPES } from '../core/words.js';
import { renderPrompt, renderOption, revealOptions, countdown, celebrate } from '../core/ui.js';
import { answerTracker, timers } from './common.js';

const FUSE = { short: [15, 30], normal: [25, 45], long: [40, 70] };

// Hot potato. Answer correctly to pass the bomb on before it blows up in your hands.
export function startBomb(ctx) {
  const { cfg, pool, teams, opts } = ctx;
  const src = questionSource(pool, { types: cfg.types, allowAudio: true });
  const track = answerTracker();
  const T = timers();
  const scores = teams.map(() => 0);
  let holder = 0;
  let bombNo = 0;
  let q = null;
  let fuseId = 0;
  let exploded = false;
  let locked = false;
  let destroyed = false;

  const shell = ctx.shell();
  const holderLabel = h('div.bomb-holder');
  const bombIcon = h('div.bomb-icon', emo('💣'));
  const qArea = h('div.bomb-q');
  const ring = h('div.bomb-ring');
  const stage = h('div.bomb-stage', holderLabel, bombIcon, qArea, ring);
  shell.body.append(h('div.bomb', stage));

  function renderRing() {
    clear(ring);
    teams.forEach((t, i) => {
      const b = h('div.bomb-team', { style: { '--tc': t.color } }, emo(t.emoji), t.name, h('span.tb-score', String(scores[i])));
      if (i === holder) b.classList.add('holding');
      ring.appendChild(b);
    });
  }

  function setStatus() {
    shell.setStatus(`第 ${Math.min(bombNo, opts.bombs)} / ${opts.bombs} 顆炸彈`);
  }

  function startBomb() {
    if (bombNo >= opts.bombs) return end();
    bombNo++;
    setStatus();
    exploded = false;
    bombIcon.classList.remove('fast');
    const [lo, hi] = FUSE[opts.fuse];
    const fuse = (lo + Math.random() * (hi - lo)) * 1000;
    fuseId = T.after(fuse, explode);
    T.after(Math.max(0, fuse - 5000), () => !exploded && bombIcon.classList.add('fast'));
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
      holder = (holder + 1) % teams.length;
      renderRing();
      T.after(450, nextQuestion);
    } else {
      track.wrong(q.word);
      sfx('wrong');
      btn.classList.add('wrong');
      btn.disabled = true;
      flash(stage, 'shake', 400);
    }
  }

  function explode() {
    exploded = true;
    T.cancel(fuseId);
    sfx('boom');
    scores[holder] = Math.max(0, scores[holder] - 1);
    const flashEl = h('div.boom-flash', '💥');
    stage.appendChild(flashEl);
    const victim = ring.children[holder];
    victim && victim.classList.add('out');
    T.after(900, () => {
      flashEl.remove();
      holder = (holder + 1) % teams.length; // next bomb starts with the next team
      startBomb();
    });
  }

  function end() {
    const best = Math.max(...scores);
    if (best > 0) celebrate('big');
    ctx.finish({ scores, missed: track.missed, stats: track.stats, delay: 500 });
  }

  return {
    el: shell.el,
    mounted: async () => {
      renderRing();
      await countdown(shell.body);
      if (!destroyed) startBomb();
    },
    destroy: () => {
      destroyed = true;
      T.clearAll();
      stopSpeech();
    },
  };
}
