// Who sits where. Departments get a space each, in the order org.js lists them; inside it people take the desks that match who they report to:
// one person in charge at the head's desk, their people at the lead desks, and everyone under those in the rows in front.
import { SPACES, seats } from './org.js';
const BUILDINGS = { leadership: 'U.S. Capitol' };
export const PLACES = Object.fromEntries(SPACES.map(s => [s.key, BUILDINGS[s.key] ?? s.name]));
/** The desk sections of the reading room: each is a space with a spot for its sign. */
export const SECTIONS = SPACES.filter(s => s.room === 'rotunda');
const LAST = SPACES.at(-1).key, KEYS = SPACES.map(s => s.key);

/** Department id to space: the one it was moved to, or the next free one. The last space takes any that are left. */
export function spaces(co) {
  const at = new Map(co.departments.filter(d => KEYS.includes(d.building)).map(d => [d.id, d.building])), used = new Set(at.values());
  for (const d of co.departments) if (!at.has(d.id)) { const k = KEYS.find(k => !used.has(k)) ?? LAST; used.add(k); at.set(d.id, k); }
  return at;
}
/** Sets who (null for an empty desk) and department on every seat. Returns employee id to seat. */
export function sit(co, who) {
  const at = spaces(co), seated = new Map(); for (const q of seats) { q.who = null; q.department = null; }
  const take = (e, ...lists) => { for (const l of lists) for (const q of l) if (!q.who) { q.who = who(e); seated.set(e.id, q); return q; } return null; };
  for (const key of KEYS) {
    const here = seats.filter(q => q.space.key === key), head = here[0], [a, b] = here.filter(q => q.rank === 'lead'), deps = co.departments.filter(d => at.get(d.id) === key);
    deps.forEach((d, n) => {
      const shared = deps.length > 1, desks = !shared ? here : n === 0 ? [head, a, ...a.under] : [b, ...b.under]; for (const q of desks) q.department ??= d.id;
      const staff = co.employees.filter(e => e.department === d.id), inside = id => staff.some(e => e.id === id), under = id => staff.filter(e => e.reportsTo === id);
      const leads = desks.filter(q => q.rank === 'lead'), rows = desks.filter(q => q.rank === 'member'), anywhere = [...desks].reverse(), spare = seats.filter(q => q.space.key === LAST).reverse();
      let next = staff.filter(e => !inside(e.reportsTo)).sort((x, y) => under(y.id).length - under(x.id).length); const seen = new Set();
      next.forEach((e, i) => { seen.add(e); take(e, next.length === 1 ? [desks[0]] : leads.length > 1 ? leads : [desks[0]], rows, anywhere, spare); });
      while (next.length) {
        const below = next.flatMap(e => under(e.id).map(x => [x, seated.get(e.id)])).filter(([x]) => !seen.has(x)).sort(([x], [y]) => under(y.id).length - under(x.id).length);
        for (const [e, boss] of below) { seen.add(e); take(e, boss?.rank === 'head' ? leads : boss?.under ?? [], boss?.boss?.under ?? [], rows, anywhere, spare); }
        next = below.map(([e]) => e);
      }
      for (const e of staff) if (!seen.has(e)) take(e, rows, anywhere, spare);
    });
    for (const q of here) q.department ??= deps[0]?.id ?? null;
  }
  return seated;
}
