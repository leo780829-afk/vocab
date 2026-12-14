import { h } from '../core/dom.js';
import { emo, wordPic, spriteFor } from '../core/emoji.js';
import { go } from '../router.js';
import { MODE_BY_ID } from '../games/index.js';
import { celebrate, muteButton, iconBtn, toggleFullscreen, medal } from '../core/ui.js';
import { sfx } from '../core/sfx.js';
import { addGameResult, settings } from '../core/store.js';
import { rankTeams } from '../games/common.js';

export function renderResult({ cfg, pool, result }) {
  const mode = MODE_BY_ID[cfg.mode];
  const teams = cfg.teams || [];
  const scores = result.scores || [];
  const hasTeams = teams.length > 0;
  const realTeams = hasTeams && !teams[0].classWide;

  // persist points + history - exactly once per finished game (result.saved guards a re-render of the same result)
  if (settings().addToMap !== false && !result.saved) {
    result.saved = true;
    if (realTeams) {
      addGameResult({ mode: cfg.mode, modeName: mode.name, teams, scores });
    } else if (hasTeams) {
      // 全班一起: the class's own score counts once, as class-wide points; never as team 1's points
      addGameResult({ mode: cfg.mode, modeName: mode.name, teams, scores, classWide: true, bonus: scores[0] || 0 });
    } else {
      addGameResult({ mode: cfg.mode, modeName: mode.name, teams: [], scores: [], bonus: (result.stats && result.stats.right) || 0 });
    }
  }

  let ranked = [];
  if (hasTeams) ranked = rankTeams(teams, scores);
  // Race: explicit finishing order (1st, 2nd, 3rd …) beats a score sort; equal places share a medal.
  const places = result.places;
  if (hasTeams && result.ranking) ranked = result.ranking.map((i) => ({ team: teams[i], index: i, score: scores[i] }));
  const topScore = ranked.length ? ranked[0].score : 0;
  const winnerName = result.winner >= 0 && teams[result.winner] ? teams[result.winner].name : ranked[0] && ranked[0].score > (ranked[1] ? ranked[1].score : -1) ? ranked[0].team.name : null;

  const placeOf = (r, i) => (places ? places[r.index] : ranked.findIndex((entry) => entry.score === r.score) + 1);
  const podiumFace = (r) => {
    const pose = result.poses && result.poses[r.index];
    const src = pose && spriteFor(r.team, pose);
    return src ? h('img.podium-sprite', { src, alt: '', draggable: 'false' }) : emo(r.team.emoji);
  };
  // every team gets a column (2-5 teams): never cut the list
  const podium = hasTeams
    ? h(
        'div.podium' + (places ? '.is-ranked' : '') + (ranked.length >= 5 ? '.many' : ''),
        { dataset: { teams: String(ranked.length) } },
        ranked.map((r, i) =>
          h(
            'div.podium-col',
            { dataset: { place: String(placeOf(r, i)) } },
            h('div.podium-emo', podiumFace(r)),
            h(
              'div.podium-bar',
              { style: { '--tc': r.team.color, height: places ? `${4 + 2.4 * (ranked.length - i)}rem` : `${6 + 10 * (topScore ? r.score / topScore : 0)}rem` } },
              h('div.podium-rank', places ? h('span.podium-place', medal(placeOf(r, i)), ` 第 ${placeOf(r, i)} 名`) : medal(placeOf(r, i))),
              h('div.podium-score', String(r.score)),
            ),
            h('div.podium-name', r.team.name),
            result.teamNotes ? h('div.podium-note', result.teamNotes[r.index]) : null,
          ),
        ),
      )
    : h('div.podium', h('div.podium-col', h('div.podium-emo', emo('⭐')), h('div.podium-bar', { style: { '--tc': '#FFB000', height: '12rem' } }, h('div.podium-score', String((result.stats && result.stats.right) || 0)), h('div.podium-rank', '答對')), h('div.podium-name', '全班')));

  const missed = result.missed || [];
  const missedBox = missed.length
    ? h(
        'div',
        h('div.result-note', `這些字再複習一下：`),
        h(
          'div.missed-list',
          missed.slice(0, 24).map((w) => h('div.missed-chip', wordPic(w, 'mc-pic') || emo('📝'), h('span', w.en), h('small', w.zh))),
        ),
      )
    : null;

  const title = hasTeams ? (winnerName ? `${winnerName} 獲勝！` : '精彩的平手！') : '完成！';

  const el = h(
    'div.screen.result',
    h('div.home-mini', { style: { position: 'absolute', top: '1rem', right: '1rem' } }, iconBtn('⛶', '全螢幕', toggleFullscreen), muteButton()),
    h('h1', emo(mode.icon), ' ', title),
    result.note ? h('div.result-note', result.note) : null,
    podium,
    missedBox,
    h(
      'div.result-actions',
      missed.length ? h('button.btn.primary', { onclick: () => go('setup', { mode: 'quiz', preset: { source: { type: 'wrong' } } }) }, emo('📝'), h('span', '複習錯字')) : null,
      h('button.btn', { onclick: () => go('setup', { mode: cfg.mode, preset: cfg.mapChallenge ? { mapChallenge: true } : {} }) }, emo('🔁'), h('span', '再玩一次')),
      cfg.mapChallenge ? h('button.btn', { onclick: () => go('map') }, emo('🗺️'), h('span', '回地圖')) : null,
      h('button.btn', { onclick: () => go('home') }, emo('🏠'), h('span', '回首頁')),
    ),
  );

  return {
    el,
    mounted: () => {
      sfx('win');
      if (!hasTeams || topScore > 0) celebrate('big');
    },
  };
}
