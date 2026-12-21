// Ridges far off, and the land in front of them.
// The land is cut into rows, each one a strip of hillside at its own depth,
// painted from the far end to the near end. Every shape is a function of its
// world position, so it goes on for ever: left, right, in and out.
import { TAU, clamp, lerp, smooth, hash, mod, rng, noise, fbm, hex } from './util.js';
import { glow } from './sky.js';
import { ROUTES } from './config.js';
import { drawPlace } from './places.js';

const LAND = '#0A0F18';
const RISE = 0.20;         // how far the horizon comes up once you can walk in, in screen heights
const FLAT = 0.915;        // where it sits while the archer stands there

// Colour by depth: black at your feet, blue-grey, then the dusty light of the horizon.
const DEPTH = [[0, LAND], [0.8, '#0F1723'], [2.2, '#1A2532'], [4.5, '#303647'], [8, '#4D4654']].map(([d, c]) => [d, hex(c)]);
const TRAIL = [[0, '#4C4249'], [1.5, '#5E4F53'], [4, '#7A5F5E'], [8, '#7C5F62']].map(([d, c]) => [d, hex(c)]);
function ramp(stops, d, gain = 1) {
  let i = 1; while (i < stops.length - 1 && stops[i][0] < d) i++;
  const [a, A] = stops[i - 1], [b, B] = stops[i], t = clamp((d - a) / (b - a));
  return `rgb(${A.map((v, n) => Math.round(lerp(v, B[n], t) * gain)).join(',')})`;
}

export function buildGround(ctx, W, H, V, ax, F) {
  const U = F / 0.215;                       // one step in depth means the same on a phone
  const D = U * 0.95, DZ = U * 0.16;         // eye to the plane you stand on; gap between rows
  const spread = Math.max(W * 0.17, 150), start = ax;
  // The trail runs straight over the first hill, so it starts under your feet.
  const trail = (z) => start + U * (0.40 * Math.sin(z / (U * 1.9)) + 0.52 * Math.sin(z / (U * 4.1)));

  // One slice of land at a depth. At zero it is the hill the archer stands on.
  const wild = (z) => {
    const home = Math.exp(-Math.pow(z / (U * 0.55), 2)), mid = trail(z), nz = z / U;
    return (x) => {
      const wide = home > 0.002 ? smooth(W * 0.55, W * 1.5, Math.abs(x - ax)) * home : 0;
      const off = Math.abs(x - mid), hills = wide + smooth(U * 0.2, U * 1.2, off) * (1 - home);
      let y = V * 0.925 + (noise(x * 0.012, 3 + z * 0.012) - 0.5) * 10;
      if (home > 0.002) {
        const d = (x - ax) / spread;
        y -= home * (Math.exp(-d * d) * V * 0.105 + Math.exp(-Math.pow((x - W * 1.02) / (W * 0.24), 2)) * V * 0.05);
      }
      if (hills) y += hills * ((noise((x / U) * 1.25 + 31, 5 + nz * 1.25) - 0.5) * 0.19 - 0.05) * V;
      // Higher country on both sides keeps the valley a valley.
      y -= smooth(U * 1.1, U * 4, off) * (1 - home) * 0.07 * V;
      return y;
    };
  };

  // Somewhere to stop every so often, on alternate sides of the trail.
  const gap = U * 3.4, aside = Math.min(U * 0.38, W * 0.42);
  const stops = new Map();
  const stop = (i) => {
    if (!stops.has(i)) {
      const z = (i + 0.5) * gap, side = mod(i, 2) ? -1 : 1, x = trail(z) + side * aside;
      stops.set(i, { i, x, z, side, y: wild(z)(x) + 4, route: ROUTES[mod(i, ROUTES.length)] });
    }
    return stops.get(i);
  };
  // Every building gets a level yard to stand on.
  const slice = (z) => {
    const land = wild(z), st = stop(Math.floor(z / gap)), level = 1 - smooth(U * 0.22, U * 0.75, Math.abs(z - st.z));
    if (!level) return land;
    return (x) => { const k = level * (1 - smooth(U * 0.24, U * 0.6, Math.abs(x - st.x))), y = land(x); return k ? lerp(y, st.y - 4, k) : y; };
  };
  const height = (x, z = 0) => slice(z)(x);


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
    ridge({ base: V * 0.80, amp: V * 0.135, freq: 2.4, seed: 11, top: '#47485B', low: '#8A5D5E', rate: 0.72, slide: 0.10, deep: 0.03, par: 5 }),
    ridge({ base: V * 0.855, amp: V * 0.105, freq: 3.4, seed: 47, top: '#28323F', low: '#453F4C', rate: 0.82, slide: 0.22, deep: 0.05, par: 3 }),
    ridge({ base: V * 0.915, amp: V * 0.055, freq: 2.1, seed: 90, top: '#121B27', low: '#18202B', rate: 0.92, slide: 0.48, deep: 0.09, par: 1.5, pines: true }),
  ];

  // Tall grass right in front of the lens. At the start it frames both corners.
  const near = [], r = rng(8), reach = Math.min(W * 0.17, 230);
  for (let i = 0; i < 70; i++) {
    const side = i % 2, k = Math.pow(r(), 1.5);
    near.push({
      x: side ? W + 10 - k * reach : -10 + k * reach * 0.75, y: H + 12,
      h: lerp(0.9, 0.25, k) * V * lerp(0.12, 0.26, r()) + (H - V), lean: lerp(6, 46, r()) * (side ? -1 : 1), w: lerp(3, 7, r()),
    });
  }
  return { layers, height, slice, trail, stop, gap, near, reach, ax, W, H, V, U, D, DZ };
}

