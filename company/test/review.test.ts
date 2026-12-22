// What the rules do when an agent doesn't do as it was told, goes quiet, or runs up a bill nobody can see.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { LIMITS } from '../src/company.ts';
import { Hermes } from '../src/hermes.ts';
import { guardOf } from '../src/safeguards.ts';
import { handleMcp } from '../src/tools.ts';
import { setup, until } from './fake.ts';

type S = ReturnType<typeof setup>;
const status = (s: S, id: string) => s.co.assignment(id).status;
const live = (s: S, e: string) => until(() => s.co.liveRun(e)?.status === 'running' && s.co.liveRun(e), 'a live run');
const use = (s: S, rid: string, tool: string, preview: string) => s.co.noteTool(rid, { tool, phase: 'started', preview, error: false, call: '' });
const inputs = (s: S, who: string) => [...s.rt.runs.values()].filter(r => r.agent.id === who).map(r => r.req.input);

test('a step that needs the owner is held for them when it is skipped, however often the agent ends early', async () => {
  const s = setup(), d = s.make(), q = s.hire('Cy'), a = s.hire('Ada', null, { checkedBy: q, workflow: [{ do: 'Draft', ask: false }, { do: 'Show', ask: true }] }); let turns = 0;
  s.rt.script = r => { if (r.agent.id === q) { s.co.verdict(q, { verdict: 'pass', notes: 'fine' }); return 'x'; } turns++; return 'all done'; }; d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id; await until(() => status(s, w) === 'blocked');
  assert.equal(turns, 1 + LIMITS.reminders); assert.equal(s.co.assignment(w).needs, 'signoff'); assert.match(s.co.assignment(w).result, /without your OK[^]*step 2, Show[^]*all done/);
  s.co.note(w, 'Show me first'); await until(() => turns === 2 * (1 + LIMITS.reminders) && status(s, w) === 'blocked');   // still not allowed past
  s.co.approve(w); await until(() => status(s, w) === 'done'); assert.equal(s.co.assignment(w).checked, 'passed');
  await d.close();
});

test('ordinary steps left unfinished do not stop the work, but whoever reads the result is told', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Di'), a = s.hire('Ada', boss, { workflow: [{ do: 'Look', ask: false }, { do: 'Test', ask: false }] }); let given = false;
  s.rt.script = r => { if (r.agent.id === boss && !given) { given = true; s.co.handOut(boss, { to: a, title: 'P', done_when: 'x' }); } return 'did it'; }; d.start();
  const w = s.co.assign({ to: boss, title: 'Job' }).id; await until(() => status(s, w) === 'done');
  assert.match(inputs(s, boss).at(-1)!, /Never marked as finished: step 1, Look; step 2, Test\]\n\ndid it/); await d.close();
});

test('after asking, nothing moves on until the answer, and an agent that works on regardless is stopped with its question kept', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss); d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id, run = await live(s, boss);
  const call = (name: string, args = {}) => handleMcp(s.co, s.co.employee(boss), { id: 1, method: 'tools/call', params: { name, arguments: args } })!.result;
  call('ask_question', { question: 'Red or blue?' });
  for (const [n, v] of [['assign_work', { to: b, title: 'x', brief: 'y', done_when: 'z' }], ['propose_plan', { summary: 's', pieces: [{ to: b, title: 'x', brief: 'y', done_when: 'z', after: [] }] }], ['ask_colleague', { to: b, question: 'q' }]] as const) assert.match(call(n, v).content[0].text, /not been answered yet/, n);
  assert.equal(call('search_library', { query: 'red' }).isError, undefined); assert.equal(s.co.children(w).length, 0);
  for (let i = 0; i < LIMITS.afterWaiting; i++) use(s, run.id, 'terminal', `step ${i}`); assert.equal(s.co.run(run.id).status, 'running');
  use(s, run.id, 'terminal', 'one too many'); await until(() => status(s, w) === 'blocked');
  assert.equal(s.co.assignment(w).question, 'Red or blue?'); assert.equal(s.co.assignment(w).attempts, 0);
  s.rt.script = () => 'used blue'; s.co.note(w, 'Blue'); await until(() => status(s, w) === 'done'); await d.close();
});

