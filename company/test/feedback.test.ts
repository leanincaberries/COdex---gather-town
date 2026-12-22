// Long tools, who is holding up a manager's team, and a whole job on one line of time.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LIMITS } from '../src/company.ts';
import { setup, until } from './fake.ts';

type S = ReturnType<typeof setup>;
const live = (s: S, e: string) => until(() => s.co.liveRun(e)?.status === 'running' && s.co.liveRun(e), 'a live run');
const tool = (s: S, rid: string, phase: 'started' | 'completed', name = 'terminal', call = '') => s.co.noteTool(rid, { tool: name, phase, preview: phase === 'started' ? 'npm run build' : 'ok', error: false, call });
function clock(s: S) { let t = Date.now(); s.co.now = () => t; return async (minutes: number) => { for (let i = 0; i < minutes; i++) { t += 60_000; await new Promise(r => setTimeout(r, 25)); } }; }

test('a long tool is work, not silence, but not forever', async () => {
  const s = setup(), pass = clock(s), d = s.make(), a = s.hire('Ada'); s.co.editSettings({ maxMinutes: 0 }); d.start();
  s.co.assign({ to: a, title: 'Build it' }); const run = await live(s, a), now = () => s.co.standing.of(s.co.employee(a)), said = () => s.co.db.all(`SELECT id FROM events WHERE type='employee.state'`).length;
  tool(s, run.id, 'started'); await pass(7); assert.equal(now().state, 'working'); assert.match(now().why, /On one long step, terminal: npm run build/); assert.equal(s.co.viewEmployee(s.co.employee(a)).quietFor, 0);
  const n = said(); await pass(15); assert.equal(s.co.run(run.id).status, 'running', 'past the usual 20 minutes'); assert.equal(said(), n, 'time passing is not news');
  await pass(10); assert.equal(now().state, 'stalled'); assert.ok(s.co.viewEmployee(s.co.employee(a)).quietFor > 0);
  await pass(20 * LIMITS.longTool - 31); await until(() => s.co.run(run.id).stop_reason === 'silent', 'the stop'); await d.close();
});

test('once the tool has answered, the usual limit counts again', async () => {
  const s = setup(), pass = clock(s), d = s.make(), a = s.hire('Ada'); d.start();
  s.co.assign({ to: a, title: 'Build it' }); const run = await live(s, a);
  tool(s, run.id, 'started', 'terminal', 'c1'); tool(s, run.id, 'started', 'web', 'c2'); tool(s, run.id, 'completed', 'terminal', 'c1'); assert.equal(s.co.toolInHand(run)!.tool, 'web');
  tool(s, run.id, 'completed', 'web', 'c2'); assert.equal(s.co.toolInHand(run), null);
  await pass(6); assert.equal(s.co.standing.of(s.co.employee(a)).state, 'stalled'); await pass(16); assert.equal(s.co.run(run.id).stop_reason, 'silent'); await d.close();
});

/** Mia hands a piece to Lee, who hands one on to Wes. All three have ended their turn except Wes. */
async function chain(s: S) {
  const m = s.hire('Mia'), l = s.hire('Lee', m), w = s.hire('Wes', l); const root = s.co.assign({ to: m, title: 'Launch' }).id;
  const hand = async (from: string, to: string, title: string) => { const r = await live(s, from), id = s.co.change(() => s.co.create({ to, title, parent: r.assignment_id }, s.co.employee(to), from, r.assignment_id)).id as string; s.rt.end(r.remote_id, { output: 'handed on' }); return id; };
  const mid = await hand(m, l, 'Copy'), leaf = await hand(l, w, 'Headline'); await live(s, w); await until(() => s.co.assignment(mid).status === 'waiting' && s.co.assignment(root).status === 'waiting');
  return { m, l, w, root, mid, leaf };
}

test('a manager waiting for their team says who is stuck, however far down, and why', async () => {
  const s = setup(), pass = clock(s), d = s.make(); d.start(); const { m, l, w, leaf } = await chain(s), why = (who: string) => s.co.standing.of(s.co.employee(who));
  assert.deepEqual([why(m).state, why(m).why], ['waiting-on-team', '']);
  const far = s.rt.runs.get(s.co.liveRun(w)!.remote_id)!; Object.assign(far.state, { status: 'approval', prompts: [{ promptId: 'x', generation: 1, command: 'rm -r old', reason: '' }] });
  await until(() => why(m).why); assert.equal(why(m).why, 'Wes is waiting for your OK on "Headline": rm -r old'); assert.equal(why(l).why, why(m).why); assert.equal(why(m).state, 'waiting-on-team');
  await until(() => s.co.db.all(`SELECT data FROM events WHERE type='employee.state' AND employee_id=?`, m).some(e => /Wes/.test(e.data)), 'the event');
  Object.assign(far.state, { status: 'running', prompts: [] }); await until(() => why(m).why === '');
  await pass(6); assert.match(why(m).why, /Wes has gone quiet on "Headline"/);
  s.co.pause(w); await until(() => !s.co.liveRun(w)); assert.match(why(m).why, /Wes is paused/);
  s.co.resume(w); const r = await live(s, w); s.co.db.run(`UPDATE assignments SET question='Which one?',escalated=1 WHERE id=?`, leaf); s.rt.end(r.remote_id); await until(() => s.co.assignment(leaf).status === 'blocked');
  assert.match(why(m).why, /Wes is waiting for you on "Headline"/); await d.close();
});

test('a job is shown whole from any of its pieces', async () => {
  const s = setup(), d = s.make(); s.co.editSettings({ prices: { big: { input: 1e5, output: 1e5 } } }); d.start(); const { m, l, w, root, mid, leaf } = await chain(s), r = s.co.liveRun(w)!;
  tool(s, r.id, 'started', 'web', 'a'); tool(s, r.id, 'completed', 'web', 'a'); tool(s, r.id, 'started', 'terminal', 'b'); let j = s.co.insight.job(leaf);
  assert.equal(j.endedAt, null); assert.equal(j.turns.find((t: any) => t.id === r.id).tools[1].endedAt, null);
  s.rt.script = () => 'all done'; s.rt.end(r.remote_id, { output: 'done', model: 'big' }); await until(() => s.co.assignment(root).status === 'done');
  j = s.co.insight.job(leaf); assert.deepEqual(s.co.insight.job(root).turns, j.turns); assert.deepEqual(j.pieces.map((p: any) => [p.id, p.depth, p.to]), [[root, 0, m], [mid, 1, l], [leaf, 2, w]]);
  assert.ok(j.endedAt >= j.startedAt); assert.equal(j.tokens, j.turns.length * 10); assert.equal(j.cost, 1); assert.equal(j.unpriced.length, 1);
  const t = j.turns.find((t: any) => t.id === r.id); assert.deepEqual(t.tools.map((x: any) => x.tool), ['web', 'terminal']); assert.ok(t.tools[1].endedAt, 'a tool cannot outlast its turn'); await d.close();
});
