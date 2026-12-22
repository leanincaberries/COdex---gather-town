// What the company knows: its library, the skills people are trained in, the lessons
// each person has learned, and the files they hand in.
import type { Company } from './company.ts';
import { LIMITS, Refused, id, text } from './common.ts';
import type { Row } from './db.ts';

type Indexed = { size: number; count: (word: string) => number };
const COMMON = new Set('a about an and any are as at be by can did do does for from get had has have how i in is it its me my of on or our should so that the their them there they this to up us was we were what when where which who why will with would you your'.split(' '));
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}]/u;   // written without spaces, so a word can only be found inside the text
const wordsOf = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
/** An English word without its ending, so that refunds, refunded and refunding are one word. */
function stem(w: string): string {
  if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
  let s = w.replace(/ies$/, 'y').replace(/(ss|x|ch|sh)es$/, '$1').replace(/([^su])s$/, '$1');
  const cut = s.replace(/(ing|ed)$/, ''); if (cut !== s && cut.length > 2 && /[aeiouy]/.test(cut)) s = cut.replace(/([^aeiouylsz])\1$/, '$1');
  return s.length > 3 ? s.replace(/e$/, '') : s;
}

export class Knowledge {
  private co: Company;
  constructor(co: Company) { this.co = co; }
  private get db() { return this.co.db; }

  // ---------- library ----------
  library(): Row[] { return this.db.all('SELECT * FROM library ORDER BY updated_at DESC, rowid DESC').map(b => ({ id: b.id, title: b.title, body: b.body, author: b.author_id, assignment: b.assignment_id, updatedAt: b.updated_at })); }
  /** Same title, same page: saving again replaces it, so there is one current version of anything. */
  shelve(author: string | null, v: Row, undid: string | null = null): Row {
    return this.co.change(() => {
      const title = text(v.title, 'Title', { max: 120, required: true }), body = text(v.body, 'Text', { max: 20_000, required: true }), run = author && this.co.liveRun(author);
      const old = this.db.get('SELECT * FROM library WHERE title=?', title);
      if (!old && Number(this.db.get('SELECT COUNT(*) n FROM library')!.n) >= 2000) throw new Refused('The library is full. Update an existing page instead.', 409);
      const bid = old?.id ?? id('b_');
      this.db.run('INSERT INTO library(id,title,body,author_id,assignment_id,updated_at) VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET title=excluded.title,body=excluded.body,author_id=excluded.author_id,assignment_id=excluded.assignment_id,updated_at=excluded.updated_at', bid, title, body, author, run ? run.assignment_id : null, this.co.now());
      if (!old || old.title !== title || old.body !== body) {
        const number = Number(this.db.get('SELECT COALESCE(MAX(number),0) n FROM library_versions WHERE page_id=?', bid)!.n) + 1;
        this.db.run('INSERT INTO library_versions(page_id,number,title,body,author_id,assignment_id,undid,at) VALUES (?,?,?,?,?,?,?,?)', bid, number, title, body, author, run ? run.assignment_id : null, undid, this.co.now());
        this.db.run('DELETE FROM library_versions WHERE page_id=? AND number<=?', bid, number - LIMITS.versions);
      }
      this.co.emit('library.changed', author, null, { page: bid, title });
      return this.library().find(b => b.id === bid)!;
    });
  }
  unshelve(bid: string) { this.co.change(() => { if (!this.db.run('DELETE FROM library WHERE id=?', bid).changes) throw new Refused('No such page.', 404); this.co.emit('library.changed', null, null, { page: bid }); }); }
  /** Every text a page has had, newest first. Works for pages that were removed too. */
  pageVersions(bid: string): Row[] {
    const all = this.db.all('SELECT * FROM library_versions WHERE page_id=? ORDER BY id DESC', bid); if (!all.length) throw new Refused('No such page.', 404);
    return all.map(v => ({ id: v.id, number: v.number, title: v.title, body: v.body, author: v.author_id, assignment: v.assignment_id, undid: v.undid, at: v.at }));
  }
  page(bid: string): Row { const versions = this.pageVersions(bid), now = this.library().find(b => b.id === bid); return { id: bid, title: now?.title ?? versions[0].title, removed: !now, versions }; }
  removedPages(): Row[] {
    return this.db.all('SELECT * FROM library_versions WHERE id IN (SELECT MAX(id) FROM library_versions WHERE page_id NOT IN (SELECT id FROM library) GROUP BY page_id) ORDER BY id DESC LIMIT 200').map(v => ({ id: v.page_id, title: v.title, body: v.body, author: v.author_id, updatedAt: v.at }));
  }
  /** Put an old text back. What it replaces stays in the history, so this can be undone the same way. */
  restorePage(bid: string, version: unknown, undid: string | null = null): Row {
    return this.co.change(() => {
      const v = this.pageVersions(bid).find(v => v.id === version); if (!v) throw new Refused('No such version.', 404);
      const taken = this.db.get('SELECT id FROM library WHERE title=? AND id<>?', v.title, bid);
      if (taken) throw new Refused(`Another page is called "${v.title}" now. Remove or rename that one first.`, 409);
      const now = this.db.get('SELECT title FROM library WHERE id=?', bid);
      if (now) this.db.run('UPDATE library SET title=? WHERE id=?', v.title, bid);
      else this.db.run('INSERT INTO library(id,title,body,author_id,assignment_id,updated_at) VALUES (?,?,?,NULL,NULL,?)', bid, v.title, '', this.co.now());
      return this.shelve(null, { title: v.title, body: v.body }, undid);
    });
  }
  /** The pages that best match, best first: whole words and their other forms, with rare words and titles counting most. */
  search(query: unknown): Row[] {
    const all = wordsOf(text(query, 'Search', { max: 300, required: true })), telling = all.filter(w => !COMMON.has(w)), wanted = [...new Set((telling.length ? telling : all).map(stem))];
    const shelf = this.library(), pages = shelf.map(b => this.indexed(b)), usual = pages.reduce((n, p) => n + p.size, 0) / pages.length || 1, score = new Map<string, number>();
    for (const w of wanted) {
      const found = pages.map(p => p.count(w)), rare = Math.log(1 + pages.length / (1 + found.filter(Boolean).length));
      found.forEach((n, i) => { if (n) score.set(shelf[i].id, (score.get(shelf[i].id) ?? 0) + rare * n * 2.2 / (n + 1.2 * (.25 + .75 * pages[i].size / usual))); });
    }
    const best = Math.max(0, ...score.values());
    return shelf.filter(b => score.has(b.id) && score.get(b.id)! > best * .15).map(b => ({ ...b, score: score.get(b.id)! })).sort((a, b) => b.score - a.score).slice(0, 5);
  }
  private pages = new Map<string, Indexed & { title: string; body: string }>();
  private indexed(b: Row): Indexed {
    const old = this.pages.get(b.id); if (old && old.title === b.title && old.body === b.body) return old;
    const counts = new Map<string, number>(), title = wordsOf(b.title), body = wordsOf(b.body), whole = `${b.title}\n${b.body}`.toLowerCase();
    for (const [list, worth] of [[title, 3], [body, 1]] as const) for (const w of list) { const s = stem(w); counts.set(s, (counts.get(s) ?? 0) + worth); }
    const page = { title: b.title, body: b.body, size: title.length + body.length, count: (w: string) => {
      if (UNSPACED.test(w)) return whole.includes(w) ? 1 : 0;
      let n = counts.get(w) ?? 0; if (!n && w.length > 3) for (const [x, c] of counts) if (x.length > 3 && (x.startsWith(w) || w.startsWith(x))) n += c * .4;   // ship finds shipment
      return n;
    } };
    if (this.pages.size > 2500) this.pages.clear();
    this.pages.set(b.id, page); return page;
  }

