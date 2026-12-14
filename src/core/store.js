import { uid } from './dom.js';

const KEY = 'tianrui-vocab-v1';

import { CHARACTERS, characterById, characterTeam } from './characters.js';

export const TEAM_PRESETS = CHARACTERS.map(characterTeam);

export const DEFAULT_SETTINGS = {
  muted: false,
  sfxVolume: 0.7,
  speechVolume: 1,
  speechSpeed: 'normal', // 'normal' | 'slow'
  rateNormal: 0.9,
  rateSlow: 0.6,
  voiceURI: '',
  preferRecorded: true,
  autoPrefetchAudio: true,
  uiScale: 1,
  defaultTimer: 20,
  defaultRounds: 10,
  reduceMotion: false,
  addToMap: true,
  pointsPerStation: 10,
};

function newClass(name = '我的班級', grade = 3) {
  return {
    id: uid(),
    name,
    grade,
    teams: TEAM_PRESETS.slice(0, 5).map((t) => ({ ...t })),
    students: [],
    teamPoints: [0, 0, 0, 0, 0],
    history: [],
    wrong: {},
    rewards: {},
    created: Date.now(),
  };
}

function defaults() {
  const c = newClass('我的班級', 3);
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS },
    classes: [c],
    activeClassId: c.id,
    customLists: [],
    lastSetup: {},
  };
}

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const s = JSON.parse(raw);
    const d = defaults();
    s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
    if (!Array.isArray(s.classes) || !s.classes.length) {
      s.classes = d.classes;
      s.activeClassId = d.activeClassId;
    }
    s.classes.forEach(normalizeClass);
    if (!s.classes.find((c) => c.id === s.activeClassId)) s.activeClassId = s.classes[0].id;
    s.customLists = s.customLists || [];
    s.lastSetup = s.lastSetup || {};
    return s;
  } catch (e) {
    console.warn('無法讀取儲存資料，使用預設值', e);
    return defaults();
  }
}

function normalizeClass(c) {
  const old = Array.isArray(c.teams) ? c.teams.slice(0, 5) : [];
  const used = new Set();
  c.teams = Array.from({ length: 5 }, (_, i) => {
    const prior = old[i] || {};
    let character = characterById(prior.id);
    if (!character || used.has(character.id)) character = CHARACTERS.find(ch => !used.has(ch.id));
    used.add(character.id);
    const legacyDefault = /^(紅|藍|綠|黃|紫|橘)隊$/.test(prior.name || '');
    return { ...characterTeam(character), name: prior.name && !legacyDefault ? prior.name : character.teamName };
  });
  c.teamPoints = c.teamPoints || [];
  while (c.teamPoints.length < c.teams.length) c.teamPoints.push(0);
  c.students = c.students || [];
  c.history = c.history || [];
  c.wrong = c.wrong || {};
  c.rewards = c.rewards || {};
  c.grade = c.grade || 3;
  c.bonusPoints = c.bonusPoints || 0;
}

let saveTimer = null;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 150);
}
export function saveNow() {
  clearTimeout(saveTimer);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('儲存失敗', e);
  }
}
window.addEventListener('pagehide', saveNow);

export const getState = () => state;
export const settings = () => state.settings;
export function setSetting(k, v) {
  state.settings[k] = v;
  save();
  document.dispatchEvent(new CustomEvent('settings-changed', { detail: { key: k, value: v } }));
}

export function activeClass() {
  return state.classes.find((c) => c.id === state.activeClassId) || state.classes[0];
}
export function setActiveClass(id) {
  state.activeClassId = id;
  save();
}
export function addClass(name, grade) {
  const c = newClass(name, grade);
  state.classes.push(c);
  state.activeClassId = c.id;
  save();
  return c;
}
export function removeClass(id) {
  state.classes = state.classes.filter((c) => c.id !== id);
  if (!state.classes.length) state.classes.push(newClass());
  if (!state.classes.find((c) => c.id === state.activeClassId)) state.activeClassId = state.classes[0].id;
  save();
}

/* ---------- wrong-word tracking ---------- */
export function recordAnswer(wordId, correct) {
  if (!wordId) return;
  const c = activeClass();
  const rec = c.wrong[wordId] || { w: 0, r: 0, t: 0 };
  if (correct) {
    rec.r++;
    // A word leaves the review list once it has been answered right more often than wrong.
    if (rec.r >= rec.w) {
      delete c.wrong[wordId];
      save();
      return;
    }
  } else {
    rec.w++;
    rec.t = Date.now();
  }
  if (rec.w > 0) c.wrong[wordId] = rec;
  save();
}
export function wrongWordIds(cls = activeClass()) {
  return Object.entries(cls.wrong)
    .sort((a, b) => b[1].w - a[1].w || b[1].t - a[1].t)
    .map(([id]) => id);
}
export function clearWrong(cls = activeClass()) {
  cls.wrong = {};
  save();
}

/* ---------- scores / history ---------- */
/**
 * Saves one finished game.
 * - Team games: every team's score is added to that team's points.
 * - classWide (「全班一起」, one pseudo team called 全班): the class score is added ONCE, to the class-wide bonus
 *   (bonus). It must never also be added to team 1's points - the old code did both, so 1 right answer became 2 points.
 */
export function addGameResult({ mode, modeName, teams, scores, addPoints = true, bonus = 0, classWide = false }) {
  const c = activeClass();
  const entry = { ts: Date.now(), mode, modeName, teams: teams.map((t) => t.name), scores: scores.slice() };
  c.history.unshift(entry);
  c.history = c.history.slice(0, 200);
  if (addPoints) {
    if (!classWide) {
      scores.forEach((s, i) => {
        c.teamPoints[i] = Math.max(0, (c.teamPoints[i] || 0) + Math.max(0, s));
      });
    }
    if (bonus) c.bonusPoints = Math.max(0, (c.bonusPoints || 0) + Math.max(0, bonus));
  }
  save();
}
export function adjustTeamPoints(i, delta) {
  const c = activeClass();
  c.teamPoints[i] = Math.max(0, (c.teamPoints[i] || 0) + delta);
  save();
}
export const classTotal = (c = activeClass()) => c.teamPoints.reduce((a, b) => a + (b || 0), 0) + (c.bonusPoints || 0);

/* ---------- custom lists ---------- */
export function saveCustomList(list) {
  const i = state.customLists.findIndex((l) => l.id === list.id);
  if (i >= 0) state.customLists[i] = list;
  else state.customLists.unshift(list);
  save();
}
export function deleteCustomList(id) {
  state.customLists = state.customLists.filter((l) => l.id !== id);
  save();
}

export function setLastSetup(mode, cfg) {
  state.lastSetup[mode] = cfg;
  save();
}

/* ---------- backup ---------- */
export function exportData() {
  return JSON.stringify(state, null, 1);
}
export function importData(json) {
  const s = JSON.parse(json);
  if (!s || !Array.isArray(s.classes)) throw new Error('檔案格式不正確');
  localStorage.setItem(KEY, JSON.stringify(s));
  state = load();
  saveNow();
}
export function resetAll() {
  state = defaults();
  saveNow();
}
