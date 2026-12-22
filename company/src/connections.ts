// The other systems this company can hire from: where each one is, which agent there to
// use, and what it can and can't do. How to talk to them is in outside.ts.
import type { Company } from './company.ts';
import { OPEN, Refused, id, oneOf, text } from './common.ts';
import type { Row } from './db.ts';
import type { Memory } from './outside.ts';
import type { Connection } from './runtime.ts';

type Info = { label: string; about: string; address: string; agent: string; stop: 'yes' | 'maybe' | 'no'; asks: boolean; tokens: boolean; limits: string[] };
const ALL = ['Nobody can report to them and they can\'t check work, because they have no company tools.', 'A message you send mid-task reaches them on their next turn.', 'Your list of commands to always refuse doesn\'t reach their system.', 'The step limit can\'t count their steps. The time limit does apply, but their system may keep working after it.', 'Files they make stay in their system. Only their written report comes back.'];
export const KINDS: Record<Connection['kind'], Info> = {
  a2a: { label: 'Open standard (A2A)', about: 'For CrewAI, Microsoft Agent Framework, Google ADK and any other agent that publishes an A2A agent card.', address: 'The agent\'s address, such as http://localhost:9999', agent: '', stop: 'maybe', asks: true, tokens: false,
    limits: ['Stopping depends on the agent. If it can\'t be told, its answer is ignored but it may keep working.', 'It doesn\'t report tokens, so token limits and cost don\'t count its work.', ...ALL] },
  langgraph: { label: 'LangGraph', about: 'For agents on a LangGraph server, on this computer or hosted.', address: 'The server\'s address, such as http://localhost:2024', agent: 'Agent (graph) name', stop: 'yes', asks: true, tokens: true, limits: ALL },
  chat: { label: 'OpenAI-style service', about: 'For OpenAI, Grok models, Ollama and other services with an OpenAI-style address. This is a model that writes, with no tools.', address: 'The address up to /v1, such as http://localhost:11434/v1', agent: 'Model', stop: 'no', asks: false, tokens: true,
    limits: ['It can only write. It can\'t browse, run anything or look things up.', 'It can\'t be stopped once it has started an answer. The answer is ignored instead.', ...ALL.slice(0, 2)] },
};

export class Connections {
  private co: Company;
  constructor(co: Company) { this.co = co; }
  private get db() { return this.co.db; }

  private row(cid: unknown): Row { const c = typeof cid === 'string' && this.db.get('SELECT * FROM connections WHERE id=?', cid); if (!c) throw new Refused('No such connection.', 404); return c; }
  /** With its key, for the runtime only. */
  full(cid: string): Connection { const c = this.row(cid); return { id: c.id, name: c.name, kind: c.kind, url: c.url, key: c.key, agent: c.agent }; }
  private people(cid: string) { return this.db.all(`SELECT id FROM employees WHERE connection_id=? AND state<>'fired'`, cid).map(e => e.id as string); }
  private look = (c: Row): Row => ({ id: c.id, name: c.name, kind: c.kind, url: c.url, agent: c.agent, hasKey: !!c.key, people: this.people(c.id), ...(({ label, stop, asks, tokens, limits }) => ({ label, stop, asks, tokens, limits }))(KINDS[c.kind as Connection['kind']]) });
  list(): Row[] { return this.db.all('SELECT * FROM connections ORDER BY name').map(this.look); }
  one(cid: unknown): Row { return this.look(this.row(cid)); }

  /** A key left out stays as it is; an empty one removes it. It is never shown again once saved. */
  save(cid: string | null, v: Row): Row {
    return this.co.change(() => {
      const old = cid ? this.row(cid) : null, n: Row = { key: '', agent: '', ...old, ...v }, nid = cid ?? id('c_');
      const name = text(n.name, 'Name', { max: 60, required: true }), kind = oneOf(n.kind, 'Kind', Object.keys(KINDS) as Connection['kind'][]), agent = text(n.agent, 'Agent', { max: 200 }), key = text(n.key, 'Key', { max: 4000 });
      if (/[^\x21-\x7e]/.test(key)) throw new Refused('That key has spaces or characters a key can\'t have.');
      let url: URL; try { url = new URL(text(n.url, 'Address', { max: 1000, required: true })); } catch (e) { if (e instanceof Refused) throw e; throw new Refused('Give a full web address, starting with http:// or https://.'); }
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Refused('Give a web address starting with http:// or https://, with any key in its own field.');
      if (this.db.get('SELECT 1 FROM connections WHERE name=? AND id<>?', name, nid)) throw new Refused(`There is already a connection called ${name}.`, 409);
      const moved = old && (old.kind !== kind || old.url !== url.href || old.agent !== agent || old.key !== key);
      if (moved && this.db.get('SELECT 1 FROM runs WHERE connection_id=? AND ended_at IS NULL', nid)) throw new Refused('Someone is working through this connection now. Stop them first, or wait until they finish.', 409);
      if (moved && v.key === undefined && old.key && new URL(old.url).origin !== url.origin) throw new Refused('This is a different address, so enter the key for it again.');
      this.db.run('INSERT INTO connections(id,name,kind,url,agent,key,created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,url=excluded.url,agent=excluded.agent,key=excluded.key', nid, name, kind, url.href, agent, key, this.co.now());
      if (moved) for (const e of this.people(nid)) this.co.setSetup(e, 'pending');
      this.co.emit('connection.changed', null, null, { connection: nid });
      return this.one(nid);
    });
  }
  remove(cid: string) {
    this.co.change(() => {
      const c = this.row(cid), n = this.people(cid).length;
      if (n) throw new Refused(`${n === 1 ? 'Someone still works' : `${n} people still work`} through ${c.name}. Move or let them go first.`, 409);
      this.db.run('UPDATE employees SET connection_id=NULL WHERE connection_id=?', cid);   // people who have left
      this.db.run('DELETE FROM connections WHERE id=?', cid);
      this.co.emit('connection.changed', null, null, { connection: cid });
    });
  }

  /** What an outside agent can't do, checked when someone is hired or changed. */
  fits(e: Row) {
    if (!e.connection_id) return;
    const no = (why: string) => { throw new Refused(`${e.name} would work in another system, ${why}`, 409); };
    if (JSON.parse(e.workflow).some((s: Row) => s.ask)) no('which can\'t stop partway for your OK. Turn that off in their steps, or set their trust to "close" so you approve the finished work.');
    if (this.co.reports(e.id).length) no('so they can\'t manage people. Move their reports to someone else first.');
    if (this.db.get(`SELECT 1 FROM employees WHERE checked_by=? AND state<>'fired'`, e.id) || this.db.get(`SELECT 1 FROM assignments WHERE checker_id=? AND status IN ${OPEN}`, e.id)) no('so they can\'t check work. Pick another checker first.');
  }
  /** Where outside.ts keeps its place between turns. */
  memory(): Memory {
    this.db.run('DELETE FROM outside_memory WHERE at<?', this.co.now() - 90 * 864e5);
    return {
      get: key => { const r = this.db.get('SELECT value FROM outside_memory WHERE key=?', key); return r && JSON.parse(r.value); },
      set: (key, value) => { if (!this.db.closed) this.db.run('INSERT INTO outside_memory(key,value,at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,at=excluded.at', key, JSON.stringify(value), this.co.now()); },   // an answer may arrive as we shut down
    };
  }
}
