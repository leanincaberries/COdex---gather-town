// Looking back: traces, performance, the daily digest, history, search, and copies
// of the whole setup.
import type { Company } from './company.ts';
import { OPEN, Refused, text } from './common.ts';
import type { Row } from './db.ts';
import type { RunRequest } from './runtime.ts';

const midnight = (t: number, plus = 0) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + plus); return d.getTime(); };

export class Insight {
  private co: Company;
  constructor(co: Company) { this.co = co; }
  private get db() { return this.co.db; }

  /** Everything one run did, in order: what it was told, each tool it used and for how long, and what came out. */
  trace(rid: string): Row {
    const r = this.co.run(rid), tools: Row[] = [], open = new Map<string, Row>();
    for (const e of this.db.all(`SELECT * FROM events WHERE assignment_id=? AND type='run.tool' ORDER BY id`, r.assignment_id)) {
      const d = JSON.parse(e.data); if (d.run !== rid) continue;
      const key = d.call || d.tool;
      if (d.phase === 'started') { const t = { tool: d.tool, input: d.preview, output: '', error: false, startedAt: e.at, endedAt: null }; tools.push(t); open.set(key, t); }
      else { const t = open.get(key); if (t) { Object.assign(t, { output: d.preview, error: d.error, endedAt: e.at }); open.delete(key); } }
    }
    const q = JSON.parse(r.request) as RunRequest;
    return { ...this.co.viewRun(r), instructions: q.instructions, input: q.input, tools };
  }
  /** A whole job at once: every piece of it, who worked on each and when, the tools they used, and what it all came to. */
  job(aid: string): Row {
    const root = this.co.assignment(aid).root_id, prices = this.co.prices(), deep = new Map<string, number>(), order: Row[] = [], unpriced = new Set<string>();
    const all = this.db.all('SELECT * FROM assignments WHERE root_id=? ORDER BY created_at, rowid', root), walk = (a: Row, n: number) => { deep.set(a.id, n); order.push(a); for (const b of all) if (b.parent_id === a.id) walk(b, n + 1); };
    for (const a of all) if (!a.parent_id) walk(a, 0);
    const runs = this.db.all('SELECT r.* FROM runs r JOIN assignments a ON a.id=r.assignment_id WHERE a.root_id=? ORDER BY r.started_at, r.rowid', root), tools = new Map<string, Row[]>(runs.map(r => [r.id, []])), open = new Map<string, Row>();
    for (const e of this.db.all(`SELECT e.at,e.data FROM events e JOIN assignments a ON a.id=e.assignment_id WHERE a.root_id=? AND e.type='run.tool' ORDER BY e.id`, root)) {
      const d = JSON.parse(e.data), key = `${d.run} ${d.call || d.tool}`, t = open.get(key);
      if (d.phase === 'started') { const n = { tool: d.tool, input: String(d.preview).slice(0, 200), error: false, startedAt: e.at, endedAt: null }; tools.get(d.run)?.push(n); open.set(key, n); }
      else if (t) { Object.assign(t, { error: !!d.error, endedAt: e.at }); open.delete(key); }
    }
    const now = this.co.now(), turns = runs.map(r => {
      const cost = this.co.cost(prices, r); if (cost === null && r.input_tokens + r.output_tokens) unpriced.add(r.model || 'Hermes default');
      return { id: r.id, assignment: r.assignment_id, employee: r.employee_id, kind: r.kind, status: r.status, verdict: r.verdict, error: r.error, model: r.model, tokens: r.input_tokens + r.output_tokens, cost, startedAt: r.started_at, endedAt: r.ended_at, tools: tools.get(r.id)!.map(t => ({ ...t, endedAt: t.endedAt ?? r.ended_at })) };   // word that a tool ended can be lost
    });
    const going = order.some(a => !['done', 'failed', 'cancelled'].includes(a.status)) || runs.some(r => !r.ended_at);
    return { id: root, now, startedAt: order[0].created_at, endedAt: going ? null : Math.max(...order.map(a => a.updated_at), ...runs.map(r => r.ended_at)),
      pieces: order.map(a => ({ id: a.id, title: a.title, kind: a.kind, to: a.assignee_id, depth: deep.get(a.id), status: a.status, forOwner: a.status === 'blocked' && !!a.escalated, createdAt: a.created_at, updatedAt: a.updated_at })), turns,
      tokens: turns.reduce((n, r) => n + r.tokens, 0), cost: turns.reduce((n, r) => n + (r.cost ?? 0), 0), unpriced: [...unpriced], workMs: turns.reduce((n, r) => n + (r.endedAt ?? now) - r.startedAt, 0) };
  }
  /** How each person is doing over the last `days` days. */
  performance(days = 14): Row {
    if (!Number.isInteger(days) || days < 1 || days > 90) throw new Refused('Look back one to ninety days.');
    const now = this.co.now(), starts = Array.from({ length: days }, (_, i) => midnight(now, i - days + 1)), prices = this.co.prices(), unpriced = new Set<string>();
    const people = this.co.employees().map(e => {
      const runs = this.db.all('SELECT * FROM runs WHERE employee_id=? AND started_at>=? AND ended_at IS NOT NULL', e.id, starts[0]);
      const work = this.db.all(`SELECT * FROM assignments WHERE assignee_id=? AND kind='work' AND updated_at>=?`, e.id, starts[0]), done = work.filter(a => a.status === 'done');
      const checked = done.filter(a => a.checked === 'passed' || a.checked === 'disputed'), rated = done.filter(a => a.rating);
      const daily = starts.map(() => 0); let cost = 0;
      for (const r of runs) { const n = r.input_tokens + r.output_tokens, c = this.co.cost(prices, r); daily[starts.findLastIndex(t => t <= r.started_at)] += n; if (c !== null) cost += c; else if (n) unpriced.add(r.model || 'Hermes default'); }
      return { id: e.id, done: done.length, failed: work.filter(a => a.status === 'failed').length, checked: checked.length, firstTime: checked.filter(a => a.checked === 'passed' && a.checks === 1).length,
        rating: rated.length ? rated.reduce((n, a) => n + a.rating, 0) / rated.length : null, late: done.filter(a => a.late).length,
        workMs: runs.reduce((n, r) => n + r.ended_at - r.started_at, 0), tokens: daily.reduce((a, b) => a + b, 0), cost, daily };
    });
    return { days: starts, people, unpriced: [...unpriced] };
  }
  /** One day at a glance. `back` counts days before today. */
  digest(back = 0): Row {
    const from = midnight(this.co.now(), -back), to = midnight(from, 1), prices = this.co.prices();
    const work = (status: string) => this.db.all(`SELECT * FROM assignments WHERE status IN ${status} AND parent_id IS NULL AND kind<>'chat' AND updated_at>=? AND updated_at<? ORDER BY updated_at`, from, to).map(a => this.co.viewAssignment(a));
    const runs = this.db.all('SELECT * FROM runs WHERE started_at>=? AND started_at<?', from, to), busy = new Map<string, number>();
    for (const r of runs) busy.set(r.employee_id, (busy.get(r.employee_id) ?? 0) + ((r.ended_at ?? this.co.now()) - r.started_at));
    return { from, to, finished: work(`('done')`), failed: work(`('failed')`), stillOpen: back ? [] : this.db.all(`SELECT * FROM assignments WHERE status IN ${OPEN} AND parent_id IS NULL AND kind<>'chat' ORDER BY updated_at`).map(a => this.co.viewAssignment(a)),
      turns: runs.length, tokens: runs.reduce((n, r) => n + r.input_tokens + r.output_tokens, 0), cost: runs.reduce((n, r) => n + (this.co.cost(prices, r) ?? 0), 0),
      busiest: [...busy].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([employee, ms]) => ({ employee, ms })),
      files: this.db.all('SELECT id,name,version,author_id FROM files WHERE at>=? AND at<? ORDER BY at', from, to).map(f => ({ id: f.id, name: f.name, version: f.version, author: f.author_id })),
      learned: this.db.all('SELECT id,title,author_id FROM library WHERE updated_at>=? AND updated_at<?', from, to).map(b => ({ id: b.id, title: b.title, author: b.author_id })) };
  }
  /** Each stretch of work in a window, for the timeline. */
  timeline(hours = 24): Row[] {
    const from = this.co.now() - Math.min(Math.max(Number(hours) || 24, 1), 24 * 14) * 3600_000;
    return this.db.all('SELECT r.*, a.title FROM runs r JOIN assignments a ON a.id=r.assignment_id WHERE COALESCE(r.ended_at,?)>=? ORDER BY r.started_at LIMIT 2000', this.co.now(), from)
      .map(r => ({ id: r.id, employee: r.employee_id, assignment: r.assignment_id, title: r.title, kind: r.kind, status: r.status, startedAt: r.started_at, endedAt: r.ended_at }));
  }
  /** The permanent record, newest first. Tool calls are left to the traces, and passing states to the live feed. */
  history(v: Row): Row[] {
    const before = Number(v.before) || Number.MAX_SAFE_INTEGER, who = v.employee ? String(v.employee) : null, what = v.assignment ? String(v.assignment) : null;
    return this.db.all(`SELECT * FROM events WHERE id<? AND type NOT IN ('run.tool','employee.state') AND (? IS NULL OR employee_id=?) AND (? IS NULL OR assignment_id=?) ORDER BY id DESC LIMIT 100`, before, who, who, what, what).map(this.co.viewEvent);
  }
  search(q: unknown): Row[] {
    const like = `%${text(q, 'Search', { max: 200, required: true }).replace(/[\\%_]/g, '\\$&')}%`, out: Row[] = [];
    const add = (kind: string, rows: Row[]) => out.push(...rows.map(r => ({ kind, id: r.id, title: r.title, note: r.note ?? '' })));
    const E = `ESCAPE '\\'`;
    add('employee', this.db.all(`SELECT id,name title,title note FROM employees WHERE state<>'fired' AND (name LIKE ? ${E} OR title LIKE ? ${E}) LIMIT 10`, like, like));
    add('assignment', this.db.all(`SELECT a.id,a.title,a.status note FROM assignments a WHERE a.title LIKE ? ${E} OR a.brief LIKE ? ${E} OR a.result LIKE ? ${E} OR EXISTS (SELECT 1 FROM messages m WHERE m.assignment_id=a.id AND m.body LIKE ? ${E}) ORDER BY a.updated_at DESC LIMIT 20`, like, like, like, like));
    add('page', this.db.all(`SELECT id,title FROM library WHERE title LIKE ? ${E} OR body LIKE ? ${E} LIMIT 10`, like, like));
    add('skill', this.db.all(`SELECT id,name title,when_to note FROM skills WHERE name LIKE ? ${E} OR body LIKE ? ${E} LIMIT 10`, like, like));
    add('goal', this.db.all(`SELECT id,title,status note FROM goals WHERE title LIKE ? ${E} OR detail LIKE ? ${E} LIMIT 10`, like, like));
    add('file', this.db.all(`SELECT MAX(id) id,name title,'version '||MAX(version) note FROM files WHERE name LIKE ? ${E} OR body LIKE ? ${E} GROUP BY root_id,name LIMIT 10`, like, like));
    return out;
  }

  /** The company's setup as one file: people, training and plans, but no work history and no keys. */
  export(): Row {
    const deps = new Map(this.co.departments().map(d => [d.id, d.name])), s = this.co.settings();
    return { company: 1, connections: this.co.connections.list().map(c => ({ id: c.id, name: c.name, kind: c.kind, url: c.url, agent: c.agent })), name: s.name, mission: s.mission, handbook: s.handbook, deny: s.deny, prices: s.prices,
      departments: this.co.departments().map(d => ({ name: d.name, building: d.building, monthlyTokens: d.monthlyTokens })),
      skills: this.co.knowledge.skills(), library: this.co.knowledge.library().map(b => ({ title: b.title, body: b.body })),
      employees: this.co.employees().map(e => ({ id: e.id, ...this.co.settingsOf(e), department: deps.get(e.department_id), appearance: JSON.parse(e.appearance), lessons: this.co.knowledge.lessons(e.id).map(l => l.body).reverse() })),
      goals: this.co.planning.goals().map(g => ({ id: g.id, parent: g.parent, title: g.title, detail: g.detail, target: g.target, lead: g.lead, due: g.due, status: g.status })),
      routines: this.co.planning.routines().map(r => ({ id: r.id, to: r.to, title: r.title, brief: r.brief, doneWhen: r.doneWhen, goal: r.goal, maxTokens: r.maxTokens, trigger: r.trigger, days: r.days, time: r.time, afterRoutine: r.afterRoutine, enabled: r.enabled })) };
  }
  /** Adds an exported company to this one. All of it goes in, or none. */
  import(v: Row): Row {
    if (v?.company !== 1) throw new Refused('That is not a company file.');
    const rows = (k: string): Row[] => { if (v[k] === undefined) return []; if (!Array.isArray(v[k]) || v[k].some((x: unknown) => !x || typeof x !== 'object')) throw new Refused(`The ${k} in that file are damaged.`); return v[k]; };
    return this.co.change(() => {
      const ids = new Map<string, string>(), was = (x: unknown) => (typeof x === 'string' && ids.get(x)) || null;
      const dept = (name: string) => this.co.departments().find(d => d.name.toLowerCase() === String(name).toLowerCase()) ?? this.co.addDepartment({ name });
      for (const d of rows('departments')) this.co.editDepartment(dept(d.name).id, d);
      for (const s of rows('skills')) ids.set(s.id, (this.co.knowledge.skills().find(x => x.name === s.name) ?? this.co.knowledge.saveSkill(null, { name: s.name, when: s.when, body: s.body })).id);
      for (const b of rows('library')) if (!this.co.knowledge.library().some(x => x.title === b.title)) this.co.knowledge.shelve(null, b);
      for (const c of rows('connections')) ids.set(c.id, (this.co.connections.list().find(x => x.name.toLowerCase() === String(c.name).toLowerCase()) ?? this.co.connections.save(null, { name: c.name, kind: c.kind, url: c.url, agent: c.agent })).id);   // keys are never in the file
      for (const e of rows('employees')) {
        const { id: old, lessons, reportsTo: _, checkedBy: __, ...rest } = e, n = this.co.hire({ ...rest, connection: was(e.connection), department: dept(e.department).id, skills: (e.skills ?? []).map(was).filter(Boolean) });
        ids.set(old, n.id); for (const l of lessons ?? []) this.co.knowledge.teach(n.id, l, 'owner');
      }
      for (const e of rows('employees')) this.co.editEmployee(was(e.id)!, { reportsTo: was(e.reportsTo), checkedBy: was(e.checkedBy) });
      for (const g of rows('goals')) ids.set(g.id, this.co.planning.saveGoal(null, { ...g, parent: null, lead: was(g.lead) }).id);
      for (const g of rows('goals')) if (was(g.parent)) this.co.planning.saveGoal(was(g.id), { parent: was(g.parent) });
      const left = rows('routines');
      while (left.length) {
        const i = left.findIndex(r => !r.afterRoutine || ids.has(r.afterRoutine)); if (i < 0) throw new Refused('The automations in that file are damaged.');
        const [r] = left.splice(i, 1); ids.set(r.id, this.co.planning.saveRoutine(null, { ...r, to: was(r.to), goal: was(r.goal), afterRoutine: was(r.afterRoutine) }).id);
      }
      return { employees: rows('employees').length };
    });
  }
}