  // ---------- skills: how-tos that people are trained in ----------
  skills(): Row[] { return this.db.all('SELECT * FROM skills ORDER BY name').map(s => ({ id: s.id, name: s.name, when: s.when_to, body: s.body })); }
  skill(sid: unknown): Row { const s = this.skills().find(s => s.id === sid); if (!s) throw new Refused('No such skill.', 404); return s; }
  saveSkill(sid: string | null, v: Row): Row {
    return this.co.change(() => {
      const old = sid ? this.skill(sid) : { when: '', body: '' }, n: Row = { ...old, ...v }, name = text(n.name, 'Name', { max: 80, required: true });
      if (this.db.get('SELECT 1 FROM skills WHERE name=? AND id<>?', name, sid ?? '')) throw new Refused(`There is already a skill called ${name}.`, 409);
      const nid = sid ?? id('s_');
      this.db.run('INSERT INTO skills(id,name,when_to,body) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,when_to=excluded.when_to,body=excluded.body', nid, name, text(n.when, 'When to use it', { max: 500 }), text(n.body, 'How to do it', { max: 20_000, required: true }));
      this.co.emit('skill.changed', null, null, { skill: nid });
      return this.skill(nid);
    });
  }
  removeSkill(sid: string) {
    this.co.change(() => {
      this.skill(sid);
      for (const e of this.co.employees()) { const has: string[] = JSON.parse(e.skills); if (has.includes(sid)) this.db.run('UPDATE employees SET skills=? WHERE id=?', JSON.stringify(has.filter(x => x !== sid)), e.id); }
      this.db.run('DELETE FROM skills WHERE id=?', sid);
      this.co.emit('skill.changed', null, null, { skill: sid });
    });
  }
  skillsOf(e: Row): Row[] { const has: string[] = JSON.parse(e.skills); return this.skills().filter(s => has.includes(s.id)); }

