import { ROUTES, COPY, TUNING } from './config.js';
import { TAU, clamp, lerp, smooth, damp, easeOut, rng, rgba } from './util.js';
import { buildSky, drawSky, buildClouds, drawCloud, glow } from './sky.js';
import { buildGround, drawRidges, drawFront, drawNearGrass } from './ground.js';
import { pose, drawArcher, drawArrow } from './archer.js';
import { BURST, makeBurst, wave, shake, drawBurstBack, drawBurstFront } from './burst.js';

const $ = (s) => document.querySelector(s);
const root = $('#sky'), stage = $('#stage'), aimPad = $('#aim'), intro = $('#intro'), hint = $('#hint');
const nav = $('#constellation'), navTitle = nav.querySelector('h2');
const page = $('#page'), pageTitle = $('#page-title'), back = $('#back'), svh = $('#svh');
const links = Object.fromEntries([...nav.querySelectorAll('a')].map((a) => [a.dataset.route, a]));
const ctx = stage.getContext('2d', { alpha: false });
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const random = Math.random;

let L;                      // layout, rebuilt when the window changes size
const S = {
  mode: 'sky',              // sky | burst | page | back
  t: 0, cam: 0, vel: 0, mx: 0, my: 0, tmx: 0, tmy: 0,
  theta: 0.5, flip: 1, pull: 0, follow: 0, buzz: 0, reload: 0,
  drag: null, flying: [], stuck: [], targets: [], nextStar: 0.9, order: 0,
  misses: 0, shots: 0, touched: false, burst: null, streak: null, nextStreak: 6, dim: 0,
};

/* ---- layout --------------------------------------------------------------- */

function layout() {
  const W = root.clientWidth, H = root.clientHeight, V = Math.min(H, svh.clientHeight || H);
  if (L && L.W === W && L.H === H && L.V === V) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  stage.width = Math.round(W * dpr); stage.height = Math.round(H * dpr);
  const tall = W / V < 0.9;
  const ax = W * (tall ? 0.36 : 0.36);
  const F = clamp(Math.min(V * 0.215, W * 0.36), 96, 215);
  const travel = H * TUNING.travel;
  const ground = buildGround(W, H, V, ax, dpr);
  const ay = ground.height(ax) + 2;
  const reach = clamp(Math.min(W, V) * 0.26, 96, 190);

  // Strong enough to reach the furthest corner a star can show up in.
  const gravity = TUNING.gravity * V;
  const far = Math.max(ax, W - ax) * 0.95, high = ay - F * 0.8 - V * 0.09;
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

  const pad = Math.max(F * 0.95, 118);
  aimPad.style.width = aimPad.style.height = `${pad * 2}px`;
  L = { W, H, V, dpr, tall, ax, ay, F, travel, ground, reach, gravity, speed, nodes, lines, pad, sky: buildSky(W, H, travel), clouds: buildClouds(W, H) };
  aimPad.style.transform = `translate(${ax - pad}px, ${ay - F * 0.5 - pad}px)`;
  S.stuck = S.stuck.filter((a) => a.x < W).map((a) => ({ ...a, y: ground.height(a.x) }));
  S.targets.length = 0; S.flying.length = 0; S.nextStar = Math.min(S.nextStar, S.t + 0.6);
  const r = intro.getBoundingClientRect(), h = intro.querySelector('h1').getBoundingClientRect();
  L.copy = { right: Math.max(h.right, hint.getBoundingClientRect().right) + 70, bottom: r.bottom + 50 };
}

const scrollable = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
const progress = () => clamp(scrollY / scrollable());
const cameraAt = (p) => L.travel * lerp(p, smooth(0, 1, p), 0.55);
const canShoot = () => S.mode === 'sky' && S.cam < L.V * 0.2;

/* ---- stars to shoot ------------------------------------------------------- */

