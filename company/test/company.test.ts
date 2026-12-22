import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITS } from '../src/company.ts';
import { handleMcp } from '../src/tools.ts';
import { setup, until } from './fake.ts';

const status = (s: ReturnType<typeof setup>, id: string) => s.co.assignment(id).status;

test('reporting lines cannot loop, and firing someone moves their team up', () => {
  const s = setup(), a = s.hire('Ada'), b = s.hire('Ben', a), c = s.hire('Cy', b);
  assert.throws(() => s.co.editEmployee(a, { reportsTo: c }), /own manager/);
  assert.throws(() => s.co.editEmployee(a, { reportsTo: a }), /own manager/);
  s.co.fire(b);
  assert.equal(s.co.employee(c).reports_to, a);
  assert.throws(() => s.co.hire({ name: 'Di', department: s.dept, reportsTo: b }), /no longer works/);
});

test('an assignment runs with the employee\'s own model and instructions, and finishes', async () => {
  const s = setup(), d = s.make(); d.start();
  const a = s.hire('Ada', null, { model: 'm1', provider: 'p1', about: 'Be brief.' });
  s.rt.script = () => 'All done';
  const w = s.co.assign({ to: a, title: 'Plan', brief: 'The week' }).id;
  await until(() => status(s, w) === 'done');
  const [r] = [...s.rt.runs.values()];
  assert.equal(r.req.model, 'm1'); assert.equal(r.req.provider, 'p1');
  assert.match(r.req.instructions, /Be brief\./); assert.match(r.req.input, /Plan\n\nThe week/);
  assert.equal(s.co.assignment(w).result, 'All done'); assert.equal(s.co.used(a), 10);
  await d.close();
});

test('a manager hands work out, waits, and gets all reports together once', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss), c = s.hire('Cy', boss), other = s.hire('Di');
  let turns = 0;
  s.rt.script = r => {
    if (r.agent.id !== boss) return `report by ${r.agent.id}`;
    if (turns++) return 'final';
    assert.throws(() => s.co.handOut(boss, { to: other, title: 'x' }), /does not report to you/);
    s.co.handOut(boss, { to: b, title: 'One', done_when: 'ok' }); s.co.handOut(boss, { to: c, title: 'Two', done_when: 'ok' });
    return 'handed out';
  };
  d.start();
  const w = s.co.assign({ to: boss, title: 'Big job' }).id;
  await until(() => status(s, w) === 'done');
  assert.equal(turns, 2); assert.equal(s.co.assignment(w).result, 'final');
  const last = [...s.rt.runs.values()].filter(r => r.agent.id === boss).at(-1)!;
  assert.match(last.req.input, new RegExp(`report by ${b}`)); assert.match(last.req.input, new RegExp(`report by ${c}`));
  assert.doesNotMatch(last.req.input, /Assignment from/);
  await d.close();
});

test('a manager can send work back and the same person redoes it', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss);
  let turn = 0, piece = '', tries = 0;
  s.rt.script = r => {
    if (r.agent.id === b) return `try ${++tries}`;
    turn++;
    if (turn === 1) piece = s.co.handOut(boss, { to: b, title: 'Draft', done_when: 'ok' }).id;
    if (turn === 2) s.co.requestChanges(boss, piece, 'Shorter');
    return `turn ${turn}`;
  };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id;
  await until(() => status(s, w) === 'done');
  assert.equal(tries, 2); assert.equal(turn, 3); assert.equal(s.co.assignment(w).result, 'turn 3');
  await d.close();
});

test('questions go to the manager, then to the owner if the manager ignores them', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss);
  let piece = '', asked = false; const seen: string[] = [];
  s.rt.script = r => {
    if (r.agent.id === boss) { if (!piece) piece = s.co.handOut(boss, { to: b, title: 'Draft', done_when: 'ok' }).id; seen.push(r.req.input); return 'ok'; }
    if (!asked) { asked = true; s.co.ask(b, 'Red or blue?'); return 'waiting'; }
    assert.match(r.req.input, /Blue/); return 'used blue';
  };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id;
  await until(() => piece && s.co.viewAssignment(s.co.assignment(piece)).forOwner, 'escalation');
  assert.match(seen[1], /Red or blue\?/); assert.equal(status(s, w), 'waiting');
  s.co.note(piece, 'Blue');
  await until(() => status(s, w) === 'done');
  await d.close();
});

