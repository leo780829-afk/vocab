import { h, clear } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import { MODE_BY_ID } from '../games/index.js';
import { THEMES, GRADE_NAMES } from '../data/themes.js';
import { getState, activeClass, setLastSetup, save, wrongWordIds } from '../core/store.js';
import { buildPool, QTYPES, recommendedTypes, poolGradeRange } from '../core/words.js';
import { toast } from '../core/ui.js';
import { CHARACTERS, characterTeam } from '../core/characters.js';
import { sfx } from '../core/sfx.js';
import { audioUsable } from '../core/speech.js';

function minWordsFor(mode, opts) {
  if (mode.id === 'memory') return opts.pairs;
  if (mode.id === 'bingo') return opts.size * opts.size;
  if (mode.id === 'flashcards') return 1;
  return 4;
}

export function renderSetup({ mode: modeId, preset = {} }) {
  const mode = MODE_BY_ID[modeId];
  const cls = activeClass();
  const last = getState().lastSetup[modeId] || {};
  const st = getState();

  const defGrade = cls.grade || 3;
  const cfg = {
    mode: modeId,
    source: preset.source || last.source || { type: 'bank', grades: [defGrade], themes: [], extended: false },
    types: last.types || null,
    teamCount: last.teamCount || (mode.teams ? mode.teams.def : 0),
    opts: {},
    mapChallenge: !!preset.mapChallenge,
  };
  if (cfg.source.type === 'custom' && !st.customLists.find((l) => l.id === cfg.source.listId)) {
    cfg.source = { type: 'bank', grades: [defGrade], themes: [], extended: false };
  }
  if (cfg.source.type === 'wrong' && !wrongWordIds(cls).length) {
    cfg.source = { type: 'bank', grades: [defGrade], themes: [], extended: false };
  }
  for (const o of mode.options) cfg.opts[o.key] = last.opts && o.key in last.opts ? last.opts[o.key] : o.default;
  Object.assign(cfg.opts, preset.opts || {});
  if (mode.teams) cfg.teamCount = Math.min(mode.teams.max, Math.max(mode.teams.min, cfg.teamCount));

  const sourceBox = h('div.setup-block');
  const typesBox = h('div.setup-block');
  const teamsBox = h('div.setup-block');
  const optsBox = h('div.setup-block');
  const poolInfo = h('div.pool-info');
  const startBtn = h('button.btn.primary.start-btn', { onclick: start }, emo('🚀'), h('span', '開始遊戲'));

  let typesTouched = !!cfg.types;

  function pool() {
    return buildPool(cfg.source);
  }

  function refreshPoolInfo() {
    const p = pool();
    const withPic = p.filter((w) => w.img).length;
    const need = minWordsFor(mode, cfg.opts);
    clear(poolInfo);
    poolInfo.append(
      h('b', `共 ${p.length} 個單字`),
      h('span', `（有圖片 ${withPic} 個）`),
      p.length < need ? h('span.warn', `至少需要 ${need} 個單字`) : null,
      mode.minGradeHint && cfg.source.type === 'bank' && Math.max(...(cfg.source.grades.length ? cfg.source.grades : [6])) < mode.minGradeHint ? h('span.warn', '此遊戲建議三年級以上；低年級可開啟「給第一個字母」提示') : null,
    );
    startBtn.disabled = p.length < need;
  }

  function chip(label, active, onClick, extra = {}) {
    return h(`button.chip${active ? '.on' : ''}`, { onclick: onClick, ...extra }, label);
  }

  function renderSource() {
    clear(sourceBox);
    const src = cfg.source;
    const wrongN = wrongWordIds(cls).length;
    sourceBox.append(
      h('h3', emo('📚'), '單字來源'),
      h(
        'div.tabs',
        chip('課本字庫', src.type === 'bank', () => setSource({ type: 'bank', grades: [defGrade], themes: [], extended: false })),
        chip(`自訂單字表 (${st.customLists.length})`, src.type === 'custom', () => {
          if (!st.customLists.length) {
            toast('還沒有自訂單字表，請先到「自訂單字表」新增。');
            return;
          }
          setSource({ type: 'custom', listId: st.customLists[0].id });
        }),
        chip(`上次答錯的字 (${wrongN})`, src.type === 'wrong', () => {
          if (!wrongN) {
            toast('這個班級目前沒有答錯紀錄 👍');
            return;
          }
          setSource({ type: 'wrong' });
        }),
      ),
    );
    if (src.type === 'bank') {
      sourceBox.append(
        h('div.field-label', '年級（可複選）'),
        h(
          'div.chips',
          [1, 2, 3, 4, 5, 6].map((g) =>
            chip(GRADE_NAMES[g], src.grades.includes(g), () => {
              src.grades = src.grades.includes(g) ? src.grades.filter((x) => x !== g) : [...src.grades, g].sort();
              if (!src.grades.length) src.grades = [g];
              if (!typesTouched) cfg.types = null;
              renderSource();
              renderTypes();
              refreshPoolInfo();
            }),
          ),
          chip(
            '累積到此年級',
            false,
            () => {
              const mx = Math.max(...src.grades);
              src.grades = Array.from({ length: mx }, (_, i) => i + 1);
              renderSource();
              refreshPoolInfo();
            },
            { class: 'ghost' },
          ),
        ),
        h('div.field-label', '主題（不選＝全部）'),
        h(
          'div.chips.themes',
          chip('全部', !src.themes.length, () => {
            src.themes = [];
            renderSource();
            refreshPoolInfo();
          }),
          THEMES.map((t) =>
            chip([emo(t.icon), t.name], src.themes.includes(t.key), () => {
              src.themes = src.themes.includes(t.key) ? src.themes.filter((x) => x !== t.key) : [...src.themes, t.key];
              renderSource();
              refreshPoolInfo();
            }),
          ),
        ),
        h(
          'label.toggle',
          h('input', {
            type: 'checkbox',
            checked: !!src.extended,
            onchange: (e) => {
              src.extended = e.target.checked;
              refreshPoolInfo();
            },
          }),
          h('span', '加入延伸字彙（課綱「其他常用 800 字」中適合國小的字）'),
        ),
      );
    } else if (src.type === 'custom') {
      sourceBox.append(
        h('div.field-label', '選擇單字表'),
        h(
          'div.chips',
          st.customLists.map((l) =>
            chip(`${l.name}（${l.words.length}）`, src.listId === l.id, () => {
              src.listId = l.id;
              renderSource();
              refreshPoolInfo();
            }),
          ),
        ),
        h('button.btn.small', { onclick: () => go('lists') }, '編輯 / 新增單字表'),
      );
    } else {
      sourceBox.append(h('p.hint', `會優先出現這個班級答錯最多次的字。答對後會自動從複習清單移除。`));
    }
    sourceBox.append(poolInfo);
  }

  function setSource(s) {
    cfg.source = s;
    if (!typesTouched) cfg.types = null;
    renderSource();
    renderTypes();
    refreshPoolInfo();
  }

  function maxGrade() {
    if (cfg.source.type === 'bank') return Math.max(...cfg.source.grades);
    return poolGradeRange(pool())[1] || cls.grade || 3;
  }

  function renderTypes() {
    clear(typesBox);
    if (!mode.usesTypes) {
      typesBox.style.display = 'none';
      return;
    }
    const allowed = Object.keys(QTYPES).filter((t) => mode.allowAudio || !QTYPES[t].audio);
    if (!cfg.types) cfg.types = recommendedTypes(maxGrade()).filter((t) => allowed.includes(t));
    if (!cfg.types.length) cfg.types = allowed.filter((t) => !QTYPES[t].audio).slice(0, 2);
    typesBox.append(
      h('h3', emo('🧩'), '題型（可複選，隨機出題）'),
      h(
        'div.chips',
        allowed.map((t) =>
          chip(QTYPES[t].name, cfg.types.includes(t), () => {
            typesTouched = true;
            cfg.types = cfg.types.includes(t) ? cfg.types.filter((x) => x !== t) : [...cfg.types, t];
            if (!cfg.types.length) cfg.types = [t];
            renderTypes();
          }),
        ),
        chip(
          '依年級建議',
          false,
          () => {
            typesTouched = false;
            cfg.types = null;
            renderTypes();
          },
          { class: 'ghost' },
        ),
      ),
      mode.allowAudio ? null : h('p.hint', '同時作答的模式不使用聽力題，避免各區的聲音互相干擾。'),
      mode.allowAudio && !audioUsable() ? h('p.hint.mute-hint', '目前是靜音：聽音題會自動改成看字或看圖的題目，打開聲音後才會出聽音題。') : null,
      h('p.hint', '低年級：看圖・聽音；中年級加入拼字；高年級加入句子填空與中翻英。沒有圖片的單字會自動改用文字題。'),
    );
  }

  function renderTeams() {
    clear(teamsBox);
    if (!mode.teams) {
      teamsBox.style.display = 'none';
      return;
    }
    const { min, max } = mode.teams;
    const counts = [];
    for (let i = min; i <= max; i++) counts.push(i);
    teamsBox.append(
      h('h3', emo('👥'), mode.teams.label || '隊伍'),
      counts.length > 1
        ? h(
            'div.chips',
            counts.map((n) =>
              chip(n === 1 ? '全班一起' : `${n} ${mode.id === 'race' ? '人' : '隊'}`, cfg.teamCount === n, () => {
                cfg.teamCount = n;
                renderTeams();
              }),
            ),
          )
        : null,
      h('p.hint', '選擇每一隊的森林角色，點選角色可交換隊伍。'),
      h('div.character-grid', cls.teams.slice(0, cfg.teamCount === 1 ? 0 : cfg.teamCount).map((t, i) =>
        h('div.character-slot', { style: { '--tc': t.color } },
          h('div.character-options', CHARACTERS.map(ch => h('button.character-choice', {
            type: 'button', title: ch.name, 'aria-label': `第 ${i + 1} 隊選擇 ${ch.name}`,
            'aria-pressed': String(t.id === ch.id),
            onclick: () => {
              const other = cls.teams.findIndex(team => team.id === ch.id);
              const previous = cls.teams[i];
              if (other >= 0) cls.teams[other] = previous;
              cls.teams[i] = characterTeam(ch);
              save(); renderTeams();
            },
          }, emo(ch.emoji), h('strong', ch.name), h('small', ch.zh)))),
          h('input.team-name', { value: t.name, maxLength: 32, 'aria-label': `第 ${i + 1} 隊名稱`, oninput: e => { t.name = e.target.value || t.teamName; save(); } }),
        )
      )),
    );
  }

  function renderOpts() {
    clear(optsBox);
    if (!mode.options.length) {
      optsBox.style.display = 'none';
      return;
    }
    optsBox.append(h('h3', emo('⚙️'), '遊戲規則'));
    for (const o of mode.options) {
      optsBox.append(
        h('div.field-label', o.label),
        h(
          'div.chips',
          o.choices.map((c) =>
            chip(c.label, cfg.opts[o.key] === c.v, () => {
              cfg.opts[o.key] = c.v;
              renderOpts();
              refreshPoolInfo();
            }),
          ),
        ),
      );
    }
  }

  function start() {
    const p = pool();
    if (p.length < minWordsFor(mode, cfg.opts)) return;
    sfx('tap');
    setLastSetup(modeId, { source: cfg.source, types: typesTouched ? cfg.types : null, teamCount: cfg.teamCount, opts: cfg.opts });
    const teams = mode.teams ? (cfg.teamCount === 1 ? [{ name: '全班', color: '#0D2543', emoji: '🌟', classWide: true }] : cls.teams.slice(0, cfg.teamCount).map((t) => ({ ...t }))) : [];
    go('game', {
      cfg: { ...cfg, types: cfg.types || [], teams, teamIndexes: teams.map((t, i) => (t.classWide ? -1 : i)), maxGrade: maxGrade() },
      pool: p,
    });
  }

  renderSource();
  renderTypes();
  renderTeams();
  renderOpts();
  refreshPoolInfo();

  const el = h(
    'div.screen.setup',
    { style: { '--mc': mode.color } },
    h(
      'header.setup-header',
      h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'),
      h('div.setup-title', emo(mode.icon), h('div', h('h2', mode.name), h('p', mode.desc))),
      h('div.setup-class', emo('🏫'), cls.name),
    ),
    h('div.setup-cols.allow-scroll', h('div.setup-col', sourceBox, typesBox), h('div.setup-col', teamsBox, optsBox, startBtn)),
  );
  return { el };
}
