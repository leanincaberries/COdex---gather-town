// The command center: state, live updates, the frame around the page, and the org chart.
import { children, count, drafts, face, h, lasting, money, tokens } from './ui.js';
import { VIEWS, assignmentPanel, employeePanel, overlays } from './views.js';

// ---------- talking to the company ----------
// `window.COMPANY` stands in for the server when the whole company runs inside the page.
const local = window.COMPANY;
export async function api(method, path, body) {
  if (local) return local.api(method, path, body || {});
  const get = method === 'GET' && body && Object.keys(body).length ? '?' + new URLSearchParams(body) : '';
  let r; try { r = await fetch('/api' + path + get, { method, headers: method === 'GET' ? {} : { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); }
  catch { throw new Error("Can't reach the company server. Is it still running?"); }
  const v = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(v.error || `The server answered ${r.status}.`);
  return v;
}

export const S = { co: null, view: 'office', side: null, data: {}, live: {}, over: null, offline: false, layout: 'lines', extra: {} };
export const person = id => S.co.employees.find(e => e.id === id);
export const nameOf = id => id === null ? 'You' : person(id)?.name ?? 'Someone who left';
export const work = id => S.co.assignments.find(a => a.id === id);
const COLORS = ['#d8423a', '#2f6fd6', '#e59a13', '#8a4fc4', '#0f9d8a', '#d5568f', '#6d7f1c', '#c4662a', '#4a5fa8', '#7a6a5c'];
export const colorOf = dept => COLORS[Math.max(0, S.co.departments.findIndex(d => d.id === dept)) % COLORS.length];
export const portrait = (id, size) => { const e = id && person(id); return e ? face(e, colorOf(e.department), size) : h('svg', { class: 'face', viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true' }, h('path', { d: 'M8 1l2 4 4-2-1 6H3L2 3l4 2z', fill: '#f2b632' }), h('rect', { x: 3, y: 10, width: 10, height: 5, fill: '#f2b632' })); };

let toastTimer;
export function say(text, bad) { const t = document.getElementById('toast'); t.textContent = text; t.className = bad ? 'on bad' : 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, bad ? 7000 : 3000); }
/** Do something, say how it went, and show the result. */
export async function act(method, path, body, done) {
  try { const v = await api(method, path, body); if (done) say(done); await refresh(); return v; }
  catch (e) { say(e.message, true); return false; }
}
export const go = view => { location.hash = view; };
export const open = (kind, id) => { S.side = { kind, id }; S.data.side = null; S.extra = {}; draw(); load(); };
export const close = () => { S.side = null; draw(); };
export const pop = (kind, more = {}) => { S.over = { kind, ...more }; draw(); setTimeout(() => document.querySelector('#over input, #over textarea, #over button')?.focus(), 0); };
export const unpop = () => { S.over = null; draw(); };

// ---------- staying up to date ----------
/** What the open view and panel need besides the company itself. */
async function load() {
  const side = S.side, view = S.view, want = [];
  if (side) want.push(api('GET', `/${side.kind}s/${side.id}`).then(async v => {
    if (side.kind === 'employee') { v.thread = v.chat ? await api('GET', `/assignments/${v.chat}`) : null; v.performance = await perf(); v.history = await api('GET', '/history', { employee: side.id }); }
    if (S.side === side) S.data.side = v;
  }));
  for (const [key, path, q] of VIEWS[view]?.needs?.(S) || []) want.push(api('GET', path, q).then(v => { S.data[key] = v; }));
  if (!S.data.roles) want.push(api('GET', '/roles').then(v => { S.data.roles = v; }));
  await Promise.all(want.map(p => p.catch(e => say(e.message, true))));
  draw();
}
const perf = () => api('GET', '/performance', { days: 14 });
let busy = null, again = false;
export async function refresh() {
  if (busy) { again = true; return busy; }
  busy = (async () => { do { again = false; try { S.co = await api('GET', '/company'); S.offline = false; } catch (e) { S.offline = e.message; } await load(); } while (again); })();
  try { await busy; } finally { busy = null; }
}
let soon; const later = () => { soon ||= setTimeout(() => { soon = 0; refresh(); }, 150); };
function heard(e) {
  if (e.type === 'run.tool' && S.live[e.data.run]) S.live[e.data.run].tool = e.data.phase === 'started' ? e.data.tool : '';
  if (e.type.startsWith('assignment.queued') && !e.data.from) send(e.data.by, e.employee);
  if (e.type === 'message' && e.data.kind === 'report') send(e.employee, e.data.to);
  if (e.type === 'assignment.done' && !S.co?.assignments.find(a => a.id === e.assignment)?.parent) send(e.employee, null);
  later();
}
function typed(t) {
  const l = S.live[t.run] ||= { text: '', tool: '' }; l.text = (l.text + t.text).slice(-600);
  const el = document.querySelector(`[data-live="${t.run}"]`); if (el) el.textContent = l.text.slice(-220);
}
function listen() {
  if (local) return local.listen(heard, typed);
  const es = new EventSource('/api/events');
  es.onmessage = m => heard(JSON.parse(m.data)); es.addEventListener('text', m => typed(JSON.parse(m.data)));
  es.onopen = () => { if (S.offline) refresh(); }; es.onerror = () => { S.offline = 'The connection dropped. Trying again.'; draw(); };
}

// ---------- what is waiting for the owner ----------
export function inbox() {
  const c = S.co, out = c.approvals.map(p => ({ kind: 'approval', id: p.id, item: p, who: p.employee }));
  for (const a of c.assignments) if (a.forOwner) out.push({ kind: a.needs, id: a.id, item: a, who: a.to });
  for (const s of c.heldSkills || []) out.push({ kind: 'held', id: `${s.employee}-${s.id}`, item: s, who: s.employee });
  for (const s of c.suggestions) out.push({ kind: 'suggestion', id: s.id, item: s, who: s.by });
  for (const e of c.employees) {
    if (e.setup === 'error') out.push({ kind: 'setup', id: e.id, item: e, who: e.id });
    if (e.quietFor > 600e3) out.push({ kind: 'quiet', id: e.run, item: e, who: e.id });
  }
  for (const a of c.assignments) if (a.status === 'failed' && !a.parent && c.now - a.updatedAt < 3 * 864e5 && !['turn', 'consult'].includes(a.kind)) out.push({ kind: 'failed', id: a.id, item: a, who: a.to });
  return out;
}

// ---------- the org chart ----------
export const DOING = { idle: 'Free', working: 'Working', checking: 'Checking work', 'needs-approval': 'Needs your OK', 'has-question': 'Waiting on an answer', 'waiting-on-team': 'Waiting on the team', paused: 'Paused', 'off-hours': 'Off hours', arriving: 'Starting', 'setup-problem': 'Setup problem' };
const W = 148, H = 184;
function place() {
  const kids = new Map(); for (const e of S.co.employees) { const k = person(e.reportsTo) ? e.reportsTo : null; (kids.get(k) || kids.set(k, []).get(k)).push(e); }
  const at = new Map(); let x = 0, deep = 0;
  const walk = (id, y) => { deep = Math.max(deep, y); const c = kids.get(id) || []; if (!c.length) { at.set(id, [x, y]); x += 1; return; } c.forEach(k => walk(k.id, y + 1)); at.set(id, [(at.get(c[0].id)[0] + at.get(c.at(-1).id)[0]) / 2, y]); };
  walk(null, 0);
  return { at, w: Math.max(1, x) * W, h: (deep + 1) * H };
}
const spot = p => [p[0] * W + W / 2, p[1] * H];
const route = (a, b) => { const [x1, y1] = spot(a), [x2, y2] = spot(b), m = y1 + H - 24; return `M${x1} ${a[1] ? m - 14 : 118}V${m}H${x2}V${y2 + 40}`; };
let map = null;
/** Drop someone on a person to change who they report to, or on a department to move them. */
const drop = (what, id) => ({
  ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'),
  ondrop: e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove('over'); const who = e.dataTransfer.getData('text/plain'); if (person(who) && who !== id) act('PATCH', `/employees/${who}`, { [what]: id }, what === 'department' ? 'Moved.' : `${nameOf(who)} now reports to ${id ? nameOf(id) : 'you'}.`); },
});
function desk(e, more = {}) {
  const job = e.assignment && work(e.assignment), waits = inbox().some(i => i.who === e.id);
  return h('button', { class: `desk ${e.activity}${waits ? ' waits' : ''}${S.side?.id === e.id ? ' picked' : ''}`, key: e.id, draggable: 'true', ondragstart: ev => ev.dataTransfer.setData('text/plain', e.id), onclick: () => open('employee', e.id), ...drop('reportsTo', e.id), ...more },
    h('span', { class: 'seat', style: `--c:${colorOf(e.department)}` }, face(e, colorOf(e.department), 52), e.queue ? h('b', { class: 'pile', title: count(e.queue, 'piece', 'pieces') + ' of work queued' }, e.queue) : null),
    h('strong', null, e.name), h('span', null, e.title || 'No title yet'), h('em', { title: job?.title }, job ? job.title : waits ? 'Waiting on you' : DOING[e.activity]));
}
export function chart() {
  const m = map = place(), lines = [], people = S.co.employees;
  for (const e of people) { const boss = person(e.reportsTo) ? e.reportsTo : null, busy = ['working', 'checking', 'needs-approval'].includes(e.activity); lines.push(h('path', { key: e.id, d: route(m.at.get(boss), m.at.get(e.id)), class: busy ? 'busy' : '' })); }
  const seat = p => `left:${spot(p)[0] - W / 2}px;top:${spot(p)[1]}px`;
  return h('div', { class: 'scroll', id: 'chart', key: 'chart' }, h('div', { class: 'tree', style: `width:${m.w}px;height:${m.h}px` },
    h('svg', { width: m.w, height: m.h, 'aria-hidden': 'true' }, lines),
    h('button', { class: 'desk you', key: 'you', style: seat(m.at.get(null)), onclick: () => document.getElementById('tell-title')?.focus(), ...drop('reportsTo', null) }, h('span', { class: 'seat', style: '--c:#f2b632' }, portrait(null, 52)), h('strong', null, 'You'), h('span', null, 'Owner')),
    people.map(e => desk(e, { style: seat(m.at.get(e.id)) })), h('div', { id: 'couriers', key: 'couriers' })));
}
/** Departments seen from above: each one a dome, its people around the floor. */
export function domes() {
  return h('div', { class: 'domes', key: 'domes' }, S.co.departments.map(d => {
    const here = S.co.employees.filter(e => e.department === d.id), rings = [98, 80, 62, 44];
    return h('section', { class: 'dome', key: d.id, style: `--c:${colorOf(d.id)}`, ...drop('department', d.id) },
      h('svg', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true' }, h('circle', { r: 98, class: 'floor' }), rings.map(r => h('circle', { r })), Array.from({ length: 28 }, (_, i) => { const t = i * Math.PI / 14; return h('line', { x1: Math.cos(t) * 24, y1: Math.sin(t) * 24, x2: Math.cos(t) * 98, y2: Math.sin(t) * 98 }); }), h('circle', { r: 24, class: 'eye' })),
      h('h3', null, d.name), h('div', { class: 'floorplan' }, here.map(e => desk(e)), here.length ? null : h('button', { class: 'plain', onclick: () => pop('hire', { department: d.id }) }, 'Hire someone here')));
  }));
}
/** A piece of work travelling between two people. */
function send(from, to) {
  const box = document.getElementById('couriers'), a = map?.at.get(from ?? null), b = map?.at.get(to ?? null);
  if (!box || !a || !b || a === b || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const up = a[1] > b[1], path = Math.abs(a[1] - b[1]) === 1 ? route(up ? b : a, up ? a : b) : `M${spot(a)[0]} ${spot(a)[1] + 40}L${spot(b)[0]} ${spot(b)[1] + 40}`, back = up && Math.abs(a[1] - b[1]) === 1;
  const el = h('i', { class: up ? 'report' : '', style: `offset-path:path("${path}")` }); box.append(el);
  el.animate([{ offsetDistance: back ? '100%' : '0%' }, { offsetDistance: back ? '0%' : '100%' }], { duration: 1100, easing: 'ease-in-out' }).finished.finally(() => el.remove());
}

// ---------- the frame ----------
const NAV = [['office', 'Office'], ['inbox', 'Needs you'], ['work', 'Work'], ['today', 'Today'], ['goals', 'Goals'], ['automations', 'Automations'], ['outside', 'Outside agents'], ['meetings', 'Meetings'], ['tryouts', 'Tryouts'], ['library', 'Library'], ['skills', 'Skills'], ['files', 'Files'], ['performance', 'Performance'], ['timeline', 'Timeline'], ['history', 'History'], ['access', 'Keys'], ['company', 'Company']];
export const NAMES = NAV;
export const boss = () => { const has = id => S.co.employees.filter(e => e.reportsTo === id).length; return [...S.co.employees].filter(e => !person(e.reportsTo)).sort((a, b) => has(b.id) - has(a.id))[0]; };
function tell() {
  const d = drafts.tell ||= {}, to = person(d.to) ? d.to : boss()?.id ?? '', set = (k, v) => { d[k] = v; draw(); };
  const give = async e => { e.preventDefault(); if (!to) return pop('hire'); const v = await act('POST', '/assignments', { to, title: d.title.trim().slice(0, 200), brief: d.title.trim().length > 200 ? d.title.trim() : '' }, `Given to ${nameOf(to)}.`); if (v) { delete drafts.tell; draw(); } };
  return h('form', { class: 'tell', key: 'tell', onsubmit: give },
    h('input', { id: 'tell-title', 'aria-label': 'What do you need done?', placeholder: S.co.employees.length ? 'What do you need done?' : 'Hire someone first, then tell them what you need', value: d.title || '', required: true, oninput: e => set('title', e.target.value) }),
    h('select', { id: 'tell-to', 'aria-label': 'Who should do it', value: to, onchange: e => set('to', e.target.value) }, S.co.employees.map(e => h('option', { value: e.id }, `to ${e.name}`))),
    h('button', { class: 'go' }, 'Give'), h('button', { type: 'button', class: 'plain', onclick: () => pop('assign', { title: d.title, to }) }, 'More options'));
}
function top() {
  const c = S.co, live = c.employees.filter(e => ['working', 'checking', 'needs-approval'].includes(e.activity)).length, b = c.budget;
  const state = c.halted ? 'Everyone is stopped.' : b.reached ? "This month's budget is used up, so nothing new will start." : `${live ? `${live} of ${c.employees.length} working` : c.employees.length ? 'Everyone is free' : 'Nobody works here yet'}. ${tokens(b.usedTokens)} tokens${b.usedCost ? `, ${money(b.usedCost)}` : ''} this month.`;
  return h('header', { key: 'top' }, h('div', { class: 'who' }, h('h1', null, c.settings.name || 'Your company'), h('p', { class: c.halted || b.reached ? 'warn' : '' }, state)),
    h('div', { class: 'row' }, h('button', { class: 'plain', onclick: () => pop('find') }, 'Find', h('kbd', null, /Mac|iP/.test(navigator.platform) ? '⌘K' : 'Ctrl K')), h('button', { class: 'plain', onclick: () => pop('hire') }, 'Hire'),
      c.halted ? h('button', { class: 'go', onclick: () => act('POST', '/unhalt', {}, 'Back to work.') }, 'Start everyone') : h('button', { class: 'stop', onclick: () => act('POST', '/halt', {}, 'Everyone has stopped.') }, 'Stop everyone')));
}
export function draw() {
  if (!S.co) { document.getElementById('app').textContent = S.offline || 'Opening the office…'; return; }
  const view = VIEWS[S.view] || VIEWS.office, n = inbox().length, app = h('div');
  document.title = `${n ? `(${n}) ` : ''}${S.co.settings.name || 'Command center'}`;
  app.append(h('nav', { key: 'nav', 'aria-label': 'Sections' }, NAV.map(([k, name]) => h('a', { href: `#${k}`, class: S.view === k ? 'here' : '', 'aria-current': S.view === k ? 'page' : null }, name, k === 'inbox' && n ? h('b', null, n) : null))),
    h('div', { class: 'main', key: 'main' }, top(), local?.banner ? local.banner(h) : null,
      S.offline ? h('p', { class: 'alarm', key: 'off' }, S.offline) : !S.co.hermes.ok ? h('p', { class: 'alarm', key: 'off' }, S.co.hermes.problem) : null, tell(),
      h('main', { key: S.view, class: `view ${S.view}` }, view.draw())));
  children(document.getElementById('app'), app);
  const models = h('datalist'); for (const m of new Set([...Object.keys(S.co.settings.prices), ...S.co.employees.flatMap(e => [e.model, e.backupModel])])) if (m) models.append(h('option', { value: m }));
  children(document.getElementById('models'), models);
  const side = h('div'); if (S.side) side.append(h('aside', { key: S.side.id, 'aria-label': 'Details' }, h('button', { class: 'x', 'aria-label': 'Close', onclick: close }, '×'), S.data.side && S.data.side.id === S.side.id ? (S.side.kind === 'employee' ? employeePanel(S.data.side) : assignmentPanel(S.data.side)) : h('p', { class: 'dim' }, 'Opening…')));
  children(document.getElementById('side'), side); document.body.classList.toggle('split', !!S.side);
  const over = h('div'); if (S.over) over.append(h('div', { class: 'veil', key: S.over.kind, onclick: e => { if (e.target === e.currentTarget) unpop(); } }, h('div', { class: `box ${S.over.kind}`, role: 'dialog', 'aria-modal': 'true' }, h('button', { class: 'x', 'aria-label': 'Close', onclick: unpop }, '×'), overlays[S.over.kind](S.over))));
  children(document.getElementById('over'), over);
}
/** The strip under the chart: what each busy person is writing right now. */
export function now() {
  const on = S.co.employees.filter(e => e.run); if (!on.length) return null;
  return h('section', { key: 'now' }, h('h2', null, 'Happening now'), h('div', { class: 'cards' }, on.map(e => { const a = work(e.assignment), l = S.live[e.run]; return h('button', { class: 'card now', key: e.run, onclick: () => open('assignment', e.assignment) },
    h('span', { class: 'row' }, portrait(e.id, 32), h('span', null, h('strong', null, e.name), ` ${e.activity === 'checking' ? 'is checking' : 'is on'} “${a?.title ?? ''}”`), h('small', null, lasting(e.runningFor))),
    h('p', { 'data-live': e.run }, l?.text.slice(-220) || (e.activity === 'needs-approval' ? 'Waiting for your OK.' : 'Thinking it through…')), l?.tool ? h('small', null, `Using ${l.tool.replace(/^mcp_company_|^mcp__company__/, '').replaceAll('_', ' ')}`) : null); })));
}

// ---------- start ----------
const centre = () => { const c = document.getElementById('chart'); if (c) c.scrollLeft = (c.scrollWidth - c.clientWidth) / 2; };
const turn = () => { const v = location.hash.slice(1); S.view = VIEWS[v] ? v : 'office'; window.scrollTo(0, 0); draw(); centre(); if (S.co) load(); };
addEventListener('hashchange', turn);
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pop('find'); }
  else if (e.key === 'Escape') { if (S.over) unpop(); else if (S.side) close(); }
  else if (!e.metaKey && !e.ctrlKey && !e.altKey && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !S.over) {
    if (e.key === '/') { e.preventDefault(); document.getElementById('tell-title')?.focus(); } else if (e.key === 'h') pop('hire'); else if (e.key === 'n') pop('assign');
  }
});
const start = kept => { if (kept?.drafts) Object.assign(drafts, kept.drafts); if (kept?.side) S.side = kept.side; turn(); refresh().then(centre); listen(); setInterval(() => { if (S.co?.employees.some(e => e.run)) later(); }, 10_000); };
window.claude?.hot?.snapshot?.(() => ({ drafts, side: S.side }));
draw(); (local?.ready ?? Promise.resolve()).then(() => window.claude?.hot?.ready ? window.claude.hot.ready(start) : start({}));
