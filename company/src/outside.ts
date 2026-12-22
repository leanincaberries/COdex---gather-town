// Agents that live in other systems. Each kind of connection is one small adapter that
// sends work out as text and brings a report back; Switchboard picks the right one for
// each employee, so the rest of the company treats everyone alike.
// Uses nothing but fetch. The formats were checked against LangGraph's server 0.20,
// and the A2A project's own servers for versions 0.3 and 1.0 of that standard.
import { type Models, Unavailable, type Agent, type Connection, type ConnectionReport, type Prompt, type RunRequest, type RunSignal, type RunState, type Runtime } from './runtime.ts';

/** What an adapter remembers between turns and across restarts. */
export type Memory = { get(key: string): any; set(key: string, value: unknown): void };
export type OutsideOptions = { memory: Memory; pollMs?: number; timeoutMs?: number };
type Kind = {
  test(c: Connection): Promise<ConnectionReport>;
  start(c: Connection, key: string, req: RunRequest): Promise<void>;
  state(c: Connection, key: string): Promise<RunState>;
  /** True if the other side confirmed it was told to stop. */
  stop(c: Connection, key: string): Promise<boolean>;
};

const blank = (more: Partial<RunState> = {}): RunState => ({ status: 'running', output: '', error: '', inputTokens: 0, outputTokens: 0, model: '', prompts: [], undelivered: '', ...more });
const said = (e: unknown) => e instanceof Error ? e.message : String(e);
const short = (s: unknown, n = 300) => { const t = typeof s === 'string' ? s : JSON.stringify(s) ?? ''; return t.length > n ? t.slice(0, n - 1) + '…' : t; };

class Web {
  private timeoutMs: number;
  constructor(timeoutMs: number) { this.timeoutMs = timeoutMs; }
  /** `long` calls wait for the agent to finish its work, so they have no short timeout. */
  async json(c: Connection, url: string, { method = 'GET', body, headers = {}, long = false }: { method?: string; body?: unknown; headers?: Record<string, string>; long?: boolean } = {}): Promise<any> {
    let r: Response, raw: string;
    try {
      r = await fetch(url, { method, redirect: 'error', signal: AbortSignal.timeout(long ? 3600_000 : this.timeoutMs),
        headers: { accept: 'application/json', ...body !== undefined && { 'content-type': 'application/json' }, ...c.key && (c.kind === 'langgraph' ? { 'x-api-key': c.key } : { authorization: `Bearer ${c.key}` }), ...headers },
        ...body !== undefined && { body: JSON.stringify(body) } });
      raw = await r.text();
    } catch (e: any) { throw new Unavailable(`Can't reach ${c.name} at ${new URL(url).origin}${e?.name === 'TimeoutError' ? '. It took too long to answer' : ''}.`); }
    let v: any; try { v = JSON.parse(raw); } catch {}
    if (r.ok) { if (v === undefined && raw.trim()) throw new Error(`${c.name} answered with something that isn't data. Check the address.`); return v ?? {}; }
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error(`${c.name} refused the key.`), { status: r.status });
    const why = short(v?.error?.message ?? v?.detail ?? v?.message ?? v?.error ?? (raw || r.statusText));
    if ([429, 502, 503, 504].includes(r.status)) throw new Unavailable(`${c.name} is busy: ${why}`, r.status === 429);
    throw Object.assign(new Error(`${c.name} said: ${why}`), { status: r.status });
  }
}

/** Standing instructions are sent at the start, and again only when they have changed. */
function words(memory: Memory, req: RunRequest): string {
  const same = memory.get(`told:${req.session}`) === req.instructions;
  return same ? req.input : `${req.instructions}\n\n---\n\n${req.input}`;
}
const told = (memory: Memory, req: RunRequest) => memory.set(`told:${req.session}`, req.instructions);

// ---------- A2A: the open standard that CrewAI, Microsoft Agent Framework, Google ADK and others speak ----------
type Card = { endpoint: string; version: '1.0' | '0.3'; rest: boolean; name: string; about: string };
class A2A implements Kind {
  private web: Web; private memory: Memory; private cards = new Map<string, Card>(); private going = new Set<string>();
  constructor(web: Web, memory: Memory) { this.web = web; this.memory = memory; }

