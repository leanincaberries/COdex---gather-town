// Turns queued work into runs and follows each run to its end. All lasting state is
// in the database, so a restart picks every run up where it was.
import type { Company } from './company.ts';
import type { Row } from './db.ts';
import { guardOf } from './safeguards.ts';
import { Unavailable, type Agent, type HeldSkill, type Runtime, type RunRequest, type RunState } from './runtime.ts';

export const agentOf = (co: Company, e: Row): Agent => ({ id: e.id, profile: e.profile, apiKey: e.api_key, toolToken: e.tool_token, title: e.title, tools: JSON.parse(e.tools), joined: !!e.joined, connection: e.connection_id ? co.connections.full(e.connection_id) : null, guard: guardOf(co.settings()) });
const message = (e: unknown) => e instanceof Error ? e.message : String(e);

export class Dispatcher {
  private company: Company; private runtime: Runtime; private opts: { tickMs: number; retryMs: number; stopMs: number };
  private following = new Map<string, AbortController>();
  private settingUp = new Set<string>();
  private rejoining = new Map<string, boolean>();         // who needs their company tools back -> whether that is all they need
  private noted = 0;                                      // when it was last noted that the company is open
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;
  private down = new Map<string, string>();              // connection, or '' for Hermes -> why it can't be reached
  constructor(company: Company, runtime: Runtime, opts: Partial<Dispatcher['opts']> = {}) {
    this.company = company; this.runtime = runtime; this.opts = { tickMs: 1000, retryMs: 2000, stopMs: 120_000, ...opts }; company.standing.away = this.down;
  }
  /** Why Hermes can't be reached, or '' when it can. */
  get problem() { return this.down.get('') ?? ''; }
  problemWith(connection: string) { return this.down.get(connection) ?? ''; }
  start() {
    const away = this.company.open(), lost = away > 120_000 && this.runtime.rejoin;   // Hermes drops the company's tools after 3 to 4 minutes
    for (const e of this.company.employees()) {
      if (lost && e.joined && !e.connection_id) { this.rejoining.set(e.id, e.setup === 'ready'); this.company.setSetup(e.id, 'pending'); }
      else if (e.setup === 'connecting') this.company.retrySetup(e.id);
    }
    this.company.listening();                              // nobody was here to hear them
    for (const r of this.company.liveRuns()) this.follow(r.id);
    this.company.bus.on('event', this.poke);
    this.timer = setInterval(this.poke, this.opts.tickMs); this.poke();
  }
  async close() {
    this.stopped = true; clearInterval(this.timer); this.company.bus.off('event', this.poke);
    for (const c of this.following.values()) c.abort();
    while (this.following.size || this.settingUp.size) await new Promise(r => setTimeout(r, 5));
  }
  private queued = false;
  private stepped = 0;                                    // when step() last ran
  private poke = () => {
    if (this.queued || this.stopped) return;
    this.queued = true;
    setImmediate(() => { this.queued = false; if (!this.stopped) this.step(); });
  };
  private step() {
    const now = this.company.now(), gap = this.stepped ? now - this.stepped : 0; if (gap > 60_000 + this.opts.tickMs) this.company.slept(gap);
    this.stepped = now; if (now - this.noted > 60_000) { this.noted = now; this.company.open(); }
    this.company.stopSilent(new Set(this.down.keys())); this.company.tick(); this.look();
    for (const e of this.company.employees()) if (e.setup === 'pending' && !this.settingUp.has(e.id)) void this.setUp(e);
    const atOnce = this.company.settings().maxWorking;
    const down = new Set(this.down.keys()), held = this.company.standing.held;   // one system being away doesn't stop work in the others
    const full = this.company.liveRuns().filter(r => held.has(r.id)).map(r => r.connection_id ?? '');   // no use sending a full one more
    for (let r; (r = this.company.claim(atOnce, new Set([...down, ...full])));) this.follow(r.id);
    const live = new Set(this.company.liveRuns().map(r => r.connection_id ?? ''));
    for (const k of down) if (!live.has(k)) this.down.delete(k);   // nothing left to notice a recovery: try the next claim
    this.company.standing.update();
  }
  /** Skills agents wrote for themselves, waiting for the owner. Hermes may write one a while after a turn ends, so it is looked at now and then. */
  held: (HeldSkill & { employee: string })[] = [];
  private looked = 0; private looking = false;
  private look() { if (Date.now() - this.looked > 20_000) void this.lookNow().catch(e => console.error('Held skills:', e)); }
  async lookNow() {
    if (this.looking || !this.runtime.heldSkills) return;
    this.looking = true; this.looked = Date.now();
    try {
      const found: typeof this.held = [];
      for (const e of this.company.employees()) if (!e.connection_id) for (const s of await this.runtime.heldSkills(agentOf(this.company, e))) found.push({ ...s, employee: e.id });
      const old = new Set(this.held.map(s => s.employee + s.id)), same = found.length === old.size && found.every(s => old.has(s.employee + s.id)); this.held = found;
      if (!same && !this.stopped) this.company.change(() => { for (const s of found) if (!old.has(s.employee + s.id)) this.company.emit('skill.held', s.employee, null, { skill: s.id, name: s.name }); if (found.length < old.size) this.company.emit('skill.settled', null, null); });
    } finally { this.looking = false; }
  }
  private async setUp(e: Row) {
    this.settingUp.add(e.id);
    try {
      this.company.setSetup(e.id, 'connecting');
      const sent = this.company.employee(e.id); const agent = agentOf(this.company, sent), only = this.rejoining.get(e.id);
      this.rejoining.delete(e.id); if (!only) await this.runtime.setup(agent); if (only !== undefined) await this.runtime.rejoin!(agent);
      if (this.company.employee(e.id).setup === 'connecting') this.company.setSetup(e.id, 'ready');   // otherwise something changed meanwhile, and it goes round again
    } catch (err) { if (this.company.employee(e.id).setup === 'connecting') this.company.setSetup(e.id, 'error', message(err)); }
    finally { this.settingUp.delete(e.id); }
  }

