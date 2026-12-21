// The five things on the bench. Units: 1 = q, the size of a thing. 0,0 is the
// middle of its foot on the bench top, so everything is drawn upwards.
// Each one is { make, step, draw, poke }. `o.near` is 0 to 1: how close you are.
import { TAU, clamp, lerp, smooth, damp, rng, easeOut, hex, mod } from './util.js';
import { glow } from './sky.js';
import { makeTree, put, split, levels, isFull, pathTo } from './btree.js';

const WOOD = '#6B4636', WOOD_LIT = '#A06A4A', WOOD_DIM = '#3A2622', BRASS = '#E3A955', BRASS_DIM = '#8E5F31';
const PAPER = '#F8ECD6', INK = '#2A1A14', AMBER = '#FFC45E', CORAL = '#E2604A', TEAL = '#8FE3D4';
export const SIZE = { w: 0.62, h: 0.78 };       // half width and height of the space a thing takes up

const FACE = '"Bricolage Grotesque", "Avenir Next", system-ui, sans-serif';
// Type set large and scaled down: a font of 0.06px is not one a browser draws.
export function type(c, text, x, y, size, color, { weight = 660, align = 'center', base = 'middle' } = {}) {
  c.save(); c.translate(x, y); c.scale(size / 40, size / 40); c.font = `${weight} 40px ${FACE}`;
  c.textAlign = align; c.textBaseline = base; c.fillStyle = color; c.fillText(text, 0, 0); c.restore();
}
const mix = (a, b, t) => { const A = Array.isArray(a) ? a : hex(a), B = Array.isArray(b) ? b : hex(b); return A.map((v, i) => lerp(v, B[i], t)); };
const css = (v, a = 1) => `rgba(${v[0] | 0},${v[1] | 0},${v[2] | 0},${a})`;
const box = (c, x, y, w, h, r = 0) => { c.beginPath(); if (r) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h); c.fill(); };
const shine = (c, color, x, y, r, a) => { const was = c.globalAlpha; c.globalAlpha = was * a; c.drawImage(glow(color), x - r, y - r, r * 2, r * 2); c.globalAlpha = was; };

/* ---- my-college: the campus under glass ------------------------------------ */

const TREES = [[-0.33, 0.1, '#A84B2E'], [-0.25, 0.075, '#D9803E'], [0.27, 0.095, '#B9502F'], [0.35, 0.075, '#E0A04A'], [-0.38, 0.06, '#7E3A2C'], [0.2, 0.055, '#D9803E']];

function nott(c) {
  // A round stone drum in bands, three rows of pointed windows, a slate dome.
  const drum = (hw, top, bottom, a, b, n) => { const h = (bottom - top) / n; for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? a : b; c.beginPath(); c.moveTo(-hw, top + i * h); c.quadraticCurveTo(0, top + i * h + 0.012, hw, top + i * h); c.lineTo(hw, top + i * h + h + 0.002); c.quadraticCurveTo(0, top + i * h + h + 0.014, -hw, top + i * h + h + 0.002); c.fill(); } };
  drum(0.158, -0.33, -0.062, '#7C685A', '#5B4A44', 13);
  for (const [row, h] of [[-0.075, 0.062], [-0.165, 0.05], [-0.248, 0.044]]) for (let i = -3; i <= 3; i++) {
    const a = i * 0.42, x = Math.sin(a) * 0.152, w = 0.017 * Math.cos(a) + 0.003;
    c.fillStyle = '#D9C09A'; c.beginPath(); c.moveTo(x - w - 0.004, row); c.lineTo(x - w - 0.004, row - h * 0.55); c.quadraticCurveTo(x, row - h * 1.25, x + w + 0.004, row - h * 0.55); c.lineTo(x + w + 0.004, row); c.fill();
    c.fillStyle = AMBER; c.beginPath(); c.moveTo(x - w, row); c.lineTo(x - w, row - h * 0.5); c.quadraticCurveTo(x, row - h * 1.05, x + w, row - h * 0.5); c.lineTo(x + w, row); c.fill();
  }
  drum(0.128, -0.375, -0.325, '#5B4A44', '#7C685A', 2);
  c.fillStyle = '#C9B08C'; for (let i = -4; i <= 4; i++) { const a = i * 0.34, x = Math.sin(a) * 0.158, w = 0.024 * Math.cos(a) + 0.004; c.beginPath(); c.moveTo(x - w, -0.322); c.lineTo(x, -0.372); c.lineTo(x + w, -0.322); c.fill(); }
  c.fillStyle = '#57525A'; c.beginPath(); c.moveTo(-0.13, -0.368); c.bezierCurveTo(-0.128, -0.5, -0.06, -0.56, 0, -0.585); c.bezierCurveTo(0.06, -0.56, 0.128, -0.5, 0.13, -0.368); c.quadraticCurveTo(0, -0.352, -0.13, -0.368); c.fill();
  c.strokeStyle = 'rgba(222,196,160,0.4)'; c.lineWidth = 0.004; c.beginPath(); for (let i = -3; i <= 3; i++) { const x = Math.sin(i * 0.42) * 0.128; c.moveTo(x, -0.366); c.bezierCurveTo(x, -0.49, x * 0.5, -0.555, 0, -0.583); } c.stroke();
  c.fillStyle = '#C9B08C'; box(c, -0.017, -0.612, 0.034, 0.032); c.beginPath(); c.moveTo(-0.022, -0.61); c.lineTo(0, -0.66); c.lineTo(0.022, -0.61); c.fill();
}

