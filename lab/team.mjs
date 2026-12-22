// What both runners share, so simulated and real runs do exactly the same job.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROLES } from '../company/src/roles.ts';

const here = dirname(fileURLToPath(import.meta.url)), read = f => readFileSync(join(here, f), 'utf8');
export const names = readdirSync(join(here, 'setups')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
// A private job, such as a real goal: LAB_TASK is a folder with goal.json and sources/. Keep it in runs/, which isn't in git. Its results stay there too.
const own = process.env.LAB_TASK && resolve(process.env.LAB_TASK), task = own || join(here, 'task');
export const results = own ? join(here, 'runs/results') : join(here, 'results');
export const goal = JSON.parse(readFileSync(join(task, 'goal.json'), 'utf8'));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
const git = (...a) => { try { return execFileSync('git', a, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };

/** Hires the team and puts the documents in the library. more: settings every person gets, such as the model. */
export function hireTeam(co, setup, more = {}) {
  const plan = JSON.parse(read(`setups/${setup}.json`)), ids = {}, room = co.addDepartment({ name: 'Team' }).id;
  for (const p of plan.people) {
    const role = p.role && ROLES.find(r => r.key === p.role); if (p.role && !role) throw new Error(`${setup}: no ready-made role called ${p.role}`);
    // No Hermes tools: the documents are in the library, so nobody needs the web, files or commands.
    ids[p.name] = co.hire({ name: p.name, title: p.title ?? role.title, about: p.about ?? role.about, workflow: p.workflow ?? role?.workflow ?? [], department: room, tools: [], ...more }).id;
  }
  const who = n => { if (n && !ids[n]) throw new Error(`${setup}: nobody is called ${n}`); return n ? ids[n] : null; };
  for (const p of plan.people) co.editEmployee(ids[p.name], { reportsTo: who(p.reportsTo), checkedBy: who(p.checkedBy) });
  for (const f of readdirSync(join(task, 'sources')).filter(f => f.endsWith('.md')).sort()) { const [first, ...rest] = readFileSync(join(task, 'sources', f), 'utf8').split('\n'); co.knowledge.shelve(null, { title: first.replace(/^# /, ''), body: rest.join('\n') }); }
  makeAssign(co, new Set(plan.people.filter(p => p.mustAssign).map(p => ids[p.name])));
  return { ids, lead: who(plan.give) };
}

/** Managers with "mustAssign" can't hand in the job until everyone who reports to them has finished a piece of it. The platform itself lets a manager do the job alone, even with workflow steps, so the rule is added here.
 *  They are sent back twice, and then the job is stopped. co.sentToAssign counts how often. */
function makeAssign(co, managers) {
  const settle = co.settle.bind(co), briefing = co.briefing.bind(co); co.sentToAssign = 0; co.neverAssigned = false;
  const idle = a => { const did = new Set(co.children(a.id).filter(c => c.kind === 'work' && c.status === 'done').map(c => c.assignee_id)); return co.reports(a.assignee_id).filter(e => !did.has(e.id)); };
  const bound = a => managers.has(a.assignee_id) && a.kind === 'work' && !a.parent_id;
  co.briefing = (e, a, check) => { const b = briefing(e, a, check); return check || !bound(a) ? b : b.replace('Small jobs you can simply do. For bigger ones, split the work with', 'You may not do this job alone, however small it looks: everyone who reports to you has to finish at least one piece before your result is accepted. Split the work with'); };
  co.settle = (rid, end) => {
    const r = co.run(rid), a = co.assignment(r.assignment_id), open = co.children(a.id).some(c => !['done', 'failed', 'cancelled'].includes(c.status));
    const left = !r.ended_at && r.kind !== 'check' && a.status === 'running' && end.status === 'completed' && bound(a) && !a.question && !end.asks && !open ? idle(a) : [];
    if (left.length && co.sentToAssign < 2) {   // an unread message puts the job back in the manager's hands instead of finishing it
      co.sentToAssign++; co.say(a.id, null, 'system', `Your result was not accepted, because these people have not finished a piece of this job: ${left.map(e => `${e.name}, id ${e.id}`).join('; ')}. Give each of them a real piece with assign_work or propose_plan, end your turn, and build the result from their reports.`);
    } else if (left.length) { co.neverAssigned = true; settle(rid, { ...end, status: 'cancelled' }); if (!['done', 'failed', 'cancelled'].includes(co.assignment(a.id).status)) co.cancel(a.id); return; }
    settle(rid, end);
  };
}

/** Gives the job and stays with it to the end. Every setup gets the same neutral answers. limit: tokens for the whole job, 0 for none. */
export async function work({ co, lead, decide, limit = 0, minutes = 10, every = 100 }) {
  const started = Date.now(), job = co.assign({ to: lead, title: goal.title, brief: goal.brief, doneWhen: goal.doneWhen, maxTokens: limit });
  let helped = 0, stopped = '';
  const stop = why => { stopped = why; co.cancel(job.id); };
  while (!['done', 'failed', 'cancelled'].includes(co.assignment(job.id).status)) {
    if (Date.now() - started > minutes * 60_000) { stop('time'); break; }
    // Each job has its limit, and so has the company, which then just stops handing out turns.
    if (limit && co.budget().reached && !co.liveRuns().length && co.assignment(job.id).status !== 'done') { stop('token limit'); break; }
    for (const a of co.view().assignments) if (a.forOwner && !stopped) {
      // A limit is never lifted here: that is the owner's decision.
      if (a.needs === 'budget') { stop('token limit'); break; }
      if (/OK to go on\?/.test(a.question ?? '') && limit) { stop('turn limit'); break; }
      helped++; if (a.needs === 'question' && !/OK to go on\?/.test(a.question ?? '')) co.note(a.id, 'Use your best judgement from the documents.'); else co.approve(a.id);
    }
    for (const e of co.employees()) { const r = co.liveRun(e.id); for (const p of r ? co.pending(r.id) : []) { helped++; await co.sendAnswer(p.id, 'denied', () => decide(e, r, p)); } }
    await sleep(every);
  }
  if (co.neverAssigned) stopped = 'the manager did not hand out the work';
  const wallMs = Date.now() - started;
  for (const end = Date.now() + 150_000; co.liveRuns().length && Date.now() < end;) await sleep(every);   // let stopped turns report what they used
  return { job: job.id, wallMs, helped, stopped };
}

/** Writes result.json, report.md and timeline.json, and returns the result and its folder. */
export function save(co, { job, wallMs, helped, stopped }, { setup, label, ids, ...more }) {
  const a = co.assignment(job), t = co.insight.job(job), checks = t.turns.filter(r => r.kind === 'check'), result = {
    task: goal.id, setup, label, agents: 'simulated', version: JSON.parse(read('../VERSION.json')).source, commit: git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain', '--', '..', ':(exclude)results') ? '+changes' : ''), at: new Date().toISOString(),
    status: a.status, stopped, wallMs, workMs: t.workMs, tokens: t.tokens, turns: t.turns.length, pieces: t.pieces.length, checks: checks.length, sentBack: checks.filter(r => r.verdict === 'fix').length, ownerHelped: helped, sentToAssign: co.sentToAssign, score: null, ...more,
  };
  const name = `${setup}-${label}-${result.at.slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${randomBytes(2).toString('hex')}`, dir = join(results, name);
  mkdirSync(results, { recursive: true }); mkdirSync(dir);
  writeFileSync(join(dir, 'result.json'), JSON.stringify(result, null, 2) + '\n');
  writeFileSync(join(dir, 'report.md'), (a.result ?? `No report: ${stopped || a.error || a.status}`) + '\n');
  writeFileSync(join(dir, 'timeline.json'), JSON.stringify({ people: Object.fromEntries(Object.entries(ids).map(([n, i]) => [i, n])), ...t }, null, 1) + '\n');
  return { result, name, dir, turns: t.turns };
}
