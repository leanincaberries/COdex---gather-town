// The company's state, what needs a decision, and small views of a job, a person and the shelves.
// The layout around them is command.js; the 3D office behind them is scene.js.
import { employeeFields, formValues, fromForm } from './employee.js';
import { fullOf, isBusy, lineOf, stateOf } from './state.js';
import { LOOKS, children, clockTime, count, drafts, form, h, lasting, looks, money, prose, tokens, when } from './ui.js';

export const S = { co: null, offline: '', place: '', job: null, who: null, need: null, d: {}, live: {}, fold: {}, armed: null, extra: {} };
/** What a job and a person can also show, filled in by command.js from the pages. */
export const more = { job: () => null, files: () => null, plan: () => null, record: () => null, versions: () => null, copy: () => {}, options: () => {}, hire: () => {}, recruiter: () => null, limits: () => null, outside: () => {}, load: () => [] };
let paint = () => {};
export const onPaint = f => { paint = f; };
export const draw = () => paint();
const box = document.getElementById('toast'); let timer;
export function say(t, bad) { box.textContent = t; box.className = bad ? 'on bad' : 'on'; clearTimeout(timer); timer = setTimeout(() => { box.className = ''; }, bad ? 7000 : 2600); }
// `window.COMPANY` stands in for the server when the whole company runs inside the page.
const local = window.COMPANY;
export async function api(method, path, body) {
  if (local) return local.api(method, path, body || {});
  const get = method === 'GET' && body && Object.keys(body).length ? '?' + new URLSearchParams(body) : '';
  let r; try { r = await fetch('/api' + path + get, { method, headers: method === 'GET' ? {} : { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : JSON.stringify(body || {}) }); }
  catch { throw new Error("Can't reach the company server. Is it still running?"); }
  const v = await r.json().catch(() => ({})); if (!r.ok) throw new Error(v.error || `The server answered ${r.status}.`); return v;
}
export async function act(m, p, b, done) { try { const v = await api(m, p, b); if (done) say(done); await refresh(); return v || true; } catch (e) { say(e.message, true); return false; } }

export const person = id => S.co.employees.find(e => e.id === id);
export const nameOf = id => id == null ? 'You' : person(id)?.name ?? 'Someone who left';
export const work = id => S.co.assignments.find(a => a.id === id);
const COLORS = ['#a3283a', '#2f55a8', '#3f7a5d', '#b87a18', '#74407c', '#1f7480', '#a4502c', '#55607a'];
export const colorOf = d => COLORS[Math.max(0, S.co.departments.findIndex(x => x.id === d)) % COLORS.length];
export const boss = () => { const n = id => S.co.employees.filter(e => e.reportsTo === id).length; return S.co.employees.filter(e => !person(e.reportsTo)).sort((a, b) => !!a.connection - !!b.connection || n(b.id) - n(a.id))[0]; };
/** A small portrait: the same skin, hair and shirt as the figure at the desk. */
export function pic(id, size = 32) {
  const e = id && person(id), svg = (...x) => h('svg', { class: 'face', viewBox: '0 0 48 48', width: size, height: size, 'aria-hidden': 'true' }, x), p = (d, fill) => h('path', { d, fill });
  if (!e) return svg(h('circle', { cx: 24, cy: 24, r: 24, fill: '#d7a94b' }), p('M12 33l-3-17 8.500 6L24 11l6.500 11 8.500-6-3 17z', '#3a1c14'));
  const { skin, hair, style } = looks(e), shirt = colorOf(e.department), top = p('M13.500 21c-.8-9 4-13.500 10.500-13.500S35.300 12 34.500 21c-2-4.500-4-6.500-6.500-7-4 2-10 2-12 1.500-1.200 1.500-2 3-2.500 5.500z', hair);
  const back = { long: p('M12.500 22c-1-11 5-15 11.500-15s12.500 4 11.500 15l1 12H11.500z', hair), curly: h('g', { fill: hair }, [[15, 15], [20, 10], [28, 10], [33, 15], [13.5, 21], [34.5, 21]].map(([cx, cy]) => h('circle', { cx, cy, r: 5.5 }))), bun: h('circle', { cx: 24, cy: 6.500, r: 4.500, fill: hair }) }[style];
  return svg(h('circle', { cx: 24, cy: 24, r: 24, fill: '#ecdcb9' }), back, p('M7 48c0-10 7-14.500 17-14.500S41 38 41 48z', shirt), p('M20 28h8v6.500c-2 2.500-6 2.500-8 0z', skin), h('ellipse', { cx: 24, cy: 21, rx: 9.500, ry: 11, fill: skin }), style === 'bald' ? null : style === 'cap' ? p('M13.500 18c0-8 4.500-11.500 10.500-11.500S34.500 10 34.500 18l4 1.500v1.500l-25-1z', shirt) : top);
}
export const btn = (t, f, c = '') => h('button', { type: 'button', class: c, onclick: f }, t);
export const DOING = { idle: 'Free', working: 'Working', checking: 'Checking work', 'needs-approval': 'Needs your OK', 'has-question': 'Waiting on you', 'waiting-on-team': 'Waiting on the team', paused: 'Paused', 'off-hours': 'Off hours', arriving: 'Settling in', 'setup-problem': 'Setup problem' };
const STATUS = { queued: 'Waiting to start', running: 'In progress', waiting: 'With the team', blocked: 'Waiting on an answer', review: 'Being checked', done: 'Done', failed: 'Could not finish', cancelled: 'Stopped' };
export const over = a => ['done', 'failed', 'cancelled'].includes(a.status);
export const asked = a => a.forOwner || S.co.approvals.some(p => p.assignment === a.id);
export const status = a => asked(a) ? 'Needs you' : STATUS[a.status];
export const roots = () => S.co.assignments.filter(a => !a.parent && ['work', 'meeting'].includes(a.kind) && !a.title.startsWith('Judge: ') && a.status !== 'cancelled');
export const open = () => roots().filter(a => !over(a)).sort((a, b) => asked(b) - asked(a) || b.createdAt - a.createdAt);
export const finished = () => roots().filter(over).sort((a, b) => b.updatedAt - a.updatedAt);
export const kids = id => S.co.assignments.filter(a => a.parent === id);
export const busy = isBusy;
export function progress(a) { const k = kids(a.id); return a.status === 'done' ? 1 : k.length ? k.filter(x => x.status === 'done').length / k.length : a.steps.length ? a.step / a.steps.length : a.status === 'queued' ? 0 : .1; }
export const doing = e => { const a = e.assignment && work(e.assignment); return lineOf(e, a ? a.kind === 'chat' ? 'Answering you' : a.title : ''); };
/** What someone is writing at this moment. Updated in place as words arrive. */
export const live = (e, n = 120) => e.run ? h('p', { class: 'live', 'data-live': e.run, 'data-n': n }, S.live[e.run]?.slice(-n) || (isBusy(e) ? 'Thinking' : fullOf(e))) : null;

export function inbox() {
  const c = S.co, out = c.approvals.map(p => ({ kind: 'approval', id: p.id, item: p, who: p.employee, job: p.assignment }));
  for (const s of c.heldSkills || []) out.push({ kind: 'held', id: `${s.employee}-${s.id}`, item: s, who: s.employee });
  for (const a of c.assignments) if (a.forOwner) out.push({ kind: a.needs, id: a.id, item: a, who: a.to, job: a.id });
  for (const a of c.assignments) if (a.status === 'failed' && !a.parent && c.now - a.updatedAt < 3 * 864e5) out.push({ kind: 'failed', id: a.id, item: a, who: a.to, job: a.id });
  for (const e of c.employees) {
    if (e.setup === 'error') out.push({ kind: 'setup', id: e.id, item: e, who: e.id });
    if (e.quietFor > 600e3) out.push({ kind: 'quiet', id: e.run, item: e, who: e.id, job: e.assignment });
  }
  for (const s of c.suggestions) out.push({ kind: 'suggestion', id: s.id, item: s, who: s.by, job: s.assignment });
  return out;
}
/** The part of it that holds someone up. Ideas can wait. */
export const holding = () => inbox().filter(i => !['suggestion', 'held'].includes(i.kind));
/** One thing for the owner to settle: a headline, what they need to see, and the ways to answer. */
export function ask(i) {
  const a = i.item, n = nameOf(i.who), job = i.job && work(i.job), msg = (label, hint) => reply(`re-${i.id}`, label, t => act('POST', `/assignments/${a.id}/messages`, { body: t }, 'Sent.'), hint);
  const yes = (t, d) => btn(t, () => act('POST', `/assignments/${a.id}/approve`, {}, d), 'yes');
  const o = { who: i.who, job, tag: 'Decision' };
  switch (i.kind) {
    case 'approval': return { ...o, tag: 'Command', short: `${n} wants to run a command`, body: [h('pre', null, a.command), a.reason && h('p', null, `${a.reason.replace(/\.$/, '')}.`)], acts: [['once', 'Allow once', 'yes'], ['session', 'Allow for this job', ''], ['deny', 'Refuse', 'no']].map(([c, t, k]) => btn(t, () => act('POST', `/approvals/${a.id}`, { choice: c }, c === 'deny' ? 'Refused.' : 'Allowed.'), k)) };
    case 'plan': return { ...o, tag: 'Plan', short: `${n} has a plan for you to approve`, body: [prose(a.plan.summary), h('ol', { class: 'pieces' }, a.plan.pieces.map(p => h('li', null, pic(p.to, 28), h('div', null, h('strong', null, p.title), h('small', null, `${nameOf(p.to)}. Done when: ${p.done_when.replace(/\.$/, '')}.${p.after.length ? ` Starts after ${p.after.map(x => `part ${x}`).join(' and ')}.` : ''}`)))))], more: msg('Ask for changes', 'What should be different?'), acts: [yes('Approve and start', 'Started.')] };
    case 'question': return { ...o, tag: 'Question', short: `${n} has a question`, body: [prose(a.question)], more: msg('Answer', 'Your answer'), acts: /OK to go on\?$/.test(a.question) ? [yes('Yes, go on', 'Told them to go on.')] : [] };
    case 'signoff': return { ...o, tag: 'Sign-off', short: `${n} finished and wants your sign-off`, body: [prose(a.result)], more: msg('Send back', 'What should change?'), acts: [yes('Accept', 'Accepted.')] };
    case 'budget': return { ...o, tag: 'Limit', short: `${n} reached the token limit`, body: [h('p', null, 'This job has used what you allowed for it.')], acts: [yes('Allow as much again', 'Carrying on.')] };
    case 'suggestion': return { ...o, tag: 'Idea', short: a.kind === 'hire' ? `${n} suggests hiring ${a.data.name}` : a.kind === 'skill' ? `${n} suggests a skill: ${a.data.name}` : `${n} suggests a change`, body: [prose(a.why), prose(a.data.body || a.data.about || ''), a.data.workflow ? h('ol', { class: 'steps' }, a.data.workflow.map(s => h('li', null, s.do))) : null], acts: [btn(a.kind === 'hire' ? 'Add them' : 'Make the change', () => act('POST', `/suggestions/${a.id}`, { yes: true }, 'Done.'), 'yes'), btn('No thanks', () => act('POST', `/suggestions/${a.id}`, { yes: false }, 'Declined.'))] };
    case 'held': return { ...o, tag: 'Skill', short: a.action === 'create' ? `${n} wrote a new skill: ${a.name}` : `${n} wants to ${a.action === 'delete' ? 'delete' : 'change'} the skill ${a.name}`, body: [h('p', null, 'Read it first. If you save it, they follow it from their next turn.'), h('pre', null, a.text || `${a.action} ${a.name}`)], acts: [[true, 'Save the skill', 'yes'], [false, 'Throw it away', 'no']].map(([yes, t, k]) => btn(t, () => act('POST', `/employees/${a.employee}/held`, { skill: a.id, yes }, yes ? 'Saved.' : 'Thrown away.'), k)) };
    case 'quiet': return { ...o, tag: 'Quiet', short: `${n} has gone quiet`, body: [h('p', null, `Nothing has happened for ${lasting(a.quietFor)}. A long job can look like this, or they may be stuck.`)], acts: [btn('Interrupt and retry', async () => { if (await act('POST', `/employees/${a.id}/pause`, {})) act('POST', `/employees/${a.id}/resume`, {}, 'Starting that turn again.'); }, 'yes')] };
    case 'setup': return { ...o, tag: 'Problem', short: `${n} could not be set up`, body: [h('p', null, a.setupError)], acts: [btn('Try again', () => act('POST', `/employees/${a.id}/setup`, {}, 'Trying again.'), 'yes')] };
    default: return { ...o, tag: 'Problem', short: `${n} could not finish`, body: [h('p', null, a.error || 'Something went wrong.')], more: msg('Try again with this', 'Anything they should know'), acts: [] };
  }
}
export const askCard = (i, title = true) => { const k = ask(i); return h('article', { class: `ask ${i.kind}`, key: i.id }, title && h('header', null, pic(k.who, 36), h('div', null, h('h3', null, k.short), k.job && h('small', null, k.job.title))), k.body, h('div', { class: 'acts' }, k.acts), k.more); };

export const phone = matchMedia('(max-width: 899px)');
export function reply(id, label, send, hint) {
  const d = drafts[id] ||= {};
  return h('form', { class: 'reply', key: id, onsubmit: async e => { e.preventDefault(); const t = d.t?.trim(); if (!t) return; if (await send(t)) { delete drafts[id]; draw(); } } },
    h('input', { id, 'aria-label': hint, placeholder: hint, autocomplete: 'off', value: d.t || '', oninput: e => { d.t = e.target.value; } }), h('button', null, label));
}
/** The one box for handing out work. */
export function give(hint = 'What do you need done?', to0) {
  const d = drafts.give ||= {}, to = to0 ?? (person(d.to) ? d.to : boss()?.id);
  return h('form', { class: 'give', key: 'give', onsubmit: async e => { e.preventDefault(); const t = d.t?.trim(); if (!t) return; const a = await act('POST', '/assignments', { to, title: t.slice(0, 200), brief: t.length > 200 ? t : '' }, `Given to ${nameOf(to)}.`); if (a) { delete drafts.give; if (!phone.matches) pick('job', a.id); } } },
    h('input', { id: 'give', 'aria-label': hint, placeholder: hint, autocomplete: 'off', value: d.t || '', oninput: e => { d.t = e.target.value; } }),
    to0 ? null : h('select', { id: 'give-to', 'aria-label': 'Who should do it', value: to, onchange: e => { d.to = e.target.value; draw(); } }, S.co.employees.map(e => h('option', { value: e.id }, e.name))), h('button', { type: 'button', class: 'opts', title: 'Deadline, goal, who checks it, limits and model', disabled: !to, onclick: () => more.options({ title: d.t || '', to }) }, 'Options'), h('button', { class: 'yes', disabled: !to }, 'Give'));
}
/** The second press does it. */
export const sure = (key, t, again, f) => { const on = S.armed === key; return btn(on ? again : t, () => { if (on) { S.armed = null; f(); } else { S.armed = key; draw(); } }, on ? 'no' : ''); };
export const stopAll = () => S.co.halted ? btn('Start everyone', () => act('POST', '/unhalt', {}, 'Back to work.'), 'yes') : btn('Stop everyone', () => act('POST', '/halt', {}, 'Everyone has stopped.'), 'no');

// ---------- a job ----------
export function talk(a) {
  const said = { note: '', update: ' posted an update', question: ' asked', answer: ' answered', report: ' reported', changes: ' asked for changes' };
  const items = [...a.messages.filter(m => m.kind !== 'system').map(m => ({ at: m.at, id: `m${m.id}`, from: m.from, note: said[m.kind], body: m.body })), ...a.runs.filter(r => r.kind === 'work' && r.output && (a.kind === 'chat' || r.output !== a.result)).map(r => ({ at: r.endedAt, id: r.id, from: r.employee, note: '', body: r.output }))];
  if (a.kind === 'chat') items.push({ at: a.createdAt - 1, id: 'first', from: null, note: '', body: a.brief });
  return items.sort((x, y) => x.at - y.at);
}
export const bubble = m => h('div', { class: `msg ${m.from ? '' : 'mine'}`, key: m.id }, pic(m.from, 32), h('div', null, h('small', null, h('b', null, nameOf(m.from)), `${m.note || ''} ${when(m.at)}`), prose(m.body)));
export function jobView(a, { head = true } = {}) {
  const i = inbox().find(x => x.job === a.id && x.kind !== 'suggestion'), k = a.children, e = person(a.to), r = drafts['rate' + a.id] ||= {};
  return h('div', { class: 'job', key: a.id }, a.parent && btn(`Part of ${work(a.parent)?.title ?? 'a larger job'}`, () => pick('job', a.parent), 'link'), head && h('h2', null, a.title),
    h('p', { class: 'facts' }, btn(nameOf(a.to), () => pick('who', a.to), 'link'), h('span', { class: `pill ${asked(a) ? 'hot' : a.status}` }, status(a)), a.checked === 'passed' && h('span', { class: 'pill done' }, `Checked by ${nameOf(a.checker)}`), a.checked === 'disputed' && h('span', { class: 'pill hot' }, 'Checker disagreed'), a.tags.map(t => h('span', { class: 'pill' }, t)), a.due && h('span', { class: 'pill' }, `Due ${when(a.due)}`)),
    i && askCard(i), e?.assignment === a.id && live(e, 260), a.brief && h('div', { class: 'brief' }, prose(a.brief), a.doneWhen && h('p', null, h('b', null, 'Done when: '), a.doneWhen)),
    a.steps.length ? h('ol', { class: 'steps' }, a.steps.map((s, n) => h('li', { class: n < a.step || over(a) ? 'past' : n === a.step ? 'here' : '' }, s.do))) : null,
    k.length ? h('div', { class: 'parts' }, h('h4', null, a.kind === 'meeting' ? 'Who spoke' : 'Parts'), k.map(jobRow)) : null,
    a.result && a.status === 'done' && h('div', { class: 'result' }, h('h4', null, 'Result'), prose(a.result)),
    a.files.length ? h('div', { class: 'sheet' }, h('h4', null, 'Files'), more.files(a.files)) : null,
    a.kind !== 'chat' && a.messages.length ? h('details', { key: 'said' }, h('summary', null, `Conversation (${a.messages.length})`), h('div', { class: 'said' }, talk(a).map(bubble))) : null,
    a.status === 'done' && !a.parent ? h('div', { class: 'stars', role: 'group', 'aria-label': 'Your rating' }, h('small', null, a.rating ? 'Your rating' : 'How was it?'), [1, 2, 3, 4, 5].map(n => btn(n <= (r.n ?? a.rating ?? 0) ? '★' : '☆', () => { r.n = n; act('POST', `/assignments/${a.id}/rate`, { rating: n, feedback: a.feedback || '' }, 'Rated.'); }))) : null,
    a.status === 'done' && !a.parent && a.rating ? reply(`learn-${a.id}`, 'Save', t => act('POST', `/assignments/${a.id}/rate`, { rating: a.rating, feedback: t }, `${nameOf(a.to)} will remember that.`), a.feedback || 'What should they remember next time?') : null,
    h('div', { class: 'acts' }, !over(a) && sure('stop' + a.id, 'Stop this job', 'Press again to stop it', () => act('POST', `/assignments/${a.id}/stop`, {}, 'Stopped.')), h('small', null, `${count(a.runs.length, 'turn')}, ${tokens(a.usedTokens ?? a.runs.reduce((n, x) => n + x.inputTokens + x.outputTokens, 0))} tokens`)),
    !i && reply(`note-${a.id}`, over(a) ? 'Reopen' : 'Send', t => act('POST', `/assignments/${a.id}/messages`, { body: t }, 'Sent.'), over(a) ? 'Ask for more, and it opens again' : `Tell ${nameOf(a.to)} something`),
    a.kind !== 'chat' && h('div', { class: 'sheet extra', key: 'more' }, more.job(a, i)));
}
export const jobRow = a => h('button', { type: 'button', class: `jobrow ${S.job === a.id ? 'on' : ''}`, key: a.id, onclick: () => pick('job', a.id) }, pic(a.to, 28), h('span', null, h('b', null, a.title), h('small', null, `${nameOf(a.to)}. ${over(a) && a.status === 'done' ? `Done ${when(a.updatedAt)}` : status(a)}`)), over(a) ? null : h('i', { class: 'bar' }, h('i', { style: `width:${progress(a) * 100}%` })));

// ---------- a person ----------
/** Settings in small groups. Each says what it is set to now, and opens to change it. */
const TRUST = { close: 'You approve everything', standard: 'You approve plans', free: 'Goes ahead alone' };
const GROUPS = [
  ['place', 'Role and boss', ['name', 'title', 'department', 'reportsTo', 'checkedBy'], e => `Reports to ${person(e.reportsTo) ? nameOf(e.reportsTo) : 'you'}${e.checkedBy ? `, checked by ${nameOf(e.checkedBy)}` : ''}`],
  ['steps', 'Workflow', ['workflow'], e => e.workflow.length ? `${count(e.workflow.length, 'step')}: ${e.workflow[0].do}` : 'No set steps'],
  ['ways', 'Instructions and freedom', ['about', 'trust'], e => `${TRUST[e.trust]}${e.about ? `. ${e.about}` : ''}`],
  ['system', 'Runs on', ['connection'], e => systemOf(e)?.name || 'Hermes'],
  ['model', 'AI model and limits', ['model', 'provider', 'effort', 'backupModel', 'backupProvider', 'monthlyTokens'], e => `${e.model || (e.connection ? `Set in ${systemOf(e).name}` : "Hermes's usual model")}${e.backupModel ? `, then ${e.backupModel}` : ''}`],
  ['tools', 'Tools and skills', ['skills', 'limitTools', 'tools'], e => `${e.connection ? `Tools are set in ${systemOf(e).name}` : e.tools ? count(e.tools.length, 'tool group') : "Hermes's usual tools"}${e.skills.length ? `, trained in ${S.co.skills.filter(s => e.skills.includes(s.id)).map(s => s.name).join(', ')}` : ''}`],
  ['hours', 'Working hours', ['shift', 'days', 'from', 'until'], e => e.hours ? `${count(e.hours.days.length, 'day')} a week, ${e.hours.from} to ${e.hours.to}` : 'Any time'],
];
export const systemOf = e => S.co.connections?.find(c => c.id === e.connection);
const LOOK = e => h('div', null, ['skin', 'hair'].map(k => h('div', { class: 'swatches', role: 'group', 'aria-label': k === 'skin' ? 'Skin' : 'Hair colour' }, LOOKS[k].map(c => h('button', { type: 'button', style: `background:${c}`, 'aria-pressed': String(looks(e)[k] === c), 'aria-label': `${k} ${c}`, onclick: () => act('PATCH', `/employees/${e.id}`, { appearance: { ...e.appearance, [k]: c } }) })))), h('div', { class: 'picks' }, LOOKS.style.map(s => h('button', { type: 'button', class: 'pickone', 'aria-pressed': String(looks(e).style === s), onclick: () => act('PATCH', `/employees/${e.id}`, { appearance: { ...e.appearance, style: s } }) }, s[0].toUpperCase() + s.slice(1)))));
export function setup(e) {
  const all = employeeFields(S.co, S.d.roles, e.id), shown = S.extra.group, old = S.d.chat?.of === e.id ? S.d.chat.versions : null;
  const fold = (key, name, now, body) => h('section', { class: `fold ${shown === key ? 'on' : ''}`, key }, h('button', { type: 'button', 'aria-expanded': String(shown === key), onclick: () => { S.extra.group = shown === key ? '' : key; draw(); } }, h('b', null, name), h('small', null, now)), shown === key ? body() : null);
  return h('div', { class: 'setup' }, GROUPS.map(([key, name, fields, now]) => fold(key, name, now(e), () => { const id = `set-${key}-${e.id}`; return form(id, all.filter(f => fields.includes(f[0])), formValues(e), v => act('PATCH', `/employees/${e.id}`, fromForm(v, { ...formValues(e), ...drafts[id] }), 'Saved. It applies from their next turn.'), { redraw: draw, also: key === 'system' ? [S.co.connections?.length ? null : h('p', { class: 'dim wide' }, 'Only Hermes is set up. Connect another system to move them there.'), more.limits((drafts[id] || {}).connection ?? e.connection), btn('Outside agents', () => more.outside(), 'link wide')] : null }); })),
    fold('looks', 'Looks', 'Skin, hair and style', () => LOOK(e)),
    old?.length ? fold('back', 'Earlier setups', `${count(old.length, 'saved version')} to go back to`, () => h('div', { class: 'sheet' }, more.versions({ id: e.id, versions: old }))) : null,
    h('div', { class: 'acts' }, e.state === 'paused' ? btn('Bring back', () => act('POST', `/employees/${e.id}/resume`, {}, `${e.name} is back.`), 'yes') : btn('Pause', () => act('POST', `/employees/${e.id}/pause`, {}, `${e.name} is paused.`)), btn('Make a copy', () => more.copy(e)), sure('fire' + e.id, 'Let go', `Press again to let ${e.name} go`, async () => { if (await act('POST', `/employees/${e.id}/fire`, {}, `${e.name} has left. Their history stays.`)) pick(); })));
}
const learned = e => { const list = S.d.chat?.of === e.id ? S.d.chat.lessons : []; return h('div', null, h('p', { class: 'dim' }, `${e.name} reads these before every job.`), h('ul', { class: 'shelf' }, list.map(l => h('li', { key: l.id }, h('div', null, l.body, h('small', null, l.from === 'owner' ? 'From you' : 'Learned on the job')), btn('Forget', () => act('DELETE', `/lessons/${l.id}`, {}, 'Forgotten.'), 'link')))), reply(`teach-${e.id}`, 'Teach', t => act('POST', `/employees/${e.id}/lessons`, { body: t }, 'They will remember.'), 'Something to always do, or never do')); };
export const chatOf = e => { const t = S.d.chat?.of === e.id ? S.d.chat : null; return h('div', { class: 'chat' }, t?.thread ? talk(t.thread).map(bubble) : h('p', { class: 'dim' }, `Ask ${e.name} anything. They remember this conversation.`), t?.thread && e.assignment === t.thread.id && live(e, 300)); };
export const chatBox = e => reply(`chat-${e.id}`, 'Send', t => act('POST', `/employees/${e.id}/chat`, { body: t }), `Message ${e.name}`);
const stateLine = e => { const s = stateOf(e), m = e.mixing; return h('div', { class: 'state', key: 'state', 'data-tone': s.tone }, h('p', null, h('b', null, s.label), s.why ? h('small', null, s.why) : null), m ? h('details', null, h('summary', null, m.level === 'both' ? 'Reads outside content and can act on it' : 'What they can do can\'t be seen from here'), h('p', null, m.note)) : null); };
export function personView(e, visit) {
  const t = S.extra.tab || 'setup', mine = roots().concat(S.co.assignments.filter(a => a.parent && !['turn', 'consult'].includes(a.kind))).filter(a => a.to === e.id).sort((a, b) => over(a) - over(b) || b.updatedAt - a.updatedAt).slice(0, 8), now = e.assignment && work(e.assignment);
  return h('div', { class: 'person', key: e.id }, h('header', null, pic(e.id, 60), h('div', null, h('h2', null, e.name), h('p', null, e.title || 'No role yet'), h('small', null, `Reports to ${person(e.reportsTo) ? nameOf(e.reportsTo) : 'you'}. ${tokens(e.usedTokens)} tokens this month.${e.connection ? ` Works through ${systemOf(e).name}.` : ''}`)), visit && btn('Go to desk', visit, 'small')), stateLine(e),
    inbox().filter(i => i.who === e.id).slice(0, 1).map(i => h('div', { class: 'paper' }, askCard(i))), now && now.kind !== 'chat' ? h('div', { class: 'now' }, jobRow(now), live(e, 160)) : null,
    e.pauseReason === 'limit' && h('p', { class: 'warn' }, "Paused: this month's token limit is used up. Raise it under AI model and limits."),
    h('div', { class: 'tabs' }, [['setup', 'Settings'], ['work', 'Work'], ['talk', 'Talk'], ['learned', 'Learned'], ['record', 'Record']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(t === k), onclick: () => { S.extra.tab = k; draw(); if (k === 'record') load(); } }, n))),
    h('div', { key: t, class: 'tab' }, t === 'talk' ? [chatOf(e), chatBox(e)] : t === 'work' ? [give(`Give ${e.name} a job`, e.id), mine.map(jobRow)] : t === 'learned' ? learned(e) : t === 'record' ? h('div', { class: 'sheet' }, S.d.record?.of === e.id ? more.record(e, S.d.record.perf.people.find(x => x.id === e.id), S.d.record.log) : h('p', { class: 'dim' }, 'Opening')) : setup(e)));
}

