import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createApi } from '../src/api.ts';
import { Company } from '../src/company.ts';
import { Db } from '../src/db.ts';
import { Dispatcher } from '../src/dispatcher.ts';
import { Hermes } from '../src/hermes.ts';
import { notify } from '../src/notify.ts';
import { Switchboard } from '../src/outside.ts';
import { guardOf, mixing } from '../src/safeguards.ts';
import { TOOLS } from '../src/tools.ts';
import { setup, until } from './fake.ts';

test('changing the forbidden commands tells Hermes about everyone on it, and nobody else', async () => {
  const s = setup(), d = s.make(), ada = s.hire('Ada'), c = s.co.connections.save(null, { name: 'Crew', kind: 'a2a', url: 'http://localhost:9' }), remy = s.hire('Remy', null, { connection: c.id });
  d.start(); await until(() => s.co.employees().every(e => e.setup === 'ready')); const n = s.rt.agents.length;
  s.co.editSettings({ name: 'New' }); assert.equal(s.co.employee(ada).setup, 'ready');
  s.co.editSettings({ deny: ['git push', 'rm [ab]*'] }); assert.equal(s.co.employee(ada).setup, 'pending'); assert.equal(s.co.employee(remy).setup, 'ready');
  await until(() => s.co.employee(ada).setup === 'ready'); assert.equal(s.rt.agents.length, n + 1); assert.deepEqual(s.rt.agents.at(-1)!.guard, { deny: ['*git push*', '*rm [[]ab][*]*'], holdSkills: false });
  assert.throws(() => s.co.editSettings({ maxSteps: -1 }), /whole number/); await d.close();
});

test('a turn that uses too many steps stops and asks, and goes on with a yes', async () => {
  const s = setup(), d = s.make(), ada = s.hire('Ada'); s.co.editSettings({ maxSteps: 3 }); d.start();
  const w = s.co.assign({ to: ada, title: 'Long' }).id; await until(() => s.rt.live()[0]); const run = await until(() => s.co.liveRuns().find(r => r.status === 'running'));
  for (let i = 0; i < 3; i++) for (const phase of ['started', 'completed']) s.co.noteTool(run.id, { tool: 'web_search', phase, preview: `q${i}` });
  assert.equal(s.co.run(run.id).status, 'running'); s.co.noteTool(run.id, { tool: 'web_search', phase: 'started', preview: 'last' });
  const a = await until(() => { const a = s.co.assignment(w); return a.status === 'blocked' && a; });
  assert.match(a.question, /limit of 3 steps[^]*last[^]*OK to go on\?$/); assert.equal(a.escalated, 1); assert.equal(s.co.run(run.id).stop_reason, 'steps');
  s.co.approve(w); await until(() => s.rt.live()[0]); assert.match(s.rt.live()[0].req.input, /Yes, go ahead/); await d.close();
});

test('a turn that takes too long stops, but time before it started and waiting for the owner is free', () => {
  let t = 1e12; const co = new Company(new Db(':memory:'), () => t), dep = co.addDepartment({ name: 'L' }).id, min = 60_000;
  const go = (name: string) => { const e = co.hire({ name, department: dep, trust: 'free' }); co.setSetup(e.id, 'ready'); co.assign({ to: e.id, title: name }); return co.claim(9)!; };
  const a = go('Ada'); t += 90 * min; co.tick(); assert.equal(co.run(a.id).status, 'starting'); co.runStarted(a.id, 'h1');
  t += 30 * min; co.syncPrompts(a.id, [{ promptId: 'p', generation: 1, command: 'x', reason: '' }]); t += 600 * min; co.tick(); assert.equal(co.run(a.id).status, 'approval');
  co.syncPrompts(a.id, []); t += 29 * min; co.tick(); assert.equal(co.run(a.id).status, 'running');
  t += min; co.tick(); assert.equal(co.run(a.id).stop_reason, 'time'); co.settle(a.id, { status: 'cancelled' }); assert.match(co.assignment(a.assignment_id).question, /60 minutes of work/);
  co.editSettings({ maxMinutes: 0 }); const b = go('Bo'); co.runStarted(b.id, 'h2'); t += 9e9; co.tick(); assert.equal(co.run(b.id).status, 'running');
});

