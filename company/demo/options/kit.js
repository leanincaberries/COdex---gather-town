// What all five layouts share: the company's state, what needs a decision, and small views of
// a job, a person and the shelves. Each layout decides where these go.
import { children, count, drafts, face, h, lasting, money, prose, tokens, when } from './ui.js';

export const S = { co: null, view: 'focus', place: '', job: null, who: null, need: null, d: {}, live: {}, armed: null, extra: {} };
let paint = () => {};
export const onPaint = f => { paint = f; };
export const draw = () => paint();
const box = document.getElementById('toast'); let timer;
export function say(t, bad) { box.textContent = t; box.className = bad ? 'on bad' : 'on'; clearTimeout(timer); timer = setTimeout(() => { box.className = ''; }, bad ? 7000 : 2600); }
export const api = (m, p, b) => window.COMPANY.api(m, p, b || {});
export async function act(m, p, b, done) { try { const v = await api(m, p, b); if (done) say(done); await refresh(); return v || true; } catch (e) { say(e.message, true); return false; } }

export const person = id => S.co.employees.find(e => e.id === id);
export const nameOf = id => id == null ? 'You' : person(id)?.name ?? 'Someone who left';
export const work = id => S.co.assignments.find(a => a.id === id);
const COLORS = ['#d8423a', '#2f6fd6', '#e08a00', '#8a4fc4', '#0b8f7d', '#c9447f'];
export const colorOf = d => COLORS[Math.max(0, S.co.departments.findIndex(x => x.id === d)) % COLORS.length];
export const boss = () => { const n = id => S.co.employees.filter(e => e.reportsTo === id).length; return S.co.employees.filter(e => !person(e.reportsTo)).sort((a, b) => n(b.id) - n(a.id))[0]; };
export const pic = (id, size = 32) => { const e = id && person(id); return e ? face(e, colorOf(e.department), size) : h('svg', { class: 'face', viewBox: '0 0 16 16', width: size, height: size, 'aria-hidden': 'true' }, h('path', { d: 'M8 1l2 4 4-2-1 6H3L2 3l4 2z', fill: '#f2b632' }), h('rect', { x: 3, y: 10, width: 10, height: 5, fill: '#f2b632' })); };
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
export const busy = e => ['working', 'checking', 'needs-approval'].includes(e.activity);
export function progress(a) { const k = kids(a.id); return a.status === 'done' ? 1 : k.length ? k.filter(x => x.status === 'done').length / k.length : a.steps.length ? a.step / a.steps.length : a.status === 'queued' ? 0 : .1; }
export const doing = e => { const a = e.assignment && work(e.assignment); return a ? a.kind === 'chat' ? 'Answering you' : a.title : inbox().some(i => i.who === e.id) ? 'Waiting on you' : DOING[e.activity]; };
/** What someone is writing at this moment. Updated in place as words arrive. */
export const live = (e, n = 120) => e.run ? h('p', { class: 'live', 'data-live': e.run, 'data-n': n }, S.live[e.run]?.slice(-n) || (e.activity === 'needs-approval' ? 'Waiting for your OK' : 'Thinking')) : null;