  // ---------- lessons: what one person should do differently next time ----------
  lessons(eid: string): Row[] { return this.db.all('SELECT * FROM lessons WHERE employee_id=? ORDER BY id DESC', eid).map(l => ({ id: l.id, body: l.body, from: l.author, assignment: l.assignment_id, at: l.at })); }
  teach(eid: string, body: unknown, author: 'owner' | 'self' | 'manager', assignment: string | null = null) {
    this.co.change(() => {
      if (this.lessons(eid).some(l => l.body === String(body).trim())) return;   // they already know it
      this.db.run('INSERT INTO lessons(employee_id,body,author,assignment_id,at) VALUES (?,?,?,?,?)', this.co.current(eid).id, text(body, 'Lesson', { max: 1000, required: true }), author, assignment, this.co.now());
      // Their own notes make way first; the owner's stay until the owner removes them.
      this.db.run(`DELETE FROM lessons WHERE employee_id=? AND author='self' AND id NOT IN (SELECT id FROM lessons WHERE employee_id=? AND author='self' ORDER BY id DESC LIMIT 20)`, eid, eid);
      this.co.emit('lesson', eid, assignment, { from: author });
    });
  }
  unteach(lid: number) { this.co.change(() => { const l = this.db.get('SELECT * FROM lessons WHERE id=?', lid); if (!l) throw new Refused('No such lesson.', 404); this.db.run('DELETE FROM lessons WHERE id=?', lid); this.co.emit('lesson', l.employee_id, null, { removed: lid }); }); }

  // ---------- files ----------
  /** Every version is kept. A name belongs to one piece of work and everything beneath it. */
  addFile(eid: string, v: Row): Row {
    return this.co.change(() => {
      const a = this.co.working(eid), name = text(v.name, 'File name', { max: 120, required: true }), body = text(v.content, 'Content', { max: LIMITS.file, required: true });
      if (/[\\/\x00-\x1f]/.test(name)) throw new Refused('Use a plain file name, with no folders.');
      if (Number(this.db.get('SELECT COUNT(*) n FROM files WHERE root_id=?', a.root_id)!.n) >= 200) throw new Refused('This assignment already has 200 files.', 409);
      const version = Number(this.db.get('SELECT COALESCE(MAX(version),0) n FROM files WHERE root_id=? AND name=?', a.root_id, name)!.n) + 1, fid = id('f_');
      this.db.run('INSERT INTO files(id,root_id,assignment_id,author_id,name,version,body,at) VALUES (?,?,?,?,?,?,?,?)', fid, a.root_id, a.id, eid, name, version, body, this.co.now());
      this.co.emit('file', eid, a.id, { file: fid, name, version });
      return { id: fid, name, version };
    });
  }
  /** A finished report as a file its readers can open. Kept once, however many people are given it. */
  keep(a: Row, body: string): string {
    const name = `${a.title.replace(/[\\/\x00-\x1f]/g, ' ').slice(0, 80).trim()} (${a.id}).md`, last = this.db.get('SELECT version,body FROM files WHERE root_id=? AND name=? ORDER BY version DESC LIMIT 1', a.root_id, name);
    if (last?.body !== body) this.db.run('INSERT INTO files(id,root_id,assignment_id,author_id,name,version,body,at) VALUES (?,?,?,?,?,?,?,?)', id('f_'), a.root_id, a.id, a.assignee_id, name, (last?.version ?? 0) + 1, body, this.co.now());
    return name;
  }
  readFile(eid: string, name: unknown): string {
    const f = this.db.get('SELECT body FROM files WHERE root_id=? AND name=? AND withdrawn=0 ORDER BY version DESC LIMIT 1', this.co.busy(eid).root_id, text(name, 'File name', { required: true }));
    if (!f) throw new Refused('No file with that name in this assignment.', 404);
    return f.body;
  }
  private look = (f: Row): Row => ({ id: f.id, name: f.name, version: f.version, author: f.author_id, assignment: f.assignment_id, root: f.root_id, size: f.size, at: f.at, withdrawn: !!f.withdrawn });
  files(root?: string): Row[] {
    const cols = 'SELECT id,root_id,assignment_id,author_id,name,version,length(body) size,at,withdrawn FROM files';
    return (root ? this.db.all(`${cols} WHERE root_id=? ORDER BY at DESC, rowid DESC`, root) : this.db.all(`${cols} ORDER BY at DESC, rowid DESC LIMIT 200`)).map(this.look);
  }
  file(fid: string): Row { const f = this.db.get('SELECT *, length(body) size FROM files WHERE id=?', fid); if (!f) throw new Refused('No such file.', 404); return { ...this.look(f), body: f.body }; }
}
