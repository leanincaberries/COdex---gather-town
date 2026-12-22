// Where each famous building stands. Add one: put its model and module in buildings/, import it here and give it a line in SITES.
//   x, z   the spot of its local origin; rot turns its entrance (local +z) toward the hallway; hall is the hallway's length in metres and wall, if given, the height of its walls
import capitol from './buildings/us-capitol.js';
import texas from './buildings/texas-capitol.js';
import kentucky from './buildings/kentucky-capitol.js';
import pantheon from './buildings/pantheon.js';
const Z0 = 15.24 + 4.62;                                  // the outer wall of the reading room
export const edge = b => b.entrance.z > 21 ? b.entrance.z - .9 : b.entrance.z;      // where the hallway's floor meets the building's own
// a building off one of the reading room's diagonal sides, facing the dome: side 1 is southeast, -1 southwest, 3 northeast, -3 northwest
// (a new side also needs its doorway: HALLS in blender/build.py, and DIAGONALS below)
function diagonal(s, side) { const a = side * Math.PI / 4, d = Z0 + s.hall + edge(s.b); return { ...s, x: Math.sin(a) * d, z: Math.cos(a) * d, rot: a + Math.PI }; }
export const DIAGONALS = [.5, -.5];                       // the same sides in quarter turns, as inside() and rooms.js count them
export const SITES = [
  { key: 'leadership', b: capitol, x: 0, z: -52, rot: 0, hall: 52 - Z0 - 21 },
  diagonal({ key: 'texas', b: texas, hall: 12 }, 1),            // through the southeast alcove
  diagonal({ key: 'kentucky', b: kentucky, hall: 28, wall: 2.55, room: 10.2,
    lights: [{ y: 13, power: 150, reach: 40 }, { y: 36, power: 230, reach: 60 }] }, -1),      // through the southwest alcove; the hallway is lower because of the portico above, and long enough to clear the Pantheon's porch
  { key: 'pantheon', b: pantheon, x: -(Z0 + 8 + edge(pantheon)), z: 0, rot: Math.PI / 2, hall: 8 }      // west; keep it last, its square is wider than its porch
];
export const HALL = { half: 1.9, wall: 3.3 };
const local = (s, x, z) => { const c = Math.cos(s.rot), n = Math.sin(s.rot), dx = x - s.x, dz = z - s.z; return [dx * c - dz * n, dx * n + dz * c]; };
export const world = (s, x, z) => { const c = Math.cos(s.rot), n = Math.sin(s.rot); return [s.x + x * c + z * n, s.z - x * n + z * c]; };
export const toLocal = local;
// which building or hallway holds this spot: [site, local x, local z, in its hallway?]
export function siteAt(x, z) {
  for (const s of SITES) {
    const [lx, lz] = local(s, x, z), g = s.b.size, e = edge(s.b);
    if (Math.abs(lx) <= g.x && lz <= e && lz >= -g.back) return [s, lx, lz, false];
    if (Math.abs(lx) <= HALL.half && lz > e && lz < e + s.hall + 1) return [s, lx, lz, true];
  }
  return null;
}
export function siteInside(x, z, air) {                    // undefined: no building here, so ask the reading room and its halls
  const f = siteAt(x, z); if (!f) return undefined; const [s, lx, lz, hall] = f;
  if (hall) { const end = Math.min(lz - edge(s.b), edge(s.b) + s.hall - lz); return Math.abs(lx) < (end < .5 ? .8 : HALL.half - (air ? .5 : .65)); }
  return air ? s.b.airy(lx, lz) : s.b.inside(lx, lz);
}
export function siteCeiling(x, z) { const f = siteAt(x, z); if (!f) return undefined; return f[3] ? (f[0].wall ?? HALL.wall) + Math.sqrt(Math.max(0, HALL.half ** 2 - f[1] ** 2)) - .4 : f[0].b.ceiling(f[1], f[2]); }
