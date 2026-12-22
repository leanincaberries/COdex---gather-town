// The tools employees use to work together, served to Hermes over MCP. The token
// says who is calling, so nobody can act as someone else, and company.ts enforces
// the reporting lines whatever the model asks for.
import { Refused, type Company } from './company.ts';
import type { Row } from './db.ts';

/** The tool groups an employee can be given or denied. "company" (our own tools) is always on. */
export const TOOL_GROUPS: Record<string, string> = {
  web: 'Search and read the web', browser: 'Use a web browser', terminal: 'Run commands', file: 'Read and write files', code_execution: 'Run code', vision: 'Look at images', video: 'Look at videos', image_gen: 'Make images', video_gen: 'Make videos',
  x_search: 'Search X', tts: 'Speak', stt: 'Transcribe speech', skills: "Hermes's own skills", todo: 'Private to-do list', memory: 'Personal memory', session_search: 'Search past sessions', connections: 'Connected accounts', cronjob: 'Set their own timers', computer_use: 'Use this computer', delegation: 'Start their own helpers', mobile_device: 'Use a phone',
};

const str = (description: string) => ({ type: 'string', description });
const list = (description: string, items: Row) => ({ type: 'array', description, items });
const obj = (properties: Row, required = Object.keys(properties)) => ({ type: 'object', properties, required, additionalProperties: false });
type Tool = { description: string; inputSchema: Row; run: (co: Company, me: Row, v: Row) => string };

