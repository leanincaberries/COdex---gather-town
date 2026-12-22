// The command screen: the 3D office with three things on top of it. What needs you, handing out work, and what is going on.
import { S, act, api, ask, askCard, asked, begin, btn, busy, children, count, draw, finished, give, h, hire, holding, inbox, load, jobView, kids, money, more, nameOf, newDepartment, onHand, onPaint, open, over, person, personView, phone, pic, pick, progress, say as toast, status, sure, theJob, tokens, when } from './kit.js';
import * as scene from './scene.js';
import { stop as stopTour, tour, touring } from './tour.js';
import { show } from './chart.js';
import { organization } from './structure.js';
import { MENU, S as P, go, onGo, pop, unpop } from './app.js';
import { COMPANY, VIEWS, fileList, jobActs, jobEdit, jobTimeline, limits, overlays, planList, record, runBox, versions } from './views.js';
import './recruiter.js';
import { stateOf } from './state.js';
const at = id => document.getElementById(id), put = (id, ...kids) => children(at(id), h('div', null, kids));

/** A panel's title. Pressing it folds the panel away to give the office more room, and it stays that way next time. */
const head = (key, text, n, note) => h('button', { type: 'button', class: 'head', key: 'head', 'aria-expanded': String(!S.fold[key]), title: S.fold[key] ? 'Open' : 'Fold away', onclick: () => { S.fold[key] = !S.fold[key]; try { localStorage.setItem('folded', JSON.stringify(S.fold)); } catch {} draw(); if (document.body.dataset.view === 'office') scene.refit(); } }, h('h2', null, text, n ? [' ', h('span', { class: 'n' }, n)] : null), note && h('small', null, note));
S.fold.needs = true;   // a red count until it is opened, so the chart keeps still
try { Object.assign(S.fold, JSON.parse(localStorage.getItem('folded') || '{}')); } catch {}
function needs() {
  const now = holding(), ideas = inbox().filter(i => ['suggestion', 'held'].includes(i.kind)), all = [...now, ...ideas], sel = all.find(i => i.id === S.need) || now[0];
  at('needs').classList.toggle('none', !all.length);
  if (!all.length) return put('needs', S.co.employees.length ? h('p', { class: 'clear' }, 'Nothing needs you right now.') : h('div', { class: 'first' }, h('h2', null, 'Your office is empty'), h('p', null, 'Add one agent or a whole team, and they take their desks.'), btn('Add an agent', () => pick('place', 'hire'), 'yes')));
  if (!now.length && !S.extra.ideas) { at('needs').classList.add('none'); return put('needs', h('p', { class: 'clear', key: 'clear' }, 'Nothing needs you right now.'), h('div', { class: 'ideas', key: 'ideas' }, h('button', { type: 'button', class: 'more', onclick: () => { S.extra.ideas = true; draw(); } }, count(ideas.length, 'idea')))); }
  const one = i => { const k = ask(i); return i === sel ? askCard(i) : h('button', { type: 'button', class: 'next', key: 'n' + i.id, onclick: () => { S.need = i.id; draw(); } }, pic(k.who, 28), h('span', null, h('b', null, k.short), h('small', null, k.job?.title))); };
  if (!phone.matches && S.fold.needs) return put('needs', head('needs', 'Needs you', now.length));
  put('needs', head('needs', now.length ? 'Needs you' : 'Nothing needs you right now', now.length), now.length ? h('div', { class: 'stack', key: 'now' }, now.map(one)) : null,
    ideas.length ? h('div', { class: 'ideas', key: 'ideas' }, h('button', { type: 'button', class: 'more', 'aria-expanded': String(!!S.extra.ideas), onclick: () => { S.extra.ideas = !S.extra.ideas; draw(); } }, `${count(ideas.length, 'idea')} from your team, no rush`), S.extra.ideas ? h('div', { class: 'stack' }, ideas.map(one)) : null) : null);
}
const say = a => { const n = kids(a.id).filter(k => k.status === 'done').length, m = kids(a.id).length; return asked(a) ? 'Waiting for you' : a.status === 'waiting' && m ? `${n} of ${count(m, 'part')} done` : status(a); };
function row(a) {
  const team = [...new Set([a.to, ...kids(a.id).filter(k => !over(k)).map(k => k.to)])].slice(0, 4), run = S.co.employees.find(e => e.run && busy(e) && [a.id, ...kids(a.id).map(k => k.id)].includes(e.assignment));
  return h('button', { type: 'button', class: `work ${asked(a) ? 'hot' : ''}`, key: a.id, onclick: () => pick('job', a.id) }, h('b', null, a.title), h('span', { class: 'who' }, team.map(id => pic(id, 24)), h('small', null, say(a))), run ? h('p', { class: 'live' }, h('b', null, `${run.name}: `), h('span', { 'data-live': run.run, 'data-n': 90 }, S.live[run.run]?.slice(-90) || 'thinking')) : null, h('i', { class: 'bar' }, h('i', { style: `width:${Math.round(progress(a) * 100)}%` })));
}
function going() {
  const now = open(), done = finished().slice(0, 6), stuck = now.filter(a => ['blocked', 'failed'].includes(a.status) || asked(a)), free = S.co.employees.filter(e => stateOf(e).tone === 'idle').length;
  const top = head('side', "What's going on", 0, S.co.halted ? 'Everyone is stopped.' : !S.co.employees.length ? '' : `${count(now.length, 'job')} open${stuck.length ? `, ${stuck.length} stuck` : ''}. ${free ? `${count(free, 'person', 'people')} free.` : 'Everyone is busy.'}`);
  if (!phone.matches && S.fold.side) return top;
  return h('div', { key: 'going' }, top, now.length ? now.map(row) : h('p', { class: 'quiet' }, S.co.employees.length ? 'No open work. Say what you need below.' : 'Add an agent and give them a job.'),
    done.length ? [h('h3', null, 'Finished'), done.map(a => h('button', { type: 'button', class: 'past', key: a.id, onclick: () => pick('job', a.id) }, pic(a.to, 24), h('span', null, h('b', null, a.title), h('small', null, `${nameOf(a.to)}, ${a.status === 'done' ? when(a.updatedAt) : status(a).toLowerCase()}`))))] : null);
}
function side() {
  const e = S.who && person(S.who), j = S.job && theJob(), what = e || S.job || S.place;
  const body = e ? personView(e, document.body.dataset.view === 'office' && scene.ready() ? () => { scene.visit(e.id); if (phone.matches) { S.sheet = ''; draw(); } } : null) : S.job ? j ? jobView(j) : h('p', { class: 'dim' }, 'Opening') : S.place === 'hire' ? hire() : S.place === 'section' ? newDepartment() : going();
  at('side').classList.toggle('deep', !!what); put('side', what ? h('div', { class: 'back' }, btn('Back', () => pick())) : null, body);
  const key = [S.who, S.job, S.place, S.extra.tab].join(); if (key !== side.was) { side.was = key; at('side').scrollTop = 0; } if (S.who && S.extra.tab === 'talk') { const c = at('side').querySelector('.chat'); if (c && c.childElementCount !== c.was) { c.was = c.childElementCount; c.scrollTop = 1e6; } }
}
const credits = h('details', { key: 'credits' }, h('summary', null, 'Picture credits')); credits.append(...at('credits').content.cloneNode(true).childNodes);
const halt = () => S.co.halted ? btn('Start everyone', () => act('POST', '/unhalt', {}, 'Back to work.'), 'yes') : sure('halt', 'Stop everyone', 'Press again to stop', () => act('POST', '/halt', {}, 'Everyone has stopped.'));
function tools() {
  const n = holding().length, tab = (k, t, x) => h('button', { type: 'button', 'aria-pressed': String(S.sheet === k && !(k === 'side' && S.place)), onclick: () => { const shut = S.sheet === k && !S.place; if (k !== 'needs') pick(); S.sheet = shut ? '' : k; draw(); } }, t, x);
  put('tools', phone.matches ? [tab('needs', 'Needs you', n ? h('i', { class: 'n' }, n) : null), tab('side', 'Going on')] : null, phone.matches || document.body.dataset.view === 'office' ? btn(phone.matches ? 'Add agent' : 'Add an agent', () => pick('place', 'hire')) : null, !phone.matches && document.body.dataset.view === 'office' ? btn('Organization', () => go('organization')) : null, phone.matches ? tab('menu', 'More') : null, phone.matches && !S.co.halted ? null : halt());
  const bad = S.offline || (!S.co.hermes.ok && S.co.hermes.problem) || (S.co.budget.reached && "This month's budget is used up, so nothing new will start.");
  put('note', bad ? h('p', { class: 'bad' }, bad) : window.COMPANY ? h('p', null, 'Practice office. The people and their work are simulated.') : null);
}
onPaint(() => {
  if (!S.co) return S.offline && put('note', h('p', { class: 'bad' }, S.offline)); if (S.extra.from) { (S.extra.hire = S.extra.from); S.extra.from = null; }
  document.body.dataset.sheet = S.sheet || ''; needs(); side(); tools(); menu(); pages(); tour(); put('order', give(phone.matches ? 'Hand out work' : 'What do you need done?')); show(); if (document.body.dataset.view === 'office') scene.update();
});
onHand((from, to) => scene.hand(from, to));
phone.addEventListener('change', draw);
addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return pop('find'); }
  if (e.key !== 'Escape') return; if (P.over) return unpop(); if (S.who || S.job || S.place || S.sheet) { S.sheet = ''; return pick(); } if (touring()) { stopTour(); return draw(); } if (S.page) go('');
});

