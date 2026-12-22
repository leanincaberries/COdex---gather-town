// The one seam between the company and whatever runs its agents. Hermes runs them here
// (hermes.ts), other systems run them elsewhere (outside.ts), and tests use a fake.
import type { Guard } from './safeguards.ts';

export type RunRequest = { input: string; instructions: string; session: string; model: string; provider: string; effort: string; reply?: string; folder?: Folder };   // reply: the bare answer, when this turn answers a question
/** Where a turn's files go: the same id is always the same folder. The name only makes it easy to recognise. look: it is someone else's work. */
export type Folder = { id: string; name: string; look: boolean };
/** Where an agent in another system is reached. */
export type Connection = { id: string; name: string; kind: 'a2a' | 'langgraph' | 'chat'; url: string; key: string; agent: string };
export type ConnectionReport = { name: string; about: string; agents: string[] };
/** What can be chosen, by the service that offers it. model: the one used when nothing is chosen. */
export type Models = { model: string; systems: { id: string; name: string; usual: boolean; aliases: string[]; models: { id: string; price?: { input: string; output: string } }[] }[] };
export type Agent = { id: string; profile: string; apiKey: string; toolToken: string; title: string; tools: string[] | null; joined: boolean; connection?: Connection | null; guard: Guard };
/** A skill an agent wrote for itself that waits for the owner before it counts. */
export type HeldSkill = { id: string; name: string; action: string; text: string; at: number };
export type Prompt = { promptId: string; generation: number; command: string; reason: string };
export type RunState = {
  status: 'running' | 'approval' | 'completed' | 'failed' | 'cancelled' | 'lost';
  output: string; error: string; inputTokens: number; outputTokens: number; model: string; prompts: Prompt[]; undelivered: string;
  usual?: string;                                        // the agent's usual model, when it doesn't say which it used
  asks?: string;                                         // it ended its turn with a question
};
export type RunSignal =
  | { type: 'text'; text: string }
  | { type: 'tool'; tool: string; phase: 'started' | 'completed'; preview: string; error: boolean; call: string }
  | { type: 'changed' };                                 // read the state again

export interface Runtime {
  /** Create or repair the agent behind an employee. Safe to repeat. */
  setup(agent: Agent): Promise<void>;
  /** Start a run. The same key and request always name the same run. */
  start(agent: Agent, key: string, req: RunRequest): Promise<string>;
  state(agent: Agent, remoteId: string): Promise<RunState>;
  /** Yields until the run ends or the connection drops; the caller then reads state(). */
  watch(agent: Agent, remoteId: string, signal: AbortSignal): AsyncIterable<RunSignal>;
  stop(agent: Agent, remoteId: string): Promise<void>;
  /** Pass a message into a run in progress. False if it can no longer take one. */
  steer(agent: Agent, remoteId: string, text: string): Promise<boolean>;
  decide(agent: Agent, remoteId: string, prompt: Prompt, choice: 'once' | 'session' | 'deny'): Promise<void>;
  /** Skills this agent wrote that are waiting for the owner, and the owner's answer to one. */
  /** Have someone's company tools back after this server was closed for a while. Done when they are. */
  rejoin?(agent: Agent): Promise<void>;
  heldSkills?(agent: Agent): Promise<HeldSkill[]>;
  settleSkill?(agent: Agent, id: string, yes: boolean): Promise<void>;
  /** The models this agent, or the system it is on, can use right now. refresh: ask every service again, which can take a while. */
  models?(agent: Agent, refresh?: boolean): Promise<Models>;
  /** Look at a connection without giving it any work. */
  test?(c: Connection): Promise<ConnectionReport>;
}
/** The runtime can't be reached or is busy; try again later without blaming the work. */
export class Unavailable extends Error {
  /** It answered, but has no room for this one now. Others may be getting through. */
  readonly full: boolean;
  /** What was sent may have arrived all the same: only the reply was lost. */
  readonly unsure: boolean;
  constructor(message: string, full = false, unsure = false) { super(message); this.full = full; this.unsure = unsure; }
}