// Side on, running right. 0,0 is on the ground under it.
function cat(c, s, phase, hop) {
  c.save(); c.scale(s, Math.abs(s)); c.translate(0, -hop); c.fillStyle = c.strokeStyle = '#8D93A0'; c.lineCap = 'round';
  c.lineWidth = 0.17; c.beginPath(); for (const [x, p] of [[-0.3, 0], [-0.18, 2.6], [0.24, 1.2], [0.36, 3.8]]) { const k = Math.sin(phase + p) * 0.17; c.moveTo(x, -0.36); c.lineTo(x + k, -0.08 - Math.max(0, Math.cos(phase + p)) * 0.08); } c.stroke();
  c.lineWidth = 0.15; c.beginPath(); c.moveTo(-0.42, -0.5); c.quadraticCurveTo(-0.66, -0.62, -0.62 + Math.sin(phase * 0.5) * 0.06, -1.02); c.stroke();
  c.beginPath(); c.ellipse(0, -0.46, 0.5, 0.25, 0, 0, TAU); c.fill(); c.beginPath(); c.arc(0.5, -0.72, 0.29, 0, TAU); c.fill();
  c.beginPath(); c.moveTo(0.26, -0.84); c.lineTo(0.27, -1.14); c.lineTo(0.48, -0.98); c.moveTo(0.54, -0.98); c.lineTo(0.72, -1.14); c.lineTo(0.76, -0.84); c.fill();
  c.strokeStyle = CORAL; c.lineWidth = 0.09; c.beginPath(); c.moveTo(0.28, -0.54); c.quadraticCurveTo(0.45, -0.42, 0.62, -0.46); c.stroke();
  c.fillStyle = AMBER; for (const x of [0.5, 0.68]) { c.beginPath(); c.arc(x, -0.74, 0.055, 0, TAU); c.fill(); } c.restore();
}
function squirrel(c, s, phase, hop) {
  c.save(); c.scale(s, Math.abs(s)); c.translate(0, -hop - Math.abs(Math.sin(phase)) * 0.12); c.fillStyle = '#C46A36';
  c.beginPath(); c.moveTo(-0.2, -0.1); c.bezierCurveTo(-0.72, -0.1, -0.7, -0.92, -0.32, -0.86); c.bezierCurveTo(-0.1, -0.78, -0.34, -0.5, -0.1, -0.3); c.fill();
  c.beginPath(); c.ellipse(0.02, -0.24, 0.27, 0.17, -0.2, 0, TAU); c.fill(); c.beginPath(); c.arc(0.27, -0.42, 0.14, 0, TAU); c.fill(); c.beginPath(); c.arc(0.2, -0.56, 0.05, 0, TAU); c.fill();
  c.fillStyle = INK; c.beginPath(); c.arc(0.32, -0.44, 0.03, 0, TAU); c.fill(); c.restore();
}

const college = {
  make: () => { const r = rng(12); return { a: 2.2, v: 0.5, phase: 0, hop: 0, vy: 0, gust: 0, leaves: Array.from({ length: 16 }, () => ({ x: lerp(-0.34, 0.34, r()), y: r(), s: lerp(0.006, 0.012, r()), p: r() * TAU, c: ['#E0A04A', '#D9803E', '#B9502F'][Math.floor(r() * 3)] })) }; },
  step(k, dt, o) {
    k.v = damp(k.v, lerp(0.45, 1.15, o.near) + k.gust * 1.6, 3, dt); k.a += k.v * dt; k.phase += k.v * 15 * dt;
    k.vy += 9 * dt; k.hop = Math.max(0, k.hop - k.vy * dt); if (!k.hop) k.vy = 0;
    k.gust = Math.max(0, k.gust - dt * 0.5);
    for (const l of k.leaves) { l.y += dt * (0.05 - k.gust * 0.5) * (0.6 + l.s * 60); l.x += Math.sin(l.p + l.y * 14) * dt * (0.02 + k.gust * 0.3); l.y = mod(l.y, 1); l.x = clamp(l.x, -0.38, 0.38); }
  },
  poke(k) { k.vy = -2.7; k.hop = 0.01; k.gust = 1; },
  draw(c, k, o) {
    c.fillStyle = WOOD_DIM; box(c, -0.47, -0.045, 0.94, 0.045, 0.012); c.fillStyle = WOOD; box(c, -0.45, -0.075, 0.9, 0.045, 0.012); c.fillStyle = WOOD_LIT; box(c, -0.45, -0.075, 0.9, 0.01, 0.005);
    const glass = () => { c.beginPath(); c.moveTo(-0.42, -0.07); c.lineTo(-0.42, -0.38); c.bezierCurveTo(-0.42, -0.64, -0.22, -0.75, 0, -0.75); c.bezierCurveTo(0.22, -0.75, 0.42, -0.64, 0.42, -0.38); c.lineTo(0.42, -0.07); c.closePath(); };
    c.save(); glass(); c.clip();
    const g = c.createLinearGradient(0, -0.75, 0, -0.1); g.addColorStop(0, '#2E4660'); g.addColorStop(0.45, '#8C6B78'); g.addColorStop(0.8, '#E89B66'); g.addColorStop(1, '#F2B777'); c.fillStyle = g; c.fillRect(-0.5, -0.8, 1, 0.8);
    c.fillStyle = '#7B4E58'; c.beginPath(); c.moveTo(-0.5, -0.17); c.quadraticCurveTo(-0.2, -0.25, 0.05, -0.18); c.quadraticCurveTo(0.3, -0.24, 0.5, -0.16); c.lineTo(0.5, 0); c.lineTo(-0.5, 0); c.fill();
    for (const [x, r, color] of TREES) { c.fillStyle = '#4A2E28'; c.fillRect(x - 0.006, -0.16, 0.012, 0.08); c.fillStyle = color; c.beginPath(); for (const [dx, dy, s] of [[0, 0, 1], [-0.55, 0.3, 0.7], [0.55, 0.28, 0.72], [0.1, -0.5, 0.7]]) { c.moveTo(x + dx * r + s * r * 0.72, -0.1 - r * 1.15 + dy * r); c.arc(x + dx * r, -0.1 - r * 1.15 + dy * r, s * r * 0.72, 0, TAU); } c.fill(); }
    c.fillStyle = '#5E6B35'; c.beginPath(); c.ellipse(0, -0.055, 0.5, 0.075, 0, 0, TAU); c.fill(); c.fillStyle = '#C4A97E'; c.beginPath(); c.ellipse(0, -0.062, 0.25, 0.032, 0, 0, TAU); c.fill();
    c.fillStyle = '#5E6B35'; c.beginPath(); c.ellipse(0, -0.064, 0.215, 0.025, 0, 0, TAU); c.fill();
    // The two of them run round the building, behind it and in front.
    const runner = (a, draw, size, hop) => { const y = Math.sin(a), s = size * lerp(0.75, 1.1, (y + 1) / 2) * (Math.sin(a) > 0 ? -1 : 1); c.save(); c.translate(Math.cos(a) * 0.3, -0.066 + y * 0.03); draw(c, s, k.phase, hop / size); c.restore(); };
    const all = [[k.a, cat, 0.102, k.hop], [k.a - 0.72 - Math.sin(o.t * 0.8) * 0.12, squirrel, 0.084, k.hop * 0.6]];
    for (const [a, f, s, h] of all) if (Math.sin(a) <= 0) runner(a, f, s, h);
    nott(c);
    for (const [a, f, s, h] of all) if (Math.sin(a) > 0) runner(a, f, s, h);
    for (const l of k.leaves) { c.fillStyle = l.c; c.save(); c.translate(l.x, -0.72 + l.y * 0.66); c.rotate(l.p + l.y * 9); c.beginPath(); c.ellipse(0, 0, l.s, l.s * 0.55, 0, 0, TAU); c.fill(); c.restore(); }
    c.restore();
    c.strokeStyle = 'rgba(255,238,214,0.5)'; c.lineWidth = 0.008; glass(); c.stroke();
    c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,0.42)'; c.lineWidth = 0.018; c.beginPath(); c.moveTo(-0.37, -0.2); c.lineTo(-0.37, -0.39); c.bezierCurveTo(-0.365, -0.52, -0.31, -0.6, -0.25, -0.645); c.stroke();
    c.lineWidth = 0.009; c.strokeStyle = 'rgba(255,255,255,0.28)'; c.beginPath(); c.moveTo(0.375, -0.17); c.lineTo(0.375, -0.33); c.stroke();
    c.fillStyle = BRASS; c.beginPath(); c.arc(0, -0.765, 0.022, 0, TAU); c.fill();
  },
};