function spawn() {
  const { W, V, ax, ay, F, copy } = L;
  const up = S.targets.map((s) => s.route.id);
  let route;
  do route = ROUTES[S.order++ % ROUTES.length]; while (up.includes(route.id) && up.length < ROUTES.length);
  if (up.includes(route.id)) return;
  const edge = Math.max(58, W * 0.07);
  for (let i = 0; i < 80; i++) {
    const x = lerp(edge, W - edge, random()), y = lerp(V * 0.11, V * (L.tall ? 0.56 : 0.60), random());
    if (x < copy.right && y < copy.bottom) continue;
    if (x < ax && random() < 0.6) continue;
    if (Math.hypot(x - ax, y - (ay - F)) < V * 0.24) continue;
    if (S.targets.some((s) => Math.hypot(s.x - x, s.y - y) < 190)) continue;
    S.targets.push({ route, x, y, born: S.t, life: TUNING.starLife, seed: random() * 9, shy: 0, vx: (random() - 0.5) * 9, vy: (random() - 0.5) * 5 });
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
  const lift = S.cam, fade = 1 - smooth(L.V * 0.12, L.V * 0.45, S.cam);
  if (fade <= 0) return;
  const size = clamp(L.V * 0.021, 14, 21);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.font = `640 ${clamp(L.V * 0.027, 18, 25)}px "Bricolage Grotesque", "Avenir Next", system-ui, sans-serif`;
  for (const s of S.targets) {
    const a = starAlpha(s) * fade, j = s.shy * Math.sin(S.t * 46) * 5;
    drawBright(s.x + j, s.y + lift, s.route, size, a, s.seed);
    ctx.globalAlpha = a; ctx.fillStyle = '#F6EAD6';
    // A soft dark halo keeps the name readable over the bright nebula.
    ctx.shadowColor = 'rgba(6,10,20,0.75)'; ctx.shadowBlur = 12 * L.dpr;
    ctx.fillText(s.route.label, s.x + j, s.y + lift + size * 2.1);
    ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }
}

/* ---- the shot ------------------------------------------------------------- */

const aimed = (over = {}) => pose({ x: L.ax, y: L.ay + S.cam, F: L.F, flip: S.flip, theta: S.theta, pull: S.pull, follow: S.follow,
  breath: calm.matches ? 0 : Math.sin(S.t * 1.7), ...over });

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
  if (!d || !canShoot()) return;
  if (S.pull < 0.14) { if (d.moved || !S.shots) say(COPY.tooShort); return; }
  const p = aimed(), v = launchVelocity(S.pull);
  S.flying.push({ x: p.tip.x, y: p.tip.y - S.cam, ...v, age: 0, trail: [] });
  S.shots++; S.pull = 0; S.follow = 1; S.buzz = 1; S.reload = 0.5;
}

let hintTimer;
function say(text) {
  if (hint.textContent === text) return;
  hint.textContent = text; clearTimeout(hintTimer);
}

function step(a, dt) { a.vy += L.gravity * dt; a.x += a.vx * dt; a.y += a.vy * dt; }

const near = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(px - ax - dx * k, py - ay - dy * k);
};

function fly(dt) {
  const hitR = Math.max(36, L.V * TUNING.hitRadius);
  for (const a of S.flying) {
    a.age += dt;
    for (let left = dt; left > 0 && !a.done; left -= 1 / 120) {
      const x = a.x, y = a.y;
      step(a, Math.min(left, 1 / 120));
      for (const s of S.targets) {
        if (starAlpha(s) < 0.25) continue;
        const d = near(s.x, s.y, x, y, a.x, a.y);
        if (d < hitR) { a.done = true; S.misses = 0; open(s.route, s.x, s.y + S.cam); return; }
        if (d < hitR * 2.4) s.shy = 1;
      }
      if (a.y > L.ground.height(a.x) + 3) {
        a.done = true;
        if (a.x > -20 && a.x < L.W + 20) S.stuck.push({ x: a.x, y: a.y, angle: Math.atan2(a.vy, a.vx), t: S.t });
        if (S.stuck.length > 16) S.stuck.shift();
        missed();
      } else if (a.x < -L.W * 0.5 || a.x > L.W * 1.5) { a.done = true; missed(); }
    }
    a.trail.push([a.x, a.y]); if (a.trail.length > 16) a.trail.shift();
  }
  S.flying = S.flying.filter((a) => !a.done);
}

function missed() {
  S.misses++;
  say(S.misses >= 3 ? COPY.manyMisses : COPY.miss);
  hintTimer = setTimeout(() => say(COPY.hint), S.misses >= 3 ? 9000 : 2600);
}

