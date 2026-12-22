// Stand-ins for the AI models in the no-install version. They read the same brief and use
// the same tools a Hermes agent gets, so the company's rules are the real ones; only the
// thinking and writing are canned.
import type { Company } from '../src/company.ts';
import type { Row } from '../src/db.ts';
import type { Agent, Prompt, RunRequest, RunSignal, RunState, Runtime } from '../src/runtime.ts';
import { handleMcp } from '../src/tools.ts';

export type Beat = { tool: string; input: string; output: string } | { command: string; reason: string } | { text: string };
const pick = (s: string, n: number) => { let x = 7; for (const c of s) x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % n; };
const topic = (t: string) => t.replace(/, version [A-F]$/, '').replace(/^(plan and run|name|find out|set|plan|write|research|draft|find|check|review|build|fix|design|test|prepare|look into)[:\s]+/i, '').replace(/[.?!]$/, '');
const role = (e: Row) => e.title.toLowerCase();

const FILES: Record<string, (t: string) => [string, string]> = {
  writer: t => [`${slug(t)}.md`, `# ${cap(t)}\n\nMost people decide in the first ten seconds, so the opening says what this is and who it is for.\n\n## The idea\n${cap(t)} should do one job well. Everything that does not help with that job was cut.\n\n## What to do next\n- Read it aloud once\n- Check the two dates marked in the text\n- Send it`],
  developer: t => [`${slug(t)}.diff`, `--- a/form.js\n+++ b/form.js\n@@ -12,3 +12,5 @@\n-  if (!email) return;\n+  if (!email.trim()) {\n+    return show('Enter an email address.');\n+  }`],
  default: t => [`${slug(t)}-notes.md`, `# Notes on ${t}\n\n- What was asked, in one line\n- What was found, with where it came from\n- What is still unknown`],
};
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'work', cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const kindOf = (e: Row) => /develop|engineer/.test(role(e)) ? 'developer' : /writ|market|social|edit/.test(role(e)) ? 'writer' : /research|analyst/.test(role(e)) ? 'researcher' : 'default';

function report(e: Row, t: string, model: string, again: boolean): string {
  const lead = again ? 'Here is the new version, with every change you asked for.\n\n' : '', short = /haiku|mini|small/.test(model);
  if (short) return `${lead}**${cap(t)}:** done. The short answer is to start small, measure one thing, and decide after two weeks.`;
  switch (kindOf(e)) {
    case 'researcher': return `${lead}**Answer:** for ${t}, the simplest option holds up best.\n\n**What supports it**\n- Three independent sources agree on the main point\n- The one that disagrees is older and measured something else\n\n**Still unknown:** how it holds up past the first month. I would check again then.`;
    case 'developer': return `${lead}Fixed. The cause was an empty value getting past the first check.\n\n- Added a test that failed before the change and passes now\n- Ran all 48 tests: 48 passed\n- The change is in the file I handed in`;
    case 'writer': return `${lead}The draft for ${t} is in the file I handed in. It opens with who it is for, makes one point, and ends with one thing to do. I cut about a fifth of the first version.`;
    default: return `${lead}${cap(t)} is ready.\n\n- The main point comes first\n- Two details need your eye: the date and the name on page one\n- Everything else is settled`;
  }
}
const VIEWS = ['I am for it, if we start with a small version. The risk is spending a month on something nobody asked for.', 'I would wait. We do not know yet whether people want this, and one week of asking would tell us.', 'I agree with the goal but not the order. Do the part people see first; it teaches us the most.', 'The cost worries me less than the upkeep. Someone has to own this every week, and we should name them today.'];

