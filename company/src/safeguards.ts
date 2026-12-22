// What Hermes itself enforces for everyone, and who is in a position to be steered by
// something they read. Nobody has to ask before acting: the company is meant to run on its own.
import type { Row } from './db.ts';

export type Guard = { deny: string[]; holdSkills: boolean };
export const guardOf = (s: Row): Guard => ({ deny: denyRules(s.deny), holdSkills: s.holdSkills });
/** The owner's forbidden commands as Hermes's own rules: each matches a command with that text anywhere in it. */
const denyRules = (l: string[]) => l.map(d => `*${d.replace(/[[?*]/g, '[$&]')}*`);

const READS: Record<string, string> = { web: 'the web', browser: 'websites', x_search: 'posts on X', connections: 'connected accounts', computer_use: 'the screen', mobile_device: 'a phone' };
const ACTS: Record<string, string> = { terminal: 'run commands', code_execution: 'run code', browser: 'click and type on websites', connections: 'act in connected accounts', computer_use: 'use this computer', mobile_device: 'use a phone' };
const USUAL = ['web', 'browser', 'terminal', 'code_execution', 'connections'];     // what Hermes gives someone with no list of their own
const and = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`;
export type Mix = { level: 'both' | 'unknown'; reads: string[]; acts: string[]; note: string };
/** Whether someone both reads things strangers can write and can act on what they read. */
export function mixing(tools: string[] | null, hooked: boolean, kind: string | null): Mix | null {
  if (kind === 'chat') return null;                      // a model that only writes
  if (kind) return { level: 'unknown', reads: [], acts: [], note: 'They run in another system, so what they read and what they can do there can\'t be seen from here.' };
  const has = tools ?? USUAL, reads = [...hooked ? ['events from other apps'] : [], ...Object.keys(READS).filter(t => has.includes(t)).map(t => READS[t])], acts = Object.keys(ACTS).filter(t => has.includes(t)).map(t => ACTS[t]);
  if (!reads.length || !acts.length) return null;
  return { level: 'both', reads, acts, note: `They read ${and(reads)}, and can ${and(acts)}. Something written there by a stranger could steer what they do. It is safer to have one person read and report, and another act.` };
}