function drawGuide(p, v, a) {
  // Dots along the first part of the flight. Not all of it, or there is no game.
  const g = { x: p.tip.x, y: p.tip.y, ...v };
  ctx.fillStyle = '#FFEBCB';
  for (let i = 1; i <= 13; i++) {
    for (let k = 0; k < 5; k++) step(g, 0.0085);
    ctx.globalAlpha = a * (1 - i / 14) * 0.95;
    ctx.beginPath(); ctx.arc(g.x, g.y, lerp(3.2, 1.3, i / 13), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/* ---- input ---------------------------------------------------------------- */

root.addEventListener('pointerdown', (e) => {
  if (e.button || !canShoot() || S.drag || e.target.closest('a')) return;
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
root.addEventListener('pointercancel', cancel);
addEventListener('blur', cancel);
addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel(); });

function readDrag(k) {
  const d = S.drag, dx = d.x - d.cx, dy = d.y - d.cy, len = Math.hypot(dx, dy);
  if (len > 6) S.theta = lerp(S.theta, setAim(dx, dy), k);
  S.pull = lerp(S.pull, clamp((len - 6) / L.reach), k);
}

/* ---- pages ---------------------------------------------------------------- */

const routeFromHash = () => ROUTES.find((r) => location.hash === `#/${r.id}`);

function open(route, x, y) {
  if (S.mode !== 'sky') return;
  cancel();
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
  const still = calm.matches;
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

  const live = canShoot();
  root.classList.toggle('can-shoot', live);
  if (!live && S.drag) cancel();

  // Stars come and go. They wait while the visitor is mid-shot.
  for (const s of S.targets) {
    if (S.drag || S.flying.length) { if (S.t - s.born > s.life - 1.2) s.life += dt; }
    if (!still) { s.x += s.vx * dt; s.y += s.vy * dt; }
    s.shy = Math.max(0, s.shy - dt * 2.2);
  }
  S.targets = S.targets.filter((s) => S.t - s.born < s.life);
  if (live && S.targets.length < ROUTES.length && S.t > S.nextStar) { spawn(); S.nextStar = S.t + TUNING.secondStarDelay; }
  if (live && !S.targets.length) S.nextStar = Math.min(S.nextStar, S.t + 1);

  // The bow.
  S.follow = Math.max(0, S.follow - dt * 2.6);
  S.buzz = Math.max(0, S.buzz - dt * 2.4);
  S.reload = Math.max(0, S.reload - dt);
  S.demo = 0;
  if (S.drag) readDrag(1 - Math.exp(-26 * dt));
  else {
    let want = 0;
    const s = S.targets[0];
    if (s && !S.reload) {
      // Between shots he keeps his eye on the oldest star.
      const dx = s.x - L.ax, dy = s.y - (L.ay - L.F * 0.8);
      const to = setAim(dx, dy);
      // Before the first touch he half draws now and then, to show how it works.
      if (!S.touched && !still && S.t > 3.2) {
        const c = (S.t - 3.2) % 4.6;
        S.demo = smooth(0, 1.2, c) * (1 - smooth(2.3, 2.8, c)); want = S.demo * 0.72;
      }
      S.theta = damp(S.theta, clamp(to * (0.72 + 0.28 * S.demo) + S.demo * 0.12, -0.2, 1.4), 3.2, dt);
    }
    S.pull = damp(S.pull, want, 10, dt);
  }
  fly(dt);

  if (!still && !S.streak && S.t > S.nextStreak) {
    S.streak = { x: L.W * lerp(0.2, 0.95, random()), y: L.V * lerp(0.05, 0.35, random()), t: 0 };
    S.nextStreak = S.t + lerp(7, 15, random());
  }
  if (S.streak && (S.streak.t += dt) > 0.8) S.streak = null;
}

function drawConstellation() {
  const p = S.cam / L.travel, dy = (S.cam - L.travel) * 0.8;
  const show = smooth(0.62, 0.8, p);
  if (show <= 0) return;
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
      drawBright(n.x, n.y + dy, ROUTES.find((r) => r.id === n.route), size, show, i * 2);
    } else {
      ctx.globalAlpha = show; const q = 15;
      ctx.drawImage(glow('#CFE6FF'), n.x - q, n.y + dy - q, q * 2, q * 2);
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(n.x, n.y + dy, 2.6, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  });
}

function render() {
  const { W, H, dpr, ground } = L, still = calm.matches, b = S.burst;
  const j = shake(b);
  ctx.setTransform(dpr, 0, 0, dpr, j * Math.sin(S.t * 91) * dpr, j * Math.cos(S.t * 77) * dpr);
  const f = { cam: S.cam, vel: still ? 0 : S.vel, t: S.t, mx: S.mx, my: S.my, still, wave: wave(b) };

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
    for (const a of S.stuck) {
      const age = S.t - a.t, wob = still ? 0 : Math.exp(-age * 5) * Math.sin(age * 52) * 0.13;
      drawArrow(ctx, a.x + Math.cos(a.angle) * L.F * 0.09, a.y + S.cam + Math.sin(a.angle) * L.F * 0.09, a.angle + wob, L.F * 0.5, 0.75, '#D9B48C');
    }
    drawFront(ctx, ground, f);
    const p = aimed();
    const live = canShoot() && !S.reload;
    if (S.drag && live && S.pull > 0.05) drawGuide(p, launchVelocity(S.pull), smooth(0.05, 0.3, S.pull));
    else if (S.demo > 0.05 && live) drawGuide(p, launchVelocity(S.pull), S.demo * 0.7);
    drawArcher(ctx, p, { t: S.t, still, buzz: S.buzz && S.follow ? Math.sin(S.t * 120) * 0.035 * S.buzz : 0, loaded: !S.reload });
    drawHandle(live);
  }

  for (const a of S.flying) {
    const ang = Math.atan2(a.vy, a.vx);
    for (let i = 1; i < a.trail.length; i++) {
      const k = i / a.trail.length;
      ctx.strokeStyle = rgba('#FFD9A0', k * 0.42); ctx.lineWidth = k * 3.4;
      ctx.beginPath(); ctx.moveTo(a.trail[i - 1][0], a.trail[i - 1][1] + S.cam); ctx.lineTo(a.trail[i][0], a.trail[i][1] + S.cam); ctx.stroke();
    }
    drawArrow(ctx, a.x, a.y + S.cam, ang, L.F * 0.5);
  }

  drawCloud(ctx, L.clouds[1], W, H, S.cam, S.mx);
  drawNearGrass(ctx, ground, f);
  if (b) drawBurstFront(ctx, b);
}

// The hand on the string: where the drag began, and where it is now.
function drawHandle(live) {
  let x, y, tx, ty, a;
  if (S.drag && live && S.drag.moved) {
    const d = S.drag, len = Math.hypot(d.cx - d.x, d.cy - d.y) || 1, k = Math.min(1, (L.reach + 6) / len);
    x = d.x; y = d.y; tx = d.x + (d.cx - d.x) * k; ty = d.y + (d.cy - d.y) * k; a = 1;
  } else if (S.demo > 0.02 && live) {
    x = L.ax + L.F * 0.62 * S.flip; y = L.ay + S.cam - L.F * 0.32; const r = L.reach * 0.72 * S.demo;
    tx = x - Math.cos(S.theta) * S.flip * r; ty = y + Math.sin(S.theta) * r; a = smooth(0.02, 0.4, S.demo) * 0.9;
  } else return;
  ctx.globalAlpha = a; ctx.strokeStyle = '#FFEBCB'; ctx.fillStyle = '#FFEBCB'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, 5, 0, TAU); ctx.stroke();
  ctx.setLineDash([2, 6]); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(tx, ty, 9, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
}

function copy(dt) {
  const p = S.cam / L.travel;
  // The headline steps back while the bow is drawn and leaves with the ground.
  S.dim = damp(S.dim, S.drag && S.pull > 0.1 ? 1 : 0, 9, dt);
  const gone = smooth(L.V * 0.16, L.V * 0.5, S.cam);
  const busy = S.burst ? 1 : 0;
  intro.style.opacity = ((1 - gone) * (1 - S.dim * 0.7) * (1 - busy)).toFixed(3);
  intro.style.transform = calm.matches ? '' : `translate3d(0, ${(S.cam * 0.6).toFixed(1)}px, 0)`;
  intro.style.visibility = gone >= 1 ? 'hidden' : '';

  const show = smooth(0.86, 0.97, p) * (1 - busy), dy = (S.cam - L.travel) * 0.8;
  nav.classList.toggle('is-open', p > 0.88 && S.mode === 'sky');
  navTitle.style.opacity = show.toFixed(3);
  for (const n of L.nodes) {
    if (!n.route) continue;
    links[n.route].style.opacity = show.toFixed(3);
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

await Promise.race([document.fonts.load('640 20px "Bricolage Grotesque"'), new Promise((r) => setTimeout(r, 900))]).catch(() => {});
layout();
S.cam = cameraAt(progress());
sync();
if (new URLSearchParams(location.search).has('debug')) window.archer = { S, get L() { return L; }, spawn, open, ROUTES };
requestAnimationFrame(frame);
