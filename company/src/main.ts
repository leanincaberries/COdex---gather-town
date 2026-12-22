import { join } from 'node:path';
import { backUp } from './backup.ts';
import { Company } from './company.ts';
import { Db } from './db.ts';
import { Dispatcher } from './dispatcher.ts';
import { Hermes } from './hermes.ts';
import { notify } from './notify.ts';
import { Switchboard } from './outside.ts';
import { createServer } from './server.ts';

const root = join(import.meta.dirname, '..'), port = Number(process.env.PORT || 4600);
const hermes = new Hermes({ toolsUrl: `http://127.0.0.1:${port}/mcp` });

if (process.argv[2] === 'check') {
  const problems = await hermes.check();
  console.log(problems.length ? problems.map(p => `- ${p}`).join('\n') : `Hermes is ready at ${hermes.url}.`);
  process.exit(problems.length ? 1 : 0);
}

const db = new Db(join(process.env.COMPANY_DATA || join(root, 'data'), 'company.db'));
const company = new Company(db); company.access.owner();
if (!db.get('SELECT 1 FROM settings WHERE key=?', 'opened')) {
  for (const name of ['Leadership', 'Research', 'Engineering', 'Marketing', 'Operations', 'Support']) company.addDepartment({ name });
  db.run(`INSERT INTO settings(key,value) VALUES ('opened','1')`);
}
const runtime = new Switchboard(hermes, { memory: company.connections.memory() }), dispatcher = new Dispatcher(company, runtime);
const server = createServer({ company, runtime, dispatcher, get ownerKey() { return company.access.owner(); }, publicDir: join(root, 'public'), officeDir: process.env.OFFICE_DIR, onTools: t => hermes.toolsConnected(t) });
server.on('error', e => { console.error((e as NodeJS.ErrnoException).code === 'EADDRINUSE' ? `Port ${port} is in use. The company may already be running.` : e); process.exit(1); });
server.listen(port, '127.0.0.1', async () => {
  dispatcher.start();
  console.log(`Your company is open. Go to:\n  http://127.0.0.1:${port}/enter?key=${company.access.owner()}`);
  for (const p of await hermes.check()) console.log(`Hermes: ${p}`);
});
// Today's copy is brought up to date every hour, and once more on the way out.
const copy = () => { try { backUp(db, join(process.env.COMPANY_DATA || join(root, 'data'), 'backups')); } catch (e) { console.error('Backup failed:', e); } };
copy(); setInterval(copy, 3600_000).unref();
notify(company);
let closing = false;
const close = async () => { if (closing) return; closing = true; server.close(); server.closeAllConnections(); await dispatcher.close(); copy(); db.close(); process.exit(0); };
process.on('SIGINT', close); process.on('SIGTERM', close);
