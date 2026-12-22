// The first screen: every department as a small live org chart. Its head on top, the leads under them, then each lead's team.
// It is drawn from who reports to whom, so it changes as people are hired, moved and given work. Drag someone to move them.
import { go } from './app.js';
import { add, lead as leads } from './structure.js';
import { S, act, boss, btn, children, colorOf, doing, h, nameOf, person, pic, pick, progress, systemOf, work } from './kit.js';
import { fullOf, stateOf } from './state.js';
import { PLACES, SECTIONS, spaces } from './staff.js';

const room = document.getElementById('team'); let held = null;
const LOOK = { you: 'hot', busy: 'busy', trouble: 'wrong', waiting: 'wait', resting: 'away', unknown: 'away', idle: 'free' }, state = e => LOOK[stateOf(e).tone];

/** Move someone: onto a person, to work under them; onto a department, to work under whoever leads it. */
async function move(id, dep, under) {
  const e = person(id); if (!e || under === id) return; const lead = under === undefined ? heads(dep).filter(x => x.id !== id) : [], to = under ?? (lead.length === 1 ? lead[0].id : person(e.reportsTo) ? e.reportsTo : boss()?.id === id ? null : boss()?.id ?? null);
  if (e.department === dep && (under === undefined || e.reportsTo === to)) return;
  await act('PATCH', `/employees/${id}`, { department: dep, reportsTo: to }, `${e.name} now reports to ${to ? nameOf(to) : 'you'}.`);
}
const target = (dep, under) => ({
  ondragover: ev => { if (!held || held === under) return; ev.preventDefault(); ev.stopPropagation(); for (const x of room.querySelectorAll('.over')) if (x !== ev.currentTarget) x.classList.remove('over'); ev.currentTarget.classList.add('over'); },
  ondragleave: ev => { if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.classList.remove('over'); },
  ondrop: ev => { ev.preventDefault(); ev.stopPropagation(); for (const x of room.querySelectorAll('.over')) x.classList.remove('over'); const id = held; held = null; if (id) move(id, dep, under); },
});
const staff = d => S.co.employees.filter(e => e.department === d), below = e => staff(e.department).filter(x => x.reportsTo === e.id);
/** Whoever in this department has nobody above them inside it. */
const heads = d => { const all = staff(d), ids = new Set(all.map(e => e.id)); return all.filter(e => !ids.has(e.reportsTo)); };

