// The organization on one page: ready-made setups, every department with its people, who leads and who reports to whom.
import { S, act, api, boss, btn, colorOf, count, draw, h, nameOf, person, pic, pick, refresh, reply, say, sure, tokens } from './kit.js';
import { S as P } from './app.js';

const staff = d => S.co.employees.filter(e => e.department === d), under = id => S.co.employees.filter(e => e.reportsTo === id);
/** Whoever in this department has nobody above them inside it, the one with the biggest team first. */
export const heads = d => { const all = staff(d), ids = new Set(all.map(e => e.id)); return all.filter(e => !ids.has(e.reportsTo)).sort((a, b) => !!a.connection - !!b.connection || under(b.id).length - under(a.id).length); };
export const add = dep => { S.extra.from = dep || null; pick('place', 'hire'); };
export const lead = (d, id) => {
  const top = boss(), up = top && top.id !== id && top.department !== d ? top.id : heads(d).map(e => e.reportsTo).find(x => x && x !== id && person(x)?.department !== d) ?? null;
  return arrange([[id, up], ...heads(d).filter(e => e.id !== id).map(e => [e.id, id])], `${nameOf(id)} now leads ${S.co.departments.find(x => x.id === d).name}.`);
};

/** Who reports to whom, and where, right now. */
const picture = () => S.co.employees.map(e => [e.id, e.reportsTo, e.department]);
/** Give several people a new boss at once, from the top down so nobody is ever above themselves. Can be undone. */
async function arrange(pairs, done, undo = true) {
  const was = picture(), now = pairs.filter(([id, to, dep]) => person(id).reportsTo !== to || (dep && person(id).department !== dep)); if (!now.length) return say('It is already set up that way.');
  try { for (const [id, to, dep] of now) await api('PATCH', `/employees/${id}`, { reportsTo: to, ...dep && { department: dep } }); S.extra.was = undo ? was : null; say(done); } catch (e) { S.extra.was = was; say(e.message, true); }
  await refresh();
}
/** Back to an earlier picture of who sits where. People and departments that have gone since are left out. */
const restore = (list, done, undo) => {
  const kept = list.filter(([id]) => person(id)), old = new Map(kept), deep = id => { let n = 0; for (let x = old.get(id); x && n < 99; x = old.get(x)) n++; return n; };
  return arrange(kept.map(([id, to, dep]) => [id, person(to) ? to : null, S.co.departments.some(d => d.id === dep) && dep]).sort((a, b) => deep(a[0]) - deep(b[0])), done, undo);
};
let saved = []; try { saved = JSON.parse(localStorage.getItem('setups') || '[]'); } catch {}
const keep = list => { saved = list; try { localStorage.setItem('setups', JSON.stringify(saved)); } catch {} draw(); return true; };
/** Who reports to whom in each setup, as [person, boss] from the top down. */
const SETUPS = {
  heads: () => { const top = boss(), out = [[top.id, null]]; for (const d of S.co.departments) { const all = staff(d.id).filter(e => e.id !== top.id), one = top.department === d.id ? top : heads(d.id)[0]; if (one && one !== top) out.push([one.id, top.id]); for (const e of all) if (e !== one) out.push([e.id, one.connection ? top.id : one.id]); } return out; },
  leads: () => {
    const top = boss(), out = [[top.id, null]];
    for (const d of S.co.departments) {
      const one = top.department === d.id ? top : heads(d.id)[0]; if (!one) continue; if (one !== top) out.push([one.id, top.id]);
      const rest = staff(d.id).filter(e => e !== one && e !== top).sort((a, b) => !!a.connection - !!b.connection || under(b.id).length - under(a.id).length), n = rest.length > 3 && !rest[1].connection ? 2 : 0;
      rest.forEach((e, i) => out.push([e.id, one.connection ? top.id : i < n || !n ? one.id : rest[i % n].id]));
    }
    return out;
  },
  flat: () => S.co.employees.map(e => [e.id, null]),
};
const dots = (list, lines) => h('svg', { viewBox: '0 0 120 64', width: 120, height: 64, 'aria-hidden': 'true' }, lines.map(d => h('path', { d, fill: 'none', stroke: '#b07f1c', 'stroke-width': 1.5 })), list.map(([x, y, r = 5, c = '#5b7fd0']) => h('circle', { cx: x, cy: y, r, fill: c })));
const TILES = [
  ['heads', 'A head for every department', 'Each department has one head, who reports to the person at the top. Everyone else reports to their head.', () => dots([[60, 8, 7, '#b07f1c'], [24, 32], [60, 32], [96, 32], ...[16, 32, 52, 68, 88, 104].map(x => [x, 56, 4, '#a08a68'])], ['M60 8V20M24 32V20H96V32M60 20V32', 'M16 56V44H32V56M24 32V44', 'M52 56V44H68V56M60 32V44', 'M88 56V44H104V56M96 32V44'])],
  ['leads', 'Heads, leads and teams', 'The same, and a department with five or more people gets two leads, each with a team of their own.', () => dots([[60, 8, 7, '#b07f1c'], [34, 32], [86, 32], ...[16, 28, 40, 52, 68, 80, 92, 104].map(x => [x, 56, 4, '#a08a68'])], ['M60 8V20M34 32V20H86V32', 'M16 56V44H52V56M28 44V56M40 44V56M34 32V44', 'M68 56V44H104V56M80 44V56M92 44V56M86 32V44'])],
  ['flat', 'Everyone reports to you', 'No heads or leads. You hand out all the work yourself.', () => dots([[60, 8, 7, '#d7a94b'], ...[12, 36, 60, 84, 108].map(x => [x, 48])], ['M60 8V28M12 48V28H108V48M36 28V48M60 28V48M84 28V48'])],
];
const choose = (id, label, value, list, f) => h('select', { id, 'aria-label': label, value: value ?? '', onchange: e => f(e.target.value || null) }, list.map(([v, n]) => h('option', { value: v ?? '' }, n)));
const save = (e, v, done) => act('PATCH', `/employees/${e.id}`, v, done);

