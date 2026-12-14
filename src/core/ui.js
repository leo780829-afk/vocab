import confetti from 'canvas-confetti';
import { h, clear } from './dom.js';
import { onTap } from './touch.js';
import { emo, wordPic } from './emoji.js';
import { settings, setSetting } from './store.js';
import { sfx } from './sfx.js';
import { speak, stopSpeech, audioUsable } from './speech.js';
import { promptTitle, blankSentence, QTYPES, silentSubstitute } from './words.js';

/* ---------------- fullscreen ---------------- */
export function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}
export function toggleFullscreen() {
  const d = document.documentElement;
  if (isFullscreen()) (document.exitFullscreen || document.webkitExitFullscreen)?.call(document);
  else (d.requestFullscreen || d.webkitRequestFullscreen)?.call(d, { navigationUI: 'hide' })?.catch?.(() => {});
}

/* ---------------- toast ---------------- */
export function toast(msg, ms = 2200) {
  const root = document.getElementById('overlay-root');
  const t = h('div.toast', msg);
  root.appendChild(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.remove(), 400);
  }, ms);
}

/* ---------------- modal ---------------- */
export function modal({ title, body, actions = [], wide = false, onClose, dismissible = true }) {
  const root = document.getElementById('overlay-root');
  const close = () => {
    back.remove();
    onClose && onClose();
  };
  const box = h(
    `div.modal${wide ? '.wide' : ''}`,
    title ? h('h2.modal-title', title) : null,
    h('div.modal-body.allow-scroll', body),
    actions.length
      ? h(
          'div.modal-actions',
          actions.map((a) =>
            h(
              `button.btn${a.primary ? '.primary' : ''}${a.danger ? '.danger' : ''}`,
              {
                onclick: () => {
                  const r = a.onClick ? a.onClick() : undefined;
                  if (r !== false) close();
                },
              },
              a.label,
            ),
          ),
        )
      : null,
  );
  const back = h('div.modal-back', box);
  if (dismissible) back.addEventListener('click', (e) => e.target === back && close());
  root.appendChild(back);
  return { close, box };
}

export function confirmDialog(message, { ok = '確定', cancel = '取消', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    modal({
      title: '請確認',
      body: h('p.confirm-text', message),
      actions: [
        { label: cancel, onClick: () => ((done = true), resolve(false)) },
        { label: ok, primary: !danger, danger, onClick: () => ((done = true), resolve(true)) },
      ],
      onClose: () => !done && resolve(false),
    });
  });
}

/* ---------------- confetti ---------------- */
export function celebrate(level = 'big') {
  if (settings().reduceMotion) return;
  if (level === 'small') {
    confetti({ particleCount: 40, spread: 60, startVelocity: 35, origin: { y: 0.7 }, scalar: 1.2 });
    return;
  }
  const end = Date.now() + 1800;
  const colors = ['#FF5A5F', '#3A86FF', '#22B573', '#FFB000', '#8E5CF7'];
  (function frame() {
    confetti({ particleCount: 6, angle: 60, spread: 70, origin: { x: 0, y: 0.7 }, colors, scalar: 1.4 });
    confetti({ particleCount: 6, angle: 120, spread: 70, origin: { x: 1, y: 0.7 }, colors, scalar: 1.4 });
    if (Date.now() < end) requestAnimationFrame(frame);
  })();
  confetti({ particleCount: 160, spread: 120, origin: { y: 0.55 }, colors, scalar: 1.5 });
}
export function burstAt(el, color) {
  if (settings().reduceMotion || !el) return;
  const r = el.getBoundingClientRect();
  confetti({
    particleCount: 30,
    spread: 70,
    startVelocity: 28,
    scalar: 1.1,
    ticks: 90,
    origin: { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight },
    colors: color ? [color, '#FFFFFF', '#FFD166'] : undefined,
  });
}

/* ---------------- icon buttons ---------------- */
export function iconBtn(icon, label, fn, cls = '') {
  const b = h(`button.icon-btn${cls ? '.' + cls : ''}`, { title: label, 'aria-label': label }, emo(icon), h('span.icon-btn-label', label));
  b.addEventListener('click', fn);
  return b;
}

