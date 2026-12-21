// Ridges, the land the archer stands on, grass and the things growing on it.
// Nothing here has an edge: every shape is a function of its world position,
// so the land goes on for as long as somebody keeps running.
import { TAU, lerp, smooth, hash, mod, rng, noise, fbm } from './util.js';
import { glow } from './sky.js';

const LAND = '#0A0F18';

export function buildGround(ctx, W, H, V, ax) {
  // One knoll where the archer starts, rolling hills once you leave it. This
  // same function decides where feet and arrows land.
  const spread = Math.max(W * 0.17, 150);
  const height = (x) => {
    const d = (x - ax) / spread, far = smooth(W * 0.55, W * 1.5, Math.abs(x - ax));
    let y = V * 0.925 - Math.exp(-d * d) * V * 0.105 - Math.exp(-Math.pow((x - W * 1.02) / (W * 0.24), 2)) * V * 0.05
      + (noise(x * 0.012, 3) - 0.5) * 10;
    if (far) y += far * ((noise((x / V) * 1.25 + 31, 5) - 0.5) * 0.17 - 0.045) * V;
    return y;
  };

  const ridge = (o) => {
    const fill = ctx.createLinearGradient(0, o.base - o.amp, 0, o.base + o.amp * 0.8);
    fill.addColorStop(0, o.top); fill.addColorStop(1, o.low);
    const y = (x) => {
      const peaks = 1 - Math.abs(fbm((x / H) * o.freq + o.seed, o.seed, 5) * 2 - 1);
      return o.base - (peaks - 0.45) * o.amp * 1.7;
    };
    return { ...o, fill, y };
  };
  const layers = [
    ridge({ base: V * 0.80, amp: V * 0.135, freq: 2.4, seed: 11, top: '#47485B', low: '#8A5D5E', rate: 0.72, slide: 0.10, par: 5 }),
    ridge({ base: V * 0.855, amp: V * 0.105, freq: 3.4, seed: 47, top: '#28323F', low: '#453F4C', rate: 0.82, slide: 0.22, par: 3 }),
    ridge({ base: V * 0.915, amp: V * 0.055, freq: 2.1, seed: 90, top: '#121B27', low: '#18202B', rate: 0.92, slide: 0.48, par: 1.5, pines: true }),
  ];

  const fill = ctx.createLinearGradient(0, V * 0.8, 0, V);
  fill.addColorStop(0, LAND); fill.addColorStop(1, '#05080E');

  // Tall grass right in front of the lens. At the start it frames both corners.
  const near = [], r = rng(8), reach = Math.min(W * 0.17, 230);
  for (let i = 0; i < 70; i++) {
    const side = i % 2, k = Math.pow(r(), 1.5);
    near.push({
      x: side ? W + 10 - k * reach : -10 + k * reach * 0.75, y: H + 12,
      h: lerp(0.9, 0.25, k) * V * lerp(0.12, 0.26, r()) + (H - V), lean: lerp(6, 46, r()) * (side ? -1 : 1), w: lerp(3, 7, r()),
    });
  }
  return { layers, fill, height, near, reach, ax, W, H, V };
}

function pine(ctx, x, foot, h) {
  const w = h * 0.34;
  for (let k = 0; k < 4; k++) {
    const t = foot - h + (k * h) / 4.6, b = t + h / 2.6, ww = w * (0.3 + k * 0.24);
    ctx.moveTo(x, t); ctx.lineTo(x + ww, b); ctx.lineTo(x - ww, b); ctx.closePath();
  }
}

export function drawRidges(ctx, ground, f) {
  const { W, H } = ground;
  for (const l of ground.layers) {
    const dy = f.cam * l.rate;
    if (dy > H) continue;
    const off = f.camX * l.slide + 20 + f.mx * l.par;
    ctx.save(); ctx.translate(-off, dy);
    ctx.fillStyle = l.fill;
    // Sample on a fixed grid, or the peaks shimmer as they slide by.
    const step = 3, from = Math.floor(off / step) * step, to = off + W + step;
    ctx.beginPath(); ctx.moveTo(from, H);
    for (let x = from; x <= to; x += step) ctx.lineTo(x, l.y(x));
    ctx.lineTo(to, H); ctx.closePath(); ctx.fill();
    if (l.pines) {
      ctx.fillStyle = l.top; ctx.beginPath();
      for (let i = Math.floor((off - 40) / 8.5); i * 8.5 < off + W + 40; i++) {
        const x = i * 8.5 + hash(i, 1) * 7, grove = noise(x * 0.008, 7);
        if (grove < 0.42) continue;
        pine(ctx, x, l.y(x) + 4, lerp(12, 34, hash(i, 2)) * (0.55 + grove * 0.8));
      }
      ctx.fill();
    }
    ctx.restore();
  }
}

function blade(ctx, x, y, h, lean, w, wind) {
  const tx = x + lean + wind * (h / 14), ty = y - h;
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.4, y - h * 0.6, tx, ty);
  ctx.quadraticCurveTo(x + w * 0.7, y - h * 0.5, x + w, y);
}
const wind = (t, x) => Math.sin(t * 1.4 + x * 0.013) + 0.5 * Math.sin(t * 2.7 + x * 0.05);