/* ---- mini-db-go: the filing cabinet ---------------------------------------- */

const COL = 0.185, SLOT = 0.074, FLOOR = -0.05, ROOM_FOR = 6;     // leaf spacing, height of a card, foot of the drawers
const FUNNEL = [0, -0.765];
const START = [12, 47, 80], MORE = [5, 12, 20, 30, 33, 47, 55, 61, 64, 80];

const db = {
  make: (busy) => ({ tree: makeTree(busy ? MORE : START), at: new Map(), tosses: [], queue: [], job: null, spill: 0, bits: [], next: 63, hot: new Map(), jolt: 0 }),
  // Somebody threw a key at it, from anywhere.
  offer(k, from) {
    if (k.spill || k.tosses.length > 5) return null;
    const key = k.next; k.tosses.push({ key, from, t: 0 });
    const used = new Set([...levels(k.tree).at(-1).flatMap((n) => n.keys), ...k.queue, ...k.tosses.map((x) => x.key), k.job?.key]);
    do k.next = 1 + Math.floor(Math.random() * 98); while (used.has(k.next));
    return key;
  },
  poke: (k, from = [-0.4, 0.1]) => db.offer(k, from),
  step(k, dt) {
    for (const x of k.tosses) if ((x.t += dt / 0.42) >= 1) k.queue.push(x.key);
    k.tosses = k.tosses.filter((x) => x.t < 1);
    k.jolt = Math.max(0, k.jolt - dt * 3);
    for (const [id, v] of k.hot) { if (v <= dt) k.hot.delete(id); else k.hot.set(id, v - dt); }
    if (k.spill && (k.spill -= dt) <= 0) { k.spill = 0; k.tree = makeTree(START); k.at.clear(); k.job = null; k.queue.length = 0; }
    for (const b of k.bits) { b.t += dt; b.vy += 3.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; }
    k.bits = k.bits.filter((b) => b.t < 1.5);

    // One key at a time: down the pages, into a drawer, then split what is too full.
    if (!k.job && k.queue.length && !k.spill) { const key = k.queue.shift(); k.job = { key, path: pathTo(k.tree, key).map((n) => n.id), t: 0, stage: 'down' }; }
    const j = k.job;
    if (j) {
      j.t += dt * (1 + k.queue.length * 0.6);
      if (j.stage === 'down') {
        const leg = Math.floor(j.t / 0.2); if (j.path[leg - 1]) k.hot.set(j.path[leg - 1], 0.6);
        if (j.t >= 0.2 * j.path.length) { put(k.tree, j.key); k.hot.set(`k${j.key}`, 2.4); k.jolt = 0.5; j.stage = 'split'; j.t = 0; }
      } else if (j.t > 0.42) {
        j.t = 0; const s = split(k.tree);
        if (s) { const p = k.at.get(s.from); if (p) k.at.set(s.to, { ...p }); k.hot.set(s.from, 0.5); k.hot.set(s.to, 0.5); k.jolt = 1; }
        else { k.job = null; if (levels(k.tree).at(-1).length > ROOM_FOR) db.sneeze(k); }
      }
    }

    // Every page glides to where it should be.
    const all = levels(k.tree), leaves = all.at(-1), n = leaves.length;
    const go = (id, x, y, w, h) => { const p = k.at.get(id); if (!p) { k.at.set(id, { x, y, w, h }); return; } p.x = damp(p.x, x, 11, dt); p.y = damp(p.y, y, 11, dt); p.w = damp(p.w, w, 11, dt); p.h = damp(p.h, h, 14, dt); };
    leaves.forEach((p, i) => go(p.id, (i - (n - 1) / 2) * COL, FLOOR, COL - 0.018, SLOT * Math.max(3, p.keys.length) + 0.018));
    for (let l = all.length - 2; l >= 0; l--) for (const p of all[l]) {
      const xs = p.kids.map((q) => k.at.get(q.id)?.x ?? 0);
      go(p.id, (Math.min(...xs) + Math.max(...xs)) / 2, l === 0 ? (all.length > 2 ? -0.605 : -0.52) : -0.45, 0.085 * Math.max(1, p.keys.length) + 0.03, 0.075);
    }
  },
  // Full up. It coughs the lot out and starts again.
  sneeze(k) {
    for (const p of levels(k.tree).at(-1)) for (const key of p.keys) { const at = k.at.get(p.id); k.bits.push({ key, x: at.x, y: at.y - 0.15, vx: (Math.random() - 0.5) * 1.6, vy: -1.1 - Math.random() * 1.1, a: 0, va: (Math.random() - 0.5) * 9, t: 0 }); }
    k.spill = 0.9; k.jolt = 1.6;
  },
  draw(c, k, o) {
    const shake = o.still ? 0 : Math.sin(o.t * 70) * 0.006 * k.jolt; c.save(); c.translate(shake, 0);
    c.fillStyle = WOOD_DIM; box(c, -0.6, -0.03, 1.2, 0.03, 0.01); c.fillStyle = WOOD; box(c, -0.6, -0.7, 1.2, 0.68, 0.025);
    c.fillStyle = WOOD_LIT; box(c, -0.62, -0.715, 1.24, 0.028, 0.01); c.fillStyle = '#1D1416'; box(c, -0.573, -0.672, 1.146, 0.637, 0.012);
    shine(c, '#FFB866', 0, -0.4, 0.62, 0.22 + o.near * 0.2);
    // The hopper on top.
    c.fillStyle = BRASS; c.beginPath(); c.moveTo(-0.1, -0.79); c.lineTo(0.1, -0.79); c.lineTo(0.032, -0.715); c.lineTo(-0.032, -0.715); c.closePath(); c.fill(); c.fillStyle = BRASS_DIM; c.beginPath(); c.ellipse(0, -0.79, 0.1, 0.014, 0, 0, TAU); c.fill();
    if (!k.spill) {
      const all = levels(k.tree), root = k.at.get(all[0][0].id), j = k.job;
      c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 0.011;
      const pipe = (x0, y0, x1, y1, hot) => { const m = (y0 + y1) / 2; c.strokeStyle = hot ? AMBER : BRASS_DIM; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0, m); c.lineTo(x1, m); c.lineTo(x1, y1); c.stroke(); };
      if (root) pipe(0, -0.715, root.x, root.y - root.h, k.hot.has(all[0][0].id));
      const slot = (p, i, n) => p.x + (i - (n - 1) / 2) * 0.085;
      for (const level of all.slice(0, -1)) for (const p of level) { const a = k.at.get(p.id); if (a) p.kids.forEach((q, i) => { const b = k.at.get(q.id); if (b) pipe(slot(a, i, p.kids.length), a.y, b.x, b.y - b.h, k.hot.has(q.id)); }); }
      for (const level of all) for (const p of level) {
        const a = k.at.get(p.id); if (!a) continue;
        const hot = k.hot.has(p.id), full = isFull(p), wob = full && !o.still ? Math.sin(o.t * 60) * 0.004 : 0;
        if (!p.leaf) {
          c.fillStyle = hot ? AMBER : BRASS; box(c, a.x - a.w / 2 + wob, a.y - a.h, a.w, a.h, 0.012);
          p.keys.forEach((key, i) => type(c, key, slot(a, i, p.keys.length) + wob, a.y - a.h * 0.47, 0.056, INK, { weight: 720 }));
          continue;
        }
        c.fillStyle = full ? CORAL : hot ? AMBER : WOOD_LIT; box(c, a.x - a.w / 2 + wob, a.y - a.h, a.w, a.h, 0.014); c.fillStyle = '#2B1C1A'; box(c, a.x - a.w / 2 + 0.009 + wob, a.y - a.h + 0.009, a.w - 0.018, a.h - 0.018, 0.008);
        p.keys.forEach((key, i) => { const y = a.y - 0.009 - SLOT * (p.keys.length - i), f = k.hot.get(`k${key}`) || 0; c.fillStyle = css(mix(PAPER, AMBER, clamp(f / 1.6))); box(c, a.x - a.w / 2 + 0.017 + wob, y + 0.005, a.w - 0.034, SLOT - 0.01, 0.007); type(c, key, a.x + wob, y + SLOT * 0.53, 0.06, INK, { weight: 700 }); });
      }
      // The key on its way down.
      if (j?.stage === 'down') {
        const stops = [FUNNEL, ...j.path.map((id) => { const p = k.at.get(id); return p ? [p.x, p.y - p.h - 0.01] : FUNNEL; })], u = clamp(j.t / 0.2, 0, stops.length - 1.001), i = Math.floor(u), f = smooth(0, 1, u - i);
        card(c, j.key, lerp(stops[i][0], stops[i + 1][0], f), lerp(stops[i][1], stops[i + 1][1], f), 0);
      }
    }
    c.restore();
    for (const x of k.tosses) { const q = 1 - x.t, hx = (x.from[0] + FUNNEL[0]) / 2, hy = Math.min(x.from[1], FUNNEL[1]) - 0.3; card(c, x.key, q * q * x.from[0] + 2 * q * x.t * hx + x.t * x.t * FUNNEL[0], q * q * x.from[1] + 2 * q * x.t * hy + x.t * x.t * FUNNEL[1], (1 - x.t) * 5); }
    for (const b of k.bits) { c.globalAlpha = 1 - smooth(1, 1.5, b.t); card(c, b.key, b.x, b.y, b.a); c.globalAlpha = 1; }
  },
};
function card(c, key, x, y, a, s = 1) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.fillStyle = AMBER; box(c, -0.052, -0.036, 0.104, 0.072, 0.01); type(c, key, 0, 0.003, 0.058, INK, { weight: 740 }); c.restore(); }
export { card };