/** The one big sound switch (🔊 / 🔇 + text). Mutes ALL audio: effects and word pronunciation; persisted in localStorage. */
export function setMuted(m) {
  setSetting('muted', !!m);
  if (m) stopSpeech();
}
export function muteButton() {
  const b = h('button.mute-pill', { type: 'button' });
  const render = () => {
    const m = !!settings().muted;
    clear(b);
    b.appendChild(emo(m ? '🔇' : '🔊'));
    b.appendChild(h('span.mute-label', m ? '已靜音' : '聲音開'));
    b.classList.toggle('off', m);
    b.setAttribute('aria-label', m ? '目前靜音，點一下開啟聲音' : '聲音開啟中，點一下靜音');
    b.setAttribute('aria-pressed', m ? 'true' : 'false');
  };
  b.addEventListener('click', () => {
    setMuted(!settings().muted);
    if (!settings().muted) sfx('tap');
  });
  const sync = () => {
    if (!b.isConnected && b.__seen) return document.removeEventListener('settings-changed', sync);
    b.__seen = b.isConnected || b.__seen;
    render();
  };
  document.addEventListener('settings-changed', sync);
  render();
  return b;
}

export function speedButton() {
  const b = h('button.icon-btn', { 'aria-label': '發音速度' });
  const render = () => {
    clear(b);
    const slow = settings().speechSpeed === 'slow';
    b.appendChild(emo(slow ? '🐢' : '🐇'));
    b.appendChild(h('span.icon-btn-label', slow ? '慢速' : '正常'));
  };
  b.addEventListener('click', () => {
    setSetting('speechSpeed', settings().speechSpeed === 'slow' ? 'normal' : 'slow');
    render();
  });
  render();
  return b;
}

export function fullscreenButton() {
  return iconBtn('⛶', '全螢幕', toggleFullscreen);
}

/* ---------------- game shell ---------------- */
export function gameShell({ title, icon, onExit, onPause, extraRight = [] }) {
  const status = h('div.gh-status');
  const header = h(
    'header.game-header',
    h('div.gh-left', h('img.gh-logo', { src: 'img/logo-small.png', alt: '天睿學習秘境', draggable: 'false' }), h('div.gh-title', emo(icon), h('span', title))),
    status,
    h(
      'div.gh-right',
      extraRight,
      speedButton(),
      muteButton(),
      iconBtn('⛶', '全螢幕', toggleFullscreen),
      onPause ? iconBtn('⏸️', '暫停', onPause) : null,
      iconBtn('🚪', '離開', async () => {
        if (await confirmDialog('確定要離開這場遊戲嗎？分數不會被記錄。', { ok: '離開', danger: true })) {
          stopSpeech();
          onExit();
        }
      }),
    ),
  );
  const body = h('main.game-body');
  const el = h('div.screen.game-screen', header, body);
  return {
    el,
    header,
    body,
    setStatus(content) {
      clear(status);
      if (content instanceof Node) status.appendChild(content);
      else status.textContent = content;
    },
  };
}

/* ---------------- countdown 3-2-1 ---------------- */
export function countdown(parent, { from = 3, text = '開始！' } = {}) {
  return new Promise((resolve) => {
    const ov = h('div.countdown-overlay');
    parent.appendChild(ov);
    let n = from;
    const show = () => {
      clear(ov);
      const num = h('div.countdown-num', n > 0 ? String(n) : text);
      ov.appendChild(num);
      sfx(n > 0 ? 'beep' : 'go');
      if (n-- > 0) setTimeout(show, 750);
      else
        setTimeout(() => {
          ov.remove();
          resolve();
        }, 650);
    };
    show();
  });
}

