// Everything the owner can see and do, by method and path. Knows nothing about HTTP
// itself, so the same table serves the local server and the version that runs in a browser.
import { Refused, type Company } from './company.ts';
import type { Row } from './db.ts';
import { KINDS } from './connections.ts';
import { agentOf, type Dispatcher } from './dispatcher.ts';
import { ROLES, TEAMS } from './roles.ts';
import type { Agent, Runtime } from './runtime.ts';
import { TOOL_GROUPS } from './tools.ts';

export type ApiOptions = { company: Company; runtime: Runtime; dispatcher: Dispatcher };
type Handler = (v: Row, id: string) => unknown;
export type Api = (method: string, path: string, body: Row, by?: string) => Promise<unknown>;

export function createApi({ company: co, runtime, dispatcher }: ApiOptions): Api {
  const one = (id: string) => co.viewEmployee(co.employee(id));
  const work = (id: string) => co.viewThread(id);
  const know = co.knowledge, plan = co.planning, look = co.insight;
  const linked = (c: Row): Row => ({ ...c, problem: dispatcher.problemWith(c.id) });
  const routes: Record<string, Handler> = {
    'GET /api/connections': () => ({ kinds: Object.entries(KINDS).map(([kind, k]) => ({ kind, ...k })), connections: co.connections.list().map(linked) }),
    'POST /api/connections': v => linked(co.connections.save(null, v)),
    'PATCH /api/connections/:id': (v, id) => linked(co.connections.save(id, v)),
    'DELETE /api/connections/:id': (_, id) => (co.connections.remove(id), {}),
    // Only looks; it gives the agent no work, so it costs nothing.
    'POST /api/connections/:id/test': async (_, id) => {
      const c = co.connections.full((co.connections.one(id)).id); if (!runtime.test) throw new Refused("The practice version can't reach other systems.", 409);
      try { return { ok: true, problem: '', ...await runtime.test(c) }; } catch (e: any) { return { ok: false, problem: e.message, name: '', about: '', agents: e.agents ?? [] }; }
    },
    'GET /api/company': () => ({ ...co.view(), heldSkills: dispatcher.held, connections: co.connections.list().map(linked), hermes: dispatcher.problem ? { ok: false, problem: dispatcher.problem } : { ok: true, problem: '' } }),
    'POST /api/departments': v => co.addDepartment(v),
    'PATCH /api/departments/:id': (v, id) => co.editDepartment(id, v),
    'DELETE /api/departments/:id': (_, id) => (co.removeDepartment(id), {}),
    // Never an error: without the list, a name can still be typed.
    'GET /api/models': async v => {
      const people = co.employees().filter(e => !e.connection_id && e.setup === 'ready'), c = v.connection ? co.connections.full(String(v.connection)) : null, one = people.find(e => e.id === v.employee) ?? people[0];
      const none = (problem: string) => ({ model: '', systems: [], problem });
      if (!runtime.models) return none('The list can\'t be read here.'); if (!c && !one) return none('Hermes can list its models once your first agent has settled in.');
      try { return { problem: '', ...await runtime.models(c ? { connection: c } as Agent : agentOf(co, one!), !!v.refresh) }; } catch (e: any) { return none(e.message); }
    },
    'GET /api/access': () => co.access.list(),
    'POST /api/access': v => co.access.add(v),
    'PATCH /api/access/:id': (v, id) => co.access.turn(id, v.on),
    'POST /api/access/:id': (_, id) => { if (id !== 'owner') throw new Refused('Not found.', 404); return co.access.renew(); },
    'PATCH /api/settings': v => co.editSettings(v),
    'POST /api/halt': () => (co.halt(), {}),
    'POST /api/unhalt': () => (co.unhalt(), {}),
    'GET /api/roles': () => ({ roles: ROLES, teams: TEAMS, tools: TOOL_GROUPS }),
    'POST /api/teams': v => plan.hireTeam(v.team).map(e => co.viewEmployee(e)),
    'GET /api/employees/:id': (_, id) => ({ ...one(id), versions: co.versions(id), lessons: know.lessons(id), chat: plan.chat(id) || null }),
    'POST /api/employees/:id/restore': (v, id) => co.viewEmployee(co.restore(id, v.version)),
    'POST /api/employees/:id/held': async (v, id) => {
      if (typeof v.yes !== 'boolean') throw new Refused('Say yes or no.');
      const s = dispatcher.held.find(s => s.employee === id && s.id === v.skill); if (!s || !runtime.settleSkill) throw new Refused('That skill is no longer waiting.', 404);
      const by = co.who; await runtime.settleSkill(agentOf(co, co.current(id)), s.id, v.yes); co.as(by, () => co.change(() => co.emit('skill.decided', id, null, { skill: s.id, name: s.name, yes: v.yes }))); await dispatcher.lookNow(); return {};
    },
    'POST /api/employees/:id/chat': (v, id) => work(plan.chat(id, v.body)),
    'POST /api/employees/:id/lessons': (v, id) => (know.teach(id, v.body, 'owner'), know.lessons(id)),
    'DELETE /api/lessons/:id': (_, id) => (know.unteach(Number(id)), {}),
    'GET /api/skills/:id': (_, id) => know.skill(id),
    'POST /api/skills': v => know.saveSkill(null, v),
    'PATCH /api/skills/:id': (v, id) => know.saveSkill(id, v),
    'DELETE /api/skills/:id': (_, id) => (know.removeSkill(id), {}),
    'GET /api/library': () => know.library(),
    'GET /api/library/:id': (_, id) => id === 'removed' ? know.removedPages() : know.page(id),
    'POST /api/library/:id/restore': (v, id) => (know.restorePage(id, v.version), know.page(id)),
    'POST /api/library': v => know.shelve(null, v),
    'DELETE /api/library/:id': (_, id) => (know.unshelve(id), {}),
    'GET /api/files': () => know.files(),
    'GET /api/files/:id': (_, id) => know.file(id),
    'POST /api/goals': v => plan.saveGoal(null, v),
    'PATCH /api/goals/:id': (v, id) => plan.saveGoal(id, v),
    'DELETE /api/goals/:id': (_, id) => (plan.removeGoal(id), {}),
    'POST /api/routines': v => plan.saveRoutine(null, v),
    'PATCH /api/routines/:id': (v, id) => plan.saveRoutine(id, v),
    'DELETE /api/routines/:id': (_, id) => (plan.removeRoutine(id), {}),
    'POST /api/routines/:id/run': (_, id) => { const a = plan.runRoutine(id); if (!a) throw new Refused('Its last round is still open.', 409); return co.viewAssignment(a); },
    'GET /api/routines/:id/events': (_, id) => plan.events(id),
    'DELETE /api/routines/:id/events': (_, id) => (plan.skipEvents(id), {}),
    'DELETE /api/events/:id': (_, id) => (plan.skipEvent(Number(id)), {}),
    'POST /api/meetings': v => co.viewAssignment(plan.meet(v)),
    'GET /api/tryouts': () => plan.tryouts(),
    'POST /api/tryouts': v => plan.startTryout(v),
    'POST /api/tryouts/:id/winner': (v, id) => plan.pickWinner(id, v),
    'POST /api/suggestions/:id': (v, id) => { if (typeof v.yes !== 'boolean') throw new Refused('Say yes or no.'); plan.decide(id, v.yes); return {}; },
    'GET /api/assignments/:id/timeline': (_, id) => look.job(id),
    'GET /api/runs/:id': (_, id) => look.trace(id),
    'GET /api/performance': v => look.performance(v.days ? Number(v.days) : 14),
    'GET /api/digest': v => look.digest(Math.max(0, Math.trunc(Number(v.back)) || 0)),
    'GET /api/timeline': v => look.timeline(v.hours),
    'GET /api/history': v => look.history(v),
    'GET /api/search': v => look.search(v.q),
    'GET /api/export': () => look.export(),
    'POST /api/import': v => look.import(v),
    'POST /api/employees': v => co.viewEmployee(co.hire(v)),
    'PATCH /api/employees/:id': (v, id) => co.viewEmployee(co.editEmployee(id, v)),
    'POST /api/employees/:id/pause': (_, id) => (co.pause(id), one(id)),
    'POST /api/employees/:id/resume': (_, id) => (co.resume(id), one(id)),
    'POST /api/employees/:id/setup': (_, id) => (co.retrySetup(id), one(id)),
    'POST /api/employees/:id/fire': (_, id) => (co.fire(id), {}),
    'POST /api/assignments': v => co.viewAssignment(co.assign(v)),
    'GET /api/assignments/:id': (_, id) => work(id),
    'PATCH /api/assignments/:id': (v, id) => (co.editAssignment(id, v), work(id)),
    'POST /api/assignments/:id/approve': (_, id) => (co.approve(id), work(id)),
    'POST /api/assignments/:id/rate': (v, id) => (co.rate(id, v), work(id)),
    'POST /api/assignments/:id/messages': (v, id) => (co.note(id, v.body), work(id)),
    'POST /api/assignments/:id/stop': (_, id) => (co.cancel(id), work(id)),
    'GET /api/assignments/:id/undo': (_, id) => co.undo.preview(id),
    'POST /api/assignments/:id/undo': (_, id) => co.undo.run(id),
    'POST /api/assignments/:id/reassign': (v, id) => (co.reassign(id, v.to), work(id)),
    'POST /api/approvals/:id': async (v, id) => {
      if (!['once', 'session', 'deny'].includes(v.choice)) throw new Refused('Choose once, session or deny.');
      const p = co.approval(id);
      await co.sendAnswer(id, v.choice === 'deny' ? 'denied' : 'allowed', () => runtime.decide(agentOf(co, co.employee(p.employee_id)), co.run(p.run_id).remote_id, { promptId: p.prompt_id, generation: p.generation, command: p.command, reason: p.reason }, v.choice));
      return {};
    },
  };

  return async (method, path, body, by = 'owner') => {
    const m = /^(\/api\/[a-z]+)(?:\/([\w-]+)(\/[a-z]+)?)?$/.exec(path), name = m && `${method} ${m[1]}${m[2] ? '/:id' : ''}${m[3] ?? ''}`;
    if (!name || !Object.hasOwn(routes, name)) throw new Refused('Not found.', 404);
    if (by !== 'owner' && m[1] === '/api/access' && method !== 'GET') throw new Refused('Only the owner can change who has a key.', 403);
    return await co.as(by, () => routes[name](body, m[2])) ?? {};
  };
}
