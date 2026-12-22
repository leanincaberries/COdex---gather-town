// The shape of the building, as plain rules. Change this file and inside() in building.js when a room or hallway is added or moved.
//   inside(x, z)   may someone stand here? Used for walking and for the paths found by clicking.
//   airy(x, z)     may the camera float here? Like inside(), but it passes over desks and only stops at walls and piers.
//   ceiling(x, z)  how high the camera may rise here with the roof on, in metres.
//   BOUNDS         the square that holds every walkable spot, then the middle of the office
//                  and how far out the camera sits when the overview shows all of it.
import { colliders, inside as standing } from './building.js';
import { siteInside, siteCeiling, DIAGONALS } from './sites.js';

const APO = 15.24, Z0 = APO + 4.62, Z1 = Z0 + 30, HW = 14 * Math.sin(Math.PI / 8);        // the same measurements as in building.js
export const BOUNDS = { min: -112, max: 112, x: -24, z: 0, overview: 140 };
const OCT = Math.PI / 4;
const octagon = (x, z) => { const r = Math.hypot(x, z); let a = Math.atan2(x, z); a -= Math.round(a / OCT) * OCT; return [r, r * Math.cos(a), Math.abs(r * Math.sin(a))]; };
const inHall = (x, z, k) => { const t = k * Math.PI / 2; return [Math.abs(x * Math.cos(t) - z * Math.sin(t)), x * Math.sin(t) + z * Math.cos(t)]; };   // [from the hall's centre line, from the dome's centre]

const partition = (x, z) => { const [lx, lz] = inHall(x, z, 0); return lx > 1.35 && lx < HW + .5 && (Math.abs(lz - Z0 - 10) < .4 || Math.abs(lz - Z0 - 20) < .4); };   // the walls between the conference rooms
export const inside = (x, z) => standing(x, z) && !partition(x, z);
export function airy(x, z) {
  const [r, wall] = octagon(x, z);
  const f = siteInside(x, z, true); if (f !== undefined) return f;
  if (r < 2.3 || z < 0 && z > -3.8 && Math.abs(x) < 1.7) return false;                                                               // the high station in the middle of the reading room
  if (wall < APO - .6) return !colliders.some(c => { const d = Math.hypot(c.x, c.z); return d > 13 && d < 17 && Math.hypot(x - c.x, z - c.z) < c.r; });
  for (const k of [0, 1, 2, 3, ...DIAGONALS]) {
    const [lx, lz] = inHall(x, z, k);
    if (k === 0 && lx > 1.5 && lx < HW + .5 && (Math.abs(lz - Z0 - 10) < .3 || Math.abs(lz - Z0 - 20) < .3)) continue;
    if (lz > APO - 1 && lz < (k > 1 || k % 1 ? Z0 + .3 : Z1 + 1.2) && lx < (lz < Z0 + .3 ? .85 : HW - .95)) return true;
  }
  return false;
}
export function ceiling(x, z) {
  const c = siteCeiling(x, z); if (c !== undefined) return c;
  if (octagon(x, z)[1] < APO - .6) return 20;
  for (const k of [0, 1, 2, 3, ...DIAGONALS]) {
    const [lx, lz] = inHall(x, z, k);
    if (lz > 0 && lx < (k % 1 ? 2 : HW)) { if (lz < Z0 + .3) return 3.2; if (k === 0 && (Math.abs(lz - Z0 - 10) < .5 || Math.abs(lz - Z0 - 20) < .5)) return 4; return 5.6 + Math.sqrt(HW * HW - lx * lx) * .8; }
  }
  return 20;
}