export function inbox() {
  const c = S.co, out = c.approvals.map(p => ({ kind: 'approval', id: p.id, item: p, who: p.employee, job: p.assignment }));
  for (const a of c.assignments) if (a.forOwner) out.push({ kind: a.needs, id: a.id, item: a, who: a.to, job: a.id });
  for (const a of c.assignments) if (a.status === 'failed' && !a.parent && c.now - a.updatedAt < 3 * 864e5) out.push({ kind: 'failed', id: a.id, item: a, who: a.to, job: a.id });
  for (const s of c.suggestions) out.push({ kind: 'suggestion', id: s.id, item: s, who: s.by, job: s.assignment });
  return out;
}
/** One thing for the owner to settle: a headline, what they need to see, and the ways to answer. */
export function ask(i) {
  const a = i.item, n = nameOf(i.who), job = i.job && work(i.job), msg = (label, hint) => reply(`re-${i.id}`, label, t => act('POST', `/assignments/${a.id}/messages`, { body: t }, 'Sent.'), hint);
  const yes = (t, d) => btn(t, () => act('POST', `/assignments/${a.id}/approve`, {}, d), 'yes');
  const o = { who: i.who, job, tag: 'Decision' };
  switch (i.kind) {
    case 'approval': return { ...o, tag: 'Command', short: `${n} wants to run a command`, body: [h('pre', null, a.command), a.reason && h('p', null, `${a.reason}.`)], acts: [['once', 'Allow once', 'yes'], ['session', 'Allow for this job', ''], ['deny', 'Refuse', 'no']].map(([c, t, k]) => btn(t, () => act('POST', `/approvals/${a.id}`, { choice: c }, c === 'deny' ? 'Refused.' : 'Allowed.'), k)) };
    case 'plan': return { ...o, tag: 'Plan', short: `${n} has a plan for you to approve`, body: [prose(a.plan.summary), h('ol', { class: 'pieces' }, a.plan.pieces.map(p => h('li', null, pic(p.to, 28), h('div', null, h('strong', null, p.title), h('small', null, `${nameOf(p.to)}. Done when: ${p.done_when.replace(/\.$/, '')}.${p.after.length ? ` Starts after ${p.after.map(x => `part ${x}`).join(' and ')}.` : ''}`)))))], more: msg('Ask for changes', 'What should be different?'), acts: [yes('Approve and start', 'Started.')] };
    case 'question': return { ...o, tag: 'Question', short: `${n} has a question`, body: [prose(a.question)], more: msg('Answer', 'Your answer'), acts: /OK to go on\?$/.test(a.question) ? [yes('Yes, go on', 'Told them to go on.')] : [] };
    case 'signoff': return { ...o, tag: 'Sign-off', short: `${n} finished and wants your sign-off`, body: [prose(a.result)], more: msg('Send back', 'What should change?'), acts: [yes('Accept', 'Accepted.')] };
    case 'budget': return { ...o, tag: 'Limit', short: `${n} reached the token limit`, body: [h('p', null, 'This job has used what you allowed for it.')], acts: [yes('Allow as much again', 'Carrying on.')] };
    case 'suggestion': return { ...o, tag: 'Idea', short: a.kind === 'hire' ? `${n} suggests hiring ${a.data.name}` : a.kind === 'skill' ? `${n} suggests a new skill` : `${n} suggests a change`, body: [a.kind === 'skill' && h('p', null, h('strong', null, a.data.name)), prose(a.why), prose(a.data.body || a.data.about || '')], acts: [btn(a.kind === 'hire' ? 'Hire them' : 'Make the change', () => act('POST', `/suggestions/${a.id}`, { yes: true }, 'Done.'), 'yes'), btn('No thanks', () => act('POST', `/suggestions/${a.id}`, { yes: false }, 'Declined.'))] };
    default: return { ...o, tag: 'Problem', short: `${n} could not finish`, body: [h('p', null, a.error || 'Something went wrong.')], more: msg('Try again with this', 'Anything they should know'), acts: [] };
  }
}
export const askCard = (i, title = true) => { const k = ask(i); return h('article', { class: `ask ${i.kind}`, key: i.id }, title && h('header', null, pic(k.who, 36), h('div', null, h('h3', null, k.short), k.job && h('small', null, k.job.title))), k.body, h('div', { class: 'acts' }, k.acts), k.more); };

