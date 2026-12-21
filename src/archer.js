// The archer. Every joint is computed from two numbers: where he aims and how
// far the bow is drawn. Local units: 1 = body height, feet at 0,0, facing right.
import { TAU, lerp, clamp } from './util.js';

const DARK = '#070B13';
const ARROW = 0.5;      // arrow length in body heights
const SCARF = '#C9503A';

const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];

function elbow(a, b, l1, l2, side) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const d = clamp(Math.hypot(dx, dy), 0.02, (l1 + l2) * 0.995);
  const base = Math.atan2(dy, dx);
  const k = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  return [a[0] + Math.cos(base + k * side) * l1, a[1] + Math.sin(base + k * side) * l1];
}

// theta: elevation in radians, up is positive. pull: 0..1. follow: 0..1 after release.
export function pose({ x, y, F, flip, theta, pull, follow = 0, breath = 0 }) {
  const dir = [Math.cos(theta), -Math.sin(theta)];
  const perp = [dir[1], -dir[0]];                     // towards the upper bow tip
  const hip = [-0.012 * pull, -0.475];
  const up = -theta * 0.2 - pull * 0.04;              // the torso leans back as he aims up
  const neck = add(hip, rot([0.004, -0.345 - breath * 0.004], up));
  const girdle = -theta * 0.5;
  const mid = add(neck, rot([0, 0.045], up));
  const shF = add(mid, rot([0.082, 0], girdle));
  const shB = add(mid, rot([-0.082, 0], girdle));
  const grip = add(add(shF, mul(dir, 0.312)), mul(perp, 0.03));
  const rest = add(grip, mul(dir, -0.115));
  const nock = add(grip, mul(dir, -0.115 - 0.32 * pull));
  const hand = follow > 0
    ? [lerp(rest[0], shB[0] - 0.2 * dir[0] - 0.05, follow), lerp(rest[1], shB[1] - 0.2 * dir[1] - 0.05, follow)]
    : nock;
  const elF = elbow(shF, grip, 0.162, 0.162, 1);
  // Fully drawn, the elbow points back, a little flatter than the arrow so it
  // reads as an arm and not as part of the torso.
  const bent = elbow(shB, hand, 0.17, 0.17, 1);
  const drawn = add(hand, [-0.235 * Math.cos(theta * 0.3), 0.235 * Math.sin(theta * 0.3) - 0.012]);
  const k = follow > 0 ? 1 : Math.pow(pull, 0.5);
  const elB = [lerp(bent[0], drawn[0], k), lerp(bent[1], drawn[1], k)];
  const world = (p) => ({ x: x + p[0] * F * flip, y: y + p[1] * F });
  return {
    x, y, F, flip, theta, pull, dir, perp, hip, up, neck, shF, shB, grip, nock, hand, elF, elB, rest,
    tip: world(add(nock, mul(dir, ARROW))), gripAt: world(grip), chest: world(mid), arrowLen: ARROW * F,
  };
}

export function limb(c, a, b, ra, rb) {
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
  c.moveTo(a[0] + Math.cos(t + Math.PI / 2) * ra, a[1] + Math.sin(t + Math.PI / 2) * ra);
  c.arc(a[0], a[1], ra, t + Math.PI / 2, t + Math.PI * 1.5);
  c.arc(b[0], b[1], rb, t - Math.PI / 2, t + Math.PI / 2);
  c.closePath();
}