export const TOOLS: Record<string, Tool> = {
  my_team: {
    description: 'See who you report to, who reports to you, and what each of them is doing now.', inputSchema: obj({}),
    run: (co, me) => JSON.stringify({
      you: { id: me.id, name: me.name, role: me.title }, reports_to: me.reports_to ? co.employee(me.reports_to).name : 'the owner',
      reports: co.reports(me.id).map(e => ({ id: e.id, name: e.name, role: e.title, department: co.department(e.department_id).name, now: co.viewEmployee(e).activity })),
    }),
  },
  propose_plan: {
    description: 'Lay out how to split your assignment among your direct reports. Unless the owner trusts you to go ahead, they approve it first. Then end your turn.',
    inputSchema: obj({ summary: str('The approach in two or three sentences, for the owner'), pieces: list('The pieces, in order', obj({
      title: str('Short name for the piece'), to: str('Employee id of a direct report'), brief: str('Everything they need: the goal, context, limits, and what to report back'),
      done_when: str('How anyone could tell it is finished and good'), after: list('Numbers of earlier pieces, from 1, whose results this one needs. Empty if it can start now', { type: 'integer' }) })) }),
    run: (co, me, v) => co.propose(me.id, v) === 'started' ? 'The work is handed out. End your turn; the reports will come to you together.' : 'Your plan is with the owner. End your turn now; work starts once they approve it.',
  },
  assign_work: {
    description: 'Hand one piece of your current assignment to a direct report. Then end your turn; the reports come back to you together.',
    inputSchema: obj({ to: str('Employee id of a direct report'), title: str('Short name for the work'), brief: str('Everything they need: the goal, context, limits, and what to report back'), done_when: str('How anyone could tell it is finished and good') }),
    run: (co, me, v) => { const a = co.handOut(me.id, { to: v.to, title: v.title, brief: v.brief, done_when: v.done_when }); return `Assigned to ${co.employee(a.assignee_id).name} as work id ${a.id}.`; },
  },
  request_changes: {
    description: 'Send back work a report has finished, saying what needs to change.', inputSchema: obj({ work_id: str('Work id from the report'), feedback: str('What to change and why') }),
    run: (co, me, v) => { co.requestChanges(me.id, v.work_id, v.feedback); return 'Sent back. End your turn; the new version will come to you.'; },
  },
  answer_question: {
    description: 'Answer a question one of your reports asked about work you gave them.', inputSchema: obj({ work_id: str('Work id from the question'), answer: str('Your answer') }),
    run: (co, me, v) => { co.answer(me.id, v.work_id, v.answer); return 'Answered. They will carry on.'; },
  },
  ask_question: {
    description: 'Ask whoever gave you this assignment for a decision or information you cannot continue without. Then end your turn.', inputSchema: obj({ question: str('One clear question, with the choices if there are any') }),
    run: (co, me, v) => `Your question is on its way to your ${co.ask(me.id, v.question) === 'owner' ? 'company owner' : 'manager'}. End your turn now; the answer will arrive in your next message.`,
  },
  finish_step: {
    description: 'Mark a step of your workflow finished before you start the next one.', inputSchema: obj({ step: { type: 'integer', description: 'Step number' }, note: str('What came out of it') }),
    run: (co, me, v) => ({ next: 'Noted. Go on to the next step.', last: 'Noted. That was your last step; write your report.', ask: 'Noted. The owner looks at this before you go on. End your turn now.' })[co.finishStep(me.id, v.step, v.note)],
  },
  give_verdict: {
    description: "Give your verdict on a colleague's work you were asked to check.", inputSchema: obj({ verdict: { type: 'string', enum: ['pass', 'fix'] }, notes: str('What you checked and found. For "fix", exactly what to change') }),
    run: (co, me, v) => { co.verdict(me.id, v); return 'Recorded. End your turn.'; },
  },
  search_library: {
    description: 'Search what the company already knows: facts, decisions, how-tos.', inputSchema: obj({ query: str('A few words') }),
    run: (co, _, v) => { const found = co.knowledge.search(v.query); return found.length ? found.map(b => `# ${b.title}\n${b.body.slice(0, 4000)}`).join('\n\n') : 'Nothing on that yet.'; },
  },
  save_to_library: {
    description: 'Save something others will need again. The same title replaces the page, so keep one page per topic. Never save passwords or keys.', inputSchema: obj({ title: str('What the page is about'), body: str('The facts, with sources where there are any') }),
    run: (co, me, v) => { co.knowledge.shelve(me.id, v); return 'Saved.'; },
  },
  company_directory: {
    description: 'See everyone who works here, what they do and what they are doing now.', inputSchema: obj({}),
    run: co => JSON.stringify(co.employees().map(e => ({ id: e.id, name: e.name, role: e.title, department: co.department(e.department_id).name, now: co.viewEmployee(e).activity }))),
  },
  ask_colleague: {
    description: 'Ask anyone in the company something they would know. Then end your turn; the answer comes back like a report.', inputSchema: obj({ to: str('Employee id from company_directory'), question: str('One question, with the background they need') }),
    run: (co, me, v) => `Asked ${co.employee(co.consult(me.id, v.to, v.question).assignee_id).name}. End your turn; the answer will come to you.`,
  },
  share_file: {
    description: 'Hand in a document, code or data as a file. The same name makes a new version.', inputSchema: obj({ name: str('File name with its ending, such as report.md'), content: str('The whole file') }),
    run: (co, me, v) => { const f = co.knowledge.addFile(me.id, v); return `Saved ${f.name}, version ${f.version}. Mention it by name in your report.`; },
  },
  read_file: {
    description: 'Read the latest version of a file handed in for this assignment.', inputSchema: obj({ name: str('File name') }),
    run: (co, me, v) => co.knowledge.readFile(me.id, v.name),
  },
  use_skill: {
    description: 'Read the full instructions for a skill you are trained in.', inputSchema: obj({ name: str('Skill name') }),
    run: (co, me, v) => { const s = co.knowledge.skillsOf(co.employee(me.id)).find(s => s.name.toLowerCase() === String(v.name).trim().toLowerCase()); if (!s) throw new Refused('You are not trained in that.', 404); return s.body; },
  },
  remember_lesson: {
    description: 'Remember one thing to do differently next time. You will see it at the start of all your future work.', inputSchema: obj({ lesson: str('One sentence that will make sense without this assignment') }),
    run: (co, me, v) => { co.knowledge.teach(me.id, v.lesson, 'self', co.working(me.id).id); return 'Remembered.'; },
  },
  suggest_change: {
    description: 'Suggest to the owner a better way for you or a direct report to work. Nothing changes until they agree.',
    inputSchema: obj({ employee_id: str('Your own id or a direct report'), why: str('What happened that shows the need'), instructions: str('New full instructions, if they should change'), steps: list('New full workflow, if it should change', { type: 'string' }) }, ['employee_id', 'why']),
    run: (co, me, v) => { co.planning.suggest(me.id, 'change', v.why, { ...v.instructions && { about: v.instructions }, ...Array.isArray(v.steps) && { workflow: v.steps.map((s: unknown) => ({ do: s, ask: false })) } }, co.employee(v.employee_id).id); return 'Sent to the owner. Carry on without waiting.'; },
  },
  suggest_skill: {
    description: 'Suggest to the owner that a way of doing something be written down as a skill for everyone.', inputSchema: obj({ name: str('Short name'), when: str('When to use it'), how: str('Exact steps'), why: str('Why it is worth keeping') }),
    run: (co, me, v) => { co.planning.suggest(me.id, 'skill', v.why, { name: v.name, when: v.when, body: v.how }); return 'Sent to the owner. Carry on without waiting.'; },
  },
  suggest_hire: {
    description: 'Suggest to the owner that someone new join your team. Nobody is hired until they agree.', inputSchema: obj({ name: str('A first name'), role: str('Job title'), instructions: str('How they should work'), why: str('What work shows the need') }),
    run: (co, me, v) => { co.planning.suggest(me.id, 'hire', v.why, { name: v.name, title: v.role, about: v.instructions }); return 'Sent to the owner. Carry on without waiting.'; },
  },
  post_update: {
    description: 'Post a one-line progress note that the owner can see. Nobody has to reply.', inputSchema: obj({ text: str('What just happened or what you are doing next') }),
    run: (co, me, v) => { co.update(me.id, v.text); return 'Posted.'; },
  },
};

