// Finding pages in the library, and a folder of its own for each job.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Hermes } from '../src/hermes.ts';
import type { RunRequest } from '../src/runtime.ts';
import { guardOf } from '../src/safeguards.ts';
import { setup, until } from './fake.ts';

test('the library finds whole words in all their forms, and the telling word counts most', () => {
  const k = setup().co.knowledge, put = (title: string, body: string) => k.shelve(null, { title, body }), first = (q: string) => k.search(q)[0]?.title, all = (q: string) => k.search(q).map(b => b.title);
  put('Start of the quarter party plan', 'Put it in the cart for the department. A smart start.'); put('Logo and art files', 'Where the art lives.'); put('Refund policy', 'We refund within 30 days.'); put('Shipping', 'Every shipment leaves on Monday.');
  put('Prices', 'The big box is 40 dollars.'); put('会社の方針', '返金は三十日以内です。'); put('Café list', 'Places near the office.');
  assert.deepEqual(all('art'), ['Logo and art files']); assert.deepEqual(all('what is the art for the refund').sort(), ['Logo and art files', 'Refund policy']); assert.equal(first('refunding customers'), 'Refund policy');
  assert.equal(first('when do you ship'), 'Shipping'); assert.equal(first('pricing'), 'Prices'); assert.equal(first('policies on refunds'), 'Refund policy'); assert.equal(first('返金'), '会社の方針'); assert.equal(first('café'), 'Café list'); assert.equal(first('30 days'), 'Refund policy');
  assert.deepEqual(k.search('zebra'), []); assert.deepEqual(k.search('?!'), []); assert.ok(k.search('the').length, 'only common words still finds something');
  put('Refund policy', 'Money back, no questions.'); assert.deepEqual(all('thirty days').includes('Refund policy'), false, 'an edited page is read again'); assert.equal(first('money'), 'Refund policy');
});

test('a full library is still searched quickly', () => {
  const k = setup().co.knowledge, words = 'alpha beta gamma delta epsilon zeta theta kappa lambda sigma'.split(' ');
  k.library = () => Array.from({ length: 2000 }, (_, i) => ({ id: 'b' + i, title: `Page ${i}`, body: Array.from({ length: 300 }, (_, j) => words[(i * j + j) % 10] + (i % 50)).join(' ') + (i === 1234 ? ' needle' : '') }));
  k.search('needle'); const t = performance.now(); assert.equal(k.search('needles')[0].id, 'b1234'); assert.ok(performance.now() - t < 1500);
});

test('each piece has its own folder, whoever looks at it uses the same one, and an automation keeps its own', async () => {
  const s = setup(), d = s.make(), a = s.hire('Ada'), b = s.hire('Bo', a), c = s.hire('Cy'); s.co.editEmployee(b, { checkedBy: c }); d.start();
  const req = async (who: string) => { const r = await until(() => s.co.liveRun(who)?.remote_id && s.co.liveRun(who), 'a run'); return { ...JSON.parse(r.request), remote: r.remote_id } as RunRequest & { remote: string }; };
  const root = s.co.assign({ to: a, title: 'Launch' }).id, one = await req(a); assert.deepEqual(one.folder, { id: root, name: 'Launch', look: false });
  const piece = s.co.change(() => s.co.create({ to: b, title: 'Copy', parent: root }, s.co.employee(b), a, root)).id, two = await req(b); assert.deepEqual(two.folder, { id: piece, name: 'Copy', look: false });
  s.rt.end(two.remote, { output: 'done' }); assert.deepEqual((await req(c)).folder, { id: piece, name: 'Copy', look: true });
  const e = s.hire('Eve'), r = s.co.planning.saveRoutine(null, { title: 'Daily', to: e, trigger: 'manual' });
  for (let i = 0; i < 2; i++) { s.co.planning.runRoutine(r.id); const q = await req(e); assert.equal(q.folder!.id, r.id); s.rt.end(q.remote, { output: 'ok' }); await until(() => !s.co.liveRun(e)); }
  await d.close();
});

