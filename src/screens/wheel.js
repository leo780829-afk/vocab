import { h, clear } from '../core/dom.js';
import { emo } from '../core/emoji.js';
import { go } from '../router.js';
import { activeClass, adjustTeamPoints, save } from '../core/store.js';
import { sfx } from '../core/sfx.js';
import { celebrate, muteButton, iconBtn, toggleFullscreen, toast, confirmDialog } from '../core/ui.js';

// 幸運大轉盤: a prize wheel for the classroom whiteboard. Preset packs + live editing, saved in localStorage.
const KEY = 'vocab-wheel-v1';
const MAX_SLICES = 12;
const MIN_SLICES = 2;
const SPIN_MS = 4200;

export const PRESETS = {
  reward: { id: 'reward', icon: '🎁', name: '獎勵轉盤', slices: ['加 1 分', '加 2 分', '加 3 分', '貼紙 1 張', '貼紙 2 張', '免背 1 字', '全隊加 1 分', '再轉一次'] },
  fun: { id: 'fun', icon: '🎲', name: '趣味挑戰', slices: ['深蹲 5 下', '大聲唸單字 3 遍', '幫老師擦黑板', '模仿小動物 3 秒', '安全過關！', '全班鼓掌'] },
  mixed: { id: 'mixed', icon: '⭐', name: '綜合獎懲', slices: ['加 2 分', '深蹲 5 下', '貼紙 1 張', '大聲唸單字 3 遍', '全隊加 1 分', '幫老師擦黑板', '再轉一次', '全班鼓掌'] },
};

// warm pastel watercolor slice colours (paper-friendly, dark navy text on all of them)
const COLORS = ['#f6c9bd', '#f8e2a0', '#c6e2c0', '#bcd8ee', '#d9caea', '#f7d3a1', '#bfe0da', '#f3bfcf', '#e3e7b4', '#cfd3f0', '#f2d9c0', '#c9e6ef'];

const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.packs && typeof d.packs === 'object') {
      const packs = {};
      for (const id of Object.keys(PRESETS)) {
        const list = Array.isArray(d.packs[id]) ? d.packs[id].filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim().slice(0, 12)) : null;
        packs[id] = list && list.length >= MIN_SLICES ? list.slice(0, MAX_SLICES) : PRESETS[id].slices.slice();
      }
      return { active: PRESETS[d.active] ? d.active : 'reward', packs };
    }
  } catch (e) {
    /* ignore broken storage */
  }
  return { active: 'reward', packs: Object.fromEntries(Object.values(PRESETS).map((p) => [p.id, p.slices.slice()])) };
}
function persist(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    /* storage full / blocked: the wheel still works for this session */
  }
}

const norm = (a) => ((a % 360) + 360) % 360;

// points a slice label awards: 加 N 分 / 全隊加 N 分
function pointsOf(label) {
  const m = /^(全隊)?\s*加\s*(\d+)\s*分/.exec(label.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)));
  return m ? { all: !!m[1], n: Number(m[2]) } : null;
}