function body(c, p) {
  c.beginPath();
  const hF = add(p.hip, [0.034, 0]), hB = add(p.hip, [-0.034, 0]);
  const footF = [0.15, -0.03], footB = [-0.135, -0.03];
  const kF = [lerp(hF[0], footF[0], 0.5) + 0.018, -0.25], kB = [lerp(hB[0], footB[0], 0.5) - 0.004, -0.25];
  limb(c, hB, kB, 0.052, 0.036); limb(c, kB, footB, 0.037, 0.023);
  limb(c, hF, kF, 0.054, 0.037); limb(c, kF, footF, 0.038, 0.023);
  // Boots
  limb(c, [-0.142, -0.018], [-0.088, -0.012], 0.024, 0.014);
  limb(c, [0.143, -0.018], [0.212, -0.011], 0.024, 0.013);
  // Neck and arms
  limb(c, p.neck, add(p.neck, rot([0.008, -0.06], p.up)), 0.03, 0.026);
  limb(c, p.shB, p.elB, 0.036, 0.027); limb(c, p.elB, p.hand, 0.027, 0.018);
  limb(c, p.shF, p.elF, 0.036, 0.027); limb(c, p.elF, p.grip, 0.027, 0.02);
  c.fill();

  // Tunic, flared at the hem
  const L = (q) => add(p.hip, rot(q, p.up));
  const a = p.shB, b = p.shF;
  const waistB = L([-0.068, -0.07]), waistF = L([0.064, -0.07]);
  const hemB = [p.hip[0] - 0.108, -0.35], hemF = [p.hip[0] + 0.104, -0.352];
  c.beginPath();
  c.moveTo(a[0] - 0.02, a[1] - 0.012);
  c.quadraticCurveTo(p.neck[0], p.neck[1] - 0.012, b[0] + 0.016, b[1] - 0.014);
  c.bezierCurveTo(b[0] + 0.02, b[1] + 0.08, waistF[0] + 0.01, waistF[1] - 0.07, waistF[0], waistF[1]);
  c.quadraticCurveTo(waistF[0] + 0.02, waistF[1] + 0.09, hemF[0], hemF[1]);
  c.quadraticCurveTo(p.hip[0], -0.325, hemB[0], hemB[1]);
  c.quadraticCurveTo(waistB[0] - 0.02, waistB[1] + 0.09, waistB[0], waistB[1]);
  c.bezierCurveTo(waistB[0] - 0.01, waistB[1] - 0.07, a[0] - 0.034, a[1] + 0.09, a[0] - 0.02, a[1] - 0.012);
  c.closePath(); c.fill();
}

function hood(c, p) {
  const at = add(p.neck, rot([0.012, -0.092], p.up));
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(-p.theta * 0.42);
  c.beginPath();
  c.moveTo(0.05, -0.04);
  c.bezierCurveTo(0.042, -0.088, 0.0, -0.1, -0.034, -0.088);
  c.bezierCurveTo(-0.078, -0.074, -0.108, -0.05, -0.158, -0.052);
  c.bezierCurveTo(-0.118, -0.022, -0.082, 0.02, -0.066, 0.092);
  c.lineTo(0.042, 0.094);
  c.quadraticCurveTo(0.036, 0.07, 0.05, 0.056);
  c.lineTo(0.053, 0.032); c.lineTo(0.068, 0.012); c.lineTo(0.053, -0.012);
  c.closePath(); c.fill();
  c.restore();
}

function quiver(c) {
  c.save();
  c.translate(-0.02, -0.395);
  c.rotate(-0.72);
  c.beginPath();
  c.moveTo(0.06, -0.026); c.lineTo(-0.2, -0.036); c.lineTo(-0.2, 0.036); c.lineTo(0.06, 0.026);
  c.closePath(); c.fill();
  c.lineWidth = 0.009;
  for (const [o, l] of [[-0.02, 0.09], [0.002, 0.115], [0.022, 0.08]]) {
    c.beginPath(); c.moveTo(-0.2, o); c.lineTo(-0.2 - l, o * 1.5); c.stroke();
    c.beginPath(); c.moveTo(-0.2 - l * 0.35, o * 1.2); c.lineTo(-0.2 - l * 0.6, o * 1.4 - 0.016);
    c.lineTo(-0.2 - l * 1.1, o * 1.5 - 0.014); c.lineTo(-0.2 - l * 1.1, o * 1.5 + 0.014);
    c.lineTo(-0.2 - l * 0.6, o * 1.4 + 0.016); c.closePath(); c.fill();
  }
  c.restore();
}

export function bow(c, p, buzz) {
  const { grip, dir, perp, pull } = p;
  const at = (f, s) => [grip[0] + dir[0] * f + perp[0] * s, grip[1] + dir[1] * f + perp[1] * s];
  const back = 0.115 + pull * 0.085, tall = 0.43 - pull * 0.035;
  const tips = [];
  for (const s of [1, -1]) {
    const tip = at(-back, tall * s);
    tips.push(tip);
    // One limb: a spine that bends back, thinning from the grip to a curled end.
    const spine = [];
    for (let i = 0; i <= 14; i++) {
      const k = i / 14;
      spine.push([0.014 * Math.sin(k * Math.PI) * (1 - pull) - back * Math.pow(k, 2.1), tall * k]);
    }
    spine.push([-back + 0.012, tall + 0.022], [-back + 0.036, tall + 0.034]);
    const n = spine.length - 1, left = [], right = [];
    spine.forEach(([f, u], i) => {
      const q = spine[Math.min(n, i + 1)], o = spine[Math.max(0, i - 1)];
      const tx = q[0] - o[0], ty = q[1] - o[1], m = Math.hypot(tx, ty), w = lerp(0.0145, 0.0055, i / n);
      left.push(at(f + (ty / m) * w, (u - (tx / m) * w) * s)); right.push(at(f - (ty / m) * w, (u + (tx / m) * w) * s));
    });
    c.beginPath(); for (const q of [...left, ...right.reverse()]) c.lineTo(...q); c.closePath(); c.fill();
  }
  c.lineWidth = 0.034; c.beginPath(); c.moveTo(...at(0.002, 0.045)); c.lineTo(...at(0.002, -0.045)); c.stroke();
  return () => {
    c.strokeStyle = 'rgba(255,236,205,0.8)'; c.lineWidth = 0.006; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(...tips[0]);
    const m = buzz ? add(p.rest, mul(dir, buzz)) : p.nock;
    if (buzz) c.quadraticCurveTo(m[0], m[1], ...tips[1]);
    else { c.lineTo(...m); c.lineTo(...tips[1]); }
    c.stroke();
  };
}

