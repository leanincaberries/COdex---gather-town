// Agents in other systems, waiting events, page history and undo.
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApi } from '../src/api.ts';
import { Company, LIMITS } from '../src/company.ts';
import { Db } from '../src/db.ts';
import { Dispatcher } from '../src/dispatcher.ts';
import { Switchboard } from '../src/outside.ts';
import { FakeRuntime, setup, until } from './fake.ts';

type Reply = { status?: number; body: unknown };
/** A little web server that answers however the test says and remembers what it was sent. */
async function site(answer: (method: string, path: string, body: any) => Reply | Promise<Reply>) {
  const got: { method: string; path: string; body: any; headers: http.IncomingHttpHeaders }[] = [];
  const srv = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c; const body = raw ? JSON.parse(raw) : undefined;
    got.push({ method: req.method!, path: req.url!, body, headers: req.headers });
    const r = await answer(req.method!, req.url!, body); res.writeHead(r.status ?? 200, { 'content-type': 'application/json' }); res.end(JSON.stringify(r.body));
  });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r)); const port = (srv.address() as AddressInfo).port;
  return { url: `http://127.0.0.1:${port}`, port, got, close: () => { srv.close(); srv.closeAllConnections(); } };
}
function office() {
  const s = setup(), memory = s.co.connections.memory();
  const board = () => new Switchboard(s.rt, { memory, pollMs: 5, timeoutMs: 1000 });
  const make = () => new Dispatcher(s.co, board(), { tickMs: 20, retryMs: 5 });
  const link = (kind: string, url: string, more = {}) => s.co.connections.save(null, { name: `${kind} ${url}`, kind, url, ...more }).id as string;
  return { ...s, board, make, link, done: (id: string) => until(() => s.co.assignment(id).status === 'done', 'the work to finish') };
}
/** An A2A agent, old or new style, whose task ends however `play` says. */
async function a2a(version: '0.3' | '1.0', play: (text: string, taskId?: string) => { state: string; text?: string }, o: { stops?: boolean; host?: string } = {}) {
  const one = version === '1.0', tasks = new Map<string, any>(); let n = 0;
  const part = (text: string) => one ? { text } : { kind: 'text', text }, st = (s: string) => one ? `TASK_STATE_${s.toUpperCase().replaceAll('-', '_')}` : s;
  const s = await site((method, path, body) => {
    if (method === 'GET') return path === '/.well-known/agent-card.json' ? { body: { name: 'Remote', description: 'Does things', ...one ? { supportedInterfaces: [{ url: `http://${o.host ?? 'localhost'}:1/rpc`, protocolBinding: 'JSONRPC', protocolVersion: '1.0' }] } : { url: `http://${o.host ?? '0.0.0.0'}:1/rpc`, protocolVersion: '0.3.0' } } } : { status: 404, body: {} };
    const reply = (result: unknown) => ({ body: { jsonrpc: '2.0', id: body.id, result } }), fail = (code: number, message: string) => ({ body: { jsonrpc: '2.0', id: body.id, error: { code, message } } });
    if (/^(SendMessage|message\/send)$/.test(body.method)) {
      assert.equal(body.method, one ? 'SendMessage' : 'message/send');
      const m = body.params.message, id = m.taskId ?? `t${++n}`, r = play(m.parts[0].text, m.taskId);
      const t = { id, contextId: m.contextId ?? `ctx${n}`, status: { state: st(r.state), ...r.text && r.state !== 'completed' && { message: { role: 'agent', parts: [part(r.text)] } } }, ...r.state === 'completed' && { artifacts: [{ artifactId: 'a', parts: [part(r.text ?? '')] }] } };
      tasks.set(id, t); return reply(one ? { task: { ...t, status: { state: st('working') } } } : { ...t, kind: 'task', status: { state: 'working' } });
    }
    const t = tasks.get(body.params.id); if (!t) return fail(-32001, 'Task not found');
    if (/ancel/.test(body.method)) { if (!o.stops) return fail(-32002, 'Cannot cancel'); t.status = { state: st('canceled') }; }
    return reply(t);
  });
  return { ...s, sent: () => s.got.filter(g => /end/.test(g.body?.method ?? '')).map(g => g.body.params.message) };
}

