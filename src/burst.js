// The hit. Flat starbursts stacked in depth: the first ones go off behind the
// mountains, the last one comes at the lens and becomes the next page.
import { TAU, clamp, lerp, rng, easeOut, easeOutExpo, easeIn, rgba } from './util.js';
import { glow } from './sky.js';

export const BURST = { hold: 0.08, flood: 0.52, end: 1.12, back: 0.62, shut: 0.34 };

function spikes(seed, n, depth) {
  const r = rng(seed), pts = [];
  for (let i = 0; i < n * 2; i++) {
    const out = i % 2 === 0;
    pts.push({ a: (i / (n * 2)) * TAU + (r() - 0.5) * 0.09, r: out ? lerp(0.8, 1.12, r()) : depth * lerp(0.9, 1.1, r()) });
  }
  return pts;
}
const SHAPES = [spikes(3, 13, 0.52), spikes(9, 11, 0.56), spikes(14, 15, 0.62)];

function star(ctx, shape, x, y, radius, turn) {
  ctx.beginPath();
  for (const p of shape) ctx.lineTo(x + Math.cos(p.a + turn) * p.r * radius, y + Math.sin(p.a + turn) * p.r * radius);
  ctx.closePath(); ctx.fill();
}

export function makeBurst(route, x, y, W, H, still) {
  const r = rng((x * 31 + y * 17) | 0);
  const cover = Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y));
  const bits = [];
  for (let i = 0; i < 84; i++) {
    bits.push({ a: r() * TAU, d: lerp(4, 26, r()), k: lerp(3.4, 6.4, r()), s: lerp(2, 7, Math.pow(r(), 2)), spin: lerp(-5, 5, r()), tone: r() });
  }
  return { route, x, y, W, H, cover, bits, t: 0, still, mode: 'out' };
}

// What the background stars feel.
export function wave(b) {
  if (!b || b.still || b.mode !== 'out' || b.t < BURST.hold) return null;
  const t = b.t - BURST.hold;
  return { x: b.x, y: b.y, r: easeOut(t / 0.9) * b.cover * 1.1, width: b.H * 0.13, power: b.H * 0.075 * (1 - clamp(t / 0.95)) };
}

export const shake = (b) => (!b || b.still || b.mode !== 'out' || b.t < BURST.hold ? 0 : Math.pow(1 - clamp((b.t - BURST.hold) / 0.5), 2) * 9);

export function drawBurstBack(ctx, b) {
  if (b.still || b.mode !== 'out') return;
  const t = b.t - BURST.hold, { route, x, y, H } = b;
  if (t < 0) return;
  const g = easeOutExpo(t / 0.8);
  ctx.globalAlpha = 0.9 * (1 - clamp(t / 0.9) * 0.4);
  const q = H * 1.5 * g;
  ctx.drawImage(glow(route.color), x - q, y - q, q * 2, q * 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = route.deep; star(ctx, SHAPES[0], x, y, H * 0.50 * g, t * 0.5);
  ctx.fillStyle = route.color; star(ctx, SHAPES[1], x, y, H * 0.36 * easeOutExpo((t - 0.03) / 0.8), -t * 0.6);
  ctx.fillStyle = route.light; star(ctx, SHAPES[2], x, y, H * 0.21 * easeOutExpo((t - 0.06) / 0.7), t * 0.9);
}

export function bit(ctx, x, y, s, a) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? s * 0.34 : s, k = a + (i * TAU) / 8;
    ctx.lineTo(x + Math.cos(k) * r, y + Math.sin(k) * r);
  }
  ctx.closePath(); ctx.fill();
}

