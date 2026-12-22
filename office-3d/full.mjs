// Builds the standalone 3D page: the command screen, opening straight into the 3D office.
// node full.mjs <company folder, after npm install> <where to>     Every control comes from company/office/, so change them there.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const [co, to] = process.argv.slice(2), here = new URL('.', import.meta.url).pathname, run = (...a) => execFileSync('node', a, { stdio: 'inherit', cwd: co });
run('demo/build.mjs'); run('office/build.mjs', here, to, 'practice');
const swap = (s, a, b) => { if (s.split(a).length !== 2) throw Error('index.html no longer has exactly one ' + a); return s.replace(a, b); };
let s = readFileSync(to + '/index.html', 'utf8');
s = swap(s, '<title>Command office</title>', '<title>Renaissance hall 3D test</title>');
s = swap(s, '<body data-view="team">', '<body data-view="team" data-start="office">');
writeFileSync(to + '/index.html', s);
// Coming back from a page used to jump up to the overview. Someone who was walking stays where they stood.
const was = 'if (!v) { frame(); update(); }', now = "if (!v) { if (/^(overview|plan)$/.test(G.state.view)) frame(); update(); }", scene = readFileSync(to + '/scene.js', 'utf8');
if (scene.includes(was)) writeFileSync(to + '/scene.js', scene.replace(was, now)); else console.log('scene.js: the walking fix was not applied, check whether it is still needed');
