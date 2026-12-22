// "Walk the floor": the 3D office takes you to each person who needs you, one after another, and opens what they need.
// It moves only when Next is pressed. The list is made afresh each time, so someone who has been answered meanwhile is left out.
import { S, ask, btn, children, count, draw, h, holding, nameOf, person, phone, pick, say } from './kit.js';
import { fullOf, needsYou } from './state.js';
import * as scene from './scene.js';

const bar = h('div', { id: 'tour', role: 'region', 'aria-label': 'Walk the floor' }); document.getElementById('note').after(bar);
let on = null;                                             // { seen, at, n, back }: what has been shown, who is being visited, and where you stood
export const touring = () => !!on;

/** Who to see: whoever has something in "Needs you", and anyone whose hand is up. Each with the things that brought us there. */
function stops() {
  const by = new Map(); for (const i of holding()) if (person(i.who)) by.set(i.who, [...by.get(i.who) || [], `${i.kind} ${i.id}`]);
  for (const e of S.co.employees) if (needsYou(e) && !by.has(e.id)) by.set(e.id, [`state ${e.id} ${e.now?.since}`]);
  return [...by].map(([who, things]) => ({ who, things }));
}
const left = () => stops().filter(s => s.things.some(t => !on?.seen.has(t)));
const why = id => { const i = holding().find(i => i.who === id); return i ? ask(i).short : needsYou(person(id)) ? `${nameOf(id)}: ${fullOf(person(id))}` : ''; };

function start() {
  const g = window.__grand, s = g.state; on = { seen: new Set(), at: null, n: 0, back: { view: s.view, x: g.pos.x, z: g.pos.z, yaw: s.yaw } }; next();
}
function next() {
  const to = left()[0]; if (!to) { const n = on.n; stop(); return say(`That was everyone. You saw ${count(n, 'person', 'people')}.`); }
  for (const t of to.things) on.seen.add(t); on.at = to.who; on.n++; pick('who', to.who); scene.visit(to.who);
  const g = window.__grand; if (phone.matches && g.state.view !== 'plan') g.look(g.state.yaw, -.75);   // the card covers the lower half, so look down until they are above it
}
/** Back to where you stood before. */
export function stop() {
  const b = on?.back; on = null; if (!b) return; S.sheet = ''; pick(); const g = window.__grand;
  g.jumpTo({ x: b.x, z: b.z }, { x: b.x - Math.sin(b.yaw), z: b.z - Math.cos(b.yaw) }); g.setView(b.view); if (['overview', 'plan'].includes(b.view)) scene.frame(); else g.look(b.yaw, b.view === 'eyes' ? 0 : -.12);
}
export function tour() {
  const here = document.body.dataset.view === 'office' && scene.ready() && !S.page; if (!here) on = null;   // they went to another screen: nothing to put back
  document.body.toggleAttribute('data-tour', !!on); const n = here ? left().length : 0;
  children(bar, h('div', null, on ? h('div', { class: 'on', key: 'on' }, h('p', { 'aria-live': 'polite' }, h('b', null, person(on.at) ? why(on.at) || `${nameOf(on.at)} is all set` : 'They have left'), h('small', null, n ? `${n} more to see` : 'The last one')),
    btn(n ? 'Next' : 'Finish', next, 'yes'), n ? btn('Stop', () => { stop(); draw(); }) : null)
    : n && !(phone.matches && S.sheet) ? h('button', { type: 'button', class: 'walk', key: 'go', onclick: start }, 'Walk the floor', h('small', null, `${count(n, 'person needs', 'people need')} you`)) : null));
}
