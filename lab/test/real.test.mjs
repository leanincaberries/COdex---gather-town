// The real-model runner against a stand-in for Hermes, so its limits are tested without a model: npm run test:lab*.test.mjs
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
const lab = join(dirname(fileURLToPath(import.meta.url)), '..'), MODEL = 'stand-in-1';

async function standIn(tokens, limits = { total: 1_000_000, round: 350_000, run: 200_000 }, manager = 'assigns') {
  const home = mkdtempSync(join(tmpdir(), 'lab-')), bin = join(home, 'hermes.mjs'), log = [], runs = new Map(), asked = new Map();
  // Just enough of the hermes command: make a profile, and connect to the company's tools when told their address.
  writeFileSync(bin, `#!${process.execPath}
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const a = process.argv.slice(2), home = process.env.HERMES_HOME, dir = p => home + '/profiles/' + p;
if (a[0] === 'profile') { mkdirSync(dir(a[2]), { recursive: true }); writeFileSync(dir(a[2]) + '/config.yaml', ''); }
else if (a[3] === 'get') { console.error('Config key not set'); process.exit(1); }
else if (a[4] === 'mcp_servers.company.url') { writeFileSync(dir(a[1]) + '/url', a[5]); const t = /COMPANY_TOOL_TOKEN=(.*)/.exec(readFileSync(dir(a[1]) + '/.env', 'utf8'))[1]; await fetch(a[5], { method: 'POST', headers: { authorization: 'Bearer ' + t }, body: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' }); }
`); chmodSync(bin, 0o755);
  const server = http.createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c; const [, , profile, ...rest] = q.url.split('?')[0].split('/'), path = rest.join('/'), json = v => r.end(JSON.stringify(v));
    if (q.url === '/health') return json({ ok: true });
    // A new employee's first list is short, as in the real Hermes, which fills it in after a moment.
    if (path === 'api/model/options') { const n = (asked.get(profile) ?? 0) + 1; asked.set(profile, n); return json({ model: MODEL, providers: [{ slug: 'test', models: n > 1 ? ['older-model', MODEL] : ['older-model'] }] }); }
    if (path === 'v1/runs') {
      const { input, instructions, model } = JSON.parse(b), id = 'r' + runs.size, env = readFileSync(join(home, 'profiles', profile, '.env'), 'utf8'), url = readFileSync(join(home, 'profiles', profile, 'url'), 'utf8'); log.push({ profile, model, input, instructions });
      const use = (name, args) => fetch(url, { method: 'POST', headers: { authorization: 'Bearer ' + /COMPANY_TOOL_TOKEN=(.*)/.exec(env)[1] }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }).then(x => x.text());
      const team = [...instructions.matchAll(/, id (e_\w+)/g)].map(m => m[1]), steps = [...instructions.matchAll(/^(\d+)\. /gm)].length;
      if (/You are checking a colleague/.test(instructions)) await use('give_verdict', { verdict: 'pass', notes: 'Fine.' });
      else if (team.length && !/Report from/.test(input) && (manager === 'assigns' || manager === 'late' && /not accepted/.test(input))) await use('propose_plan', { summary: 's', pieces: team.map(to => ({ to, title: 'Part', brief: 'b', done_when: 'd' })) });
      else for (let n = 1; n <= steps; n++) await use('finish_step', { step: n, note: 'Done' });
      runs.set(id, { status: 'completed', output: 'Memo: choose Breadline.', usage: { input_tokens: tokens, output_tokens: 0 }, runtime: { model } }); return json({ run_id: id });
    }
    if (path.endsWith('/events')) return r.end();
    if (/^v1\/runs\/r\d+$/.test(path)) return json(runs.get(path.split('/')[2]));
    r.writeHead(404).end('{}');
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const env = { ...process.env, HERMES_BIN: bin, HERMES_HOME: home, HERMES_URL: `http://127.0.0.1:${server.address().port}`, LAB_RUNS: join(home, 'runs') };
  if (limits) { mkdirSync(env.LAB_RUNS); writeFileSync(join(env.LAB_RUNS, 'limit.json'), JSON.stringify(limits)); }
  const run = (...a) => { const at = env.LAB_TASK ? join(lab, 'runs/results') : join(lab, 'results'); return new Promise(ok => execFile(process.execPath, [join(lab, 'real.mjs'), '--model', MODEL, '--provider', 'test', ...a], { env, timeout: 100_000 }, (e, out, err) => { const made = [...out.matchAll(/^([\w-]+-[0-9a-f]{4}): /gm)].map(m => m[1]), results = made.map(n => JSON.parse(readFileSync(join(at, n, 'result.json'), 'utf8'))); for (const n of made) rmSync(join(at, n), { recursive: true }); ok({ code: e?.code ?? 0, out: out + err, results }); })); };
  return { run, log, home, env, ledger: () => JSON.parse(readFileSync(join(home, 'runs/ledger.json'), 'utf8')), close: () => { server.close(); rmSync(home, { recursive: true }); } };
}

