// The list of models to choose from. The answer below has the shape Hermes 1.0.6 gives.
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApi } from '../src/api.ts';
import { Hermes } from '../src/hermes.ts';
import { Switchboard } from '../src/outside.ts';
import { setup, until } from './fake.ts';

const SAYS = { model: 'qwen3:14b', provider: 'custom:box', providers: [
  { slug: 'custom:box', name: 'box', is_current: true, is_user_defined: true, models: ['qwen3:14b', 'llama3.3:70b'], authenticated: true, aliases: ['box', 'custom:box'] },
  { slug: 'anthropic', name: 'Anthropic', is_current: false, models: ['claude-opus-5-6', 'claude-old'], authenticated: true, unavailable_models: ['claude-old'], pricing: { 'claude-opus-5-6': { input: '$1.00', output: '$2.00', cache: null, free: false } }, aliases: ['claude'] },
  { slug: 'openai', name: 'OpenAI', is_current: false, models: ['gpt'], authenticated: false }, { slug: 'nous', name: 'Nous', is_current: false, models: [], authenticated: true }] };

async function web(answer: (path: string) => [number, unknown]) {
  const asked: [string, string][] = [], srv = http.createServer((q, r) => { asked.push([q.url!, String(q.headers.authorization)]); const [n, v] = answer(q.url!); r.writeHead(n, { 'content-type': 'application/json' }); r.end(JSON.stringify(v)); });
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, asked, close: () => { srv.closeAllConnections(); srv.close(); } };
}

test("Hermes's list keeps what can really be used, under the names it accepts", async () => {
  const w = await web(() => [200, SAYS]), h = new Hermes({ url: w.url, toolsUrl: 'x' }), a = { profile: 'co-ada', apiKey: 'k' } as any;
  assert.deepEqual(await h.models(a), { model: 'qwen3:14b', systems: [
    { id: 'custom:box', name: 'box', usual: true, aliases: ['box', 'custom:box'], models: [{ id: 'qwen3:14b' }, { id: 'llama3.3:70b' }] },
    { id: 'anthropic', name: 'Anthropic', usual: false, aliases: ['claude'], models: [{ id: 'claude-opus-5-6', price: { input: '$1.00', output: '$2.00' } }] }] });
  assert.deepEqual(w.asked[0], ['/p/co-ada/api/model/options?include_unconfigured=false', 'Bearer k']); await h.models(a, true); assert.match(w.asked[1][0], /refresh=1/); w.close();
  const old = await web(() => [404, {}]); await assert.rejects(new Hermes({ url: old.url, toolsUrl: 'x' }).models(a), /Update Hermes/); old.close();
});

test('the page always gets an answer, with the reason when there is no list', async () => {
  const s = setup(), d = s.make(), w = await web(p => p.endsWith('/models') ? [200, { data: [{ id: 'grok-a' }, { id: 'grok-b' }] }] : [200, SAYS]), hermes = new Hermes({ url: w.url, toolsUrl: 'x' });
  const api = createApi({ company: s.co, runtime: new Switchboard(hermes, { memory: s.co.connections.memory() }), dispatcher: d }), ask = (q = {}) => api('GET', '/api/models', q) as Promise<any>;
  assert.match((await ask()).problem, /first agent/); const a = s.hire('Ada'); d.start(); await until(() => s.co.employee(a).setup === 'ready'); assert.equal((await ask()).systems.length, 2);
  const c = s.co.connections.save(null, { name: 'Grok', kind: 'chat', url: w.url + '/v1', agent: 'grok-a' }), v = await ask({ connection: c.id }); assert.equal(v.model, 'grok-a'); assert.deepEqual(v.systems[0].models, [{ id: 'grok-a' }, { id: 'grok-b' }]);
  w.close(); const gone = await ask(); assert.deepEqual(gone.systems, []); assert.match(gone.problem, /Can't reach Hermes/);
  await assert.rejects(ask({ connection: 'nope' })); await d.close();
});
