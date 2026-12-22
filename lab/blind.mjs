// Prepares memos for a fair score: node lab/blind.mjs <label>
// Puts the memos of that label in runs/blind-<label>/ as A.md, B.md and so on, in random order. key.json says which is which: open it only after scoring.
import { randomInt } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { results } from './team.mjs';
const here = dirname(fileURLToPath(import.meta.url)), label = process.argv[2];
const all = readdirSync(results).filter(n => existsSync(join(results, n, 'result.json'))).filter(n => { const r = JSON.parse(readFileSync(join(results, n, 'result.json'), 'utf8')); return r.label === label && r.status === 'done'; });
if (!all.length) { console.error('No finished results with that label.'); process.exit(1); }
for (let i = all.length - 1; i > 0; i--) { const j = randomInt(i + 1); [all[i], all[j]] = [all[j], all[i]]; }
const out = join(here, 'runs', `blind-${label}`); mkdirSync(join(here, 'runs'), { recursive: true }); mkdirSync(out);
const key = {}; all.forEach((n, i) => { const l = String.fromCharCode(65 + i); copyFileSync(join(results, n, 'report.md'), join(out, l + '.md')); key[l] = n; });
writeFileSync(join(out, 'key.json'), JSON.stringify(key, null, 2)); console.log(`${all.length} memos in ${out}`);
