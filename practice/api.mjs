// The practice company behind its real HTTP API, for reviewers who can run code but have no browser: npm run practice:api
// Each start is a new company on its own free port, so any number can run side by side.
import { fileURLToPath } from 'node:url';
import { createServer } from '../company/src/server.ts';
import { practiceCompany } from './company.mjs';

const { company, runtime, dispatcher } = practiceCompany(), key = company.access.owner();
for (const name of ['Leadership', 'Research', 'Engineering', 'Marketing', 'Operations', 'Support']) company.addDepartment({ name });
company.editSettings({ name: 'Practice company' }); company.planning.hireTeam('starter'); dispatcher.start();
const server = createServer({ company, runtime, dispatcher, ownerKey: key, publicDir: fileURLToPath(new URL('../company/public', import.meta.url)) });
server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => {
  const at = `http://127.0.0.1:${server.address().port}`;
  console.log(`Practice company, simulated agents, nothing is saved.\n\nIn a browser:  ${at}/enter?key=${key}\nBy command:    curl -s -H "Authorization: Bearer ${key}" ${at}/api/company\n\nThe key works only for this practice company, until you stop it. The requests are listed in company/README.md and company/src/api.ts.`);
});
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit());