/* ---- ba-son-world: a day at the bridge ------------------------------------- */

export const DAY = [300, 1440];             // five in the morning until midnight
const MOMENTS = [375, 720, 1070, 1330];     // what a poke goes to next
const HOURS = [
  [300, '#0E1A33', '#3E3454'], [365, '#465583', '#F2A07A'], [470, '#5C9CC9', '#CFE4E6'], [720, '#3F8FCB', '#BFE0EA'], [960, '#5B96C2', '#F0DCB4'],
  [1065, '#4A5E8C', '#FF9E5E'], [1110, '#2C2D58', '#C4566B'], [1175, '#11172F', '#4A3352'], [1440, '#070C1C', '#1F2340'],
].map(([m, a, b]) => [m, hex(a), hex(b)]);
const heavens = (m) => { let i = 1; while (i < HOURS.length - 1 && HOURS[i][0] < m) i++; const [m0, a, b] = HOURS[i - 1], [m1, c, d] = HOURS[i], t = clamp((m - m0) / (m1 - m0)); return [mix(a, c, t), mix(b, d, t)]; };
export const clock = (m) => { const h = Math.floor(m / 60) % 24, n = Math.round(m % 60); return `${h}:${String(n).padStart(2, '0')}`; };
const WATER = -0.185;

// x, width, height of what stands behind the bridge. The spire is Landmark 81.
const TOWERS = [[-0.6, 0.07, 0.3], [-0.525, 0.055, 0.265], [-0.46, 0.05, 0.215], [-0.34, 0.13, 0.13], [-0.2, 0.17, 0.155], [0.31, 0.05, 0.11], [0.375, 0.07, 0.135], [0.46, 0.1, 0.09], [0.55, 0.06, 0.16], [0.02, 0.06, 0.08], [0.1, 0.05, 0.1]];

