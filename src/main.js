import { ROUTES, FORMS, COPY, TUNING, KID } from './config.js';
import { TAU, clamp, lerp, smooth, damp, rgba } from './util.js';
import { buildSky, drawSky, buildClouds, drawCloud, glow } from './sky.js';
import { buildGround, drawRidges, drawFront, drawNearGrass } from './ground.js';
import { pose, drawArcher, drawArrow } from './archer.js';
import { makeKid, stepKid, flap, slash, cutting, kidPose, drawKid } from './kid.js';
import { makeLetters } from './letters.js';
import { BURST, makeBurst, wave, shake, drawBurstBack, drawBurstFront, makePop, drawPop, bit } from './burst.js';

const $ = (s) => document.querySelector(s);
const root = $('#sky'), stage = $('#stage'), aimPad = $('#aim'), intro = $('#intro'), hint = $('#hint');
const nav = $('#constellation'), navTitle = nav.querySelector('h2');
const page = $('#page'), pageTitle = $('#page-title'), back = $('#back'), svh = $('#svh');
const links = Object.fromEntries([...nav.querySelectorAll('a')].map((a) => [a.dataset.route, a]));
const ctx = stage.getContext('2d', { alpha: false });
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const letters = makeLetters(intro, intro.querySelector('h1'), hint);
const random = Math.random;

// Who you are survives a trip to another page.
const memory = {
  get: () => { try { return sessionStorage.getItem('form'); } catch { return null; } },
  set: (v) => { try { sessionStorage.setItem('form', v); } catch { /* private mode */ } },
};

let L;                      // layout, rebuilt when the window changes size
const S = {
  mode: 'sky',              // sky | burst | page | back
  form: memory.get() === 'kid' ? 'kid' : 'archer',
  t: 0, cam: 0, vel: 0, camX: 0, mx: 0, my: 0, tmx: 0, tmy: 0,
  x: 0, y: 0, vy: 0,        // where the feet are, in the world
  kid: makeKid(), morph: null,
  theta: 0.5, flip: 1, pull: 0, follow: 0, buzz: 0, reload: 0, demo: 0,
  drag: null, flying: [], stuck: [], targets: [], nextStar: 0.9, order: 0,
  misses: 0, shots: 0, touched: false, burst: null, streak: null, nextStreak: 6, dim: 0,
  pops: [], sparks: [], jolt: 0,
};
const input = { left: false, right: false, down: false, wheel: 0, wheelFor: 0 };
const isKid = () => S.form === 'kid';
const tallness = () => (isKid() ? L.F * KID.size : L.F);

/* ---- layout --------------------------------------------------------------- */

function layout() {
  const W = root.clientWidth, H = root.clientHeight, V = Math.min(H, svh.clientHeight || H);
  if (L && L.W === W && L.H === H && L.V === V) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr);
  const tall = W / V < 0.9;
  const ax = W * 0.36;
  const F = clamp(Math.min(V * 0.215, W * 0.36), 96, 215);
  const travel = H * TUNING.travel;
  const ground = buildGround(ctx, W, H, V, ax);
  const ay = ground.height(ax) + 2;
  const reach = clamp(Math.min(W, V) * 0.26, 96, 190);

  // Strong enough to reach the furthest corner a star can show up in.
  const gravity = TUNING.gravity * V;
  const far = Math.max(ax, W - ax) * 0.95, high = ay - F * 0.5 - V * 0.09;
  const speed = Math.sqrt(gravity * (high + Math.hypot(far, high)) * 1.22);

  // The constellation is the archer's bow. Unit space, aiming along +x.
  const turn = tall ? -1.02 : -0.42;
  const size = tall ? Math.min(W * 0.44, V * 0.27) : Math.min(W * 0.27, V * 0.36);
  const cx = W * (tall ? 0.46 : 0.56), cy = V * (tall ? 0.40 : 0.48);
  const node = (x, y, route) => ({
    x: cx + (x * Math.cos(turn) - y * Math.sin(turn)) * size,
    y: cy + (x * Math.sin(turn) + y * Math.cos(turn)) * size, route,
  });
  const nodes = [
    node(-0.44, -0.80), node(-0.13, -0.50), node(0.03, -0.04), node(-0.10, 0.44), node(-0.46, 0.76),
    node(-0.82, 0.02, 'me'), node(0.92, -0.03, 'projects'),
  ];
  const lines = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [4, 5], [5, 2], [2, 6]];

  // Keep everybody where they were, measured from the starting knoll.
  const shift = L ? ax - L.ax : ax;
  S.x += shift;
  L = { W, H, V, dpr, tall, ax, F, travel, ground, reach, gravity, speed, nodes, lines, sky: buildSky(W, H, travel), clouds: buildClouds(W, H) };
  S.y = ground.height(S.x) + 2; S.camX = S.x - ax;
  S.stuck = S.stuck.map((a) => ({ ...a, x: a.x + shift, y: ground.height(a.x + shift) }));
  S.targets.length = S.flying.length = S.pops.length = S.sparks.length = 0; S.nextStar = Math.min(S.nextStar, S.t + 0.6);
  measure();
}

// Where the words are, and the space around them that stars keep out of.
function measure() {
  letters.measure();
  const box = letters.bodies.reduce((m, b) => ({ l: Math.min(m.l, b.l), r: Math.max(m.r, b.r), b: Math.max(m.b, b.b) }), { l: 1e9, r: 0, b: 0 });
  L.copy = { left: box.l - 50, right: box.r + 70, bottom: box.b + 50 };
}

