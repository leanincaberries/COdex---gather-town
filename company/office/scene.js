// The 3D office behind the command screen: people at their desks, a sign on every department, and work travelling between them.
// The office's own files are untouched apart from the hooks described in hooks.mjs.
import { S, children, colorOf, h, looks, person, phone, pic, pick, count, work } from './kit.js';
import { fullOf, lineOf, needsYou, stateOf, summaryOf } from './state.js';
import { PLACES, SECTIONS, sit, spaces } from './staff.js';

const layer = document.getElementById('signs'); let G, B, P, RANKS, seats, SITES, siteAt, seated = new Map(), signs = [], parts = [], names = [], drawn = '', mode = '', homeAt = 56, homeS = 16;
const Z0 = 19.86, HALL = { east: [35, 0], south: [0, 35], rotunda: [0, 0] };
const region = (x, z) => siteAt(x, z)?.[0].key ?? (x > Z0 ? 'east' : z > Z0 ? 'south' : 'rotunda');

export async function open() {
  await import('./controls.js'); const [b, plan, org, sites] = await Promise.all(['./building.js', './plan.js', './org.js', './sites.js'].map(f => import(f)));
  ({ RANKS, seats } = org); ({ SITES, siteAt } = sites); P = plan.plan; B = b; G = window.__grand;
  P.names = false; P.stamp++;
  addEventListener('office:open', e => { e.preventDefault(); const q = e.detail; if (q.who) pick('who', q.who.id); else if (q.department) { S.extra.from = q.department; pick('place', 'hire'); } else { S.extra.section = q.space.key; pick('place', 'section'); } });
  document.getElementById('overview').addEventListener('click', frame); document.getElementById('flat').addEventListener('click', frame); if (document.body.dataset.start === 'office') G.setView('follow'); else { if (G.state.view !== 'plan') G.setView('overview'); frame(); } update(); requestAnimationFrame(follow);
}
/** The whole office, north up, in the space the panels leave free. */
export function frame() {
  if (!G) return; const left = phone.matches ? 14 : (S.fold.needs ? 40 : 360) + (document.body.dataset.menu === 'open' ? 170 : 0), right = phone.matches ? 14 : S.fold.side ? 40 : 360, side = (left + right) / 2, wide = 166 * innerWidth / (innerWidth - side * 2) / camera().aspect, tall = 140 * innerHeight / (innerHeight - (phone.matches ? 330 : 190)); const dist = Math.max(wide, tall) / 1.25;
  if (SECTIONS.length) return home(); P.margins = phone.matches ? [14, 110, 14, 240] : [left, 60, right, 180]; if (G.state.view === 'plan') return P.fit(); if (G.state.view !== 'overview') return;
  G.setView('overview'); G.look(0, 0); G.orbit.p = .4; G.orbit.r = dist; G.focus.x += (right - left) / 2 * dist * 1.25 * camera().aspect / innerWidth; G.focus.z += 7;
}
/** After a panel folds: fit the office to the new space, unless they are walking or have moved the view themselves. */
export const refit = () => { if (G?.state.view === 'plan' || (G?.state.view === 'overview' && Math.abs(G.orbit.r - homeAt) < 1)) frame(); };
/** The reading room from above, filling the space between the panels: where the company starts. */
function home() {
  const small = phone.matches, left = small ? 8 : (S.fold.needs ? 40 : 360) + (document.body.dataset.menu === 'open' ? 170 : 0), right = small ? 8 : S.fold.side ? 40 : 360, w = innerWidth - left - right, tall = innerHeight - (small ? 300 : 160);
  const span = small ? 43 : 38; if (G.state.view === 'plan') { const s = Math.min(w, tall) / span; homeS = s; P.zoom(1); return void Object.assign(P.cam, { s, x: (right - left) / 2 / s, z: small ? 2 : 1 }); }
  const dist = Math.max(38 * innerHeight / tall, span * innerWidth / w / camera().aspect) / 1.25; G.setView('overview'); G.look(0, 0); G.orbit.p = .3; G.orbit.r = homeAt = dist + 4;
  G.focus.x = (right - left) / 2 * dist * 1.25 / innerHeight; G.focus.z = small ? 3 : 1.5;
}
const camera = () => B.camera;
// Everything the office shows about someone comes from the engine's own state (state.js). Only 'busy' looks like someone at work.
const POSE = { busy: 'work', you: 'hand', trouble: 'slump', waiting: 'sit', resting: 'rest', idle: 'sit', unknown: 'sit' }, ASLEEP = '#8d877f';
const says = e => lineOf(e, e.assignment && (a => a && (a.kind === 'chat' ? 'Answering you' : a.title))(work(e.assignment)));
const cls = t => ({ you: 'hot', busy: 'busy' })[t] ?? '';
/** Put the company as it is now into the scene. */
export function update() {
  if (!G || !S.co) return; S.extra.spaces = spaces(S.co); S.extra.halls = Object.entries(PLACES);
  const now = JSON.stringify(S.co.employees.map(e => [e.id, e.department, e.reportsTo, e.appearance, POSE[stateOf(e).tone]])) + JSON.stringify(S.co.departments.map(d => [d.id, d.building]));
  if (now !== drawn) { drawn = now; seated = sit(S.co, e => { const pose = POSE[stateOf(e).tone]; return { id: e.id, ...looks(e), shirt: pose === 'rest' ? ASLEEP : colorOf(e.department), pose }; }); B.repaint(); P.stamp++; }
  const line = e => h('button', { type: 'button', class: `at ${cls(stateOf(e).tone)}${S.who === e.id ? ' on' : ''}`, key: e.id, 'data-who': e.id, 'data-tone': stateOf(e).tone, title: fullOf(e), onclick: () => pick('who', e.id) }, pic(e.id, 26), h('span', null, h('b', null, e.name), h('small', null, says(e))));
  const rank = e => stateOf(e).order, most = 4;
  const at = key => { const own = SECTIONS.find(s => s.key === key); if (own) return own.at; const s = SITES.find(s => s.key === key); return key === 'leadership' ? [s.x - 15, s.z] : s ? [s.x, s.z + (key === 'pantheon' ? 19 : 15)] : [HALL.east[0], -7]; };
  const byHall = Map.groupBy(S.co.departments, d => S.extra.spaces.get(d.id));
  // Sections of the reading room: a small sign on the wall behind each, so the desks and the people at them stay in view.
  const own = s => { const r = 16.5 / Math.hypot(...s.at); return s.at.map(v => v * r); }, inside = SECTIONS.map(s => { const d = byHall.get(s.key)?.[0], staff = d ? S.co.employees.filter(e => e.department === d.id) : [], n = staff.filter(needsYou).length;
    return h('div', { class: `sign part ${d ? '' : 'empty'}`, key: s.key, 'data-at': own(s) }, h('button', { type: 'button', class: 'dome', style: d ? `--c:${colorOf(d.id)}` : '', title: d ? `Go to ${d.name}` : 'Make this a department', onclick: () => { if (d) return enter(s.key); S.extra.section = s.key; pick('place', 'section'); } }, h('b', null, d ? d.name : s.name), n ? h('i', null, n) : null, h('small', null, !d ? 'Free' : summaryOf(staff)))); });
  const lib = SECTIONS.flatMap(s => byHall.get(s.key) || []), domes = [...byHall].filter(([key]) => !SECTIONS.some(s => s.key === key));
  const list = domes.map(([key, deps]) => h('div', { class: 'sign', key, 'data-at': at(key), 'data-side': { leadership: 'left', east: 'above' }[key] }, deps.map(d => {
    const staff = S.co.employees.filter(e => e.department === d.id).sort((a, b) => rank(a) - rank(b)), n = staff.filter(needsYou).length, rows = staff.slice(0, Math.min(most, Math.max(2, staff.filter(e => rank(e) < 4).length))), more = staff.length - rows.length;
    return h('section', { key: d.id, style: `--c:${colorOf(d.id)}` }, h('button', { type: 'button', class: 'dome', title: `Walk into ${PLACES[key]}`, onclick: () => enter(key) }, h('b', null, d.name), n && phone.matches ? h('i', null, n) : null, h('small', null, staff.length ? PLACES[key] : 'Nobody yet')), phone.matches ? h('div', { class: 'faces' }, staff.slice(0, 4).map(e => h('button', { type: 'button', key: e.id, 'data-who': e.id, class: cls(stateOf(e).tone), 'data-tone': stateOf(e).tone, 'aria-label': `${e.name}: ${stateOf(e).label}`, onclick: () => pick('who', e.id) }, pic(e.id, 30)))) : rows.map(line), more > 0 && !phone.matches ? h('small', { class: 'more' }, `and ${count(more, 'other', 'others')}`) : null);
  })));
  for (const [key, t, f] of [['rotunda', lib.length ? `Library of Congress: ${count(S.co.employees.filter(e => lib.some(d => d.id === e.department)).length, 'person', 'people')}` : 'Library', () => { home(); }], ['south', 'Meeting hall', () => enter('south')]]) list.push(h('div', { class: 'sign room', key, 'data-at': HALL[key] }, h('button', { type: 'button', class: 'dome', onclick: f }, h('b', null, t))));
  const tags = [...seated].map(([id, q]) => { const e = person(id), s = stateOf(e), r = RANKS[q.rank], x = q.x + Math.sin(q.rot) * r.chair, z = q.z + Math.cos(q.rot) * r.chair; return h('button', { type: 'button', class: `name ${cls(s.tone)}`, key: 'n' + id, 'data-name': id, 'data-tone': s.tone, title: fullOf(e), 'data-rank': s.order * 2 + (q.rank === 'member'), 'data-at': [x, z, (q.y ?? r.y) + 1.85], onclick: () => pick('who', id) }, h('b', null, s.icon ? h('i', { 'aria-hidden': 'true' }, s.icon) : null, e.name), h('small', null, says(e))); });
  children(layer, h('div', null, inside, list, tags)); const spot = el => [el, ...el.dataset.at.split(',').map(Number)]; signs = [...layer.querySelectorAll('.sign:not(.part)')].map(spot); parts = [...layer.querySelectorAll('.part')].map(spot); for (const [el] of signs) el.tall = [...el.children].reduce((n, c) => n + c.offsetHeight, 0) || el.tall || 0; names = [...layer.querySelectorAll('.name')].map(spot).sort((a, b) => a[0].dataset.rank - b[0].dataset.rank);
  for (const [el] of names) { const was = el.hidden; el.hidden = false; el.wide = el.offsetWidth || el.wide || 90; el.high = el.offsetHeight || el.high || 24; el.hidden = was; }
}
const v = { x: 0, y: 0 };
function screen(x, y, z) {
  if (G.state.view === 'plan') { [v.x, v.y] = P.screen(x, z); return true; }
  const p = new B.THREE.Vector3(x, y, z).project(B.camera); v.x = (p.x + 1) / 2 * innerWidth; v.y = (1 - p.y) / 2 * innerHeight; return p.z < 1;
}
/** Every frame: keep the signs over their domes from far away, and names over heads from close by. */
function follow() {
  requestAnimationFrame(follow); const s = G.state, flat = s.view === 'plan', far = flat ? P.cam.s < homeS * .75 : s.view === 'overview' && s.dist > homeAt * 1.25, now = far ? 'far' : flat || s.view === 'overview' ? 'room' : 'near', c = B.camera.position, mine = region(G.pos.x, G.pos.z);
  if (now !== mode) { mode = now; layer.dataset.mode = now; }
  if (far) for (const [el, x, z] of signs) { const on = screen(x, 0, z); v.y = nudge(v.y, el.dataset.side === 'above' ? el.tall + 44 : 50, innerHeight - (phone.matches ? 136 : 86) - (el.dataset.side ? 40 : el.tall)); put(el, on); }
  if (!far) for (const [el, x, z] of parts) put(el, (flat || s.view === 'overview') && screen(x, 5, z));
  const taken = [];   // from above, a name that would cover another one waits until you zoom in; whoever needs you, then whoever is working, goes first
  // Walking, nobody's name waits: one that would cover the name of somebody nearer is lifted above it, with a line down to its owner.
  const walking = !far && !flat && s.view !== 'overview', order = walking ? names.map(n => [n, Math.hypot(n[1] - c.x, n[2] - c.z)]).sort((a, b) => a[1] - b[1]).map(n => n[0]) : names;
  if (!far) for (const [el, x, z, y] of order) {
    const above = flat || s.view === 'overview', near = above || Math.hypot(x - c.x, z - c.z) < 30 && region(x, z) === mine; let on = near && screen(x, y, z);
    if (on && above) { if (taken.some(([a, b, w, t]) => Math.abs(a - v.x) < (w + el.wide) / 2 && b < v.y + el.high && v.y < b + t)) on = false; else taken.push([v.x, v.y, el.wide, el.high]); }
    if (on && !above) {
      const low = v.y; for (let i = 0, hit; i < 8 && (hit = taken.find(([a, b, w, t]) => Math.abs(a - v.x) < (w + el.wide) / 2 + 4 && b < v.y + el.high + 3 && v.y < b + t + 3)); i++) v.y = hit[1] - el.high - 4;
      taken.push([v.x, v.y, el.wide, el.high]); const up = Math.round(low - v.y); if (el.up !== up) { el.up = up; el.style.setProperty('--up', `${up}px`); }
    } else if (el.up) { el.up = 0; el.style.setProperty('--up', '0px'); }
    put(el, on);
  }
}
/** Keep a sign that is only just covered by the bars clear of them. */
const nudge = (y, a, b) => y < a && y > a - 170 ? a : y > b && y < b + 170 ? b : y;
function put(el, on) { on = on && v.x > -150 && v.x < innerWidth + 150 && v.y > -80 && v.y < innerHeight + 80; if (el.hidden === on) el.hidden = !on; if (on) el.style.transform = `translate(${v.x.toFixed(1)}px,${v.y.toFixed(1)}px)`; }