const bridge = {
  make: () => { const r = rng(8); return { m: 1062, want: 1062, boat: 0.2, lamps: [...TOWERS, [-0.235, 0.044, 0.27], [-0.235, 0.016, 0.36]].map(([x, w, h]) => { const out = [], nx = Math.max(3, Math.round(w / 0.014)), ny = Math.round(h / 0.017); for (let i = 0; i < nx; i++) for (let j = 1; j < ny; j++) if (r() < 0.62) out.push([x - w / 2 + ((i + 0.5) / nx) * w, -(j / ny) * h, r()]); return out; }), glints: Array.from({ length: 34 }, () => [lerp(-0.58, 0.58, r()), r(), r() * TAU]) }; },
  step(k, dt, o) { k.m = o.still ? k.want : damp(k.m, k.want, k.held ? 22 : 2.6, dt); if (Math.abs(k.m - k.want) < 0.4) k.m = k.want; k.boat = mod(k.boat + dt * 0.022, 1); },
  poke(k) { k.want = MOMENTS.find((m) => m > k.want + 5) ?? MOMENTS[0]; },
  draw(c, k, o) {
    const m = k.m, [top, low] = heavens(m), night = Math.max(smooth(1040, 1160, m), 1 - smooth(330, 400, m)), warm = Math.exp(-(((m - 1070) / 60) ** 2)) + Math.exp(-(((m - 370) / 45) ** 2));
    c.fillStyle = WOOD_DIM; box(c, -0.64, -0.03, 1.28, 0.03, 0.01); c.fillStyle = WOOD; box(c, -0.63, -0.72, 1.26, 0.7, 0.03); c.fillStyle = WOOD_LIT; box(c, -0.63, -0.72, 1.26, 0.014, 0.007);
    c.save(); c.beginPath(); c.roundRect(-0.595, -0.688, 1.19, 0.643, 0.014); c.clip();
    let g = c.createLinearGradient(0, -0.69, 0, WATER); g.addColorStop(0, css(top)); g.addColorStop(1, css(low)); c.fillStyle = g; c.fillRect(-0.6, -0.7, 1.2, 0.6);
    c.fillStyle = '#FFFFFF'; for (let i = 0; i < 26; i++) { const a = night * (0.35 + 0.65 * Math.abs(Math.sin(i * 7.3 + (o.still ? 0 : o.t * 1.3)))); if (a > 0.05) { c.globalAlpha = a; c.fillRect(-0.58 + ((i * 0.618) % 1) * 1.16, -0.68 + ((i * 0.377) % 1) * 0.3, 0.005, 0.005); } } c.globalAlpha = 1;
    // Sun by day, moon by night, on the same track.
    const track = (u) => [lerp(-0.52, 0.52, u), WATER + 0.02 - Math.sin(clamp(u) * Math.PI) * 0.4];
    const day = (m - 345) / (1100 - 345), dark = (m - 1100) / 480, [sx, sy] = track(day), [mx, my] = track(dark + 0.08);
    if (day > -0.05 && day < 1.05) { shine(c, warm > 0.3 ? '#FFB061' : '#FFE9B8', sx, sy, 0.3, 0.95); c.fillStyle = warm > 0.3 ? '#FFE0A0' : '#FFF6DC'; c.beginPath(); c.arc(sx, sy, 0.034, 0, TAU); c.fill(); }
    if (dark > -0.05) { shine(c, '#CFE6FF', mx, my, 0.16, 0.7 * night); c.fillStyle = '#EEF4FF'; c.beginPath(); c.arc(mx, my, 0.025, 0, TAU); c.fill(); }

    const wall = mix(mix('#9FB3BF', low, 0.35), '#141627', night * 0.92), far = mix(wall, low, 0.45), scene = () => {
      c.fillStyle = css(far); c.beginPath(); c.moveTo(-0.6, WATER); for (let i = 0; i <= 48; i++) { const h = 0.028 + 0.034 * Math.abs(Math.sin(i * 12.9898)) ; c.lineTo(-0.6 + i * 0.025, WATER - h); c.lineTo(-0.6 + (i + 1) * 0.025, WATER - h); } c.lineTo(0.62, WATER); c.fill();
      // The spire.
      c.fillStyle = css(mix(wall, far, 0.4)); for (const [w, h] of [[0.06, 0.2], [0.046, 0.27], [0.03, 0.325], [0.016, 0.365], [0.004, 0.41]]) c.fillRect(-0.235 - w / 2, WATER - h, w, h);
      TOWERS.forEach(([x, w, h], i) => { c.fillStyle = css(mix(wall, low, (i % 3) * 0.08)); c.fillRect(x - w / 2, WATER - h, w, h); });
      if (night > 0.02) for (const list of k.lamps) for (const [x, y, s] of list) if (s < night * 0.9) { c.fillStyle = s < 0.2 ? '#FFF3D6' : '#FFC97A'; c.globalAlpha = 0.9; c.fillRect(x - 0.0035, WATER + y, 0.007, 0.008); } c.globalAlpha = 1;
      c.fillStyle = css(mix('#4F6B3E', '#0D1410', night * 0.9)); c.beginPath(); c.moveTo(0.24, WATER); for (let i = 0; i <= 14; i++) c.lineTo(0.24 + i * 0.028, WATER - 0.018 - 0.014 * Math.abs(Math.sin(i * 2.1))); c.lineTo(0.62, WATER); c.fill();
    };
    // The bridge: one leaning pylon, long span to the left, short one to the right.
    const steel = mix(mix('#F3E7CE', '#FFC890', clamp(warm) * 0.6), '#F0CF98', night * 0.8), deck = (x) => WATER - 0.03 - 0.018 * (1 - ((x - 0.1) / 0.7) ** 2);
    const leg = (t, side) => { const q = 1 - t; return [q * q * (0.1 + side * 0.034) + 2 * q * t * (0.125 + side * 0.03) + t * t * 0.235, q * q * WATER + 2 * q * t * (WATER - 0.25) + t * t * (WATER - 0.41)]; };
    const span = () => {
      c.strokeStyle = css(steel, 0.75); c.lineWidth = 0.0028; c.beginPath();
      for (let i = 0; i < 22; i++) { const [x, y] = leg(1 - i * 0.026, 0), to = lerp(-0.56, 0.03, i / 21); c.moveTo(x, y); c.lineTo(to, deck(to)); }
      for (let i = 0; i < 12; i++) { const [x, y] = leg(1 - i * 0.045, 0), to = lerp(0.5, 0.25, i / 11); c.moveTo(x, y); c.lineTo(to, deck(to)); } c.stroke();
      c.fillStyle = css(mix(steel, '#5A4A44', 0.35)); c.beginPath(); c.moveTo(-0.6, deck(-0.6)); for (let i = 0; i <= 24; i++) c.lineTo(-0.6 + i * 0.05, deck(-0.6 + i * 0.05)); for (let i = 24; i >= 0; i--) c.lineTo(-0.6 + i * 0.05, deck(-0.6 + i * 0.05) + 0.012); c.fill();
      for (const side of [1, -1]) { c.fillStyle = css(side > 0 ? mix(steel, '#7A5A48', 0.32) : steel); c.beginPath(); for (let i = 0; i <= 14; i++) { const [x, y] = leg(i / 14, side); c.lineTo(x - lerp(0.015, 0.006, i / 14), y); } for (let i = 14; i >= 0; i--) { const [x, y] = leg(i / 14, side); c.lineTo(x + lerp(0.015, 0.008, i / 14), y); } c.fill(); }
      if (night > 0.05) for (let i = 0; i < 23; i++) { const x = -0.58 + i * 0.052; c.globalAlpha = night; c.fillStyle = '#FFE2A8'; c.fillRect(x, deck(x) - 0.01, 0.006, 0.006); if (i % 3 === 0) shine(c, '#FFC45E', x, deck(x), 0.035, night * 0.6); } c.globalAlpha = 1;
    };
    scene(); span();
    // The river: the same picture upside down under a sheet of water.
    c.save(); c.beginPath(); c.rect(-0.6, WATER, 1.2, 0.2); c.clip(); c.fillStyle = css(mix(low, '#15273A', 0.45 + night * 0.25)); c.fillRect(-0.6, WATER, 1.2, 0.2);
    c.globalAlpha = 0.34; c.translate(0, WATER); c.scale(1, -0.62); c.translate(0, -WATER); scene(); span(); c.restore();
    c.save(); c.beginPath(); c.rect(-0.6, WATER, 1.2, 0.2); c.clip();
    if (day > 0 && day < 1) shine(c, '#FFD08A', sx, WATER + 0.03, 0.16, 0.5 * clamp(warm + 0.15));
    for (const [x, d, p] of k.glints) { const y = WATER + 0.008 + d * 0.125, a = 0.5 + 0.5 * Math.sin(p + (o.still ? 0 : o.t * (1 + d))); c.globalAlpha = a * 0.5; c.fillStyle = night > 0.5 ? '#FFC97A' : '#FFF6E2'; c.fillRect(x, y, 0.02 + d * 0.045, 0.0032); } c.globalAlpha = 1;
    const bx = lerp(0.66, -0.66, k.boat); c.fillStyle = css(mix('#6A3B2E', '#1A1216', night)); c.beginPath(); c.moveTo(bx - 0.045, WATER + 0.075); c.lineTo(bx + 0.045, WATER + 0.075); c.lineTo(bx + 0.034, WATER + 0.093); c.lineTo(bx - 0.032, WATER + 0.093); c.fill(); c.fillRect(bx - 0.005, WATER + 0.057, 0.03, 0.02); if (night > 0.3) shine(c, AMBER, bx + 0.01, WATER + 0.067, 0.04, night);
    c.restore(); c.restore();
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.008; c.beginPath(); c.roundRect(-0.595, -0.688, 1.19, 0.643, 0.014); c.stroke();
  },
};