// ---------- hiring and the shelves ----------
const NAMES = ['Iris', 'Hugo', 'Nell', 'Omar', 'June', 'Theo', 'Vera', 'Kofi', 'Lena', 'Raj', 'Mina', 'Otto', 'Suri', 'Paul', 'Zoe', 'Ines', 'Dov', 'Maeve', 'Tariq', 'Wren'];
export function hire() {
  const r = S.d.roles, d = drafts.quick ||= {}; if (S.extra.hire) { d.dep = S.extra.hire; S.extra.hire = null; } if (!r) return h('p', null, 'Opening');
  const dep = S.co.departments.some(x => x.id === d.dep) ? d.dep : S.co.departments[0]?.id, name = d.name ?? NAMES.find(n => !S.co.employees.some(e => e.name === n)) ?? '', to = person(d.boss) || d.boss === '' ? d.boss : boss()?.id ?? '';
  const bring = async x => { const { key, ...rest } = x, e = await act('POST', '/employees', { ...rest, name: (drafts.quick?.name ?? name).trim() || x.title || 'New hire', department: dep, reportsTo: to || null }, 'They are settling in.'); if (e) { delete drafts.quick; pick('who', e.id); S.extra.tab = 'setup'; draw(); } };
  const sel = (id, label, value, k, list) => h('label', null, h('span', null, label), h('select', { id, value, onchange: e => { d[k] = e.target.value; draw(); } }, list.map(([v, n]) => h('option', { value: v }, n))));
  const tile = x => btn([h('b', null, x.title), h('small', null, x.about.split('. ')[0].replace(/\.$/, '') + '.')], () => bring(x)), here = S.co.departments.find(x => x.id === dep)?.name, near = r.roles.filter(x => x.department === here);
  return h('div', { class: 'hire', key: 'hire' }, h('h2', null, 'Add an agent'), more.recruiter(d, dep), h('h3', { class: 'or' }, 'Or pick one yourself'), h('div', { class: 'fields' }, h('label', null, h('span', null, 'Name'), h('input', { id: 'quick-name', autocomplete: 'off', value: name, oninput: e => { d.name = e.target.value; } })), sel('quick-dep', 'Department', dep, 'dep', S.co.departments.map(x => [x.id, x.name])), sel('quick-boss', 'Reports to', to, 'boss', [['', 'You'], ...S.co.employees.filter(e => !e.connection).map(e => [e.id, e.name])])),
    h('p', { class: 'dim' }, 'What do they do? You can change everything about them afterwards.'),
    h('div', { class: 'roles' }, near.map(tile), btn([h('b', null, 'Something else'), h('small', null, 'Start blank and describe the job yourself.')], () => bring({ title: '', about: '' })), btn([h('b', null, 'Set everything up first'), h('small', null, 'Workflow, model, tools, hours and limits, all on one form.')], () => more.hire({ tab: 'form', department: dep })), btn([h('b', null, 'An agent from another system'), h('small', null, 'CrewAI, LangGraph, OpenAI, Ollama and others.')], () => more.outside())), h('details', null, h('summary', null, 'Every role'), h('div', { class: 'roles' }, r.roles.filter(x => !near.includes(x)).map(tile))),
    h('h3', null, 'Or a whole team'), h('div', { class: 'roles' }, r.teams.map(t => btn([h('b', null, t.name), h('small', null, t.about)], async () => { if (await act('POST', '/teams', { team: t.key }, 'They are settling in.')) pick(); }))));
}
/** Turn an empty desk section into a department, then hire into it. */
export function newDepartment() {
  const key = S.extra.section, name = S.extra.halls?.find(([k]) => k === key)?.[1];
  return h('div', { class: 'hire', key: 'section' }, h('h2', null, `Use ${name} for`), h('p', { class: 'dim' }, 'Give the department a name. You can rename it or move it later under Organization in the menu.'), reply('new-section', 'Create', async t => { const d = await act('POST', '/departments', { name: t, building: key }, 'Created.'); if (d) { S.extra.from = d.id; pick('place', 'hire'); } return d; }, 'Department name'));
}

