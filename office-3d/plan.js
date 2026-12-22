// The 2D view: a flat floor plan of the whole office, seen from straight above.
// Nothing here is drawn by hand: walls and furniture are traced from the same rules that say where one may walk (rooms.js),
// and people, desks and reporting lines come from org.js. A room or team changed there changes here too.
import { $, places, still } from './building.js';
import { inside, airy, BOUNDS } from './rooms.js';
import { SITES, HALL, world, edge, siteAt } from './sites.js';
import { SPACES, DESKS, span, seats, lines, taken, RANKS } from './org.js';

const Z0 = 15.24 + 4.62, Z1 = Z0 + 30, HW = 14 * Math.sin(Math.PI / 8), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TINT = { leadership: '#efd9d3', texas: '#f1dfc0', kentucky: '#d8e2ea', pantheon: '#e6dcc9', east: '#dce6d3', south: '#e3dcea' };
const INK = '#33261f', FLOOR = '#f3ead6', GROUND = '#a9bd9a', WOOD = '#a9744a', FONT = '"DM Sans", system-ui, sans-serif';
const sheet = $('#plan'), g = sheet.getContext('2d');

// ---------- tracing ----------
// the outline of every spot where test(x, z) holds, as one path: a grid finds the edges, then halving the last step finds them exactly
const CELL = .25, N = Math.ceil((BOUNDS.max - BOUNDS.min) / CELL) + 1, at = i => BOUNDS.min + i * CELL;
function trace(test, within) {   // within: an earlier tracing that holds this one, so that empty ground is not tested again
  const on = new Uint8Array(N * N); for (let i = 1; i < N - 1; i++) for (let j = 1; j < N - 1; j++) if ((!within || within.on[i * N + j]) && test(at(i), at(j))) on[i * N + j] = 1;
  const next = new Map(), spot = new Map(), box = [1e9, 1e9, -1e9, -1e9], ring = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) {
    const n = i * N + j, sum = on[n] + on[n + N] + on[n + N + 1] + on[n + 1]; if (!sum || sum === 4) continue;
    const out = [], into = [];
    for (let k = 0; k < 4; k++) {
      const [ai, aj] = ring[k], [bi, bj] = ring[(k + 1) % 4], a = on[(i + ai) * N + j + aj], b = on[(i + bi) * N + j + bj]; if (a === b) continue;
      const id = 2 * ((i + Math.min(ai, bi)) * N + j + Math.min(aj, bj)) + (ai === bi ? 1 : 0); (a ? out : into).push([k, id]);
      if (!spot.has(id)) {
        let p = [at(i + ai), at(j + aj)], q = [at(i + bi), at(j + bj)]; if (!a) [p, q] = [q, p];
        for (let h = 0; h < 5; h++) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (test(...m)) p = m; else q = m; }
        spot.set(id, p); box[0] = Math.min(box[0], p[0]); box[1] = Math.min(box[1], p[1]); box[2] = Math.max(box[2], p[0]); box[3] = Math.max(box[3], p[1]);
      }
    }
    for (const [k, id] of out) next.set(id, into.reduce((best, e) => (e[0] - k + 4) % 4 < (best[0] - k + 4) % 4 ? e : best)[1]);
  }
  const path = new Path2D(); for (const start of [...next.keys()]) { let id = start, first = true; while (next.has(id)) { const p = spot.get(id), to = next.get(id); next.delete(id); if (first) path.moveTo(...p); else path.lineTo(...p); first = false; id = to; } if (!first) path.closePath(); }
  return { path, box, on };
}
let floor = null, furniture = null, names = [];
function survey() {
  const built = (x, z) => x * x + z * z < 420 || x > 0 && x < Z1 + 3 && Math.abs(z) < HW + 1 || z > 0 && z < Z1 + 3 && Math.abs(x) < HW + 1 || siteAt(x, z) !== null;   // a quick no for the garden
  const open = (x, z) => x * x + z * z < 174 || built(x, z) && (airy(x, z) || inside(x, z)); floor = trace(open);
  const clear = (x, z) => airy(x - .5, z) && airy(x + .5, z) && airy(x, z - .5) && airy(x, z + .5);      // not the narrow strip along a wall
  furniture = trace((x, z) => x * x + z * z > 174 && !inside(x, z) && !(z > Z0 && Math.abs(x) < HW) && !taken(x, z) && airy(x, z) && clear(x, z), floor).path;
  names = SITES.map(s => { let t = 1e9, b = -1e9; for (let x = s.x - 14; x <= s.x + 14; x += .5) for (let z = s.z - 30; z <= s.z + 30; z += .5) { const f = siteAt(x, z); if (f && f[0] === s && !f[3] && open(x, z)) { t = Math.min(t, z); b = Math.max(b, z); } }
    return { key: s.key, text: s.b.label, short: s.b.label.split(/[: ]/)[0], x: s.x, z: s.z > 10 ? b : t, side: s.z > 10 ? 1 : -1 }; });
  names.push({ key: 'rotunda', text: 'Main Reading Room', short: 'Library', x: 0, z: 0, side: 0 }, { key: 'east', text: 'Desk hall', short: 'Desks', x: (Z0 + Z1) / 2, z: -HW, side: -1 }, { key: 'south', text: 'Conference hall', short: 'Meetings', x: 0, z: Z1, side: 1 });
}