for (const version of ['0.3', '1.0'] as const) test(`an A2A ${version} agent does work, asks, and gets the answer in the same task`, async () => {
  const s = office(), far = await a2a(version, (t, task) => task ? { state: 'completed', text: `Used ${t}` } : { state: 'input-required', text: 'Which colour?' }), d = s.make(); d.start();
  const e = s.hire('Remy', null, { connection: s.link('a2a', far.url, { key: 'k1' }), about: 'Be brief.' });
  const w = s.co.assign({ to: e, title: 'Paint it' }).id;
  await until(() => s.co.assignment(w).status === 'blocked');
  assert.equal(s.co.assignment(w).question, 'Which colour?'); assert.equal(s.co.viewAssignment(s.co.assignment(w)).forOwner, true);
  s.co.note(w, 'Green'); await s.done(w);
  assert.equal(s.co.assignment(w).result, 'Used Green');
  const [first, second] = far.sent(); assert.match(first.parts[0].text, /Be brief\.[^]*Paint it/); assert.doesNotMatch(first.parts[0].text, /propose_plan|search_library/);
  s.co.note(w, 'Now the door'); await until(() => far.sent().length === 3); assert.match(far.sent()[2].parts[0].text, /Paint it[^]*Which colour\?[^]*Used Green[^]*Now:[^]*Now the door/); assert.equal(far.sent()[2].contextId, 'ctx1');
  assert.equal(second.taskId, 't1'); assert.equal(second.contextId, 'ctx1'); assert.equal(second.parts[0].text, 'Green');
  assert.ok(far.got.every(g => g.headers.authorization === 'Bearer k1')); assert.equal(s.rt.starts, 0);
  await d.close(); far.close();
});

test('stopping an outside agent always frees the person, and says when it could not be told', async () => {
  for (const stops of [true, false]) {
    const s = office(), far = await a2a('1.0', () => ({ state: 'working' }), { stops }), d = s.make(); d.start();
    const e = s.hire('Remy', null, { connection: s.link('a2a', far.url) }), w = s.co.assign({ to: e, title: 'Long' }).id;
    await until(() => far.got.some(g => g.body?.method === 'GetTask')); s.co.cancel(w);
    await until(() => !s.co.liveRun(e)); const r = s.co.viewThread(w).runs[0];
    assert.equal(r.status, 'cancelled'); assert.equal(/may still be working/.test(r.error ?? ''), !stops);
    await d.close(); far.close();
  }
});

test('a key never follows an agent card to another host', async () => {
  const s = office(), far = await a2a('1.0', () => ({ state: 'completed' }), { host: 'elsewhere.example' }), b = s.board();
  await assert.rejects(b.test(s.co.connections.full(s.link('a2a', far.url, { key: 'secret' }))), /keep your key safe/);
  const c = s.link('langgraph', far.url, { key: 'secret' });
  assert.throws(() => s.co.connections.save(c, { url: 'https://other.example' }), /enter the key for it again/);
  assert.ok(!JSON.stringify([s.co.view(), s.co.insight.export()]).includes('secret'));
  far.close();
});

test('one system being away does not stop work in the others, and its work waits for it', async () => {
  const s = office(), far = await a2a('1.0', () => ({ state: 'completed', text: 'back' })), c = s.link('a2a', far.url), d = s.make(); d.start(); s.rt.script = () => 'ok';
  const e = s.hire('Remy', null, { connection: c }), h = s.hire('Hal'); await until(() => s.co.employee(e).setup === 'ready');
  far.close(); await new Promise(r => setTimeout(r, 20));
  const w = s.co.assign({ to: e, title: 'Out' }).id; await until(() => d.problemWith(c)); assert.equal(d.problem, '');
  await s.done(s.co.assign({ to: h, title: 'In' }).id);
  s.co.cancel(w); await until(() => !s.co.liveRun(e), 'a stop to work while it is away');
  await d.close();
});