export class Actor {
  private co: Company; private me: Row; private req: RunRequest;
  constructor(co: Company, me: Row, req: RunRequest) { this.co = co; this.me = me; this.req = req; }
  private use(name: string, args: Row): Beat {
    const r = handleMcp(this.co, this.me, { id: 1, method: 'tools/call', params: { name, arguments: args } })!.result;
    return { tool: name, input: JSON.stringify(args).slice(0, 300), output: r.content[0].text.slice(0, 300) };
  }
  private say = (text: string): Beat => ({ text });
  *play(): Generator<Beat, void, boolean | undefined> {
    const { co, me, req } = this, run = co.liveRun(me.id)!, a = co.assignment(run.assignment_id), t = topic(a.title).toLowerCase(), model = req.model;
    if (run.kind === 'check') {
      if (co.knowledge.files(a.root_id).some(f => f.assignment === a.id)) yield this.use('read_file', { name: co.knowledge.files(a.root_id).find(f => f.assignment === a.id)!.name });
      const fix = a.checks === 0 && pick(a.id, 5) < 2;
      yield this.use('give_verdict', { verdict: fix ? 'fix' : 'pass', notes: fix ? 'The main claim has no source, and the "done when" asks for a date that is missing. Add both.' : 'I checked it against what was asked. The claims hold up and nothing is missing.' });
      return void (yield this.say(fix ? 'Two things need fixing before this goes out.' : 'This is good to use.'));
    }
    if (a.kind === 'chat') return void (yield this.say(this.chat(req.input)));
    if (a.kind === 'turn') return void (yield this.say(`Speaking as ${me.title.toLowerCase()}: ${VIEWS[(pick(me.id, 4) + (/round [23]\)$/.test(a.title) ? 2 : 0)) % 4]}${/round [23]\)$/.test(a.title) ? ' Having heard the others, I could live with a two-week trial.' : ''}`));
    if (a.kind === 'consult') return void (yield this.say(`From what I have seen: yes, but only with a date on it. The library page on this is still right.`));
    if (a.kind === 'meeting') {
      const spoke = [...new Set([...req.input.matchAll(/Report from ([^\s,]+)/g)].map(m => m[1]))];
      if (a.title.startsWith('Judge: ')) return void (yield this.say('**Pick version B.**\n\n1. Version B answers what was asked and could be used today\n2. Version A is right too, but leaves the reader to work out what to do\n\nThe difference is small enough that a cheaper model would do for everyday jobs.'));
      return void (yield this.say(`**Decision:** run a two-week trial, then decide.\n\n**Why:** everyone agrees on the goal. The open question is whether people want it, and a trial answers that for little.\n\n**Who disagreed:** ${spoke[0] ?? 'Nobody'} would rather wait. The trial has a fixed end date to meet that worry.\n\n**Next steps**\n- ${spoke[0] ?? me.name}: write down what would make us stop\n- ${spoke[1] ?? me.name}: set up the trial by Friday`));
    }
    const team = co.reports(me.id).filter(e => e.state === 'active'), kids = co.children(a.id);
    if (kids.length && /Report from/.test(req.input)) {
      const names = kids.filter(k => k.status === 'done').map(k => co.employee(k.assignee_id).name);
      yield this.say(`${cap(t)} is finished.\n\n**In short:** go ahead with the simple version first. It covers most of what you asked for and can be undone.\n\n**What each person did**\n${kids.map(k => `- ${co.employee(k.assignee_id).name}: ${k.title}${k.checked === 'passed' ? ', checked' : ''}`).join('\n')}\n\n**What I would do next:** ${names.length > 1 ? `have ${names[0]} look at it again in two weeks.` : 'look at it again in two weeks.'}`); return;
    }
    if (team.length >= 2 && !kids.length && !a.plan && a.kind === 'work') {
      yield this.use('search_library', { query: t });
      const checkers = new Set(co.employees().map(e => e.checked_by)), doers = team.filter(e => !checkers.has(e.id)), order = ['researcher', 'default', 'developer', 'writer'], chosen = doers.sort((x, y) => order.indexOf(kindOf(x)) - order.indexOf(kindOf(y))).slice(0, 4);
      const what: Record<string, string> = { researcher: `Research what matters for ${t}`, developer: `Build the working part of ${t}`, writer: `Write the words for ${t}`, default: `Set dates and owners for ${t}` };
      const first = chosen.findIndex(e => kindOf(e) === 'researcher') + 1, pieces = (chosen.length ? chosen : team.slice(0, 2)).map((e, i) => ({ to: e.id, title: what[kindOf(e)].slice(0, 200), brief: `This is part of "${a.title}". ${a.brief || 'Keep it simple and usable.'} Report back with the result and anything you are unsure about.`, done_when: kindOf(e) === 'researcher' ? 'Every claim that matters has a source and a date' : kindOf(e) === 'developer' ? 'It runs, and the tests pass' : kindOf(e) === 'writer' ? 'Someone new understands it in one read' : 'Every step has a date and a name', after: first && i >= first && ['developer', 'writer'].includes(kindOf(e)) ? [first] : [] }));
      yield this.use('propose_plan', { summary: `Find out what matters first, then build and write from that. ${pieces.length} people, with the building and writing done side by side.`, pieces });
      return void (yield this.say('The plan is laid out.'));
    }
    const steps: Row[] = JSON.parse(a.steps ?? '[]'), again = /Changes requested/i.test(req.input) || a.checks > 0;
    if (/research|analyst|writ|market/.test(role(me))) { yield { tool: 'web_search', input: `${t} what works`, output: '8 results' }; if (pick(a.id, 3)) yield { tool: 'web_extract', input: 'the two most relevant results', output: 'read 2 pages' }; }
    if (kindOf(me) === 'developer' && !again && a.step === 0) {
      yield { tool: 'read_file', input: 'form.js', output: '86 lines' };
      if (!/practice run/.test(req.instructions)) { const ok: boolean | undefined = yield { command: 'rm -rf build && npm ci && npm test', reason: 'Deletes the build folder, then runs the tests' }; if (ok === false) yield { tool: 'terminal', input: 'npm test', output: '48 passed' }; }
    }
    for (let i = a.step; i < steps.length; i++) { yield this.use('finish_step', { step: i + 1, note: steps[i].ask ? 'Everything is ready for you to look at.' : 'Done, nothing unexpected.' }); if (steps[i].ask) return void (yield this.say('Waiting for your OK.')); }
    if (a.kind === 'work' && kindOf(me) === 'default' && !a.parent_id && !again && pick(a.id, 3) === 0 && !/Answer from/.test(req.input)) { yield this.use('ask_question', { question: `For ${t}: should this be ready for this week, or is next week fine? This week means leaving out the extras.` }); return void (yield this.say('I need one answer before I go on.')); }
    const [name, content] = (FILES[kindOf(me)] ?? FILES.default)(t);
    yield this.use('share_file', { name, content });
    if (kindOf(me) === 'researcher') yield this.use('save_to_library', { title: cap(t).slice(0, 110), body: `The simple option holds up best. Three sources agree. Check again in a month.` });
    if (pick(a.id, 6) === 1 && !again) yield this.use('remember_lesson', { lesson: 'Put the date and the name of the person to ask in the first two lines.' });
    if (pick(a.id, 9) === 2 && team.length === 0) yield this.use('suggest_skill', { name: `How we ${a.title[0].toLowerCase()}${a.title.slice(1)}`.slice(0, 80), when: 'When this comes round again', how: '1. Start from the last version\n2. Change only what is new\n3. Have someone else read it', why: 'I did the same three steps by hand each time.' });
    yield this.say(report(me, t, model, again));
  }
  private chat(said: string): string {
    const jobs = this.co.view().assignments.filter((a: Row) => a.to === this.me.id && a.kind !== 'chat'), open = jobs.filter((a: Row) => !['done', 'failed', 'cancelled'].includes(a.status)), done = jobs.filter((a: Row) => a.status === 'done').at(-1);
    if (/(what|how).*(doing|working|going|status|up to)/i.test(said)) return open.length ? `I have ${open.length} on my desk: ${open.map((a: Row) => `“${a.title}”`).join(', ')}.` : `Nothing right now.${done ? ` The last thing I finished was “${done.title}”.` : ''} Give me something.`;
    if (/who.*(report|boss|manager|team)/i.test(said)) return `I report to ${this.me.reports_to ? this.co.employee(this.me.reports_to).name : 'you'}. ${this.co.reports(this.me.id).map(e => e.name).join(', ') || 'Nobody'} reports to me.`;
    if (/^(hi|hey|hello|yo)\b/i.test(said)) return `Hi. I look after ${this.me.title.toLowerCase()} work here. What do you need?`;
    if (/thank/i.test(said)) return 'Any time.';
    return `Got it. In this practice office my answers are canned, so I can't think that through properly. Connected to Hermes, this is where your real model would answer, with everything we have said so far in mind.`;
  }
}