// ---------- the sheet ----------
const cam = { x: BOUNDS.x, z: BOUNDS.z, s: 6 }; let w = 0, h = 0, key = '', pulse = -1e9, chips = [], fitted = true;
const least = () => { const [x0, z0, x1, z1] = floor.box; const [l, t, r, b] = plan.margins; return Math.min((w - l - r) / (x1 - x0), (h - t - b) / (z1 - z0)); };
function fit() { const [x0, z0, x1, z1] = floor.box; cam.s = least(); const [l, t, r, b] = plan.margins; cam.x = (x0 + x1) / 2 - (l - r) / 2 / cam.s; cam.z = (z0 + z1) / 2 - (t - b) / 2 / cam.s + 20 / cam.s; fitted = true; }
const toFloor = e => { const r = sheet.getBoundingClientRect(); return [cam.x + (e.clientX - r.left - w / 2) / cam.s, cam.z + (e.clientY - r.top - h / 2) / cam.s]; };
const quad = (frame, x0, z0, x1, z1) => { g.beginPath(); for (const p of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) g.lineTo(...world(frame, ...p)); g.closePath(); g.fill(); };
function resize() { w = sheet.clientWidth; h = sheet.clientHeight; const k = Math.min(devicePixelRatio || 1, 2); sheet.width = w * k; sheet.height = h * k; key = ''; if (floor && w && fitted) fit(); }
function pill(text, x, y, size, fill, ink, dot) {
  g.font = `700 ${size}px ${FONT}`; const tw = g.measureText(text).width + (dot ? size : 0), pw = tw + size * 1.3, ph = size * 1.75; g.fillStyle = fill; g.beginPath(); g.roundRect(x - pw / 2, y - ph / 2, pw, ph, ph / 2); g.fill();
  if (dot) { g.fillStyle = dot; g.beginPath(); g.arc(x - tw / 2 + size * .3, y, size * .32, 0, 7); g.fill(); } g.fillStyle = ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, x - tw / 2 + (dot ? size : 0), y + size * .06); return [x - pw / 2, y - ph / 2, x + pw / 2, y + ph / 2];
}
function draw(pos, heading, now) {
  const age = (now - pulse) / 600, k2 = [cam.x, cam.z, cam.s, pos.x, pos.z, heading, w, h, age < 1 ? now : 0, plan.stamp].join(); if (k2 === key || !w) return; key = k2;
  const k = sheet.width / w, s = cam.s, X = x => (x - cam.x) * s + w / 2, Y = z => (z - cam.z) * s + h / 2;
  g.setTransform(k, 0, 0, k, 0, 0); g.fillStyle = GROUND; g.fillRect(0, 0, w, h);
  g.setTransform(k * s, 0, 0, k * s, k * (w / 2 - cam.x * s), k * (h / 2 - cam.z * s)); g.lineJoin = 'round';
  g.strokeStyle = '#0002'; g.lineWidth = 3.2; g.stroke(floor.path); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(floor.path); g.fillStyle = FLOOR; g.fill(floor.path);
  g.save(); g.clip(floor.path);
  for (const s of [...SITES].reverse()) { const e = edge(s.b), z = s.b.size; g.fillStyle = TINT[s.key]; quad(s, -z.x, -z.back, z.x, e); g.fillStyle = FLOOR; quad(s, -HALL.half, e, HALL.half, e + s.hall + 1); }
  for (const [key, n] of [['south', 0], ['east', 1]]) { g.fillStyle = TINT[key]; quad({ x: 0, z: 0, rot: n * Math.PI / 2 }, -HW, Z0, HW, Z1 + 2); }
  g.strokeStyle = '#7a5a3a30'; g.lineWidth = .18; for (const s of [{ x: 0, z: 0 }, ...SITES]) for (const r of [2.2, 5.5, 9]) { g.beginPath(); g.arc(s.x, s.z, r, 0, 7); g.stroke(); }
  const arc = (r0, r1, a, h) => { g.beginPath(); g.arc(0, 0, r0, Math.PI / 2 - a - h, Math.PI / 2 - a + h); g.arc(0, 0, r1, Math.PI / 2 - a + h, Math.PI / 2 - a - h, true); g.closePath(); };
  for (const q of SPACES) if (q.angle !== undefined) { g.fillStyle = q.color; g.globalAlpha = .5; arc(5.6, 13.1, q.angle, Math.PI / 8 - .085); g.fill(); g.globalAlpha = 1; }
  g.restore(); g.fillStyle = WOOD; g.fill(furniture); g.strokeStyle = '#5f3c22'; g.lineWidth = Math.max(.06, .6 / s); g.stroke(furniture);
  for (const q of SPACES) if (q.angle !== undefined) for (const d of DESKS) { arc(d.inner, d.outer, q.angle, span(d)); g.fill(); g.stroke(); }   // the reading room's curved desks
  g.beginPath(); g.arc(0, 0, 3.56, 0, 2 * Math.PI); g.moveTo(2.74, 0); g.arc(0, 0, 2.74, 0, 2 * Math.PI, true); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, 1.95, 0, 7); g.fill(); g.stroke();
  for (let n = 0; n < 3; n++) for (const sd of [-1, 1]) {   // the conference tables, as in building.js
    const x = sd * 2.9, z = Z0 + 5 + n * 10; g.fillStyle = '#7c2f3c'; for (let i = 0; i < 4; i++) for (const c of [-1.15, 1.15]) { g.beginPath(); g.arc(x + c, z - 2.1 + i * 1.4, .27, 0, 7); g.fill(); } g.beginPath(); g.arc(x, z + 3.55, .3, 0, 7); g.fill();
    g.fillStyle = WOOD; g.beginPath(); g.roundRect(x - .75, z - 3, 1.5, 6, .12); g.fill(); g.lineWidth = Math.max(.06, .6 / s); g.stroke();
  }
  for (const l of lines) { g.strokeStyle = l.rank === 'head' ? '#b07f1c' : '#4a6fc0'; g.lineWidth = Math.max(.12, 1.4 / s); g.beginPath(); g.moveTo(...world(l.frame, ...l.from)); g.lineTo(...world(l.frame, ...l.to)); g.stroke(); }
  for (const q of seats) {   // a desk in front, and someone behind it
    const r = RANKS[q.rank], [bw, front, back] = r.box, big = q.rank === 'member' ? 1 : q.rank === 'lead' ? 1.25 : 1.5; g.save(); g.translate(q.x, q.z); g.rotate(-q.rot);
    if (q.desk === false) { g.lineWidth = .05; g.strokeStyle = '#8a6a4a'; g.fillStyle = q.rank === 'member' ? '#8a6a4a' : r.color; const c = q.rank === 'member' ? .24 : .4; g.beginPath(); g.roundRect(-c, r.chair - .24, c * 2, .5, .08); g.fill(); }
    else {
    if (q.rank !== 'member') { g.fillStyle = r.color; g.globalAlpha = .4; g.beginPath(); g.roundRect(-bw, front, bw * 2, back - front, .2); g.fill(); g.globalAlpha = 1; }
    g.fillStyle = WOOD; g.strokeStyle = '#5f3c22'; g.lineWidth = .05; g.beginPath(); g.roundRect(-.5 * big, -.33 * big, big, .5 * big, .06); g.fill(); g.stroke(); g.fillStyle = '#2b3140'; g.fillRect(-.2 * big, -.2 * big, .4 * big, .1 * big);
    }
    if (q.who === null) { g.restore(); continue; } g.fillStyle = q.who?.shirt ?? r.color; g.beginPath(); g.ellipse(0, r.chair, .33 * big, .22 * big, 0, 0, 7); g.fill(); g.fillStyle = q.who?.skin ?? '#e2b48c'; g.beginPath(); g.arc(0, r.chair - .03, .17 * big, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.stroke(); g.restore();
  }
  g.setTransform(k, 0, 0, k, 0, 0); chips = [];
  for (const q of seats) if (q.who === undefined && s >= (q.rank === 'member' ? 95 : q.rank === 'lead' ? 20 : 13) * (q.desk === false && q.rank !== 'member' ? 1.9 : 1)) { const r = RANKS[q.rank], c = Math.cos(q.rot), n = Math.sin(q.rot), d = r.chair + .62; pill(q.name, X(q.x + n * d), Y(q.z + c * d), 12, r.color, '#fff'); }
  const size = w < 640 ? 11 : 14, close = s >= (w < 640 ? 11 : 13);
  if (plan.names && close) for (const q of SPACES) if (q.angle !== undefined) chips.push([q.key, ...pill(q.name, X(Math.sin(q.angle) * 14.5), Y(Math.cos(q.angle) * 14.5), size, '#fffdf7', INK, q.color)]);   // each section's name, once there is room for it
  if (plan.names) for (const n of names) if (n.key !== 'rotunda' || !close) chips.push([n.key, ...pill(s < 4.2 ? n.short : n.text, X(n.x), Y(n.z) + n.side * (size + 10), size, '#fffdf7', INK)]);
  const px = X(pos.x), py = Y(pos.z); if (age < 1) { g.strokeStyle = `rgba(200,50,43,${1 - age})`; g.lineWidth = 3; g.beginPath(); g.arc(px, py, 10 + age * 34, 0, 7); g.stroke(); }
  g.fillStyle = '#c8322b'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.save(); g.translate(px, py); g.rotate(-heading); g.beginPath(); g.moveTo(0, -17); g.lineTo(7, -7); g.lineTo(-7, -7); g.fill(); g.restore(); g.beginPath(); g.arc(px, py, 9, 0, 7); g.fill(); g.stroke(); pill('You', px, py + (Math.cos(heading) >= 0 ? 23 : -23), 12, '#c8322b', '#fff');
}

