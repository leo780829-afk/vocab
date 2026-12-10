// 像素闖關地圖 stages: each node launches an existing game mode on a themed word set.
// Stars / progress live in their own localStorage key (the class points map is untouched).
import { go } from '../router.js';
import { MODE_BY_ID } from '../games/index.js';
import { buildPool, recommendedTypes } from '../core/words.js';
import { activeClass } from '../core/store.js';

export const STAGES = [
  { id: 'p1', name: '動物小徑', icon: '🐶', mode: 'quiz', themes: ['animals'], opts: { rounds: 8 } },
  { id: 'p2', name: '野餐草地', icon: '🍔', mode: 'memory', themes: ['food'], opts: { pairs: 6 } },
  { id: 'p3', name: '彩色花園', icon: '🎨', mode: 'mole', themes: ['colors'], opts: { rounds: 8 } },
  { id: 'p4', name: '小鹿賽道', icon: '🏁', mode: 'race', themes: ['school'], opts: { target: 5 } },
  { id: 'p5', name: '森林學校', icon: '🏫', mode: 'bingo', themes: ['home'], opts: { size: 3, lines: 1 } },
  { id: 'p6', name: '衣物市集', icon: '👕', mode: 'spelling', themes: ['clothes'], opts: { rounds: 5 } },
  { id: 'p7', name: '天氣山丘', icon: '⛅', mode: 'buzzer', themes: ['nature'], opts: { rounds: 8 } },
  { id: 'p8', name: '拔河大橋', icon: '🪢', mode: 'tug', themes: ['sports'], opts: {} },
];

const KEY = 'tianrui-pixel-stages';

export function loadProgress() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || '{}');
    return { stars: s.stars || {}, at: Number.isInteger(s.at) ? s.at : 0 };
  } catch {
    return { stars: {}, at: 0 };
  }
}

export function saveProgress(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export const isUnlocked = (p, i) => i === 0 || (p.stars[STAGES[i - 1].id] || 0) > 0;
export const totalStars = (p) => Object.values(p.stars).reduce((a, b) => a + b, 0);

export function starsFor(result) {
  const s = result && result.stats;
  const n = s ? s.right + s.wrong : 0;
  if (!n) return 2;
  const acc = s.right / n;
  return acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
}

// Called by screens/game.js when a game launched from the pixel map finishes.
export function recordStage(id, result) {
  const p = loadProgress();
  const i = STAGES.findIndex((s) => s.id === id);
  if (i < 0) return;
  p.stars[id] = Math.max(p.stars[id] || 0, starsFor(result));
  p.at = i;
  saveProgress(p);
}

export function launchStage(stage) {
  const mode = MODE_BY_ID[stage.mode];
  const cls = activeClass();
  const grade = Math.min(6, Math.max(1, cls.grade || 3));
  const grades = Array.from({ length: grade }, (_, k) => k + 1);
  let source = { type: 'bank', grades, themes: stage.themes, extended: false };
  let pool = buildPool(source);
  if (pool.length < 16) {
    source = { type: 'bank', grades, themes: [], extended: false };
    pool = buildPool(source);
  }
  const n = mode.teams ? Math.min(mode.teams.max, Math.max(mode.teams.min, mode.teams.def)) : 0;
  const teams = mode.teams ? cls.teams.slice(0, n).map((t) => ({ ...t })) : [];
  const opts = {};
  for (const o of mode.options) opts[o.key] = o.key in stage.opts ? stage.opts[o.key] : o.default;
  const types = mode.usesTypes ? recommendedTypes(grade) : [];
  go('game', {
    cfg: { mode: stage.mode, source, types, teams, teamIndexes: teams.map((_, i) => i), opts, maxGrade: grade, pixelStage: stage.id },
    pool,
  });
}