export function drawBurstFront(ctx, b) {
  const { route, x, y, W, H, cover } = b;

  if (b.still) {
    // Reduced motion: a plain fade to the page colour.
    ctx.globalAlpha = b.mode !== 'back' ? clamp(b.t / 0.3) : 1 - clamp(b.t / 0.3);
    ctx.fillStyle = route.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    return;
  }

  if (b.mode === 'back') {
    const k = 1 - easeOut(b.t / BURST.back);
    ctx.fillStyle = route.color; star(ctx, SHAPES[1], x, y, cover * 1.95 * k, k * 0.7);
    return;
  }

  if (b.mode === 'shut') {
    const k = easeIn(b.t / BURST.shut);
    ctx.fillStyle = route.light; star(ctx, SHAPES[2], x, y, cover * 2.1 * Math.min(1, k * 1.25), k * 0.5);
    ctx.fillStyle = route.color; star(ctx, SHAPES[1], x, y, cover * 2.1 * k, 0.7 - k * 0.7);
    return;
  }

  // The frame it lands on: everything stops for a beat, the star goes white.
  if (b.t < BURST.hold) {
    ctx.fillStyle = '#FFFFFF'; bit(ctx, x, y, H * 0.085, 0.2);
    return;
  }

  const t = b.t - BURST.hold;
  ctx.lineWidth = Math.max(0.5, 7 * (1 - t / 0.7));
  if (t < 0.7) {
    ctx.strokeStyle = rgba(route.light, 0.85 * (1 - t / 0.7));
    ctx.beginPath(); ctx.arc(x, y, easeOut(t / 0.75) * cover * 0.95, 0, TAU); ctx.stroke();
  }
  for (const p of b.bits) {
    const d = p.d * Math.exp(p.k * t), s = p.s * (1 + d / (H * 0.16));
    if (d > cover * 1.2) continue;
    ctx.fillStyle = p.tone < 0.4 ? route.light : p.tone < 0.8 ? route.color : route.deep;
    bit(ctx, x + Math.cos(p.a) * d, y + Math.sin(p.a) * d + t * t * H * 0.12, s, p.spin * t);
  }

  const f = (b.t - BURST.flood) / (BURST.end - BURST.flood);
  if (f > 0) {
    const size = cover * 2.1;
    ctx.fillStyle = route.light; star(ctx, SHAPES[2], x, y, size * easeIn(f * 1.22), f * 0.5);
    ctx.fillStyle = route.color; star(ctx, SHAPES[1], x, y, size * easeIn(f), 0.7 - f * 0.7);
  }
}

// A burst that opens and shuts again. Used when somebody changes shape: the
// screen stays, the person does not.
export function makePop(route, x, y, R, extra = []) {
  const r = rng((x * 13 + y * 7) | 0), bits = [];
  for (let i = 0; i < 46; i++) {
    const a = r() * TAU, v = lerp(0.8, 3.4, r()) * R;
    bits.push({ vx: Math.cos(a) * v, vy: Math.sin(a) * v - R * 0.9, s: R * lerp(0.025, 0.075, r()), spin: lerp(-9, 9, r()), color: [route.light, route.color, route.deep, ...extra][i % (3 + extra.length)] });
  }
  return { route, x, y, R, t: 0, life: 0.95, bits };
}

export function drawPop(ctx, p) {
  const { x, y, R, route, t } = p, open = (d) => easeOutExpo((t - d) / 0.36) * (1 - easeIn((t - 0.24 - d) / 0.36));
  const g = open(0), q = R * 2.4 * g;
  if (g > 0) {
    ctx.globalAlpha = 0.85; ctx.drawImage(glow(route.color), x - q, y - q, q * 2, q * 2); ctx.globalAlpha = 1;
    ctx.fillStyle = route.deep; star(ctx, SHAPES[0], x, y, R * g, t * 1.1);
    ctx.fillStyle = route.color; star(ctx, SHAPES[1], x, y, R * 0.74 * Math.max(0, open(0.03)), -t * 1.3);
    ctx.fillStyle = route.light; star(ctx, SHAPES[2], x, y, R * 0.45 * Math.max(0, open(0.06)), t * 1.6);
  }
  if (t < 0.45) {
    ctx.strokeStyle = rgba(route.light, 0.9 * (1 - t / 0.45)); ctx.lineWidth = Math.max(0.5, 6 * (1 - t / 0.45));
    ctx.beginPath(); ctx.arc(x, y, R * 1.9 * easeOut(t / 0.45), 0, TAU); ctx.stroke();
  }
  const drag = (1 - Math.exp(-2.6 * t)) / 2.6;
  for (const b of p.bits) {
    ctx.fillStyle = b.color;
    bit(ctx, x + b.vx * drag, y + b.vy * drag + 2.3 * R * t * t, b.s * (1 - easeIn(t / p.life)), b.spin * t);
  }
}
