// The inside of the workshop: /projects as a room. One long bench, five things
// on it, and the small one walking past. The words are real HTML, hung over
// each thing; everything else is painted here.
import { TAU, clamp, lerp, smooth, damp, rng } from './util.js';
import { PROJECTS, KID, COPY } from './config.js';
import { glow } from './sky.js';
import { stepKid, drawKid, cutting } from './kid.js';
import { drawArrow } from './archer.js';
import { bit } from './burst.js';
import { TOYS, SIZE, DAY, clock, card, type } from './toys.js';

const WALL = '#2B2027', PLANK = '#1E161C', FLOOR = '#1A1319', WOOD = '#5C3C30', WOOD_LIT = '#A06A4A', WOOD_DIM = '#33211F', DARK = '#160F15';
const NIGHT = ['#12283D', '#54505F', '#D98A5E'];
const BENCH = 0.3;                // height of the bench, in q
const photos = {};

export function makeShop(host) {
  const { S, input, el, calm, ctx } = host;
  const shelf = el.querySelector('#shelf'), title = el.querySelector('h1');
  let G = null, things = [], go = null, cam = 0, scrub = null, touch = null;

  /* ---- the words ---------------------------------------------------------- */

  const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  things = PROJECTS.map((p, i) => {
    const links = make('p', { className: 'links' }, ...p.links.map(([text, href]) => { const a = make('a', { href, textContent: text, target: '_blank', rel: 'noopener', className: p.links.length > 1 && text !== 'Code' ? 'main' : '' }); a.setAttribute('aria-label', `${text}: ${p.name}`); return a; }));
    const body = make('div', { className: 'body' }, make('p', { className: 'what', textContent: p.text }), make('p', { className: 'made', textContent: p.made }), links);
    const li = make('li', {}, make('div', { className: 'picture' }), make('h2', { textContent: p.name }), body);
    const pic = li.firstElementChild;
    if (p.photo) pic.append(make('img', { src: p.photo, alt: p.alt, width: 800, height: 500, loading: 'lazy' })); else pic.append(make('canvas', { width: 800, height: 500, ariaHidden: 'true' }));
    shelf.append(li);
    if (p.photo) { photos[p.id] = new Image(); photos[p.id].src = p.photo; }
    const st = { p, i, li, body, x: 0, near: 0, toy: TOYS[p.id], k: TOYS[p.id].make(), pic };
    // Tabbing to a link walks over to it.
    li.addEventListener('focusin', () => { if (S.mode === 'room' && !scrub) { el.scrollTo(0, 0); go = st.x; } });
    return st;
  });
  const at = (id) => things.find((s) => s.p.id === id);

  // Two things have a handle of their own among the words.
  const db = at('mini-db-go'), day = at('ba-son-world');
  if (db) { db.button = make('button', { type: 'button', className: 'try' }); db.li.querySelector('.links').prepend(db.button); db.button.addEventListener('click', () => poke(db)); }
  if (day) {
    day.time = make('output', {}); day.range = make('input', { type: 'range', min: DAY[0], max: DAY[1], step: 5 }); day.range.setAttribute('aria-label', 'Time of day');
    day.li.append(make('div', { className: 'dial' }, day.time, day.range));
    day.range.addEventListener('input', () => { day.k.want = +day.range.value; day.k.held = true; });
    for (const e of ['change', 'pointerup']) day.range.addEventListener(e, () => { day.k.held = false; });
    // After a mouse let go of it, the arrow keys belong to the legs again.
    day.range.addEventListener('pointerup', () => day.range.blur());
  }

  /* ---- where things are --------------------------------------------------- */

  function layout() {
    const { W, H, V } = host.L, old = G, slim = W < 700;
    const floor = V - (slim ? 84 : clamp(V * 0.13, 76, 118)), low = V < 520;
    const q = slim ? Math.min(V * 0.33, W * 0.72) : Math.min(V * 0.36, 380), wide = low ? Math.min(330, W * 0.4) : 0;
    const gap = low ? q * 1.5 + wide + 60 : Math.max(q * 1.92, Math.min(W * 0.44, 660)), door = 0, first = slim ? gap * 0.95 : gap * 0.92;
    things.forEach((s, i) => { s.x = first + i * gap; });
    const last = things.at(-1).x;
    G = { W, H, V, q, floor, bench: floor - q * BENCH, gap, door, first, slim, low, wide, left: -q * 0.1, right: last + q * 1.0, b0: first - q * 0.82, b1: last + q * 0.82, x0: slim ? -W * 0.2 : -Math.max(150, W * 0.13), x1: last + Math.max(q * 1.35, slim ? W * 0.5 : 0), lamp: Math.max(slim ? 58 : 64, floor - q * 1.13 - 250) };
    el.style.setProperty('--card', `${Math.round(low ? wide : slim ? Math.min(W - 40, 400) : clamp(q * 1.26, 340, 400))}px`); el.style.setProperty('--dial', `${Math.round(low ? wide : Math.min(q * 1.2, W - 40))}px`);
    el.classList.toggle('is-low', low);
    if (old && S.out) { S.x = door + (S.x - old.door) * (gap / old.gap); S.y = floor + 2; go = null; cam = aim(); }
  }

  const nearest = () => things.reduce((a, b) => (Math.abs(b.x - S.x) < Math.abs(a.x - S.x) ? b : a));
  // The camera settles on whatever you stand in front of.
  function aim() {
    const s = nearest(), d = S.x - s.x, u = clamp(Math.abs(d) / (G.gap * 0.5)), hold = G.slim ? 1 : 0.55;
    const x = s.x + d * lerp(1, smooth(0.25, 1, u), hold), side = G.low ? G.wide * 0.5 : 0;
    return clamp(x + side - G.W * 0.5, G.x0, Math.max(G.x0, G.x1 - G.W));
  }
  // Somewhere on the glass to somewhere in the room.
  const inRoom = (px, py) => ({ x: px + cam, y: py });
  const over = (s, x, y) => Math.abs(x - s.x) < SIZE.w * G.q && y < G.bench + 6 && y > G.bench - SIZE.h * G.q;
  const local = (s, x, y) => [(x - s.x) / G.q, (y - G.bench) / G.q];

  /* ---- coming in ---------------------------------------------------------- */

  function enter(byDoor) {
    const k = S.kid; go = null; scrub = touch = null;
    S.flying.length = S.sparks.length = S.pops.length = 0; S.flip = 1; S.pull = S.follow = 0;
    Object.assign(k, { vx: 0, vz: 0, view: 0, turn: 0, slash: null, joy: 1.4, idle: 0 });
    // Through the door, or in from the roof if a star brought you.
    if (byDoor) { S.x = G.door + G.q * 0.24; S.y = G.floor + 2; k.vy = 0; k.ground = true; }
    else { S.x = Math.min(G.first - G.gap * 0.42, G.b0 - 34); S.y = Math.max(host.tallness() + 20, G.floor - G.V * 0.62); k.vy = 0; k.ground = false; }
    hole = byDoor ? null : S.x;
    for (const s of things) s.near = 0;
    go = G.first; cam = aim();
  }
  let hole = null;

  /* ---- hands on ----------------------------------------------------------- */

  function poke(s = things.find((t) => t.near > 0.5)) {
    if (!s) return false;
    const { q } = G;
    if (s === db) { const f = host.tallness(); if (s.toy.offer(s.k, local(s, S.x + S.flip * f * 0.3, S.y - f * 0.7)) === null) return false; }
    else s.toy.poke(s.k);
    host.spray(clamp(S.x, s.x - q * 0.4, s.x + q * 0.4), G.bench - q * 0.2, 6, 160, ['#FFF3D6', '#FFC45E'], 60);
    return true;
  }

  // Returns true if it took the pointer. Otherwise the caller draws the bow.
  function down(e, onKid) {
    const p = inRoom(e.clientX, e.clientY);
    if (day && over(day, p.x, p.y) && day.near > 0.5) { scrub = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }; return true; }
    if (e.pointerType !== 'mouse' && !onKid) { touch = { id: e.pointerId, x: e.clientX, y: e.clientY, from: S.x, moved: false }; return true; }
    return false;
  }
  function move(e) {
    if (scrub?.id === e.pointerId) {
      if (Math.abs(e.clientX - scrub.x) > 5) scrub.moved = true;
      if (scrub.moved) { const u = clamp((inRoom(e.clientX, 0).x - day.x) / (G.q * 1.12) + 0.5); day.k.want = lerp(DAY[0], DAY[1], u); day.k.held = true; }
    } else if (touch?.id === e.pointerId) {
      const dx = e.clientX - touch.x; if (Math.abs(dx) > 10) touch.moved = true;
      if (touch.moved) { go = clamp(touch.from - dx * 1.9, G.left + 30, G.right); }
    }
  }
  function up(e) {
    if (scrub?.id === e.pointerId) { const was = scrub; scrub = null; day.k.held = false; if (!was.moved) tap(e.clientX, e.clientY); return true; }
    if (touch?.id === e.pointerId) { const was = touch; touch = null; if (!was.moved) tap(e.clientX, e.clientY); return true; }
    return false;
  }
  function drop() { scrub = touch = null; if (day) day.k.held = false; }
  // A click walks there, or pokes the thing if you already are.
  function tap(px, py) {
    const p = inRoom(px, py), s = things.find((t) => over(t, p.x, p.y));
    if (s && s.near > 0.5) { if (Math.abs(p.x - S.x) > 4) S.flip = p.x < S.x ? -1 : 1; host.slash(); return; }
    if (!s && Math.hypot(p.x - S.x, p.y - S.y + host.tallness() * 0.5) < host.tallness()) { host.slash(); return; }
    go = clamp(s ? s.x : p.x, p.x < G.door + G.q * 0.16 ? G.left - 20 : G.left + 30, G.right);
  }
  const hot = (px, py) => { const p = inRoom(px, py); return day && day.near > 0.5 && over(day, p.x, p.y) ? 'drag' : things.some((s) => over(s, p.x, p.y)) ? 'press' : ''; };

  /* ---- time --------------------------------------------------------------- */

  function step(dt, playing) {
    const k = S.kid, { floor, bench, q, gap } = G, still = calm.matches;
    let want = playing ? clamp((input.right ? 1 : 0) - (input.left ? 1 : 0) + input.wheel + input.sx, -1, 1) : 0;
    if (want || S.drag?.moved) go = null;
    const own = want;
    if (go !== null && playing && k.ground) { const d = go - S.x; if (Math.abs(d) < 5) { S.x = go; k.vx = 0; go = null; } else want = clamp(d / 70, -1, 1) || 0; if (go !== null && Math.abs(want) < 0.16) want = 0.16 * Math.sign(d); }
    // The bench is solid from above only. Down drops you off it.
    const y0 = S.y, on = (x) => x > G.b0 && x < G.b1 && y0 <= bench + 4 && !input.down && !(input.sz < -0.6);
    stepKid(k, S, { move: want, depth: 0, aiming: !!S.drag?.moved }, { V: G.V, U: 1, F: host.tallness(), height: (x) => (on(x) ? bench : floor), solids: [] }, dt, { bump() {}, dust: (x, y, v) => host.spray(x, y, 4 + Math.round(v * 7), 90 + v * 110, ['#6B5560', '#A06A4A', '#FFE0B8'], 30) });
    if (S.x > G.right) { S.x = G.right; k.vx = 0; }
    // The way out is the way in.
    if (playing && S.x < G.door + q * 0.06 && (want < 0 || own < 0)) { S.x = Math.max(S.x, G.left); host.exit(); return; }
    S.x = Math.max(S.x, G.left);

    const s0 = nearest();
    for (const s of things) {
      const d = Math.abs(S.x - s.x) / gap, goal = s === s0 && d < 0.44 ? 1 : 0;
      s.near = still ? goal : damp(s.near, goal, 9, dt); if (Math.abs(s.near - goal) < 0.004) s.near = goal;
      if (Math.abs(s.x - cam - G.W / 2) < G.W / 2 + q) s.toy.step(s.k, dt, { near: s.near, t: S.t, still });
    }
    if (db) { const text = `Drop in ${db.k.next}`; if (db.button.textContent !== text) db.button.textContent = text; }
    if (day) { const m = Math.round(day.k.m / 5) * 5, text = clock(m); if (day.time.textContent !== text) day.time.textContent = text; if (!day.k.held) day.range.value = day.k.want; day.range.setAttribute('aria-valuetext', text); }
    if (cutting(k) && !k.slash.hit) { k.slash.hit = true; poke(); }
    fly(dt);
    cam = still ? aim() : damp(cam, aim(), 5, dt);
  }

  // Arrows in here carry whatever number the cabinet wants next.
  function fly(dt) {
    for (const a of S.flying) {
      a.key ??= db?.k.next; a.from ??= a.x;
      for (let left = dt; left > 0 && !a.done; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120); a.vy += host.L.gravity * h; a.x += a.vx * h; a.y += a.vy * h;
        const s = things.find((t) => over(t, a.x, a.y));
        // Shot from right in front of it, it has to come back down first.
        if (s && (a.vy > 0 || !over(s, a.from, G.bench - 10))) {
          a.done = true; host.spray(a.x, a.y, 12, 260, ['#FFF3D6', '#FFC45E', '#F6EAD6'], 60); S.jolt = Math.max(S.jolt, 0.35);
          if (s === db) s.toy.offer(s.k, local(s, a.x, a.y)); else s.toy.poke(s.k);
        } else if (a.y > G.floor + 6) { a.done = true; stick(a, G.floor + 6); }
        else if (a.x < G.x0 + 14 || a.x > G.x1 - 14) { a.done = true; stick(a); }
      }
      a.trail.push([a.x, a.y]); if (a.trail.length > 16) a.trail.shift();
    }
    S.flying = S.flying.filter((a) => !a.done);
    for (const a of stuck) a.t += dt;
  }
  let stuck = [];
  function stick(a, y = a.y) { stuck.push({ x: a.x, y, angle: Math.atan2(a.vy, a.vx), len: a.len, t: 0, key: a.key }); if (stuck.length > 12) stuck.shift(); }

  /* ---- paint -------------------------------------------------------------- */

  function starShape(x, y, r, n = 11) { ctx.beginPath(); const s = rng(5); for (let i = 0; i < n * 2; i++) { const d = i % 2 ? r * 0.6 : r * lerp(0.85, 1.15, s()), a = (i / (n * 2)) * TAU; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } ctx.closePath(); }
  function outside(x, y, w, h, seed) {
    // What is out there: the same night, with its hills.
    const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, NIGHT[0]); g.addColorStop(0.62, NIGHT[1]); g.addColorStop(1, NIGHT[2]); ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    const r = rng(seed); ctx.fillStyle = '#FFFFFF'; for (let i = 0; i < 26; i++) { const sx = r(), sy = r() * 0.6, z = r(); ctx.globalAlpha = 0.35 + 0.65 * (calm.matches ? 0.8 : Math.abs(Math.sin(S.t * lerp(0.4, 1.4, z) + i))); ctx.fillRect(x + sx * w, y + sy * h, 1 + z * 1.6, 1 + z * 1.6); } ctx.globalAlpha = 1;
    const slide = cam * 0.12; for (const [c, b, a, f] of [['#5B4550', 0.72, 0.09, 0.012], ['#1E2735', 0.85, 0.05, 0.03]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x, y + h); for (let i = 0; i <= 24; i++) { const px = (i / 24) * w; ctx.lineTo(x + px, y + h * (b - a * Math.sin((px + slide + seed * 90) * f) - a * 0.6 * Math.sin((px + slide) * f * 2.3))); } ctx.lineTo(x + w, y + h); ctx.fill(); }
  }

  function wall() {
    const { W, H, V, floor, q, gap } = G, back = cam * 0.92, X = (x) => x - back;   // the wall stands a little further off
    ctx.fillStyle = WALL; ctx.fillRect(-20, -20, W + 40, floor + 20);
    ctx.fillStyle = PLANK; const pw = q * 0.36; for (let i = Math.floor(back / pw); i * pw < back + W + pw; i++) { ctx.fillRect(X(i * pw), 0, 2, floor); const n = ((i * 7919) % 13 + 13) % 13; ctx.fillRect(X(i * pw), floor * (0.18 + n * 0.055), pw, 1.5); }
    for (const s of things) { const x = s.x - cam; if (x < -q * 2 || x > W + q * 2) continue; const r = q * 1.45; ctx.globalAlpha = lerp(0.3, 0.52, s.near); ctx.drawImage(glow('#E8935A'), x - r, floor - q * 0.85 - r, r * 2, r * 2); } ctx.globalAlpha = 1;
    // Between the things: a window, two photographs, the tools. On a low screen the words go there.
    if (G.low) return;
    const mid = floor - q * 0.92;
    things.forEach((s, i) => {
      const x = s.x + gap / 2 - cam, w = Math.min(q * 0.56, gap - q * 1.46);
      if (x < -q || x > W + q || w < 60) return;
      const own = i === 0 ? things[0] : i === 1 ? day : null, pic = own && photos[own.p.id];
      if (pic?.complete && pic.naturalWidth) frame(x, mid, w, w * 0.625, pic, i); else if (i === 2) tools(x, mid, w); else if (i === 3) pane(x, mid, w * 0.92, w * 1.05, 4); else if (i === 4) shelves(x, mid, w);
    });
  }
  function frame(x, y, w, h, pic, i) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(i ? 0.022 : -0.028); ctx.strokeStyle = '#120C11'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-w * 0.3, -h / 2 - 6); ctx.lineTo(0, -h / 2 - 26); ctx.lineTo(w * 0.3, -h / 2 - 6); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(-w / 2 - 4, -h / 2 + 3, w + 18, h + 14); ctx.fillStyle = WOOD_LIT; ctx.fillRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16); ctx.fillStyle = '#F8ECD6'; ctx.fillRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8); ctx.drawImage(pic, -w / 2, -h / 2, w, h); ctx.restore();
  }
  function pane(x, y, w, h, seed) {
    ctx.fillStyle = WOOD_LIT; ctx.fillRect(x - w / 2 - 8, y - h / 2 - 8, w + 16, h + 16); ctx.save(); ctx.beginPath(); ctx.rect(x - w / 2, y - h / 2, w, h); ctx.clip(); outside(x - w / 2, y - h / 2, w, h, seed); ctx.restore();
    ctx.fillStyle = WOOD; ctx.fillRect(x - 3, y - h / 2, 6, h); ctx.fillRect(x - w / 2, y - 3, w, 6); ctx.fillStyle = WOOD_LIT; ctx.fillRect(x - w / 2 - 16, y + h / 2 + 6, w + 32, 7);
  }
  function tools(x, y, w) {
    const u = w / 100, c = ctx; c.save(); c.translate(x, y); c.scale(u, u); c.fillStyle = WOOD_DIM; c.fillRect(-50, -46, 100, 96); c.strokeStyle = WOOD; c.lineWidth = 2; c.strokeRect(-50, -46, 100, 96);
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = WOOD_LIT; c.lineWidth = 5; c.beginPath(); c.moveTo(-32, -18); c.lineTo(-32, 30); c.stroke(); c.fillStyle = '#A9A3A8'; c.beginPath(); c.roundRect(-45, -32, 27, 14, 3); c.fill();         // hammer
    c.strokeStyle = '#A9A3A8'; c.lineWidth = 6; c.beginPath(); c.moveTo(-5, -20); c.lineTo(-5, 26); c.stroke(); c.lineWidth = 5; c.beginPath(); c.arc(-5, -28, 8, 0.9, Math.PI * 2 + 0.6 - Math.PI / 6); c.stroke();             // spanner
    c.fillStyle = '#A9A3A8'; c.beginPath(); c.moveTo(14, -30); c.lineTo(42, 18); c.lineTo(34, 24); c.lineTo(12, -24); c.closePath(); c.fill(); c.fillStyle = WOOD_LIT; c.beginPath(); c.roundRect(29, 16, 15, 20, 4); c.fill();       // saw
    c.fillStyle = '#E3A955'; for (const px of [-32, -5, 20]) { c.beginPath(); c.arc(px, -39, 2.2, 0, TAU); c.fill(); } c.restore();
  }
  function shelves(x, y, w) {
    const r = rng(41), cols = ['#C9503A', '#E3A955', '#4F8F8A', '#F0DCB8', '#7A4A5C', '#5B7A9A'];
    for (const row of [-0.42, 0.12]) { const b = y + row * w + w * 0.2; let px = x - w * 0.46; while (px < x + w * 0.38) { const bw = w * lerp(0.05, 0.1, r()), bh = w * lerp(0.24, 0.36, r()); ctx.fillStyle = cols[Math.floor(r() * 6)]; if (r() < 0.86) ctx.fillRect(px, b - bh, bw - 2, bh); px += bw; } ctx.fillStyle = WOOD_LIT; ctx.fillRect(x - w * 0.52, b, w * 1.04, 6); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - w * 0.5, b + 6, w, 5); }
  }

  function doorway() {
    const { q, floor, door } = G, x = door - cam, w = q * 0.17, h = q * 0.66; if (x < -q) return;
    const arch = (a, b) => { ctx.beginPath(); ctx.moveTo(x - a, floor); ctx.lineTo(x - a, floor - b + a); ctx.arc(x, floor - b + a, a, Math.PI, 0); ctx.lineTo(x + a, floor); ctx.closePath(); };
    ctx.fillStyle = '#EE7F3B'; arch(w + 9, h + 9); ctx.fill(); ctx.save(); arch(w, h); ctx.clip(); outside(x - w, floor - h, w * 2, h, 9);
    ctx.fillStyle = '#5B4A50'; ctx.beginPath(); ctx.moveTo(x - w * 0.9, floor); ctx.quadraticCurveTo(x + w * 0.1, floor - h * 0.1, x + w * 0.25, floor - h * 0.17); ctx.lineTo(x + w * 0.36, floor - h * 0.17); ctx.quadraticCurveTo(x + w * 0.5, floor - h * 0.08, x + w * 0.7, floor); ctx.fill(); ctx.restore();
    type(ctx, 'outside', x, floor - h - 30, 19, '#F6EAD6', { weight: 620 });
  }

  function bench() {
    const { q, floor, bench: top, b0, b1, W } = G, l = b0 - cam, r = b1 - cam; if (r < 0 || l > W) return;
    ctx.fillStyle = DARK; ctx.fillRect(l + 10, top, r - l - 20, floor - top);
    // Drawers and gaps under it, a leg at every joint.
    const cw = q * 0.41; for (let i = 0, x = l + 10; x < r - 20; i++, x += cw) { if (x > W || x < -cw) continue; if ((i * 5) % 3) { ctx.fillStyle = WOOD_DIM; ctx.fillRect(x + 6, top + q * 0.07, cw - 12, q * 0.09); ctx.fillStyle = '#E3A955'; ctx.fillRect(x + cw / 2 - 9, top + q * 0.108, 18, 4); } ctx.fillStyle = WOOD_DIM; ctx.fillRect(x - 5, top, 10, floor - top); }
    ctx.fillStyle = WOOD; ctx.fillRect(l, top, r - l, q * 0.05); ctx.fillStyle = WOOD_LIT; ctx.fillRect(l, top, r - l, 4);
    for (const s of things) { const x = s.x - cam; ctx.globalAlpha = lerp(0.35, 0.7, s.near); ctx.drawImage(glow('#FFC98A'), x - q * 0.7, top - q * 0.07, q * 1.4, q * 0.14); } ctx.globalAlpha = 1;
    if (!G.low) things.slice(0, -1).forEach((s, i) => clutter(s.x + G.gap / 2 - cam, top, q, i));
  }
  function clutter(x, y, q, i) {
    if (x < -q || x > G.W + q) return; const c = ctx, u = q / 100; c.save(); c.translate(x, y); c.scale(u, u); c.lineCap = 'round';
    if (i === 0) { c.fillStyle = '#4F8F8A'; c.beginPath(); c.roundRect(-9, -13, 14, 13, 2); c.fill(); for (const [a, col] of [[-6, '#F0DCB8'], [-2, '#C9503A'], [2, '#E3A955']]) { c.strokeStyle = WOOD_LIT; c.lineWidth = 1.6; c.beginPath(); c.moveTo(a, -12); c.lineTo(a * 1.8, -24); c.stroke(); c.fillStyle = col; c.beginPath(); c.ellipse(a * 1.9, -26, 1.8, 3.4, a * 0.05, 0, TAU); c.fill(); } }
    else if (i === 1) { c.fillStyle = '#7A4A5C'; c.fillRect(-15, -5, 27, 5); c.fillStyle = '#E3A955'; c.fillRect(-12, -9.5, 23, 4.5); c.fillStyle = '#5B7A9A'; c.fillRect(-14, -14, 25, 4.5); }
    else if (i === 2) { c.fillStyle = '#C9503A'; c.beginPath(); c.moveTo(-8, 0); c.lineTo(-10, -11); c.lineTo(8, -11); c.lineTo(6, 0); c.fill(); c.strokeStyle = '#5E7B45'; c.lineWidth = 2; for (const a of [-1, -0.4, 0.2, 0.8]) { c.beginPath(); c.moveTo(-1, -11); c.quadraticCurveTo(a * 8, -22, a * 15, -24 - (1 - Math.abs(a)) * 8); c.stroke(); } }
    else { c.fillStyle = '#E3A955'; c.beginPath(); c.moveTo(-8, 0); c.lineTo(-5, -11); c.lineTo(3, -11); c.lineTo(6, 0); c.fill(); c.fillRect(-3, -14, 4, 4); c.strokeStyle = '#E3A955'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(3, -9); c.lineTo(15, -15); c.stroke(); }
    c.restore();
  }

  function lamps() {
    const { W, q, lamp, floor } = G;
    for (const s of things) {
      const x = s.x - cam + (calm.matches ? 0 : Math.sin(S.t * 0.7 + s.i * 2) * 3); if (x < -q || x > W + q) continue;
      const g = ctx.createLinearGradient(0, lamp, 0, floor); g.addColorStop(0, `rgba(255,214,150,${lerp(0.12, 0.26, s.near)})`); g.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 20, lamp + 12); ctx.lineTo(x + 20, lamp + 12); ctx.lineTo(s.x - cam + q * 0.85, floor); ctx.lineTo(s.x - cam - q * 0.85, floor); ctx.fill();
      ctx.strokeStyle = '#120C11'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x - cam, -10); ctx.lineTo(x, lamp - 12); ctx.stroke();
      ctx.globalAlpha = lerp(0.55, 0.95, s.near); ctx.drawImage(glow('#FFD9A0'), x - 62, lamp - 50, 124, 124); ctx.globalAlpha = 1;
      ctx.fillStyle = '#C9503A'; ctx.beginPath(); ctx.moveTo(x - 25, lamp + 12); ctx.quadraticCurveTo(x - 20, lamp - 12, x, lamp - 14); ctx.quadraticCurveTo(x + 20, lamp - 12, x + 25, lamp + 12); ctx.fill(); ctx.fillStyle = '#FFF3D6'; ctx.beginPath(); ctx.ellipse(x, lamp + 12, 15, 5, 0, 0, TAU); ctx.fill();
    }
  }

  function ground() {
    const { W, H, floor, q } = G; ctx.fillStyle = FLOOR; ctx.fillRect(-20, floor, W + 40, H - floor + 40);
    ctx.fillStyle = WOOD_DIM; ctx.fillRect(-20, floor - 5, W + 40, 5);
    // Boards running away from you.
    ctx.strokeStyle = '#0F0A0E'; ctx.lineWidth = 2; const bw = q * 0.42; ctx.beginPath(); for (let i = Math.floor((cam - W) / bw); i * bw < cam + W * 2; i++) { const x = i * bw - cam; ctx.moveTo(x, floor); ctx.lineTo(W / 2 + (x - W / 2) * 1.5, floor + 130); } ctx.stroke();
    for (const s of things) { const x = s.x - cam; ctx.globalAlpha = lerp(0.2, 0.4, s.near); ctx.drawImage(glow('#E8935A'), x - q * 0.8, floor - q * 0.05, q * 1.6, q * 0.24); } ctx.globalAlpha = 1;
  }

  function render(drawGuide) {
    const { W, q } = G, still = calm.matches, F = host.tallness();
    wall();
    if (hole !== null) { const x = hole - cam, r = q * 0.2, y = (G.slim ? 96 : 60) + r * 0.4; ctx.fillStyle = PLANK; starShape(x, y, r * 1.18); ctx.fill(); ctx.save(); starShape(x, y, r); ctx.clip(); outside(x - r * 1.2, y - r * 1.2, r * 2.4, r * 4, 3); ctx.restore(); }
    ground(); doorway(); lamps(); bench();
    for (const s of things) { const x = s.x - cam; if (x < -q || x > W + q) continue; ctx.save(); ctx.translate(x, G.bench); ctx.scale(q, q); s.toy.draw(ctx, s.k, { near: s.near, t: S.t, still }); ctx.restore(); }

    ctx.save(); ctx.translate(-cam, 0);
    for (const a of stuck) { const wob = still ? 0 : Math.exp(-a.t * 5) * Math.sin(a.t * 52) * 0.13; drawArrow(ctx, a.x, a.y, a.angle + wob, a.len, 0.8, '#D9B48C'); }
    const under = S.y <= G.bench + 6 ? G.bench : G.floor, high = clamp((under - S.y) / (G.V * 0.5)), r = F * lerp(0.62, 0.36, high);
    ctx.globalAlpha = lerp(0.6, 0.35, high); ctx.drawImage(glow('#FFD9A8'), S.x - r, under - r * 0.2, r * 2, r * 0.5); ctx.globalAlpha = 1;
    const p = host.aimed(), aiming = !!S.drag?.moved || S.follow > 0.45;
    drawKid(ctx, p, S.kid, { t: S.t, still, aiming, loaded: !S.reload, buzz: 0 });
    drawGuide(p);
    for (const a of S.flying) {
      for (let i = 1; i < a.trail.length; i++) { const v = i / a.trail.length; ctx.strokeStyle = `rgba(255,217,160,${v * 0.42})`; ctx.lineWidth = v * 3.4; ctx.beginPath(); ctx.moveTo(...a.trail[i - 1]); ctx.lineTo(...a.trail[i]); ctx.stroke(); }
      const ang = Math.atan2(a.vy, a.vx); drawArrow(ctx, a.x, a.y, ang, a.len); if (a.key) tag(a.x - Math.cos(ang) * a.len * 0.5, a.y - Math.sin(ang) * a.len * 0.5, a.key);
    }
    for (const s of S.sparks) { ctx.fillStyle = s.c; bit(ctx, s.x, s.y, s.s * (1 - s.t / s.life), s.t * 6); }
    ctx.restore();
  }
  function tag(x, y, key) { ctx.strokeStyle = '#F8ECD6'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 9); ctx.stroke(); ctx.save(); ctx.translate(x, y + 17); const s = Math.max(210, G.q * 0.8); ctx.scale(s, s); card(ctx, key, 0, 0, 0); ctx.restore(); }

  // Hang the words over the things.
  function copy() {
    for (const s of things) {
      const y = G.low ? G.bench + 4 : G.bench - G.q * 0.8 - 12, x = s.x - cam + (G.low ? G.q * 0.66 + G.wide * 0.5 : 0);
      s.li.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -100%)`;
      s.li.style.setProperty('--near', s.near.toFixed(3)); s.li.classList.toggle('is-near', s.near > 0.5);
    }
  }

  /* ---- as a list ---------------------------------------------------------- */

  function list() {
    for (const s of things) {
      s.li.style.cssText = ''; s.li.classList.remove('is-near');
      const cv = s.pic.querySelector('canvas'); if (!cv) continue;
      // No photograph of this one: the thing itself will do.
      const c = cv.getContext('2d'), k = s.toy.make(true); for (let i = 0; i < 60 * 3.1; i++) s.toy.step(k, 1 / 60, { near: 1, t: i / 60 });
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = WALL; c.fillRect(0, 0, 800, 500); c.globalAlpha = 0.6; c.drawImage(glow('#E8935A'), -60, -200, 920, 920); c.globalAlpha = 1; c.fillStyle = WOOD; c.fillRect(0, 452, 800, 48); c.fillStyle = WOOD_LIT; c.fillRect(0, 452, 800, 5);
      c.translate(400, 453); c.scale(520, 520); s.toy.draw(c, k, { near: 1, t: 3, still: false }); c.setTransform(1, 0, 0, 1, 0, 0);
    }
  }

  return {
    layout, enter, step, render, copy, list, down, move, up, drop, tap, hot, title, things,
    get G() { return G; }, get cam() { return cam; }, set go(x) { go = x; }, get go() { return go; },
    // The middle of the door on the glass, for the burst that opens and shuts the room.
    mouth: () => ({ x: S.x - cam, y: S.y - host.tallness() * 0.5 }),
  };
}
