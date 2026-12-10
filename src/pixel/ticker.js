// One requestAnimationFrame loop shared by every pixel canvas on screen.
const subs = new Set();
let raf = 0;
let last = 0;

function frame(t) {
  const dt = Math.min(100, last ? t - last : 16);
  last = t;
  for (const fn of [...subs]) {
    try {
      fn(dt, t);
    } catch (e) {
      console.error(e);
      subs.delete(fn);
    }
  }
  raf = subs.size ? requestAnimationFrame(frame) : 0;
  if (!raf) last = 0;
}

export function onTick(fn) {
  subs.add(fn);
  if (!raf) raf = requestAnimationFrame(frame);
  return () => subs.delete(fn);
}
