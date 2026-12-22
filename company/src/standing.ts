// What each person is really doing right now, in one word with a reason, worked out here
// so that no screen has to guess. Every change goes out as an "employee.state" event.
import type { Company } from './company.ts';
import { LIMITS, OPEN } from './common.ts';
import type { Row } from './db.ts';

/** Every state there is, with how it reads on screen. */
export const STATES = {
  working: 'Working', checking: "Checking a colleague's work", stopping: 'Stopping',
  'needs-approval': 'Waiting for your OK', 'needs-answer': 'Waiting for you', 'waiting-on-manager': 'Waiting for an answer', 'waiting-on-team': 'Waiting for their team',
  stalled: 'Gone quiet', retrying: 'Trying again soon', full: 'Waiting for a free place', 'rate-limited': 'Told to slow down', unreachable: "Can't be reached",
  'over-budget': 'Out of budget', paused: 'Paused', 'off-hours': 'Off hours', arriving: 'Settling in', 'setup-problem': 'Setup problem', queued: 'About to start', idle: 'Free',
} as const;
export type State = keyof typeof STATES;
type Now = { state: State; why: string; since: number };
/** States that keep someone's work from moving, as said about them to whoever waits for it. */
const STUCK: Partial<Record<State, string>> = { 'needs-approval': 'is waiting for your OK', stalled: 'has gone quiet', retrying: 'hit a problem and will try again', 'rate-limited': 'was told to slow down', unreachable: "can't be reached", 'over-budget': 'is out of budget', paused: 'is paused', 'off-hours': 'is off until their hours start', 'setup-problem': 'has a setup problem' };

const QUIET = 5 * 60_000;                                // silent for this long is worth showing, well before the turn is stopped

export class Standing {
  private co: Company;
  /** Filled in by the dispatcher: systems that don't answer ('' is Hermes), and turns a system has put off, with what it said. */
  away: ReadonlyMap<string, string> = new Map();
  readonly held = new Map<string, string>();
  private last = new Map<string, Now>();
  constructor(co: Company) { this.co = co; }
  private get db() { return this.co.db; }

