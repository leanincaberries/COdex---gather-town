// Tells the owner somewhere else (Slack, Discord or any address that takes JSON) when
// something needs them. Only a title goes out, never the work itself.
import type { Company } from './company.ts';
import type { Row } from './db.ts';

export function notify(co: Company, send: typeof fetch = fetch): () => void {
  const on = (e: Row) => {
    const url = co.settings().notifyUrl; if (!url || !e.assignment && !['employee.setup', 'skill.held'].includes(e.type)) return;
    const who = e.employee ? co.employee(e.employee).name : '', a = e.assignment ? co.assignment(e.assignment) : null, title = a?.title ?? '';
    const say = e.type === 'approval.asked' ? `${who} needs your OK to run a command for "${title}".`
      : e.type === 'assignment.blocked' && a?.escalated ? `${who} is waiting for you on "${title}".`
      : e.type === 'assignment.done' && !a?.parent_id && a?.kind !== 'chat' ? `${who} finished "${title}".`
      : e.type === 'assignment.failed' && !a?.parent_id ? `${who} could not finish "${title}".`
      : e.type === 'assignment.late' ? `"${title}" is past its deadline.`
      : e.type === 'skill.held' ? `${who} wrote a skill that waits for your review.`
      : e.type === 'suggestion' ? `${who} has a suggestion for you.` : '';
    if (say) void send(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: say, content: say }), signal: AbortSignal.timeout(10_000) })
      .then(r => { if (!r.ok) console.error(`Notification refused: ${r.status}`); return r.body?.cancel(); }).catch(err => console.error(`Notification not sent: ${err.message}`));
  };
  co.bus.on('event', on);
  return () => { co.bus.off('event', on); };
}
