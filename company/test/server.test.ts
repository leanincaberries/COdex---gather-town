import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import http from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { Hermes } from '../src/hermes.ts';
import { Unavailable } from '../src/runtime.ts';
import { createServer } from '../src/server.ts';
import { setup, until } from './fake.ts';

async function open() {
  const s = setup(), d = s.make(); d.start();
  const srv = createServer({ company: s.co, runtime: s.rt, dispatcher: d, ownerKey: 'k', publicDir: join(import.meta.dirname, '../public') });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const api = async (method: string, path: string, body?: unknown, headers: Record<string, string> = { authorization: 'Bearer k' }) => { const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json().catch(() => null) as any }; };
  return { ...s, d, base, api, close: async () => { srv.close(); srv.closeAllConnections(); await d.close(); } };
}

test('the owner API needs the key, the right host and the right origin', async () => {
  const o = await open(), a = o.hire('Ada');
  assert.equal((await o.api('GET', '/api/company', undefined, {})).status, 401);
  assert.equal((await o.api('GET', '/api/company', undefined, { authorization: `Bearer ${o.co.employee(a).tool_token}` })).status, 401);
  assert.equal((await o.api('POST', '/api/assignments', { to: a, title: 'x' }, { cookie: 'owner=k', origin: 'https://evil.example' })).status, 403);
  const status = await new Promise(ok => http.get(o.base + '/api/company', { headers: { host: 'evil.example', authorization: 'Bearer k' } }, r => ok(r.statusCode)));
  assert.equal(status, 403);
  assert.equal((await o.api('GET', '/..%2fpackage.json')).status, 404);
  const text = JSON.stringify((await o.api('GET', '/api/company')).body);
  assert.ok(!text.includes(o.co.employee(a).api_key) && !text.includes(o.co.employee(a).tool_token));
  await o.close();
});

test('hire, assign, approve and follow along over HTTP', async () => {
  const o = await open();
  const hired = await o.api('POST', '/api/employees', { name: 'Ada', department: o.dept, title: 'Chief of staff' });
  assert.equal(hired.status, 200); assert.equal((await o.api('POST', '/api/employees', { department: o.dept })).status, 400);
  const feed = await fetch(o.base + '/api/events?after=0', { headers: { authorization: 'Bearer k' } }); let heard = '';
  void (async () => { for await (const c of feed.body!) heard += Buffer.from(c).toString(); })().catch(() => {});
  const w = (await o.api('POST', '/api/assignments', { to: hired.body.id, title: 'Tidy' })).body.id;
  const run = await until(() => o.co.liveRun(hired.body.id)?.remote_id && o.rt.live()[0]);
  Object.assign(o.rt.runs.get(run.id)!.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'rm x', reason: '' }] });
  const p = await until(() => o.co.view().approvals[0]);
  assert.equal((await o.api('POST', `/api/approvals/${p.id}`, { choice: 'always' })).status, 400);
  assert.equal((await o.api('POST', `/api/approvals/${p.id}`, { choice: 'once' })).status, 200);
  assert.deepEqual(o.rt.runs.get(run.id)!.decided, ['once']);
  assert.equal((await o.api('POST', `/api/approvals/${p.id}`, { choice: 'once' })).status, 409);
  o.rt.end(run.id, { output: 'Tidied' }); await until(() => o.co.assignment(w).status === 'done');
  assert.equal((await o.api('GET', `/api/assignments/${w}`)).body.runs[0].output, 'Tidied');
  await until(() => heard.includes('employee.hired') && heard.includes('assignment.done'));
  await o.close();
});

/** Someone waiting for an OK, over HTTP. `press` is the owner answering; `gone` is Hermes saying that it is no longer waiting. */
async function asked() {
  const o = await open(), a = o.hire('Ada'), w = o.co.assign({ to: a, title: 'Job' }).id as string, run = await until(() => o.co.liveRun(a)?.remote_id && o.rt.live()[0]), far = o.rt.runs.get(run.id)!;
  Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'rm x', reason: '' }] });
  const pid = (await until(() => o.co.view().approvals[0])).id as string, types = () => o.co.db.all(`SELECT type FROM events WHERE type LIKE 'approval.%' AND type<>'approval.asked'`).map(e => e.type);
  const gone = async () => { Object.assign(far.state, { status: 'running', prompts: [] }); far.bump(); await until(() => o.co.liveRun(a)?.status === 'running'); };
  return { ...o, a, w, run, far, pid, types, gone, status: () => o.co.approval(pid).status, press: (choice: string) => o.api('POST', `/api/approvals/${pid}`, { choice }) };
}
const late = () => new Unavailable('It took too long to answer', false, true), over = () => Object.assign(new Error('Hermes said: not waiting'), { status: 409 });

