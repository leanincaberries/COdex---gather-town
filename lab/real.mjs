// One round on a real model, through Hermes: each setup once, one after another. See "On a real model" in lab/README.md.
//   node lab/real.mjs --model <id> --provider <id> --check       sets everything up and looks, uses no tokens
//   node lab/real.mjs --model <id> --provider <id> --round 1     runs the round
//   --setups a,b,c                                              other setups than the usual three, in this order
// It runs only where runs/limit.json holds the token limits the owner agreed to. That file isn't in git, so a copy of this repository starts with no permission to spend.
// Everything is its own: database, port, work folder and Hermes profiles. It never restarts Hermes.
import { randomBytes } from 'node:crypto';
import { createServer as probe } from 'node:net';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Company } from '../company/src/company.ts';
import { Db } from '../company/src/db.ts';
import { agentOf, Dispatcher } from '../company/src/dispatcher.ts';
import { Hermes } from '../company/src/hermes.ts';
import { createServer } from '../company/src/server.ts';
import { hireTeam, names, save, sleep, work } from './team.mjs';

const { values: o } = parseArgs({ options: { model: { type: 'string' }, provider: { type: 'string' }, round: { type: 'string' }, setups: { type: 'string', default: 'no-manager,one-manager,two-reviewers' }, check: { type: 'boolean', default: false } } });
const round = Number(o.round), SETUPS = o.setups.split(',');
if (!o.model || !o.provider || !o.check && !(Number.isInteger(round) && round >= 1) || SETUPS.some(x => !names.includes(x)) || new Set(SETUPS).size < SETUPS.length) { console.error('Give --model, --provider and either --check or --round <number>. Setups: ' + names.join(', ')); process.exit(1); }

const root = process.env.LAB_RUNS || join(dirname(fileURLToPath(import.meta.url)), 'runs'), book = join(root, 'ledger.json');
mkdirSync(root, { recursive: true, mode: 0o700 });
const { total: TOTAL, round: ROUND, run: RUN } = existsSync(join(root, 'limit.json')) ? JSON.parse(readFileSync(join(root, 'limit.json'), 'utf8')) : {};   // tokens, in and out together
if (![TOTAL, ROUND, RUN].every(n => Number.isSafeInteger(n) && n > 0)) { console.error(`No token limit has been agreed here. Ask the owner first, then put their numbers in ${join(root, 'limit.json')} as {"total": 0, "round": 0, "run": 0}.`); process.exit(1); }
// What was used, on disk before anything starts. A run that never reported back counts as its whole limit.
const ledger = existsSync(book) ? JSON.parse(readFileSync(book, 'utf8')) : [];
const keep = () => { writeFileSync(book + '.new', JSON.stringify(ledger, null, 2)); renameSync(book + '.new', book); };
const used = r => ledger.filter(x => r === undefined || x.round === r).reduce((n, x) => n + x.tokens, 0);
if (!o.check && ledger.some(x => x.round === round)) { console.error(`Round ${round} has already been started. It is never run twice.`); process.exit(1); }