const scrollable = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
const progress = () => clamp(scrollY / scrollable());
const cameraAt = (p) => L.travel * lerp(p, smooth(0, 1, p), 0.55);
const live = () => S.mode === 'sky' && !S.morph && S.cam < L.V * 0.2;

/* ---- stars to hit --------------------------------------------------------- */

const labelFont = () => `640 ${clamp(L.V * 0.027, 18, 25)}px "Bricolage Grotesque", "Avenir Next", system-ui, sans-serif`;
function labelWidth(route) { ctx.font = labelFont(); return ctx.measureText(route.label).width; }

function spawn() {
  const { W, V, copy } = L, kid = isKid();
  const other = FORMS.find((f) => f.to !== S.form), kinds = [ROUTES[0], other, ...ROUTES.slice(1)];
  let route;
  for (let i = 0; i < kinds.length && !route; i++) {
    const k = kinds[S.order++ % kinds.length];
    if (!S.targets.some((s) => s.route === k)) route = k;
  }
  if (!route) return;
  const half = labelWidth(route) / 2, edge = Math.max(half + 14, W * 0.06), chest = S.y - tallness() * 0.8, sx0 = S.x - S.camX;
  // Out running, they turn up ahead of you.
  const lead = kid ? clamp(S.kid.vx / (V * KID.run), -1, 1) * W * 0.4 : 0;
  for (let i = 0; i < 120; i++) {
    const sx = lerp(edge, W - edge, random()) + lead, x = sx + S.camX;
    const y = lerp(V * 0.11, V * (L.tall ? 0.56 : 0.60), random());
    if (x + half > copy.left && x - half < copy.right && y < copy.bottom) continue;
    // The very first one goes where he is already looking.
    if (!kid && sx < sx0 && (S.order < 2 || random() < 0.6)) continue;
    if (Math.hypot(sx - sx0, y - chest) < V * (kid ? 0.2 : 0.24)) continue;
    if (S.targets.some((s) => Math.abs(s.y - y) < 96 && Math.abs(s.x - x) < s.half + half + 24)) continue;
    S.targets.push({ route, x, y, half, born: S.t, life: kid ? KID.starLife : TUNING.starLife, seed: random() * 9, shy: 0, vx: (random() - 0.5) * 9, vy: (random() - 0.5) * 5 });
    return;
  }
}

function starAlpha(s) {
  const age = S.t - s.born;
  return Math.min(smooth(0, TUNING.starFade, age), 1 - smooth(s.life - TUNING.starFade, s.life, age));
}

