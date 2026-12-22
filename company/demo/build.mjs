// Builds the no-install version into dist/: node demo/build.mjs
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = p => fileURLToPath(new URL(p, import.meta.url)), out = at('../dist/');
mkdirSync(out, { recursive: true });
await build({ entryPoints: [at('main.ts')], bundle: true, format: 'iife', target: 'es2023', outfile: out + 'engine.js', charset: 'utf8',
  alias: { 'node:crypto': at('shims/crypto.ts'), 'node:events': at('shims/events.ts'), 'node:sqlite': at('shims/sqlite.ts'), 'node:fs': at('shims/nothing.ts'), 'node:path': at('shims/nothing.ts') } });
for (const f of ['app.js', 'views.js', 'ui.js', 'employee.js', 'models.js', 'style.css']) cpSync(at('../public/' + f), out + f);
cpSync(at('../node_modules/sql.js/dist/sql-asm.js'), out + 'sql-asm.js');
writeFileSync(out + 'index.html', readFileSync(at('../public/index.html'), 'utf8')
  .replace('<title>Command center</title>', '<title>Practice office</title>\n<meta name="claude:search" content="A command center for a small company of AI employees that runs entirely in the page. Hire people and teams, give assignments, approve plans, watch work move along a live org chart on a deep green floor, chat, hold meetings, compare models, and see costs and history. The employees are simulated. Also called an agent management dashboard or multi-agent orchestration demo.">')
  .replace('<script type="module"', '<script src="sql-asm.js"></script><script src="engine.js"></script>\n<script type="module"'));

// Five other layouts for the same practice company, in dist-options/.
const five = at('../dist-options/'); mkdirSync(five, { recursive: true });
for (const f of ['index.html', 'kit.js', 'options.js', 'options.css']) cpSync(at('options/' + f), five + f);
for (const f of ['engine.js', 'sql-asm.js', 'ui.js', 'models.js']) cpSync(out + f, five + f);