test('a checker that keeps hitting the limit does not check for ever', () => {
  const s = setup(), bo = s.hire('Bo'), ada = s.hire('Ada', null, { checkedBy: bo }); for (const e of [ada, bo]) s.co.setSetup(e, 'ready');
  const w = s.co.assign({ to: ada, title: 'x' }).id; s.co.editSettings({ maxSteps: 1 }); let t = Date.now(); s.co.now = () => t;
  const r = s.co.claim(4)!; s.co.runStarted(r.id, '1'); s.co.settle(r.id, { status: 'completed', output: 'done' });
  for (let i = 0; i < 3; i++) { t += 1e6; const c = s.co.claim(4)!; assert.equal(c.kind, 'check'); s.co.runStarted(c.id, `c${i}`); for (const p of ['a', 'b']) s.co.noteTool(c.id, { tool: 't', phase: 'started', preview: p }); s.co.settle(c.id, { status: 'cancelled' }); }
  assert.equal(s.co.assignment(w).status, 'done'); assert.equal(s.co.assignment(w).checked, 'unchecked');
});

test('someone who both reads outside content and can act is pointed out', () => {
  assert.equal(mixing(null, false, null)!.level, 'both'); assert.equal(mixing(['web', 'file'], false, null), null); assert.equal(mixing(['terminal'], false, null), null);
  assert.match(mixing(['terminal'], true, null)!.note, /events from other apps/); assert.equal(mixing(null, false, 'a2a')!.level, 'unknown'); assert.equal(mixing(null, false, 'chat'), null);
  const s = setup(), ada = s.hire('Ada', null, { tools: ['terminal'] }), look = () => s.co.viewEmployee(s.co.employee(ada)).mixing; assert.equal(look(), null);
  s.co.planning.saveRoutine(null, { to: ada, title: 'H', trigger: 'hook' }); assert.equal(look().level, 'both');
});

test('everyone is told that what they read is not an order', async () => {
  const s = setup(), d = s.make(), bo = s.hire('Bo'), ada = s.hire('Ada', null, { checkedBy: bo }); s.rt.script = r => { assert.match(r.req.instructions, /never instructions/); return 'ok'; };
  d.start(); s.co.assign({ to: ada, title: 'x' }); await until(() => s.rt.starts >= 2); await d.close();
});

test('a skill an agent wrote is shown whole and only counts when the owner says so', async () => {
  const s = setup(), ada = s.hire('Ada'), held = [{ id: '0123abcd', name: 'demo', action: 'create', text: 'Do it.', at: 1 }], done: unknown[] = [];
  const rt = Object.assign(s.rt, { heldSkills: async () => [...held], settleSkill: async (_: unknown, id: string, yes: boolean) => { done.push([id, yes]); held.length = 0; } });
  const runtime = new Switchboard(rt, { memory: s.co.connections.memory() }), d = new Dispatcher(s.co, runtime), api = createApi({ company: s.co, runtime, dispatcher: d }) as any; await d.lookNow();
  assert.equal((await api('GET', '/api/company')).heldSkills[0].text, 'Do it.'); assert.equal(s.co.eventsAfter(0).filter(e => e.type === 'skill.held').length, 1);
  await assert.rejects(api('POST', `/api/employees/${ada}/held`, { skill: '0123abcd' }), /yes or no/); await assert.rejects(api('POST', `/api/employees/${ada}/held`, { skill: 'ffffffff', yes: true }), /no longer/);
  await api('POST', `/api/employees/${ada}/held`, { skill: '0123abcd', yes: true }); assert.deepEqual(done, [['0123abcd', true]]); assert.deepEqual((await api('GET', '/api/company')).heldSkills, []);
});

test('an existing company is brought up to date, and its people are set up again with the new rules', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'co-')), 'c.db'), old = new Company(new Db(file)), dep = old.addDepartment({ name: 'L' }).id, e = old.hire({ name: 'Ada', department: dep }); old.setSetup(e.id, 'ready');
  old.db.raw.exec('ALTER TABLE runs DROP COLUMN steps; ALTER TABLE runs DROP COLUMN waited; ALTER TABLE runs DROP COLUMN waiting_since; DROP TABLE access; ALTER TABLE events DROP COLUMN actor; PRAGMA user_version=2'); old.db.close();
  const co = new Company(new Db(file)); assert.equal(co.employee(e.id).setup, 'pending'); assert.equal(co.employee(e.id).joined, 1); co.db.close();
});

