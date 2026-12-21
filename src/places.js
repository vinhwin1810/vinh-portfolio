// The stops along the trail. Units: 1 = one stride of land (U), foot of the
// front wall at 0,0. Each one belongs to a route and is lit in its colour.
import { TAU, lerp, smooth } from './util.js';
import { glow } from './sky.js';

export const DOOR = 0.062;       // half the width of a doorway you can walk through
export const WALL = { projects: 0.19, me: 0.16 };   // half the width of the building
export const TOP = { projects: 0.36, me: 0.33 };    // how tall it is

function doorway(ctx, route, warm, h) {
  const w = DOOR;
  ctx.fillStyle = route.deep; ctx.beginPath(); ctx.moveTo(-w - 0.012, 0); ctx.lineTo(-w - 0.012, -h + w); ctx.arc(0, -h + w, w + 0.012, Math.PI, 0); ctx.lineTo(w + 0.012, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = route.color; ctx.beginPath(); ctx.moveTo(-w, 0); ctx.lineTo(-w, -h + w); ctx.arc(0, -h + w, w, Math.PI, 0); ctx.lineTo(w, 0); ctx.closePath(); ctx.fill();
  const g = lerp(0.55, 0.95, warm);
  ctx.fillStyle = route.light; ctx.globalAlpha *= g; ctx.beginPath(); ctx.moveTo(-w * 0.62, 0); ctx.lineTo(-w * 0.62, -h + w * 1.15); ctx.arc(0, -h + w * 1.15, w * 0.62, Math.PI, 0); ctx.lineTo(w * 0.62, 0); ctx.closePath(); ctx.fill(); ctx.globalAlpha /= g;
}

function spill(ctx, route, warm) {
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * lerp(0.5, 0.85, warm); ctx.drawImage(glow(route.color), -0.34, -0.42, 0.68, 0.68);
  ctx.globalAlpha = a * lerp(0.45, 0.8, warm); ctx.drawImage(glow(route.color), -0.26, -0.035, 0.52, 0.13);
  ctx.globalAlpha = a;
}

// A workshop: crooked roof, chimney going, tools by the door.
function workshop(ctx, route, { wall, edge, t, warm }) {
  const a = ctx.globalAlpha;
  for (let i = 0; i < 4; i++) {
    const k = (t * 0.16 + i / 4) % 1;
    ctx.globalAlpha = a * 0.34 * smooth(0, 0.15, k) * (1 - k); ctx.fillStyle = '#C9B8BC';
    ctx.beginPath(); ctx.arc(0.115 + Math.sin(k * 5 + i) * 0.014 + k * 0.05, -0.37 - k * 0.2, 0.014 + k * 0.03, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = a;
  ctx.fillStyle = wall; ctx.fillRect(0.09, -0.36, 0.05, 0.14); ctx.fillRect(0.082, -0.37, 0.066, 0.018);
  ctx.fillRect(-0.17, -0.2, 0.34, 0.24);
  ctx.beginPath(); ctx.moveTo(-0.22, -0.175); ctx.lineTo(-0.02, -0.345); ctx.lineTo(0.215, -0.185); ctx.lineTo(0.2, -0.165); ctx.lineTo(-0.2, -0.155); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = edge; ctx.lineWidth = 0.007; ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-0.22, -0.175); ctx.lineTo(-0.02, -0.345); ctx.lineTo(0.215, -0.185); ctx.stroke();
  spill(ctx, route, warm); doorway(ctx, route, warm, 0.15);
  // A round loft window, and one more by the door.
  ctx.fillStyle = route.color; ctx.beginPath(); ctx.arc(-0.015, -0.245, 0.024, 0, TAU); ctx.fill(); ctx.fillRect(0.1, -0.125, 0.042, 0.05); ctx.fillRect(-0.142, -0.125, 0.042, 0.05);
  ctx.strokeStyle = wall; ctx.lineWidth = 0.008; ctx.beginPath();
  ctx.moveTo(-0.015, -0.27); ctx.lineTo(-0.015, -0.22); ctx.moveTo(-0.04, -0.245); ctx.lineTo(0.01, -0.245);
  for (const x of [0.121, -0.121]) { ctx.moveTo(x, -0.126); ctx.lineTo(x, -0.074); ctx.moveTo(x - 0.022, -0.1); ctx.lineTo(x + 0.022, -0.1); } ctx.stroke();
}

// An observatory: somebody in there is looking up.
function observatory(ctx, route, { wall, edge, t, warm }) {
  const cy = -0.17, r = 0.145, a = -1.02 + Math.sin(t * 0.25) * 0.1;
  ctx.save(); ctx.translate(0.02, cy - 0.03); ctx.rotate(a);
  ctx.fillStyle = wall; ctx.fillRect(0, -0.026, 0.225, 0.052); ctx.fillRect(0.205, -0.034, 0.03, 0.068);
  ctx.strokeStyle = edge; ctx.lineWidth = 0.007; ctx.beginPath(); ctx.moveTo(0.14, -0.026); ctx.lineTo(0.205, -0.026); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.205, -0.034); ctx.lineTo(0.235, -0.034); ctx.stroke(); ctx.restore();
  ctx.fillStyle = wall; ctx.beginPath(); ctx.arc(0, cy, r, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.fillRect(-0.16, cy - 0.006, 0.32, 0.022); ctx.fillRect(-0.142, cy, 0.284, 0.21);
  ctx.strokeStyle = edge; ctx.lineWidth = 0.007; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, cy, r, Math.PI * 1.02, Math.PI * 1.98); ctx.stroke();
  // The slit in the dome glows.
  ctx.fillStyle = route.color; ctx.save(); ctx.translate(0, cy); ctx.rotate(a + Math.PI / 2);
  ctx.beginPath(); ctx.moveTo(-0.018, -r + 0.004); ctx.quadraticCurveTo(-0.03, -r * 0.6, -0.022, -0.035); ctx.lineTo(0.022, -0.035); ctx.quadraticCurveTo(0.03, -r * 0.6, 0.018, -r + 0.004); ctx.closePath(); ctx.globalAlpha *= 0.85; ctx.fill(); ctx.globalAlpha /= 0.85; ctx.restore();
  spill(ctx, route, warm); doorway(ctx, route, warm, 0.15);
  ctx.fillStyle = route.color; for (const x of [-0.107, 0.107]) { ctx.beginPath(); ctx.arc(x, -0.1, 0.016, 0, TAU); ctx.fill(); }
}

const PLACES = { projects: workshop, me: observatory };
export const drawPlace = (ctx, route, o) => (PLACES[route.id] || workshop)(ctx, route, o);
