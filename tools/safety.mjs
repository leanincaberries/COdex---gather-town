// Looks for things that must never be in this repository: node tools/safety.mjs [folder]
// PRIVATE_WORDS=<file outside the repository> adds names, emails or project names to look for, one per line.
// It prints where a problem is, never the secret itself. Exits with 1 if it finds anything.
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] ?? fileURLToPath(new URL('..', import.meta.url)));
const words = process.env.PRIVATE_WORDS ? readFileSync(process.env.PRIVATE_WORDS, 'utf8').split('\n').map(s => s.trim().toLowerCase()).filter(Boolean) : [];
const SECRETS = {
  'an API key': /\b(?:sk-[\w-]{20,}|xai-\w{20,}|AIza[\w-]{30,}|hf_\w{20,}|fc-[a-f0-9]{24,}|AKIA[0-9A-Z]{16})/,
  'a GitHub or Slack token': /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|xox[abprs]-[\w-]{10,})/,
  'a private key': /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  'a sign-in link with its key': /\/enter\?key=[\w-]{16,}/,
  'a written-out key or password': /["']?(?:api[_-]?key|secret|token|password)["']?\s*[:=]\s*["'][\w-]{24,}["']/i,
  "someone's home folder": /(?:\/Users\/|\/home\/|[A-Z]:\\Users\\)[a-z][\w.-]+/i,
  'an email address': /\b[\w.+-]+@(?!example\.|2x\b)[a-z0-9-]+\.(?:com|org|net|io|ai|me|dev)\b/i,
};
// Pictures whose license nobody has confirmed, or whose origin is unknown.
const UNLICENSED = [/st-peters/i, /layout-reference/i];
const BINARY = /\.(glb|jpe?g|png|webp|woff2?|blend|zip)$/i, PHOTO = /\.(jpe?g|png|webp)$/i;

// In git: what is tracked or would be added. Elsewhere: everything.
function files() {
  if (existsSync(join(root, '.git'))) return execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 1e8 }).split('\0').filter(f => f && existsSync(join(root, f)));
  return readdirSync(root, { recursive: true, withFileTypes: true }).filter(d => !d.isDirectory() && !/[\\/]node_modules/.test(d.parentPath)).map(d => relative(root, join(d.parentPath, d.name)));
}
const problems = [], all = files();
for (const f of all) {
  const full = join(root, f), bad = what => problems.push(`${f}: ${what}`), info = lstatSync(full);
  if (info.isSymbolicLink()) { bad('a link to another place'); continue; }
  if (info.size > 50e6) bad('over 50 MB');
  if (UNLICENSED.some(p => p.test(f)) && BINARY.test(f)) bad('a picture or model with an unconfirmed license');
  const bytes = readFileSync(full), text = bytes.toString('latin1');
  if (text.startsWith('SQLite format 3')) bad('a database');
  if (/^PK\x03\x04/.test(text)) bad('an archive, whose contents are not checked');
  const low = Buffer.from(bytes).toString('utf8').toLowerCase(); for (const w of words) if (low.includes(w)) bad('a private word from your list');
  if (PHOTO.test(f) && /Exif\0\0|eXIf|GPSLatitude|<x:xmpmeta/.test(text)) bad('photo details such as camera, date or place');
  if (BINARY.test(f) ) continue;                            // random bytes would match the patterns below
  text.split('\n').forEach((line, i) => { for (const [what, p] of Object.entries(SECRETS)) if (p.test(line)) problems.push(`${f}:${i + 1}: ${what}`); });
}
if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} to look at in ${all.length} files.`); process.exit(1); }
console.log(`Nothing found in ${all.length} files${words.length ? `, including ${words.length} private words` : '. No private words were given, so names and emails of people were only partly checked'}.`);
