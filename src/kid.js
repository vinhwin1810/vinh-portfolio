// The small one: a cat-eared hood, a red cape, a short sword and a smaller bow.
// Local units: 1 = body height, feet at 0,0, facing right.
import { TAU, lerp, clamp, smooth, damp, easeOut } from './util.js';
import { bow, limb, drawArrow } from './archer.js';
import { glow } from './sky.js';
import { KID } from './config.js';

const BODY = '#0B131F', HOOD = '#111D2C', CAPE = '#D5523C', CAPE_IN = '#9E3528';
const FACE = '#FFE6C8', BLUSH = '#F2967A', STEEL = '#FFF1D8', RIM = 'rgba(255,190,140,0.95)';
const ARROW = 0.56, SLASH = 0.3;
const HAND = [0.14, -0.33];      // what the sword arm turns around

/* ---- moving --------------------------------------------------------------- */

export const makeKid = () => ({
  vx: 0, vy: 0, vz: 0, ground: false, view: 0, turn: 0,       // view: 1 from behind, 0 side on, -1 face on
  phase: 0, speed: 0, flap: 0, squash: 0, sv: 0, tilt: 0,
  slash: null, combo: 0, idle: 0, dance: 0, blink: 2, joy: 0,
});

export function flap(k, V) {
  k.vy = -(k.ground ? KID.jump : KID.flap) * V;
  k.ground = false; k.flap = 1; k.sv = -5; k.idle = 0;
}

export function slash(k, V) {
  if (k.slash && k.slash.t < SLASH * 0.6) return false;
  k.slash = { t: 0, up: k.combo++ % 2 === 1, hit: false }; k.idle = 0;
  // A cut in the air holds you up for a moment.
  if (!k.ground) k.vy = Math.min(k.vy, -0.24 * V);
  return true;
}
// Sharp only in the middle of the swing.
export const cutting = (k) => k.slash && k.slash.t > 0.03 && k.slash.t < SLASH * 0.8;