/** A hermes command that keeps settings in files, and a gateway that notes what it is sent. */
async function rig(already: Record<string, string> = {}) {
  const home = mkdtempSync(join(tmpdir(), 'hh-')), bin = join(home, 'hermes'), work = join(home, 'work'), sent: any[] = [], { createServer } = await import('node:http'); mkdirSync(join(home, 'set'));
  for (const [k, v] of Object.entries(already)) writeFileSync(join(home, 'set', k), JSON.stringify(v));
  writeFileSync(bin, `#!/bin/sh\necho "$*" >> "${home}/log"\nf="${home}/set/$5"\ncase "$4" in get) cat "$f" 2>/dev/null || { echo "Config key not set" >&2; exit 1; };; set) printf '"%s"' "$6" > "$f";; esac\n`); chmodSync(bin, 0o755);
  const web = createServer(async (q, r) => { let b = ''; for await (const c of q) b += c; sent.push(JSON.parse(b)); r.end('{"run_id":"x"}'); }); await new Promise<void>(ok => web.listen(0, '127.0.0.1', ok));
  const make = () => new Hermes({ bin, home, work, url: `http://127.0.0.1:${(web.address() as any).port}`, toolsUrl: 'x' }), ada = { id: 'e', profile: 'co-ada', apiKey: 'k', toolToken: 't', title: '', tools: null, joined: true, guard: guardOf({ deny: [], holdSkills: false }) };
  const go = (h: Hermes, id: string, name: string, look = false) => h.start(ada, 'key', { input: 'hi', instructions: 'be good', session: 's', model: '', provider: '', effort: '', folder: { id, name, look } });
  return { work, sent, make, go, cwd: () => { try { return JSON.parse(readFileSync(join(home, 'set/terminal.cwd'), 'utf8')); } catch { return ''; } }, sets: () => readFileSync(join(home, 'log'), 'utf8').split('\n').filter(l => / set terminal\.cwd/.test(l)).length, close: () => web.close() };
}
const A = 'a_0123456789ab', B = 'a_ba9876543210';

test('Hermes is put in the folder of the work before a turn starts', async () => {
  const r = await rig(), h = r.make(); await r.go(h, A, 'Launch the shop! / ../x'); const dir = join(r.work, `launch-the-shop-x-${A}`);
  assert.equal(r.cwd(), dir); assert.ok(existsSync(dir)); assert.match(r.sent[0].instructions, /^be good\n\nYour folder/); assert.ok(r.sent[0].instructions.includes(dir));
  await r.go(h, A, 'Renamed'); assert.equal(r.sets(), 1, 'nothing to change'); assert.deepEqual(readdirSync(r.work), [`launch-the-shop-x-${A}`]);
  await r.go(h, B, '店', true); assert.equal(r.cwd(), join(r.work, `work-${B}`)); assert.match(r.sent[2].instructions, /don't change them/);
  await r.go(r.make(), A, 'Launch'); assert.equal(r.cwd(), dir, 'the same after a restart'); r.close();
});

test('old empty folders are cleared away, and nothing else', async () => {
  const r = await rig(), h = r.make(), old = (n: string, file = false) => { const d = join(r.work, n); mkdirSync(d, { recursive: true }); if (file) writeFileSync(join(d, 'x'), ''); utimesSync(d, 1, 1); };
  old('empty-a_111111111111'); old('kept-a_222222222222', true); old('my own folder'); mkdirSync(join(r.work, 'new-a_333333333333')); await r.go(h, A, 'x');
  assert.deepEqual(readdirSync(r.work).sort(), ['kept-a_222222222222', 'my own folder', 'new-a_333333333333', `x-${A}`]); r.close();
});

test('a folder the owner chose, or a terminal on another computer, is left alone', async () => {
  for (const set of [{ 'terminal.cwd': '/srv/project' }, { 'terminal.backend': 'ssh' }] as Record<string, string>[]) { const r = await rig(set); await r.go(r.make(), A, 'x'); assert.equal(r.cwd(), set['terminal.cwd'] ?? ''); assert.equal(r.sent[0].instructions, 'be good'); assert.ok(!existsSync(r.work)); r.close(); }
  const r = await rig({ 'terminal.cwd': '.', 'terminal.backend': 'local' }); await r.go(r.make(), A, 'x'); assert.equal(r.cwd(), join(r.work, `x-${A}`)); r.close();
});
