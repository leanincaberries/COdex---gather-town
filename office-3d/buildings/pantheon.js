// The Pantheon in Rome at full size, as it looked in the 2nd century. Local coordinates: origin on the floor under the oculus, entrance (porch) toward +z.
const Q = Math.PI / 4;
const PORCH = []; for (const s of [-1, 1]) { for (const x of [2.45, 6.9, 11.35, 15.8]) PORCH.push([s * x, 53.4]); for (const x of [6.9, 15.8]) for (const z of [48.9, 44.4]) PORCH.push([s * x, z]); }
// the round room and its eight recesses; k = 0 is the entrance, 4 the apse. m is the space kept from walls and columns
function room(x, z, m) {
  const r = Math.hypot(x, z); if (r < 19.2 - m) return true; if (r > 26) return false;
  const k = Math.round(Math.atan2(x, z) / Q), a = k * Q, lx = Math.abs(x * Math.cos(a) - z * Math.sin(a)), lz = x * Math.sin(a) + z * Math.cos(a);
  if (k === 0) return lx < 4.2 - m;                                                   // out through the entrance
  if (k === 4 || k === -4) return lz < 21.6 - m && lx < 4.1 - m;                      // up to the great statue
  if (lx > 4.5 - m) return r < 19.4 - m;                                              // the small temple fronts between recesses
  if (Math.abs(k) === 2 && Math.hypot(lx, Math.max(0, lz - 22.3)) > 3.4 - m) return lz < 23 && (lx - 1.95) ** 2 + (lz - 22) ** 2 > (.75 + m) ** 2;
  return lz < 25.1 - m && (lx - 1.95) ** 2 + (lz - 22) ** 2 > (.75 + m) ** 2;
}
function porch(x, z, m) {                                                              // the passage, the bronze doors, then the porch
  const ax = Math.abs(x);
  if (z < 39) return z > 19 && ax < (Math.abs(z - 30.9) < .6 + m ? 2.2 : z > 28 && z < 31 ? 1.95 : 4.2) - m;
  if (z > 55.2 || ax > 16.9 - m || z < 39.2 + m) return ax < 4.2 - m && z < 56.6 && z > 38;
  for (const [cx, cz] of PORCH) if ((x - cx) ** 2 + (z - cz) ** 2 < (1 + m) ** 2) return false;
  return true;
}
export default {
  name: 'pantheon', glb: 'pantheon.glb', label: 'Pantheon', what: 'the Pantheon',
  entrance: { z: 55.6, width: 3 }, size: { x: 29, front: 55.6, back: 29, top: 44.3 }, room: 27, doors: [],
  inside(x, z) {
    if (z > 24) { if (Math.hypot(x, z) > 26 || Math.abs(x) < 4) return porch(x, z, .35); }
    return room(x, z, .35);
  },
  airy(x, z) { return z > 24 && (Math.hypot(x, z) > 26 || Math.abs(x) < 4) ? porch(x, z, .2) : room(x, z, .2); },
  ceiling(x, z) {
    const r = Math.hypot(x, z); if (r < 20.5) return Math.max(20, 21.65 + Math.sqrt(Math.max(0, 420 - r * r)) - 1);
    if (z > 39) return 13.4; if (z > 20 && Math.abs(x) < 4.5) return Math.abs(z - 30.9) < 1 ? 7 : 12.5 + Math.sqrt(Math.max(0, 18 - x * x)); return 10;
  },
  view: { x: 0, z: 10.5, look: 0, pitch: .1 },
  lights: [{ y: 23, power: 470, reach: 90 }, { y: 8.5, z: 46, power: 110, reach: 40 }],
  credit: 'The Pantheon is painted by code. Its colours follow G. P. Panini\'s painting of the interior, about 1734 (public domain).'
};