  private follow(rid: string) {
    if (this.following.has(rid)) return;
    const c = new AbortController(); this.following.set(rid, c);
    void this.drive(rid, c.signal)
      .catch(e => { if (!c.signal.aborted) { console.error(`Run ${rid}:`, e); this.company.settle(rid, { status: 'failed', error: message(e) }); } })
      .finally(() => { this.following.delete(rid); this.poke(); });
  }
  private async drive(rid: string, signal: AbortSignal) {
    const co = this.company, agent = agentOf(co, co.employee(co.run(rid).employee_id)), where = agent.connection?.id ?? '';
    let wait = this.opts.retryMs;
    const patient = async <T>(fn: () => Promise<T>): Promise<T> => {
      for (let lost = false; ;) try { const v = await fn(); this.down.delete(where); co.standing.held.delete(rid); wait = this.opts.retryMs; if (lost) co.listening(rid); return v; }
      catch (e) {
        if (!(e instanceof Unavailable)) throw e;
        lost = true; if (e.full) { co.standing.held.set(rid, e.message); this.down.delete(where); } else { this.down.set(where, e.message); co.standing.held.delete(rid); }
        this.poke();
        await sleep(wait, signal); wait = Math.min(wait * 2, 30_000);
      }
    };
    if (!co.run(rid).remote_id) {
      const req = JSON.parse(co.run(rid).request) as RunRequest;
      // The key makes this safe to repeat if we crashed before saving the answer.
      const remote = await patient(async () => agent.connection && co.run(rid).status === 'stopping' ? '' : await this.runtime.start(agent, rid, req));
      if (!remote) return co.settle(rid, { status: 'cancelled' });   // stopped before the other system could be reached
      co.runStarted(rid, remote);
    }
    const remote = co.run(rid).remote_id as string;
    let told = false, giveUp: NodeJS.Timeout | undefined; const gone = new AbortController(), both = AbortSignal.any([signal, gone.signal]);   // gone: told to stop and never did
    const control = async () => {                          // carry the owner's stop and notes into the run
      const r = co.run(rid);
      if (r.status === 'stopping' && !told) { told = true; await patient(() => this.runtime.stop(agent, remote)); giveUp = setTimeout(() => gone.abort(), this.opts.stopMs); }
      for (const m of co.freshNotes(rid)) if (await patient(() => this.runtime.steer(agent, remote, `Message from the owner: ${m.body}`))) co.markDelivered(m.id, rid); else break;
    };
    const refuse = async () => {                           // Hermes refuses these itself; this covers a list that changed mid-turn
      const deny: string[] = co.settings().deny, practice = co.assignment(co.run(rid).assignment_id).kind === 'tryout';   // nor does a practice run do anything Hermes finds dangerous
      for (const p of co.pending(rid)) if (practice || deny.some(d => bare(p.command).includes(bare(d)))) {
        await patient(() => co.sendAnswer(p.id, 'denied', () => this.runtime.decide(agent, remote, { promptId: p.prompt_id, generation: p.generation, command: p.command, reason: p.reason }, 'deny')))
          .catch(e => { if (e.status !== 409) throw e; });   // it no longer waits, or the owner was first
      }
    };
    let busy: Promise<void> = Promise.resolve();
    const onEvent = (e: Row) => { if (e.assignment === co.run(rid).assignment_id && ['run.stopping', 'message'].includes(e.type)) busy = busy.then(control).catch(() => {}); };
    co.bus.on('event', onEvent);
    try {
      busy = busy.then(control);
      for (;;) {
        const s = await patient(() => this.runtime.state(agent, remote));
        if (s.status !== 'running' && s.status !== 'approval') { co.settle(rid, ending(s, !!co.run(rid).stop_reason)); return; }
        if (agent.connection) co.seen(rid);                 // it sends no live signals, so each answer is the sign of life
        co.syncPrompts(rid, s.prompts); await refuse();
        for await (const x of this.runtime.watch(agent, remote, both)) {
          if (x.type === 'text') { co.seen(rid); co.bus.emit('text', { run: rid, employee: agent.id, assignment: co.run(rid).assignment_id, text: x.text }); }
          else if (x.type === 'tool') co.noteTool(rid, { tool: x.tool, phase: x.phase, preview: x.preview, error: x.error, call: x.call });
          else { const n = await patient(() => this.runtime.state(agent, remote)); if (n.status === 'running' || n.status === 'approval') { co.syncPrompts(rid, n.prompts); await refuse(); } }
        }
        await sleep(Math.min(1000, this.opts.retryMs), both);
      }
    } catch (e) {
      if (signal.aborted || !gone.signal.aborted) throw e;
      co.settle(rid, { status: 'cancelled', error: `${agent.connection?.name ?? 'Hermes'} was told to stop this turn and never confirmed it, so it may still be running there.` });
    } finally { clearTimeout(giveUp); co.bus.off('event', onEvent); await busy.catch(() => {}); }
  }
}
/** A command without the quotes, backslashes and spacing that would hide a forbidden word. A script can still hide one. */
const bare = (s: string) => s.toLowerCase().replace(/['"\\]/g, '').replace(/\s+/g, ' ').trim();
/** A run that was cancelled without us asking died with its host, so its work is tried again. */
const ending = (s: RunState, asked: boolean) => ({ ...s, status: s.status === 'cancelled' && !asked ? 'lost' as const : s.status as 'completed' | 'failed' | 'cancelled' | 'lost' });
const sleep = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => {
  if (signal.aborted) return no(signal.reason);
  const t = setTimeout(() => { signal.removeEventListener('abort', stop); ok(); }, ms), stop = () => { clearTimeout(t); no(signal.reason); };
  signal.addEventListener('abort', stop, { once: true });
});