test('a check starts no work, and a round runs each setup once and never twice', async () => {
  const s = await standIn(5000); try {
    const c = await s.run('--check'); assert.equal(c.code, 0, c.out); assert.equal(s.log.length, 0);
    const r = await s.run('--round', '1'); assert.equal(r.code, 0, r.out); assert.deepEqual(r.results.map(x => [x.setup, x.status, x.turns]), [['no-manager', 'done', 1], ['one-manager', 'done', 4], ['two-reviewers', 'done', 6]]);
    assert.ok(s.log.every(x => x.model === MODEL)); assert.ok(s.log.every(x => !/One point for each/.test(x.input + x.instructions))); assert.equal(s.ledger().reduce((n, x) => n + x.tokens, 0), 55_000);
    assert.equal(new Set(readdirSync(join(s.home, 'profiles'))).size, 10); const n = s.log.length, again = await s.run('--round', '1'); assert.equal(again.code, 1); assert.equal(s.log.length, n);
  } finally { s.close(); }
});
test('the token limit stops the work, is never lifted, and later rounds see what was used', async () => {
  const s = await standIn(120_000); try {
    const r = await s.run('--round', '1'); assert.equal(r.code, 1);
    // no-manager 120k in one turn; one-manager passes 200k after its second or third turn; nothing is left for the third setup.
    assert.equal(r.results[1].stopped, 'token limit', r.out); assert.equal(r.results.length, 2, r.out); assert.match(r.out, /too little is left/); assert.equal(s.log.length, 4);
  } finally { s.close(); }
});
test('turns that report no tokens stop the round and book the whole limit', async () => {
  const s = await standIn(0); try { const r = await s.run('--round', '1'); assert.equal(r.results.length, 1, r.out); assert.equal(s.ledger()[0].tokens, 200_000); } finally { s.close(); }
});
test('without a limit from the owner nothing runs', async () => {
  const s = await standIn(5000, null); try { const r = await s.run('--round', '1'); assert.equal(r.code, 1); assert.match(r.out, /No token limit has been agreed/); assert.equal(s.log.length, 0); } finally { s.close(); }
});
test('a private job is used in place of the bakery, and its results stay out of git', async () => {
  const s = await standIn(5000); try {
    const own = join(s.home, 'own'); mkdirSync(join(own, 'sources'), { recursive: true }); writeFileSync(join(own, 'sources/1.md'), '# Bid 1\n\nCloses January 5.'); writeFileSync(join(own, 'goal.json'), JSON.stringify({ id: 'own-1', title: 'Rank the bids', brief: 'Read Bid 1.', doneWhen: 'Ranked.' }));
    s.env.LAB_TASK = own; const r = await s.run('--round', '1', '--setups', 'no-manager'); assert.equal(r.code, 0, r.out); assert.equal(r.results[0].task, 'own-1');
    assert.match(s.log[0].input + s.log[0].instructions, /Rank the bids/); assert.doesNotMatch(s.log[0].input + s.log[0].instructions, /bakery/i);
    assert.ok(!readdirSync(join(s.home, 'runs')).some(n => /manager/.test(n)));
  } finally { s.close(); }
});
test('a manager that does the job alone is sent back to hand it out, and never finishes without doing so', async () => {
  for (const [manager, want] of [['late', ['done', '', 1, 3]], ['never', ['cancelled', 'the manager did not hand out the work', 2, 1]]]) {   // pieces include the job itself
    const s = await standIn(5000, undefined, manager); try {
      const r = await s.run('--round', '1', '--setups', 'one-manager'), x = r.results[0]; assert.deepEqual([x.status, x.stopped, x.sentToAssign, x.pieces], want, r.out);
      assert.ok(s.log.some(l => /You may not do this job alone/.test(l.instructions))); assert.ok(s.log.every(l => !/Small jobs you can simply do/.test(l.instructions)));
      assert.equal(s.ledger()[0].tokens, 5000 * s.log.length);
    } finally { s.close(); }
  }
});