export function reply(id, label, send, hint) {
  const d = drafts[id] ||= {};
  return h('form', { class: 'reply', key: id, onsubmit: async e => { e.preventDefault(); const t = d.t?.trim(); if (!t) return; if (await send(t)) { delete drafts[id]; draw(); } } },
    h('input', { id, 'aria-label': hint, placeholder: hint, autocomplete: 'off', value: d.t || '', oninput: e => { d.t = e.target.value; } }), h('button', null, label));
}
/** The one box for handing out work. */
export function give(hint = 'What do you need done?', to0) {
  const d = drafts.give ||= {}, to = to0 ?? (person(d.to) ? d.to : boss()?.id);
  return h('form', { class: 'give', key: 'give', onsubmit: async e => { e.preventDefault(); const t = d.t?.trim(); if (!t) return; const a = await act('POST', '/assignments', { to, title: t.slice(0, 200), brief: t.length > 200 ? t : '' }, `Given to ${nameOf(to)}.`); if (a) { delete drafts.give; S.job = a.id; load(); draw(); } } },
    h('input', { id: 'give', 'aria-label': hint, placeholder: hint, autocomplete: 'off', value: d.t || '', oninput: e => { d.t = e.target.value; } }),
    to0 ? null : h('select', { id: 'give-to', 'aria-label': 'Who should do it', value: to, onchange: e => { d.to = e.target.value; draw(); } }, S.co.employees.map(e => h('option', { value: e.id }, e.name))), h('button', { class: 'yes' }, 'Give'));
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
    h('p', { class: 'facts' }, btn(nameOf(a.to), () => pick('who', a.to), 'link'), h('span', { class: `pill ${asked(a) ? 'hot' : a.status}` }, status(a)), a.checked === 'passed' && h('span', { class: 'pill done' }, `Checked by ${nameOf(a.checker)}`), a.due && h('span', { class: 'pill' }, `Due ${when(a.due)}`)),
    i && askCard(i), e?.assignment === a.id && live(e, 260), a.brief && h('div', { class: 'brief' }, prose(a.brief), a.doneWhen && h('p', null, h('b', null, 'Done when: '), a.doneWhen)),
    a.steps.length ? h('ol', { class: 'steps' }, a.steps.map((s, n) => h('li', { class: n < a.step || over(a) ? 'past' : n === a.step ? 'here' : '' }, s.do))) : null,
    k.length ? h('div', { class: 'parts' }, h('h4', null, a.kind === 'meeting' ? 'Who spoke' : 'Parts'), k.map(jobRow)) : null,
    a.result && a.status === 'done' && h('div', { class: 'result' }, h('h4', null, 'Result'), prose(a.result)),
    a.files.length ? h('div', null, h('h4', null, 'Files'), a.files.map(f => h('details', { key: f.id, ontoggle: x => { if (x.target.open && !S.d['f' + f.id]) api('GET', `/files/${f.id}`).then(v => { S.d['f' + f.id] = v; draw(); }); } }, h('summary', null, f.name, ' ', h('small', null, `${nameOf(f.author)}, version ${f.version}`)), S.d['f' + f.id] ? prose(S.d['f' + f.id].content) : h('p', null, 'Opening')))) : null,
    a.status === 'done' && !a.parent ? h('div', { class: 'stars', role: 'group', 'aria-label': 'Your rating' }, h('small', null, a.rating ? 'Your rating' : 'How was it?'), [1, 2, 3, 4, 5].map(n => btn(n <= (r.n ?? a.rating ?? 0) ? '★' : '☆', () => { r.n = n; act('POST', `/assignments/${a.id}/rate`, { rating: n, feedback: a.feedback || '' }, 'Rated.'); }))) : null,
    h('div', { class: 'acts' }, !over(a) && sure('stop' + a.id, 'Stop this job', 'Press again to stop it', () => act('POST', `/assignments/${a.id}/stop`, {}, 'Stopped.')), h('small', null, `${count(a.runs.length, 'turn')}, ${tokens(a.usedTokens ?? a.runs.reduce((n, x) => n + x.inputTokens + x.outputTokens, 0))} tokens`)),
    !i && reply(`note-${a.id}`, over(a) ? 'Reopen' : 'Send', t => act('POST', `/assignments/${a.id}/messages`, { body: t }, 'Sent.'), over(a) ? 'Ask for more, and it opens again' : `Tell ${nameOf(a.to)} something`));
}
export const jobRow = a => h('button', { type: 'button', class: `jobrow ${S.job === a.id ? 'on' : ''}`, key: a.id, onclick: () => pick('job', a.id) }, pic(a.to, 28), h('span', null, h('b', null, a.title), h('small', null, `${nameOf(a.to)}. ${over(a) && a.status === 'done' ? `Done ${when(a.updatedAt)}` : status(a)}`)), over(a) ? null : h('i', { class: 'bar' }, h('i', { style: `width:${progress(a) * 100}%` })));