// Things to run past. The first screen is left clear.
function props(ctx, ground, f) {
  const { W, V, ax, height } = ground, cell = V * 0.36, t = f.still ? 0 : f.t;
  for (let i = Math.floor((f.camX - V * 0.3) / cell); i * cell < f.camX + W + V * 0.3; i++) {
    const kind = hash(i, 5), x = (i + 0.15 + 0.7 * hash(i, 6)) * cell, s = hash(i, 7);
    if (kind < 0.18 || Math.abs(x - ax) < W * 0.72) continue;
    const y = height(x) + 4;
    ctx.fillStyle = ctx.strokeStyle = LAND;
    if (kind < 0.5) {
      const h = V * lerp(0.13, 0.27, s);
      ctx.fillRect(x - h * 0.02, y - h * 0.2, h * 0.04, h * 0.2);
      ctx.beginPath(); pine(ctx, x, y - h * 0.06, h);
      if (s > 0.4) pine(ctx, x + h * 0.27, y, h * 0.62);
      ctx.fill();
    } else if (kind < 0.7) {
      const w = V * lerp(0.03, 0.07, s);
      ctx.beginPath(); ctx.moveTo(x - w, y + 4); ctx.lineTo(x - w * 0.8, y - w * 0.5); ctx.lineTo(x - w * 0.25, y - w * 0.92);
      ctx.lineTo(x + w * 0.4, y - w * 0.74); ctx.lineTo(x + w * 0.95, y - w * 0.2); ctx.lineTo(x + w * 1.05, y + 4); ctx.closePath(); ctx.fill();
    } else if (kind < 0.86) {
      for (let k = 0; k < 3; k++) {
        const h = V * lerp(0.022, 0.052, hash(i, 20 + k)), mx = x + (k - 1) * V * 0.034, my = height(mx) + 3;
        ctx.fillStyle = LAND; ctx.fillRect(mx - h * 0.11, my - h, h * 0.22, h);
        ctx.fillStyle = '#A8432F'; ctx.beginPath(); ctx.ellipse(mx, my - h, h * 0.56, h * 0.5, 0, Math.PI, TAU); ctx.fill();
        ctx.fillStyle = '#FFE3C2'; ctx.beginPath(); ctx.arc(mx - h * 0.2, my - h * 1.18, h * 0.07, 0, TAU); ctx.arc(mx + h * 0.16, my - h * 1.26, h * 0.09, 0, TAU); ctx.fill();
      }
    } else {
      const h = V * 0.13, q = V * 0.13, lx = x + h * 0.27, ly = y - h * 0.80;
      ctx.lineWidth = h * 0.045; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.lineTo(lx, y - h); ctx.lineTo(lx, ly - h * 0.08); ctx.stroke();
      ctx.globalAlpha = 0.62 + 0.08 * Math.sin(t * 5 + i); ctx.drawImage(glow('#FFC45E'), lx - q, ly - q, q * 2, q * 2); ctx.globalAlpha = 1;
      ctx.fillRect(lx - h * 0.07, ly - h * 0.09, h * 0.14, h * 0.2);
      ctx.fillStyle = '#FFE0A0'; ctx.fillRect(lx - h * 0.042, ly - h * 0.05, h * 0.084, h * 0.12);
    }
  }
}

export function drawFront(ctx, ground, f) {
  const { W, H, height } = ground;
  if (f.cam > H) return;
  ctx.save(); ctx.translate(-f.camX, f.cam);
  props(ctx, ground, f);
  const step = 5, from = Math.floor(f.camX / step) - 2, to = Math.ceil((f.camX + W) / step) + 2;
  ctx.fillStyle = ground.fill;
  ctx.beginPath(); ctx.moveTo(from * step, H + 5);
  for (let i = from; i <= to; i++) ctx.lineTo(i * step, height(i * step));
  ctx.lineTo(to * step, H + 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = LAND; ctx.beginPath();
  for (let i = from; i <= to; i++) {
    const x = (i + hash(i, 11)) * step, h = lerp(5, 15, hash(i, 12)) * (0.45 + 0.9 * noise(x * 0.02, 40));
    blade(ctx, x, height(x) + 3, h, lerp(-4, 6, hash(i, 13)), lerp(1, 2, hash(i, 14)), f.still ? 0 : wind(f.t, x) * 2);
  }
  ctx.fill();
  ctx.restore();
}

export function drawNearGrass(ctx, ground, f) {
  const dy = f.cam * 1.35, { W, H, reach } = ground;
  if (dy > H * 0.6) return;
  const m = reach + 60, period = W * 1.6 + 40, t = f.still ? 0 : f.t * 0.8;
  ctx.fillStyle = '#04060B'; ctx.beginPath();
  for (const b of ground.near) blade(ctx, mod(b.x - f.camX * 1.35 + m, period) - m, b.y + dy, b.h, b.lean, b.w, t ? wind(t, b.x) * 0.7 : 0);
  ctx.fill();
}
