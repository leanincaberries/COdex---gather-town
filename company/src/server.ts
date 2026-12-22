// HTTP: the owner's API and live feed for the office, plus the employees' tools at /mcp.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { createApi, type ApiOptions } from './api.ts';
import { Refused } from './company.ts';
import type { Row } from './db.ts';
import { Unavailable } from './runtime.ts';
import { handleMcp } from './tools.ts';

const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };
export type ServerOptions = ApiOptions & { ownerKey: string; publicDir: string; officeDir?: string; onTools?: (token: string) => void };

export function createServer(o: ServerOptions): http.Server {
  const { company: co } = o;
  const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
  const holder = (key: string) => same(key, o.ownerKey) ? 'owner' : co.access.who(key);   // whose key it is, or null
  const api = createApi(o);

  const send = (res: http.ServerResponse, status: number, body?: unknown, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const raw = async (req: http.IncomingMessage, max: number): Promise<string> => {
    const parts: Buffer[] = []; let n = 0;
    for await (const c of req) { if ((n += c.length) > max) throw new Refused('Too much data.', 413); parts.push(c); }
    return Buffer.concat(parts).toString();
  };
  const read = async (req: http.IncomingMessage): Promise<any> => {
    const body = await raw(req, 5_000_000); if (!body) return {};
    try { return JSON.parse(body); } catch { throw new Refused('That is not valid JSON.'); }
  };
  const file = (res: http.ServerResponse, root: string, path: string) => {
    const base = resolve(root), full = resolve(join(base, path.endsWith('/') ? path + 'index.html' : path));
    let ok = full.startsWith(base + sep); try { ok &&= statSync(full).isFile(); } catch { ok = false; }
    if (!ok) return send(res, 404, { error: 'Not found.' });
    res.writeHead(200, { 'content-type': TYPES[extname(full)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
    createReadStream(full).on('error', () => res.destroy()).pipe(res);
  };

  return http.createServer(async (req, res) => {
    try {
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      // Only this computer's own names: stops another website from pointing a domain here.
      if (!['127.0.0.1', 'localhost', '[::1]'].includes(host)) return send(res, 403, { error: 'Open this from localhost.' });
      const url = new URL(req.url ?? '/', 'http://localhost'), path = decodeURIComponent(url.pathname);

      if (path === '/mcp') {
        const me = co.byToken((req.headers.authorization ?? '').replace(/^Bearer /, ''));
        if (!me) return send(res, 401, { error: 'Unknown employee.' });
        if (req.method !== 'POST') return send(res, 405, undefined, { allow: 'POST' });
        const m = await read(req), out = handleMcp(co, me, m);
        if (m?.method === 'tools/list') o.onTools?.(me.tool_token);
        return out ? send(res, 200, out) : send(res, 202);
      }
      // Other apps on this computer start an automation here. The address itself is the key.
      const hook = /^\/hook\/([\w-]{20,})$/.exec(path);
      if (hook) {
        if (req.method !== 'POST') return send(res, 405, undefined, { allow: 'POST' });
        return send(res, 202, co.planning.ring(hook[1], await raw(req, 200_000), [req.headers['idempotency-key'], req.headers['webhook-id'], req.headers['x-github-delivery']].find(k => typeof k === 'string') as string ?? null));
      }
      if (path === '/enter') {
        const key = url.searchParams.get('key') ?? ''; if (!holder(key)) return send(res, 401, { error: 'Use the link the server printed when it started.' });
        res.writeHead(303, { location: '/', 'set-cookie': `owner=${key}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`, 'referrer-policy': 'no-referrer' }); return res.end();
      }
      const cookie = /(?:^|; )owner=([^;]*)/.exec(req.headers.cookie ?? '')?.[1];
      const bearer = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
      const key = bearer ?? cookie ?? '', by = holder(key); if (!by) return send(res, 401, { error: 'Use the link the server printed when it started.' });
      if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return send(res, 403, { error: 'Wrong origin.' });

      if (path === '/api/events' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
        let last = Number(req.headers['last-event-id'] ?? url.searchParams.get('after') ?? co.lastEvent()) || 0;
        const put = (e: Row) => { if (e.type.startsWith('access.') && !holder(key)) return void res.end();   // their key was just switched off
          if (e.id > last) { last = e.id; res.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`); } };
        for (let batch; (batch = co.eventsAfter(last)).length;) batch.forEach(put);
        const text = (t: Row) => res.write(`event: text\ndata: ${JSON.stringify(t)}\n\n`), beat = setInterval(() => res.write(': \n\n'), 15_000);
        co.bus.on('event', put); co.bus.on('text', text); res.write(': open\n\n');
        res.on('close', () => { clearInterval(beat); co.bus.off('event', put); co.bus.off('text', text); });
        return;
      }
      if (path.startsWith('/api/')) {
        const body = req.method === 'GET' ? Object.fromEntries(url.searchParams) : await read(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refused('Send a JSON object.');
        return send(res, 200, await api(req.method ?? '', path, body, by));
      }
      if (req.method !== 'GET') return send(res, 405, { error: 'Not allowed.' });
      if (o.officeDir && path.startsWith('/office/')) return file(res, o.officeDir, path.slice(8) || '/');
      return file(res, o.publicDir, path.slice(1) || '/');
    } catch (e) {
      if (res.headersSent) return res.destroy();
      if (e instanceof Refused) return send(res, e.status, { error: e.message });
      if (e instanceof Unavailable) return send(res, 503, { error: e.message });
      if (e instanceof URIError) return send(res, 400, { error: 'Bad address.' });
      console.error(e); send(res, 500, { error: 'Something went wrong here. The server log has the details.' });
    }
  });
}