function drawBright(x, y, route, size, a, seed) {
  const beat = calm.matches ? 1 : 1 + 0.10 * Math.sin(S.t * 2.6 + seed) + 0.04 * Math.sin(S.t * 7.1 + seed);
  ctx.save();
  ctx.translate(x, y); ctx.globalAlpha *= a;
  const q = size * 4.6 * beat;
  ctx.drawImage(glow(route.color), -q, -q, q * 2, q * 2);
  ctx.rotate(calm.matches ? 0.12 : Math.sin(S.t * 0.5 + seed) * 0.12);
  const spike = (n, R, r, off, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const k = off + (i * Math.PI) / n, d = i % 2 ? r : R;
      ctx.lineTo(Math.cos(k) * d, Math.sin(k) * d);
    }
    ctx.closePath(); ctx.fill();
  };
  spike(4, size * 1.05 * beat, size * 0.2, Math.PI / 4, route.deep);
  spike(4, size * 1.95 * beat, size * 0.24, 0, route.color);
  spike(4, size * 0.98 * beat, size * 0.17, 0, route.light);
  ctx.beginPath(); ctx.fillStyle = '#FFFFFF'; ctx.arc(0, 0, size * 0.23, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawTargets() {
  const fade = 1 - smooth(L.V * 0.12, L.V * 0.45, S.cam);
  if (fade <= 0) return;
  const size = clamp(L.V * 0.021, 14, 21);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.font = labelFont();
  for (const s of S.targets) {
    const a = starAlpha(s) * fade, x = s.x - S.camX + s.shy * Math.sin(S.t * 46) * 5, y = s.y + S.cam;
    if (x < -200 || x > L.W + 200) continue;
    drawBright(x, y, s.route, size, a, s.seed);
    ctx.globalAlpha = a; ctx.fillStyle = '#F6EAD6';
    // A soft dark halo keeps the name readable over the bright nebula.
    ctx.shadowColor = 'rgba(6,10,20,0.75)'; ctx.shadowBlur = 12 * L.dpr;
    ctx.fillText(s.route.label, x, y + size * 2.1);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

// An arrow or a blade reached a star.
function strike(s) {
  S.misses = 0; S.kid.joy = 1.2;
  if (s.route.to) changeInto(s.route, s.x, s.y);
  else open(s.route, s.x - S.camX, s.y + S.cam);
}

/* ---- changing shape ------------------------------------------------------- */

const COMET = 0.46;         // star to person
const HIDDEN = 0.13;        // nobody there, only the bang

function changeInto(route, x, y) {
  cancel();
  S.morph = { route, t: 0, x, y, done: false };
  S.targets = S.targets.filter((s) => !s.route.to);
  S.flying.length = 0;
  if (!calm.matches) S.pops.push(makePop(route, x, y, L.V * 0.16));
}

function stepMorph(dt) {
  const m = S.morph; if (!m) return;
  m.t += dt;
  if (!m.done && m.t >= (calm.matches ? 0.22 : COMET)) {
    m.done = true;
    const mid = S.y - tallness() * 0.5;
    if (!calm.matches) { S.pops.push(makePop(m.route, S.x, mid, L.V * 0.30, ['#0B131F', '#C9503A'])); S.jolt = 1; letters.hit(S.x, mid, 0, -160); }
    S.form = m.route.to; memory.set(S.form);
    S.kid = makeKid(); S.pull = S.follow = S.reload = 0; S.vy = 0;
    if (isKid()) { S.kid.vy = -KID.jump * 0.85 * L.V; S.kid.joy = 1.6; S.kid.flap = 1; }
    S.nextStar = S.t + 1.4; say(COPY.hint);
  }
  if (m.t > COMET + 0.6) S.morph = null;
}

function drawComet() {
  const m = S.morph;
  if (!m || m.done || calm.matches) return;
  const tx = S.x, ty = S.y - tallness() * 0.5, hx = (m.x + tx) / 2, hy = Math.min(m.y, ty) - L.V * 0.12;
  const at = (k) => { const q = 1 - k; return [q * q * m.x + 2 * q * k * hx + k * k * tx - S.camX, q * q * m.y + 2 * q * k * hy + k * k * ty + S.cam]; };
  const k = Math.pow(clamp(m.t / COMET), 1.7);
  for (let i = 12; i >= 0; i--) {
    const [x, y] = at(Math.max(0, k - i * 0.022));
    ctx.globalAlpha = 1 - i / 13; ctx.fillStyle = i ? m.route.color : '#FFFFFF';
    bit(ctx, x, y, L.V * lerp(0.03, 0.006, i / 12), S.t * 9 + i);
  }
  ctx.globalAlpha = 1;
}

/* ---- the shot ------------------------------------------------------------- */

function aimed() {
  const base = { x: S.x - S.camX, y: S.y + S.cam, F: tallness(), flip: S.flip, theta: S.theta, pull: S.pull };
  return isKid() ? kidPose(base) : pose({ ...base, follow: S.follow, breath: calm.matches ? 0 : Math.sin(S.t * 1.7) });
}

function launchVelocity(pull) {
  const v = L.speed * lerp(0.34, 1, pull);
  return { vx: Math.cos(S.theta) * S.flip * v, vy: -Math.sin(S.theta) * v };
}

function setAim(dx, dy) {
  if (Math.abs(dx) > Math.hypot(dx, dy) * 0.08) S.flip = dx < 0 ? -1 : 1;
  return clamp(Math.atan2(-dy, Math.abs(dx)), -0.3, 1.52);
}

function release() {
  const d = S.drag; S.drag = null;
  root.classList.remove('is-drawing');
  if (!d || !live()) return;
  if (isKid() && !d.moved) { if (d.x !== S.x - S.camX) S.flip = d.x < S.x - S.camX ? -1 : 1; swing(); return; }
  if (S.pull < 0.14 || S.reload) { if (!S.reload && (d.moved || !S.shots)) say(COPY.tooShort); return; }
  const p = aimed(), v = launchVelocity(S.pull);
  S.flying.push({ x: p.tip.x + S.camX, y: p.tip.y - S.cam, ...v, len: p.arrowLen, trail: [], spin: 0, ang: 0, safe: 0, knocks: 0 });
  S.shots++; S.pull = 0; S.follow = 1; S.buzz = 1; S.reload = isKid() ? 0.28 : 0.5;
}

let hintTimer;
const hintLine = hint.firstElementChild;
function say(text) {
  clearTimeout(hintTimer);
  if (hintLine.textContent === text) return;
  hintLine.textContent = text; letters.measure();
}

function step(a, dt) { a.vy += L.gravity * dt; a.x += a.vx * dt; a.y += a.vy * dt; }

const near = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
};
const starSize = () => Math.max(36, L.V * TUNING.hitRadius);
// The headline slides a touch slower than the ground when the page scrolls.
const lift = () => S.cam * 0.4;

function spray(x, y, n, speed, colors, up = 0) {
  if (calm.matches) return;
  for (let i = 0; i < n; i++) {
    const a = random() * TAU, v = speed * lerp(0.3, 1, random());
    S.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, t: 0, life: lerp(0.3, 0.7, random()), s: lerp(2, 6, random()), c: colors[i % colors.length] });
  }
}
const GOLD = ['#FFF3D6', '#FFC45E', '#F6EAD6'], DUST = ['#5B5560', '#8A6F68', '#FFE0B8'];

// Off the letter and tumbling: from here on a.x, a.y is the middle of the arrow.
function ricochet(a, h) {
  const v = Math.hypot(a.vx, a.vy), dirX = a.vx / v, dirY = a.vy / v;
  letters.hit(h.x, h.y, a.vx * 0.95, a.vy * 0.95);
  spray(h.x, h.y - lift(), 12, 300, GOLD, 60);
  if (!a.spin) { a.ang = Math.atan2(a.vy, a.vx); a.x = h.x - dirX * a.len * 0.5 + h.nx * 3; a.y = h.y - lift() - dirY * a.len * 0.5 + h.ny * 3; }
  else { a.x = h.x + h.nx * 3; a.y = h.y - lift() + h.ny * 3; }
  const keep = TUNING.bounce;
  if (h.nx) { a.vx *= -keep; a.vy *= 0.8; } else { a.vy *= -keep; a.vx *= 0.8; }
  a.vx += (random() - 0.5) * 80; a.vy -= 90;
  a.spin = (h.nx ? h.nx : Math.sign(a.vx) || 1) * lerp(9, 17, random());
  a.trail.length = 0;
  // After a few knocks it drops behind the words instead of juggling on top.
  a.safe = ++a.knocks > 3 ? 1e9 : 0.03;
  S.jolt = Math.max(S.jolt, 0.3);
}

