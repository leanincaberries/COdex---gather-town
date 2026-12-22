// The whole company inside one page: the real engine and command center, with practice
// employees in place of Hermes. Nothing is installed, sent or kept.
import { createApi } from '../src/api.ts';
import { Company } from '../src/company.ts';
import { Db, type Row } from '../src/db.ts';
import { Dispatcher } from '../src/dispatcher.ts';
import { Actor, Practice } from './actors.ts';
import { ready } from './shims/sqlite.ts';

const g = globalThis as any; g.setImmediate ??= (f: () => void) => setTimeout(f, 0);
const DAY = 864e5;

/** Ten days of finished work, played through the same rules at full speed. */
function past(co: Company) {
  let t = new Date().setHours(9, 0, 0, 0) - 10 * DAY; co.now = () => t;
  const p = co.planning, k = co.knowledge;
  co.editSettings({ name: 'Practice office', mission: 'Make small, useful things and get them in front of people quickly.', handbook: 'Lead with the answer.\nUse plain words.\nNever publish, send or buy anything without an OK.', deny: ['sudo', 'git push --force'], prices: { 'claude-opus-5-6': { input: 5, output: 25 }, 'claude-sonnet-5-6': { input: 3, output: 15 }, 'claude-haiku-5-5': { input: 1, output: 5 } }, maxCost: 200 });
  for (const n of ['Leadership', 'Research', 'Engineering', 'Marketing', 'Operations', 'Support']) co.addDepartment({ name: n });
  p.hireTeam('starter');
  const who = (n: string) => co.employees().find(e => e.name === n)!.id as string;
  const models: Record<string, Row> = { Ada: { model: 'claude-opus-5-6', backupModel: 'claude-sonnet-5-6', monthlyTokens: 3_000_000 }, Rosalind: { model: 'claude-sonnet-5-6' }, Cy: { model: 'claude-opus-5-6' }, Linus: { model: 'claude-sonnet-5-6', backupModel: 'claude-haiku-5-5' }, Grace: { model: 'claude-opus-5-6' }, Toni: { model: 'claude-sonnet-5-6' }, Miles: { model: 'claude-haiku-5-5' } };
  for (const [n, m] of Object.entries(models)) co.editEmployee(who(n), m);
  for (const e of co.employees()) co.setSetup(e.id, 'ready');
  const crew = co.connections.save(null, { name: 'Design crew', kind: 'a2a', url: 'http://localhost:9999' }), theo = co.hire({ name: 'Theo', title: 'Designer', department: co.departments().find(d => d.name === 'Marketing')!.id, reportsTo: who('Toni'), connection: crew.id }); co.setSetup(theo.id, 'ready');
  const invoices = k.saveSkill(null, { name: 'Weekly summary', when: 'Any summary for the owner', body: '1. Lead with what changed\n2. Give the number and the one before it\n3. End with one recommendation' });
  k.saveSkill(null, { name: 'Release checklist', when: 'Before anything goes live', body: '1. Run every test\n2. Read the change once more\n3. Say how to undo it' });
  co.editEmployee(who('Miles'), { skills: [invoices.id] });
  k.shelve(null, { title: 'Who our readers are', body: 'People who run something small by themselves. They read on a phone, early, and stop at the first vague sentence.' });
  const site = p.saveGoal(null, { title: 'Open the shop online', target: 'First 20 orders', detail: 'Most people ask whether they can order online.', lead: who('Ada'), due: Date.now() + 40 * DAY }), news = p.saveGoal(null, { title: 'A newsletter people open', target: 'Half of readers open it', lead: who('Toni') });
  const settle = () => {
    for (let n = 0; n < 200; n++) {
      const r = co.claim(1);
      if (!r) { const a = co.view().assignments.find((a: Row) => a.forOwner); if (!a) return; t += 6e5; if (a.needs === 'question' && !/OK to go on/.test(a.question)) co.note(a.id, 'Next week is fine.'); else co.approve(a.id); continue; }
      const req = JSON.parse(r.request), it = new Actor(co, co.employee(r.employee_id), req).play(); co.runStarted(r.id, r.id); let said = '', calls = 0;
      for (let s = it.next(); !s.done; s = it.next(true)) { t += 15e3 + Math.random() * 7e4; const b = s.value; if ('text' in b) said = b.text; else { const x = 'command' in b ? { tool: 'terminal', input: b.command, output: '48 passed' } : b, call = `${++calls}`; t -= 12e3; co.noteTool(r.id, { tool: x.tool, phase: 'started', preview: x.input, error: false, call }); t += 12e3; co.noteTool(r.id, { tool: x.tool, phase: 'completed', preview: x.output, error: false, call }); } }
      t += 4e4; co.settle(r.id, { status: 'completed', output: said, inputTokens: Math.round((req.input.length + req.instructions.length) / 4 * (calls + 1)) + 9000 * calls, outputTokens: Math.round(said.length / 4) + 900 * (calls + 1), model: req.model });
    }
  };
  const jobs: [number, string, string, Row?][] = [
    [0, 'Rosalind', 'Research which shop software suits one person', { goal: site.id, tags: ['shop'] }], [0, 'Toni', 'Write a welcome email for new readers', { goal: news.id, tags: ['newsletter'] }], [1, 'Ada', 'Plan the first version of the shop', { goal: site.id, tags: ['shop'], brief: 'One page, ten products, and a way to pay.' }],
    [2, 'Linus', 'Fix the sign-up form that accepts empty emails', { tags: ['bug'] }], [3, 'Miles', 'Prepare the weekly summary'], [4, 'Rosalind', 'Find out when our readers open email', { goal: news.id }], [5, 'Toni', 'Draft the first newsletter issue', { goal: news.id, tags: ['newsletter'] }], [7, 'Linus', 'Build the product page', { goal: site.id, tags: ['shop'] }], [8, 'Miles', 'Set dates for the shop opening', { goal: site.id }], [9, 'Toni', 'Write the shop opening announcement', { goal: site.id, tags: ['shop'] }]];
  const start = t, stars = [5, 4, 5, 5, 3, 4, 5, 4, 5, 4], notes: Record<number, string> = { 1: 'Shorter subject lines', 4: 'Put the money number first', 7: 'Show the price without scrolling' };
  jobs.forEach(([d, n, title, more], i) => { t = Math.max(t, start + d * DAY + (i % 3) * 36e5); const a = co.assign({ to: who(n), title, ...more }); settle(); t += 36e5; if (co.assignment(a.id).status === 'done') co.rate(a.id, { rating: stars[i], feedback: notes[i] ?? '' }); });
  t = Math.max(t, start + 9 * DAY); p.meet({ topic: 'Should we take orders before the shop is finished?', agenda: 'Two people have already asked. We could take them by email.', chair: who('Ada'), people: [who('Rosalind'), who('Linus'), who('Toni')], rounds: 2, goal: site.id }); settle();
  p.startTryout({ title: 'Write a subject line for the opening email', entries: [{ employee: who('Toni'), model: 'claude-haiku-5-5' }, { employee: who('Toni'), model: 'claude-opus-5-6' }], judge: who('Ada') }); settle();
  // Whatever the clock did above, the past stays in the past.
  const ahead = t - (Date.now() - 36e5);
  if (ahead > 0) for (const [table, cols] of Object.entries({ assignments: ['created_at', 'updated_at'], messages: ['created_at'], runs: ['started_at', 'seen_at', 'ended_at'], events: ['at'], files: ['at'], lessons: ['at'], library: ['updated_at'], suggestions: ['at'] })) co.db.run(`UPDATE ${table} SET ${cols.map(c => `${c}=${c}-${Math.ceil(ahead)}`)}`);
  co.now = Date.now;
  const brief = p.saveRoutine(null, { to: who('Miles'), title: 'Morning briefing', trigger: 'schedule', days: [1, 2, 3, 4, 5], time: '08:00', brief: 'What is due today, what is stuck, and one thing worth knowing.' });
  p.saveRoutine(null, { to: who('Toni'), title: 'Turn the briefing into a note for readers', trigger: 'after', afterRoutine: brief.id, enabled: false });
  p.saveRoutine(null, { to: who('Miles'), title: 'File a new order', trigger: 'hook', brief: 'Add the order to the list and flag anything odd.' });
  k.shelve(null, { title: 'Who our readers are', body: 'People who run something small by themselves. They read on a phone, early, and stop at the first vague sentence. Most of them order from the same phone.' });
  return () => {
    const orders = p.routines().find((r: Row) => r.trigger === 'hook')!; for (const n of [1, 2, 3]) p.ring(orders.hook, `{"order": ${n}}`, `order-${n}`);
    co.assign({ to: who('Ada'), title: 'Plan the shop opening day', brief: 'One day, small budget. I want people to see it and be able to order.', doneWhen: 'There is a schedule, the page works and the words are ready.', goal: site.id, due: new Date(Date.now() + 6 * DAY).setHours(17, 0, 0, 0), tags: ['shop'] });
    co.assign({ to: who('Linus'), title: 'Fix the cart losing items on refresh', tags: ['bug', 'shop'], goal: site.id });
    co.assign({ to: who('Toni'), title: 'Write the second newsletter issue', goal: news.id, tags: ['newsletter'] });
  };
}

const opening = (async () => {
  await ready();
  const co = new Company(new Db(':memory:')), runtime = new Practice(); runtime.co = co;
  const begin = past(co), dispatcher = new Dispatcher(co, runtime, { tickMs: 1000 }), api = createApi({ company: co, runtime, dispatcher });
  dispatcher.start(); setTimeout(begin, 1200);
  return { co, api };
})();
g.COMPANY = {
  ready: opening,
  api: async (method: string, path: string, body: Row) => { const { api } = await opening; return JSON.parse(JSON.stringify(await api(method, `/api${path}`, structuredClone(body)))); },
  listen: async (heard: (e: Row) => void, typed: (t: Row) => void) => { const { co } = await opening; co.bus.on('event', heard); co.bus.on('text', typed); },
  banner: (h: any) => h('p', { class: 'practice', key: 'practice' }, 'Practice office. The system is real; the employees, their work and the prices are simulated. Reload to start over.'),
};
