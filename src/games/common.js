import { recordAnswer } from '../core/store.js';
import { emo } from '../core/emoji.js';

/** Collects answers for the result screen and the class's wrong-word review list. */
export function answerTracker() {
  const missed = new Map();
  let right = 0;
  let wrong = 0;
  return {
    right(word) {
      right++;
      recordAnswer(word.id, true);
    },
    wrong(word) {
      wrong++;
      if (word) {
        missed.set(word.id, word);
        recordAnswer(word.id, false);
      }
    },
    get missed() {
      return [...missed.values()];
    },
    get stats() {
      return { right, wrong };
    },
  };
}

/** setTimeout/setInterval registry so a game can cancel everything when it is left. */
export function timers() {
  const jobs = new Set();
  let paused = false;
  function schedule(job) {
    job.started = Date.now();
    job.id = setTimeout(() => {
      if (!jobs.has(job)) return;
      if (job.repeat) { job.remaining = job.delay; schedule(job); }
      else jobs.delete(job);
      job.fn();
    }, job.remaining);
  }
  function add(ms, fn, repeat) {
    const job = { delay: ms, remaining: ms, fn, repeat };
    jobs.add(job); if (!paused) schedule(job); return job;
  }
  return {
    after: (ms, fn) => add(ms, fn, false),
    every: (ms, fn) => add(ms, fn, true),
    cancel(job) { if (!job) return; clearTimeout(job.id); jobs.delete(job); },
    clearAll() { jobs.forEach((job) => clearTimeout(job.id)); jobs.clear(); },
    pause() { if (paused) return; paused = true; jobs.forEach((job) => { clearTimeout(job.id); job.remaining = Math.max(0, job.remaining - (Date.now() - job.started)); }); },
    resume() { if (!paused) return; paused = false; jobs.forEach(schedule); },
    isPaused: () => paused,
  };
}

export function rankTeams(teams, scores) {
  return teams.map((t, i) => ({ team: t, index: i, score: scores[i] })).sort((a, b) => b.score - a.score);
}

/** Shared teacher-controlled whole-team round flow. */
export function teamTurns({ shell, teams, scores, onStart, onSkip, onEnd, timer }) {
  let index = 0;
  let overlay;
  const controls = document.createElement('div');
  controls.className = 'turn-controls';
  const button = (label, action) => {
    const b = document.createElement('button');
    b.className = 'btn'; b.textContent = label;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); action(); });
    return b;
  };
  const show = (title, detail, label, action, icon) => {
    overlay?.remove();
    overlay = document.createElement('div'); overlay.className = 'turn-overlay';
    const card = document.createElement('div'); card.className = 'turn-card';
    const heading = document.createElement('h1');
    if (icon) heading.append(emo(icon), ' ');
    heading.append(title);
    const text = document.createElement('p'); text.textContent = detail;
    const next = button(label, () => { overlay.remove(); overlay = null; action(); });
    next.classList.add('primary', 'big'); card.append(heading, text, next); overlay.append(card); shell.body.append(overlay);
  };
  function intro() {
    const t = teams[index];
    show(`${t.name}’s turn!`, `輪到${t.zh || t.name}隊`, '準備好了', () => onStart(index));
  }
  controls.append(button('跳過本題', () => { if (!overlay) onSkip(); }), button('暫停', () => {
    if (!overlay) { timer.pause(); show('暫停中', '準備好後繼續', '繼續', () => timer.resume()); }
  }), button('提早結束', () => { overlay?.remove(); onEnd(); }));
  shell.body.append(controls);
  return {
    intro,
    roundEnd() {
      const t = teams[index];
      show(`${t.name} 回合成績`, `答對 ${scores[index]} 題`, index + 1 < teams.length ? '下一隊' : '查看最終排名', () => {
        index++;
        if (index < teams.length) intro(); else onEnd();
      }, t.emoji);
    },
  };
}

/** Shared controls for games that do not use the team-round flow. */
export function teacherControls({ shell, timer, onSkip, onEnd, onPause = () => {}, onResume = () => {} }) {
  const controls = document.createElement('div');
  controls.className = 'turn-controls';
  const add = (label, action) => {
    const button = document.createElement('button');
    button.className = 'btn'; button.textContent = label;
    button.addEventListener('pointerdown', e => { e.preventDefault(); action(); });
    controls.append(button);
  };
  if (onSkip) add('跳過這題', onSkip);
  add('暫停', () => {
    timer.pause(); onPause();
    const overlay = document.createElement('div'); overlay.className = 'turn-overlay';
    const card = document.createElement('div'); card.className = 'turn-card';
    const title = document.createElement('h1'); title.textContent = '暫停中';
    const resume = document.createElement('button'); resume.className = 'btn primary big'; resume.textContent = '繼續';
    resume.addEventListener('pointerdown', e => { e.preventDefault(); overlay.remove(); timer.resume(); onResume(); });
    card.append(title, resume); overlay.append(card); shell.body.append(overlay);
  });
  add('提早結束', onEnd);
  controls.classList.add('header-controls');
  shell.header.append(controls);
}
