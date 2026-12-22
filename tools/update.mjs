// Brings this copy up to date with the working folders: node tools/update.mjs <project files folder>
// It only changes files here. It never commits or pushes: read the list it prints, then do that yourself.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url)), from = process.argv[2];
if (!from) { console.error('Say where the working folders are: node tools/update.mjs <folder>'); process.exit(1); }
const FOLDERS = ['company', 'office-3d', 'recruiter'];
const LEAVE_OUT = [
  /(^|\/)(node_modules|data|dist|dist-options|dist-office)(\/|$)/, /\.(db|sqlite|log|zip|blend)(-\w+)?$/, /(^|\/)\.env/,
  /^office-3d\/blender\/st-peters\//,                                          // two photos with unconfirmed licenses
  /^office-3d\/(blender\/taj-mahal\/|buildings\/taj-mahal\.)/,                 // not in the office
  /^office-3d\/blender\/.*(renders\/|still-[\w-]+\.png|view-[\w-]+\.jpg)/,      // pictures of the models
  /^office-3d\/index\.html$/, /^office-3d\/tests\/(controls-|plan-and-jump|walk-through)/,   // an older page, and its tests
];
const hash = f => createHash('sha256').update(readFileSync(f)).digest('hex');
const list = dir => { const base = join(dir, '.'); return readdirSync(base, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).map(d => relative(base, join(d.parentPath, d.name)).replaceAll('\\', '/')); };

for (const f of FOLDERS) if (!existsSync(join(from, f))) { console.error(`${join(from, f)} is missing, so nothing was changed.`); process.exit(1); }
const changed = [], sums = [];
for (const folder of FOLDERS) {
  const now = list(join(from, folder)).map(f => `${folder}/${f}`).filter(f => !LEAVE_OUT.some(p => p.test(f))).sort();
  const old = existsSync(join(here, folder)) ? list(join(here, folder)).map(f => `${folder}/${f}`).filter(f => !/(^|\/)(node_modules|dist[\w-]*|data)\//.test(f)) : [];
  if (!now.length) { console.error(`${folder} looks empty, so nothing in it was changed.`); process.exit(1); }
  for (const f of now) {
    const to = join(here, f), sum = hash(join(from, f)); sums.push(`${sum}  ${f}`);
    if (existsSync(to) && hash(to) === sum) continue;
    changed.push(`${existsSync(to) ? 'changed' : 'added  '} ${f}`); mkdirSync(dirname(to), { recursive: true }); cpSync(join(from, f), to);
  }
  for (const f of old) if (!now.includes(f)) { changed.push(`removed ${f}`); rmSync(join(here, f)); }
}
const source = createHash('sha256').update(sums.join('\n')).digest('hex').slice(0, 12), file = join(here, 'VERSION.json'), was = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
if (was.source !== source) writeFileSync(file, JSON.stringify({ copied: new Date().toISOString().slice(0, 16) + 'Z', source, files: sums.length }, null, 2) + '\n');
console.log(changed.length ? changed.join('\n') : 'Already up to date.');
console.log(`\nVersion ${source}, ${sums.length} files. Now checking for anything private.`);
const safe = spawnSync(process.execPath, [join(here, 'tools/safety.mjs')], { stdio: 'inherit' });
if (safe.status) { console.error('\nDo not commit until each of these is dealt with.'); process.exit(1); }
console.log('Next: npm run setup, npm test, npm run practice. Add a line to CHANGES.md, then commit.');