test('going round in circles is noticed, also across a restart; ordinary back and forth is not', async () => {
  const s = setup(), a = s.hire('Ada'); let d = s.make(); d.start(); const w = s.co.assign({ to: a, title: 'Job' }).id, run = await live(s, a);
  for (let i = 0; i < 20; i++) { use(s, run.id, 'patch', 'a.ts'); use(s, run.id, 'terminal', `npm test ${i}`); } assert.equal(s.co.run(run.id).status, 'running');
  const round = () => { use(s, run.id, 'patch', 'a.ts'); use(s, run.id, 'terminal', 'npm test'); };
  for (let i = 0; i < LIMITS.rounds - 1; i++) round(); assert.equal(s.co.run(run.id).status, 'running');
  await d.close(); d = s.make(); d.start(); round();
  await until(() => status(s, w) === 'blocked'); assert.match(s.co.assignment(w).question, /repeating[^]*patch: a\.ts[^]*npm test/); await d.close();
});

test('a silent turn is stopped and tried again on the backup model; waiting for the owner is not silence', async () => {
  const s = setup(); let t = Date.now(); s.co.now = () => t; const d = s.make(), a = s.hire('Ada', null, { model: 'big', backupModel: 'spare' }); d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id, run = await live(s, a), far = s.rt.runs.get(run.remote_id ?? s.co.run(run.id).remote_id)!;
  const pass = async (minutes: number) => { for (let i = 0; i < minutes; i++) { t += 60_000; await new Promise(r => setTimeout(r, 25)); } };
  Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'c', reason: '' }] }); await until(() => s.co.liveRun(a)?.status === 'approval');
  await pass(25); assert.equal(s.co.run(run.id).status, 'approval');
  Object.assign(far.state, { status: 'running', prompts: [] }); await until(() => s.co.run(run.id).status === 'running');
  await pass(10); assert.equal(s.co.run(run.id).status, 'running');
  s.rt.script = r => r.req.model === 'spare' ? 'ok' : undefined; await pass(15); await until(() => { t += 1000; return status(s, w) === 'done'; });
  assert.match(s.co.run(run.id).error, /Nothing was heard/); assert.match(inputs(s, a)[1], /cut off partway[^]*Assignment from/); await d.close();
});

test('a turn that will not stop does not hold the person forever', async () => {
  const s = setup({ stopMs: 30 }), d = s.make(), a = s.hire('Ada'); d.start(); const w = s.co.assign({ to: a, title: 'Job' }).id, run = await live(s, a);
  s.rt.stop = async () => {}; s.co.cancel(w); await until(() => !s.co.liveRun(a)); assert.match(s.co.run(run.id).error, /never confirmed/); await d.close();
});

test('a model is priced under any of its usual names, and one with no price still counts against the budget', async () => {
  const s = setup(), p = { 'claude-sonnet-4.5': { input: 3, output: 15 } }, cost = (model: string) => s.co.cost(p, { model, input_tokens: 1e6, output_tokens: 0 });
  assert.equal(cost('claude-sonnet-4.5'), 3); assert.equal(cost('anthropic/claude-sonnet-4-5-20250929'), 3); assert.equal(cost('claude-sonnet-4-5-2025-09-29'), 3);
  assert.equal(cost('claude-sonnet-4.5-mini'), null); assert.equal(cost('claude-sonnet-4'), null); assert.equal(cost(''), null);
  const d = s.make(), a = s.hire('Ada', null, { model: 'mystery' }); s.co.editSettings({ prices: { known: { input: 100_000, output: 200_000 } }, maxCost: 1 }); s.rt.script = () => 'ok'; d.start();
  const w = s.co.assign({ to: a, title: 'x' }).id; await until(() => status(s, w) === 'done');
  const b = s.co.budget(); assert.equal(b.usedCost, 0); assert.ok(Math.abs(b.guessedCost - 1.4) < 1e-9); assert.deepEqual(b.unpriced, ['mystery']); assert.equal(b.reached, true);
  s.co.editSettings({ prices: { mystery: { input: 0, output: 0 } } }); assert.equal(s.co.budget().reached, false); assert.deepEqual(s.co.budget().unpriced, []); await d.close();
});

