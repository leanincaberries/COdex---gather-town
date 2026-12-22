// The permanent record: what was changed, who did it, and the daily copies.
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { backUp } from '../src/backup.ts';
import { Company } from '../src/company.ts';
import { Db } from '../src/db.ts';
import { createServer } from '../src/server.ts';
import { setup, until } from './fake.ts';

async function open() {
  const s = setup(), d = s.make(); d.start(); const key = s.co.access.owner();
  const srv = createServer({ company: s.co, runtime: s.rt, dispatcher: d, get ownerKey() { return s.co.access.owner(); }, publicDir: join(import.meta.dirname, '../public') });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
  const as = (key: string) => async (method: string, path: string, body?: unknown) => { const r = await fetch(base + path, { method, headers: { authorization: `Bearer ${key}` }, body: body === undefined ? undefined : JSON.stringify(body) }); return { status: r.status, body: await r.json() as any }; };
  const last = (type: string) => { const e = s.co.db.get('SELECT * FROM events WHERE type=? ORDER BY id DESC LIMIT 1', type); return e && s.co.viewEvent(e); };
  return { ...s, d, base, key, as, me: as(key), last, close: async () => { srv.close(); srv.closeAllConnections(); await d.close(); } };
}

test('the record keeps the old and new value of what was changed, and only that', async () => {
  const o = await open(), a = o.hire('Ada', null, { about: 'Plans' });
  await o.me('PATCH', '/api/settings', { mission: 'Bake', maxTokens: 500, maxWorking: 4 }); assert.deepEqual(o.last('settings.changed')!.data.changes, { mission: ['', 'Bake'], maxTokens: [0, 500] });
  await o.me('PATCH', '/api/settings', { mission: 'Bake bread' }); assert.deepEqual(o.last('settings.changed')!.data.changes, { mission: ['Bake', 'Bake bread'] });
  o.co.pause(a); const w = o.co.assign({ to: a, title: 'Job', maxTokens: 10 }).id;
  await o.me('PATCH', `/api/assignments/${w}`, { maxTokens: 0, priority: 0, due: 5e12 }); assert.deepEqual(o.last('assignment.edited')!.data.changes, { due: [null, 5e12], max_tokens: [10, 0] });
  await o.me('PATCH', `/api/employees/${a}`, { about: 'Plans and checks', title: '' }); assert.deepEqual(o.last('employee.changed')!.data.changes, { about: ['Plans', 'Plans and checks'] });
  await o.me('PATCH', `/api/departments/${o.dept}`, { name: 'Bosses' }); assert.deepEqual(o.last('department.changed')!.data.changes, { name: ['Leadership', 'Bosses'] });
  await o.close();
});

test('no key ever reaches the record', async () => {
  const o = await open(), a = o.hire('Ada');
  await o.me('PATCH', '/api/settings', { notifyUrl: 'https://hooks.slack.com/services/T0/B0/SECRETHOOK' }); assert.deepEqual(o.last('settings.changed')!.data.changes.notifyUrl, ['', 'https://hooks.slack.com/…']);
  await o.me('PATCH', '/api/settings', { notifyUrl: 'https://hooks.slack.com/services/T0/B0/SECRETHOOK2' }); assert.ok(o.last('settings.changed')!.data.changes.notifyUrl);
  await o.me('POST', '/api/connections', { name: 'Crew', kind: 'chat', url: 'http://localhost:9', key: 'SECRETCONN' }); await o.me('PATCH', `/api/employees/${a}`, { title: 'Boss' });
  const helper = (await o.me('POST', '/api/access', { name: 'Grok Bot' })).body.key as string; await o.as(helper)('POST', '/api/halt', {}); await o.me('POST', '/api/access/owner', {});
  const all = o.co.db.all('SELECT data FROM events').map(e => e.data).join('\n'), e = o.co.employee(a);
  for (const k of ['SECRETHOOK', 'SECRETCONN', helper, o.key, o.co.access.owner(), e.api_key, e.tool_token]) assert.ok(!all.includes(k)); await o.close();
});