// at: { x, y, z, flip }. solids: boxes to stand on and bump into. on: what to do about it.
export function stepKid(k, at, input, world, dt, on) {
  const { V, U, F, height, solids } = world, run = KID.run * V, deep = KID.deep * U;
  k.vx = damp(k.vx, input.move * run, k.ground ? 13 : 6, dt);
  k.vz = damp(k.vz, input.depth * deep, k.ground ? 11 : 6, dt);
  if (Math.abs(k.vx) < 2) k.vx = 0;
  if (Math.abs(k.vz) < 2) k.vz = 0;
  if (input.move && !input.aiming) at.flip = Math.sign(input.move);
  k.vy = Math.min(k.vy + KID.gravity * V * dt, KID.fall * V);

  const wasGround = k.ground, foot = height(at.x) + 2;
  at.x += k.vx * dt; at.y += k.vy * dt; at.z += k.vz * dt;
  k.ground = false;

  const half = F * 0.24, tall = F * 0.92;
  for (const s of solids) {
    const l = at.x + half - s.l, r = s.r - (at.x - half), top = at.y - s.t, low = s.b - (at.y - tall);
    if (l <= 0 || r <= 0 || top <= 0 || low <= 0) continue;
    const m = Math.min(l, r, top, low);
    if (k.vy >= 0 && top < Math.max(F * 0.3, k.vy * dt + 6)) {
      at.y = s.t; if (k.vy > V * 0.25) { land(k, k.vy / V); on.bump(s, 0, k.vy); }
      k.vy = 0; k.ground = true;
    } else if (m === low) { at.y = s.b + tall; if (k.vy < 0) on.bump(s, 0, k.vy); k.vy = Math.abs(k.vy) * 0.3; }
    else if (m === l) { at.x -= l; if (k.vx > run * 0.4) on.bump(s, k.vx, 0); k.vx = Math.min(0, k.vx * -0.5); }
    else if (m === r) { at.x += r; if (k.vx < -run * 0.4) on.bump(s, k.vx, 0); k.vx = Math.max(0, k.vx * -0.5); }
  }

  // Land on the hill, and stay on it running down.
  const h = height(at.x) + 2;
  if (at.y >= h || (wasGround && k.vy >= 0 && h - at.y < 16 && Math.abs(foot - at.y) < 24)) {
    if (!wasGround && k.vy > V * 0.2) { land(k, k.vy / V); on.dust(at.x, h, k.vy / V); }
    at.y = h; k.vy = 0; k.ground = true;
  }
  const roof = tall + 10;
  if (at.y < roof) { at.y = roof; k.vy = Math.max(0, k.vy); }

  const side = Math.abs(k.vx) / run;
  k.speed = damp(k.speed, Math.min(1, Math.hypot(side, k.vz / deep)), 14, dt);
  k.phase += ((k.vx * at.flip + Math.abs(k.vz) * 0.7) * dt * TAU) / (F * 1.25);
  // Turning round is a quick flip, like a paper figure.
  const want = input.aiming || k.slash || (k.view > 0 && k.idle > 1.2) ? 0 : Math.abs(input.depth) > Math.abs(input.move) * 1.3 ? Math.sign(input.depth) : input.move ? 0 : k.view;
  if (k.turn || want !== k.view) { k.turn += dt / 0.16; if (k.turn >= 0.5) k.view = want; if (k.turn >= 1) k.turn = 0; }
  k.flap = Math.max(0, k.flap - dt * 3.4);
  k.sv += (-420 * k.squash - 20 * k.sv) * dt; k.squash = clamp(k.squash + k.sv * dt, -0.3, 0.35);
  k.tilt = damp(k.tilt, k.ground ? Math.min(1, side) * 0.1 : clamp(k.vy / V, -0.9, 1) * 0.28, 9, dt);
  if (k.slash && (k.slash.t += dt) > SLASH) k.slash = null;
  k.blink -= dt; if (k.blink < -0.13) k.blink = 1.6 + Math.random() * 3;
  k.joy = Math.max(0, k.joy - dt);
  // Leave it alone and it starts to dance.
  k.idle = input.move || input.depth || input.aiming || !k.ground ? 0 : k.idle + dt;
  k.dance = damp(k.dance, k.ground && (input.dance || k.idle > 4) ? 1 : 0, 8, dt);
}
const land = (k, v) => { k.sv = Math.min(7, 2 + v * 5); };

/* ---- drawing -------------------------------------------------------------- */

export function kidPose({ x, y, F, flip, theta, pull }) {
  const dir = [Math.cos(theta), -Math.sin(theta)], perp = [dir[1], -dir[0]];
  const sh = [0.03, -0.335], grip = [sh[0] + 0.09 + dir[0] * 0.34, sh[1] + 0.02 + dir[1] * 0.4];
  const at = (k) => [grip[0] - dir[0] * k, grip[1] - dir[1] * k];
  const world = (p) => ({ x: x + p[0] * F * flip, y: y + p[1] * F });
  const nock = at(0.08 + 0.24 * pull);
  return {
    x, y, F, flip, theta, pull, dir, perp, sh, grip, nock, rest: at(0.08),
    tip: world([nock[0] + dir[0] * ARROW, nock[1] + dir[1] * ARROW]), gripAt: world(grip), chest: world(sh), arrowLen: ARROW * F,
  };
}

function legs(c, k, sway, view) {
  for (const i of [1, 0]) {
    if (view) {
      // Seen along the way it runs: knees come up, feet stay under it.
      const hip = [(i ? -1 : 1) * 0.075, -0.19], up = k.ground ? Math.max(0, Math.sin(k.phase + i * Math.PI)) * k.speed : (i ? 0.35 : 0.8);
      const fy = -0.028 - up * 0.1 - Math.max(0, i ? -sway : sway) * 0.07 * k.dance, fx = hip[0] * (1 - up * 0.15);
      c.beginPath(); limb(c, hip, [fx, fy], 0.062, 0.047); limb(c, [fx - 0.012, fy + 0.002], [fx + 0.012, fy + 0.002], 0.036, 0.036); c.fill();
      continue;
    }
    const p = k.phase + i * Math.PI, hip = [(i ? -1 : 1) * 0.065, -0.19];
    let fx = hip[0] + Math.sin(p) * 0.15 * k.speed, fy = -0.03 - Math.max(0, Math.cos(p)) * 0.1 * k.speed;
    if (!k.ground) { fx = hip[0] + (i ? -0.05 : 0.055); fy = (i ? -0.035 : -0.085) - k.flap * 0.03; }
    fy -= Math.max(0, i ? -sway : sway) * 0.07 * k.dance;
    c.beginPath(); limb(c, hip, [fx, fy], 0.062, 0.045); limb(c, [fx, fy + 0.002], [fx + 0.055, fy + 0.006], 0.036, 0.026); c.fill();
  }
}