/* ---- chess-mind: the game it ships with ------------------------------------- */

const BACK = 'RNBQKBNR';
// 1. f3 e5 2. g4 Qh4# as [from file, from rank, to file, to rank].
const GAME = [[5, 1, 5, 2], [4, 6, 4, 4], [6, 1, 6, 3], [3, 7, 7, 3]], SAN = ['1. f3', 'e5', '2. g4', 'Qh4#'];
const BEAT = 1.05, REST = 4 * BEAT + 3.4;

const SHAPES = {
  P: (c) => { taper(c, 0.27, 0.1, 0.44); c.arc(0, -0.58, 0.17, 0, TAU); },
  R: (c) => { taper(c, 0.29, 0.17, 0.66); for (const x of [-0.24, -0.07, 0.1]) c.rect(x, -0.92, 0.14, 0.12); c.rect(-0.24, -0.82, 0.48, 0.17); },
  N: (c) => { taper(c, 0.29, 0.18, 0.26); c.moveTo(-0.2, -0.24); c.quadraticCurveTo(-0.24, -0.62, -0.02, -0.86); c.lineTo(0.02, -1.02); c.lineTo(0.12, -0.86); c.quadraticCurveTo(0.3, -0.74, 0.36, -0.55); c.lineTo(0.28, -0.44); c.quadraticCurveTo(0.14, -0.52, 0.06, -0.5); c.quadraticCurveTo(0.2, -0.38, 0.2, -0.24); c.closePath(); },
  B: (c) => { taper(c, 0.28, 0.1, 0.6); c.moveTo(0.16, -0.78); c.ellipse(0, -0.78, 0.16, 0.24, 0, 0, TAU); c.moveTo(0.05, -1.06); c.arc(0, -1.06, 0.055, 0, TAU); },
  Q: (c) => { taper(c, 0.31, 0.12, 0.76); c.moveTo(-0.13, -0.74); c.lineTo(-0.27, -1.14); c.lineTo(-0.1, -0.99); c.lineTo(0, -1.2); c.lineTo(0.1, -0.99); c.lineTo(0.27, -1.14); c.lineTo(0.13, -0.74); c.closePath(); for (const [x, y] of [[-0.27, -1.16], [0, -1.23], [0.27, -1.16]]) { c.moveTo(x + 0.05, y); c.arc(x, y, 0.05, 0, TAU); } },
  K: (c) => { taper(c, 0.31, 0.13, 0.78); c.moveTo(-0.14, -0.76); c.lineTo(-0.23, -1.08); c.quadraticCurveTo(0, -1.2, 0.23, -1.08); c.lineTo(0.14, -0.76); c.closePath(); c.rect(-0.04, -1.42, 0.08, 0.3); c.rect(-0.12, -1.34, 0.24, 0.08); },
};
function taper(c, a, b, h) { c.moveTo(-a, 0); c.quadraticCurveTo(-a, -0.1, -a * 0.72, -0.13); c.quadraticCurveTo(-b, -h * 0.5, -b, -h); c.lineTo(b, -h); c.quadraticCurveTo(b, -h * 0.5, a * 0.72, -0.13); c.quadraticCurveTo(a, -0.1, a, 0); c.quadraticCurveTo(0, 0.09, -a, 0); c.closePath(); c.moveTo(0, 0); }

// The board lies on the bench, tipped a little towards you.
const EDGE = [0.47, 0.335], RISE = [-0.095, -0.44];
const cell = (f, r) => { const w = 1 / lerp(1 / EDGE[0], 1 / EDGE[1], r / 8); return [(f / 4 - 1) * w, RISE[0] + (RISE[1] - RISE[0]) * ((EDGE[0] - w) / (EDGE[0] - EDGE[1])), w]; };

