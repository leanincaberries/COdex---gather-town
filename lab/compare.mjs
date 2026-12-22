// Puts results side by side: npm run compare [-- more folders with results, such as another tester's lab/results]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dirs = [fileURLToPath(new URL('results', import.meta.url)), ...process.argv.slice(2).map(d => resolve(d))];
const all = dirs.flatMap(dir => existsSync(dir) ? readdirSync(dir).filter(n => existsSync(join(dir, n, 'result.json'))).map(n => JSON.parse(readFileSync(join(dir, n, 'result.json'), 'utf8'))) : []);
if (!all.length) { console.error('No results yet. Start with: npm run lab -- no-manager'); process.exit(1); }
const middle = list => { const s = list.filter(Number.isFinite).sort((a, b) => a - b), m = s.length >> 1; return !s.length ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const show = (v, f = x => String(Math.round(x))) => v === null ? '-' : f(v);
// Only like with like: the same task, the same kind of agents and the same code.
const groups = Map.groupBy(all, r => JSON.stringify([r.task, r.agents, r.version]));
for (const [key, runs] of groups) {
  const [task, agents, version] = JSON.parse(key);
  console.log(`\n## ${task}, ${agents} agents, version ${version}\n`);
  if (agents === 'simulated') console.log('Simulated agents: this shows that a setup runs and where the work goes. The words, times and tokens are made up, so it does not show which setup is better.\n');
  console.log('| Setup | Runs | Finished | Score of 12 | Seconds | Tokens | Turns | Checks | Sent back | Owner stepped in |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [setup, rs] of [...Map.groupBy(runs, r => r.setup)].sort()) {
    const done = rs.filter(r => r.status === 'done'), m = (k, f) => show(middle(done.map(r => r[k])), f);
    console.log(`| ${setup} | ${rs.length} | ${done.length} | ${show(middle(done.map(r => r.score ?? NaN)), String)} | ${m('wallMs', x => (x / 1000).toFixed(0))} | ${m('tokens')} | ${m('turns')} | ${m('checks')} | ${m('sentBack')} | ${m('ownerHelped')} |`);
  }
}
if (groups.size > 1) console.log('\nResults from different versions, tasks or kinds of agents are kept apart, because they can\'t be compared.');
console.log('\nFigures are the middle value of the finished runs.');