// ---------- a person ----------
const change = (e, k, label, options) => h('label', null, h('span', null, label), h('select', { id: `${k}-${e.id}`, value: e[k] ?? '', onchange: x => act('PATCH', `/employees/${e.id}`, { [k]: x.target.value || (['reportsTo', 'checkedBy'].includes(k) ? null : '') }, 'Saved. It applies from their next turn.') }, options.map(([v, n]) => h('option', { value: v ?? '' }, n))));
export function setup(e) {
  const others = none => [[null, none], ...S.co.employees.filter(x => x.id !== e.id).map(x => [x.id, x.name])], models = [...new Set([...Object.keys(S.co.settings.prices), e.model].filter(Boolean))];
  return h('div', { class: 'setup' }, change(e, 'reportsTo', 'Reports to', others('You')), change(e, 'department', 'Department', S.co.departments.map(d => [d.id, d.name])), change(e, 'model', 'Model', [['', "Hermes's usual model"], ...models.map(m => [m, m])]), change(e, 'checkedBy', 'Work is checked by', others('Nobody')), change(e, 'trust', 'Freedom', [['close', 'I approve everything'], ['standard', 'I approve plans'], ['free', 'Goes ahead alone']]),
    e.workflow.length ? h('div', { class: 'wide' }, h('span', null, 'How they work'), h('ol', { class: 'steps' }, e.workflow.map(s => h('li', null, s.do, s.ask ? ' Then asks you.' : '')))) : null,
    h('div', { class: 'acts wide' }, e.state === 'paused' ? btn('Bring back', () => act('POST', `/employees/${e.id}/resume`, {}, `${e.name} is back.`), 'yes') : btn('Pause', () => act('POST', `/employees/${e.id}/pause`, {}, `${e.name} is paused.`))));
}
export const chatOf = e => { const t = S.d.chat?.of === e.id ? S.d.chat : null; return h('div', { class: 'chat' }, t?.thread ? talk(t.thread).map(bubble) : h('p', { class: 'dim' }, `Ask ${e.name} anything. They remember this conversation.`), t?.thread && e.assignment === t.thread.id && live(e, 300)); };
export const chatBox = e => reply(`chat-${e.id}`, 'Send', t => act('POST', `/employees/${e.id}/chat`, { body: t }), `Message ${e.name}`);
export function personView(e, tabs = true) {
  const t = S.extra.tab || 'talk', mine = roots().concat(S.co.assignments.filter(a => a.parent && !['turn', 'consult'].includes(a.kind))).filter(a => a.to === e.id).sort((a, b) => over(a) - over(b) || b.updatedAt - a.updatedAt).slice(0, 8);
  return h('div', { class: 'person', key: e.id }, h('header', null, pic(e.id, 64), h('div', null, h('h2', null, e.name), h('p', null, e.title), h('small', null, `${doing(e)}. ${tokens(e.usedTokens)} tokens this month.`))), inbox().filter(i => i.who === e.id).slice(0, 1).map(i => askCard(i)),
    tabs && h('div', { class: 'tabs' }, [['talk', 'Talk'], ['work', 'Work'], ['setup', 'Set up']].map(([k, n]) => h('button', { type: 'button', 'aria-pressed': String(t === k), onclick: () => { S.extra.tab = k; draw(); } }, n))),
    t === 'talk' ? [chatOf(e), chatBox(e)] : t === 'work' ? h('div', null, give(`Give ${e.name} a job`, e.id), mine.map(jobRow)) : setup(e));
}