/* ---------------- timer bar ---------------- */
export function timerBar() {
  const fill = h('div.timer-fill');
  const el = h('div.timer-bar', fill);
  let raf = 0;
  let endAt = 0;
  let total = 0;
  let onEnd = null;
  let pausedLeft = null;
  let lastTickSec = 0;
  const tick = () => {
    const left = Math.max(0, endAt - performance.now());
    fill.style.transform = `scaleX(${left / total})`;
    el.classList.toggle('low', left < total * 0.25);
    // last 3 seconds: one soft tick per second
    const sec = Math.ceil(left / 1000);
    if (left > 0 && sec <= 3 && sec !== lastTickSec && total > 5000) { lastTickSec = sec; sfx('tick'); }
    if (left <= 0) {
      raf = 0;
      const f = onEnd;
      onEnd = null;
      f && f();
      return;
    }
    raf = requestAnimationFrame(tick);
  };
  return {
    el,
    start(seconds, cb) {
      cancelAnimationFrame(raf);
      if (!seconds) {
        el.style.visibility = 'hidden';
        return;
      }
      el.style.visibility = '';
      total = seconds * 1000;
      endAt = performance.now() + total;
      onEnd = cb;
      pausedLeft = null;
      lastTickSec = 0;
      raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      onEnd = null;
    },
    pause() {
      if (!raf) return;
      cancelAnimationFrame(raf);
      raf = 0;
      pausedLeft = endAt - performance.now();
    },
    resume() {
      if (pausedLeft == null || !onEnd) return;
      endAt = performance.now() + pausedLeft;
      pausedLeft = null;
      raf = requestAnimationFrame(tick);
    },
    isPaused() {
      return pausedLeft != null;
    },
  };
}

/* ---------------- question rendering ---------------- */
export function speakBtn(word, { kind = 'word', big = false, label } = {}) {
  const b = h(`button.speak-btn${big ? '.big' : ''}`, { 'aria-label': '播放發音' }, emo('🔊'), label ? h('span', label) : null);
  onTap(b, () => {
    b.classList.add('playing');
    speak(word, { kind }).finally(() => b.classList.remove('playing'));
  });
  return b;
}

/**
 * Prompt area for a multiple-choice question.
 * opts.audioButton: show a replay button for audio types; opts.compact for split screens.
 */
export function renderPrompt(q, { compact = false, showTitle = true } = {}) {
  const box = h(`div.prompt${compact ? '.compact' : ''}`, { dataset: { type: q.type } });
  const fill = () => {
    clear(box);
    box.dataset.type = q.type;
    fillPrompt(box, q, showTitle);
  };
  fill();
  // A listening question whose sound goes away while it is open (teacher mutes, or playback is broken) must not be
  // left as a bare play button: turn it into its silent twin (same options, readable clue).
  if (QTYPES[q.type].audio) {
    const sync = () => {
      if (!box.isConnected && box.__seen) return stop();
      box.__seen = box.isConnected || box.__seen;
      if (audioUsable()) return;
      const t = silentSubstitute(q.word, q.type);
      if (t) {
        q.type = t;
        fill();
      }
      stop();
    };
    const stop = () => {
      document.removeEventListener('settings-changed', sync);
      document.removeEventListener('audio-availability-changed', sync);
    };
    document.addEventListener('settings-changed', sync);
    document.addEventListener('audio-availability-changed', sync);
  }
  return box;
}

function fillPrompt(box, q, showTitle) {
  const w = q.word;
  if (showTitle) box.appendChild(h('div.prompt-title', promptTitle(q.type)));
  const main = h('div.prompt-main');
  switch (q.type) {
    case 'pic-en':
      main.appendChild(wordPic(w, 'prompt-pic'));
      if (w.ring) main.appendChild(h('div.prompt-ring-hint', '看金色框框裡的'));
      break;
    case 'scene-cloze':
      main.appendChild(emo('', 'prompt-pic scene-pic', w.simg));
      main.appendChild(h('div.prompt-sentence', blankSentence(w)));
      if (w.sz) main.appendChild(h('div.prompt-sentence-zh', w.sz));
      break;
    case 'listen-pic':
    case 'listen-en':
      main.appendChild(speakBtn(w, { big: true }));
      break;
    case 'en-pic':
      main.appendChild(h('div.prompt-en', w.en));
      break;
    case 'en-zh':
      main.appendChild(h('div.prompt-en', w.en));
      // sign cards print the Chinese meaning, which is exactly the answer here -> blank sign
      if (w.img && w.g && w.g <= 2) main.appendChild(wordPic(w, 'prompt-pic small', { blankSign: true }));
      break;
    case 'zh-en':
      main.appendChild(h('div.prompt-zh', w.zh));
      break;
    case 'spell-choice':
      if (w.img) main.appendChild(wordPic(w, 'prompt-pic small'));
      main.appendChild(h('div.prompt-zh.small', w.zh));
      break;
    case 'sentence':
      main.appendChild(h('div.prompt-sentence', blankSentence(w)));
      if (w.sz) main.appendChild(h('div.prompt-sentence-zh', w.sz));
      break;
  }
  box.appendChild(main);
}

