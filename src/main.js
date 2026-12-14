import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/fredoka/latin-500.css';
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-700.css';
import './styles/base.css';
import './styles/screens.css';
import './styles/games.css';

import { installGlobalTouchGuards } from './core/touch.js';
import { unlockAudio, sfx } from './core/sfx.js';
import { settings } from './core/store.js';
import { toast } from './core/ui.js';
import { BANK } from './core/words.js';
import { canCacheAudio, prefetchAudio } from './core/speech.js';
import { initRouter, go } from './router.js';

installGlobalTouchGuards();

function applyUiSettings() {
  const s = settings();
  document.documentElement.style.setProperty('--ui-scale', String(s.uiScale || 1));
  document.documentElement.classList.toggle('reduce-motion', !!s.reduceMotion);
}
applyUiSettings();
document.addEventListener('settings-changed', applyUiSettings);

// Audio must be unlocked by a real user activation. On iOS Safari that is touchend / click / keydown - NOT pointerdown
// (which is what the game buttons use). The listeners stay installed: iOS can suspend/interrupt the audio context again.
['touchend', 'pointerup', 'mouseup', 'click', 'keydown', 'pointerdown'].forEach((t) =>
  window.addEventListener(t, unlockAudio, { capture: true, passive: true }),
);

// every button gives a soft tap (answer options and judge/buzz pads make their own right/wrong/buzz sound)
document.addEventListener(
  'pointerdown',
  (e) => {
    const b = e.target.closest && e.target.closest('button.btn, button.icon-btn, .mode-tile, .tile');
    if (b && !b.disabled && !b.closest('.opt, .judge-btn, .pad, .bc-cell')) sfx('tap');
  },
  true,
);

let mutedToastAt = 0;
document.addEventListener('speech-muted', () => {
  if (Date.now() - mutedToastAt < 20000) return;
  mutedToastAt = Date.now();
  toast('🔇 目前是靜音，按畫面上的「已靜音」按鈕就能開聲音', 2600);
});

document.addEventListener('speech-unavailable', () => {
  toast('這台裝置目前無法播放英文發音，請看螢幕上的單字或到「設定」檢查語音。', 4000);
});

initRouter(document.getElementById('app'));
go('home', {}, { replace: true });

// PWA: offline support when served over http(s). (Opened from file:// it still runs, just without caching.)
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        if (canCacheAudio() && settings().autoPrefetchAudio) {
          const idle = window.requestIdleCallback || ((f) => setTimeout(f, 3000));
          idle(() => prefetchAudio(BANK).then((r) => { if (!r.complete) console.warn(`離線發音：${r.ok} / ${r.total} 個已存入，${r.failed.length} 個失敗，可到「設定」重試`); }));
        }
      })
      .catch((e) => console.warn('Service worker 註冊失敗', e));
  });
}

window.__vocabApp = { go, BANK };

// Test harness: lets the e2e suite launch any mode with deterministic settings
// without clicking through the setup screen. No effect on normal use.
import { MODE_BY_ID } from './games/index.js';
import { buildPool, recommendedTypes, questionSource } from './core/words.js';
import { activeClass } from './core/store.js';
window.__test = {
  go,
  // test hook: which question types would a game ask right now (respects mute / broken audio)?
  sampleTypes(types, n = 40, grade = 1) {
    const pool = buildPool({ type: 'bank', grades: [grade], themes: [], extended: false });
    const src = questionSource(pool, { types, allowAudio: true });
    return Array.from({ length: n }, () => src.next().type);
  },
  startMode(modeId, params = {}) {
    const { grades = [3], teamCount, types: forceTypes, ids, teamPatch, ...opts } = params;
    const mode = MODE_BY_ID[modeId];
    const source = { type: 'bank', grades, themes: [], extended: false };
    let pool = buildPool(source);
    if (ids) pool = pool.filter((w) => ids.includes(w.id));
    const cls = activeClass();
    const teamN = teamCount || (mode.teams ? mode.teams.def : 0);
    const teams = mode.teams
      ? teamN === 1
        ? [{ name: '全班', color: '#0D2543', emoji: '🌟', classWide: true }]
        : cls.teams.slice(0, teamN).map((t, i) => ({ ...t, ...(teamPatch && teamPatch[i]) }))
      : [];
    const cfgOpts = {};
    for (const o of mode.options) cfgOpts[o.key] = o.key in opts ? opts[o.key] : o.default;
    const types = mode.usesTypes ? forceTypes || recommendedTypes(Math.max(...grades)) : [];
    go('game', {
      cfg: { mode: modeId, source, types, teams, teamIndexes: teams.map((t, i) => (t.classWide ? -1 : i)), opts: cfgOpts, maxGrade: Math.max(...grades) },
      pool,
    });
  },
};