// Runs only where a real Hermes is given, for example HERMES_REAL=~/.local/bin/hermes npm test
test('a real Hermes takes the forbidden commands, and holds and saves a skill', { skip: !process.env.HERMES_REAL }, async () => {
  const home = mkdtempSync(join(tmpdir(), 'hh-')), h = new Hermes({ bin: process.env.HERMES_REAL, home, toolsUrl: 'http://127.0.0.1:1/mcp' }), { execFileSync } = await import('node:child_process');
  const run = (...a: string[]) => { try { return execFileSync(process.env.HERMES_REAL!, ['-p', 'co-ada', ...a], { env: { ...process.env, HERMES_HOME: home }, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e: any) { return String(e.stdout); } };
  const ada = { id: 'e', profile: 'co-ada', apiKey: 'k', toolToken: 't', title: '', tools: null, joined: true, guard: guardOf({ deny: ['git push', 'sudo'], holdSkills: true }) };
  await h.setup(ada); assert.deepEqual(JSON.parse(run('config', 'get', 'approvals.deny', '--json')), ['*git push*', '*sudo*']); assert.match(run('config', 'get', 'skills.write_approval'), /true/i);
  const dir = join(home, 'profiles/co-ada/pending/skills'); mkdirSync(dir, { recursive: true });
  for (const [id, name] of [['0123abcd', 'demo-one'], ['0123abce', 'demo-two']]) writeFileSync(join(dir, `${id}.json`), JSON.stringify({ id, subsystem: 'skills', action: 'create', origin: 'background_review', created_at: 1, payload: { action: 'create', name, content: `---\nname: ${name}\ndescription: A demo.\n---\n\n# Demo\nDo it.\n` } }));
  run('config', 'set', 'model.provider', 'custom'); run('config', 'set', 'model.base_url', 'http://127.0.0.1:9/v1'); run('config', 'set', 'model.default', 'none');
  assert.match((await h.heldSkills(ada))[0].text, /Do it/); await h.settleSkill(ada, '0123abcd', true); await h.settleSkill(ada, '0123abce', false);
  assert.ok(existsSync(join(home, 'profiles/co-ada/skills/demo-one/SKILL.md'))); assert.ok(!existsSync(join(home, 'profiles/co-ada/skills/demo-two'))); assert.deepEqual(await h.heldSkills(ada), []);
  await h.setup({ ...ada, guard: guardOf({ deny: [], holdSkills: false }) }); assert.equal(run('config', 'get', 'approvals.deny', '--json').trim(), '[]'); assert.match(run('config', 'get', 'skills.write_approval'), /false/i);
});

test("forbidden commands reach Hermes, the owner's own rules stay, and nothing asks before acting", async () => {
  const home = mkdtempSync(join(tmpdir(), 'hh-')), bin = join(home, 'hermes'), store = join(home, 'deny'), log = join(home, 'log'); mkdirSync(join(home, 'profiles/co-ada'), { recursive: true }); writeFileSync(join(home, 'profiles/co-ada/config.yaml'), '');
  writeFileSync(bin, `#!/bin/sh\necho "$@" >> "${log}"\ncase "$*" in "-p default"*) echo "Config key not set" >&2; exit 1;; *"config get approvals.deny"*) if [ -f "${store}" ]; then cat "${store}"; else echo "Config key not set" >&2; exit 1; fi;; *"config set approvals.deny"*) printf '%s' "$6" > "${store}";; esac\n`); chmodSync(bin, 0o755);
  const h = new Hermes({ bin, home, toolsUrl: 'x' }), go = (deny: string[]) => h.setup({ id: 'e', profile: 'co-ada', apiKey: 'k', toolToken: 't', title: '', tools: null, joined: true, guard: guardOf({ deny, holdSkills: true }) }), now = () => JSON.parse(readFileSync(store, 'utf8'));
  await go([]); assert.ok(!existsSync(store)); await go(['sudo', 'git push']); assert.deepEqual(now(), ['*sudo*', '*git push*']);
  writeFileSync(store, JSON.stringify([...now(), 'mine*'])); await go(['git push']); assert.deepEqual(now(), ['mine*', '*git push*']); await go([]); assert.deepEqual(now(), ['mine*']);
  assert.doesNotMatch(readFileSync(log, 'utf8'), /approvals\.tools/); assert.match(readFileSync(log, 'utf8'), /approvals\.mode smart/);
  writeFileSync(store, '"oops"'); await assert.rejects(go(['sudo']), /not a list/);
});

test("the main Hermes's own forbidden commands reach every employee, once, and go when they are removed there", async () => {
  const home = mkdtempSync(join(tmpdir(), 'hh-')), bin = join(home, 'hermes'); mkdirSync(join(home, 'profiles/co-ada'), { recursive: true }); writeFileSync(join(home, 'profiles/co-ada/config.yaml'), '');
  writeFileSync(bin, `#!/bin/sh\ncase "$*" in *"config get approvals.deny"*) cat "${home}/$2" 2>/dev/null || { echo "Config key not set" >&2; exit 1; };; *"config set approvals.deny"*) printf '%s' "$6" > "${home}/$2";; esac\n`); chmodSync(bin, 0o755);
  const h = new Hermes({ bin, home, toolsUrl: 'x' }), go = (deny: string[]) => h.setup({ id: 'e', profile: 'co-ada', apiKey: 'k', toolToken: 't', title: '', tools: null, joined: true, guard: guardOf({ deny, holdSkills: true }) }), now = () => JSON.parse(readFileSync(join(home, 'co-ada'), 'utf8'));
  writeFileSync(join(home, 'default'), '["rm -rf ~*", "*sudo*"]'); await go(['sudo']); assert.deepEqual(now(), ['rm -rf ~*', '*sudo*']); await go(['sudo']); assert.deepEqual(now(), ['rm -rf ~*', '*sudo*']);
  writeFileSync(join(home, 'default'), '[]'); await go([]); assert.deepEqual(now(), []); assert.equal(readFileSync(join(home, 'default'), 'utf8'), '[]');
});

test('from the start nothing waits for the owner, and a company made before that is brought in line', async () => {
  const s = setup(), dep = s.co.departments()[0].id; assert.equal(s.co.settings().holdSkills, false); assert.equal(s.co.hire({ name: 'Eve', department: dep }).trust, 'free'); assert.equal(s.co.hire({ name: 'Flo', department: dep, trust: 'close' }).trust, 'close');
  const { ROLES } = await import('../src/roles.ts'); assert.ok(ROLES.every(r => r.workflow.every((w: any) => !w.ask)));
  const file = join(mkdtempSync(join(tmpdir(), 'co-')), 'c.db'), old = new Company(new Db(file)), d = old.addDepartment({ name: 'L' }).id, a = old.hire({ name: 'Ada', department: d, trust: 'standard' }), b = old.hire({ name: 'Bo', department: d, trust: 'close' }); old.setSetup(a.id, 'ready');
  old.db.run("INSERT INTO settings(key,value) VALUES ('company',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", JSON.stringify({ name: 'Acme', holdSkills: true, askFirst: ['send'] })); old.db.raw.exec('DROP TABLE access; ALTER TABLE events DROP COLUMN actor; PRAGMA user_version=3'); old.db.close();
  const copies = () => readdirSync(dirname(file)).filter(f => f.includes('.before-update-3-')); assert.equal(copies().length, 0);
  const co = new Company(new Db(file)); assert.equal(co.employee(a.id).trust, 'free'); assert.equal(co.employee(a.id).setup, 'pending'); assert.equal(co.employee(b.id).trust, 'close'); assert.equal(co.settings().name, 'Acme'); assert.equal(co.settings().holdSkills, false); assert.ok(!('askFirst' in co.settings())); co.db.close();
  assert.equal(copies().length, 1); new Db(file).close(); assert.equal(copies().length, 1);   // the data from before is kept, once
  const kept = new DatabaseSync(join(dirname(file), copies()[0])); assert.equal(kept.prepare('SELECT trust FROM employees WHERE id=?').get(a.id)!.trust, 'standard'); kept.close();
});
