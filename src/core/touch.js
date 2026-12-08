// Multi-touch friendly input. Game controls react on `pointerdown` (each finger fires its own
// event with its own pointerId), instead of `click`, which Chrome suppresses or merges when
// several fingers touch the board at the same time.

export function onTap(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    fn(e);
  });
  // Keyboard activation (Enter/Space on a focused <button>) arrives as a click with detail 0.
  el.addEventListener('click', (e) => {
    if (e.detail === 0 && !el.disabled) fn(e);
  });
  return el;
}

const EDITABLE = 'input, textarea, select, [contenteditable="true"]';

export function installGlobalTouchGuards() {
  // No long-press context menu / text selection / image drag on the whiteboard.
  document.addEventListener('contextmenu', (e) => {
    if (!e.target.closest(EDITABLE)) e.preventDefault();
  });
  document.addEventListener('selectstart', (e) => {
    if (!e.target.closest(EDITABLE)) e.preventDefault();
  });
  document.addEventListener('dragstart', (e) => e.preventDefault());
  // Pinch / double-tap zoom (Safari-specific gesture events + generic guard).
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault()));
  document.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 1 && !e.target.closest('.allow-scroll')) e.preventDefault();
    },
    { passive: false },
  );
  document.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) e.preventDefault();
    },
    { passive: false },
  );
  // NOTE: no touchend double-tap guard here. Preventing the default on touchend
  // breaks synthetic click/focus on inputs and, more importantly, can swallow a
  // second finger's tap during true multi-touch. Double-tap zoom is already
  // disabled via <meta viewport maximum-scale=1> and touch-action:none on game
  // surfaces, so the guard is unnecessary and harmful.
}