function card(e, rank) {
  const s = state(e), a = e.assignment && work(e.assignment), n = below(e).length;
  return h('button', { type: 'button', class: `man ${rank} ${s}${S.who === e.id ? ' on' : ''}`, key: e.id, 'data-who': e.id, title: `${e.name}. ${e.title || 'No role yet'}. ${fullOf(e)}`, 'data-tone': stateOf(e).tone, draggable: 'true', onclick: () => pick('who', e.id),
    ondragstart: ev => { held = e.id; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.name); }, ...target(e.department, e.id) },
    pic(e.id, rank === 'member' ? 34 : 44), h('span', null, h('b', null, e.name), rank === 'member' ? null : h('small', { class: 'role' }, `${e.title || 'No role yet'}${e.connection ? ` · ${systemOf(e)?.name}` : ''}`), h('small', { class: 'does' }, doing(e))),
    a && s === 'busy' && rank !== 'member' ? h('i', { class: 'bar' }, h('i', { style: `width:${Math.max(6, Math.round(progress(a) * 100))}%` })) : null);
}
/** People side by side under one line. Those without a team of their own share one block, like a row of desks. */
function team(kids, rank, seen) {
  const leads = kids.filter(x => below(x).length || kids.length < 3), crew = kids.filter(x => !leads.includes(x)); for (const x of crew) seen.add(x.id);
  return h('div', { class: `under ${rank}${leads.length + !!crew.length > 1 ? ' split' : ''}` }, leads.map(x => branch(x, 'lead', seen)), crew.length ? h('div', { class: 'branch crew', key: 'crew', style: `flex-grow:${Math.min(3, Math.max(1, crew.length / 3))}` }, h('div', { class: 'row' }, crew.map(x => card(x, 'member')))) : null);
}
function branch(e, rank, seen) {
  seen.add(e.id); const kids = below(e).filter(x => !seen.has(x.id)); if (rank === 'chief' || !kids.length) return h('div', { class: 'branch', key: 'b' + e.id }, card(e, rank), kids.length ? team(kids, rank, seen) : null);
  for (const x of kids) seen.add(x.id); const deep = kids.flatMap(x => { const more = []; for (const q = [x]; q.length;) for (const y of below(q.shift())) if (!seen.has(y.id)) { seen.add(y.id); more.push(y); q.push(y); } return more; });
  return h('div', { class: 'branch', key: 'b' + e.id }, card(e, rank), h('div', { class: `under ${rank}` }, h('div', { class: 'row' }, [...kids, ...deep].map(x => card(x, 'member')))));   // from the third level down, one block holds everyone under a lead
}
function department(d) {
  const all = staff(d.id), tops = heads(d.id), seen = new Set(), of = (...t) => all.filter(e => t.includes(stateOf(e).tone)).length, n = of('you'), bad = of('trouble'), on = of('busy'), free = of('idle'), rest = all.length - n - bad - on - free, one = tops.length === 1;
  const now = !all.length ? 'Nobody yet' : [n && `${n} ${n === 1 ? 'needs' : 'need'} you`, bad && `${bad} in trouble`, on && `${on} working`, free && `${free} free`, rest && `${rest} waiting or off`].filter(Boolean).join(', ');
  const lead = h('select', { id: 'lead-' + d.id, class: 'choose', 'aria-label': `Choose who leads ${d.name}`, value: '', onchange: ev => { const id = ev.target.value; ev.target.value = ''; if (!id) return; leads(d.id, id); } }, h('option', { value: '' }, 'Choose who leads'), tops.filter(e => !e.connection).map(e => h('option', { value: e.id }, e.name)));
  return h('section', { class: `dep${n ? ' hot' : ''}`, key: d.id, style: `--c:${colorOf(d.id)}`, 'data-size': all.length > 5 || (one ? below(tops[0]) : tops).filter(e => below(e).length).length > 2 ? 'big' : null, ...target(d.id) },
    h('header', null, h('div', null, h('h2', null, d.name), h('small', null, now, one && person(tops[0].reportsTo) ? `. Reports to ${nameOf(tops[0].reportsTo)}` : '')), btn('Add agent', () => add(d.id), 'small')),
    !all.length ? h('p', { class: 'nobody' }, 'Add an agent here, or drag someone in.') : one ? branch(tops[0], 'chief', seen)
      : h('div', { class: 'branch' }, lead, team(tops, 'chief', seen)));
}
export function show() {
  const c = S.co, at = spaces(c); S.extra.spaces = at; S.extra.halls = Object.entries(PLACES); if (document.body.dataset.view !== 'team') return;
  const free = SECTIONS.find(s => ![...at.values()].includes(s.key)), top = boss(), first = top && c.departments.find(d => d.id === top.department), list = [...c.departments].sort((a, b) => (b === first) - (a === first));
  children(room, h('div', null, h('div', { class: 'build', key: 'build' }, btn('Add an agent', () => add(), 'yes'), btn('Add a department', () => { if (!free) return go('organization'); S.extra.section = free.key; pick('place', 'section'); }), btn('Change the organization', () => go('organization'))), c.employees.length || c.departments.length ? h('div', { class: 'you', key: 'you' }, pic(null, 44), h('b', null, 'You')) : null, h('div', { class: 'deps', key: 'deps' }, list.map(department),
    free ? h('button', { type: 'button', class: 'new', key: 'new', onclick: () => { S.extra.section = free.key; pick('place', 'section'); } }, 'New department') : null)));
}
addEventListener('dragend', () => { held = null; for (const x of room.querySelectorAll('.over')) x.classList.remove('over'); });