test('a question asked while the team finishes is not lost', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss);
  s.rt.script = r => { if (r.agent.id === b) return 'b done'; if (r.req.input.includes('Yes')) { assert.match(r.req.input, /b done/); return 'end'; } };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id;
  const run = await until(() => s.co.liveRun(boss)?.remote_id && s.rt.live()[0]);
  const p = s.co.handOut(boss, { to: b, title: 'P', done_when: 'ok' }).id; s.co.ask(boss, 'Go on?');
  await until(() => status(s, p) === 'done'); s.rt.end(run.id, { output: 'x' });
  await until(() => status(s, w) === 'blocked'); assert.equal(s.co.assignment(w).question, 'Go on?');
  s.co.note(w, 'Yes'); await until(() => status(s, w) === 'done');
  await d.close();
});

test('stopping work reaches the live run and everything beneath it', async () => {
  const s = setup(), d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss);
  s.rt.script = r => { if (r.agent.id === boss) { s.co.handOut(boss, { to: b, title: 'P', done_when: 'ok' }); return 'x'; } };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id;
  const run = await until(() => s.co.liveRun(b)?.remote_id && s.rt.live()[0]);
  s.co.cancel(w);
  await until(() => s.rt.runs.get(run.id)!.state.status === 'cancelled' && !s.co.liveRuns().length);
  assert.equal(status(s, w), 'cancelled'); assert.equal(s.co.children(w)[0].status, 'cancelled');
  await d.close();
});

test('pause stops the turn and keeps the work; resume carries on', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'); d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id;
  await until(() => s.co.liveRun(a)?.remote_id);
  s.co.pause(a); await until(() => !s.co.liveRun(a)); assert.equal(status(s, w), 'queued');
  s.rt.script = () => 'done'; await new Promise(r => setTimeout(r, 60)); assert.equal(s.rt.starts, 1);
  s.co.resume(a); await until(() => status(s, w) === 'done');
  await d.close();
});

test('a monthly token limit pauses the employee until it is raised', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada', null, { monthlyTokens: 5 }); s.rt.script = () => 'ok'; d.start();
  const one = s.co.assign({ to: a, title: '1' }).id, two = s.co.assign({ to: a, title: '2' }).id;
  await until(() => status(s, one) === 'done');
  assert.equal(s.co.employee(a).pause_reason, 'limit'); assert.equal(status(s, two), 'queued');
  assert.throws(() => s.co.resume(a), /token limit/);
  s.co.editEmployee(a, { monthlyTokens: 100 }); await until(() => status(s, two) === 'done');
  await d.close();
});

test('approvals wait for the owner and expire with the run', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'); d.start();
  s.co.assign({ to: a, title: 'Job' });
  const run = await until(() => s.co.liveRun(a)?.remote_id && s.rt.live()[0]);
  Object.assign(s.rt.runs.get(run.id)!.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'rm -rf /', reason: 'dangerous' }] });
  const p = await until(() => s.co.view().approvals[0]);
  assert.equal(p.command, 'rm -rf /'); assert.equal(s.co.view().employees[0].activity, 'needs-approval');
  s.rt.end(run.id); await until(() => !s.co.liveRun(a)); assert.equal(s.co.approval(p.id).status, 'expired');
  await d.close();
});

test('owner notes reach a run in progress, or the next turn if it cannot take them', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'); d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id;
  const run = await until(() => s.co.liveRun(a)?.status === 'running' && s.rt.live()[0]);
  s.co.note(w, 'Use blue'); await until(() => s.rt.runs.get(run.id)!.steered.length);
  s.rt.refuseSteer = true; s.co.note(w, 'Use green'); s.rt.script = r => { assert.match(r.req.input, /green/); assert.doesNotMatch(r.req.input, /blue/); return 'ok'; };
  await new Promise(r => setTimeout(r, 30)); s.rt.end(run.id, { output: 'first' });
  await until(() => status(s, w) === 'done'); assert.equal(s.co.assignment(w).result, 'ok');
  await d.close();
});

