// The sky: a painted backdrop, stars drawn one by one, and cloud.
import { TAU, clamp, lerp, smooth, mod, rng, fbm, canvas, hex, rgba } from './util.js';

const SKY_RATE = 0.45;   // the backdrop moves at this share of the camera
const SCALE = 3;         // the backdrop is painted at a third of the size

// Colour by altitude, in screen heights above the bottom of the first frame.
const STOPS = [
  [0.00, '#F0A46A'], [0.17, '#E08A5E'], [0.235, '#A8655F'], [0.31, '#54505F'],
  [0.41, '#22445A'], [0.58, '#102B40'], [0.88, '#0A1A2C'], [1.40, '#070E1B'], [2.30, '#060A14'],
].map(([h, c]) => [h, hex(c)]);

function colourAt(h) {
  let i = 1;
  while (i < STOPS.length - 1 && STOPS[i][0] < h) i++;
  const [h0, a] = STOPS[i - 1], [h1, b] = STOPS[i];
  const t = clamp((h - h0) / (h1 - h0));
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

// How much of the Milky Way sits at a point. u, v are in screen heights.
function band(u, v, aspect) {
  const x = u - aspect * 0.5, y = v - 1.25;
  const across = x * 0.80 + y * 0.42 + (fbm(u * 1.3, v * 1.3, 2) - 0.5) * 0.35;
  return Math.exp(-(across * across) / 0.075) * smooth(0.32, 0.72, v);
}

export function buildSky(W, H, travel) {
  const tall = H + travel * SKY_RATE;
  const w = Math.ceil(W / SCALE), h = Math.ceil(tall / SCALE);
  const back = canvas(w, h);
  const ctx = back.getContext('2d');
  const img = ctx.createImageData(w, h);
  const px = img.data;
  const aspect = W / H;
  const r = rng(5);

  for (let y = 0; y < h; y++) {
    const v = ((h - y) * SCALE) / H;
    const base = colourAt(v);
    for (let x = 0; x < w; x++) {
      const u = (x * SCALE) / H;
      // The warm light pools behind the archer instead of lying in a flat stripe.
      const glow = 1 - smooth(0, 1.1, Math.abs(u - aspect * 0.42) / Math.max(aspect, 0.8));
      const low = 1 - smooth(0.12, 0.46, v);
      let R = base[0] * (1 - low * 0.34 * (1 - glow));
      let G = base[1] * (1 - low * 0.40 * (1 - glow));
      let B = base[2] * (1 - low * 0.22 * (1 - glow));
      const m = band(u, v, aspect);
      if (m > 0.01) {
        // Sampled on a slant, so the noise grid never shows as straight edges.
        const s = u * 0.82 - v * 0.57, q = u * 0.57 + v * 0.82;
        const n = fbm(s * 3.4 + 4, q * 3.4, 5);
        const dust = smooth(0.46, 0.66, fbm(s * 5.2 + 40, q * 5.2 + 12, 5));
        const hue = smooth(0.36, 0.64, fbm(s * 1.5 + 9, q * 1.5 + 70, 3));
        const light = m * smooth(0.2, 0.85, n) * (1 - dust * 0.85);
        const core = light * m * m;
        // Teal on one side, rose on the other, gold where it is thickest.
        R += light * lerp(16, 108, hue) + core * 62;
        G += light * lerp(88, 40, hue) + core * 44;
        B += light * lerp(116, 74, hue) + core * 8;
      }
      const grain = (r() - 0.5) * 4;
      const i = (y * w + x) * 4;
      px[i] = R + grain; px[i + 1] = G + grain; px[i + 2] = B + grain; px[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { back, tall, stars: buildStars(W, H, travel), W, H };
}

const TINTS = ['#FFFFFF', '#CFE6FF', '#FFE3B8', '#FFC9A3'];

function buildStars(W, H, travel) {
  const r = rng(21);
  const stars = [];
  const layers = [
    { rate: 0.45, density: 1 / 620, min: 0.6, max: 1.25, near: 0.25 },
    { rate: 0.45, density: 1 / 170, min: 0.5, max: 1.0, near: 0.25, dust: true },
    { rate: 0.60, density: 1 / 3000, min: 1.0, max: 1.9, near: 0.6, slide: 0.012 },
    { rate: 0.80, density: 1 / 15000, min: 1.6, max: 2.8, near: 1, slide: 0.03 },
  ];
  for (const L of layers) {
    const tall = H + travel * L.rate;
    const count = Math.round(W * tall * L.density);
    let made = 0, tries = 0;
    while (made < count && tries++ < count * 8) {
      const x = r() * W, up = r() * tall;
      const v = up / H;
      // Crowd the stars into the band and thin them out in the horizon glow.
      const m = L.dust ? band(x / H, v, W / H) : 0;
      if (L.dust) { made++; if (r() > m * m * 0.8) continue; }
      const keep = L.dust ? 1 : (0.34 + 0.85 * band(x / H, v, W / H)) * smooth(0.27, 0.55, v);
      if (r() > keep) continue;
      stars.push({
        x, y: H - up, rate: L.rate, near: L.near, slide: L.slide || 0,
        size: lerp(L.min, L.max, Math.pow(r(), 2.6)),
        a: lerp(0.4, 1, r()),
        speed: lerp(0.5, 2.6, r()), phase: r() * TAU,
        tint: r() < 0.55 ? 0 : 1 + Math.floor(r() * 3),
      });
      if (!L.dust) made++;
    }
  }
  return stars.sort((a, b) => a.tint - b.tint);
}

const sprites = new Map();
export function glow(color) {
  if (!sprites.has(color)) {
    const c = canvas(128, 128), g = c.getContext('2d');
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    f.addColorStop(0, rgba(color, 0.9)); f.addColorStop(0.18, rgba(color, 0.42));
    f.addColorStop(0.45, rgba(color, 0.11)); f.addColorStop(1, rgba(color, 0));
    g.fillStyle = f; g.fillRect(0, 0, 128, 128);
    sprites.set(color, c);
  }
  return sprites.get(color);
}

export function drawSky(ctx, sky, f) {
  const { W, H, back, tall, stars } = sky, cam = f.cam - f.rise / SKY_RATE;   // the horizon coming up takes the sky with it
  ctx.drawImage(back, f.mx * -5 - 6, H - tall + cam * SKY_RATE - 6 + f.my * -3, W + 12, tall + 12);

  let tint = -1;
  for (const s of stars) {
    let y = s.y + cam * s.rate + f.my * -4 * s.near;
    if (y < -20 || y > H + 20) continue;
    // Near stars drift as you run, and come back round on the other side.
    let x = (s.slide ? mod(s.x - f.camX * s.slide + 20, W + 40) - 20 : s.x) + f.mx * -9 * s.near;
    if (f.wave) {
      // A blast shoves the stars it passes.
      const dx = x - f.wave.x, dy = y - f.wave.y, d = Math.hypot(dx, dy) || 1;
      const k = (d - f.wave.r) / f.wave.width;
      const push = Math.exp(-k * k) * f.wave.power;
      x += (dx / d) * push; y += (dy / d) * push;
    }
    if (s.tint !== tint) { tint = s.tint; ctx.fillStyle = TINTS[tint]; }
    const tw = f.still ? 0.9 : 0.74 + 0.26 * Math.sin(f.t * s.speed + s.phase);
    ctx.globalAlpha = s.a * tw;
    const streak = Math.min(90, Math.abs(f.vel) * s.rate * 0.03);
    if (s.size > 1.7) {
      const q = s.size * 5;
      ctx.drawImage(glow(TINTS[tint]), x - q, y - q - streak / 2, q * 2, q * 2 + streak);
    }
    ctx.fillRect(x - s.size / 2, y - s.size / 2 - streak / 2, s.size, s.size + streak);
  }
  ctx.globalAlpha = 1;
}

export function buildClouds(W, H) {
  const make = (seed, color, soft) => {
    const w = Math.ceil(W / 5), h = Math.ceil((H * 1.0) / 5);
    const c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h);
    const [R, G, B] = hex(color);
    for (let y = 0; y < h; y++) {
      const v = y / h, edge = smooth(0, 0.42, v) * (1 - smooth(0.58, 1, v));
      for (let x = 0; x < w; x++) {
        const u = (x * 5) / H;
        const n = fbm(u * 1.7 + seed, v * 4.6 + seed, 5);
        const a = smooth(soft, soft + 0.3, n + edge * 0.24 - 0.12) * edge;
        const i = (y * w + x) * 4, lift = 1 + (0.5 - v) * 0.5;
        img.data[i] = R * lift; img.data[i + 1] = G * lift; img.data[i + 2] = B * lift;
        img.data[i + 3] = a * 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  };
  return [
    { img: make(3, '#2B4A5E', 0.40), rate: 1.0, a: 0.75 },
    { img: make(31, '#14293B', 0.38), rate: 1.55, a: 0.95 },
  ];
}

export function drawCloud(ctx, cloud, W, H, cam, mx) {
  const mid = H * 0.5 + (cam - H * 1.12) * cloud.rate;
  if (mid < -H * 0.55 || mid > H * 1.55) return;
  ctx.globalAlpha = cloud.a;
  ctx.drawImage(cloud.img, -20 + mx * -14 * cloud.rate, mid - H * 0.5, W + 40, H);
  ctx.globalAlpha = 1;
}
