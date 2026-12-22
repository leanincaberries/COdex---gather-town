// The pages behind the menu. They are the same ones the control page has (public/views.js), which finds here
// what it expects from its own app.js: the company's state, ways to act on it, and where to go next.
import { S as K, act, colorOf, draw, h, nameOf, person, pic, pick, work } from './kit.js';
export { DOING, act, api, boss, colorOf, draw, inbox, nameOf, person, refresh, say, work } from './kit.js';

export const S = {
  data: { get roles() { return K.d.roles; } }, extra: {}, over: null, side: null, get co() { return K.co; },
  live: new Proxy({}, { get: (_, run) => K.live[run] && { text: K.live[run], tool: '' } }),
  /** On this screen a department also has a place in the building. */
  seat: d => h('select', { id: `at-${d.id}`, 'aria-label': `Where ${d.name} sits`, value: K.extra.spaces?.get(d.id) || '', onchange: e => act('PATCH', `/departments/${d.id}`, { building: e.target.value }, 'Moved.') }, (K.extra.halls || []).map(([v, n]) => h('option', { value: v }, n))),
};
export const portrait = pic;
export const chart = () => null, domes = chart, now = chart;   // the control page's own drawings

export const MENU = [
  ['Work', [['today', 'Today'], ['work', 'All work'], ['goals', 'Goals'], ['meetings', 'Meetings'], ['automations', 'Automations'], ['tryouts', 'Tryouts']]],
  ['Knowledge', [['library', 'Library'], ['skills', 'Skills'], ['files', 'Files']]],
  ['Results', [['performance', 'Performance'], ['timeline', 'Timeline'], ['history', 'History']]],
  ['Company', [['organization', 'Organization'], ['outside', 'Outside agents'], ['access', 'Keys'], ['rules', 'Rules and handbook'], ['budget', 'Budget and prices'], ['copy', 'Save and load']]],
];
export const NAMES = [['office', 'Team'], ['inbox', 'Needs you'], ...MENU.flatMap(([, list]) => list)];
let turn = () => {};
/** Called with the page to show, or '' for the team chart. */
export const onGo = f => { turn = f; };
export const go = to => { S.extra = {}; turn({ office: '', company: 'budget' }[to] ?? to); };
export const open = (kind, id) => { const a = kind === 'assignment' && work(id); if (a?.kind === 'chat') { pick('who', a.to); K.extra.tab = 'talk'; return draw(); } return pick(kind === 'employee' ? 'who' : 'job', id); };
export const close = () => pick();
export const pop = (kind, more = {}) => { S.over = { kind, ...more }; draw(); setTimeout(() => document.querySelector('#over .box :is(input,textarea,select)')?.focus(), 0); };
export const unpop = () => { S.over = null; draw(); };
