import { h } from '../core/dom.js';
import { go } from '../router.js';
import { MODE_BY_ID } from '../games/index.js';
import { gameShell, confirmDialog } from '../core/ui.js';
import { stopSpeech } from '../core/speech.js';
import { recordStage } from '../pixel/stages.js';

export function renderGame({ cfg, pool }) {
  const mode = MODE_BY_ID[cfg.mode];
  let ended = false;
  const ctx = {
    cfg,
    pool,
    mode,
    opts: cfg.opts,
    teams: cfg.teams,
    exit: () => {
      ended = true;
      go('setup', { mode: cfg.mode, preset: cfg.mapChallenge ? { mapChallenge: true, source: cfg.source } : {} });
    },
    finish: (result) => {
      if (ended) return;
      ended = true;
      if (cfg.pixelStage) recordStage(cfg.pixelStage, result); // 像素闖關地圖 stars
      setTimeout(() => go('result', { cfg, pool, result }), result.delay ?? 1200);
    },
    shell: (opts = {}) => gameShell({ title: mode.name, icon: mode.icon, onExit: () => ctx.exit(), ...opts }),
  };
  const instance = mode.start(ctx);
  const el = h('div.game-wrap', { dataset: { mode: mode.id } }, instance.el);
  return {
    el,
    mounted: () => instance.mounted && instance.mounted(),
    destroy: () => {
      ended = true;
      stopSpeech();
      instance.destroy && instance.destroy();
    },
    onBack: () => {
      confirmDialog('確定要離開這場遊戲嗎？', { ok: '離開', danger: true }).then((ok) => ok && ctx.exit());
      return false;
    },
  };
}