export function enter(key) { const flat = G.state.view === 'plan'; if (G.state.view === 'overview') G.setView('follow'); G.goTo(key); if (flat) { const own = SECTIONS.find(s => s.key === key); if (own) return P.zoom(1), void Object.assign(P.cam, { s: 40, x: own.at[0], z: own.at[1] }); const [x, z] = SITES.find(s => s.key === key) ? [SITES.find(s => s.key === key).x, SITES.find(s => s.key === key).z] : HALL[key]; Object.assign(P.cam, { s: 22, x, z }); } }
/** Stand in front of someone's desk, facing them. */
export function visit(id) {
  const q = seated.get(id); if (!q) return; if (G.state.view === 'plan') return void Object.assign(P.cam, { s: 34, x: q.x, z: q.z });
  if (G.state.view === 'overview') G.setView('follow'); const r = RANKS[q.rank], out = r.box[1] - 1.1, s = Math.sin(q.rot), c = Math.cos(q.rot); G.jumpTo({ x: q.x + s * out, z: q.z + c * out }, { x: q.x + s * r.chair, z: q.z + c * r.chair });
}
export const ready = () => !!G;
/** While the chart is on screen the office stands still and draws nothing. */
export const rest = v => { if (!G) return; G.pause(v); if (!v) { if (/^(overview|plan)$/.test(G.state.view)) frame(); update(); } };
const where = id => { const el = id ? [...document.querySelectorAll(`#team [data-who="${id}"],#signs [data-who="${id}"],#signs [data-name="${id}"]`)].find(e => e.offsetParent) : document.querySelector('#order .give'); if (!el) return null; const r = el.getBoundingClientRect(); return [r.left + Math.min(20, r.width / 2), r.top + r.height / 2]; };
/** A letter that travels from one person to another. Null is the owner. */
export function hand(from, to) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const a = where(from), b = where(to); if (!a || !b) return;
  const el = h('i', { class: 'letter' }); document.body.append(el); const t = ([x, y], k = 1) => ({ transform: `translate(${x}px,${y}px) scale(${k})` }), mid = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 60];
  el.animate([t(a, .4), t(mid, 1.3), t(b, .6)], { duration: 1300, easing: 'ease-in-out' }).onfinish = () => el.remove();
}
