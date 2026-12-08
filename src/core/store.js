import { uid } from './dom.js';

const KEY = 'tianrui-vocab-v1';

export const TEAM_PRESETS = [
  { name: '紅隊', color: '#FF5A5F', emoji: '🦁' },
  { name: '藍隊', color: '#3A86FF', emoji: '🐬' },
  { name: '綠隊', color: '#22B573', emoji: '🐸' },
  { name: '黃隊', color: '#FFB000', emoji: '🐥' },
  { name: '紫隊', color: '#8E5CF7', emoji: '🦄' },
  { name: '橘隊', color: '#FF7F11', emoji: '🦊' },
];

export const TEAM_COLORS = ['#FF5A5F', '#3A86FF', '#22B573', '#FFB000', '#8E5CF7', '#FF7F11', '#EC4899', '#14B8A6'];
export const TEAM_EMOJIS = ['🦁', '🐬', '🐸', '🐥', '🦄', '🦊', '🐼', '🐯', '🐨', '🐙', '🦖', '🚀'];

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
    teams: TEAM_PRESETS.slice(0, 4).map((t) => ({ ...t })),
    students: [],
    teamPoints: [0, 0, 0, 0],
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
  c.teams = Array.isArray(c.teams) && c.teams.length ? c.teams : TEAM_PRESETS.slice(0, 4).map((t) => ({ ...t }));
  while (c.teams.length < 4) c.teams.push({ ...TEAM_PRESETS[c.teams.length] });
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
export function addGameResult({ mode, modeName, teams, scores, addPoints = true, bonus = 0 }) {
  const c = activeClass();
  const entry = { ts: Date.now(), mode, modeName, teams: teams.map((t) => t.name), scores: scores.slice() };
  c.history.unshift(entry);
  c.history = c.history.slice(0, 200);
  if (addPoints) {
    scores.forEach((s, i) => {
      c.teamPoints[i] = Math.max(0, (c.teamPoints[i] || 0) + Math.max(0, s));
    });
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