export function renderWheel() {
  const state = load();
  let rotation = 0;
  let spinning = false;
  let raf = 0;
  let editing = false;
  let destroyed = false;

  const slices = () => state.packs[state.active];

  // ---------- wheel ----------
  const SIZE = 1000;
  const C = SIZE / 2;
  const R = 440;
  const svg = svgEl('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'wheel-svg', 'aria-hidden': 'true' });
  const defs = svgEl('defs');
  defs.innerHTML = `<radialGradient id="wh-shine" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    <filter id="wh-shadow" x="-10%" y="-10%" width="120%" height="125%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#3b2a12" flood-opacity="0.28"/></filter>`;
  svg.appendChild(defs);
  const rotor = svgEl('g', { class: 'wheel-rotor' });
  const slicesG = svgEl('g', { class: 'wheel-slices' });
  rotor.appendChild(slicesG);
  svg.appendChild(rotor);
  // fixed rim (does not spin) + hub
  const rim = svgEl('g', { class: 'wheel-rim' });
  rim.appendChild(svgEl('circle', { cx: C, cy: C, r: R + 26, fill: 'none', stroke: '#e9c58a', 'stroke-width': 44, filter: 'url(#wh-shadow)' }));
  rim.appendChild(svgEl('circle', { cx: C, cy: C, r: R + 48, fill: 'none', stroke: '#8a5e33', 'stroke-width': 6 }));
  rim.appendChild(svgEl('circle', { cx: C, cy: C, r: R + 4, fill: 'none', stroke: '#8a5e33', 'stroke-width': 5 }));
  const pegs = svgEl('g');
  for (let k = 0; k < 16; k++) {
    const a = ((k + 0.5) / 16) * Math.PI * 2;
    pegs.appendChild(svgEl('circle', { cx: C + Math.sin(a) * (R + 26), cy: C - Math.cos(a) * (R + 26), r: 8, fill: '#fff7e2', stroke: '#b98a4c', 'stroke-width': 3 }));
  }
  rim.appendChild(pegs);
  svg.appendChild(rim);

  const hub = h('button.wheel-hub', { 'aria-label': '開始轉' }, h('span', '轉！'));
  const pointer = h('div.wheel-pointer', h('div.wheel-pointer-shape'));
  const wheelBox = h('div.wheel-box', svg, hub, pointer);
  const spinBtn = h('button.btn.primary.wheel-spin', '🎡 開始轉！');
  const stage = h('div.wheel-stage', wheelBox, spinBtn);

  const setRotation = (deg) => {
    rotation = deg;
    rotor.setAttribute('transform', `rotate(${deg} ${C} ${C})`);
    wheelBox.dataset.rotation = norm(deg).toFixed(2);
  };

  // polar point, angle in degrees clockwise from the top
  const pt = (deg, r) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];

  function drawWheel() {
    clear(slicesG);
    const list = slices();
    const n = list.length;
    const step = 360 / n;
    list.forEach((label, i) => {
      const a0 = i * step;
      const a1 = (i + 1) * step;
      const [x0, y0] = pt(a0, R);
      const [x1, y1] = pt(a1, R);
      const d = n === 1 ? `M ${C - R} ${C} A ${R} ${R} 0 1 1 ${C + R} ${C} A ${R} ${R} 0 1 1 ${C - R} ${C} Z` : `M ${C} ${C} L ${x0} ${y0} A ${R} ${R} 0 ${step > 180 ? 1 : 0} 1 ${x1} ${y1} Z`;
      slicesG.appendChild(svgEl('path', { d, fill: COLORS[i % COLORS.length], stroke: '#fffaf0', 'stroke-width': 5, 'stroke-linejoin': 'round', 'data-i': i }));
    });
    // soft watercolor light
    slicesG.appendChild(svgEl('circle', { cx: C, cy: C, r: R, fill: 'url(#wh-shine)', 'pointer-events': 'none' }));
    const fontSize = n <= 6 ? 58 : n <= 8 ? 52 : n <= 10 ? 44 : 38;
    list.forEach((label, i) => {
      const mid = (i + 0.5) * step;
      // text runs along the radius; flip the left half so it is never upside down
      const flip = mid > 180;
      const t = svgEl('text', {
        x: flip ? C - R + 34 : C + R - 34,
        y: C,
        'text-anchor': flip ? 'start' : 'end',
        'dominant-baseline': 'central',
        'font-size': Math.min(fontSize, label.length > 7 ? fontSize * 0.82 : fontSize),
        class: 'wheel-label',
        transform: `rotate(${mid - 90 + (flip ? 180 : 0)} ${C} ${C})`,
        'data-i': i,
      });
      t.textContent = label;
      slicesG.appendChild(t);
    });
  }

  // ---------- side panel ----------
  const presetRow = h('div.wheel-presets');
  const listBox = h('div.wheel-list');
  const panel = h('aside.wheel-panel');
  const editBtn = h('button.btn.wheel-edit-toggle', '✏️ 編輯項目');

  function renderPresets() {
    clear(presetRow);
    for (const p of Object.values(PRESETS)) {
      const b = h(`button.wheel-preset${state.active === p.id ? '.on' : ''}`, { dataset: { preset: p.id }, disabled: spinning }, emo(p.icon), h('span', p.name));
      b.addEventListener('click', () => {
        if (spinning || state.active === p.id) return;
        state.active = p.id;
        persist(state);
        sfx('tap');
        drawWheel();
        renderPresets();
        renderList();
      });
      presetRow.appendChild(b);
    }
  }

  function changed() {
    persist(state);
    drawWheel();
    renderList();
  }

  function renderList() {
    clear(listBox);
    const list = slices();
    listBox.append(h('div.wheel-list-head', h('b', `${PRESETS[state.active].name}`), h('small', `共 ${list.length} 格`)));
    list.forEach((label, i) => {
      const swatch = h('span.wheel-swatch', { style: { background: COLORS[i % COLORS.length] } });
      if (!editing) {
        listBox.append(h('div.wheel-item', swatch, h('span.wheel-item-text', label)));
        return;
      }
      const input = h('input.wheel-input', { value: label, maxlength: 12, 'aria-label': `第 ${i + 1} 格` });
      input.addEventListener('change', () => {
        const v = input.value.trim().slice(0, 12);
        if (!v) {
          input.value = list[i];
          return;
        }
        list[i] = v;
        changed();
      });
      const del = h('button.wheel-del', { 'aria-label': `刪除 ${label}`, disabled: list.length <= MIN_SLICES }, '✕');
      del.addEventListener('click', () => {
        if (list.length <= MIN_SLICES) return toast('至少要留 2 格');
        list.splice(i, 1);
        sfx('tap');
        changed();
      });
      listBox.append(h('div.wheel-item.editing', swatch, input, del));
    });
    if (editing) {
      const add = h('button.btn.wheel-add', { disabled: list.length >= MAX_SLICES }, '＋ 新增一格');
      add.addEventListener('click', () => {
        if (list.length >= MAX_SLICES) return toast(`最多 ${MAX_SLICES} 格`);
        list.push('新項目');
        sfx('tap');
        changed();
        const inputs = listBox.querySelectorAll('.wheel-input');
        const last = inputs[inputs.length - 1];
        if (last) {
          last.focus();
          last.select();
        }
      });
      const reset = h('button.btn.wheel-reset', '↺ 恢復預設');
      reset.addEventListener('click', async () => {
        if (!(await confirmDialog(`把「${PRESETS[state.active].name}」恢復成預設項目？`))) return;
        state.packs[state.active] = PRESETS[state.active].slices.slice();
        changed();
      });
      listBox.append(h('div.wheel-edit-actions', add, reset));
    }
  }

  editBtn.addEventListener('click', () => {
    if (spinning) return;
    editing = !editing;
    editBtn.textContent = editing ? '✓ 完成編輯' : '✏️ 編輯項目';
    editBtn.classList.toggle('on', editing);
    sfx('tap');
    renderList();
  });

  panel.append(h('div.wheel-panel-title', '選擇轉盤'), presetRow, listBox, editBtn);

  // ---------- spin ----------
  function tick() {
    pointer.classList.remove('tick');
    void pointer.offsetWidth;
    pointer.classList.add('tick');
    sfx('tick');
  }

  function spin() {
    if (spinning) return;
    spinning = true;
    closeResult();
    spinBtn.disabled = true;
    hub.disabled = true;
    renderPresets();
    const list = slices();
    const n = list.length;
    const step = 360 / n;
    const winner = Math.floor(Math.random() * n);
    // land with the winner's slice under the top pointer, a little off centre so it never looks scripted
    const jitter = (Math.random() - 0.5) * step * 0.6;
    const targetMod = norm(-((winner + 0.5) * step + jitter));
    const start = rotation;
    const turns = 5 + Math.floor(Math.random() * 2); // 5–6 full turns
    const delta = turns * 360 + norm(targetMod - norm(start));
    const end = start + delta;
    const t0 = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 4); // strong ease-out: fast start, long slow finish
    let lastBoundary = Math.floor((start + step / 2) / step);
    const frame = (now) => {
      if (destroyed) return;
      const t = Math.min(1, (now - t0) / SPIN_MS);
      const cur = start + delta * ease(t);
      setRotation(cur);
      const b = Math.floor((cur + step / 2) / step);
      if (b !== lastBoundary) {
        lastBoundary = b;
        tick();
      }
      if (t < 1) raf = requestAnimationFrame(frame);
      else {
        setRotation(end);
        spinning = false;
        spinBtn.disabled = false;
        hub.disabled = false;
        renderPresets();
        showResult(winner);
      }
    };
    raf = requestAnimationFrame(frame);
  }
  spinBtn.addEventListener('click', spin);
  hub.addEventListener('click', spin);

  // ---------- result ----------
  let resultEl = null;
  function closeResult() {
    if (resultEl) resultEl.remove();
    resultEl = null;
  }

  function showResult(i) {
    const list = slices();
    const label = list[i];
    sfx('win');
    celebrate('big');
    const pts = pointsOf(label);
    const again = /再轉一次/.test(label);
    const cls = activeClass();
    const body = h('div.wheel-result-body');
    const card = h(
      'div.wheel-result-card',
      { style: { '--wc': COLORS[i % COLORS.length] } },
      h('div.wheel-result-kicker', '轉到了'),
      h('div.wheel-result-label', label),
      body,
    );
    const actions = h('div.wheel-result-actions');

    if (pts) {
      const teams = h('div.wheel-teams');
      const give = (idx) => {
        if (pts.all) cls.teams.forEach((_, k) => adjustTeamPoints(k, pts.n));
        else adjustTeamPoints(idx, pts.n);
        save();
        sfx('correct');
        toast(pts.all ? `全部隊伍 +${pts.n} 分` : `${cls.teams[idx].name} +${pts.n} 分`);
        closeResult();
      };
      body.append(h('div.wheel-result-hint', pts.all ? '要幫全部隊伍加上這幾分嗎？' : '要幫哪一隊加分？'));
      if (pts.all) {
        const all = h('button.btn.primary.wheel-team-all', `全部隊伍 +${pts.n} 分`);
        all.addEventListener('click', () => give(0));
        teams.append(all);
      } else {
        cls.teams.forEach((t, k) => {
          const b = h('button.wheel-team', { style: { '--tc': t.color }, dataset: { team: k } }, emo(t.emoji), h('span', t.name), h('small', `${cls.teamPoints[k] || 0} 分`));
          b.addEventListener('click', () => give(k));
          teams.append(b);
        });
      }
      body.append(teams);
    }

    const spinAgain = h('button.btn.primary', again ? '🎡 再轉一次！' : '🎡 再轉一次');
    spinAgain.addEventListener('click', () => {
      closeResult();
      spin();
    });
    const close = h('button.btn', '關閉');
    close.addEventListener('click', closeResult);
    actions.append(spinAgain, close);
    card.append(actions);
    resultEl = h('div.wheel-result', { dataset: { winner: String(i), label } }, card);
    resultEl.addEventListener('pointerdown', (e) => {
      if (e.target === resultEl) closeResult();
    });
    el.append(resultEl);
  }

  const header = h(
    'header.game-header',
    h('div.gh-left', h('button.btn.back', { onclick: () => go('home') }, '‹ 回首頁'), h('div.gh-title', emo('🎡'), h('span', '幸運大轉盤'))),
    h('div.gh-right', muteButton(), iconBtn('⛶', '全螢幕', toggleFullscreen)),
  );
  const el = h('div.screen.wheel-screen', { style: { '--wheel-paper': 'url(art/ui/paper.webp)' } }, header, h('main.wheel-main', stage, panel));

  drawWheel();
  setRotation(0);
  renderPresets();
  renderList();

  return {
    el,
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
    },
  };
}
