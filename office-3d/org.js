// Who sits where, and who is in charge. Change names, teams and team sizes here; the desks, labels, floor lines and cards follow.
//   Order of rank: You > the head of each section of the reading room > team leads > team members, and for the domes, which are
//   for later: You > the head of Leadership > the head of each other space > team leads > team members,
//   the same chain as "reports to" in the agent platform (company/).
import { SITES, world } from './sites.js';
export const RANKS = {
  head: { title: 'Head', color: '#8e1f2c', dot: '#c9973a', y: .31, chair: .98, box: [2.1, -1.6, 1.9], label: 3.75 },      // box: half width, front, back of what stands on the floor
  lead: { title: 'Team lead', color: '#24407e', dot: '#5b7fd0', y: .12, chair: .86, box: [1.25, -.92, 1.48], label: 2.55 },
  member: { title: 'Team member', color: '#3f7a5d', y: 0, chair: .75, box: [.5, -.33, 1] }
};
// The reading room comes first: each of its eight sections of desks is a department. Rename them here.
//   They run clockwise on the 2D map from just right of the top. at: where the section's sign hangs; color: its tint on the map
const SECTIONS = ['Section 1', 'Section 2', 'Section 3', 'Section 4', 'Section 5', 'Section 6', 'Section 7', 'Section 8'].map((name, i) => {
  const angle = Math.PI - (i + .5) * Math.PI / 4; return { key: 'library-' + (i + 1), name, teams: [`Team ${i + 1}A`, `Team ${i + 1}B`], room: 'rotunda', angle, at: [Math.sin(angle) * 9.05, Math.cos(angle) * 9.05], color: ['#d98c7a', '#dcae5c', '#b9b457', '#83b07a', '#6fb0a8', '#7ba0cf', '#a08ccb', '#cf8bb3'][i] };
});
export const SPACES = [
  ...SECTIONS,
  { key: 'leadership', name: 'Leadership', teams: ['Team A', 'Team B'], first: true },
  { key: 'texas', name: 'Texas Capitol', teams: ['Team C', 'Team D'] },
  { key: 'kentucky', name: 'Kentucky Capitol', teams: ['Team E', 'Team F'] },
  { key: 'pantheon', name: 'Pantheon', teams: ['Team G', 'Team H'] },
  { key: 'east', name: 'Desk hall', teams: ['Team I', 'Team J'] }
];
// Every space is arranged as an org chart, seen from its entrance: the head at the back, two leads in front of them, and in front
// of each lead a row of desks for the team. Everyone faces the entrance.
//   head, leads, rows: how far from the middle of the room each rank stands, toward the entrance (in a hall: from its far end)
//   first, step: where a team's row begins, from the centre line outward, and the distance between desks; size: desks in a row
const Z0 = 15.24 + 4.62, Z1 = Z0 + 30;
const PLANS = {
  leadership: { head: -8.6, leads: -3.6, rows: [1.2], first: 1.5, step: 1.5, size: 5 },
  texas: { head: -5.95, leads: -2.05, rows: [1.75], first: 1.15, step: 1.25, size: 5 },
  kentucky: { head: -6, leads: -2.25, rows: [1.75], first: 2.35, step: 1.2, size: 4 },              // Lincoln stands in the middle
  pantheon: { head: -12, leads: -6, rows: [-.5], first: 1.8, step: 1.7, size: 5 },
  east: { hall: 1, head: 1.7, leads: 6.2, rows: [10.6, 13.2], first: 1.45, step: 1.4, size: 3 }     // two shorter rows, because the hall is narrow
};

// The reading room's own desks, as blender/build.py makes them: three curved desks one behind the other in each section, from the
// middle of the room outward. The head has the first, the two leads the second, the teams both sides of the last. All but the
// inner side of the last desk look toward the middle. inner, outer: the desk's edges; chair: how far out its chairs stand
export const DESKS = [{ inner: 6, outer: 7.3, chair: 7.55 }, { inner: 8.27, outer: 9.83, chair: 10.05 }, { inner: 10.77, outer: 12.33, chair: 12.55, near: 10.55 }];
export const span = d => Math.PI / 8 - 1.08 / [6.5, 9.05, 11.55][DESKS.indexOf(d)];      // half the angle a desk covers