function torso(c) {
  c.beginPath(); c.moveTo(-0.09, -0.43);
  c.bezierCurveTo(-0.15, -0.34, -0.17, -0.24, -0.165, -0.15);
  c.quadraticCurveTo(0, -0.105, 0.165, -0.15);
  c.bezierCurveTo(0.17, -0.24, 0.14, -0.34, 0.09, -0.43); c.closePath(); c.fill();
}

function hood(c) {
  // One outline: nape, back ear, crown, front ear, brow, chin.
  c.beginPath(); c.moveTo(-0.17, -0.42);
  c.bezierCurveTo(-0.31, -0.48, -0.335, -0.66, -0.27, -0.79);
  c.quadraticCurveTo(-0.285, -0.92, -0.265, -1.02);
  c.quadraticCurveTo(-0.16, -0.99, -0.095, -0.915);
  c.quadraticCurveTo(0.02, -0.945, 0.125, -0.912);
  c.quadraticCurveTo(0.2, -0.985, 0.295, -1.005);
  c.quadraticCurveTo(0.315, -0.9, 0.285, -0.78);
  c.bezierCurveTo(0.35, -0.66, 0.325, -0.48, 0.19, -0.42);
  c.quadraticCurveTo(0, -0.375, -0.17, -0.42); c.closePath(); c.fill();
}

function face(c, k, dodge, view) {
  c.fillStyle = CAPE_IN;
  if (view) c.translate(0.052, 0);
  for (const [a, b, d] of [[[-0.243, -0.975], [-0.235, -0.86], [-0.145, -0.915]], [[0.272, -0.962], [0.265, -0.86], [0.17, -0.912]]]) {
    c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...d); c.closePath(); c.fill();
  }
  if (view) c.translate(-0.052, 0);
  c.fillStyle = FACE; c.beginPath(); c.ellipse(0.06, -0.625, 0.225, 0.175, 0, 0, TAU); c.fill();
  // Fringe
  c.fillStyle = '#3A2320'; c.beginPath(); c.moveTo(-0.168, -0.65);
  c.bezierCurveTo(-0.15, -0.82, 0.24, -0.86, 0.286, -0.655);
  c.quadraticCurveTo(0.235, -0.735, 0.165, -0.728); c.quadraticCurveTo(0.13, -0.685, 0.085, -0.732);
  c.quadraticCurveTo(0.03, -0.682, -0.03, -0.728); c.quadraticCurveTo(-0.115, -0.72, -0.168, -0.65); c.closePath(); c.fill();
  c.fillStyle = BLUSH; c.globalAlpha *= 0.75; c.beginPath(); c.ellipse(-0.06, -0.555, 0.036, 0.022, 0, 0, TAU); c.ellipse(0.215, -0.555, 0.032, 0.022, 0, 0, TAU); c.fill(); c.globalAlpha /= 0.75;
  const ex = [0.0, 0.155], happy = k.joy > 0 || k.dance > 0.6;
  c.fillStyle = c.strokeStyle = '#17141A'; c.lineCap = 'round'; c.lineWidth = 0.02;
  for (const x0 of ex) {
    const x = x0 + dodge;
    if (happy) { c.beginPath(); c.arc(x, -0.6, 0.036, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); continue; }
    if (k.blink < 0) { c.beginPath(); c.moveTo(x - 0.03, -0.615); c.lineTo(x + 0.03, -0.615); c.stroke(); continue; }
    c.beginPath(); c.ellipse(x, -0.618, 0.031, 0.05, 0, 0, TAU); c.fill();
    c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(x + 0.01, -0.638, 0.012, 0, TAU); c.fill(); c.fillStyle = '#17141A';
  }
  c.beginPath();
  if (k.slash || k.flap > 0.35 || happy) { c.ellipse(0.08 + dodge, -0.538, 0.024, 0.026, 0, 0, TAU); c.fillStyle = '#8E2F2A'; c.fill(); }
  else { c.lineWidth = 0.013; c.arc(0.08 + dodge, -0.558, 0.022, 0.25, Math.PI - 0.25); c.stroke(); }
}

