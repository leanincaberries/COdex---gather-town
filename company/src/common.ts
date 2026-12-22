import { randomBytes, randomUUID } from 'node:crypto';

export class Refused extends Error {
  readonly status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
export const LIMITS = { attempts: 3, checks: 3, repeats: 8, rounds: 6, reminders: 2, afterWaiting: 3, report: 8000, depth: 6, longTool: 3, runsPerAssignment: 40, chatRuns: 1000, handoffsPerAssignment: 25, openAssignments: 200, steps: 20, text: 50_000, file: 400_000, versions: 100, waiting: 500 };
/** Ways a turn is cut short that the owner is asked about. */
export const CAPS = ['loop', 'steps', 'time'];
export const OPEN = `('queued','running','waiting','blocked','review')`, ENDED = ['done', 'failed', 'cancelled'];
export type Step = { do: string; ask: boolean };
export type Piece = { title: string; to: string; brief: string; done_when: string; after: number[] };
export const id = (p: string) => p + randomUUID().replaceAll('-', '').slice(0, 12);
export const secret = () => randomBytes(24).toString('base64url');

/** What differs between two states, as field: [old, new], for the permanent record. */
export const changes = (was: Record<string, any>, now: Record<string, any>) => Object.fromEntries(Object.keys(now).map(k => [k, [was[k] ?? null, now[k] ?? null]] as const).filter(([, [a, b]]) => JSON.stringify(a) !== JSON.stringify(b)));

export function text(v: unknown, name: string, { max = LIMITS.text, required = false } = {}): string {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string') throw new Refused(`${name} must be text.`);
  const s = v.trim();
  if (required && !s) throw new Refused(`${name} is required.`);
  if (s.length > max) throw new Refused(`${name} is too long (limit ${max} characters).`);
  return s;
}
export function whole(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) throw new Refused(`${name} must be a whole number, 0 or more.`);
  return v;
}
export function oneOf<T extends string>(v: unknown, name: string, choices: readonly T[]): T {
  if (!choices.includes(v as T)) throw new Refused(`${name} must be one of: ${choices.join(', ')}.`);
  return v as T;
}
export function words(v: unknown, name: string, max: number): string[] {
  if (!Array.isArray(v) || v.length > max) throw new Refused(`${name} must be a list of at most ${max}.`);
  return [...new Set(v.map(x => text(x, name, { max: 200, required: true })))];
}
/** A moment in the future or past, as milliseconds, or null for none. */
export const moment = (v: unknown, name: string): number | null => v === null || v === undefined || v === '' ? null : whole(v, name);
export function daysOf(v: unknown): number[] {
  if (!Array.isArray(v) || !v.length || v.some(d => !Number.isInteger(d) || d < 0 || d > 6)) throw new Refused('Pick at least one day.');
  return [...new Set(v as number[])];
}
export function clock(v: unknown): string {
  if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Refused('Give the time as HH:MM.');
  return v;
}
