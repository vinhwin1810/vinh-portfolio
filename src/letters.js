// The headline is solid. Every letter sits on a spring: hit one and it jumps,
// its neighbours feel it, and whatever hit it comes back off the letter.
import { clamp } from './util.js';

export function makeLetters(intro, h1, hint) {
  const probe = document.createElement('canvas').getContext('2d');
  h1.setAttribute('aria-label', h1.innerText.replace(/\s+/g, ' ').trim());
  for (const node of [...h1.childNodes]) {
    if (node.nodeType !== 3) continue;
    const bits = document.createDocumentFragment();
    for (const ch of node.textContent) {
      if (!ch.trim()) { bits.append(ch); continue; }
      const s = document.createElement('span'); s.className = 'letter'; s.textContent = ch; s.setAttribute('aria-hidden', 'true'); bits.append(s);
    }
    node.replaceWith(bits);
  }
  const line = hint.firstElementChild;
  const bodies = [...h1.querySelectorAll('.letter'), line].map((el) => ({ el, x: 0, y: 0, a: 0, vx: 0, vy: 0, va: 0, queue: [], live: false }));

  // Boxes hug the ink of each letter, not its line box. offsetLeft ignores
  // transforms, so this is safe to call in the middle of a wobble.
  function measure() {
    const css = getComputedStyle(h1);
    probe.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    for (const b of bodies) {
      const { el } = b, x = intro.offsetLeft + el.offsetLeft, y = intro.offsetTop + el.offsetTop;
      if (el === line) { const h = el.offsetHeight; b.l = x; b.r = x + el.offsetWidth; b.t = y + Math.min(8, h * 0.2); b.b = y + h - Math.min(8, h * 0.2); continue; }
      const m = probe.measureText(el.textContent), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
      const base = y + (el.offsetHeight - A - D) / 2 + A;
      b.l = x - m.actualBoundingBoxLeft; b.r = x + m.actualBoundingBoxRight;
      b.t = base - m.actualBoundingBoxAscent; b.b = base + m.actualBoundingBoxDescent;
    }
  }

  // Where a moving point first enters a letter, and which way that face looks.
  function cast(x0, y0, x1, y1) {
    let best = null;
    const dx = x1 - x0, dy = y1 - y0;
    for (const b of bodies) {
      const tx1 = (b.l - x0) / dx, tx2 = (b.r - x0) / dx, ty1 = (b.t - y0) / dy, ty2 = (b.b - y0) / dy;
      const inX = dx ? Math.min(tx1, tx2) : x0 > b.l && x0 < b.r ? -Infinity : Infinity;
      const inY = dy ? Math.min(ty1, ty2) : y0 > b.t && y0 < b.b ? -Infinity : Infinity;
      const outX = dx ? Math.max(tx1, tx2) : Infinity, outY = dy ? Math.max(ty1, ty2) : Infinity;
      const t = Math.max(inX, inY);
      if (t < 0 || t > 1 || t > Math.min(outX, outY) || (best && t >= best.t)) continue;
      best = { t, b, x: x0 + dx * t, y: y0 + dy * t, nx: inX > inY ? -Math.sign(dx) : 0, ny: inX > inY ? 0 : -Math.sign(dy) };
    }
    return best;
  }

  function hit(x, y, ix, iy) {
    const power = Math.hypot(ix, iy), cap = Math.min(1, 1000 / (power || 1));
    for (const b of bodies) {
      const cx = (b.l + b.r) / 2, cy = (b.t + b.b) / 2, wide = (b.r - b.l) / 2;
      const d = Math.hypot(Math.max(0, Math.abs(x - cx) - wide), y - cy), k = Math.exp(-d / 95) * cap;
      if (k < 0.03) continue;
      const lever = clamp(((x - cx) * iy - (y - cy) * ix) / (wide * 700), -1, 1);
      // It travels out through the word like a wave.
      b.queue.push({ t: d / 1300, x: ix * k, y: iy * k - Math.abs(ix) * k * 0.35, a: lever * k * (b.el === line ? 1.2 : 9) }); b.live = true;
    }
  }

  function step(dt, still) {
    for (const b of bodies) {
      if (!b.live) continue;
      if (still) { b.queue.length = 0; b.live = false; continue; }
      for (const q of b.queue) if ((q.t -= dt) <= 0) { b.vx += q.x; b.vy += q.y; b.va += q.a; }
      b.queue = b.queue.filter((q) => q.t > 0);
      for (let left = dt; left > 0; left -= 1 / 240) {
        const h = Math.min(left, 1 / 240);
        b.vx += (-330 * b.x - 6.5 * b.vx) * h; b.vy += (-330 * b.y - 6.5 * b.vy) * h; b.va += (-260 * b.a - 6 * b.va) * h;
        b.x += b.vx * h; b.y += b.vy * h; b.a += b.va * h;
      }
      if (!b.queue.length && Math.abs(b.x) + Math.abs(b.y) + Math.abs(b.a) * 40 < 0.25 && Math.hypot(b.vx, b.vy) < 6) {
        b.x = b.y = b.a = b.vx = b.vy = b.va = 0; b.live = false; b.el.style.transform = ''; continue;
      }
      b.el.style.transform = `translate(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px) rotate(${b.a.toFixed(3)}rad)`;
    }
  }
  return { bodies, measure, cast, hit, step };
}