test('a restart picks up the live run instead of starting another', async () => {
  const s = setup(), a = s.hire('Ada'), d = s.make(); d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id;
  const run = await until(() => s.co.liveRun(a)?.remote_id && s.rt.live()[0]);
  await d.close(); s.rt.end(run.id, { output: 'finished while away' });
  const again = s.make(); again.start(); await until(() => status(s, w) === 'done');
  assert.equal(s.rt.starts, 1); assert.equal(s.co.assignment(w).result, 'finished while away');
  await again.close();
});

test('an unreachable Hermes holds work back without failing it', async () => {
  const s = setup(), a = s.hire('Ada'), d = s.make(); s.rt.down = true; s.rt.script = () => 'ok'; d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id;
  await until(() => d.problem); await new Promise(r => setTimeout(r, 50));
  assert.equal(status(s, w), 'running'); assert.equal(s.co.assignment(w).attempts, 0);
  s.rt.down = false; await until(() => status(s, w) === 'done'); assert.equal(d.problem, '');
  await d.close();
});

test('failures are retried, then reported to the manager', async () => {
  const s = setup(); let t = Date.now(); s.co.now = () => t;
  const d = s.make(), boss = s.hire('Ada'), b = s.hire('Ben', boss); let turn = 0, tries = 0;
  s.rt.script = r => {
    if (r.agent.id === boss) { if (!turn++) s.co.handOut(boss, { to: b, title: 'P', done_when: 'ok' }); else assert.match(r.req.input, /Could not finish: boom/); return 'ok'; }
    tries++; setImmediate(() => s.rt.end('h-' + r.key, { status: 'failed', error: 'boom' }));
  };
  d.start(); const w = s.co.assign({ to: boss, title: 'Job' }).id;
  await until(() => { t += 1000; return status(s, w) === 'done'; });
  assert.equal(tries, LIMITS.attempts); assert.equal(s.co.children(w)[0].status, 'failed');
  await d.close();
});

test('a run Hermes lost is tried again', async () => {
  const s = setup(); let t = Date.now(); s.co.now = () => t; const d = s.make(), a = s.hire('Ada'); d.start();
  const w = s.co.assign({ to: a, title: 'Job' }).id;
  const run = await until(() => s.co.liveRun(a)?.remote_id && s.rt.live()[0]);
  s.rt.script = () => 'second'; s.rt.end(run.id, { status: 'cancelled' });
  await until(() => { t += 1000; return status(s, w) === 'done'; }); assert.equal(s.rt.starts, 2);
  await d.close();
});

test('one person never does two things at once, and the company cap holds', async () => {
  const s = setup(), d = s.make(), p = ['A', 'B', 'C'].map(n => s.hire(n)); s.co.editSettings({ maxWorking: 2 }); d.start();
  for (const e of p) for (const n of [1, 2]) s.co.assign({ to: e, title: `${n}` });
  await until(() => s.rt.live().length === 2); await new Promise(r => setTimeout(r, 60));
  const live = s.co.liveRuns(); assert.equal(live.length, 2); assert.equal(new Set(live.map(r => r.employee_id)).size, 2);
  await d.close();
});

test('tools refuse what the reporting lines do not allow', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'), b = s.hire('Ben'); d.start();
  const call = (who: string, name: string, args = {}) => handleMcp(s.co, s.co.employee(who), { id: 1, method: 'tools/call', params: { name, arguments: args } })!.result;
  assert.match(call(a, 'assign_work', { to: b, title: 'x', brief: 'y' }).content[0].text, /no assignment in progress/);
  s.co.assign({ to: a, title: 'Job' }); const other = s.co.assign({ to: b, title: 'Private' }).id;
  await until(() => s.co.liveRun(a)?.remote_id && s.co.liveRun(b)?.remote_id);
  for (const [n, v] of [['assign_work', { to: b, title: 'x', brief: 'y' }], ['request_changes', { work_id: other, feedback: 'x' }], ['answer_question', { work_id: other, answer: 'x' }], ['ask_question', {}], ['assign_work', { to: 7 }]] as const)
    assert.equal(call(a, n, v).isError, true, n);
  assert.equal(handleMcp(s.co, s.co.employee(a), { id: 1, method: 'tools/call', params: { name: 'constructor' } })!.error.code, -32602);
  await d.close();
});