  private look(e: Row, budget: () => boolean, deep = true): [State, string] {
    const co = this.co, run = co.liveRun(e.id), away = this.away.get(e.connection_id ?? ''), minutes = (ms: number) => `${Math.floor(ms / 60_000)} minutes`;
    const has = (where: string) => this.db.get(`SELECT * FROM assignments WHERE assignee_id=? AND ${where} ORDER BY updated_at DESC LIMIT 1`, e.id);
    if (run) {                                            // a turn under way comes first, even for someone just paused
      if (run.status === 'stopping') return ['stopping', ''];
      if (away) return ['unreachable', away];
      const held = this.held.get(run.id); if (held) return [e.connection_id ? 'rate-limited' : 'full', held];
      if (run.status === 'approval') return ['needs-approval', this.db.get(`SELECT command FROM approvals WHERE run_id=? AND status='pending' ORDER BY created_at LIMIT 1`, run.id)?.command ?? ''];
      const quiet = co.now() - run.seen_at, usual = co.settings().quietMinutes * 60_000, early = usual ? Math.min(QUIET, usual / 2) : QUIET;
      const tool = run.status === 'running' && quiet >= early ? co.toolInHand(run) : null, limit = tool ? usual * LIMITS.longTool : usual;   // a long tool is work, not silence
      if (tool && quiet < (limit ? limit / 2 : QUIET * 6)) return [run.kind === 'check' ? 'checking' : 'working', `On one long step, ${tool.tool.replace(/^mcp_+company_+/, '').replaceAll('_', ' ')}${tool.preview ? `: ${tool.preview}` : ''}`];
      if (run.status === 'running' && quiet >= early) return ['stalled', limit ? `Nothing heard for a while. The turn is stopped and tried again after ${minutes(limit)} of silence.` : 'Nothing heard for a while.'];
      return [run.kind === 'check' ? 'checking' : 'working', ''];
    }
    if (e.state === 'paused') return e.pause_reason === 'limit' ? ['over-budget', "They have used this month's token limit."] : ['paused', e.pause_reason === 'halt' ? 'You stopped everyone.' : 'You paused them.'];
    if (e.setup === 'error') return ['setup-problem', e.setup_error];
    if (e.setup !== 'ready') return ['arriving', ''];
    const stuck = has(`status='blocked' AND escalated=1`);
    if (stuck) return stuck.needs === 'budget' ? ['over-budget', `"${stuck.title}" has used the tokens you allowed for it.`] : ['needs-answer', stuck.needs === 'plan' ? 'Their plan needs your OK.' : stuck.needs === 'signoff' ? 'Their finished work needs your OK.' : stuck.question ?? ''];
    const next = this.db.get(`SELECT * FROM assignments a WHERE ((status='queued' AND assignee_id=?) OR (status='review' AND checker_id=?)) AND NOT EXISTS (SELECT 1 FROM links l JOIN assignments b ON b.id=l.after_id WHERE l.assignment_id=a.id AND b.status IN ${OPEN}) ORDER BY not_before LIMIT 1`, e.id, e.id);
    if (next) {
      if (!co.atWork(e)) return ['off-hours', 'Work is waiting for their hours to start.'];
      if (budget()) return ['over-budget', "The company has used this month's budget."];
      const d = co.departments().find(d => d.id === e.department_id)!; if (d.monthlyTokens > 0 && d.usedTokens >= d.monthlyTokens) return ['over-budget', `${d.name} has used this month's token limit.`];
      if (co.overLimit(e.id)) return ['over-budget', "They have used this month's token limit."];
      if (away) return ['unreachable', away];
      if (next.not_before > co.now()) return ['retrying', next.error ? `The last try failed: ${next.error}` : 'The last try did not finish.'];
      if (co.liveRuns().length >= co.settings().maxWorking) return ['full', `${co.settings().maxWorking} people are already working, which is the most you allow at once.`];
      return ['queued', ''];
    }
    if (has(`status='blocked'`)) return ['waiting-on-manager', ''];
    if (has(`status='waiting'`)) return ['waiting-on-team', deep ? this.below(e, budget) : ''];
    return co.atWork(e) ? ['idle', ''] : ['off-hours', ''];
  }
  /** Who is holding up the work someone waits for, however far down, and why. '' while it is all moving. */
  private below(e: Row, budget: () => boolean): string {
    const stuck = new Map<string, [boolean, string]>();   // person -> whether the owner can settle it, and what is wrong
    for (const a of this.db.all(`WITH RECURSIVE t(id) AS (SELECT id FROM assignments WHERE assignee_id=? AND status='waiting' UNION SELECT a.id FROM assignments a JOIN t ON a.parent_id=t.id)
      SELECT * FROM assignments WHERE id IN t AND parent_id IN t AND status IN ${OPEN} ORDER BY created_at, rowid`, e.id)) {
      const p = this.co.employee(a.status === 'review' ? a.checker_id : a.assignee_id), run = this.co.liveRun(p.id);
      if (p.id === e.id || stuck.has(p.id)) continue;
      if (a.status === 'blocked' && a.escalated) { stuck.set(p.id, [true, `${p.name} is waiting for you on "${a.title}".`]); continue; }
      if (a.status === 'waiting' || a.status === 'blocked' || (run && run.assignment_id !== a.id)) continue;   // held up by someone else, who is looked at too, or only busy
      const [state, why] = this.look(p, budget, false), how = STUCK[state];
      if (how) stuck.set(p.id, [state === 'needs-approval', `${p.name} ${how} on "${a.title}"${why ? `: ${why}` : '.'}`]);
    }
    const [first, ...rest] = [...stuck.values()].sort((a, b) => Number(b[0]) - Number(a[0])).map(x => x[1]);
    return first ? `${first.slice(0, 400)}${rest.length ? ` ${rest.length === 1 ? 'One more person is' : `${rest.length} more people are`} stuck too.` : ''}` : '';
  }
  /** Work out everyone's state and announce what changed, whether something happened or time simply passed. */
  update() {
    let spent: boolean | undefined; const budget = () => spent ??= this.co.budget().reached, people = this.co.employees(), changed: [Row, Now, State | null][] = [];
    for (const id of this.held.keys()) if (this.co.run(id).ended_at) this.held.delete(id);
    for (const e of people) {
      const [state, why] = this.look(e, budget), was = this.last.get(e.id);
      if (was?.state === state && was.why === why) continue;
      const now = { state, why: why.slice(0, 500), since: was?.state === state ? was.since : this.co.now() };
      this.last.set(e.id, { ...now, why }); changed.push([e, now, was?.state ?? null]);
    }
    for (const id of this.last.keys()) if (!people.some(e => e.id === id)) this.last.delete(id);
    if (changed.length) this.co.change(() => { for (const [e, now, was] of changed) this.co.emit('employee.state', e.id, null, { ...now, label: STATES[now.state], was }); });
  }
  /** Worked out afresh, so what a screen loads is true even between two updates. */
  of(e: Row): Row {
    const [state, why] = this.look(e, () => this.co.budget().reached), was = this.last.get(e.id);
    return { state, label: STATES[state], why: why.slice(0, 500), since: was?.state === state ? was.since : this.co.now() };
  }
}
