// The practice company in a web page: npm run practice, then open the address it prints.
// Everything runs inside the page with simulated agents. Reload to start over.
import { execFileSync } from 'node:child_process';
import { cpSync, createReadStream, existsSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), out = join(root, '.practice'), port = Number(process.env.PORT ?? 4800);
if (!existsSync(join(root, 'company/node_modules'))) { console.error('Run "npm run setup" first.'); process.exit(1); }
// Built fresh each time, so it always matches the code next to it.
rmSync(out, { recursive: true, force: true });
const run = (...a) => execFileSync(process.execPath, a, { cwd: join(root, 'company'), stdio: 'inherit' });
run('demo/build.mjs'); run('office/build.mjs', join(root, 'office-3d'), join(out, 'command'), 'practice'); cpSync(join(root, 'company/dist'), join(out, 'control'), { recursive: true });
if (process.argv.includes('--build-only')) { console.log('Built in .practice/'); process.exit(); }

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary' };
const server = http.createServer((q, r) => {
  let path; try { path = decodeURIComponent(q.url.split('?')[0]); } catch { path = ''; }
  if (path === '/') return r.writeHead(302, { location: '/command/' }).end();
  if (path === '/command' || path === '/control') return r.writeHead(302, { location: path + '/' }).end();
  const file = join(out, path.endsWith('/') ? path + 'index.html' : path);
  if (path.includes('\0') || !file.startsWith(out + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile()) return r.writeHead(404).end('Not found');
  r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); createReadStream(file).pipe(r);
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is taken. Try PORT=0 npm run practice for a free one.` : e); process.exit(1); });
server.listen(port, '127.0.0.1', () => { const at = `http://localhost:${server.address().port}`; console.log(`Command screen: ${at}/command/\nControl page:   ${at}/control/\nPress Ctrl+C to stop.`); });