function someone(e) {
  return h('div', { class: 'member-row', key: e.id }, h('button', { type: 'button', class: 'mini', title: `Open ${e.name}'s settings`, onclick: () => pick('who', e.id) }, pic(e.id, 32), h('b', null, e.name)),
    h('label', null, h('span', null, 'Role'), h('input', { id: `role-${e.id}`, value: e.title, placeholder: 'No role yet', onchange: x => save(e, { title: x.target.value.trim() }, 'Saved.') })),
    h('label', null, h('span', null, 'Reports to'), choose(`boss-${e.id}`, `Who ${e.name} reports to`, e.reportsTo, [[null, 'You'], ...S.co.employees.filter(x => x.id !== e.id && (!x.connection || x.id === e.reportsTo)).map(x => [x.id, x.name])], v => save(e, { reportsTo: v }, `${e.name} now reports to ${v ? nameOf(v) : 'you'}.`))),
    h('label', null, h('span', null, 'Department'), choose(`dep-of-${e.id}`, `${e.name}'s department`, e.department, S.co.departments.map(d => [d.id, d.name]), v => save(e, { department: v }, 'Moved.'))),
    btn('Settings', () => pick('who', e.id), 'plain'));
}
function department(d) {
  const all = staff(d.id), tops = heads(d.id), put = (v, done) => act('PATCH', `/departments/${d.id}`, v, done);
  return h('section', { class: 'unit', key: d.id, style: `--c:${colorOf(d.id)}` },
    h('header', null, h('label', null, h('span', null, 'Department'), h('input', { id: `dept-${d.id}`, class: 'title', value: d.name, onchange: e => e.target.value.trim() && put({ name: e.target.value.trim() }, 'Renamed.') })),
      all.length ? h('label', null, h('span', null, 'Led by'), choose(`head-${d.id}`, `Who leads ${d.name}`, tops.length === 1 ? tops[0].id : '', [...tops.length === 1 ? [] : [['', 'Choose one']], ...all.filter(e => !e.connection || tops.length === 1 && e === tops[0]).map(e => [e.id, e.name])], v => v && lead(d.id, v))) : null,
      h('label', null, h('span', null, 'Place in the building'), P.seat(d)), h('label', null, h('span', null, 'Monthly token limit'), h('input', { id: `cap-${d.id}`, type: 'number', min: 0, value: d.monthlyTokens, title: '0 means no limit', onchange: e => put({ monthlyTokens: Number(e.target.value) }, 'Saved.') })),
      btn('Add an agent', () => add(d.id), 'plain'), all.length ? null : sure(`gone-${d.id}`, 'Remove', 'Press again to remove', () => act('DELETE', `/departments/${d.id}`, {}, 'Removed.'))),
    all.length ? all.sort((a, b) => tops.includes(b) - tops.includes(a) || under(b.id).length - under(a.id).length).map(someone) : h('p', { class: 'dim' }, 'Nobody yet.'), h('small', null, `${count(all.length, 'agent')}, ${tokens(d.usedTokens)} tokens this month. A limit of 0 means no limit.`));
}
export const organization = { draw: () => h('div', null,
  h('div', { class: 'head' }, h('div', null, h('h2', null, 'Organization'), h('p', { class: 'dim' }, 'Who works here, which department they are in and who they report to. Changes apply at once.')), h('div', { class: 'row' }, S.extra.was ? btn('Undo the last setup', () => restore(S.extra.was, 'Back to how it was.', false), 'plain') : null, btn('Add an agent', () => add(), 'go'))),
  S.co.employees.length ? h('section', { key: 'setups' }, h('h3', null, 'Change the whole setup'), h('div', { class: 'cards setups' }, TILES.map(([k, name, about, draw]) => h('button', { type: 'button', class: 'card', key: k, onclick: () => arrange(SETUPS[k](), `Done: ${name.toLowerCase()}.`) }, draw(), h('b', null, name), h('small', null, about)))),
    h('h3', null, 'Your saved setups'), h('p', { class: 'dim' }, 'Keep the way things are arranged now under a name, try another, and switch back any time. Saved in this browser.'),
    saved.filter(x => x.list.some(([id]) => person(id))).map(x => h('div', { class: 'line row', key: x.name }, h('b', null, x.name), h('small', null, count(x.list.length, 'agent')), btn('Use this', () => restore(x.list, `Switched to ${x.name}.`, true), 'plain'), btn('Delete', () => keep(saved.filter(y => y !== x)), 'quiet'))), reply('save-setup', 'Save this setup', t => { say('Saved.'); return keep([...saved.filter(y => y.name !== t), { name: t, list: picture() }]); }, 'Name for the setup you have now')) : null,
  h('section', { key: 'deps' }, h('h3', null, 'Departments and people'), S.co.departments.map(department), reply('dept-new', 'Add department', t => act('POST', '/departments', { name: t }, 'Added.'), 'New department name')),
  S.d.roles ? h('section', { key: 'teams' }, h('h3', null, 'Add a ready-made team'), h('div', { class: 'cards' }, S.d.roles.teams.map(t => h('article', { class: 'card', key: t.key }, h('b', null, t.name), h('small', null, t.about), btn(`Add all ${t.people.length}`, async () => { if (await act('POST', '/teams', { team: t.key }, 'They are settling in.')) draw(); }, 'plain'))))) : null) };