const port = await new Promise(ok => { const s = probe().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); }); });
const profiles = [];
/** A company with one team, connected to Hermes and ready to work. */
async function open(setup) {
  // The folder doesn't name the setup: people see their work folder and can quote it in the memo, which would spoil blind scoring.
  const dir = join(root, `${o.check ? 'check' : `round-${round}`}-${randomBytes(3).toString('hex')}`); mkdirSync(dir, { mode: 0o700 });
  const hermes = new Hermes({ toolsUrl: `http://127.0.0.1:${port}/mcp`, work: join(dir, 'work') }), co = new Company(new Db(join(dir, 'company.db')));
  co.editSettings({ name: 'Strategy test', maxWorking: 4, maxTokens: RUN, maxSteps: 40, maxMinutes: 20 });
  const team = hireTeam(co, setup, { model: o.model, provider: o.provider }), dispatcher = new Dispatcher(co, hermes);
  for (const e of co.employees()) profiles.push(e.profile);
  writeFileSync(join(root, 'profiles.txt'), profiles.join('\n') + '\n', { flag: 'a' });
  const server = createServer({ company: co, runtime: hermes, dispatcher, get ownerKey() { return co.access.owner(); }, publicDir: dir, onTools: t => hermes.toolsConnected(t) });
  await new Promise((ok, no) => server.on('error', no).listen(port, '127.0.0.1', ok));
  const close = async () => { await dispatcher.close(); server.closeAllConnections(); await new Promise(r => server.close(r)); co.db.close(); };
  try {
    dispatcher.start();
    for (const end = Date.now() + 8 * 60_000; co.employees().some(e => e.setup !== 'ready');) {
      const bad = co.employees().find(e => e.setup === 'error'); if (bad) throw new Error(`${bad.name} could not be set up: ${bad.setup_error}`);
      if (Date.now() > end) throw new Error('Hermes did not take up the team within 8 minutes.');
      await sleep(500);
    }
    // Hermes can give a new employee a short list of models first and fill it in a moment later, so ask for a fresh one and allow it a minute.
    let list; const offered = () => list.systems.find(s => s.id === o.provider)?.models.some(m => m.id === o.model);
    for (const end = Date.now() + 60_000; list = await hermes.models(agentOf(co, co.employees()[0]), true), !offered() && Date.now() < end;) await sleep(2000);
    if (!offered()) throw new Error(`Hermes doesn't offer ${o.model} from ${o.provider}. It offers: ${list.systems.map(s => `${s.id}: ${s.models.map(m => m.id).join(', ')}`).join('; ')}`);
  } catch (e) { await close(); throw e; }
  return { co, hermes, dispatcher, team, close };
}

const problems = await new Hermes({ toolsUrl: '' }).check();
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
let failed = false;
if (o.check) { const c = await open(SETUPS[0]); await c.close(); console.log(`Ready: Hermes took up a test employee and offers ${o.model} from ${o.provider}. No tokens used by the lab.`); }
else for (const setup of SETUPS) {
  const limit = Math.min(RUN, ROUND - used(round), TOTAL - used());
  if (limit < 50_000) { console.log(`Stopped before ${setup}: too little is left of the limit.`); failed = true; break; }
  const c = await open(setup), entry = { round, setup, tokens: limit, state: 'started', at: new Date().toISOString() }; ledger.push(entry); keep();
  const end = await work({ co: c.co, lead: c.team.lead, limit, minutes: 45, every: 500, decide: (e, r, p) => c.hermes.decide(agentOf(c.co, c.co.employee(e.id)), r.remote_id, { promptId: p.prompt_id, generation: p.generation, command: p.command, reason: p.reason }, 'deny') });
  const open_ = c.co.liveRuns().length, { result: r, name, turns } = save(c.co, end, { setup, label: `round-${round}`, ids: c.team.ids, agents: `real: ${o.model}`, round, limit });
  await c.close();
  // A turn that ended without saying what it used can't be counted, so the whole limit stays booked and the round stops.
  const silent = open_ + turns.filter(t => !t.tokens).length, models = [...new Set(turns.map(t => t.model))];
  Object.assign(entry, { tokens: silent ? Math.max(limit, r.tokens) : r.tokens, state: r.status, result: name }); keep();
  console.log(`${name}: ${r.status}${r.stopped && ` (${r.stopped})`} in ${(r.wallMs / 1000).toFixed(0)} s, ${r.turns} turns, ${r.tokens} tokens. Round so far ${used(round)}, in all ${used()} of ${TOTAL}.`);
  if (silent) { console.log(`${silent} turns didn't report their tokens. The round stops here.`); failed = true; break; }
  if (models.some(m => m !== o.model && !m.endsWith('/' + o.model))) { console.log(`Some turns used another model: ${models.join(', ')}. The round stops here.`); failed = true; break; }
  if (r.status !== 'done') failed = true;
}
console.log(`Hermes profiles made: ${profiles.join(', ')}`);
process.exit(failed ? 1 : 0);
