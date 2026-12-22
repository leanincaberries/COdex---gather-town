// Runs one team setup on the shared task with simulated agents: npm run lab -- <setup> [--label name] [--times n]
// Nothing here can reach a real model.
import { parseArgs } from 'node:util';
import { practiceCompany } from '../practice/company.mjs';
import { hireTeam, names, save, sleep, work } from './team.mjs';

const { values: o, positionals: [setup] } = parseArgs({ allowPositionals: true, options: { label: { type: 'string', default: 'run' }, times: { type: 'string', default: '1' } } }), times = Number(o.times);
if (!names.includes(setup) || !/^[\w-]{1,40}$/.test(o.label) || !Number.isInteger(times) || times < 1 || times > 20) { console.error(`npm run lab -- <setup> [--label name] [--times 1 to 20]\nSetups: ${names.join(', ')}`); process.exit(1); }

async function once() {
  const { company: co, runtime, dispatcher } = practiceCompany();
  co.editSettings({ name: 'Strategy test', maxWorking: 4 });
  const { ids, lead } = hireTeam(co, setup);
  dispatcher.start(); while (co.employees().some(e => e.setup !== 'ready')) await sleep(50);
  const end = await work({ co, lead, decide: (_, r) => runtime.decide(null, r.remote_id, {}, 'deny') });
  await dispatcher.close();
  const { result: r, name } = save(co, end, { setup, label: o.label, ids });
  console.log(`${name}: ${r.status} in ${(r.wallMs / 1000).toFixed(0)} s, ${r.turns} turns, ${r.tokens} made-up tokens`);
  return r.status === 'done';
}
const ok = await Promise.all(Array.from({ length: times }, once));
process.exit(ok.every(Boolean) ? 0 : 1);