test('a restart picks up an outside task that was already under way', async () => {
  const s = office(), far = await a2a('1.0', () => ({ state: 'working' })), d = s.make(); d.start();
  const e = s.hire('Remy', null, { connection: s.link('a2a', far.url) }), w = s.co.assign({ to: e, title: 'Slow' }).id;
  await until(() => far.got.some(g => g.body?.method === 'GetTask')); await d.close();
  const d2 = s.make(), polls = far.got.length; d2.start(); await until(() => far.got.length > polls + 1);
  assert.equal(far.sent().length, 1); assert.equal(s.co.assignment(w).status, 'running'); s.co.cancel(w); await until(() => !s.co.liveRun(e));
  await d2.close(); far.close();
});

test('a chat service gets the conversation so far and reports its tokens', async () => {
  const s = office(), far = await site((_, path, body) => path === '/v1/models' ? { body: { data: [{ id: 'm1' }, { id: 'm2' }] } } : { body: { model: body.model, choices: [{ message: { content: `turn ${body.messages.length}` }, finish_reason: 'stop' }], usage: { prompt_tokens: 30, completion_tokens: 5 } } });
  const c = s.link('chat', far.url + '/v1'), d = s.make(), api = createApi({ company: s.co, runtime: s.board(), dispatcher: d }); d.start();
  assert.deepEqual((({ ok, agents }: any) => ({ ok, agents }))(await api('POST', `/api/connections/${c}/test`, {})), { ok: false, agents: ['m1', 'm2'] });
  s.co.connections.save(c, { agent: 'm1' }); const e = s.hire('Ollie', null, { connection: c }), w = s.co.assign({ to: e, title: 'Write' }).id;
  await s.done(w); assert.equal(s.co.assignment(w).result, 'turn 2'); assert.equal(s.co.used(e), 35);
  s.co.note(w, 'Again'); await until(() => s.co.assignment(w).result === 'turn 4');
  await d.close(); far.close();
});

