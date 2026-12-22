// The rotunda and dome of the Texas State Capitol, at full size. Local coordinates: origin on the floor under the dome, entrance (the south front) toward +z.
const BAY = Math.PI / 10;
const near = (x, z, bx, bz, r) => (x - bx) ** 2 + (z - bz) ** 2 < r * r;
// how far a point is from the middle line of one of the two slanting passages, or Infinity beyond its ends
const S1 = [8.2 * Math.sin(BAY), 8.2 * Math.cos(BAY)], S2 = [3.69, 11.75], SL = Math.hypot(S2[0] - S1[0], S2[1] - S1[1]), SU = [(S2[0] - S1[0]) / SL, (S2[1] - S1[1]) / SL];
const slant = (x, z) => { const dx = Math.abs(x) - S1[0], dz = z - S1[1], t = dx * SU[0] + dz * SU[1]; return t < -.5 || t > SL ? Infinity : Math.abs(dx * SU[1] - dz * SU[0]); };
function open(x, z, m) {        // m: how much room to keep from walls and columns
  const r = Math.hypot(x, z); if (r < 8.62 - m) return true;
  const half = .86 - m * .8;
  if (z > 0 && z >= Math.abs(x)) {                         // south: three archways, then the foyer and the front doors
    if (z > 16.95 - m) return z <= 18.4 && Math.abs(x) < 1.5 - m;
    if (Math.abs(x) < half && z < 12) return true;
    if (z < 12 && slant(x, z) < half) return true;
    return z > 11.4 + m && Math.abs(x) < 5.95 - m && !near(Math.abs(x), z, 2.255, 14.08, .5 + m) && !near(Math.abs(x), z, 2.255, 12.07, .55 + m);
  }
  const [u, v] = Math.abs(x) > Math.abs(z) ? [z, Math.abs(x)] : [x, -z];     // east, west and north: an archway and a short corridor
  if (Math.abs(u) < half && v < 12) return true;
  return v > 11.4 + m && v < 17 - m && Math.abs(u) < 3.12 - m && !near(Math.abs(u), v, 2.347, 15.39, .43 + m);
}
export default {
  name: 'texas-capitol', glb: 'texas-capitol.glb', label: 'Texas State Capitol', what: 'the Texas State Capitol',
  entrance: { z: 17.8, width: 3 }, size: { x: 18, front: 17.8, back: 18, top: 91 }, room: 9.1,
  doors: [],
  inside(x, z) { return open(x, z, .3); },
  airy(x, z) { return open(x, z, .2); },
  ceiling(x, z) {
    const r = Math.hypot(x, z); if (r < 5.85) return 52;    // up through the galleries to the dome
    if (r < 8.7) return 4.9;                                // under the first gallery and its brackets
    return Math.max(Math.abs(x), Math.abs(z)) < 11.6 ? 3.7 : 3.5;
  },
  view: { x: 0, z: 7.6, look: 0, pitch: .1 },
  lights: [{ y: 34, power: 250, reach: 75 }, { y: 4.4, power: 62, reach: 30 }],
  credit: 'The Texas State Capitol is modelled from the measured drawings and photographs of the Historic American Buildings Survey, Library of Congress.'
};
