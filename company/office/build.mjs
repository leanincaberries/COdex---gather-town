// Puts the command screen together with the 3D office: node office/build.mjs <office-3d folder> <where to> [practice]
// With `practice` it runs by itself in the page (needs `node demo/build.mjs` first); without, the company server serves it at /office/.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { HOOKS, check } from './hooks.mjs';
const here = p => fileURLToPath(new URL(p, import.meta.url)), [from, to, practice] = process.argv.slice(2);
for (const f of Object.keys(HOOKS)) check(f, readFileSync(`${from}/${f}`, 'utf8'));
mkdirSync(to + '/buildings', { recursive: true });
for (const f of ['org.js', 'building.js', 'controls.js', 'plan.js', 'rooms.js', 'sites.js', 'three.module.min.js', 'GLTFLoader.js', 'BufferGeometryUtils.js', 'ranks.glb', 'reading-room.glb']) cpSync(`${from}/${f}`, `${to}/${f}`);
for (const [, f] of readFileSync(`${from}/sites.js`, 'utf8').matchAll(/'\.\/(buildings\/[\w-]+)\.js'/g)) for (const x of ['.js', '.glb']) cpSync(`${from}/${f}${x}`, `${to}/${f}${x}`);
for (const f of ['kit.js', 'state.js', 'state.css', 'scene.js', 'staff.js', 'tour.js', 'chart.js', 'structure.js', 'command.js', 'app.js', 'recruiter.js', 'map.js', 'command.css', 'pages.css']) cpSync(here(f), `${to}/${f}`);
for (const f of ['ui.js', 'employee.js', 'models.js', 'views.js']) cpSync(here('../public/' + f), `${to}/${f}`);
if (practice) for (const f of ['engine.js', 'sql-asm.js']) cpSync(here('../dist/' + f), `${to}/${f}`);
writeFileSync(to + '/index.html', readFileSync(here('index.html'), 'utf8').replace('<!-- practice -->', practice ? '<script src="sql-asm.js"></script><script src="engine.js"></script>' : ''));