function cape(c, k, t, still) {
  // Hangs when standing, streams when running, beats like a wing on every flap.
  const beat = Math.sin(clamp(k.flap) * Math.PI);
  let a = lerp(Math.PI * 0.62, Math.PI * 0.97, k.speed);
  if (!k.ground) a = Math.PI * 1.12 + clamp(k.tilt * 0.9, -0.5, 0.5) - beat * 1.25;
  if (!still) a += Math.sin(t * 9) * 0.07 * (0.4 + k.speed);
  const n = 7, len = 0.42 + beat * 0.08, root = [-0.05, -0.42], up = [], low = [];
  for (let i = 0; i <= n; i++) {
    const q = i / n, w = lerp(0.045, 0.155, Math.pow(q, 0.7)), wave = still ? 0 : Math.sin(t * 11 - q * 4) * 0.035 * q;
    const x = root[0] + Math.cos(a) * len * q, y = root[1] + Math.sin(a) * len * q;
    const nx = -Math.sin(a), ny = Math.cos(a);
    up.push([x + nx * (w + wave), y + ny * (w + wave)]); low.push([x - nx * (w - wave), y - ny * (w - wave)]);
  }
  const mid = [root[0] + Math.cos(a) * len * 0.8, root[1] + Math.sin(a) * len * 0.8];
  c.beginPath(); for (const p of [...up, mid, ...low.reverse()]) c.lineTo(...p); c.closePath(); c.fill();
}

// The cape from behind, or peeking out either side from the front.
function mantle(c, k, t, still) {
  const beat = Math.sin(clamp(k.flap) * Math.PI), air = k.ground ? 0 : 1, wave = still ? 0 : Math.sin(t * 9) * 0.012 * (0.5 + k.speed);
  const w = 0.17 + k.speed * 0.035 + air * 0.04 + beat * 0.24, mid = -0.11 - k.speed * 0.05 - air * 0.05, tip = mid - beat * 0.2, n = 6;
  c.beginPath(); c.moveTo(-0.1, -0.44); c.bezierCurveTo(-0.15, -0.4 - beat * 0.02, -w * 0.95, -0.33 - beat * 0.1, -w, tip);
  // The hem: a few folds, and on a wing beat the corners go up first.
  for (let i = 1; i < n; i++) { const q = i / n, out = Math.abs(q * 2 - 1); c.lineTo(lerp(-w, w, q), lerp(mid, tip, out * out) + (i % 2 ? 0 : -0.04) + (still ? 0 : Math.sin(t * 10 + i * 1.4) * 0.012 * (0.4 + k.speed)) + wave); }
  c.lineTo(w, tip); c.bezierCurveTo(w * 0.95, -0.33 - beat * 0.1, 0.15, -0.4 - beat * 0.02, 0.1, -0.44); c.closePath(); c.fill();
}

function sword(c, hand, a, size = 1) {
  c.save(); c.translate(...hand); c.rotate(a); c.scale(size, size);
  c.fillStyle = STEEL; c.beginPath(); c.moveTo(0.06, -0.034); c.lineTo(0.56, -0.03); c.lineTo(0.66, 0.004); c.lineTo(0.56, 0.03); c.lineTo(0.06, 0.034); c.closePath(); c.fill();
  c.fillStyle = '#D9B48C'; c.fillRect(0.06, -0.004, 0.48, 0.008);
  c.fillStyle = '#FFC45E'; c.beginPath(); c.roundRect(0.03, -0.085, 0.045, 0.17, 0.02); c.fill();
  c.fillStyle = CAPE_IN; c.fillRect(-0.075, -0.02, 0.11, 0.04);
  c.restore();
}