function zoom(f, e) { const [x, z] = e ? toFloor(e) : [cam.x, cam.z], n = clamp(cam.s / f, least() * .8, 120), r = cam.s / n; cam.x = x + (cam.x - x) * r; cam.z = z + (cam.z - z) * r; cam.s = n; fitted = false; }
function pan(dx, dy) { cam.x = clamp(cam.x - dx / cam.s, BOUNDS.min, BOUNDS.max); cam.z = clamp(cam.z - dy / cam.s, BOUNDS.min, BOUNDS.max); fitted = false; }
// what is under the pointer: { place }, { agent } or { spot }
function pick(e) {
  const r = sheet.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, c = chips.find(([, x0, y0, x1, y1]) => px >= x0 - 4 && px <= x1 + 4 && py >= y0 - 6 && py <= y1 + 6); if (c && places[c[0]]) return { place: c[0] };
  const [x, z] = toFloor(e); let best = Math.max(.8, 9 / cam.s), agent = null; for (const q of seats) { const c = RANKS[q.rank].chair / 2, d = Math.hypot(q.x + Math.sin(q.rot) * c - x, q.z + Math.cos(q.rot) * c - z); if (d < best) { best = d; agent = q; } } return agent ? { agent } : { spot: { x, z } };
}
// asks: what to do when a place, a person or a spot is clicked
function listen(asks) {
  const fingers = new Map(); let drag = null, grip = null; const hold = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }; };
  sheet.onpointerdown = e => { fingers.set(e.pointerId, e); sheet.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: fingers.size > 1 || e.button > 0 }; if (fingers.size === 2) grip = hold(); };
  sheet.onpointermove = e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e); if (grip && fingers.size === 2) { const n = hold(); if (n.d && grip.d) zoom(grip.d / n.d, n); pan(n.clientX - grip.clientX, n.clientY - grip.clientY); grip = n; return; }
    if (!drag) { if (e.pointerType !== 'touch') { const p = pick(e); sheet.classList.toggle('point', !p.spot || inside(p.spot.x, p.spot.z)); } return; }
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (e.pointerType === 'touch' ? 9 : 5)) drag.moved = true; if (drag.moved) { sheet.classList.add('drag'); pan(e.clientX - drag.x, e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; }
  };
  const lift = e => { fingers.delete(e.pointerId); grip = null; sheet.classList.remove('drag'); const d = drag; drag = fingers.size ? { ...d, x: [...fingers.values()][0].clientX, y: [...fingers.values()][0].clientY, moved: true } : null; return !fingers.size && d && !d.moved; };
  sheet.onpointercancel = lift; sheet.onpointerup = e => { if (!lift(e)) return; const p = pick(e); if (p.place) asks.place(p.place); else if (p.agent) asks.agent(p.agent); else asks.spot(p.spot); };
  sheet.addEventListener('wheel', e => { e.preventDefault(); const px = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1); zoom(Math.exp(clamp(px, -120, 120) * (e.ctrlKey ? .01 : .0018)), e); }, { passive: false });
}
new ResizeObserver(() => { if (!sheet.hidden) resize(); }).observe(sheet);

export const plan = {
  listen, zoom, draw, stamp: 0, names: true, margins: [20, 95, 20, 95],
  show() { sheet.hidden = false; if (!floor) survey(); resize(); }, hide() { sheet.hidden = true; }, fit,
  // keep the marker on the sheet while walking; mark a jump with a short pulse
  follow(pos, now, jumped) { if (jumped && !still.matches) pulse = now; const dx = (pos.x - cam.x) * cam.s, dy = (pos.z - cam.z) * cam.s, mx = w / 2 - 60, my = h / 2 - 110; if (Math.abs(dx) > mx) pan(-(dx - Math.sign(dx) * mx), 0); if (Math.abs(dy) > my) pan(0, -(dy - Math.sign(dy) * my)); },
  screen: (x, z) => { const r = sheet.getBoundingClientRect(); return [r.left + (x - cam.x) * cam.s + w / 2, r.top + (z - cam.z) * cam.s + h / 2]; }, cam, get atEnds() { return [cam.s >= 119.9, cam.s <= least() * .801]; }
};