// ---------- the menu, and the page it opens ----------
/** Everything about the company that is not a person or a job. A page takes the chart's place until it is closed. */
const company = (name, note, ...parts) => ({ draw: () => h('div', null, h('div', { class: 'head' }, h('div', null, h('h2', null, name), h('p', { class: 'dim' }, note))), parts.map(p => COMPANY[p]())) });
const PAGES = { ...VIEWS, rules: company('Rules and handbook', 'What everyone reads before they start, and what is never allowed.', 'rules'), budget: company('Budget and prices', 'How much the company may use each month, and what each model costs.', 'limits', 'prices'), organization, copy: company('Save and load', 'Keep the whole company in one file, or add one to this office.', 'copy') };
const tight = matchMedia('(max-width: 1240px)'), key = () => document.body.dataset.view === 'office' || tight.matches ? 'menuSmall' : 'menu';
S.fold.menuSmall ??= true;
const fold = v => { const k = key(); S.fold[k] = v; if (k === 'menu') try { localStorage.setItem('folded', JSON.stringify(S.fold)); } catch {} draw(); if (document.body.dataset.view === 'office') scene.refit(); };
function menu() {
  const shut = !phone.matches && S.fold[key()], b = S.co.budget; document.body.dataset.menu = shut ? 'shut' : 'open';
  if (shut) return put('menu', btn('Menu', () => fold(false), 'folded'));
  put('menu', h('div', { class: 'top', key: 'top' }, h('b', null, S.co.settings.name || 'Your company'), phone.matches ? null : btn('Hide', () => fold(true), 'hide'), h('small', null, `${tokens(b.usedTokens)} tokens${b.usedCost ? `, ${money(b.usedCost)}` : ''}${b.guessedCost ? `, plus about ${money(b.guessedCost)} on models with no price` : ''} this month`)),
    h('button', { type: 'button', class: 'find', key: 'find', onclick: () => { S.sheet = ''; pop('find'); } }, 'Find', phone.matches ? null : h('kbd', null, /Mac|iP/.test(navigator.platform) ? '\u2318K' : 'Ctrl K')),
    MENU.map(([name, list]) => h('div', { class: 'group', key: name }, h('h3', null, name), list.map(([k, n]) => h('button', { type: 'button', key: k, 'aria-current': S.page === k ? 'page' : null, onclick: () => go(k) }, n)))),
    h('div', { class: 'foot', key: 'foot' }, phone.matches ? h('div', { class: 'acts' }, halt()) : null, window.COMPANY ? h('p', null, 'The system is real; the employees, their work and the prices are simulated. Reload to start over.') : null, credits));
}
function pages() {
  const p = PAGES[S.page]; document.body.dataset.page = p ? S.page : '';
  children(at('page'), h('div', null, p ? h('div', { key: S.page, class: `view ${S.page}` }, btn(from === 'office' ? 'Back to the 3D office' : 'Back to the team', () => go(''), 'home'), p.draw()) : null));
  children(at('over'), h('div', null, P.over ? h('div', { class: 'veil', key: P.over.kind, onclick: e => { if (e.target === e.currentTarget) unpop(); } }, h('div', { class: `box sheet paper ${P.over.kind}`, role: 'dialog', 'aria-modal': 'true' }, h('button', { type: 'button', class: 'x', 'aria-label': 'Close', onclick: unpop }, '\u00d7'), overlays[P.over.kind](P.over))) : null));
}
let from = 'team';
onGo(k => {
  S.sheet = ''; if (k === 'inbox') { S.fold.needs = false; S.sheet = 'needs'; return draw(); }
  if (k && !S.page) from = document.body.dataset.view; S.page = k; if (tight.matches) S.fold.menuSmall = true;
  if (S.who || S.job || S.place) { S.who = S.job = null; S.place = ''; } screen(k ? 'team' : from, !!k); at('page').scrollTop = 0; load();
});
Object.assign(more, {
  files: fileList, record, versions, limits, outside: () => go('outside'), copy: e => pop('hire', { copy: e }), options: o => pop('assign', o), hire: o => pop('hire', o),
  job: (a, i) => [a.plan && i?.kind !== 'plan' ? h('details', { key: 'plan' }, h('summary', null, 'The plan'), planList(a.plan)) : null, ['chat', 'tryout'].includes(a.kind) ? null : h('div', { class: 'sheet', key: 'line' }, jobTimeline(a)), a.runs.length ? h('details', { key: 'runs' }, h('summary', null, `What they did, turn by turn (${a.runs.length})`), a.runs.map(runBox)) : null, jobEdit(a), h('div', { class: 'row', key: 'acts' }, jobActs(a))],
  load: () => (PAGES[S.page]?.needs?.(P) || []).map(([k, path, q]) => api('GET', path, q).then(v => { P.data[k] = v; }, e => toast(e.message, true))),
});

