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