// Text options stay on ONE line: the label never wraps (white-space: nowrap in CSS); when it would be wider than
// its button, only that button's text is scaled down (--fit-size) to fit. Short words keep their full size and
// the button box never changes. Only if the fitted size would drop under a readable minimum (1.1rem) does the
// text keep that minimum and wrap (.fit-wrap) as a last resort. Re-fitted whenever the button's width changes.
const FIT_MIN_REM = 1.1;
const fitWidths = new WeakMap();
let fitObserver = null;
export function fitOptionText(b) {
  const span = b.querySelector(':scope > span');
  if (!span || !b.isConnected) return;
  b.classList.remove('fit-shrunk', 'fit-wrap');
  b.style.removeProperty('--fit-size');
  const cs = getComputedStyle(b);
  const avail = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const text = span.offsetWidth; // one line (nowrap): the full width of the label
  if (avail <= 0 || text <= avail + 0.5) return;
  const base = parseFloat(cs.fontSize);
  const min = Math.min(base, FIT_MIN_REM * parseFloat(getComputedStyle(document.documentElement).fontSize));
  const size = Math.floor(((base * avail) / text) * 0.96 * 10) / 10;
  b.style.setProperty('--fit-size', `${Math.max(size, min)}px`);
  b.classList.add(size >= min ? 'fit-shrunk' : 'fit-wrap');
}
function observeFit(b) {
  if (typeof ResizeObserver === 'undefined') return;
  fitObserver ||= new ResizeObserver((entries) => {
    for (const e of entries) {
      const el = e.target;
      if (!el.isConnected) {
        fitObserver.unobserve(el);
        continue;
      }
      const w = Math.round(e.contentRect.width);
      if (!w || fitWidths.get(el) === w) continue; // only the width matters; a height change never refits
      fitWidths.set(el, w);
      fitOptionText(el);
    }
  });
  fitObserver.observe(b);
  // web font arriving after the first fit changes the text width
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => fitOptionText(b));
}

export function renderOption(opt, { compact = false } = {}) {
  const b = h(`button.opt${compact ? '.compact' : ''}`);
  if (opt.img) {
    b.classList.add('opt-pic');
    b.appendChild(emo(opt.emoji, 'opt-emo', opt.img));
  } else {
    b.classList.add(opt.en ? 'opt-en' : 'opt-zh');
    // (no length-based size classes any more: fitOptionText shrinks only the labels that really overflow)
    b.appendChild(h('span', opt.label));
    observeFit(b);
  }
  return b;
}

/** Tag the correct option so the e2e tests (and only they) can find it.
 *  Harmless in production — just a data attribute. */
export function markCorrect(buttons, q) {
  buttons.forEach((b, i) => {
    b.dataset.correct = i === q.correct ? '1' : '0';
  });
}

/** After answering: reveal which option was right (and the word). */
export function revealOptions(buttons, q, chosen) {
  buttons.forEach((b, i) => {
    b.disabled = true;
    if (i === q.correct) b.classList.add('right');
    else if (i === chosen) b.classList.add('wrong');
    else b.classList.add('dim');
  });
}

export function answerCaption(w) {
  return h('div.answer-caption', wordPic(w, 'ac-pic'), h('span.ac-en', w.en), h('span.ac-zh', w.zh));
}

export function teamBadge(team, score) {
  return h('div.team-badge', { style: { '--tc': team.color } }, emo(team.emoji), h('span.tb-name', team.name), score != null ? h('span.tb-score', String(score)) : null);
}

/** Round place badge (1 gold, 2 silver, 3 bronze, 4+ paper) — plain CSS, so it reads at any size. */
export function medal(place) {
  return h(`span.medal.m${Math.min(place, 4)}`, String(place));
}