test('a long report reaches the manager as its opening, with the whole of it in one file', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss), long = 'x'.repeat(LIMITS.report) + 'THE END'; let read = '';
  s.rt.script = r => { if (r.agent.id === b) return long; if (r.req.input.includes('Report from')) { read = s.co.knowledge.readFile(boss, /in the file "([^"]+)"/.exec(r.req.input)![1]); return 'ok'; } s.co.handOut(boss, { to: b, title: 'A/B', done_when: 'x' }); return ''; };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id; await until(() => status(s, w) === 'done');
  assert.equal(read, long); assert.doesNotMatch(inputs(s, boss)[1], /THE END/); assert.equal(s.co.assignment(s.co.children(w)[0].id).result, long); assert.equal(s.co.knowledge.files(w).length, 1); await d.close();
});

test('a practice run cannot change the company or do anything that needs an OK', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'), b = s.hire('Ben'); d.start(); s.co.planning.startTryout({ title: 'T', entries: [{ employee: a }, { employee: b }] }); await live(s, a);
  const out = handleMcp(s.co, s.co.employee(a), { id: 1, method: 'tools/call', params: { name: 'save_to_library', arguments: { title: 'x', body: 'y' } } })!.result; assert.match(out.content[0].text, /practice run/); assert.equal(s.co.knowledge.library().length, 0);
  const far = s.rt.runs.get(s.co.liveRun(a)!.remote_id)!; Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'send_email', reason: '' }] });
  await until(() => far.decided.length); assert.deepEqual(far.decided, ['deny']); await d.close();
});

test('quotes and spacing do not hide a forbidden command', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'); s.co.editSettings({ deny: ['rm -rf'] }); d.start(); s.co.assign({ to: a, title: 'Job' }); await live(s, a);
  const far = s.rt.runs.get(s.co.liveRun(a)!.remote_id)!; Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: `r"m"   -r\\f /`, reason: '' }] });
  await until(() => far.decided.length); assert.deepEqual(far.decided, ['deny']); await d.close();
});

test("Hermes's own helpers and timers are off unless the owner chose them", async () => {
  const home = mkdtempSync(join(tmpdir(), 'hermes-')), log = join(home, 'log'), bin = join(home, 'hermes'); writeFileSync(bin, `#!/bin/sh\necho "$@" >> "${log}"\n[ "$1" = profile ] && mkdir -p "${home}/profiles/$3"\ncase "$*" in *"config get"*) echo "[]";; esac\nexit 0\n`); chmodSync(bin, 0o755);
  const h = new Hermes({ home, bin, toolsUrl: 'http://x' }), agent = (tools: string[] | null) => ({ id: 'e', profile: 'co-a', apiKey: 'k', toolToken: 't', title: '', tools, joined: true, guard: guardOf(setup().co.settings()) });
  await h.setup(agent(null)); assert.ok(existsSync(join(home, 'profiles/co-a/.env'))); assert.match(readFileSync(log, 'utf8'), /unset platform_toolsets\.api_server\n[^]*tools disable --platform api_server delegation cronjob/);
  writeFileSync(log, ''); await h.setup(agent(['web', 'delegation'])); assert.match(readFileSync(log, 'utf8'), /enable --platform api_server web delegation/);
  writeFileSync(log, ''); await h.setup(agent([])); assert.match(readFileSync(log, 'utf8'), /config set platform_toolsets\.api_server \["company"\]/);   // no Hermes tools still leaves the company's
});