function settle(a, y) {
  const s = Math.sin(a.ang), c = Math.cos(a.ang);
  if (a.spin && !a.hopped && a.vy > L.V * 0.35) {
    a.hopped = true; a.y = y - 4; a.vy *= -0.32; a.vx *= 0.55; a.spin *= 0.6; spray(a.x, y, 5, 120, DUST, 60); return;
  }
  a.done = true;
  // Point first, it sticks. Otherwise it lies where it fell.
  if (!a.spin) S.stuck.push({ x: a.x, y: a.y, angle: Math.atan2(a.vy, a.vx), len: a.len, t: S.t });
  else if (s > 0.45) S.stuck.push({ x: a.x + c * a.len * 0.4, y, angle: a.ang, len: a.len, t: S.t });
  else {
    const slope = Math.atan2(L.ground.height(a.x + 20) - L.ground.height(a.x - 20), 40), flip = c < 0;
    S.stuck.push({ x: a.x + (flip ? -1 : 1) * a.len * 0.5, y: y - 3, angle: slope + (flip ? Math.PI : 0), len: a.len, t: -9, flat: true });
  }
  if (S.stuck.length > 24) S.stuck.shift();
  missed(a.knocks > 0);
}

function fly(dt) {
  const hitR = starSize();
  for (const a of S.flying) {
    for (let left = dt; left > 0 && !a.done; left -= 1 / 120) {
      const x = a.x, y = a.y, h = Math.min(left, 1 / 120);
      step(a, h);
      if (a.spin) a.ang += a.spin * h;
      a.safe -= h;
      const wall = a.safe <= 0 && letters.cast(x, y + lift(), a.x, a.y + lift());
      if (wall) ricochet(a, wall);
      for (const s of S.targets) {
        if (starAlpha(s) < 0.25) continue;
        const d = near(s.x, s.y, x, y, a.x, a.y);
        if (d < hitR) { a.done = true; S.flying = S.flying.filter((q) => !q.done); strike(s); return; }
        if (d < hitR * 2.2) s.shy = 1;
      }
      const land = L.ground.height(a.x);
      if (a.y > land + (a.spin ? -2 : 3)) settle(a, land);
      else if (Math.abs(a.x - S.x) > L.W * 3) a.done = true;
    }
    a.trail.push([a.x, a.y]); if (a.trail.length > 16) a.trail.shift();
  }
  S.flying = S.flying.filter((a) => !a.done);
}

function missed(bounced) {
  S.misses++;
  const many = S.misses >= 3 && !isKid();
  say(many ? COPY.manyMisses : bounced ? COPY.bounce : COPY.miss);
  hintTimer = setTimeout(() => say(COPY.hint), many ? 9000 : 2600);
}