test('people in other systems cannot manage or check, and moving someone starts their open work over', async () => {
  const s = office(), far = await a2a('1.0', () => ({ state: 'completed', text: 'done there' })), c = s.link('a2a', far.url), e = s.hire('Remy', null, { connection: c }), h = s.hire('Hal', null, { model: 'm' }), r = s.hire('Rae', h);
  assert.throws(() => s.hire('X', e), /can't hand out work/); assert.throws(() => s.hire('X', null, { checkedBy: e }), /can't check/);
  assert.throws(() => s.co.editEmployee(h, { connection: c }), /can't manage/); assert.throws(() => s.hire('X', null, { connection: c, workflow: [{ do: 'a', ask: true }] }), /stop partway/);
  assert.throws(() => s.co.connections.remove(c), /still works/);
  const d = s.make(); d.start(); s.rt.script = () => 'done here'; const w = s.co.assign({ to: r, title: 'Job', brief: 'All the detail' }).id; await s.done(w);
  s.co.editEmployee(r, { connection: c }); assert.equal(s.co.employee(r).model, ''); s.co.note(w, 'Once more'); await until(() => s.co.assignment(w).result === 'done there');
  assert.match(far.sent()[0].parts[0].text, /All the detail[^]*Once more/);
  await d.close(); far.close();
});

test('events that arrive during a round wait their turn, in order, and repeats are ignored', async () => {
  const s = setup(), d = s.make(), p = s.co.planning, a = s.hire('Ada'), r = p.saveRoutine(null, { to: a, title: 'Order', trigger: 'hook' });
  assert.deepEqual(p.ring(r.hook, 'one', 'k1'), { started: true, repeat: false, waiting: 0 });
  assert.deepEqual(p.ring(r.hook, 'two', 'k2'), { started: false, repeat: false, waiting: 1 });
  assert.deepEqual(p.ring(r.hook, 'two', 'k2'), { started: false, repeat: true, waiting: 1 });
  p.ring(r.hook, 'three'); p.ring(r.hook, 'four'); p.skipEvent(p.events(r.id).waiting[1].id);
  const seen: string[] = []; s.rt.script = x => { seen.push(/one|two|three|four/.exec(x.req.input)![0]); return 'ok'; }; d.start();
  await until(() => seen.length === 3); assert.deepEqual(seen, ['one', 'two', 'four']);
  await until(() => p.events(r.id).waiting.length === 0 && s.co.view().assignments.every((x: any) => x.status === 'done'));
  assert.equal(p.events(r.id).handled.length, 3);
  await d.close();
});

test('waiting events survive a full office, a pause and the person leaving; a full queue tells the sender', () => {
  const s = setup(), p = s.co.planning, a = s.hire('Ada'), b = s.hire('Ben'), r = p.saveRoutine(null, { to: a, title: 'Order', trigger: 'hook' });
  p.saveRoutine(null, { to: b, title: 'Next', trigger: 'after', afterRoutine: r.id });
  for (let i = 0; i < LIMITS.openAssignments; i++) s.co.assign({ to: b, title: 'x' });
  assert.equal(p.ring(r.hook, 'hi').started, false); s.co.cancel(s.co.view().assignments[0].id); s.co.tick(); assert.equal(p.events(r.id).waiting.length, 0);
  p.ring(r.hook, 'later'); p.saveRoutine(r.id, { enabled: false }); s.co.cancel(p.events(r.id).handled[0].assignment); s.co.tick(); assert.equal(p.routine(r.id).waiting, 1);
  p.saveRoutine(r.id, { enabled: true }); s.co.tick(); assert.equal(p.routine(r.id).waiting, 0);
  for (let i = 0; i < LIMITS.waiting; i++) p.ring(r.hook, 'n'); assert.throws(() => p.ring(r.hook, 'n'), { status: 429 });
  s.co.fire(a); assert.equal(p.routines().length, 1); assert.equal(p.routines()[0].trigger, 'manual');
});

test('library pages keep every text, and any of them can come back, even after removal', () => {
  const s = setup(), k = s.co.knowledge, id = k.shelve(null, { title: 'Prices', body: 'one' }).id;
  k.shelve(null, { title: 'Prices', body: 'two' }); k.shelve(null, { title: 'Prices', body: 'two' });
  assert.deepEqual(k.page(id).versions.map((v: any) => v.body), ['two', 'one']);
  k.restorePage(id, k.page(id).versions[1].id); assert.equal(k.library()[0].body, 'one'); assert.equal(k.page(id).versions.length, 3);
  k.unshelve(id); assert.deepEqual(k.removedPages().map(p => p.id), [id]); k.restorePage(id, k.page(id).versions[1].id);
  assert.equal(k.library()[0].body, 'two'); assert.equal(k.library()[0].id, id); assert.equal(k.removedPages().length, 0);
  for (let i = 0; i < LIMITS.versions + 5; i++) k.shelve(null, { title: 'Prices', body: `n${i}` }); assert.equal(k.page(id).versions.length, LIMITS.versions);
});

test('undoing a stopped job puts back what it and its pieces changed, and leaves later edits alone', async () => {
  const s = setup(), d = s.make(), k = s.co.knowledge, boss = s.hire('Ada'), b = s.hire('Ben', boss);
  k.shelve(null, { title: 'Prices', body: 'old' }); k.shelve(null, { title: 'Shared', body: 'old' }); let step = 0;
  s.rt.script = r => {
    if (r.agent.id === boss) { k.shelve(boss, { title: 'Prices', body: 'bad 1' }); k.teach(boss, 'Guess more', 'self', s.co.working(boss).id); s.co.handOut(boss, { to: b, title: 'Piece', done_when: 'ok' }); return 'handed out'; }
    k.shelve(b, { title: 'Prices', body: 'bad 2' }); k.shelve(b, { title: 'New page', body: 'x' }); k.shelve(b, { title: 'Shared', body: 'theirs' }); k.addFile(b, { name: 'a.md', content: 'x' });
    const run = s.co.liveRun(b)!; for (const tool of ['terminal', 'web_search', 'mcp_company_share_file', 'mcp__company__share_file', 'post_update']) s.co.noteTool(run.id, { tool, phase: 'started', preview: tool, error: false, call: tool }); step = 1;
  };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id; await until(() => step);
  assert.equal(s.co.undo.preview(w).possible, false); s.co.cancel(w); await until(() => !s.co.liveRuns().length);
  k.shelve(null, { title: 'Shared', body: 'mine now' });
  const p = s.co.undo.preview(w); assert.deepEqual(p.pages.map((x: any) => [x.title, x.action]).sort(), [['New page', 'remove'], ['Prices', 'restore']]);
  assert.deepEqual(p.kept.map((x: any) => x.title), ['Shared']); assert.deepEqual(p.outside.map((x: any) => x.tool), ['terminal']); assert.equal(p.files.length, 1); assert.equal(p.lessons.length, 1);
  s.co.undo.run(w);
  assert.deepEqual(Object.fromEntries(k.library().map(x => [x.title, x.body])), { Prices: 'old', Shared: 'mine now' });
  assert.equal(k.lessons(boss).length, 0); assert.equal(k.files(w)[0].withdrawn, true); assert.match(s.co.undo.preview(w).why, /nothing here/);
  await d.close();
});

test('an existing company file is brought up to date with its pages and people intact', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'co-')), 'company.db'); new Db(file).close();
  // Take it back to how the version before these additions left it.
  const raw = new DatabaseSync(file); raw.exec(`ALTER TABLE runs DROP COLUMN steps; ALTER TABLE runs DROP COLUMN waited; ALTER TABLE runs DROP COLUMN waiting_since; DROP TABLE waiting_events; DROP TABLE library_versions; DROP TABLE outside_memory; ALTER TABLE files DROP COLUMN withdrawn; ALTER TABLE runs DROP COLUMN connection_id; ALTER TABLE employees DROP COLUMN connection_id; DROP TABLE connections; DROP TABLE access; ALTER TABLE events DROP COLUMN actor; PRAGMA user_version=1;
    INSERT INTO departments(id,name) VALUES ('d_1','L'); INSERT INTO employees(id,profile,name,department_id,api_key,tool_token,created_at) VALUES ('e_1','p','Ada','d_1','k','t',1); INSERT INTO library VALUES ('b_1','Old','text',NULL,NULL,5);`); raw.close();
  const co = new Company(new Db(file)); assert.equal(co.viewEmployee(co.employee('e_1')).connection, null); assert.equal(co.knowledge.page('b_1').versions[0].body, 'text'); co.db.close();
});