test('every state is reported with its reason, as an event, whether something happened or time passed', async () => {
  const s = setup(); let t = Date.now(); s.co.now = () => t; const d = s.make(), a = s.hire('Ada', null, { workflow: [{ do: 'Show', ask: true }] }), b = s.hire('Ben'), seen: string[] = [];
  s.co.bus.on('event', e => { if (e.type === 'employee.state' && e.employee === a) seen.push(e.data.state); });
  const now = (who = a) => s.co.standing.of(s.co.employee(who)), is = (state: string, who = a) => until(() => now(who).state === state && (who !== a || seen.at(-1) === state), `${who === a ? 'Ada' : 'Ben'} to be ${state}, not ${now(who).state}`);
  const pass = async (minutes: number) => { for (let i = 0; i < minutes; i++) { t += 60_000; await new Promise(r => setTimeout(r, 25)); } };
  assert.equal(now().state, 'arriving'); d.start(); await is('idle');
  s.rt.full = true; const w = s.co.assign({ to: a, title: 'Job' }).id; await is('full'); assert.match(now().why, /Too many/); assert.equal(d.problem, '');
  s.rt.full = false; await is('working'); s.rt.down = true; await is('unreachable'); s.rt.down = false; await is('working');
  const far = s.rt.runs.get(s.co.liveRun(a)!.remote_id)!; Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'send it', reason: '' }] }); await is('needs-approval'); assert.equal(now().why, 'send it');
  Object.assign(far.state, { status: 'running', prompts: [] }); await is('working'); await pass(6); await is('stalled');
  use(s, s.co.liveRun(a)!.id, 'web', 'x'); await is('working');
  s.rt.end('h-' + far.key, { status: 'failed', error: 'HTTP 429 from the model' }); await is('retrying'); assert.match(now().why, /429/); t += 10_000; await is('working');
  s.co.finishStep(a, 1, 'look'); s.rt.end(s.co.liveRun(a)!.remote_id, { output: 'x' }); await is('needs-answer'); assert.match(now().why, /OK to go on/);
  s.co.editSettings({ maxTokens: 5 }); s.co.approve(w); await is('over-budget'); s.co.editSettings({ maxTokens: 0 }); await is('working'); s.co.pause(a); await is('paused'); assert.equal(now(b).state, 'idle');
  const { since } = now(); await pass(2); assert.equal(now().since, since);
  const n = seen.length; await new Promise(r => setTimeout(r, 100)); assert.equal(seen.length, n);   // no change, no noise
  assert.ok(!s.co.insight.history({}).some(e => e.type === 'employee.state')); await d.close();
});

test('a turn on the usual model is recorded and priced under its name', async () => {
  const home = mkdtempSync(join(tmpdir(), 'hermes-')), bin = join(home, 'hermes'); writeFileSync(bin, `#!/bin/sh\necho '"big-1"'\n`); chmodSync(bin, 0o755);
  const { createServer } = await import('node:http'), srv = createServer((_, r) => r.end(JSON.stringify({ status: 'completed', output: 'x', usage: { input_tokens: 1e6, output_tokens: 0 }, runtime: { model: '' } }))); await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok));
  const s = setup(), a = s.hire('Ada'), h = new Hermes({ home, bin, toolsUrl: 'x', url: `http://127.0.0.1:${(srv.address() as any).port}` }), end: any = await h.state({ profile: 'p', apiKey: 'k' } as any, 'r'); srv.close(); srv.closeAllConnections();
  assert.equal(end.usual, 'big-1'); s.co.setSetup(a, 'ready'); s.co.editSettings({ prices: { 'big-1': { input: 2, output: 4 } } });
  const turn = (model?: string) => { s.co.assign({ to: a, title: 'x', ...model && { model } }); const r = s.co.claim(4)!; s.co.runStarted(r.id, r.id); s.co.settle(r.id, end); return s.co.run(r.id).model; };
  assert.equal(turn(), 'big-1'); assert.equal(s.co.budget().usedCost, 2); assert.equal(s.co.budget().unpriced.length, 0);
});

test('after the company was closed for a while, nobody works until they have their company tools back', async () => {
  const s = setup(), a = s.hire('Ada'), b = s.hire('Ben'); let t = Date.now(), back = () => {}; s.co.now = () => t; const asked: string[] = [];
  Object.assign(s.rt, { rejoin: (x: any) => { asked.push(x.id); return x.id === a ? new Promise<void>(ok => { back = ok; }) : Promise.resolve(); } });
  let d = s.make(); d.start(); await until(() => s.co.employee(a).setup === 'ready' && s.co.employee(b).setup === 'ready'); assert.deepEqual(asked, []); await d.close();
  t += 60_000; d = s.make(); d.start(); await new Promise(r => setTimeout(r, 60)); assert.deepEqual(asked, []); await d.close();   // a quick restart changes nothing
  const n = s.rt.agents.length; t += 600_000; s.co.assign({ to: a, title: 'Job' }); d = s.make(); d.start(); await until(() => s.co.employee(b).setup === 'ready' && asked.length === 2); assert.equal(s.rt.starts, 0); assert.equal(s.co.standing.of(s.co.employee(a)).state, 'arriving');
  back(); await until(() => s.rt.starts === 1); assert.equal(s.rt.agents.length, n); await d.close();
});