// Where the blade points. Once it lands on a star it stays there.
const swing = (s) => {
  if (s.at !== undefined) return s.at;
  const q = easeOut(s.t / (SLASH * 0.75)), a = [-2.75, 0.85];
  return s.up ? lerp(a[1], -1.7, q) : lerp(a[0], a[1], q);
};

// Slim streaks left by the tip. Any wider and it reads as a scythe.
function crescent(c, s) {
  const now = swing(s), back = s.at !== undefined ? now + (s.up ? 2 : -2) : swing({ ...s, t: Math.max(0, s.t - 0.15) });
  const fade = 1 - smooth(SLASH * 0.45, SLASH, s.t);
  if (Math.abs(now - back) < 0.05) return;
  const cx = HAND[0], cy = HAND[1], n = 28;
  for (const [r, w, from, color] of [[1.0, 0.075, 0, '#FFF6E2'], [0.86, 0.035, 0.3, '#FFC45E'], [0.74, 0.022, 0.55, '#FFF6E2']]) {
    c.globalAlpha = 0.92 * fade; c.fillStyle = color; c.beginPath();
    for (let i = 0; i <= n; i++) { const a = lerp(back, now, lerp(from, 1, i / n)); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    for (let i = n; i >= 0; i--) { const q = i / n, a = lerp(back, now, lerp(from, 1, q)), d = r - w * q * Math.sqrt(1 - q * q * 0.75); c.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); }
    c.closePath(); c.fill();
  }
  c.globalAlpha = 1;
}

