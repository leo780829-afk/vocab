import { recordAnswer } from '../core/store.js';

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
  const ids = new Set();
  const ints = new Set();
  return {
    after(ms, fn) {
      const id = setTimeout(() => {
        ids.delete(id);
        fn();
      }, ms);
      ids.add(id);
      return id;
    },
    every(ms, fn) {
      const id = setInterval(fn, ms);
      ints.add(id);
      return id;
    },
    cancel(id) {
      clearTimeout(id);
      clearInterval(id);
      ids.delete(id);
      ints.delete(id);
    },
    clearAll() {
      ids.forEach(clearTimeout);
      ints.forEach(clearInterval);
      ids.clear();
      ints.clear();
    },
  };
}

export function rankTeams(teams, scores) {
  return teams.map((t, i) => ({ team: t, index: i, score: scores[i] })).sort((a, b) => b.score - a.score);
}

/** Shared teacher-controlled whole-team round flow. */
export function teamTurns({ shell, teams, scores, onStart, onSkip, onEnd }) {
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
  const show = (title, detail, label, action) => {
    overlay?.remove();
    overlay = document.createElement('div'); overlay.className = 'turn-overlay';
    const card = document.createElement('div'); card.className = 'turn-card';
    const heading = document.createElement('h1'); heading.textContent = title;
    const text = document.createElement('p'); text.textContent = detail;
    const next = button(label, () => { overlay.remove(); overlay = null; action(); });
    next.classList.add('primary', 'big'); card.append(heading, text, next); overlay.append(card); shell.body.append(overlay);
  };
  function intro() {
    const t = teams[index];
    show(`輪到 ${t.emoji} ${t.name}！`, '準備好後，開始這一隊的回合', '準備好了', () => onStart(index));
  }
  controls.append(button('跳過本題', () => { if (!overlay) onSkip(); }), button('暫停', () => {
    if (!overlay) show('暫停中', '準備好後繼續', '繼續', () => {});
  }), button('提早結束', () => { overlay?.remove(); onEnd(); }));
  shell.body.append(controls);
  return {
    intro,
    roundEnd() {
      const t = teams[index];
      show(`${t.emoji} ${t.name} 回合成績`, `答對 ${scores[index]} 題`, index + 1 < teams.length ? '下一隊' : '查看最終排名', () => {
        index++;
        if (index < teams.length) intro(); else onEnd();
      });
    },
  };
}