const chess = {
  make: () => ({ t: 0, eval: 0.5 }),
  step(k, dt, o) {
    if (o.near > 0.4 || k.t > 0) k.t += dt;
    if (k.t > REST) k.t = o.near > 0.4 ? 0.001 : 0;
    k.eval = damp(k.eval, k.t > BEAT * 4 ? 0 : k.t > BEAT * 3 ? 0.22 : k.t > BEAT ? 0.42 : 0.5, 5, dt);
  },
  poke(k) { k.t = 0.001; },
  draw(c, k, o) {
    const now = k.t / BEAT, done = clamp(Math.floor(now), 0, 4), mate = now >= 4.1;
    const quad = (a, b, d, e) => { c.beginPath(); for (const p of [a, b, d, e]) c.lineTo(p[0], p[1]); c.closePath(); c.fill(); };
    c.fillStyle = WOOD_DIM; box(c, -0.5, -0.045, 1, 0.045, 0.01);
    c.fillStyle = WOOD; quad([-0.52, -0.075], [0.52, -0.075], [0.37, -0.462], [-0.37, -0.462]); c.fillStyle = WOOD_LIT; box(c, -0.52, -0.078, 1.04, 0.036, 0.008);
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { c.fillStyle = (f + r) % 2 ? '#E5C79C' : '#8A5A44'; quad(cell(f, r), cell(f + 1, r), cell(f + 1, r + 1), cell(f, r + 1)); }

    const men = []; for (let f = 0; f < 8; f++) men.push([f, 0, BACK[f], 1], [f, 1, 'P', 1], [f, 6, 'P', 0], [f, 7, BACK[f], 0]);
    GAME.slice(0, Math.min(4, done + (k.t > 0 ? 1 : 0))).forEach(([f0, r0, f1, r1], i) => {
      const q = clamp((now - i) / 0.62), e = smooth(0, 1, q), man = men.find((p) => p[0] === f0 && p[1] === r0); if (!man) return;
      man[0] = lerp(f0, f1, e); man[1] = lerp(r0, r1, e); man[4] = Math.sin(q * Math.PI) * 0.09;
    });
    if (mate) { const [x, y] = cell(4.5, 0.5); shine(c, CORAL, x, y - 0.05, 0.2, 0.75 + (o.still ? 0 : 0.25 * Math.sin(o.t * 7))); }
    for (const [f, r, kind, white, up = 0] of men.sort((a, b) => b[1] - a[1])) {
      const [x, y, w] = cell(f + 0.5, r + 0.34), s = (w / 4) * 0.94;
      c.save(); c.translate(x, y); c.fillStyle = 'rgba(30,14,10,0.35)'; c.beginPath(); c.ellipse(0.01, 0, s * 0.36, s * 0.13, 0, 0, TAU); c.fill(); c.translate(0, -up);
      if (mate && white && kind === 'K') { c.rotate(-easeOut((now - 4.1) / 0.5) * 1.42); }
      c.scale(s, s); c.beginPath(); SHAPES[kind](c); c.lineJoin = 'round'; c.lineWidth = 0.075; c.strokeStyle = white ? '#7A5240' : '#D99A62'; c.stroke(); c.fillStyle = white ? '#FBF0DC' : '#241A22'; c.fill(); c.restore();
    }
    // Who is winning, as far as the engine is concerned.
    c.fillStyle = BRASS_DIM; box(c, 0.555, -0.6, 0.062, 0.6, 0.02); c.fillStyle = '#241A22'; box(c, 0.566, -0.588, 0.04, 0.56, 0.012); c.fillStyle = '#FBF0DC'; const h = 0.56 * k.eval; if (h > 0.004) box(c, 0.566, -0.028 - h, 0.04, h, Math.min(0.012, h / 2));
    // The score, move by move.
    c.save(); c.translate(-0.28, -0.6); c.rotate(-0.03); c.fillStyle = PAPER; box(c, -0.3, -0.062, 1.05, 0.115, 0.012);
    const on = k.t > 0 ? Math.min(4, done + 1) : 0;
    SAN.slice(0, on).forEach((m, i) => type(c, m, [-0.265, -0.05, 0.13, 0.4][i], -0.001, 0.074, i === 3 ? '#B23B27' : INK, { align: 'left', weight: i === on - 1 ? 780 : 560 }));
    if (!on) type(c, "Fool's mate", -0.265, -0.001, 0.074, INK, { align: 'left', weight: 560 });
    c.restore();
  },
};

/* ---- vertex-learning: ask, and land on the second --------------------------- */

const ASKS = [['how do tides work?', 0.62, '12:40'], ['why is the sky blue?', 0.3, '6:05'], ['what is a black hole?', 0.85, '17:22']];
const FRAMES = [
  (c, t) => { c.fillStyle = '#17324A'; c.fillRect(-2, -1, 4, 2); shine(c, '#CFE6FF', 0.9, -0.12, 0.8, 0.8); c.fillStyle = '#F2F5FF'; c.beginPath(); c.arc(0.9, -0.12, 0.17, 0, TAU); c.fill(); for (const [y, col, k] of [[0.2, '#2F7F92', 1], [0.42, '#206477', -1.4], [0.66, '#154A5C', 1.8]]) { c.fillStyle = col; c.beginPath(); c.moveTo(-2, 1); for (let i = 0; i <= 40; i++) { const x = -2 + i / 10; c.lineTo(x, y + 0.12 - Math.exp(-((x - 0.9) ** 2) * 1.4) * 0.22 + Math.sin(x * 4 + t * k) * 0.045); } c.lineTo(2, 1); c.fill(); } },
  (c, t) => { const g = c.createLinearGradient(0, -1, 0, 1); g.addColorStop(0, '#2C78C4'); g.addColorStop(1, '#BFE3F2'); c.fillStyle = g; c.fillRect(-2, -1, 4, 2); shine(c, '#FFF0BE', -1.25, 0.05, 1, 1); c.fillStyle = '#FFF6DC'; c.beginPath(); c.arc(-1.25, 0.05, 0.2, 0, TAU); c.fill(); c.lineWidth = 0.035; c.lineCap = 'round'; ['#E2604A', '#FFC45E', '#5FB07A', '#2C5FC4'].forEach((col, i) => { c.strokeStyle = col; c.beginPath(); for (let j = 0; j <= 80; j++) { const x = -0.85 + j * 0.03; c.lineTo(x, -0.12 + i * 0.2 + x * 0.06 + Math.sin(j * (0.22 + i * 0.16) - t * 5) * 0.055); } c.stroke(); }); },
  (c, t) => { c.fillStyle = '#0A0A14'; c.fillRect(-2, -1, 4, 2); c.translate(0, 0.2); c.save(); c.scale(1.5, 0.4); for (let i = 5; i >= 0; i--) { c.strokeStyle = ['#FFF3D6', '#FFC45E', '#EE7F3B', '#B9402F', '#6E2A3A', '#37203A'][i]; c.lineWidth = 0.11; c.beginPath(); c.ellipse(0, 0, 0.42 + i * 0.09, 0.42 + i * 0.09, 0, t * 0.6 + i, t * 0.6 + i + 5.6); c.stroke(); } c.restore(); c.fillStyle = '#000'; c.beginPath(); c.arc(0, -0.04, 0.32, 0, TAU); c.fill(); c.strokeStyle = '#FFE0A0'; c.lineWidth = 0.03; c.stroke(); },
];

