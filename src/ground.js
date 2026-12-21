// Ridges, the knoll the archer stands on, grass and stuck arrows.
import { lerp, rng, noise, fbm, canvas } from './util.js';

export function buildGround(W, H, V, ax, dpr) {
  // The knoll. This same function decides where arrows land.
  const spread = Math.max(W * 0.17, 150);
  const height = (x) => {
    const d = (x - ax) / spread;
    return V * 0.925 - Math.exp(-d * d) * V * 0.105 - Math.exp(-Math.pow((x - W * 1.02) / (W * 0.24), 2)) * V * 0.05
      + (noise(x * 0.012, 3) - 0.5) * 10;
  };

  const layers = [
    ridge({ W, H, dpr, base: V * 0.80, amp: V * 0.135, freq: 2.4, seed: 11, top: '#47485B', low: '#8A5D5E', rate: 0.72, par: 5 }),
    ridge({ W, H, dpr, base: V * 0.855, amp: V * 0.105, freq: 3.4, seed: 47, top: '#28323F', low: '#453F4C', rate: 0.82, par: 3 }),
    ridge({ W, H, dpr, base: V * 0.915, amp: V * 0.055, freq: 2.1, seed: 90, top: '#121B27', low: '#18202B', rate: 0.92, par: 1.5, pines: true }),
  ];

  const front = canvas(W * dpr, H * dpr), g = front.getContext('2d');
  g.scale(dpr, dpr);
  const path = () => {
    g.beginPath(); g.moveTo(-5, H + 5);
    for (let x = -5; x <= W + 5; x += 4) g.lineTo(x, height(x));
    g.lineTo(W + 5, H + 5); g.closePath();
  };
  const fill = g.createLinearGradient(0, V * 0.8, 0, V);
  fill.addColorStop(0, '#0A0F18'); fill.addColorStop(1, '#05080E');
  path(); g.fillStyle = fill; g.fill();

  const r = rng(8);
  const blades = [];
  for (let x = -4; x < W + 4; x += lerp(3, 7, r())) {
    const tuft = 0.45 + 0.9 * noise(x * 0.02, 40);
    blades.push({ x, y: height(x) + 3, h: lerp(5, 15, r()) * tuft, lean: lerp(-4, 6, r()), w: lerp(1, 2, r()) });
  }

  // Tall grass right in front of the lens, only in the corners.
  const near = [];
  const reach = Math.min(W * 0.17, 230);
  for (let i = 0; i < 70; i++) {
    const side = i % 2, k = Math.pow(r(), 1.5);
    near.push({
      x: side ? W + 10 - k * reach : -10 + k * reach * 0.75, y: H + 12,
      h: lerp(0.9, 0.25, k) * V * lerp(0.12, 0.26, r()) + (H - V), lean: lerp(6, 46, r()) * (side ? -1 : 1), w: lerp(3, 7, r()),
    });
  }
  return { layers, front, height, blades, near, W, H, dpr };
}

function ridge({ W, H, dpr, base, amp, freq, seed, top, low, rate, par, pines }) {
  const c = canvas((W + 40) * dpr, H * dpr), g = c.getContext('2d');
  g.scale(dpr, dpr);
  const y = (x) => {
    const u = (x / H) * freq;
    const peaks = 1 - Math.abs(fbm(u + seed, seed, 5) * 2 - 1);
    return base - (peaks - 0.45) * amp * 1.7;
  };
  const fill = g.createLinearGradient(0, base - amp, 0, base + amp * 0.8);
  fill.addColorStop(0, top); fill.addColorStop(1, low);
  g.fillStyle = fill;
  g.beginPath(); g.moveTo(0, H);
  for (let x = 0; x <= W + 40; x += 2) g.lineTo(x, y(x));
  g.lineTo(W + 40, H); g.closePath(); g.fill();
  if (pines) {
    const r = rng(seed);
    g.fillStyle = top;
    for (let x = 0; x < W + 40; x += lerp(4, 13, r())) {
      const grove = noise(x * 0.008, 7);
      if (grove < 0.42) continue;
      const h = lerp(12, 34, r()) * (0.55 + grove * 0.8), w = h * 0.34, yy = y(x) + 4;
      g.beginPath();
      for (let k = 0; k < 4; k++) {
        const t = yy - h + (k * h) / 4.6, b = t + h / 2.6, ww = w * (0.3 + k * 0.24);
        g.moveTo(x, t); g.lineTo(x + ww, b); g.lineTo(x - ww, b); g.closePath();
      }
      g.fill();
    }
  }
  return { img: c, rate, par };
}

export function drawRidges(ctx, ground, f) {
  for (const l of ground.layers) {
    const y = f.cam * l.rate;
    if (y > ground.H) continue;
    ctx.drawImage(l.img, -20 + f.mx * -l.par, y, ground.W + 40, ground.H);
  }
}

function grass(ctx, blades, t, dy, sway) {
  ctx.beginPath();
  for (const b of blades) {
    const wind = Math.sin(t * 1.4 + b.x * 0.013) + 0.5 * Math.sin(t * 2.7 + b.x * 0.05);
    const tx = b.x + b.lean + wind * sway * (b.h / 14), ty = b.y + dy - b.h;
    ctx.moveTo(b.x - b.w, b.y + dy);
    ctx.quadraticCurveTo(b.x - b.w * 0.4, b.y + dy - b.h * 0.6, tx, ty);
    ctx.quadraticCurveTo(b.x + b.w * 0.7, b.y + dy - b.h * 0.5, b.x + b.w, b.y + dy);
  }
  ctx.fill();
}

export function drawFront(ctx, ground, f) {
  if (f.cam > ground.H) return;
  ctx.drawImage(ground.front, 0, f.cam, ground.W, ground.H);
  ctx.fillStyle = '#0A0F18';
  grass(ctx, ground.blades, f.still ? 0 : f.t, f.cam, 2);
}

export function drawNearGrass(ctx, ground, f) {
  const dy = f.cam * 1.35;
  if (dy > ground.H * 0.6) return;
  ctx.fillStyle = '#04060B';
  grass(ctx, ground.near, f.still ? 0 : f.t * 0.8, dy, 0.7);
}