export function drawKid(ctx, p, k, { t, still, aiming, loaded = true, buzz = 0 }) {
  const view = aiming || k.slash ? 0 : k.view, thin = k.turn ? Math.max(0.12, Math.abs(1 - 2 * k.turn)) : 1;
  const { F } = p, step = Math.sin(k.phase * 2), sway = still ? 0 : Math.sin(t * 7.5);
  const hop = k.dance * Math.abs(sway) * 0.07 + (k.ground ? Math.max(0, -step) * 0.035 * k.speed : 0);
  const breath = still ? 0 : Math.sin(t * 2.4) * 0.008;

  // A little light of its own, so it never gets lost against the night.
  ctx.globalAlpha = 0.34; const q = F * 1.25;
  ctx.drawImage(glow('#FFD9A8'), p.x - q, p.y - F * 0.55 - q, q * 2, q * 2); ctx.globalAlpha = 1;

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(F * p.flip * (1 + k.squash * 0.75) * thin, F * (1 - k.squash));
  ctx.translate(0, -hop); ctx.translate(0, -0.4); ctx.rotate(k.tilt + sway * 0.09 * k.dance); ctx.translate(0, 0.4);
  ctx.lineJoin = 'round';

  const shB = [-0.105, -0.355], shF = [0.105, -0.355];
  const beat = Math.sin(clamp(k.flap) * Math.PI);
  let handB, handF, blade = null;
  if (k.slash) { blade = swing(k.slash); handF = [HAND[0] + Math.cos(blade) * 0.22, HAND[1] + Math.sin(blade) * 0.22]; handB = [-0.21, -0.27]; }
  else if (aiming) { handF = p.grip; handB = p.nock; }
  else if (!k.ground) { handF = [0.22, lerp(-0.42, -0.22, beat)]; handB = [-0.23, lerp(-0.44, -0.22, beat)]; }
  else if (view) { const s = Math.sin(k.phase) * k.speed; handF = [0.175, -0.22 - Math.max(0, -s) * 0.09]; handB = [-0.175, -0.22 - Math.max(0, s) * 0.09]; handF[1] = lerp(handF[1], -0.42 - sway * 0.1, k.dance); handB[1] = lerp(handB[1], -0.42 + sway * 0.1, k.dance); }
  else {
    const s = Math.sin(k.phase) * k.speed;
    handF = [0.15 - s * 0.13, -0.215 - Math.abs(s) * 0.03]; handB = [-0.17 + s * 0.11, -0.215 - Math.abs(s) * 0.03];
    handF = [handF[0] + 0.07 * k.dance, lerp(handF[1], -0.42 - sway * 0.1, k.dance)];
    handB = [handB[0] - 0.07 * k.dance, lerp(handB[1], -0.42 + sway * 0.1, k.dance)];
  }
  const nod = breath + (k.ground ? step * 0.012 * k.speed : 0);
  const shape = (body, top) => {
    ctx.fillStyle = body; legs(ctx, k, sway, view); torso(ctx);
    ctx.beginPath(); limb(ctx, shB, handB, 0.05, 0.036); if (!aiming && !k.slash) limb(ctx, shF, handF, 0.05, 0.036); ctx.fill();
    ctx.save(); ctx.translate(0, nod); ctx.rotate(sway * 0.05 * k.dance); ctx.fillStyle = top; hood(ctx); ctx.restore();
  };

  ctx.fillStyle = view < 0 ? CAPE_IN : CAPE; if (view < 0) mantle(ctx, k, t, still); else if (!view) cape(ctx, k, t, still);
  // The sword rests across the back until it is needed.
  if (!k.slash && view <= 0) sword(ctx, [-0.3, -0.5], 0.93, 0.82);
  const e = 1.3 / F;
  ctx.save(); ctx.translate(e * p.flip, -e * 0.7); shape(RIM, RIM); ctx.restore();
  ctx.save(); ctx.translate(-e, 0); shape(RIM, RIM); ctx.restore();
  shape(BODY, HOOD);
  if (view > 0) {
    // From behind: cape down the back, sword slung over it, the hood on top.
    ctx.fillStyle = CAPE; mantle(ctx, k, t, still);
    ctx.fillStyle = CAPE_IN; ctx.globalAlpha *= 0.55; ctx.beginPath(); ctx.moveTo(-0.012, -0.42); ctx.lineTo(-0.03, -0.17); ctx.lineTo(0.03, -0.17); ctx.lineTo(0.012, -0.42); ctx.closePath(); ctx.fill(); ctx.globalAlpha /= 0.55;
    sword(ctx, [0.17, -0.47], 2.3, 0.72);
    ctx.save(); ctx.translate(0, nod); ctx.rotate(sway * 0.05 * k.dance); ctx.fillStyle = HOOD; hood(ctx);
    ctx.strokeStyle = 'rgba(120,146,170,0.32)'; ctx.lineWidth = 0.013; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0.012, -0.9); ctx.quadraticCurveTo(0.03, -0.68, 0.008, -0.47); ctx.stroke(); ctx.restore();
  } else {
    ctx.save(); ctx.translate(view < 0 ? -0.052 : 0, nod); ctx.rotate(sway * 0.05 * k.dance); face(ctx, k, aiming ? 0.02 : clamp(k.speed * 0.015) * (view ? 0 : 1), view); ctx.restore();
  }
  ctx.fillStyle = CAPE; ctx.beginPath(); limb(ctx, [-0.12, -0.425], [0.13, -0.425], 0.04, 0.036); ctx.fill();

  if (aiming) {
    ctx.save(); ctx.translate(...p.grip); ctx.scale(0.8, 0.8); ctx.fillStyle = ctx.strokeStyle = '#E9B45F';
    const local = (v) => [(v[0] - p.grip[0]) / 0.8, (v[1] - p.grip[1]) / 0.8];
    bow(ctx, { grip: [0, 0], dir: p.dir, perp: p.perp, pull: p.pull * 0.8, rest: local(p.rest), nock: local(p.nock) }, buzz)();
    ctx.restore();
    ctx.fillStyle = BODY; ctx.beginPath(); limb(ctx, shF, handF, 0.05, 0.036); ctx.fill();
  }
  if (k.slash) {
    ctx.fillStyle = BODY; ctx.beginPath(); limb(ctx, shF, handF, 0.05, 0.036); ctx.fill();
    sword(ctx, handF, blade, 1); crescent(ctx, k.slash);
  }
  ctx.restore();
  if (aiming && loaded) drawArrow(ctx, p.tip.x, p.tip.y, Math.atan2(p.dir[1], p.dir[0] * p.flip), p.arrowLen, 1);
}