// ---------- hiring and the shelves ----------
export function hire() {
  const r = S.d.roles; if (!r) return h('p', null, 'Opening');
  const dep = S.extra.dep ?? S.co.departments[0].id;
  return h('div', { class: 'hire', key: 'hire' }, h('h2', null, 'Hire'), h('p', null, 'Bring in a whole team, or one person. You can change everything about them later.'),
    h('div', { class: 'tiles' }, r.teams.map(t => h('article', { key: t.key }, h('h4', null, t.name), h('small', null, t.about), btn('Hire this team', async () => { if (await act('POST', '/teams', { team: t.key }, 'They are settling in.')) { S.place = ''; draw(); } }, 'yes')))),
    h('label', { class: 'into' }, h('span', null, 'One person, into'), h('select', { id: 'hire-dep', value: dep, onchange: e => { S.extra.dep = e.target.value; draw(); } }, S.co.departments.map(d => h('option', { value: d.id }, d.name)))),
    h('div', { class: 'tiles small' }, r.roles.map(x => btn([h('b', null, x.title), h('small', null, x.about.split('. ')[0] + '.')], async () => { const names = ['Iris', 'Hugo', 'Nell', 'Omar', 'June', 'Theo', 'Vera', 'Kofi', 'Lena', 'Raj'].filter(n => !S.co.employees.some(e => e.name === n)), { key, ...rest } = x; if (await act('POST', '/employees', { ...rest, name: names[0] || x.title.slice(0, 20), department: dep, reportsTo: boss()?.id ?? null }, `${names[0]} is settling in.`)) { S.place = ''; draw(); } }))));
}
const routine = r => r.trigger === 'schedule' ? `${r.days.length === 7 ? 'Every day' : r.days.length === 5 ? 'Weekdays' : 'Some days'} at ${r.time}` : r.trigger === 'hook' ? 'When another app calls' : r.trigger === 'after' ? 'After other work finishes' : 'When you start it';
export const SHELVES = [['goals', 'Goals'], ['automations', 'Automations'], ['library', 'Library'], ['skills', 'Skills'], ['files', 'Files'], ['results', 'Performance']];
export function shelf(k) {
  const c = S.co, line = (key, t, note, ...x) => h('li', { key }, h('div', null, h('b', null, t), h('small', null, note)), x);
  const list = { goals: () => c.goals.map(g => line(g.id, g.title, `${g.target || ''}${g.lead ? `, led by ${nameOf(g.lead)}` : ''}. ${count(roots().filter(a => a.goal === g.id && !over(a)).length, 'job')} open.`)),
    automations: () => c.routines.map(r => line(r.id, r.title, `${nameOf(r.to)}. ${routine(r)}.${r.enabled ? '' : ' Off.'}`, btn('Run now', () => act('POST', `/routines/${r.id}/run`, {}, 'Started.')), btn(r.enabled ? 'Turn off' : 'Turn on', () => act('PATCH', `/routines/${r.id}`, { enabled: !r.enabled }, 'Saved.')))),
    library: () => (S.d.library || []).map(b => h('li', { key: b.id }, h('details', null, h('summary', null, h('b', null, b.title)), prose(b.body)))), skills: () => c.skills.map(s => line(s.id, s.name, s.when)), files: () => (S.d.files || []).slice(0, 30).map(f => line(f.id, f.name, `${nameOf(f.author)}, ${when(f.at)}`)),
    results: () => (S.d.perf?.people || []).map(p => line(p.id, nameOf(p.id), `${count(p.done, 'job')} finished, ${p.rating ? `${p.rating.toFixed(1)} stars` : 'not rated'}, ${tokens(p.tokens)} tokens, ${money(p.cost)}`)) }[k]();
  return h('ul', { class: 'shelf', key: k }, list.length ? list : h('li', null, 'Nothing here yet.'));
}
export const shelves = () => { const k = S.extra.shelf || 'goals'; return h('div', null, h('div', { class: 'tabs' }, SHELVES.map(([v, n]) => h('button', { type: 'button', 'aria-pressed': String(k === v), onclick: () => { S.extra.shelf = v; draw(); } }, n))), shelf(k)); };

// ---------- staying up to date ----------
export function pick(kind, id) { S.job = kind === 'job' ? id : null; S.who = kind === 'who' ? id : null; S.armed = null; if (kind === 'who') S.extra.tab = 'talk'; draw(); return load(); }
export async function load() {
  const { job, who } = S, get = (k, p, q) => api('GET', p, q).then(v => { S.d[k] = v; }, e => say(e.message, true)), want = [get('line', '/timeline', { hours: 24 }), get('log', '/history'), get('library', '/library'), get('files', '/files'), get('perf', '/performance', { days: 14 })];
  if (!S.d.roles) want.push(get('roles', '/roles'));
  if (job) want.push(get('job', `/assignments/${job}`));
  if (who) want.push(api('GET', `/employees/${who}`).then(async e => { S.d.chat = { of: who, thread: e.chat ? await api('GET', `/assignments/${e.chat}`) : null }; }, () => {}));
  await Promise.all(want); draw();
}
let going = null, again = false;
export async function refresh() { if (going) { again = true; return going; } going = (async () => { do { again = false; S.co = await api('GET', '/company'); await load(); } while (again); })(); try { await going; } finally { going = null; } }
let soon; const later = () => { soon ||= setTimeout(() => { soon = 0; refresh(); }, 200); };
export async function begin() {
  await window.COMPANY.ready; await refresh();
  window.COMPANY.listen(later, t => { S.live[t.run] = ((S.live[t.run] || '') + t.text).slice(-600); for (const el of document.querySelectorAll(`[data-live="${t.run}"]`)) el.textContent = S.live[t.run].slice(-el.dataset.n); });
  setInterval(() => { if (S.co.employees.some(e => e.run)) later(); }, 8000);
}
export const theJob = () => S.d.job?.id === S.job ? S.d.job : null;
export { children, count, drafts, h, lasting, money, prose, tokens, when };
