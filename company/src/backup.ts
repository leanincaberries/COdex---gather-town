// A full copy of the company for each day, kept up to date through the day. The last seven days stay.
import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Db } from './db.ts';

/** The record only ever grows, so its length says which of two copies has more in it. */
const length = (file: string): number => {
  try { const d = new DatabaseSync(file, { readOnly: true }); try { return Number(d.prepare('SELECT COALESCE(MAX(id),0) n FROM events').get()!.n); } finally { d.close(); } }
  catch { return 0; }                                      // not a readable copy, so nothing is lost by replacing it
};
export function backUp(db: Db, dir: string, now = new Date()) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const [day, time] = now.toISOString().split('T'), file = join(dir, `company-${day}.db`), part = file + '.part';
  rmSync(part, { force: true }); db.copyTo(part);          // finished under another name first, so a crash never spoils the good copy
  if (existsSync(file) && length(file) > length(part)) renameSync(file, join(dir, `company-${day}-${time.slice(0, 8).replaceAll(':', '')}.db`));
  renameSync(part, file);
  const copies = readdirSync(dir).filter(f => /^company-\d{4}-\d\d-\d\d(-\d{6})?\.db$/.test(f)), dayOf = (f: string) => f.slice(8, 18), keep = new Set([...new Set(copies.map(dayOf))].sort().slice(-7));
  for (const f of copies) if (!keep.has(dayOf(f))) rmSync(join(dir, f));
}