// Where a world point lands on the screen, before the page scroll is added.
export function lens(ground, S) {
  const { W, V, D } = ground, hy = V * (FLAT - RISE * S.lift), cx = W / 2;
  const scale = (z) => D / Math.max(D * 0.12, D + z - S.camZ);
  return { hy, cx, scale, at(x, y, z) { const s = scale(z); return { s, x: cx + (x - S.camX - cx) * s, y: hy + (y - hy) * s }; } };
}
export const riseOf = (ground, lift) => ground.V * RISE * lift;

function pine(ctx, x, foot, h) {
  const w = h * 0.34;
  for (let k = 0; k < 4; k++) {
    const t = foot - h + (k * h) / 4.6, b = t + h / 2.6, ww = w * (0.3 + k * 0.24);
    ctx.moveTo(x, t); ctx.lineTo(x + ww, b); ctx.lineTo(x - ww, b); ctx.closePath();
  }
}

export function drawRidges(ctx, ground, f) {
  const { W, H } = ground, rise = riseOf(ground, f.lift);
  for (const l of ground.layers) {
    const dy = f.cam * l.rate - rise;
    if (dy > H) continue;
    const off = f.camX * lerp(l.slide, l.deep, f.lift) + 20 + f.mx * l.par;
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

/* ---- the land ------------------------------------------------------------- */

// Trees and stones come up out of the ground as the view opens.
const sprout = (lift, d) => {
  const t = clamp(lift * 1.9 - 0.1 - d * 0.1) - 1;
  return 1 + 2.2 * t * t * t + 1.2 * t * t;
};

function growing(ctx, g, f, k, z, d, slice, at) {
  const { W, U, trail } = g, { cx, s } = at, mid = trail(z), cell = U * 0.30;
  const size = sprout(f.lift, d); if (size < 0.02) return;
  const fade = smooth(-0.46, -0.18, d) * (1 - smooth(7, 8.4, d)); if (fade <= 0) return;
  const x0 = f.camX + cx - (cx + U * 0.3 * s) / s, x1 = f.camX + cx + (W - cx + U * 0.3 * s) / s, t = f.still ? 0 : f.t;
  const house = g.stop(Math.floor(z / g.gap)), later = [], veiled = [];
  ctx.globalAlpha = fade; ctx.fillStyle = ramp(DEPTH, Math.max(0, d), 0.8); ctx.beginPath();
  for (let i = Math.floor(x0 / cell); i * cell < x1; i++) {
    const key = i * 7919 + k * 104729, kind = hash(key, 5), x = (i + 0.1 + 0.8 * hash(key, 6)) * cell, off = Math.abs(x - mid), big = hash(key, 7);
    if (off < U * 0.25) continue;
    // Leave the first hill bare, and a clear view of every front door.
    if (z > -U * 0.9 && z < U * 0.5 && Math.abs(x - g.ax) < W * 0.72) continue;
    if (Math.abs(x - house.x) < U * 0.36 && z > house.z - U * 1.3 && z < house.z + U * 0.2) continue;
    const wood = noise((x / U) * 0.8 + 9, (z / U) * 0.8 + 80), p = smooth(U * 0.25, U * 1.0, off) * (wood > 0.5 ? 0.62 : 0.16);
    if (kind < p) {
      const h = U * lerp(0.13, 0.34, big) * s * size, [px, py] = at.point(x, slice(x) + 4);
      // A tree standing between you and the lens turns to glass.
      if (z < f.standZ && Math.abs(px - f.me) < h * 0.36 + f.small) { veiled.push([px, py, h]); continue; }
      ctx.rect(px - h * 0.02, py - h * 0.2, h * 0.04, h * 0.2); pine(ctx, px, py - h * 0.06, h);
    } else if (kind > 0.955 && d < 3) later.push([x, big, key]);
  }
  ctx.fill();
  if (veiled.length) {
    ctx.globalAlpha = fade * 0.16; ctx.beginPath();
    for (const [px, py, h] of veiled) { ctx.rect(px - h * 0.02, py - h * 0.2, h * 0.04, h * 0.2); pine(ctx, px, py - h * 0.06, h); }
    ctx.fill(); ctx.globalAlpha = fade;
  }
  for (const [x, big, key] of later) {
    if (big < 0.5) {
      const w = U * lerp(0.03, 0.06, big * 2) * s * size, [px, py] = at.point(x, slice(x) + 4);
      ctx.fillStyle = ramp(DEPTH, Math.max(0, d), 0.8);
      ctx.beginPath(); ctx.moveTo(px - w, py); ctx.lineTo(px - w * 0.8, py - w * 0.5); ctx.lineTo(px - w * 0.25, py - w * 0.92);
      ctx.lineTo(px + w * 0.4, py - w * 0.74); ctx.lineTo(px + w * 0.95, py - w * 0.2); ctx.lineTo(px + w * 1.05, py); ctx.closePath(); ctx.fill();
    } else for (let n = 0; n < 3; n++) {
      const h = U * lerp(0.022, 0.052, hash(key, 20 + n)) * s * size, mx = x + (n - 1) * U * 0.034, [px, py] = at.point(mx, slice(mx) + 3);
      ctx.fillStyle = LAND; ctx.fillRect(px - h * 0.11, py - h, h * 0.22, h);
      ctx.fillStyle = '#A8432F'; ctx.beginPath(); ctx.ellipse(px, py - h, h * 0.56, h * 0.5, 0, Math.PI, TAU); ctx.fill();
      ctx.fillStyle = '#FFE3C2'; ctx.beginPath(); ctx.arc(px - h * 0.2, py - h * 1.18, h * 0.07, 0, TAU); ctx.arc(px + h * 0.16, py - h * 1.26, h * 0.09, 0, TAU); ctx.fill();
    }
  }
  // Lamps along the trail, first one side, then the other.
  if (mod(k, 6) === 3 && Math.abs(z - house.z) > U * 0.3) {
    const side = mod(k, 12) === 3 ? -1 : 1, x = mid + side * U * 0.15, h = U * 0.15 * s * size, q = h * 1.1, [px, py] = at.point(x, slice(x) + 4);
    const lx = px - side * h * 0.25, ly = py - h * 0.80;
    ctx.fillStyle = ctx.strokeStyle = ramp(DEPTH, Math.max(0, d), 0.7); ctx.lineWidth = Math.max(1, h * 0.045); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - h); ctx.lineTo(lx, py - h); ctx.lineTo(lx, ly - h * 0.08); ctx.stroke();
    ctx.globalAlpha = fade * (0.7 + 0.08 * Math.sin(t * 5 + k)); ctx.drawImage(glow('#FFC45E'), lx - q, ly - q, q * 2, q * 2); ctx.globalAlpha = fade;
    ctx.fillRect(lx - h * 0.07, ly - h * 0.09, h * 0.14, h * 0.2);
    ctx.fillStyle = '#FFE0A0'; ctx.fillRect(lx - h * 0.042, ly - h * 0.05, h * 0.084, h * 0.12);
  }
  ctx.globalAlpha = 1;
}

// things: [{ z, draw }], anybody or anything standing between the rows.
export function drawLand(ctx, g, f, things) {
  const { W, H, V, U, D, DZ, trail } = g;
  if (f.cam > H) return;
  const { hy, cx } = f.lens, open = f.lift > 0.004, still = f.still;
  things.sort((a, b) => b.z - a.z);
  ctx.save(); ctx.translate(0, f.cam);

  if (open) {
    // Haze where the valley meets the hills.
    const m = ctx.createLinearGradient(0, hy - V * 0.07, 0, hy + V * 0.06);
    m.addColorStop(0, 'rgba(168,112,104,0)'); m.addColorStop(0.6, `rgba(168,112,104,${0.34 * f.lift})`); m.addColorStop(1, `rgba(120,88,96,${0.2 * f.lift})`);
    ctx.fillStyle = m; ctx.fillRect(0, hy - V * 0.07, W, V * 0.13);
  }
  const home = Math.round(f.camZ / DZ);
  const far = open ? Math.floor((f.camZ + D * 8.4) / DZ) : home, near = open ? Math.ceil((f.camZ - D * 0.6) / DZ) : home;
  const width = U * 0.075, coarse = (k) => { const d = (k * DZ - f.camZ) / D; return d > 5 ? mod(k, 4) === 0 : d > 2.6 ? mod(k, 2) === 0 : true; };
  let i = 0, prev = null;

  const rowAt = (k) => {
    const z = k * DZ, zz = open ? z - f.camZ : 0, s = D / (D + zz), slice = g.slice(z), behind = z - f.standZ;
    const settle = open && behind < 0 ? smooth(0, D * 0.07, -behind) : 0, floor = f.foot + 3 - (behind / D) * V * 0.4;
    // Hills between you and the lens bow down, so they never hide you.
    const y = (h) => { const v = hy + (h - hy) * s; return settle && v < floor ? lerp(v, floor, settle) : v; };
    return { k, z, d: zz / D, s, slice, y, X: (x) => cx + (x - f.camX - cx) * s, trail: trail(z) };
  };

  for (let k = far; k >= near; k--) {
    const z = k * DZ;
    while (i < things.length && things[i].z > z) things[i++].draw();
    const r = rowAt(k), { s, slice, d } = r;
    if (coarse(k)) {
      const step = 8 * Math.pow(2, Math.max(0, Math.round(Math.log2(1.4 / s)))), from = Math.floor((f.camX + cx - cx / s) / step) - 1, to = Math.ceil((f.camX + cx + (W - cx) / s) / step) + 1;
      let top = 1e9; const ys = [];
      for (let n = from; n <= to; n++) { const y = r.y(slice(n * step)); ys.push(y); if (y < top) top = y; }
      if (top < H) {
        const fill = ctx.createLinearGradient(0, top, 0, top + V * 0.2), dd = Math.max(0, d);
        fill.addColorStop(0, ramp(DEPTH, dd)); fill.addColorStop(1, ramp(DEPTH, dd, 0.55));
        ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(r.X(from * step), H + 5);
        for (let n = from; n <= to; n++) ctx.lineTo(r.X(n * step), ys[n - from]);
        ctx.lineTo(r.X(to * step), H + 5); ctx.closePath(); ctx.fill();
        if (open) {
          let n = k - 1; while (!coarse(n)) n--;
          path(ctx, g, f, r, rowAt(n), width);
        }
        if (s > 0.5) grass(ctx, g, f, r, open ? width : 0);
      }
    }
    if (open) growing(ctx, g, f, k, z, d, slice, { cx, s, point: (x, h) => [r.X(x), r.y(h)] });
  }
  while (i < things.length) things[i++].draw();
  ctx.restore();
}

// The trail between two rows, and the turn-off to a front door.
function path(ctx, g, f, a, b, w) {
  const { U } = g, colour = ramp(TRAIL, Math.max(0, a.d)), alpha = smooth(0.15, 0.9, f.lift) * (1 - smooth(6.5, 8.4, a.d));
  const strip = (xa, xb, wa, wb) => {
    // Both ends hug the ground, or slivers of dark show between the rows.
    ctx.beginPath();
    for (let n = -2; n <= 2; n++) { const x = xa + (wa * n) / 2; ctx.lineTo(a.X(x), a.y(a.slice(x)) - 0.6); }
    for (let n = 2; n >= -2; n--) { const x = xb + (wb * n) / 2; ctx.lineTo(b.X(x), b.y(b.slice(x)) + 2.5); }
    ctx.closePath(); ctx.fill();
  };
  // Worn edges: the width wanders a little on the way.
  const wide = (k) => w * (0.9 + 0.25 * noise(k * 0.4, 31));
  ctx.globalAlpha = alpha; ctx.fillStyle = colour;
  strip(a.trail, b.trail, wide(a.k), wide(b.k));
  const h = g.stop(Math.floor(a.z / g.gap)), from = h.z - U * 0.6;
  if (a.z > from && b.z < h.z) {
    const turn = (r) => { const q = smooth(from, h.z - U * 0.02, r.z); return [lerp(r.trail, h.x, q), w * 0.7 * smooth(from - U * 0.1, from + U * 0.12, r.z)]; };
    const [xa, wa] = a.z > h.z ? [h.x, w * 0.7] : turn(a), [xb, wb] = turn(b);
    strip(xa, xb, wa, wb);
  }
  ctx.globalAlpha = 1;
}

function grass(ctx, g, f, r, width) {
  const { W } = g, { s, slice, d } = r, step = s > 0.85 ? 5 : 10, cx = W / 2;
  const from = Math.floor((f.camX + cx - cx / s) / step) - 2, to = Math.ceil((f.camX + cx + (W - cx) / s) / step) + 2;
  ctx.fillStyle = ramp(DEPTH, Math.max(0, d)); ctx.beginPath();
  for (let i = from; i <= to; i++) {
    const key = i + r.k * 5003, x = (i + hash(key, 11)) * step, h = lerp(5, 15, hash(key, 12)) * (0.45 + 0.9 * noise(x * 0.02, 40 + r.k));
    if (width && Math.abs(x - r.trail) < width) continue;
    blade(ctx, r.X(x), r.y(slice(x)) + 3, h * s, lerp(-4, 6, hash(key, 13)) * s, lerp(1, 2, hash(key, 14)) * s, f.still ? 0 : wind(f.t, x) * 2 * s);
  }
  ctx.fill();
}

// A stop beside the trail, as something to stand between the rows.
export function drawStop(ctx, g, f, st, warm) {
  const s = f.lens.scale(st.z), d = (st.z - f.camZ) / g.D, p = f.lens.at(st.x, st.y, st.z), size = sprout(f.lift, d);
  const alpha = (1 - smooth(7, 8.2, d)) * smooth(-0.5, -0.24, d);
  if (alpha <= 0 || size < 0.02 || p.x < -g.U * s || p.x > g.W + g.U * s) return;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(p.x, p.y); ctx.scale(g.U * s * size, g.U * s * size);
  drawPlace(ctx, st.route, { wall: ramp(DEPTH, Math.max(0, d), 0.86), edge: ramp(DEPTH, Math.max(0, d) + 2.4), t: f.still ? 0 : f.t, warm });
  ctx.restore();
}

export function drawNearGrass(ctx, ground, f) {
  const { W, H, reach } = ground, dy = f.cam * 1.35 + f.lift * H * 0.4;
  if (dy > H * 0.6) return;
  const m = reach + 60, period = W * 1.6 + 40, t = f.still ? 0 : f.t * 0.8;
  ctx.fillStyle = '#04060B'; ctx.beginPath();
  for (const b of ground.near) blade(ctx, mod(b.x - f.camX * 1.35 + m, period) - m, b.y + dy, b.h, b.lean, b.w, t ? wind(t, b.x) * 0.7 : 0);
  ctx.fill();
}
