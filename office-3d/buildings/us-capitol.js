// The Rotunda and dome of the United States Capitol, at full size. Local coordinates: origin on the floor under the dome, entrance toward +z.
const STATUES = [-11.5, 11.5, 45, 78.5, 101.5, 135, 168.5, 191.5, 225, 258.5, 281.5].map(d => d * Math.PI / 180);
const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
const blocks = [...STATUES.map(a => [...at(a, 13.2), 1.15])];
export default {
  name: 'us-capitol', glb: 'us-capitol.glb', label: 'Leadership: U.S. Capitol Rotunda', what: 'the U.S. Capitol',
  entrance: { z: 21.9, width: 2.8 }, size: { x: 21, front: 21.9, back: 21, top: 79 }, room: 14.7,
  doors: [{ x: 21, z: 0, facing: Math.PI / 2, shut: 'DoorEast' }, { x: -21, z: 0, facing: -Math.PI / 2, shut: 'DoorWest' }],
  open: new Set(),              // doors that lead somewhere now: 'DoorEast', 'DoorWest'
  passage(x, z, half) { return (z > 0 && Math.abs(x) < half) || (Math.abs(z) < half && ((x > 0 && this.open.has('DoorEast')) || (x < 0 && this.open.has('DoorWest')))); },
  inside(x, z) {
    const r = Math.hypot(x, z); if (r > 13.95) return this.passage(x, z, .95);
    for (const [bx, bz, br] of blocks) if ((x - bx) ** 2 + (z - bz) ** 2 < br * br) return false;
    return r < 13.5 || Math.min(Math.abs(x), Math.abs(z)) < .95;
  },
  airy(x, z) {
    const r = Math.hypot(x, z); if (r > 13.6) return this.passage(x, z, 1.05) || (r < 14.3 && Math.min(Math.abs(x), Math.abs(z)) < 1.05);
    return !STATUES.some(a => { const [bx, bz] = at(a, 13.2); return Math.hypot(x - bx, z - bz) < .85; });
  },
  ceiling(x, z) { return Math.hypot(x, z) < 13.6 ? 44 : 3.6; },
  view: { x: 0, z: 12.6, look: 0, pitch: .12 },
  lights: [{ y: 33, power: 420, reach: 70 }, { y: 11, power: 240, reach: 40 }],
  credit: 'The Capitol paintings, carvings and dome are from photographs by the Architect of the Capitol.'
};