function drawGuide(p, v, a) {
  // Dots along the first part of the flight. Not all of it, or there is no game.
  const g = { x: p.tip.x + S.camX, y: p.tip.y - S.cam, ...v };
  ctx.fillStyle = '#FFEBCB';
  for (let i = 1; i <= 13; i++) {
    for (let k = 0; k < 5; k++) {
      const x = g.x, y = g.y; step(g, 0.0085);
      if (letters.cast(x, y + lift(), g.x, g.y + lift())) { ctx.globalAlpha = 1; return; }
    }
    ctx.globalAlpha = a * (1 - i / 14) * 0.95;
    ctx.beginPath(); ctx.arc(g.x - S.camX, g.y + S.cam, lerp(3.2, 1.3, i / 13), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---- the small one -------------------------------------------------------- */

function jump() {
  if (!isKid() || !live()) return;
  const was = S.kid.ground;
  flap(S.kid, L.V); lightUp('flap');
  spray(S.x, S.y, was ? 7 : 5, was ? 150 : 110, was ? DUST : GOLD, was ? 40 : -80);
}

function swing() {
  if (!isKid() || !live() || S.drag) return;
  if (slash(S.kid, L.V)) lightUp('slash');
}

function stepSlash() {
  const k = S.kid; if (!cutting(k)) return;
  const F = tallness(), cx = S.x + S.flip * F * 0.25, cy = S.y - F * 0.6, reach = F * 0.95;
  for (const s of S.targets) {
    if (starAlpha(s) > 0.25 && Math.hypot(s.x - cx, s.y - cy) < reach + starSize() * 0.8) {
      // Freeze with the blade on the star, not halfway round.
      k.slash.at = clamp(Math.atan2(s.y - cy, (s.x - cx) * S.flip), -1.9, 1); k.slash.hit = true;
      strike(s); return;
    }
  }
  if (k.slash.hit) return;
  const y = cy + lift();
  for (const b of letters.bodies) {
    const dx = cx - clamp(cx, b.l, b.r), dy = y - clamp(y, b.t, b.b);
    if (Math.hypot(dx, dy) > reach) continue;
    k.slash.hit = true;
    const hx = clamp(cx, b.l, b.r), hy = clamp(y, b.t, b.b);
    letters.hit(hx, hy, S.flip * 420, k.slash.up ? -260 : 120); spray(hx, hy - lift(), 8, 220, GOLD, 40);
    return;
  }
}

function stepBody(dt, playing) {
  if (!isKid()) {
    const g = L.ground.height(S.x) + 2;
    if (S.y < g) { S.vy += L.gravity * 1.6 * dt; S.y = Math.min(g, S.y + S.vy * dt); if (S.y === g) { spray(S.x, g, 9, 170, DUST, 40); S.jolt = Math.max(S.jolt, 0.3); S.vy = 0; } }
    return;
  }
  const k = S.kid, move = playing ? clamp((input.right ? 1 : 0) - (input.left ? 1 : 0) + input.wheel, -1, 1) : 0;
  const dy = lift(), solids = S.x < L.copy.right + 200 ? letters.bodies.map((b) => ({ l: b.l, r: b.r, t: b.t - dy, b: b.b - dy })) : [];
  stepKid(k, S, { move, aiming: !!S.drag?.moved, dance: playing && input.down }, { V: L.V, F: tallness(), height: L.ground.height, solids }, dt, {
    bump: (s, vx, vy) => letters.hit(clamp(S.x, s.l, s.r), (vy < 0 ? s.b : s.t) + dy, vx * 0.7, clamp(vy, -900, 900) * 0.45),
    dust: (x, y, v) => spray(x, y, 4 + Math.round(v * 7), 90 + v * 110, DUST, 30),
  });
  // Bumping a star only startles it. It takes a blade or an arrow.
  for (const s of S.targets) if (Math.hypot(s.x - S.x, s.y - (S.y - tallness() * 0.5)) < starSize() + tallness() * 0.2) s.shy = 1;
}

/* ---- input ---------------------------------------------------------------- */

root.addEventListener('pointerdown', (e) => {
  if (e.button || !live() || S.drag || e.target.closest('a, button')) return;
  if (e.pointerType !== 'mouse' && e.target !== aimPad) return;
  S.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: e.clientX, cy: e.clientY, moved: false };
  S.touched = true;
  root.setPointerCapture(e.pointerId); root.classList.add('is-drawing');
});
root.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') { S.tmx = (e.clientX / L.W) * 2 - 1; S.tmy = (e.clientY / L.H) * 2 - 1; }
  const d = S.drag;
  if (!d || d.id !== e.pointerId) return;
  d.cx = e.clientX; d.cy = e.clientY;
  if (Math.hypot(d.cx - d.x, d.cy - d.y) > 6) d.moved = true;
});
root.addEventListener('pointerup', (e) => {
  if (!S.drag || S.drag.id !== e.pointerId) return;
  // Take the exact release point, not the smoothed one.
  if (S.drag.moved) readDrag(1);
  release();
});
const cancel = () => { S.drag = null; root.classList.remove('is-drawing'); };
const letGo = () => { cancel(); for (const k of ['left', 'right', 'down']) hold(k, false); };
root.addEventListener('pointercancel', cancel);
addEventListener('blur', letGo);

function readDrag(k) {
  const d = S.drag, dx = d.x - d.cx, dy = d.y - d.cy, len = Math.hypot(dx, dy);
  if (len > 6) S.theta = lerp(S.theta, setAim(dx, dy), k);
  S.pull = lerp(S.pull, clamp((len - 6) / L.reach), k);
}

const caps = [...document.querySelectorAll('[data-key]')];
const show = (key, on) => { for (const c of caps) if (c.dataset.key === key) c.classList.toggle('is-down', on); };
function hold(key, on) { input[key] = on; show(key, on); }
function lightUp(key) { show(key, true); setTimeout(() => show(key, false), 110); }

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowDown: 'down', KeyS: 'down',
  Space: 'flap', ArrowUp: 'flap', KeyW: 'flap', KeyX: 'slash', KeyJ: 'slash', KeyK: 'slash',
};
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancel();
  const key = KEYS[e.code];
  if (!key || !isKid() || S.mode !== 'sky' || S.cam > L.V * 0.2 || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('a, button')) return;
  e.preventDefault();
  if (scrollY > 0) scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' });
  if (e.repeat) return;
  if (key === 'flap') jump(); else if (key === 'slash') swing(); else hold(key, true);
});
addEventListener('keyup', (e) => { const key = KEYS[e.code]; if (key in input) hold(key, false); });

for (const b of $('#pad').children) {
  const key = b.dataset.key;
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (key === 'flap') jump(); else if (key === 'slash') swing(); else hold(key, true); });
  if (key in input) for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, () => hold(key, false));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}