export const seats = [], lines = [];       // seats: every position; lines: { frame, rank, from, to }
for (const s of SECTIONS) {
  const spot = (a, r) => [Math.sin(s.angle + a) * r, Math.cos(s.angle + a) * r], frame = { x: 0, z: 0, rot: 0 }, line = (rank, ...pts) => { for (let i = 1; i < pts.length; i++) lines.push({ frame, rank, from: spot(...pts[i - 1]), to: spot(...pts[i]) }); };
  const seat = (rank, a, r, boss, team, name, out) => { const [x, z] = spot(a, r + (out ? 1 : -1) * RANKS[rank].chair), q = { rank, space: s, team, boss, x, z, rot: s.angle + a + (out ? Math.PI : 0), y: 0, desk: false, under: [], name }; if (boss) boss.under.push(q); seats.push(q); return q; };
  const step = span(DESKS[1]) / 2, gap = span(DESKS[2]) / 3, [d0, d1, d2] = DESKS, head = seat('head', 0, d0.chair, null, undefined, 'Head of ' + s.name);
  line('head', [0, 7.75], [0, 8.05]);
  s.teams.forEach((team, i) => {
    const sd = i ? 1 : -1, lead = seat('lead', sd * step, d1.chair, head, team, 'Lead of ' + team), at = [.5, 1.5, 2.5].map(n => sd * n * gap); let n = 0;
    line('head', [0, 8.05], [sd * step, 8.05], [sd * step, 9.85]); line('lead', [sd * step, 10.2], [sd * step, 10.3]); line('lead', [at[0], 10.3], [at[1], 10.3], [at[2], 10.3]);
    for (const a of at) { line('lead', [a, 10.3], [a, 12.4]); seat('member', a, d2.chair, lead, team, `${team} member ${++n}`); }
    for (const a of at) seat('member', a, d2.near, lead, team, `${team} member ${++n}`, true).who = null;      // spare desks, free until someone is hired
  });
}
let chief = null;       // the head of Leadership, whom the heads of the other domes report to
for (const s of SPACES) if (PLANS[s.key]) {
  const plan = PLANS[s.key], inHall = plan.hall !== undefined, frame = inHall ? { x: 0, z: 0, rot: plan.hall * Math.PI / 2 } : SITES.find(q => q.key === s.key);
  const depth = t => inHall ? Z1 - t : t;                                                            // both kinds of room: larger is nearer the entrance
  const seat = (rank, x, t, boss, team, n) => { const [wx, wz] = world(frame, x, depth(t)), q = { rank, space: s, team, boss, x: wx, z: wz, rot: frame.rot + (inHall ? 0 : Math.PI), under: [] }; q.name = rank === 'head' ? 'Head of ' + s.name : rank === 'lead' ? 'Lead of ' + team : team + ' member ' + n; if (boss) boss.under.push(q); seats.push(q); return q; };
  const line = (rank, x0, t0, x1, t1) => lines.push({ frame, rank, from: [x0, depth(t0)], to: [x1, depth(t1)] });
  const head = seat('head', 0, plan.head, chief), mid = plan.first + plan.step * (plan.size - 1) / 2, back = RANKS.lead.box[2], bar = (plan.head + 1.6 + plan.leads - back) / 2;
  if (s.first) chief = head; line('head', 0, plan.head + 1.55, 0, bar); line('head', -mid, bar, mid, bar);
  s.teams.forEach((team, i) => {
    const sd = i ? 1 : -1, lead = seat('lead', sd * mid, plan.leads, head, team); let n = 0, above = plan.leads + .9; line('head', sd * mid, bar, sd * mid, plan.leads - back);
    plan.rows.forEach((t, k) => {
      const chairs = t - RANKS.member.box[2], b = k ? (above + chairs) / 2 : (above + chairs) / 2, inner = plan.first, outer = plan.first + plan.step * (plan.size - 1), gap = inner + plan.step / 2;
      line('lead', sd * (k ? gap : mid), above, sd * (k ? gap : mid), b); line('lead', sd * inner, b, sd * outer, b);
      for (let j = 0; j < plan.size; j++) { const x = sd * (inner + j * plan.step); seat('member', x, t, lead, team, ++n); line('lead', x, b, x, chairs + .1); }
      above = b;
    });
  });
}
// the chair at the head of each conference table
export const chairs = [0, 1, 2].flatMap(n => [-1, 1].map(s => ({ x: s * 2.9, z: Z0 + 5 + n * 10 + 3.55, rot: 0 })));
// may nobody stand here, because a desk or its platform is in the way?
const spots = [...seats.filter(q => q.desk !== false).map(q => [q, ...RANKS[q.rank].box]), ...chairs.map(q => [q, .33, -.3, .35])];
export function taken(x, z) {
  for (const [q, w, front, back] of spots) { const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > 12) continue; const c = Math.cos(q.rot), n = Math.sin(q.rot), u = dx * c - dz * n, v = dx * n + dz * c; if (Math.abs(u) < w + .28 && v > front - .28 && v < back + .28) return true; }
  return false;
}
