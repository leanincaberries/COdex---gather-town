// Hermes Agent as the runtime. Each employee is one Hermes profile, with its own
// memory, skills and sessions, reached through the one shared gateway at /p/<profile>.
// Written against Hermes 1.0.6 (runs, stop, steer and approval endpoints).
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { mkdir, readFile, readdir, rmdir, stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { promisify } from 'node:util';
import { TOOL_GROUPS } from './tools.ts';
import { Unavailable, type Agent, type Folder, type HeldSkill, type Models, type Prompt, type RunRequest, type RunSignal, type RunState, type Runtime } from './runtime.ts';

const exec = promisify(execFile);
export type HermesOptions = {
  url?: string; home?: string; bin?: string;
  toolsUrl: string;                                      // where this server's employee tools live
  setupTimeoutMs?: number;
  work?: string;                                         // where every job gets its folder
};

export class Hermes implements Runtime {
  readonly url: string; readonly home: string; readonly bin: string; readonly work: string;
  private toolsUrl: string; private setupTimeoutMs: number;
  private seen = new Map<string, () => void>();          // tool token -> someone waiting for Hermes to connect
  private lastSeq = new Map<string, string>();
  constructor(o: HermesOptions) {
    this.url = (o.url || process.env.HERMES_URL || 'http://127.0.0.1:8642').replace(/\/$/, '');
    this.home = o.home || process.env.HERMES_HOME || join(homedir(), '.hermes');
    this.bin = o.bin || process.env.HERMES_BIN || 'hermes';
    this.work = o.work || process.env.COMPANY_WORK || join(homedir(), 'company-work');
    this.toolsUrl = o.toolsUrl; this.setupTimeoutMs = o.setupTimeoutMs ?? 5 * 60_000;
  }

  private async cli(...args: string[]) {
    try { return (await exec(this.bin, args, { timeout: 120_000, env: { ...process.env, HERMES_HOME: this.home } })).stdout; }
    catch (e: any) {
      if (e.code === 'ENOENT') throw new Error(`The hermes command was not found (looked for "${this.bin}"). Set HERMES_BIN to its full path.`);
      throw new Error(`hermes ${args.slice(0, 4).join(' ')} failed: ${String(e.stderr || e.stdout || e.message).trim().slice(-500)}`);
    }
  }
  /** Called by the tool server when Hermes itself connects with this employee's token. */
  toolsConnected(token: string) { this.lapsed.delete(token); this.seen.get(token)?.(); }
  private lapsed = new Set<string>();                    // lost their company tools and not seen since
  private connects(a: Agent) {
    return new Promise<boolean>(ok => {
      const t = setTimeout(() => ok(false), this.setupTimeoutMs);
      this.seen.set(a.toolToken, () => { clearTimeout(t); ok(true); });
    });
  }
  /** Hermes gives up on a server that is closed for a few minutes, takes its tools away and looks again only after 5 minutes to an hour. A changed address makes it look within a minute. */
  async rejoin(a: Agent) {
    this.lapsed.add(a.toolToken); const connected = this.connects(a);
    try {
      await this.cli('-p', a.profile, 'config', 'set', 'mcp_servers.company.url', `${this.toolsUrl}?opened=${Date.now()}`);
      if (!await connected && await this.answers()) throw new Error(NOT_CONNECTED);   // a Hermes that is off connects by itself when it starts
    } finally { this.seen.delete(a.toolToken); }
  }
  private answers() { return fetch(`${this.url}/health`, { signal: AbortSignal.timeout(5000) }).then(r => r.ok, () => false); }

  async setup(a: Agent) {
    const dir = join(this.home, 'profiles', a.profile), env = join(dir, '.env');
    // A new profile starts with the default agent's model and keys, but none of its chat channels.
    if (!existsSync(join(dir, 'config.yaml'))) await this.cli('profile', 'create', a.profile, '--no-alias', '--description', a.title || 'Company employee');
    const before = existsSync(env) ? readFileSync(env, 'utf8') : '';
    const wanted = { API_SERVER_KEY: a.apiKey, COMPANY_TOOL_TOKEN: a.toolToken };
    const kept = before.split('\n').filter(l => !Object.keys(wanted).some(k => l.startsWith(k + '='))).join('\n').trimEnd();
    writeFileSync(env, `${kept ? kept + '\n' : ''}${Object.entries(wanted).map(([k, v]) => `${k}=${v}\n`).join('')}`, { mode: 0o600 });
    chmodSync(env, 0o600);
    const connected = this.connects(a);
    try {
      for (const [k, v] of [
        ['mcp_servers.company.url', this.toolsUrl],
        ['mcp_servers.company.headers.Authorization', 'Bearer ${COMPANY_TOOL_TOKEN}'],
        ['tools.tool_search.enabled', 'off'],            // show the company tools directly instead of behind a search
        ['approvals.timeout', '86400'],                  // the owner may be away; the default gives up after 5 minutes
        ['approvals.mode', 'smart'],                     // Hermes's own default; an earlier version of the company set "manual"
        ['skills.write_approval', String(a.guard.holdSkills)],
      ]) await this.cli('-p', a.profile, 'config', 'set', k, v);
      await this.forbid(dir, a);
      if (a.joined) await this.cli('-p', a.profile, 'config', 'unset', 'platform_toolsets.api_server').catch(() => {});   // start from its usual list; nothing to undo is fine
      if (a.tools) {
        const off = Object.keys(TOOL_GROUPS).filter(t => !a.tools!.includes(t)), on = a.tools.filter(t => t in TOOL_GROUPS);
        if (off.length) await this.cli('-p', a.profile, 'tools', 'disable', '--platform', 'api_server', ...off);
        if (on.length) await this.cli('-p', a.profile, 'tools', 'enable', '--platform', 'api_server', ...on);
        else await this.cli('-p', a.profile, 'config', 'set', 'platform_toolsets.api_server', '["company"]');   // Hermes reads an empty list as no tools at all, not even the company's
      } else {
        // Hermes's usual tools, except the two that hand out or start work where the company can't see, count or stop it.
        await this.cli('-p', a.profile, 'tools', 'disable', '--platform', 'api_server', 'delegation', 'cronjob');
      }
      if ((!a.joined || this.lapsed.has(a.toolToken)) && !await connected) throw new Error(NOT_CONNECTED);
    } finally { this.seen.delete(a.toolToken); }
  }

  /** Hermes refuses the owner's forbidden commands by itself, so it doesn't matter whether it would have asked about them. Their main Hermes's own list counts too, since a new profile doesn't get it. Rules written in the profile stay. */
  private async forbid(dir: string, a: Agent) {
    const file = join(dir, 'company-deny.json'), list = (s: string) => { try { const v = JSON.parse(s.trim() || '[]') ?? []; return Array.isArray(v) ? v as string[] : null; } catch { return null; } };
    const read = async (profile: string) => {
      const l = list(await this.cli('-p', profile, 'config', 'get', 'approvals.deny', '--json').catch(e => { if (/not set/i.test(e.message)) return '[]'; throw e; }));
      if (!l) throw new Error(`The approvals.deny setting in the Hermes profile ${profile} is not a list. Fix or remove it there, then try again.`); return l;
    };
    const now = await read(a.profile), main = await read('default'), ours = existsSync(file) ? list(readFileSync(file, 'utf8')) ?? [] : [];
    const kept = now.filter(r => !ours.includes(r)), added = [...new Set([...main, ...a.guard.deny])].filter(r => !kept.includes(r)), rules = [...kept, ...added];
    if (JSON.stringify(rules) === JSON.stringify(now)) return;
    writeFileSync(file, JSON.stringify([...new Set([...ours, ...added])]));   // written first, so a rule of ours is never taken for the owner's
    await this.cli('-p', a.profile, 'config', 'set', 'approvals.deny', JSON.stringify(rules));
    writeFileSync(file, JSON.stringify(added));
  }
  async heldSkills(a: Agent): Promise<HeldSkill[]> {
    const dir = join(this.home, 'profiles', a.profile, 'pending', 'skills'), out: HeldSkill[] = [];
    for (const f of await readdir(dir).catch(() => [])) {
      if (!/^[0-9a-f]{8}\.json$/.test(f)) continue;
      try { const r = JSON.parse(await readFile(join(dir, f), 'utf8')), p = r.payload ?? {}; out.push({ id: f.slice(0, 8), name: String(p.name ?? ''), action: String(p.action ?? ''), text: heldText(p), at: Math.round(Number(r.created_at) * 1000) || 0 }); } catch {}   // half written: next time
    }
    return out.sort((x, y) => x.at - y.at);
  }
  /** Answered by Hermes's own command, which no model sees. */
  async settleSkill(a: Agent, id: string, yes: boolean) {
    if (!/^[0-9a-f]{8}$/.test(id)) throw new Error('No such skill.');
    const said = await this.cli('-p', a.profile, 'chat', '-q', `/skills ${yes ? 'approve' : 'reject'} ${id}`);
    if (!(yes ? /Approved 1 / : /Rejected pending /).test(said)) throw new Error(`Hermes did not ${yes ? 'save' : 'drop'} that skill: ${said.replace(/[^\x20-\x7e\n]/g, '').trim().slice(0, 400)}`);
  }

  private async call(a: Agent, path: string, init: RequestInit = {}): Promise<Response> {
    try {
      return await fetch(`${this.url}/p/${a.profile}${path}`, { signal: AbortSignal.timeout(30_000), ...init, headers: { authorization: `Bearer ${a.apiKey}`, 'content-type': 'application/json', ...init.headers as Record<string, string> } });
    } catch (e: any) { if (init.signal?.aborted) throw e; throw new Unavailable(`Can't reach Hermes at ${this.url}. Is its gateway running?`, false, !['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH'].includes(e?.cause?.code)); }
  }
  private async json(r: Response): Promise<any> {
    const body = await r.text(); let v: any = {}; try { v = JSON.parse(body); } catch {}
    if (r.ok) return v;
    const why = v?.error?.message || v?.error || body.slice(0, 300) || r.statusText;
    if ([429, 502, 503, 504].includes(r.status)) throw new Unavailable(`Hermes is busy: ${why}`, r.status === 429);
    if (r.status === 401) throw new Error(`Hermes refused this employee's key. Restart the Hermes gateway so it reloads the profile.`);
    throw Object.assign(new Error(`Hermes said: ${why}`), { status: r.status });
  }
  private post(a: Agent, path: string, body: unknown, headers = {}) { return this.call(a, path, { method: 'POST', body: JSON.stringify(body), headers }); }

  /** Without this every employee works in the owner's home folder, where two of them can overwrite each other's files.
   *  Hermes has one folder setting per profile and no way to name one for a run. A new session starts in the folder set at the time and then
   *  remembers its own, so it is set before each turn. That is safe because nobody has two turns at once. */
  private async place(a: Agent, f: Folder): Promise<string> {
    const get = async (k: string) => { try { return String(JSON.parse(await this.cli('-p', a.profile, 'config', 'get', k, '--json')) ?? ''); } catch (e: any) { if (/not set/i.test(e.message)) return ''; throw e; } };
    let now = this.placed.get(a.profile);
    if (now === undefined) {
      now = await get('terminal.cwd'); const up = relative(this.work, now), ours = !isAbsolute(now) || !up.startsWith('..') && !isAbsolute(up);
      if (!ours || !['', 'local', 'docker'].includes(await get('terminal.backend'))) now = null;   // the owner chose a folder for them, or their commands run on another computer
      this.placed.set(a.profile, now);
    }
    if (now === null) return '';
    const dir = await this.folder(f); if (now !== dir) { await this.cli('-p', a.profile, 'config', 'set', 'terminal.cwd', dir); this.placed.set(a.profile, dir); }
    return dir;
  }
  private placed = new Map<string, string | null>();     // profile -> the folder it is set to, or null to leave it alone
  /** Found again by its id, so renaming the work doesn't lose it. */
  private async folder(f: Folder): Promise<string> {
    await mkdir(this.work, { recursive: true, mode: 0o700 }); const all = await readdir(this.work), old = all.find(n => n.endsWith(`-${f.id}`));
    if (old) return join(this.work, old);
    // Most work leaves no files. rmdir only ever removes an empty folder, and it is made again if the work goes on.
    for (const n of all) if (/-[a-z]_[0-9a-f]{12}$/.test(n)) { const d = join(this.work, n); try { if (Date.now() - (await stat(d)).mtimeMs > 864e5) await rmdir(d); } catch {} }
    const name = f.name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-|-$/g, '') || 'work', dir = join(this.work, `${name}-${f.id}`);
    await mkdir(dir, { recursive: true }); return dir;
  }

  async start(a: Agent, key: string, req: RunRequest) {
    const dir = req.folder ? await this.place(a, req.folder) : '';
    const r = await this.json(await this.post(a, '/v1/runs', {
      input: req.input, instructions: dir ? `${req.instructions}\n\n${where(dir, req.folder!.look)}` : req.instructions, session_id: req.session,
      ...(req.model && { model: req.model }), ...(req.provider && { provider: req.provider }),
      ...(req.effort && { model_options: { reasoning_effort: req.effort } }),
    }, { 'idempotency-key': key }));
    if (typeof r.run_id !== 'string') throw new Error('Hermes did not return a run id.');
    return r.run_id;
  }
  async state(a: Agent, id: string): Promise<RunState> {
    const res = await this.call(a, `/v1/runs/${id}`);
    const base: RunState = { status: 'lost', output: '', error: '', inputTokens: 0, outputTokens: 0, model: '', prompts: [], undelivered: '' };
    if (res.status === 404) return base;
    const v = await this.json(res);
    if (v.status === 'unknown') {
      // Hermes restarted mid-turn and holds the session until someone accepts that the turn is gone.
      await this.post(a, `/v1/runs/${id}/resolve-unknown`, { admission_id: v.admission_id, execution_generation: v.execution_generation });
      return base;
    }
    const known: Record<string, RunState['status']> = { completed: 'completed', failed: 'failed', cancelled: 'cancelled', interrupted: 'lost', waiting_for_approval: 'approval' };
    const status = known[v.status] ?? 'running';
    if (status !== 'running' && status !== 'approval') this.lastSeq.delete(id);
    return {
      status, output: String(v.output ?? ''), error: String(v.error ?? ''), inputTokens: Number(v.usage?.input_tokens) || 0, outputTokens: Number(v.usage?.output_tokens) || 0,
      model: v.runtime?.model || '', ...!v.runtime?.model && known[v.status] && status !== 'approval' && { usual: await this.usual(a) }, undelivered: String(v.pending_steer ?? ''),
      prompts: (v.pending_controls ?? []).filter((p: any) => p.kind === 'approval').map((p: any): Prompt => ({ promptId: String(p.prompt_id), generation: Number(p.execution_generation), command: String(p.command ?? ''), reason: String(p.description ?? '') })),
    };
  }
  /** The list Hermes's own model picker shows: every service it is signed in to, local ones included. */
  async models(a: Agent, refresh = false): Promise<Models> {
    const r = await this.call(a, `/api/model/options?include_unconfigured=false${refresh ? '&refresh=1' : ''}`, { signal: AbortSignal.timeout(refresh ? 90_000 : 30_000) });
    if (r.status === 404) throw new Error('This version of Hermes can\'t list its models. Update Hermes, or type the name.');
    const v = await this.json(r), rows: any[] = Array.isArray(v.providers) ? v.providers : [];
    return { model: String(v.model ?? ''), systems: rows.filter(p => p?.slug && p.authenticated !== false).map(p => {
      const locked = new Set(p.unavailable_models ?? []);
      return { id: String(p.slug), name: String(p.name || p.slug), usual: !!p.is_current, aliases: (p.aliases ?? []).map(String),
        models: (Array.isArray(p.models) ? p.models : []).filter((m: any) => typeof m === 'string' && !locked.has(m)).map((m: string) => { const c = p.pricing?.[m]; return { id: m, ...c && { price: { input: String(c.input ?? ''), output: String(c.output ?? '') } } }; }) };
    }).filter(s => s.models.length) };
  }
  /** The model a profile uses when the work names none, because Hermes often doesn't say which it was. */
  private async usual(a: Agent): Promise<string> {
    try { const v = JSON.parse(await this.cli('-p', a.profile, 'config', 'get', 'model.default', '--json')); return typeof v === 'string' ? v : ''; } catch { return ''; }
  }
  async *watch(a: Agent, id: string, signal: AbortSignal): AsyncGenerator<RunSignal> {
    const quiet = new AbortController(); let timer: NodeJS.Timeout | undefined;
    const alive = () => { clearTimeout(timer); timer = setTimeout(() => quiet.abort(), 60_000); };   // Hermes sends a keepalive every 10 s
    alive();
    try {
      const seq = this.lastSeq.get(id);
      const res = await this.call(a, `/v1/runs/${id}/events`, { signal: AbortSignal.any([signal, quiet.signal]), headers: seq ? { 'last-event-id': seq } : {} });
      if (!res.ok || !res.body) { await res.body?.cancel(); return; }
      let buf = ''; const dec = new TextDecoder();
      for await (const chunk of res.body) {
        alive(); buf += dec.decode(chunk, { stream: true });
        for (let i; (i = buf.indexOf('\n\n')) >= 0; buf = buf.slice(i + 2)) {
          const data = buf.slice(0, i).split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5)).join('\n');
          if (!data) continue;
          let e: any; try { e = JSON.parse(data); } catch { continue; }
          if (e.seq !== undefined) this.lastSeq.set(id, String(e.seq));
          if (e.event === 'message.delta') yield { type: 'text', text: String(e.delta ?? '') };
          else if (e.event === 'tool.started' || e.event === 'tool.completed') yield { type: 'tool', tool: String(e.tool), phase: e.event.slice(5), preview: String(e.preview ?? '').slice(0, 500), error: !!e.error, call: String(e.tool_call_id ?? '') };
          else if (String(e.event).startsWith('approval.')) yield { type: 'changed' };
        }
      }
    } catch (e) { if (signal.aborted) throw signal.reason; }  // otherwise a dropped stream: the caller reads the state
    finally { clearTimeout(timer); }
  }
  async stop(a: Agent, id: string) { const r = await this.post(a, `/v1/runs/${id}/stop`, {}); if (r.status !== 404 && r.status !== 409) await this.json(r); }
  async steer(a: Agent, id: string, input: string) {
    const r = await this.post(a, `/v1/runs/${id}/steer`, { input });
    if (r.status === 404 || r.status === 409) return false;
    return !!(await this.json(r)).accepted;
  }
  async decide(a: Agent, id: string, p: Prompt, choice: 'once' | 'session' | 'deny') {
    await this.json(await this.post(a, `/v1/runs/${id}/approval`, { request_id: p.promptId, execution_generation: p.generation, choice }));
  }

  /** Read-only look at whether Hermes is ready, for `npm run check`. */
  async check(): Promise<string[]> {
    const problems: string[] = [];
    try { await this.cli('--version'); } catch (e) { problems.push((e as Error).message); }
    try { const r = await fetch(`${this.url}/health`, { signal: AbortSignal.timeout(5000) }); if (!r.ok) problems.push(`Hermes answered ${r.status} at ${this.url}/health.`); }
    catch { problems.push(`Nothing is answering at ${this.url}. Turn on the API server (API_SERVER_ENABLED=true and an API_SERVER_KEY in ${join(this.home, '.env')}), then run "hermes gateway restart".`); }
    return problems;
  }
}
const where = (dir: string, look: boolean) => look ? `The files of this work, if there are any, are in ${dir}. Commands start there. Look at them and run them if it helps, but don't change them.` : `Your folder for this work is ${dir}. Commands start there. Keep every file you make in it, and give full paths in your report. Colleagues have folders of their own beside it: you may read theirs, but don't change anything in them.
If the work is on a project that already exists somewhere else on this computer, others may be working on it too. For a git project, add a git worktree on a new branch inside your folder, work there, and name the branch in your report. Change the original only if the assignment says so.`;
const NOT_CONNECTED = 'Hermes did not connect to the company tools. Check that its gateway is running, run "hermes pm install" if MCP support is missing, then restart it with "hermes gateway restart".';
/** Everything a held change would write, so nothing is approved unseen. */
const heldText = (p: any): string => {
  const { action: _, name: __, content, file_content, old_string, new_string, ...rest } = p, left = Object.entries(rest).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false);
  return [...left.map(([k, v]) => `${k.replaceAll('_', ' ')}: ${typeof v === 'string' ? v : JSON.stringify(v, null, 2)}`), old_string && `Replace:\n${old_string}\n\nWith:\n${new_string ?? ''}`, content, file_content].filter(Boolean).join('\n\n');
};