type Live = { state: RunState; signals: RunSignal[]; wake: () => void; answer?: (ok: boolean) => void; over: boolean };
/** Plays each run out over a few seconds, the way a model would. */
export class Practice implements Runtime {
  co!: Company; private runs = new Map<string, Live>(); pace = 1;
  async setup() { await sleep(700); }
  async models(a: Agent) {
    if (a.connection) return { model: a.connection.agent, systems: [] };
    const list = (id: string, name: string, usual: boolean, all: [string, string?, string?][]) => ({ id, name, usual, aliases: [], models: all.map(([m, input, output]) => ({ id: m, ...input && { price: { input, output: output! } } })) });
    return { model: 'claude-sonnet-5-6', systems: [list('anthropic', 'Anthropic', true, [['claude-opus-5-6'], ['claude-sonnet-5-6'], ['claude-haiku-5-5']]), list('custom:this-computer', 'On this computer', false, [['qwen3:14b', 'free', 'free'], ['llama3.3:70b', 'free', 'free']])] };
  }
  async start(agent: Agent, key: string, req: RunRequest) {
    if (!this.runs.has(key)) { const l: Live = { state: { status: 'running', output: '', error: '', inputTokens: 0, outputTokens: 0, model: req.model, prompts: [], undelivered: '' }, signals: [], wake: () => {}, over: false }; this.runs.set(key, l); void this.perform(l, agent, req); }
    return key;
  }
  private async perform(l: Live, agent: Agent, req: RunRequest) {
    const put = (s: RunSignal) => { l.signals.push(s); l.wake(); }; let calls = 0, said = '', next: boolean | undefined;
    await sleep(900);
    try {
      const it = new Actor(this.co, this.co.employee(agent.id), req).play();
      while (!l.over) {
        const { value: b, done } = it.next(next); next = undefined; if (done) break;
        if ('text' in b) { for (const w of b.text.split(/(?<=\s)/)) { if (l.over) return; put({ type: 'text', text: w }); await sleep(45); } said = b.text; }
        else if ('command' in b) {
          const p: Prompt = { promptId: `p${Math.random()}`, generation: 1, command: b.command, reason: b.reason }; l.state.prompts = [p]; l.state.status = 'approval'; put({ type: 'changed' });
          next = await new Promise<boolean>(ok => { l.answer = ok; }); l.state.prompts = []; l.state.status = l.over ? l.state.status : 'running'; put({ type: 'changed' });
          if (next) { put({ type: 'tool', tool: 'terminal', phase: 'started', preview: b.command, error: false, call: `${++calls}` }); await sleep(2200); put({ type: 'tool', tool: 'terminal', phase: 'completed', preview: '48 passed', error: false, call: `${calls}` }); }
        } else { const call = `${++calls}`; put({ type: 'tool', tool: b.tool, phase: 'started', preview: b.input, error: false, call }); await sleep(1300); put({ type: 'tool', tool: b.tool, phase: 'completed', preview: b.output, error: false, call }); await sleep(500); }
      }
      if (!l.over) Object.assign(l.state, { status: 'completed', output: said, inputTokens: Math.round((req.input.length + req.instructions.length) / 4 * (calls + 1)) + 2000 * calls, outputTokens: Math.round(said.length / 4) + 350 * (calls + 1) });
    } catch (e) { if (!l.over) Object.assign(l.state, { status: 'failed', error: (e as Error).message }); }
    l.over = true; l.wake();
  }
  private wrote = [{ id: 'headline-check', name: 'headline-check', action: 'create', at: Date.now() - 36e5, text: 'Use before handing in anything with a headline.\n\n1. Write five versions.\n2. Cut any that promise more than the piece gives.\n3. Keep the one a stranger would understand.' }];
  async heldSkills(a: Agent) { return a.title === 'Writer' && this.co.settings().holdSkills ? this.wrote : []; }
  async settleSkill(_: Agent, id: string) { this.wrote = this.wrote.filter(s => s.id !== id); }
  async state(_: Agent, id: string): Promise<RunState> { const l = this.runs.get(id); return l ? structuredClone(l.state) : { status: 'lost', output: '', error: '', inputTokens: 0, outputTokens: 0, model: '', prompts: [], undelivered: '' }; }
  async *watch(_: Agent, id: string, signal: AbortSignal): AsyncGenerator<RunSignal> {
    const l = this.runs.get(id)!;
    for (;;) { while (l.signals.length) yield l.signals.shift()!; if (l.over) return; if (signal.aborted) throw signal.reason; await new Promise<void>(ok => { l.wake = ok; setTimeout(ok, 1000); }); }
  }
  async stop(_: Agent, id: string) { const l = this.runs.get(id); if (!l || l.over) return; l.over = true; l.state.status = 'cancelled'; l.answer?.(false); l.wake(); }
  async steer(_: Agent, id: string) { const l = this.runs.get(id); return !!l && !l.over; }
  async decide(_: Agent, id: string, __: Prompt, choice: string) { this.runs.get(id)!.answer?.(choice !== 'deny'); }
}
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
