// Putting things back after a job failed or was stopped: what it and everything beneath
// it changed in the company, and a plain list of what happened elsewhere, which can't be undone from here.
import type { Company } from './company.ts';
import { ENDED, Refused } from './common.ts';
import type { Row } from './db.ts';
import { TOOLS } from './tools.ts';

/** Tools that only look, and our own, whose changes are listed properly. */
const LOOKS = /^(web|web_search|web_extract|read_file|search_files|list_files|session_search|todo|clarify|vision_analyze|skill_view|skills_list|tool_search|browser_(snapshot|get_images|scroll|back|console|vision|navigate))$/;
const harmless = (tool: string) => LOOKS.test(tool) || Object.hasOwn(TOOLS, tool.replace(/^(mcp_+)?(company_+)?/, ''));

export class Undo {
  private co: Company;
  constructor(co: Company) { this.co = co; }
  private get db() { return this.co.db; }

  private tree(aid: string): Row[] { const a = this.co.assignment(aid); return [a, ...this.co.children(aid).flatMap(c => this.tree(c.id))]; }

  /** What undoing would do, without doing it. */
  preview(aid: string): Row {
    const all = this.tree(aid), top = all[0], ids = new Set(all.map(a => a.id)), inside = `(${all.map(() => '?')})`, list = [...ids];
    const pages: Row[] = [], kept: Row[] = [];
    for (const p of this.db.all(`SELECT DISTINCT page_id FROM library_versions WHERE assignment_id IN ${inside}`, ...list)) {
      const past = this.co.knowledge.pageVersions(p.page_id), now = this.db.get('SELECT * FROM library WHERE id=?', p.page_id);
      if (!now) continue;                                  // already gone
      if (!ids.has(past[0].assignment)) { if (!past[0].undid || !ids.has(past[0].undid)) kept.push({ id: p.page_id, title: now.title, by: past[0].author }); continue; }
      const back = past.find(v => !ids.has(v.assignment));
      if (!back && past.at(-1)!.number > 1) { kept.push({ id: p.page_id, title: now.title, by: past[0].author }); continue; }   // older text has been cleared away
      pages.push({ id: p.page_id, title: now.title, action: back ? 'restore' : 'remove', version: back?.id ?? null });
    }
    const files = this.db.all(`SELECT id,name,version FROM files WHERE withdrawn=0 AND assignment_id IN ${inside} ORDER BY at, rowid`, ...list).map(f => ({ id: f.id, name: f.name, version: f.version }));
    const lessons = this.db.all(`SELECT id,employee_id,body FROM lessons WHERE author='self' AND assignment_id IN ${inside} ORDER BY id`, ...list).map(l => ({ id: l.id, employee: l.employee_id, body: l.body }));
    const suggestions = this.db.all(`SELECT id,employee_id,kind,why FROM suggestions WHERE status='open' AND assignment_id IN ${inside} ORDER BY at`, ...list).map(s => ({ id: s.id, by: s.employee_id, kind: s.kind, why: s.why }));
    const outside: Row[] = [];
    for (const e of this.db.all(`SELECT * FROM events WHERE type='run.tool' AND assignment_id IN ${inside} ORDER BY id`, ...list)) {
      const d = JSON.parse(e.data); if (d.phase === 'started' && !harmless(d.tool) && outside.length < 200) outside.push({ employee: e.employee_id, tool: d.tool, what: d.preview, at: e.at });
    }
    const elsewhere = this.db.all(`SELECT DISTINCT r.employee_id, c.name FROM runs r JOIN connections c ON c.id=r.connection_id WHERE r.assignment_id IN ${inside}`, ...list).map(r => ({ employee: r.employee_id, connection: r.name }));
    const busy = all.some(a => !ENDED.includes(a.status)) || !!this.db.get(`SELECT 1 FROM runs WHERE ended_at IS NULL AND assignment_id IN ${inside}`, ...list);
    const why = !['failed', 'cancelled'].includes(top.status) ? 'Only a job that failed or was stopped can be undone.' : busy ? 'Someone is still finishing up on this. Try again in a moment.' : pages.length + files.length + lessons.length + suggestions.length ? '' : 'There is nothing here to put back.';
    return { possible: !why, why, pages, files, lessons, suggestions, kept, outside, elsewhere };
  }
  run(aid: string): Row {
    return this.co.change(() => {
      const p = this.preview(aid); if (!p.possible) throw new Refused(p.why, 409);
      for (const x of p.pages) if (x.action === 'restore') this.co.knowledge.restorePage(x.id, x.version, aid); else this.co.knowledge.unshelve(x.id);
      for (const f of p.files) this.db.run('UPDATE files SET withdrawn=1 WHERE id=?', f.id);
      for (const l of p.lessons) this.co.knowledge.unteach(l.id);
      for (const s of p.suggestions) this.co.planning.decide(s.id, false);
      const n = (k: number, one: string, many = one + 's') => k ? [`${k} ${k === 1 ? one : many}`] : [];
      const did = [...n(p.pages.length, 'library page'), ...n(p.files.length, 'file'), ...n(p.lessons.length, 'lesson'), ...n(p.suggestions.length, 'suggestion')].join(', ');
      // If this work is ever picked up again, whoever does it needs to know their earlier changes are gone.
      this.co.tell(aid, `The owner undid what this job had changed in the company (${did}). Files handed in before are withdrawn. If you carry on, make those changes again where they are still right.`);
      this.co.emit('assignment.undone', this.co.assignment(aid).assignee_id, aid, { pages: p.pages, files: p.files, lessons: p.lessons, suggestions: p.suggestions });
      return p;
    });
  }
}
