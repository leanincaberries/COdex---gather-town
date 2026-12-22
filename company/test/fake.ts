import { Company } from '../src/company.ts';
import { Db } from '../src/db.ts';
import { Dispatcher } from '../src/dispatcher.ts';
import { Unavailable, type Agent, type Prompt, type RunRequest, type RunSignal, type RunState, type Runtime } from '../src/runtime.ts';

type Fake = { agent: Agent; key: string; req: RunRequest; state: RunState; steered: string[]; decided: string[]; bump: () => void };
/** A stand-in for Hermes that a test drives by hand. */
export class FakeRuntime implements Runtime {
  runs = new Map<string, Fake>(); down = false; full = false; refuseSteer = false; badSetup = ''; starts = 0;
  /** Runs before each start answers; return a string to finish the run at once with that report. */
  script: ((r: Fake) => string | void) | undefined;
  private guard() { if (this.down) throw new Unavailable('down'); if (this.full) throw new Unavailable('Too many concurrent runs', true); }
  agents: Agent[] = [];
  async setup(a: Agent) { this.agents.push(a); if (this.badSetup) throw new Error(this.badSetup); }
  async start(agent: Agent, key: string, req: RunRequest) {
    this.guard(); this.starts++;
    const id = 'h-' + key;
    if (!this.runs.has(id)) {
      const run: Fake = { agent, key, req, steered: [], decided: [], bump: () => {}, state: { status: 'running', output: '', error: '', inputTokens: 0, outputTokens: 0, model: '', prompts: [], undelivered: '' } };
      this.runs.set(id, run);
      setImmediate(() => { const out = this.script?.(run); if (typeof out === 'string' && run.state.status === 'running') this.end(id, { output: out }); });
    }
    return id;
  }
  async state(_: Agent, id: string) { this.guard(); return structuredClone(this.runs.get(id)?.state ?? { status: 'lost', output: '', error: '', inputTokens: 0, outputTokens: 0, model: '', prompts: [], undelivered: '' } as RunState); }
  async *watch(_: Agent, id: string, signal: AbortSignal): AsyncGenerator<RunSignal> {
    const r = this.runs.get(id)!;
    while (r.state.status === 'running' || r.state.status === 'approval') {
      await new Promise<void>(ok => { r.bump = ok; setTimeout(ok, 20); });
      if (signal.aborted) throw signal.reason;
      yield { type: 'changed' };
    }
  }
  async stop(_: Agent, id: string) { this.guard(); this.end(id, { status: 'cancelled' }); }
  async steer(_: Agent, id: string, t: string) { if (this.refuseSteer) return false; this.runs.get(id)!.steered.push(t); return true; }
  async decide(_: Agent, id: string, __: Prompt, c: string) { const r = this.runs.get(id)!; r.decided.push(c); r.state.prompts = []; r.state.status = 'running'; r.bump(); }
  end(id: string, s: Partial<RunState> = {}) { const r = this.runs.get(id)!; Object.assign(r.state, { status: 'completed', inputTokens: 6, outputTokens: 4, ...s }); r.bump(); }
  live() { return [...this.runs].filter(([, r]) => ['running', 'approval'].includes(r.state.status)).map(([id, r]) => ({ id, ...r })); }
}
type Truthy<T> = Exclude<T, false | null | undefined | 0 | ''>;
export async function until<T>(fn: () => T, what = 'condition', ms = 3000): Promise<Truthy<T>> {
  for (const end = Date.now() + ms; ;) { const v = fn(); if (v) return v as Truthy<T>; if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`); await new Promise(r => setTimeout(r, 5)); }
}
export function setup(opts = {}) {
  const co = new Company(new Db(':memory:')), rt = new FakeRuntime();
  const make = () => new Dispatcher(co, rt, { tickMs: 20, retryMs: 5, ...opts });
  const dept = co.addDepartment({ name: 'Leadership' }).id;
  const hire = (name: string, reportsTo: string | null = null, more = {}) => co.hire({ trust: 'free', name, department: dept, reportsTo, ...more }).id as string;
  return { co, rt, make, dept, hire };
}