test('an answer Hermes acts on before it replies is kept as the answer, not as expired', async () => {
  for (const [choice, kept] of [['once', 'allowed'], ['deny', 'denied']]) {
    const o = await asked(); let reply = () => {}; o.rt.decide = () => new Promise<void>(r => { reply = r; });
    const pressed = o.press(choice); await until(() => String(reply) !== '() => {}'); await o.gone();
    assert.equal((await o.press('deny')).status, 409); assert.equal(o.status(), 'pending');   // a second press changes nothing
    reply(); assert.equal((await pressed).status, 200); assert.equal(o.status(), kept); assert.deepEqual(o.types(), ['approval.' + kept]); await o.close();
  }
});

test('an answer whose reply was lost still counts once Hermes stops waiting', async () => {
  const o = await asked(); o.rt.decide = async () => { throw late(); };
  assert.notEqual((await o.press('once')).status, 200); assert.equal(o.status(), 'pending'); await o.gone(); await until(() => o.status() === 'allowed'); assert.deepEqual(o.types(), ['approval.allowed']); await o.close();
  const p = await asked(); p.rt.decide = async () => { throw late(); }; await p.press('once'); p.rt.decide = async () => { throw over(); };   // pressed again: Hermes already had it
  assert.equal((await p.press('once')).status, 200); assert.equal(p.status(), 'allowed'); await p.close();
  const q = await asked(); q.rt.decide = async () => { throw late(); }; await q.press('once'); q.rt.decide = async () => { throw over(); };   // a different answer came too late, and the owner is told
  assert.equal((await q.press('deny')).status, 409); assert.equal(q.status(), 'allowed'); await q.close();
});

test('a request nobody answered, or whose answer never reached Hermes, still expires', async () => {
  const o = await asked(); await o.gone(); await until(() => o.status() === 'expired'); await o.close();
  const p = await asked(); p.rt.decide = async () => { throw new Unavailable('down'); }; await p.press('once'); await p.gone(); await until(() => p.status() === 'expired'); await p.close();
  const q = await asked(); q.rt.decide = async () => { throw over(); }; assert.equal((await q.press('once')).status, 409); assert.equal(q.status(), 'expired'); await q.close();
});

test('a turn that ends while the answer is on its way keeps the answer', async () => {
  const o = await asked(); let reply = () => {}; o.rt.decide = () => new Promise<void>(r => { reply = r; });
  const pressed = o.press('once'); await until(() => String(reply) !== '() => {}'); o.rt.end(o.run.id, { output: 'ok' }); await until(() => o.co.assignment(o.w).status === 'done');
  assert.equal(o.status(), 'allowed'); reply(); assert.equal((await pressed).status, 200); await o.close();
});

test('refusing a forbidden command survives a lost reply', async () => {
  const o = await open(), a = o.hire('Ada'); o.co.editSettings({ deny: ['rm -rf'] }); const w = o.co.assign({ to: a, title: 'Job' }).id; let tries = 0;
  o.rt.decide = async () => { throw ++tries === 1 ? late() : over(); };
  const run = await until(() => o.co.liveRun(a)?.remote_id && o.rt.live()[0]), far = o.rt.runs.get(run.id)!; Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'rm -rf /', reason: '' }] });
  await until(() => tries > 1); Object.assign(far.state, { status: 'running', prompts: [] }); await until(() => o.co.db.get('SELECT status FROM approvals')!.status === 'denied');
  o.rt.end(run.id, { output: 'ok' }); await until(() => o.co.assignment(w).status === 'done'); await o.close();
});

test('Hermes: a connection lost after sending may have got through, one that was refused did not', async () => {
  const srv = http.createServer(q => { q.resume().on('end', () => q.socket.destroy()); }); await new Promise<void>(r => srv.listen(0, '127.0.0.1', r)); const port = (srv.address() as AddressInfo).port;
  const go = () => new Hermes({ url: `http://127.0.0.1:${port}`, toolsUrl: 'x' }).decide({ profile: 'p', apiKey: 'k' } as any, 'r', { promptId: 'x', generation: 1, command: '', reason: '' }, 'once').then(() => null, e => e);
  const lost = await go(); assert.ok(lost instanceof Unavailable); assert.equal(lost.unsure, true); await new Promise(r => srv.close(r));
  const refused = await go(); assert.ok(refused instanceof Unavailable); assert.equal(refused.unsure, false);
});