// ---------- staying up to date ----------
export function pick(kind, id) { S.job = kind === 'job' ? id : null; S.who = kind === 'who' ? id : null; S.place = kind === 'place' ? id : ''; S.armed = null; if (kind === 'who') { S.extra.tab = 'setup'; S.extra.group = ''; } S.sheet = kind ? 'side' : S.sheet; draw(); return load(); }
export async function load() {
  const { job, who } = S, get = (k, p, q) => api('GET', p, q).then(v => { S.d[k] = v; }, e => say(e.message, true)), want = more.load();
  if (!S.d.roles) want.push(get('roles', '/roles')); const list = document.getElementById('models'); if (list) children(list, h('datalist', null, [...new Set([...Object.keys(S.co.settings.prices), ...S.co.employees.flatMap(e => [e.model, e.backupModel])])].filter(Boolean).map(m => h('option', { value: m }))));
  if (job) want.push(get('job', `/assignments/${job}`));
  if (who) want.push(api('GET', `/employees/${who}`).then(async e => { S.d.chat = { of: who, lessons: e.lessons, versions: e.versions, thread: e.chat ? await api('GET', `/assignments/${e.chat}`) : null }; }, () => {}));
  if (who && S.extra.tab === 'record') want.push(Promise.all([api('GET', '/performance', { days: 14 }), api('GET', '/history', { employee: who })]).then(([perf, log]) => { S.d.record = { of: who, perf, log }; }, e => say(e.message, true)));
  await Promise.all(want); draw();
}
let going = null, again = false;
export async function refresh() { if (going) { again = true; return going; } going = (async () => { do { again = false; try { S.co = await api('GET', '/company'); S.offline = ''; } catch (e) { S.offline = e.message; return draw(); } await load(); } while (again); })(); try { await going; } finally { going = null; } }
let soon; const later = () => { soon ||= setTimeout(() => { soon = 0; refresh(); }, 200); };
let hand = () => {};
/** Called when work changes hands: hand(from, to), with null for the owner. */
export const onHand = f => { hand = f; };
function heard(e) {
  if (e.type === 'assignment.queued' && !e.data.from) hand(e.data.by, e.employee);
  if (e.type === 'message' && e.data.kind === 'report') hand(e.employee, e.data.to);
  if (e.type === 'assignment.done' && !work(e.assignment)?.parent) hand(e.employee, null);
  later();
}
function typed(t) { S.live[t.run] = ((S.live[t.run] || '') + t.text).slice(-600); for (const el of document.querySelectorAll(`[data-live="${t.run}"]`)) el.textContent = S.live[t.run].slice(-el.dataset.n); }
export async function begin() {
  await local?.ready; await refresh();
  if (local) local.listen(heard, typed);
  else { const es = new EventSource('/api/events'); es.onmessage = m => heard(JSON.parse(m.data)); es.addEventListener('text', m => typed(JSON.parse(m.data))); es.onopen = () => { if (S.offline) refresh(); }; es.onerror = () => { S.offline = 'The connection dropped. Trying again.'; draw(); }; }
  setInterval(() => { if (S.offline || S.co?.employees.some(e => e.run)) later(); }, 8000);
}
export const theJob = () => S.d.job?.id === S.job ? S.d.job : null;
export { children, clockTime, count, drafts, looks, h, lasting, money, prose, tokens, when };