// Two screens show the same people: the chart, where the company is run, and the 3D office, which loads the first time it is opened.
let opening = null;
function screen(v, paged) {
  document.body.dataset.view = v; if (!paged) { S.page = ''; try { localStorage.setItem('screen', v); } catch {} }
  at('to-team').setAttribute('aria-pressed', String(v === 'team')); if (v === 'team') { scene.rest(true); return draw(); }
  if (scene.ready()) { scene.rest(false); return draw(); }
  opening ||= scene.open().then(() => { if (document.body.dataset.view === 'team') scene.rest(true); draw(); }, e => { console.error(e); const l = at('load'); if (l) l.textContent = 'The 3D office did not open here. The team chart still works.'; }); draw();
}
at('to-team').onclick = () => { from = 'team'; screen('team'); }; at('to-office').onclick = () => screen('office');
addEventListener('keydown', e => { if (document.body.dataset.view === 'team' && e.key !== 'Escape') e.stopImmediatePropagation(); });   // on the chart, the arrow keys scroll
await begin(); document.body.classList.add('on'); let last = ''; try { last = localStorage.getItem('screen'); } catch {} const first = document.body.dataset.start; if (first === 'office') Object.assign(S.fold, { needs: true, side: true }); screen((first || last) === 'office' ? 'office' : 'team');   // a page can ask to open in 3D: <body data-start="office">