const vertex = {
  make: () => ({ i: 0, t: 0, head: 0.08, spin: 0, flash: 0, frame: 2, sent: false }),
  step(k, dt, o) {
    k.t += dt * (o.near > 0.4 ? 1 : 0.55); k.flash = Math.max(0, k.flash - dt * 2.6);
    const [ask, to] = ASKS[k.i], typed = 0.5 + ask.length * 0.055;
    if (!k.sent && k.t > typed + 0.35) { k.sent = true; k.flash = 1; k.frame = k.i; }
    k.head = damp(k.head, k.sent ? to : k.head + 0.02, k.sent ? 9 : 0.4, dt); k.spin += dt * (k.sent && k.flash > 0 ? 16 : 1.6);
    if (k.t > typed + 5) vertex.poke(k);
  },
  poke(k) { k.i = (k.i + 1) % ASKS.length; k.t = 0; k.sent = false; },
  draw(c, k, o) {
    const [ask, to, time] = ASKS[k.i], w = 0.48, top = -0.77, h = 0.5;
    // Tripod and screen.
    c.strokeStyle = WOOD_DIM; c.lineWidth = 0.02; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -0.24); c.lineTo(-0.2, -0.01); c.moveTo(0, -0.24); c.lineTo(0.2, -0.01); c.stroke();
    // The beam.
    c.save(); c.globalAlpha *= 0.16 + k.flash * 0.14; const b = c.createLinearGradient(0, -0.1, 0, top); b.addColorStop(0, '#FFF3D6'); b.addColorStop(1, 'rgba(255,243,214,0.1)'); c.fillStyle = b; c.beginPath(); c.moveTo(-0.02, -0.14); c.lineTo(-w, top); c.lineTo(w, top); c.lineTo(0.02, -0.14); c.fill(); c.restore();
    c.fillStyle = '#171219'; box(c, -w - 0.022, top - 0.022, w * 2 + 0.044, h + 0.044, 0.02);
    c.save(); c.beginPath(); c.roundRect(-w, top, w * 2, h, 0.008); c.clip();
    c.save(); c.translate(0, top + h * 0.5); c.scale(h * 0.5, h * 0.5); FRAMES[k.frame](c, o.still ? 0 : o.t); c.restore();
    if (k.flash > 0) { c.fillStyle = `rgba(255,248,232,${k.flash * 0.9})`; c.fillRect(-w, top, w * 2, h); }
    c.fillStyle = 'rgba(12,10,18,0.55)'; c.fillRect(-w, top + h - 0.085, w * 2, 0.085);
    // The question, being typed.
    const said = o.still ? ask : ask.slice(0, clamp(Math.floor((k.t - 0.4) / 0.055), 0, ask.length)), caret = !k.sent && Math.sin(o.t * 9) > 0 ? '|' : '';
    c.fillStyle = PAPER; box(c, -0.4, top + 0.035, 0.8, 0.105, 0.05); c.strokeStyle = '#8E5F31'; c.lineWidth = 0.011; c.beginPath(); c.arc(-0.345, top + 0.083, 0.018, 0, TAU); c.moveTo(-0.331, top + 0.097); c.lineTo(-0.317, top + 0.111); c.stroke();
    type(c, said + caret, -0.29, top + 0.09, 0.064, INK, { align: 'left', weight: 560 });
    // The film, and where in it the answer is.
    const y = top + h - 0.043, x0 = -0.44, len = 0.72; c.fillStyle = 'rgba(246,234,214,0.35)'; box(c, x0, y - 0.007, len, 0.014, 0.007); c.fillStyle = AMBER; box(c, x0, y - 0.007, len * k.head, 0.014, 0.007);
    c.fillStyle = CORAL; if (k.sent) { c.beginPath(); c.moveTo(x0 + len * to, y - 0.016); c.lineTo(x0 + len * to - 0.018, y - 0.045); c.lineTo(x0 + len * to + 0.018, y - 0.045); c.fill(); }
    c.fillStyle = '#FFF6E2'; c.beginPath(); c.arc(x0 + len * k.head, y, 0.016, 0, TAU); c.fill(); if (k.sent) type(c, time, 0.45, y + 0.003, 0.05, PAPER, { align: 'right' });
    c.restore();
    // The projector, seen from behind.
    c.save(); c.scale(0.8, 0.8);
    for (const [x, d] of [[-0.075, 1], [0.08, -1]]) { c.save(); c.translate(x, -0.215); c.rotate(k.spin * d); c.fillStyle = '#3B2D35'; c.beginPath(); c.arc(0, 0, 0.078, 0, TAU); c.fill(); c.strokeStyle = BRASS; c.lineWidth = 0.01; c.stroke(); c.fillStyle = '#17111A'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(Math.cos((i * TAU) / 5) * 0.044, Math.sin((i * TAU) / 5) * 0.044, 0.0165, 0, TAU); c.fill(); } c.restore(); }
    c.fillStyle = '#4A3640'; box(c, -0.125, -0.15, 0.25, 0.125, 0.018); c.fillStyle = '#6C4F56'; box(c, -0.125, -0.15, 0.25, 0.018, 0.009); c.fillStyle = BRASS; box(c, -0.03, -0.1, 0.06, 0.03, 0.006); c.fillStyle = '#2A1E26'; box(c, -0.11, -0.028, 0.035, 0.028); box(c, 0.075, -0.028, 0.035, 0.028);
    c.fillStyle = CORAL; c.beginPath(); c.arc(0.085, -0.085, 0.011, 0, TAU); c.fill(); c.restore();
  },
};

export const TOYS = { 'my-college': college, 'mini-db-go': db, 'ba-son-world': bridge, 'chess-mind': chess, 'vertex-learning': vertex };