function scarf(c, p, t, wind, still) {
  // Streams with the wind, which always blows to the left of the screen.
  const n = 11, seg = 0.047, top = [], low = [];
  let q = add(p.neck, rot([-0.012, -0.012], p.up)), a = Math.PI + 0.12;
  if (p.flip < 0) a = 0.5;
  for (let i = 0; i <= n; i++) {
    const k = i / n;
    const wave = still ? 0.12 : Math.sin(t * 3.4 - i * 0.62) * (0.1 + 0.38 * k) * wind + Math.sin(t * 1.1 - i * 0.3) * 0.12;
    const w = lerp(0.026, 0.034, Math.sin(k * Math.PI)) * (1 - k * 0.25);
    const aa = a + wave * p.flip;
    top.push([q[0] + Math.sin(aa) * w, q[1] - Math.cos(aa) * w]);
    low.push([q[0] - Math.sin(aa) * w, q[1] + Math.cos(aa) * w]);
    q = [q[0] + Math.cos(aa) * seg, q[1] + Math.sin(aa) * seg];
  }
  const line = (pts) => {
    for (let i = 1; i < pts.length - 1; i++) {
      const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
      c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
    }
    c.lineTo(...pts[pts.length - 1]);
  };
  c.beginPath(); c.moveTo(...top[0]); line(top); c.lineTo(...low[n]); line(low.reverse()); c.closePath();
  c.fill();
}

function wrap(c, p) {
  // The scarf where it goes round the neck.
  c.beginPath();
  limb(c, add(p.neck, rot([-0.036, -0.012], p.up)), add(p.neck, rot([0.044, -0.004], p.up)), 0.029, 0.026);
  c.fill();
}

export function drawArcher(ctx, p, { t, still, buzz = 0, loaded = true, rim = 'rgba(255,178,120,0.75)' }) {
  const paint = (color, dx, dy, isRim) => {
    ctx.save();
    ctx.translate(p.x + dx, p.y + dy);
    ctx.scale(p.F * p.flip, p.F);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    if (!isRim) { ctx.fillStyle = SCARF; scarf(ctx, p, t, 1, still); ctx.fillStyle = color; }
    quiver(ctx); body(ctx, p); hood(ctx, p);
    if (!isRim) { ctx.fillStyle = SCARF; wrap(ctx, p); ctx.fillStyle = color; }
    const string = bow(ctx, p, buzz);
    if (!isRim) string();
    ctx.restore();
  };
  paint(rim, 1.1, -0.9, true);
  paint(DARK, 0, 0, false);
  if (loaded) {
    const a = Math.atan2(p.dir[1], p.dir[0] * p.flip);
    drawArrow(ctx, p.tip.x, p.tip.y, a, p.arrowLen, 1);
    // The gripping hand closes over the shaft.
    ctx.fillStyle = DARK; ctx.beginPath(); ctx.arc(p.gripAt.x, p.gripAt.y, p.F * 0.021, 0, TAU); ctx.fill();
  }
}

// x, y is the tip. angle is the way it points.
export function drawArrow(ctx, x, y, angle, len, alpha = 1, color = '#FFEBCB') {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineCap = 'butt';
  ctx.lineWidth = Math.max(1.5, len * 0.022);
  ctx.beginPath(); ctx.moveTo(-len, 0); ctx.lineTo(-len * 0.08, 0); ctx.stroke();
  const h = len * 0.042;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-len * 0.15, -h); ctx.lineTo(-len * 0.115, 0); ctx.lineTo(-len * 0.15, h); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-len * 0.8, 0); ctx.lineTo(-len * 0.87, -h * 1.15); ctx.lineTo(-len * 1.03, -h * 1.15); ctx.lineTo(-len * 0.97, 0);
  ctx.lineTo(-len * 1.03, h * 1.15); ctx.lineTo(-len * 0.87, h * 1.15); ctx.closePath(); ctx.fill();
  ctx.restore();
}
