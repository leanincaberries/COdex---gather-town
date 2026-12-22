// What each person is really doing, for every view. The engine decides it (employees[].now); nothing here or in a view guesses from other fields.
// Imports nothing, so any file can use it.
//   tone    how to show it: busy (at work), you (waits for the owner), trouble (something is wrong), waiting, resting, idle, unknown
//   why     plain text that can come from an agent or an outside system: set it as text, never as HTML
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL('./state.css', import.meta.url).href }));

const STATES = {
  working: ['busy', 'Working'], checking: ['busy', 'Checking work'],
  'needs-approval': ['you', 'Needs your OK'], 'needs-answer': ['you', 'Waiting for your answer'],
  stalled: ['trouble', 'Stalled'], unreachable: ['trouble', "Can't be reached"], 'rate-limited': ['trouble', 'Rate-limited'], retrying: ['trouble', 'Trying again'], 'over-budget': ['trouble', 'Over budget'], 'setup-problem': ['trouble', 'Setup problem'],
  stopping: ['waiting', 'Stopping'], 'waiting-on-manager': ['waiting', 'Waiting on their manager'], 'waiting-on-team': ['waiting', 'Waiting on the team'], full: ['waiting', 'Waiting for a free place'], queued: ['waiting', 'Waiting to start'], arriving: ['waiting', 'Settling in'],
  paused: ['resting', 'Paused'], 'off-hours': ['resting', 'Off hours'], idle: ['idle', 'Free'],
};
const OLD = { 'has-question': 'needs-answer' };                      // an engine without `now` only has activity
export const TONES = { you: { icon: '!', order: 0 }, trouble: { icon: '⚠', order: 1 }, busy: { icon: '', order: 2 }, waiting: { icon: '…', order: 3 }, unknown: { icon: '?', order: 4 }, idle: { icon: '', order: 5 }, resting: { icon: '⏸', order: 6 } };

/** { state, tone, label, why, since, icon, order } for one employee. */
export function stateOf(e) {
  const n = e?.now, state = n?.state ?? OLD[e?.activity] ?? e?.activity ?? 'unknown', known = Object.hasOwn(STATES, state) ? STATES[state] : null, tone = known?.[0] ?? 'unknown';
  return { state, tone, label: String(n?.label || known?.[1] || 'State not known'), why: String(n?.why || ''), since: n?.since ?? null, ...TONES[tone] };
}
export const isBusy = e => stateOf(e).tone === 'busy';
export const needsYou = e => stateOf(e).tone === 'you';
export const inTrouble = e => stateOf(e).tone === 'trouble';
/** The line under a name. Someone at work shows the job, if the caller knows its title; everyone else shows their state. */
export const lineOf = (e, job) => { const s = stateOf(e); return s.tone === 'busy' && job ? s.state === 'checking' ? `Checking: ${job}` : job : s.label; };
/** For a tooltip: the state and the reason. */
export const fullOf = e => { const s = stateOf(e); return s.why ? `${s.label}: ${s.why}` : s.label; };
/** A department in a few words, trouble first. */
export function summaryOf(staff) {
  if (!staff.length) return 'Nobody yet'; const all = staff.map(stateOf), n = t => all.filter(s => s.tone === t).length, bad = all.filter(s => s.tone === 'trouble'), kinds = new Set(bad.map(s => s.label)), out = [];
  if (bad.length) out.push(kinds.size === 1 ? staff.length === 1 ? bad[0].label : `${bad.length} ${bad[0].label.toLowerCase()}` : `${bad.length} in trouble`);
  if (n('busy')) out.push(`${n('busy')} of ${staff.length} working`);
  return out.join(', ') || (n('resting') === staff.length ? all.every(s => s.label === all[0].label) ? all[0].label : 'Resting' : staff.length === 1 ? '1 person' : `${staff.length} people`);
}