/** What a practice run may not touch, whatever the model decides. */
const NOT_IN_PRACTICE = ['propose_plan', 'assign_work', 'ask_colleague', 'save_to_library', 'remember_lesson', 'suggest_change', 'suggest_skill', 'suggest_hire'];
const practising = (co: Company, me: Row) => { const r = co.liveRun(me.id); return !!r && co.assignment(r.assignment_id).kind === 'tryout'; };

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
/** Answers one JSON-RPC message, or undefined for a notification. */
export function handleMcp(co: Company, me: Row, m: any): Row | undefined {
  if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.method !== 'string') return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid request' } };
  if (m.id === undefined) return undefined;
  const ok = (result: Row) => ({ jsonrpc: '2.0', id: m.id, result });
  switch (m.method) {
    case 'initialize': return ok({ protocolVersion: VERSIONS.includes(m.params?.protocolVersion) ? m.params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'company', version: '0.2.0' } });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: Object.entries(TOOLS).map(([name, t]) => ({ name, description: t.description, inputSchema: t.inputSchema })) });
    case 'tools/call': {
      const name = m.params?.name, tool = typeof name === 'string' && Object.hasOwn(TOOLS, name) ? TOOLS[name] : undefined;
      if (!tool) return { jsonrpc: '2.0', id: m.id, error: { code: -32602, message: 'Unknown tool' } };
      try {
        if (NOT_IN_PRACTICE.includes(name) && practising(co, me)) throw new Refused('This is a practice run, so it changes nothing in the company. Put it in your report instead.', 409);
        return ok({ content: [{ type: 'text', text: tool.run(co, me, m.params.arguments ?? {}) }] });
      } catch (e) { if (!(e instanceof Refused)) throw e; return ok({ isError: true, content: [{ type: 'text', text: e.message }] }); }
    }
    default: return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found' } };
  }
}