test('a named key does the work under its own name, cannot make keys, and stops the moment it is switched off', async () => {
  const o = await open(), a = o.hire('Ada'); assert.equal(o.last('employee.hired')!.by, null);   // nobody signed in did this
  for (const name of ['', 'owner', 'You']) assert.equal((await o.me('POST', '/api/access', { name })).status, 400);
  const made = await o.me('POST', '/api/access', { name: 'Grok Bot' }), key = made.body.key, bot = o.as(key); assert.equal(made.status, 200); assert.equal((await o.me('POST', '/api/access', { name: 'grok bot' })).status, 409);
  assert.ok(!JSON.stringify(o.co.db.all('SELECT * FROM access')).includes(key)); assert.ok(!JSON.stringify((await o.me('GET', '/api/access')).body).includes(key));   // shown once, and not kept
  await bot('PATCH', '/api/settings', { mission: 'By bot' }); assert.equal(o.last('settings.changed')!.by, 'Grok Bot'); await o.me('PATCH', '/api/settings', { mission: 'By me' }); assert.equal(o.last('settings.changed')!.by, 'owner');
  const w = (await bot('POST', '/api/assignments', { to: a, title: 'Job' })).body.id; assert.equal(o.last('assignment.queued')!.by, 'Grok Bot'); await until(() => o.co.assignment(w).status === 'running' && o.rt.live()[0]); assert.equal(o.last('run.started')!.by, null);   // the company's own doing
  assert.equal((await bot('GET', '/api/history')).body.find((e: any) => e.type === 'settings.changed').by, 'owner');
  for (const [m, p, b] of [['POST', '/api/access', { name: 'Second' }], ['POST', '/api/access/owner', {}], ['PATCH', `/api/access/${made.body.id}`, { on: true }]] as const) assert.equal((await bot(m, p, b)).status, 403);
  const feed = await fetch(o.base + '/api/events', { headers: { authorization: `Bearer ${key}` } }), ended = (async () => { for await (const _ of feed.body!); })();
  assert.equal((await o.me('PATCH', `/api/access/${made.body.id}`, { on: false })).status, 200); assert.equal((await bot('GET', '/api/company')).status, 401); await ended;   // what it was listening to closes too
  await o.me('PATCH', `/api/access/${made.body.id}`, { on: true }); assert.equal((await bot('GET', '/api/company')).status, 200); await o.close();
});

test('an approval is recorded under whoever answered, also when the reply comes late', async () => {
  const o = await open(), a = o.hire('Ada'), bot = o.as((await o.me('POST', '/api/access', { name: 'Grok Bot' })).body.key); o.co.assign({ to: a, title: 'Job' });
  const run = await until(() => o.co.liveRun(a)?.remote_id && o.rt.live()[0]), far = o.rt.runs.get(run.id)!; let reply = () => {}, asked = false; o.rt.decide = () => new Promise<void>(r => { asked = true; reply = r; });
  Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'rm x', reason: '' }] }); const p = await until(() => o.co.view().approvals[0]);
  const pressed = bot('POST', `/api/approvals/${p.id}`, { choice: 'once' }); await until(() => asked); await o.me('PATCH', '/api/settings', { mission: 'x' }); reply(); await pressed;
  assert.equal(o.last('approval.asked')!.by, null); assert.equal(o.last('approval.allowed')!.by, 'Grok Bot'); await o.close();
});

test('a new owner key shuts the old one out', async () => {
  const o = await open(), fresh = (await o.me('POST', '/api/access/owner', {})).body.key; assert.notEqual(fresh, o.key);
  assert.equal((await o.me('GET', '/api/company')).status, 401); assert.equal((await o.as(fresh)('GET', '/api/company')).status, 200); assert.equal(o.last('access.owner')!.by, 'owner');
  const enter = await fetch(`${o.base}/enter?key=${fresh}`, { redirect: 'manual' }); assert.match(enter.headers.get('set-cookie')!, new RegExp(fresh)); await o.close();
});

test("today's copy follows the company through the day, and never loses a fuller one", () => {
  const dir = mkdtempSync(join(tmpdir(), 'copies-')), co = new Company(new Db(join(dir, 'company.db'))), out = join(dir, 'backups'), names = () => readdirSync(out).sort(), day = (n: number, h = 9) => new Date(Date.UTC(2030, 0, n, h));
  const said = (f: string) => { const d = new DatabaseSync(join(out, f), { readOnly: true }); try { return d.prepare('SELECT name FROM departments ORDER BY name').all().map((r: any) => r.name); } finally { d.close(); } };
  backUp(co.db, out, day(1)); assert.deepEqual(said('company-2030-01-01.db'), []);
  co.addDepartment({ name: 'Bakery' }); writeFileSync(join(out, 'company-2030-01-01.db.part'), 'left by a crash'); backUp(co.db, out, day(1, 10)); assert.deepEqual(said('company-2030-01-01.db'), ['Bakery']); assert.deepEqual(names(), ['company-2030-01-01.db']);
  assert.equal(statSync(join(out, 'company-2030-01-01.db')).mode & 0o777, 0o600);
  const empty = new Db(':memory:'); backUp(empty, out, day(1, 11)); assert.deepEqual(said('company-2030-01-01.db'), []); assert.deepEqual(said('company-2030-01-01-110000.db'), ['Bakery']);   // the company was replaced by an emptier one: both are kept
  for (let n = 2; n <= 8; n++) backUp(co.db, out, day(n)); assert.deepEqual(names(), [2, 3, 4, 5, 6, 7, 8].map(n => `company-2030-01-0${n}.db`)); co.db.close(); rmSync(dir, { recursive: true });
});