// A sideways swipe on a trackpad walks too.
addEventListener('wheel', (e) => {
  if (!isKid() || !live() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault(); input.wheel = clamp(e.deltaX / 18, -1, 1); input.wheelFor = 0.12;
}, { passive: false });

/* ---- pages ---------------------------------------------------------------- */

const routeFromHash = () => ROUTES.find((r) => location.hash === `#/${r.id}`);

function open(route, x, y) {
  if (S.mode !== 'sky' || S.morph) return;
  letGo();
  S.mode = 'burst'; S.burst = makeBurst(route, x, y, L.W, L.H, calm.matches);
  S.targets = S.targets.filter((s) => s.route !== route);
  root.classList.remove('can-shoot');
}

function showPage(route, landing) {
  S.mode = 'page'; S.route = route;
  page.style.setProperty('--ground', route.color); page.style.setProperty('--page-ink', route.ink);
  pageTitle.textContent = route.label;
  page.hidden = false; page.classList.toggle('is-landing', landing);
  root.inert = true; document.documentElement.style.overflow = 'hidden';
  document.title = route.label;
  pageTitle.focus({ preventScroll: true });
}

function hidePage() {
  const b = S.burst;
  S.mode = 'back';
  S.burst = makeBurst(S.route, b ? b.x : L.W * 0.6, b ? b.y : L.V * 0.35, L.W, L.H, calm.matches);
  S.burst.mode = 'back';
  document.documentElement.style.overflow = ''; root.inert = false;
  render(); page.hidden = true;
  document.title = 'Shoot a star';
  S.nextStar = S.t + 0.9;
  // Give the keyboard somewhere to carry on from.
  (S.cam > L.V ? links[S.route.id] : root).focus({ preventScroll: true });
}

function sync() {
  const route = routeFromHash();
  if (route && S.mode !== 'page') { S.burst = null; showPage(route, false); }
  else if (route && S.route !== route) showPage(route, false);
  else if (!route && S.mode === 'page') hidePage();
}
addEventListener('popstate', sync);
addEventListener('hashchange', sync);

for (const [id, a] of Object.entries(links)) {
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    e.preventDefault();
    const n = L.nodes.find((q) => q.route === id);
    open(ROUTES.find((r) => r.id === id), n.x, n.y);
  });
  // Tabbing to a link brings the constellation into view.
  a.addEventListener('focus', () => { if (S.mode === 'sky' && progress() < 0.95) scrollTo({ top: scrollable(), behavior: calm.matches ? 'auto' : 'smooth' }); });
}
back.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  if (history.state?.fromSky) history.back();
  else { history.replaceState(null, '', location.pathname + location.search); sync(); }
});

/* ---- frame ---------------------------------------------------------------- */

