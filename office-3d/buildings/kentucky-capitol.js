// Kentucky State Capitol, Frankfort: rotunda and dome. Local coordinates in metres: origin on the floor under the dome,
// entrance facing +Z, floor at y = 0.
const D = 8.69, C = 9.82;                       // from the middle to the four main walls, and to the four canted walls
const DOOR = .62, HALL = 1.3, Z_IN = 19.7;      // half width you can walk in the doorway and in the entrance passage
const statues = [[1, 1], [1, -1], [-1, -1]].map(([x, z]) => [x * 8.82 * Math.SQRT1_2, z * 8.82 * Math.SQRT1_2]);   // McDowell, Barkley, Clay
const room = (x, z, m) => Math.max(Math.abs(x), Math.abs(z)) < D - m && (Math.abs(x) + Math.abs(z)) * Math.SQRT1_2 < C - m;
const passage = (x, z, m) => z > D - 1 && z <= Z_IN + .3 && Math.abs(x) < (z < 9.6 ? DOOR : HALL) - m;
const clear = (x, z) => Math.hypot(x, z) > 1.6 && !statues.some(([a, b]) => Math.hypot(x - a, z - b) < 1.15);

export default {
  name: 'kentucky-capitol', glb: 'kentucky-capitol.glb',
  label: 'Kentucky State Capitol',
  entrance: { z: Z_IN, width: 2.6 },
  size: { x: 20, front: 20.1, back: 16.9, top: 64.6 },
  doors: [],
  inside: (x, z) => passage(x, z, 0) || (room(x, z, .45) && clear(x, z)),
  airy: (x, z) => passage(x, z, 0) || (room(x, z, .4) && clear(x, z)),
  ceiling: (x, z) => z > D - .5 ? (z < 9.6 ? 3 : 3.7) : 40,
  view: { x: 4.4, z: 7, look: .33, pitch: .08 },
  lights: [{ y: 13, power: 500, reach: 40 }, { y: 36, power: 700, reach: 60 }],
  credit: "Kentucky State Capitol: nave murals by T. Gilbert White (about 1910), from photos by Riis2602 (CC BY-SA 4.0, cropped and colour corrected) and Daderot (CC0), Wikimedia Commons"
};