  /** Many of these agents forget everything between tasks (CrewAI's and Microsoft's do), so later turns carry what was said before. */
  private words(req: RunRequest, past: [string, string][]): string {
    const all = past.map(([asked, answer]) => `We wrote:\n${asked}\n\nYou reported:\n${answer}`), size = () => all.reduce((n, t) => n + t.length, 0);
    while (all.length > 2 && size() > 60_000) all.splice(1, 1);   // the first holds the assignment itself, the last where things stand
    return [req.instructions, all.length && `Earlier on this job:\n\n${all.join('\n\n')}`, all.length ? `Now:\n${req.input}` : req.input].filter(Boolean).join('\n\n---\n\n');
  }
  private async card(c: Connection, fresh = false): Promise<Card> {
    const id = `${c.id}\n${c.url}`; if (!fresh && this.cards.has(id)) return this.cards.get(id)!;
    const base = c.url.replace(/\/$/, ''), places = /\.json$/.test(new URL(base).pathname) ? [base] : [`${base}/.well-known/agent-card.json`, `${base}/.well-known/agent.json`];
    let v: any;
    for (const p of places) try { v = await this.web.json(c, p); break; } catch (e: any) { if (e.status !== 404) throw e; }
    if (!v || typeof v !== 'object' || !v.name) throw new Error(`No agent card was found at ${base}. Give the address the agent's own setup shows, without anything after it.`);
    const offers: { url: string; binding: string; version: string }[] = Array.isArray(v.supportedInterfaces)
      ? v.supportedInterfaces.map((i: any) => ({ url: String(i.url), binding: String(i.protocolBinding).toUpperCase(), version: String(i.protocolVersion ?? '1.0') }))
      : [{ url: String(v.url ?? base), binding: String(v.preferredTransport ?? 'JSONRPC').toUpperCase(), version: String(v.protocolVersion ?? '0.3') }, ...(v.additionalInterfaces ?? []).map((i: any) => ({ url: String(i.url), binding: String(i.transport).toUpperCase(), version: String(v.protocolVersion ?? '0.3') }))];
    const usable = offers.filter(o => o.binding === 'JSONRPC' || o.binding === 'HTTP+JSON' && o.version.startsWith('1.'));
    const pick = usable.find(o => o.version.startsWith('1.')) ?? usable[0];
    if (!pick) throw new Error(`${v.name} only offers connections this office can't use (${offers.map(o => o.binding).join(', ') || 'none'}).`);
    const card: Card = { endpoint: this.home(c, pick.url), version: pick.version.startsWith('1.') ? '1.0' : '0.3', rest: pick.binding === 'HTTP+JSON', name: String(v.name), about: String(v.description ?? '') };
    this.cards.set(id, card); return card;
  }
  /** Cards often name the address the agent has inside its own machine. A key never follows a card to another host. */
  private home(c: Connection, there: string): string {
    const mine = new URL(c.url), u = new URL(there, mine);
    if (u.origin === mine.origin) return u.href;
    if (['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '[::]'].includes(u.hostname)) return new URL(u.pathname + u.search, mine).href;
    if (c.key) throw new Error(`This agent's card sends work to ${u.host}, not ${mine.host}. To keep your key safe it wasn't sent there. Use the agent's address at ${u.host} if you trust it.`);
    return u.href;
  }
  private async call(c: Connection, method: 'send' | 'get' | 'cancel', params: any, long = false): Promise<any> {
    const card = await this.card(c), one = card.version === '1.0', headers: Record<string, string> = one ? { 'a2a-version': '1.0' } : {};
    if (card.rest) {
      const at = card.endpoint.replace(/\/$/, '');
      if (method === 'send') return this.web.json(c, `${at}/message:send`, { method: 'POST', body: params, headers, long });
      return this.web.json(c, `${at}/tasks/${encodeURIComponent(params.id)}${method === 'cancel' ? ':cancel' : ''}`, { ...method === 'cancel' && { method: 'POST', body: {} }, headers });
    }
    const name = one ? { send: 'SendMessage', get: 'GetTask', cancel: 'CancelTask' }[method] : { send: 'message/send', get: 'tasks/get', cancel: 'tasks/cancel' }[method];
    const v = await this.web.json(c, card.endpoint, { method: 'POST', body: { jsonrpc: '2.0', id: crypto.randomUUID(), method: name, params }, headers, long });
    if (v.error) throw Object.assign(new Error(`${c.name} said: ${short(v.error.message ?? v.error)}`), { code: v.error.code });
    return v.result;
  }
  async test(c: Connection): Promise<ConnectionReport> { const k = await this.card(c, true); return { name: k.name, about: k.about, agents: [] }; }

  async start(c: Connection, key: string, req: RunRequest) {
    const card = await this.card(c, true), one = card.version === '1.0', before = this.memory.get(`a2a:${req.session}`) ?? {};
    const answering = before.asked && req.reply;           // it stopped to ask something, and this is the answer
    const message = { messageId: key, role: one ? 'ROLE_USER' : 'user', parts: [{ ...!one && { kind: 'text' }, text: answering ? req.reply : this.words(req, before.past ?? []) }], ...!one && { kind: 'message' }, ...before.context && { contextId: before.context }, ...answering && { taskId: before.task } };
    this.memory.set(key, { session: req.session, input: req.input }); this.going.add(key);
    // Some agents answer at once and some only when finished, so nobody waits here for the reply.
    void this.call(c, 'send', { message, configuration: { acceptedOutputModes: ['text/plain'], ...one ? { returnImmediately: true } : { blocking: false } } }, true)
      .then(v => { this.keep(key, v); }).catch(e => this.memory.set(key, { ...this.memory.get(key), done: blank({ status: 'failed', error: said(e) }) }))
      .finally(() => this.going.delete(key));
  }
  /** Save what came back: a task to follow, or the finished answer. */
  private keep(key: string, v: any): RunState {
    const was = this.memory.get(key) ?? {}, before = this.memory.get(`a2a:${was.session}`) ?? {}, r = v?.task ?? v?.message ?? v ?? {};
    const parts = (ps: any): string => (Array.isArray(ps) ? ps : []).map(p => typeof p?.text === 'string' ? p.text : p?.data !== undefined ? JSON.stringify(p.data) : `[It also sent a file${p?.filename || p?.file?.name ? `, ${p.filename || p.file.name}` : ''}, which was not copied here.]`).join('\n');
    const session = (s: RunState, more = {}) => this.memory.set(`a2a:${was.session}`, { context: r.contextId ?? before.context, past: s.status === 'completed' ? [...before.past ?? [], [was.input, [s.output, s.asks].filter(Boolean).join('\n\n')]] : before.past, ...more });
    if (r.status === undefined) {                          // a plain message is the whole answer
      const done = blank({ status: 'completed', output: parts(r.parts) });
      this.memory.set(key, { ...was, done }); session(done); return done;
    }
    const st = String(r.status?.state ?? '').toLowerCase().replace(/^task_state_/, '').replaceAll('_', '-'), note = parts(r.status?.message?.parts), work = (Array.isArray(r.artifacts) ? r.artifacts : []).map((a: any) => parts(a.parts)).filter(Boolean).join('\n\n');
    const last = () => parts((Array.isArray(r.history) ? r.history : []).filter((m: any) => /agent/i.test(m.role)).at(-1)?.parts);
    const now = { ...was, task: r.id, context: r.contextId }, end = (s: RunState, asked = false) => { this.memory.set(key, { ...now, done: s }); session(s, asked ? { asked, task: r.id } : {}); return s; };
    if (st === 'completed') return end(blank({ status: 'completed', output: work || note || last() }));
    if (st === 'input-required') return end(blank({ status: 'completed', output: work, asks: note || last() || 'It needs more information but did not say what.' }), true);
    if (st === 'auth-required') return end(blank({ status: 'failed', error: `It needs you to sign in on its side first.${note ? ` ${note}` : ''}` }));
    if (st === 'failed' || st === 'rejected') return end(blank({ status: 'failed', error: note || (st === 'rejected' ? 'It turned the work down.' : 'It failed without saying why.') }));
    if (st === 'canceled' || st === 'cancelled') return end(blank({ status: 'cancelled', error: note }));
    this.memory.set(key, now); return blank();
  }
  async state(c: Connection, key: string): Promise<RunState> {
    const m = this.memory.get(key); if (!m) return blank({ status: 'lost' });
    if (m.done) return m.done;
    if (!m.task) return blank({ status: this.going.has(key) ? 'running' : 'lost' });   // we restarted before it said which task this is
    try { return this.keep(key, await this.call(c, 'get', { id: m.task, historyLength: 10 })); }
    catch (e: any) { if (e.code === -32001 || e.status === 404) return blank({ status: 'lost' }); throw e; }
  }
  async stop(c: Connection, key: string) { const m = this.memory.get(key); if (!m?.task) return false; await this.call(c, 'cancel', { id: m.task }); return true; }
}

// ---------- LangGraph: its own server, which unlike A2A there can also be stopped ----------
class LangGraph implements Kind {
  private web: Web; private memory: Memory;
  constructor(web: Web, memory: Memory) { this.web = web; this.memory = memory; }
  private at(c: Connection, path: string) { return c.url.replace(/\/$/, '') + path; }
  async test(c: Connection): Promise<ConnectionReport> {
    const list = await this.web.json(c, this.at(c, '/assistants/search'), { method: 'POST', body: { limit: 100 } });
    if (!Array.isArray(list)) throw new Error(`${c.name} doesn't look like a LangGraph server.`);
    const agents = [...new Set(list.map((a: any) => String(a.graph_id)))], hit = list.find((a: any) => [a.assistant_id, a.graph_id].includes(c.agent));
    if (!hit) throw Object.assign(new Error(`${c.agent ? `There is no agent called "${c.agent}" there` : 'Say which agent to use'}. It has: ${agents.join(', ') || 'none'}.`), { agents });
    return { name: String(hit.name || hit.graph_id), about: String(hit.description ?? ''), agents };
  }
  async start(c: Connection, key: string, req: RunRequest) {
    // The conversation id comes from the assignment, so asking twice finds the same one.
    const thread = await uuid(req.session); let run = '';
    await this.web.json(c, this.at(c, '/threads'), { method: 'POST', body: { thread_id: thread, if_exists: 'do_nothing' } });
    const old = await this.web.json(c, this.at(c, `/threads/${thread}/runs?limit=20`));
    run = (Array.isArray(old) ? old : []).find((r: any) => r.metadata?.company_run === key)?.run_id ?? '';
    if (!run) {
      const asked = this.memory.get(`lg:${thread}`)?.asked && req.reply;
      const r = await this.web.json(c, this.at(c, `/threads/${thread}/runs`), { method: 'POST', body: { assistant_id: c.agent, metadata: { company_run: key }, multitask_strategy: 'reject', ...asked ? { command: { resume: req.reply } } : { input: { messages: [{ role: 'user', content: words(this.memory, req) }] } } } });
      if (!r.run_id) throw new Error(`${c.name} did not start the work.`);
      run = r.run_id;
    }
    told(this.memory, req); this.memory.set(`lg:${thread}`, {}); this.memory.set(key, { thread, run });
  }
  async state(c: Connection, key: string): Promise<RunState> {
    const m = this.memory.get(key); if (!m) return blank({ status: 'lost' });
    if (m.done) return m.done;
    let r: any; try { r = await this.web.json(c, this.at(c, `/threads/${m.thread}/runs/${m.run}`)); } catch (e: any) { if (e.status === 404) return blank({ status: 'lost' }); throw e; }
    if (['pending', 'running'].includes(r.status)) return blank();
    const end = (s: RunState) => { this.memory.set(key, { ...m, done: s }); return s; };
    if (r.status === 'interrupted') return end(blank({ status: 'cancelled' }));
    if (r.status !== 'success') { const t = await this.web.json(c, this.at(c, `/threads/${m.thread}`)); return end(blank({ status: 'failed', error: r.status === 'timeout' ? 'It ran out of time.' : short(t.error?.message ?? t.error ?? 'It failed without saying why.', 2000) })); }
    const s = await this.web.json(c, this.at(c, `/threads/${m.thread}/state`)), all: any[] = Array.isArray(s.values?.messages) ? s.values.messages : [];
    const fresh = all.slice(all.findLastIndex(x => x.type === 'human' || x.role === 'user') + 1), ours = fresh.filter(x => x.type === 'ai' || x.role === 'assistant');
    const text = (x: any): string => typeof x?.content === 'string' ? x.content : (Array.isArray(x?.content) ? x.content : []).map((p: any) => p?.text ?? '').join('');
    const sum = (k: string) => ours.reduce((n, x) => n + (Number(x.usage_metadata?.[k]) || 0), 0), spent = { inputTokens: sum('input_tokens'), outputTokens: sum('output_tokens'), model: String(ours.at(-1)?.response_metadata?.model_name ?? '') };
    const asks = (s.tasks ?? []).flatMap((t: any) => t.interrupts ?? []).map((i: any) => typeof i.value === 'string' ? i.value : JSON.stringify(i.value, null, 2)).join('\n\n');
    if (asks) { this.memory.set(`lg:${m.thread}`, { asked: true }); return end(blank({ status: 'completed', asks, ...spent })); }
    return end(blank({ status: 'completed', output: text(ours.at(-1)) || (all.length ? '' : JSON.stringify(s.values ?? {})), ...spent }));
  }
  async stop(c: Connection, key: string) { const m = this.memory.get(key); if (!m) return false; await this.web.json(c, this.at(c, `/threads/${m.thread}/runs/${m.run}/cancel?wait=false`), { method: 'POST' }); return true; }
}

// ---------- Chat: any service with an OpenAI-style address. A model that answers, with no tools of its own ----------
class Chat implements Kind {
  private web: Web; private memory: Memory; private going = new Set<string>();
  constructor(web: Web, memory: Memory) { this.web = web; this.memory = memory; }
  private at(c: Connection, path: string) { return c.url.replace(/\/(chat\/completions)?$/, '') + path; }
  async test(c: Connection): Promise<ConnectionReport> {
    const v = await this.web.json(c, this.at(c, '/models')), agents: string[] = (Array.isArray(v.data) ? v.data : []).map((m: any) => String(m.id));
    if (!Array.isArray(v.data)) throw new Error(`${c.name} didn't list any models. The address usually ends in /v1.`);
    if (!c.agent || !agents.includes(c.agent)) throw Object.assign(new Error(`${c.agent ? `There is no model called "${c.agent}" there` : 'Say which model to use'}. It has: ${short(agents.join(', ')) || 'none'}.`), { agents });
    return { name: c.agent, about: '', agents };
  }
  async start(c: Connection, key: string, req: RunRequest) {
    const past: any[] = this.memory.get(`chat:${req.session}`) ?? [], mine = { role: 'user', content: req.input };
    await this.web.json(c, this.at(c, '/models'));         // if it is away, wait for it instead of failing the work
    this.memory.set(key, {}); this.going.add(key);
    void this.web.json(c, this.at(c, '/chat/completions'), { method: 'POST', long: true, body: { model: req.model || c.agent, messages: [{ role: 'system', content: req.instructions }, ...past, mine], ...req.effort && { reasoning_effort: req.effort } } })
      .then(v => {
        const output = v.choices?.[0]?.message?.content; if (typeof output !== 'string') throw new Error(`${c.name} sent back no answer.`);
        this.memory.set(`chat:${req.session}`, [...past, mine, { role: 'assistant', content: output }]);
        const cut = v.choices[0].finish_reason === 'length' ? '\n\n[It ran out of room here, so this may be cut short.]' : '';
        return blank({ status: 'completed', output: output + cut, inputTokens: Number(v.usage?.prompt_tokens) || 0, outputTokens: Number(v.usage?.completion_tokens) || 0, model: String(v.model ?? req.model ?? c.agent) });
      }).catch(e => blank({ status: 'failed', error: said(e) }))
      .then(done => { this.memory.set(key, { done }); this.going.delete(key); });
  }
  async state(_: Connection, key: string) { return this.memory.get(key)?.done ?? blank({ status: this.going.has(key) ? 'running' : 'lost' }); }
  async stop() { return false; }
}

/** The same words always give the same id. */
async function uuid(s: string): Promise<string> {
  const b = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 16); b[6] = b[6] & 15 | 80; b[8] = b[8] & 63 | 128;
  const h = b.map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** One runtime for everyone: people on a connection go out through it, the rest run on Hermes. */
export class Switchboard implements Runtime {
  private inside: Runtime; private kinds: Record<Connection['kind'], Kind>; private memory: Memory; private pollMs: number;
  constructor(inside: Runtime, o: OutsideOptions) {
    const web = new Web(o.timeoutMs ?? 30_000);
    this.inside = inside; this.memory = o.memory; this.pollMs = o.pollMs ?? 1500;
    this.kinds = { a2a: new A2A(web, o.memory), langgraph: new LangGraph(web, o.memory), chat: new Chat(web, o.memory) };
  }
  test(c: Connection) { return this.kinds[c.kind].test(c); }
  async rejoin(a: Agent) { if (!a.connection) await this.inside.rejoin?.(a); }
  async heldSkills(a: Agent) { return a.connection ? [] : await this.inside.heldSkills?.(a) ?? []; }
  async settleSkill(a: Agent, id: string, yes: boolean) { if (!a.connection) await this.inside.settleSkill?.(a, id, yes); }
  async setup(a: Agent) { if (a.connection) await this.test(a.connection); else await this.inside.setup(a); }
  async start(a: Agent, key: string, req: RunRequest) {
    const c = a.connection; if (!c) return this.inside.start(a, key, req);
    if (!this.memory.get(key)) await this.kinds[c.kind].start(c, key, req);   // never sent twice, even if we crashed before noting it
    return key;
  }
  async state(a: Agent, id: string): Promise<RunState> {
    const c = a.connection; if (!c) return this.inside.state(a, id);
    const let_go = this.memory.get(`stop:${id}`); if (let_go) return blank({ status: 'cancelled', error: let_go.told ? '' : `${c.name} could not be told to stop. It may still be working, but whatever it sends will be ignored.` });
    return this.kinds[c.kind].state(c, id);
  }
  async *watch(a: Agent, id: string, signal: AbortSignal): AsyncGenerator<RunSignal> {
    if (!a.connection) { yield* this.inside.watch(a, id, signal); return; }
    await new Promise<void>((ok, no) => { const t = setTimeout(ok, this.pollMs); signal.addEventListener('abort', () => { clearTimeout(t); no(signal.reason); }, { once: true }); });
  }
  /** Ours always stops. Whether theirs does depends on the agent, and the run says so. */
  async stop(a: Agent, id: string) {
    const c = a.connection; if (!c) return this.inside.stop(a, id);
    const told = await this.kinds[c.kind].stop(c, id).catch(() => false);
    this.memory.set(`stop:${id}`, { told });
  }
  async steer(a: Agent, id: string, text: string) { return a.connection ? false : this.inside.steer(a, id, text); }   // it gets the note on its next turn
  /** Only a chat service lets us choose; agents elsewhere bring their own model. */
  async models(a: Agent, refresh = false): Promise<Models> {
    const c = a.connection; if (!c) return await this.inside.models?.(a, refresh) ?? { model: '', systems: [] };
    if (c.kind !== 'chat') return { model: '', systems: [] };
    const ids = await this.kinds.chat.test(c).then(v => v.agents, e => { if (e.agents) return e.agents as string[]; throw e; });
    return { model: c.agent, systems: [{ id: '', name: c.name, usual: true, aliases: [], models: ids.map(id => ({ id })) }] };
  }
  async decide(a: Agent, id: string, p: Prompt, choice: 'once' | 'session' | 'deny') { if (!a.connection) await this.inside.decide(a, id, p, choice); }
}