test('the new requests work, and an exported company keeps its connections without their keys', async () => {
  const s = setup(), d = s.make(), api = createApi({ company: s.co, runtime: new FakeRuntime(), dispatcher: d }) as any;
  const c = await api('POST', '/api/connections', { name: 'Crew', kind: 'a2a', url: 'http://localhost:9999', key: 'zz' }); assert.equal(c.hasKey, true); assert.equal(c.key, undefined);
  await assert.rejects(api('POST', '/api/connections', { name: 'Bad', kind: 'a2a', url: 'file:///etc' }), /http/);
  assert.equal((await api('GET', '/api/connections')).kinds.length, 3); s.hire('Remy', null, { connection: c.id });
  const t = setup(); t.co.insight.import(await api('GET', '/api/export')); const v = t.co.view(); assert.equal(v.employees[0].connection, v.connections[0].id); assert.equal(v.connections[0].hasKey, false);
  const page = await api('POST', '/api/library', { title: 'P', body: 'x' }); assert.equal((await api('GET', `/api/library/${page.id}`)).versions.length, 1); await api('DELETE', `/api/library/${page.id}`); assert.equal((await api('GET', '/api/library/removed')).length, 1);
  const r = await api('POST', '/api/routines', { to: s.hire('Ada'), title: 'H', trigger: 'hook' }); assert.deepEqual(await api('GET', `/api/routines/${r.id}/events`), { waiting: [], handled: [] });
  const w = await api('POST', '/api/assignments', { to: r.to, title: 'x' }); assert.equal((await api('GET', `/api/assignments/${w.id}/undo`)).possible, false);
});