function update(dt) {
  S.t += dt;
  const still = calm.matches, { W, V } = L;
  const goal = cameraAt(progress()), was = S.cam;
  S.cam = still ? goal : damp(S.cam, goal, 11, dt);
  if (Math.abs(S.cam - goal) < 0.05) S.cam = goal;
  S.vel = damp(S.vel, dt ? (S.cam - was) / dt : 0, 14, dt);
  S.mx = still ? 0 : damp(S.mx, S.tmx, 4, dt); S.my = still ? 0 : damp(S.my, S.tmy, 4, dt);

  if (S.mode === 'burst' || S.mode === 'back') {
    const b = S.burst; b.t += dt;
    if (b.mode === 'out' && b.t >= (b.still ? 0.3 : BURST.end)) {
      history.pushState({ fromSky: true }, '', `#/${b.route.id}`);
      showPage(b.route, true);
    } else if (b.mode === 'back' && b.t >= BURST.back) { S.mode = 'sky'; S.burst = null; }
    if (b.mode === 'out' && b.t < BURST.hold) return;      // hit-stop
  }

  stepMorph(dt);
  const on = live();
  root.classList.toggle('can-shoot', on);
  root.classList.toggle('is-kid', isKid() && S.mode === 'sky' && S.cam < V * 0.2);
  if (!on && S.drag) cancel();
  if ((input.wheelFor -= dt) <= 0) input.wheel = 0;

  // Stars come and go. They wait while the visitor is mid-shot.
  for (const s of S.targets) {
    if (S.drag || S.flying.length || S.morph) { if (S.t - s.born > s.life - 1.2) s.life += dt; }
    if (!still) { s.x += s.vx * dt; s.y += s.vy * dt; }
    s.shy = Math.max(0, s.shy - dt * 2.2);
  }
  S.targets = S.targets.filter((s) => S.t - s.born < s.life && Math.abs(s.x - S.camX - W / 2) < W * 1.3);
  const inView = S.targets.filter((s) => s.x > S.camX && s.x < S.camX + W).length;
  if (on && S.targets.length < (L.tall ? 2 : 3) && S.t > S.nextStar) { spawn(); S.nextStar = S.t + TUNING.secondStarDelay; }
  if (on && !inView) S.nextStar = Math.min(S.nextStar, S.t + 0.8);

  // The bow.
  S.follow = Math.max(0, S.follow - dt * 2.6);
  S.buzz = Math.max(0, S.buzz - dt * 2.4);
  S.reload = Math.max(0, S.reload - dt);
  S.demo = 0;
  if (S.drag) readDrag(1 - Math.exp(-26 * dt));
  else {
    let want = 0;
    const s = S.targets[0];
    if (s && !S.reload && !isKid() && !S.morph) {
      // Between shots he keeps his eye on the oldest star.
      const to = setAim(s.x - S.x, s.y - (S.y - L.F * 0.8));
      // Before the first touch he half draws now and then, to show how it works.
      if (!S.touched && !still && S.t > 3.2) {
        const c = (S.t - 3.2) % 4.6;
        S.demo = smooth(0, 1.2, c) * (1 - smooth(2.3, 2.8, c)); want = S.demo * 0.72;
      }
      S.theta = damp(S.theta, clamp(to * (0.72 + 0.28 * S.demo) + S.demo * 0.12, -0.2, 1.4), 3.2, dt);
    }
    S.pull = damp(S.pull, want, 10, dt);
  }

  stepBody(dt, on);
  if (S.mode !== 'burst') {
    // The archer stands at a third. The small one gets room ahead of it.
    const ahead = isKid() && !S.morph ? 0.46 - 0.11 * clamp(S.kid.vx / (V * KID.run), -1, 1) : 0.36;
    S.camX = damp(S.camX, S.x - W * ahead, isKid() ? 3.4 : 2.6, dt);
  }
  if (S.mode === 'sky') { if (isKid() && on) stepSlash(); if (S.mode === 'sky' && !S.morph) fly(dt); }
  letters.step(dt, still);

  S.jolt = still ? 0 : Math.max(0, S.jolt - dt * 2.6);
  for (const p of S.pops) p.t += dt;
  S.pops = S.pops.filter((p) => p.t < p.life);
  for (const p of S.sparks) { p.t += dt; p.vy += 520 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
  S.sparks = S.sparks.filter((p) => p.t < p.life);

  if (!still && !S.streak && S.t > S.nextStreak) {
    S.streak = { x: W * lerp(0.2, 0.95, random()), y: V * lerp(0.05, 0.35, random()), t: 0 };
    S.nextStreak = S.t + lerp(7, 15, random());
  }
  if (S.streak && (S.streak.t += dt) > 0.8) S.streak = null;
}

function drawConstellation() {
  const p = S.cam / L.travel, dy = (S.cam - L.travel) * 0.8;
  const shown = smooth(0.62, 0.8, p);
  if (shown <= 0) return;
  ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(207,230,255,0.62)';
  L.lines.forEach(([a, b], i) => {
    const k = smooth(0, 1, (p - 0.76 - i * 0.02) / 0.09);
    if (k <= 0) return;
    const A = L.nodes[a], B = L.nodes[b], len = Math.hypot(B.x - A.x, B.y - A.y), gap = 13 / len;
    ctx.beginPath();
    ctx.moveTo(lerp(A.x, B.x, gap), lerp(A.y, B.y, gap) + dy);
    ctx.lineTo(lerp(A.x, B.x, lerp(gap, 1 - gap, k)), lerp(A.y, B.y, lerp(gap, 1 - gap, k)) + dy);
    ctx.stroke();
  });
  const size = clamp(L.V * 0.021, 14, 21);
  L.nodes.forEach((n, i) => {
    if (n.route) {
      if (S.burst?.mode === 'out' && S.burst.route.id === n.route && S.burst.t < BURST.hold) return;
      drawBright(n.x, n.y + dy, ROUTES.find((r) => r.id === n.route), size, shown, i * 2);
    } else {
      ctx.globalAlpha = shown; const q = 15;
      ctx.drawImage(glow('#CFE6FF'), n.x - q, n.y + dy - q, q * 2, q * 2);
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(n.x, n.y + dy, 2.6, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  });
}

function drawBody() {
  const still = calm.matches, m = S.morph, p = aimed(), ready = live() && !S.reload;
  if (S.drag?.moved && ready && S.pull > 0.05) drawGuide(p, launchVelocity(S.pull), smooth(0.05, 0.3, S.pull));
  else if (S.demo > 0.05 && ready) drawGuide(p, launchVelocity(S.pull), S.demo * 0.7);
  if (m && !still && m.done && m.t < COMET + HIDDEN) return;
  if (m && still) ctx.globalAlpha = Math.abs(clamp(m.t / 0.44) * 2 - 1);
  const buzz = S.buzz && S.follow ? Math.sin(S.t * 120) * 0.035 * S.buzz : 0;
  if (isKid()) drawKid(ctx, p, S.kid, { t: S.t, still, aiming: !!S.drag?.moved || S.follow > 0.45, loaded: !S.reload, buzz });
  else drawArcher(ctx, p, { t: S.t, still, buzz, loaded: !S.reload });
  ctx.globalAlpha = 1;
  drawHandle(ready);
}

function render() {
  const { W, H, dpr, ground } = L, still = calm.matches, b = S.burst;
  const j = shake(b) + S.jolt * S.jolt * 9;
  ctx.setTransform(dpr, 0, 0, dpr, j * Math.sin(S.t * 91) * dpr, j * Math.cos(S.t * 77) * dpr);
  const f = { cam: S.cam, camX: S.camX, vel: still ? 0 : S.vel, t: S.t, mx: S.mx, my: S.my, still, wave: wave(b) };
  const world = (fn) => { ctx.save(); ctx.translate(-S.camX, S.cam); fn(); ctx.restore(); };

  drawSky(ctx, L.sky, f);
  if (S.streak) {
    const k = S.streak.t / 0.8, len = 150 * Math.sin(k * Math.PI), x = S.streak.x - k * 330, y = S.streak.y + k * 140;
    const g = ctx.createLinearGradient(x, y, x + len * 0.92, y - len * 0.39);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len * 0.92, y - len * 0.39); ctx.stroke();
  }
  drawConstellation();
  drawTargets();
  if (b) drawBurstBack(ctx, b);
  drawRidges(ctx, ground, f);
  drawCloud(ctx, L.clouds[0], W, H, S.cam, S.mx);

  if (S.cam < H) {
    world(() => {
      for (const a of S.stuck) {
        const age = S.t - a.t, wob = still || a.flat ? 0 : Math.exp(-age * 5) * Math.sin(age * 52) * 0.13, deep = a.flat ? 0 : a.len * 0.18;
        if (!a.flat) drawArrow(ctx, a.x + Math.cos(a.angle) * deep, a.y + Math.sin(a.angle) * deep, a.angle + wob, a.len, 0.75, '#D9B48C');
      }
    });
    drawFront(ctx, ground, f);
    world(() => {
      for (const a of S.stuck) if (a.flat) drawArrow(ctx, a.x, a.y, a.angle, a.len, 0.75, '#D9B48C');
      for (const p of S.pops) drawPop(ctx, p);
    });
    drawBody();
  }

  world(() => {
    for (const a of S.flying) {
      for (let i = 1; i < a.trail.length; i++) {
        const k = i / a.trail.length;
        ctx.strokeStyle = rgba('#FFD9A0', k * 0.42); ctx.lineWidth = k * 3.4;
        ctx.beginPath(); ctx.moveTo(...a.trail[i - 1]); ctx.lineTo(...a.trail[i]); ctx.stroke();
      }
      if (a.spin) drawArrow(ctx, a.x + Math.cos(a.ang) * a.len * 0.5, a.y + Math.sin(a.ang) * a.len * 0.5, a.ang, a.len);
      else drawArrow(ctx, a.x, a.y, Math.atan2(a.vy, a.vx), a.len);
    }
    for (const p of S.sparks) { ctx.fillStyle = p.c; bit(ctx, p.x, p.y, p.s * (1 - p.t / p.life), p.t * 6); }
  });
  drawComet();

  drawCloud(ctx, L.clouds[1], W, H, S.cam, S.mx);
  drawNearGrass(ctx, ground, f);
  if (b) drawBurstFront(ctx, b);
}

// The hand on the string: where the drag began, and where it is now.
function drawHandle(ready) {
  let x, y, tx, ty, a;
  if (S.drag && ready && S.drag.moved) {
    const d = S.drag, len = Math.hypot(d.cx - d.x, d.cy - d.y) || 1, k = Math.min(1, (L.reach + 6) / len);
    x = d.x; y = d.y; tx = d.x + (d.cx - d.x) * k; ty = d.y + (d.cy - d.y) * k; a = 1;
  } else if (S.demo > 0.02 && ready) {
    x = S.x - S.camX + L.F * 0.62 * S.flip; y = S.y + S.cam - L.F * 0.32; const r = L.reach * 0.72 * S.demo;
    tx = x - Math.cos(S.theta) * S.flip * r; ty = y + Math.sin(S.theta) * r; a = smooth(0.02, 0.4, S.demo) * 0.9;
  } else return;
  ctx.globalAlpha = a; ctx.strokeStyle = '#FFEBCB'; ctx.fillStyle = '#FFEBCB'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.stroke();
  ctx.setLineDash([2, 6]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(tx, ty, 9, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}

function copy(dt) {
  const p = S.cam / L.travel, { V } = L;
  // The headline steps back while the bow is drawn and leaves with the ground.
  S.dim = damp(S.dim, S.drag?.moved && S.pull > 0.1 ? 1 : 0, 9, dt);
  const gone = smooth(V * 0.16, V * 0.5, S.cam), busy = S.burst ? 1 : 0;
  intro.style.opacity = ((1 - gone) * (1 - S.dim * 0.5) * (1 - busy)).toFixed(3);
  intro.style.transform = `translate3d(${(-S.camX).toFixed(1)}px, ${calm.matches ? 0 : (S.cam * 0.6).toFixed(1)}px, 0)`;
  intro.style.visibility = gone >= 1 || S.camX > L.copy.right + 80 || S.camX < -L.W ? 'hidden' : '';

  const pad = Math.max(tallness() * 0.95, 118);
  aimPad.style.width = aimPad.style.height = `${pad * 2}px`;
  aimPad.style.transform = `translate3d(${(S.x - S.camX - pad).toFixed(1)}px, ${(S.y + S.cam - tallness() * 0.5 - pad).toFixed(1)}px, 0)`;

  const shown = smooth(0.86, 0.97, p) * (1 - busy), dy = (S.cam - L.travel) * 0.8;
  nav.classList.toggle('is-open', p > 0.88 && S.mode === 'sky');
  navTitle.style.opacity = shown.toFixed(3);
  for (const n of L.nodes) {
    if (!n.route) continue;
    links[n.route].style.opacity = shown.toFixed(3);
    links[n.route].style.transform = `translate3d(${n.x.toFixed(1)}px, ${(n.y + dy).toFixed(1)}px, 0)`;
  }
}

let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (S.mode !== 'page') { update(dt); if (S.mode !== 'page') { copy(dt); render(); } }
  requestAnimationFrame(frame);
}

let resizing;
addEventListener('resize', () => { clearTimeout(resizing); resizing = setTimeout(layout, 120); });

// Lay the scene out at once: the pointer may move before the fonts arrive.
layout();
await Promise.race([
  Promise.all(['640 20px', '760 60px'].map((f) => document.fonts.load(`${f} "Bricolage Grotesque"`))),
  new Promise((r) => setTimeout(r, 900)),
]).catch(() => {});
measure();
document.fonts.ready.then(measure);
S.cam = cameraAt(progress());
if (isKid()) S.kid.ground = true;
sync();
if (new URLSearchParams(location.search).has('debug')) window.archer = { S, get L() { return L; }, spawn, open, ROUTES, FORMS, letters, input };
requestAnimationFrame(frame);
