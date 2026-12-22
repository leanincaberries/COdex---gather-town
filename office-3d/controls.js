// How a visitor moves: walking, looking, zooming, clicking, and the Go to list.
// The buildings are in building.js; the rules for where one may stand are in rooms.js.
//
// There is one camera and one zoom. Zooming runs in one unbroken line through three views:
//   eyes      you see through your own eyes, and zooming further in magnifies
//   follow    the camera trails behind you
//   overview  the roof lifts off and you look down on the whole office
// Beside them is the 2D view (plan.js), a flat floor plan. While it is open the 3D scene is not drawn.
// A click moves you there at once; only the keyboard walks.
import { THREE, $, canvas, renderer, scene, camera, roof, still, clickable, spinners, places, showCard, warm, loading } from './building.js';
import { inside, airy, ceiling, BOUNDS } from './rooms.js';
import { plan } from './plan.js';
import { RANKS } from './org.js';

const EYE = 1.7, FOV = 64, FOV_MIN = 26, NEAR = 2.2, FAR = 13, MAP_FAR = BOUNDS.overview * 2.4;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turn = a => Math.atan2(Math.sin(a), Math.cos(a));
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------- you ----------
const pos = V(0, EYE, 0), vel = V(); let heading = 0, stride = 0;
const me = new THREE.Group(), legs = [], arms = []; scene.add(me);
{
  const m = c => new THREE.MeshStandardMaterial({ color: c, roughness: .8 }), put = (geo, mat, x, y, z, to = me) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); to.add(o); return o; };
  const coat = m('#c8963e'), dark = m('#2c3046'), skin = m('#d9a77c');
  put(new THREE.CapsuleGeometry(.21, .42, 4, 12), coat, 0, 1.12, 0); put(new THREE.SphereGeometry(.15, 16, 12), skin, 0, 1.62, 0); put(new THREE.SphereGeometry(.162, 16, 10, 0, Math.PI * 2, 0, Math.PI * .56), m('#3a2a22'), 0, 1.64, .015);
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * .1, .84, 0); me.add(leg); legs.push(leg); put(new THREE.CapsuleGeometry(.085, .56, 3, 8), dark, 0, -.38, 0, leg); put(new THREE.BoxGeometry(.14, .09, .27), dark, 0, -.79, -.05, leg);
    const arm = new THREE.Group(); arm.position.set(s * .27, 1.36, 0); me.add(arm); arms.push(arm); put(new THREE.CapsuleGeometry(.058, .4, 3, 8), coat, 0, -.24, 0, arm); put(new THREE.SphereGeometry(.06, 8, 6), skin, 0, -.52, 0, arm);
  }
  const shade = put(new THREE.CircleGeometry(.42, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .28, depthWrite: false }), 0, .03, 0); shade.rotation.x = -Math.PI / 2;
}
// a pin that shows where you are from far above
const pin = (() => {
  const c = document.createElement('canvas'); c.width = 176; c.height = 152; const g = c.getContext('2d');
  g.fillStyle = '#c8322b'; g.beginPath(); g.roundRect(4, 4, 168, 104, 36); g.moveTo(62, 104); g.lineTo(88, 148); g.lineTo(114, 104); g.fill(); g.fillStyle = '#fff'; g.font = '700 60px "DM Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('You', 88, 59);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false })); s.center.set(.5, 0); s.renderOrder = 5; scene.add(s); return s;
})();
// a ring on the floor under the pointer: where a click would put you
const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd873', transparent: true, opacity: .9, depthWrite: false })); ring.visible = false; ring.renderOrder = 4; scene.add(ring);
for (const [r0, r1] of [[.24, .3], [.42, .48]]) { const edge = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a1c10', transparent: true, opacity: .75, depthWrite: false })); edge.renderOrder = 4; ring.add(edge); }
const signs = []; scene.traverse(o => { if (o.isSprite && o !== pin) signs.push([o, o.scale.clone()]); });

// ---------- the camera ----------
// want is where the camera is heading, now is where it is. dist 0 means seeing through your own eyes.
const want = { dist: 5.5, fov: FOV, yaw: 0, pitch: -.12, tilt: 1.08, focus: V() }, now = { dist: 5.5, fov: FOV, pitch: -.12, focus: V() };
// shift and swing are what is left of a glide: the camera starts where it was and they fade to nothing, so a jump or a change of view never cuts
const shift = V(); let swing = 0, spin = 0; const fling = { x: 0, y: 0, t: 0 };
const aimYaw = a => { swing = turn(swing + want.yaw - a); want.yaw = a; };
let flat = false, roofPick = false, lookedAt = -1e9, clock = 0, reach = 5.5, fresh = 2, pinned = true;   // pinned: the overview stays centred on you until you drag it
const view = () => want.dist === 0 ? 'eyes' : want.dist <= FAR ? 'follow' : 'overview';
const HELP = {
  eyes: 'Drag to look around. Click the floor to jump there, or walk with the arrow keys or WASD. Scroll in to magnify, out to step back.',
  follow: 'Click where you want to be and you are there. Or walk with the arrow keys or WASD. Drag to look around. Scroll to zoom.',
  overview: 'Drag to move the map, right-drag to turn it. Click a spot to jump there. Scroll in to return to yourself.',
  plan: 'Click a room, its name or any spot to jump there. Click a person to see their role. Drag to move the map, scroll to zoom.'
};
let shown = '';
function refresh() {
  const v = view(), up = v !== 'overview' || roofPick; if (roof.visible !== up) { roof.visible = up; ring.visible = false; renderer.shadowMap.needsUpdate = true; }
  $('#roof').setAttribute('aria-pressed', roofPick);
  $('#in').disabled = v === 'eyes' && want.fov <= FOV_MIN; $('#out').disabled = want.dist >= MAP_FAR;
  if (flat) [$('#in').disabled, $('#out').disabled] = plan.atEnds;
  const n = flat ? 'plan' : v; if (n === shown) return; shown = n; for (const b of ['eyes', 'follow', 'overview', 'plan']) $(b === 'plan' ? '#flat' : '#' + b).setAttribute('aria-pressed', b === n); $('#help').textContent = HELP[n]; $('#roof').hidden = n !== 'overview';
}
const whole = () => Math.min(MAP_FAR / 1.4, BOUNDS.overview * Math.max(1, 1.5 / camera.aspect));   // far enough to see all of it, also on a narrow screen
function setFlat(on) {
  if (on === flat) { if (on) { plan.fit(); refresh(); } return; } flat = on; try { localStorage.setItem('office-2d', on ? '1' : ''); } catch {}
  stop(); fresh = 2; if (on) { plan.show(); plan.follow(pos, performance.now(), true); } else { plan.hide(); want.yaw = view() === 'overview' ? 0 : heading; swing = 0; if (view() === 'overview') pinned = true; placeCamera(0, true); } refresh();
}
function setView(v) {
  if (v === 'plan') return setFlat(true); if (flat) { setFlat(false); if (v === view() && v !== 'overview') return; }
  if (v === view() && v !== 'overview') { want.fov = FOV; if (v === 'follow') want.dist = 5.5; return refresh(); }
  stop(); if (view() === 'overview') aimYaw(heading); want.fov = FOV; if (v === 'eyes') { want.dist = 0; if (view() === 'overview') want.pitch = 0; }
  if (v === 'follow') { want.dist = 5.5; want.pitch = -.12; }
  if (v === 'overview') { aimYaw(0); roofPick = false; want.dist = whole(); want.tilt = 1.08; pinned = false; want.focus.set(BOUNDS.x, 0, BOUNDS.z); } refresh();
}
// f above 1 zooms out, below 1 zooms in. at is the floor under the pointer, which the overview zooms towards.
// one: part of the same scroll or pinch as the last call. A single scroll in stops at your own eyes and does not run on into magnifying.
let endedAt = 'none';
function zoom(f, at, one) {
  if (flat) { plan.zoom(f); return refresh(); }
  const v = view(), d = want.dist; if (!one) endedAt = 'none'; fling.x = fling.y = 0;
  if (v === 'eyes') {
    if (f < 1) { if (endedAt !== 'eyes') want.fov = Math.max(FOV_MIN, want.fov * f); }
    else if (want.fov < FOV - .5) want.fov = Math.min(FOV, want.fov * f); else { want.fov = FOV; want.dist = NEAR * Math.max(f, 1.01); want.pitch = Math.min(want.pitch, -.05); endedAt = 'none'; }
  } else {
    const n = Math.min(MAP_FAR, d * f);
    if (n < NEAR) { want.dist = 0; endedAt = 'eyes'; }
    else if (v === 'follow') { want.dist = n; if (n > FAR) { want.tilt = 1.08; pinned = true; } }
    else if (n <= FAR) { want.dist = n; want.pitch = -.3; pinned = true; }                                      // back down to yourself
    else { if (at && f < 1) { pinned = false; want.focus.lerp(at, 1 - n / d); } want.dist = n; if (roofPick && n < BOUNDS.overview * .8) setRoof(false); }
  }
  refresh();
}
function look(dx, dy) {
  lookedAt = clock; want.yaw += dx;
  if (view() === 'overview') want.tilt = clamp(want.tilt + dy, .3, 1.5); else { const was = want.pitch; want.pitch = clamp(was + dy, view() === 'eyes' ? -1.3 : -1.1, 1.4); now.pitch += want.pitch - was; }   // up and down answer the hand as directly as left and right
}
const dir = V(), pivot = V();
function placeCamera(dt, snap) {
  const over = view() === 'overview', k = r => snap || still.matches ? 1 : 1 - Math.exp(-dt * r);
  if (over && pinned) want.focus.set(pos.x, 0, pos.z); want.focus.y = over && roofPick ? BOUNDS.overview * .25 : 0;   // with the roof on, look at the domes and not the floor
  // ease the zoom by proportion, so it feels the same near and far
  const a = Math.log(now.dist + .4), b = Math.log(want.dist + .4); now.dist = Math.max(0, Math.exp(a + (b - a) * k(11)) - .4); if (Math.abs(now.dist - want.dist) < .01) now.dist = want.dist;
  // close to the floor the overview looks almost straight down, so a tall wall never hides you
  const steep = clamp(want.tilt + .4 * (1 - clamp((want.dist - FAR) / 50, 0, 1)), .3, 1.5);
  now.pitch += ((over ? -steep : want.pitch) - now.pitch) * k(over || now.dist > FAR + 2 ? 8 : 14); now.fov += (want.fov - now.fov) * k(12);
  const lift = Math.min(.4, now.dist * .1); pivot.set(pos.x, pos.y + lift, pos.z); if (over) pivot.copy(want.focus);
  if (snap) { shift.set(0, 0, 0); swing = 0; } else if (over) shift.copy(now.focus).sub(pivot); shift.multiplyScalar(1 - k(10)); swing *= 1 - k(8); if (shift.lengthSq() < 1e-6) shift.set(0, 0, 0); if (Math.abs(swing) < 1e-4) swing = 0;
  now.focus.copy(pivot).add(shift); const yaw = want.yaw + swing;
  dir.set(-Math.sin(yaw) * Math.cos(now.pitch), Math.sin(now.pitch), -Math.cos(yaw) * Math.cos(now.pitch));
  // keep the trailing camera inside the room: pull in at once, drift back out gently
  let d = now.dist; if (!over) d *= clamp(1 - Math.max(0, now.pitch - .1) * 1.6, 0, 1);   // looking up at a dome closes in, so your own back is not in the way
  if (!over && d <= FAR + 2) { const free = clear(now.focus, d); reach = snap ? free : reach + (free - reach) * k(free < reach ? 16 : 4); d = Math.min(d, reach); } else reach = d;
  camera.position.copy(now.focus).addScaledVector(dir, -d); camera.rotation.set(now.pitch, yaw, 0, 'YXZ'); camera.updateMatrixWorld();
  const near = clamp(d * .02, .1, 4);   // far away, a deeper near edge keeps flat floors from flickering through each other
  if (Math.abs(camera.fov - now.fov) > .01 || Math.abs(camera.near - near) > near * .05) { camera.fov = now.fov; camera.near = near; camera.far = 2000; camera.updateProjectionMatrix(); }
  me.visible = d > 1.8; pin.visible = d > 14; const s = d * .042; pin.scale.set(s * 1.16, s, 1); pin.position.set(pos.x, pos.y + .5, pos.z);
  const big = Math.max(1, d / 24); for (const [o, base] of signs) o.scale.copy(base).multiplyScalar(o.userData.near ? Math.min(big, 1.2) : big);
}
// how far back the camera can go. It also feels a little to each side, so it starts to close in before a pillar is right behind you
const clearAt = (from, d, a) => { const c = Math.cos(a), n = Math.sin(a), x = from.x - (dir.x * c + dir.z * n) * d, y = from.y - dir.y * d, z = from.z - (dir.z * c - dir.x * n) * d; return y > .4 && y < ceiling(x, z) - .4 && airy(x, z); };
function along(from, far, a) {
  for (let d = .2; d <= far + .35; d += .2) if (!clearAt(from, d, a)) { let lo = d - .2, hi = d; for (let i = 0; i < 6; i++) { const m = (lo + hi) / 2; if (clearAt(from, m, a)) lo = m; else hi = m; } return Math.max(0, lo - .35); }
  return far;
}
function clear(from, far) {
  let best = along(from, far, 0); for (const a of [.08, .16, .24]) for (const s of [-1, 1]) { const side = along(from, far, a * s); if (side < best) best = Math.min(best, side + (far - side) * (a / .28)); }
  return best;
}

// ---------- finding a way round the desks ----------
const CELL = .4, N = Math.ceil((BOUNDS.max - BOUNDS.min) / CELL); let grid = null;
const at = i => BOUNDS.min + (i + .5) * CELL, cellOf = v => clamp(Math.floor((v - BOUNDS.min) / CELL), 0, N - 1);
function free(i, j) { if (i < 0 || j < 0 || i >= N || j >= N) return false; const n = i * N + j; return (grid[n] ||= inside(at(i), at(j)) ? 1 : 2) === 1; }
const straight = (a, b) => { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / .12); for (let i = 1; i <= n; i++) if (!inside(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
// the shortest path to a spot, or to the nearest spot that can be reached
function route(to) {
  grid ||= new Uint8Array(N * N); const start = { x: pos.x, z: pos.z }; if (inside(to.x, to.z) && straight(start, to)) return [{ x: to.x, z: to.z }];
  let si = cellOf(pos.x), sj = cellOf(pos.z); if (!free(si, sj)) { let best = 1e9, bi = si, bj = sj; for (let i = si - 4; i <= si + 4; i++) for (let j = sj - 4; j <= sj + 4; j++) if (free(i, j)) { const d = Math.hypot(at(i) - pos.x, at(j) - pos.z); if (d < best) { best = d; bi = i; bj = j; } } si = bi; sj = bj; }
  const cost = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), h = n => Math.hypot(at(n / N | 0) - to.x, at(n % N) - to.z), heap = [];
  const push = (f, n) => { let i = heap.push([f, n]) - 1; while (i && heap[(i - 1) >> 1][0] > f) { heap[i] = heap[(i - 1) >> 1]; i = (i - 1) >> 1; } heap[i] = [f, n]; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top[1]; };
  const s = si * N + sj; cost[s] = 0; push(h(s), s); let end = s, near = h(s);
  while (heap.length) {
    const n = pop(); if (done[n]) continue; done[n] = 1; const hn = h(n); if (hn < near) { near = hn; end = n; } if (hn < CELL * .75) break; const i = n / N | 0, j = n % N;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b || !free(i + a, j + b) || a && b && !(free(i + a, j) && free(i, j + b))) continue; const m = (i + a) * N + j + b, c = cost[n] + Math.hypot(a, b) * CELL; if (c < cost[m] - 1e-6) { cost[m] = c; from[m] = n; push(c + h(m), m); } }
  }
  const pts = []; for (let n = end; n !== -1; n = from[n]) pts.push({ x: at(n / N | 0), z: at(n % N) }); pts.reverse(); if (inside(to.x, to.z) && Math.hypot(to.x - pts.at(-1).x, to.z - pts.at(-1).z) < CELL * 1.5) pts.push({ x: to.x, z: to.z });
  const out = []; let a = start, i = 0; while (i < pts.length) { let j = pts.length - 1; while (j > i && !straight(a, pts[j])) j--; out.push(a = pts[j]); i = j + 1; } return out;   // cut the corners
}

// ---------- moving ----------
const held = new Set();
const KEYS = { w: 'fwd', arrowup: 'fwd', s: 'back', arrowdown: 'back', a: 'left', d: 'right', arrowleft: 'left', arrowright: 'right', q: 'turnL', e: 'turnR' };
const on = k => [...held].some(h => KEYS[h] === k) ? 1 : 0;
// be there at once: at the spot itself, or at the nearest one that can be reached. face, if given, is what to look at on arrival
function jumpTo(p, face) {
  if (pos.y > 3) down(); const e = route(p).at(-1); if (!e) return; stop(); const x0 = pos.x, z0 = pos.z; pos.x = e.x; pos.z = e.z; ring.visible = false;
  // to a spot in plain sight you are moved at once and the camera glides after you; anywhere else is a clean cut
  if (!face && !flat && view() !== 'overview' && !still.matches && Math.hypot(e.x - x0, e.z - z0) < 22 && sight(x0, z0, e.x, e.z)) { shift.x += x0 - e.x; shift.z += z0 - e.z; return; }
  if (face) want.yaw = Math.atan2(pos.x - face.x, pos.z - face.z); heading = want.yaw; arrive();
}
const sight = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .4); for (let i = 1; i < n; i++) if (!airy(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n)) return false; return true; };
function arrive() {
  lookedAt = clock; if (flat) return plan.follow(pos, performance.now(), true); if (view() === 'overview') return;
  placeCamera(0, true); if (!still.matches) canvas.animate([{ opacity: .6 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' });
}
function stop() { vel.set(0, 0, 0); spin = fling.x = fling.y = 0; }
function down() { const [x, z] = places.rotunda; pos.set(x, EYE, z); }   // from the gallery back to the floor
function move(dt) {
  const v = flat ? 'plan' : view(); let fx = on('right') - on('left'), fz = on('fwd') - on('back'), turning = on('turnL') - on('turnR'), tx = 0, tz = 0;
  if (v === 'eyes') { const arrows = (held.has('arrowleft') ? 1 : 0) - (held.has('arrowright') ? 1 : 0); if (arrows) { turning += arrows; fx += arrows; } }   // through your own eyes, left and right arrows turn your head
  if (v === 'plan') { turning = 0; want.yaw = 0; }   // on the flat map, up is always up
  let rate = clamp(turning, -1, 1) * 1.9; if (v === 'follow' && fx) rate -= fx * (fz ? 1.1 : .8);   // the camera swings round as you turn
  spin += (rate - spin) * (1 - Math.exp(-dt * 12)); if (Math.abs(spin) < .002) spin = 0; if (spin && v !== 'plan') want.yaw += spin * dt;
  const vast = ceiling(pos.x, pos.z) > 25 ? 1.6 : 1;   // longer strides in a basilica
  const speed = (held.has('shift') ? 11 : 5.5) * vast, s = Math.sin(want.yaw), c = Math.cos(want.yaw);
  if (fx || fz) {
    if (pos.y > 3) down(); if (v === 'overview') pinned = true; want.fov = FOV; const n = Math.hypot(fx, fz); tx = (-s * fz + c * fx) / n * speed; tz = (-c * fz - s * fx) / n * speed;
  }
  const ease = 1 - Math.exp(-dt * (fx || fz ? 12 : 16)); vel.x += (tx - vel.x) * ease; vel.z += (tz - vel.z) * ease;
  let sp = Math.hypot(vel.x, vel.z); if (sp < .05) { vel.set(0, 0, 0); sp = 0; }
  if (sp) {
    const dx = vel.x * dt, dz = vel.z * dt, steps = Math.ceil(sp * dt / .15), x0 = pos.x, z0 = pos.z;
    for (let i = 0; i < steps; i++) for (const t of [0, .4, -.4, .8, -.8, 1.2, -1.2]) { const r = Math.cos(t) / steps, x = pos.x + (dx * Math.cos(t) - dz * Math.sin(t)) * r, z = pos.z + (dx * Math.sin(t) + dz * Math.cos(t)) * r; if (inside(x, z)) { pos.x = x; pos.z = z; break; } }   // slide along whatever is in the way
    const went = Math.hypot(pos.x - x0, pos.z - z0) / dt; if (went < .3) sp = 0; else { stride += went * dt * 3.1; sp = went; }
    if (went > .3) heading += turn(Math.atan2(-vel.x, -vel.z) - heading) * (1 - Math.exp(-dt * 14));
  }
  if (sp && flat) plan.follow(pos, 0); if (v === 'eyes') heading = want.yaw;
  const swing = Math.min(.75, sp * .11), w = Math.sin(stride); legs[0].rotation.x = w * swing; legs[1].rotation.x = -w * swing; arms[0].rotation.x = -w * swing * .8; arms[1].rotation.x = w * swing * .8;
  me.position.set(pos.x, pos.y - EYE + Math.abs(Math.cos(stride)) * .035 * Math.min(1, sp), pos.z); me.rotation.y = heading;
}

// ---------- keyboard ----------
const typing = e => e.target.closest?.('input,textarea,select,[contenteditable]');
addEventListener('keydown', e => {
  if (e.key === 'Meta') held.clear();   // a Mac does not say when a key is let go while Cmd is down
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
  if (KEYS[k] || k === 'shift') { held.add(k); if (k !== 'shift') e.preventDefault(); }
  else if (k === '+' || k === '=') zoom(.8); else if (k === '-' || k === '_') zoom(1.25); else if (k === '1') setView('eyes'); else if (k === '2') setView('follow'); else if (k === '3') setView('overview'); else if (k === '4') setView('plan'); else if (k === 'escape') { showCard(null); stop(); }
});
addEventListener('keyup', e => held.delete(e.key.toLowerCase())); addEventListener('blur', () => held.clear()); document.addEventListener('focusin', e => { if (typing(e)) held.clear(); });

// ---------- mouse, trackpad and touch ----------
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), ground = new THREE.Plane(V(0, 1, 0), 0);
const aim = e => { const r = canvas.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ptr, camera); };
const agentUnder = e => {
  aim(e); const hit = ray.intersectObjects(clickable, true)[0]; let o = hit?.object; while (o && !o.userData.agent) o = o.parent;
  if (o && view() !== 'overview') { const c = camera.position, d = Math.hypot(hit.point.x - c.x, hit.point.z - c.z), k = Math.max(0, 1 - 1.2 / d); if (d > 1.2 && !sight(c.x, c.z, c.x + (hit.point.x - c.x) * k, c.z + (hit.point.z - c.z) * k)) return; }   // not through a wall
  return o;
};
const floorUnder = e => { aim(e); const p = ray.ray.intersectPlane(ground, V()); return p && p.distanceTo(camera.position) < 400 ? p : null; };
// where a click on the view would send you: the floor there, or the foot of the wall in front of it
function spot(e) {
  const p = floorUnder(e); if (view() === 'overview') return roofPick ? null : p; if (!p) return null;
  const c = camera.position, n = Math.ceil(c.distanceTo(p) / .2); let last = null; for (let i = 0; i <= n; i++) { const x = c.x + (p.x - c.x) * i / n, z = c.z + (p.z - c.z) * i / n; if (!airy(x, z)) { if (last) return last; } else last = V(x, 0, z); } return p;
}
function open(a) {
  if (!dispatchEvent(new CustomEvent('office:open', { detail: a, cancelable: true }))) return;
  showCard(a); const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Go to ' + a.name; $('#card dl').after(b);
  b.onclick = () => { const r = RANKS[a.rank], out = r.box[1] - 1.1, s = Math.sin(a.rot), c = Math.cos(a.rot); jumpTo({ x: a.x + s * out, z: a.z + c * out }, { x: a.x + s * r.chair, z: a.z + c * r.chair }); };   // stand before the desk, facing them
}
const fingers = new Map(); let drag = null, pinch = null, hover = null;
function point() {   // once a frame at most, however often the mouse reports
  const e = hover; hover = null; if (!e || drag || flat) return; const a = agentUnder(e), p = a ? null : spot(e); canvas.classList.toggle('point', !!a);
  ring.visible = !!p && inside(p.x, p.z); if (ring.visible) { ring.position.set(p.x, .05, p.z); ring.scale.setScalar(clamp(camera.position.distanceTo(p) / 9, .8, 14)); }
}
canvas.addEventListener('pointerleave', () => { hover = null; ring.visible = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.onpointerdown = e => { fling.x = fling.y = 0; ring.visible = false; fingers.set(e.pointerId, e); canvas.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, turn: e.button === 2 || e.button === 1 || e.shiftKey, moved: fingers.size > 1 || e.button > 0 }; if (fingers.size === 2) { pinch = grip(); endedAt = 'none'; } };
const grip = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), clientX: (a.clientX + b.clientX) / 2, clientY: (a.clientY + b.clientY) / 2 }; };
function slide(from, to) { const a = floorUnder(from), b = floorUnder(to); if (!a || !b) return; pinned = false; const m = b.sub(a); m.clampLength(0, 25); for (const f of [want.focus, now.focus]) f.sub(m); want.focus.x = clamp(want.focus.x, BOUNDS.min, BOUNDS.max); want.focus.z = clamp(want.focus.z, BOUNDS.min, BOUNDS.max); }
canvas.onpointermove = e => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, e);
  if (pinch && fingers.size === 2) { const g = grip(); if (g.d > 0 && pinch.d > 0) zoom(pinch.d / g.d, view() === 'overview' ? floorUnder(g) : null, true); if (view() === 'overview') slide(pinch, g); pinch = g; return; }
  if (!drag) { if (e.pointerType !== 'touch') hover = e; return; }
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > (e.pointerType === 'touch' ? 9 : 5)) drag.moved = true; if (!drag.moved) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y, prev = { clientX: drag.x, clientY: drag.y }; drag.x = e.clientX; drag.y = e.clientY; canvas.classList.add('drag');
  if (view() === 'overview' && !drag.turn) slide(prev, e); else { const k = .0045 * now.fov / FOV, gap = Math.max(8, e.timeStamp - fling.t) / 1000, m = Math.min(1, gap * 25); look(dx * k, dy * k); fling.x += (dx * k / gap - fling.x) * m; fling.y += (dy * k / gap - fling.y) * m; fling.t = e.timeStamp; }
};
const lift = e => { fingers.delete(e.pointerId); pinch = null; const d = drag; canvas.classList.remove('drag'); if (fingers.size) { const f = [...fingers.values()][0]; drag = { ...d, x: f.clientX, y: f.clientY, moved: true }; return null; } drag = null; return d; };
canvas.onpointercancel = lift;
canvas.onpointerup = e => { const d = lift(e); if (!d || d.moved) { if (e.timeStamp - fling.t > 60 || still.matches) fling.x = fling.y = 0; return; } const a = agentUnder(e); if (a) return open(a.userData.agent); const p = spot(e); if (p) jumpTo(p); };
let scrolled = 0;
canvas.addEventListener('wheel', e => { e.preventDefault(); const one = e.timeStamp - scrolled < 220; scrolled = e.timeStamp; const px = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1); zoom(Math.exp(clamp(px, -120, 120) * (e.ctrlKey ? .01 : .0018)), view() === 'overview' ? floorUnder(e) : null, one); }, { passive: false });

plan.listen({ place: n => goTo(n), agent: open, spot: p => jumpTo(p) }); $('#plan').addEventListener('wheel', refresh); $('#plan').addEventListener('contextmenu', e => e.preventDefault());

// ---------- the bar ----------
$('#flat').onclick = () => setView('plan');
for (const v of ['eyes', 'follow', 'overview']) $('#' + v).onclick = () => setView(v);
$('#in').onclick = () => zoom(.7); $('#out').onclick = () => zoom(1.43);
function setRoof(v) {   // roof on steps back and looks from lower down, so the tallest dome fits; zooming in close lifts it off again
  if (v !== roofPick && view() === 'overview') { if (v) { pinned = false; want.focus.set(BOUNDS.x, 0, BOUNDS.z); want.dist = whole() * 1.4; want.tilt = .55; } else { want.tilt = 1.08; want.dist = Math.min(want.dist, whole()); } } roofPick = v; refresh();
} $('#roof').onclick = () => setRoof(!roofPick);
function goTo(name) {
  const [x, z, dx, dz, y = EYE] = places[name]; stop(); pos.set(x, y, z); if (y === EYE && view() === 'follow') for (let i = 0; i < 12 && inside(pos.x + dx * .3, pos.z + dz * .3); i++) { pos.x += dx * .3; pos.z += dz * .3; }   // step in, so the camera is not left behind in the doorway
   heading = want.yaw = Math.atan2(-dx, -dz); swing = 0; want.fov = FOV; lookedAt = clock;
  if (y > 3) want.dist = 0; if (flat) arrive(); else if (view() === 'overview') { pinned = true; want.dist = Math.min(want.dist, 40); } else { want.pitch = view() === 'eyes' ? places[name].pitch ?? ({ rotunda: .3, leadership: .28 }[name] || 0) : -.12; arrive(); } refresh();
}
{ // the list follows places: one with a label gets an entry, one that is gone loses it
  const list = $('#goto'); for (const o of [...list.options]) if (o.value && !places[o.value]) o.remove();
  for (const [name, p] of Object.entries(places)) if (p.label) { const old = [...list.options].find(o => o.value === name); if (old) old.textContent = p.label; else list.add(new Option(p.label, name)); }
}
$('#goto').onchange = e => { if (e.target.value) goTo(e.target.value); e.target.value = ''; canvas.focus(); };

// ---------- drawing ----------
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;   // nothing that casts a shadow moves, so draw the shadows once
// Sharpness: while things move the picture is only as sharp as this computer can draw smoothly; when they stop, one last picture is drawn at full sharpness.
const FULL = Math.min(devicePixelRatio || 1, 2); let sharp = Math.min(FULL, 1.5), shownAt = 0, paused = false, last = performance.now(), rest = 0, crisp = false, mapped = false;
function size(to = sharp) { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; shownAt = to; renderer.setPixelRatio(to); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); fresh = 2; }
const pace = { n: 0, sum: 0, before: 0, trial: false, fixed: -1e9 };
function keepPace(gap) {
  if (gap > .5) return; pace.sum += gap; if (++pace.n < 24) return; const avg = pace.sum / pace.n; pace.n = pace.sum = 0;
  if (pace.trial) { pace.trial = false; if (avg > pace.before * .92) { pace.fixed = clock; sharp = Math.min(FULL, sharp + .25); return size(); } }   // fewer dots did not help, so something else sets the pace (a power saver, say): keep the sharper picture
  if (avg > .021 && clock - pace.fixed > 40 && sharp > .75) { pace.before = avg; pace.trial = true; sharp = Math.max(.75, sharp - .25); size(); }
}
// draw only when the picture would differ from the last one
const seen = new Float64Array(24);
function changed() {
  const p = camera.position, q = camera.quaternion, v = [p.x, p.y, p.z, q.x, q.y, q.z, q.w, camera.fov, camera.near, me.position.x, me.position.y, me.position.z, me.rotation.y, stride, me.visible, pin.visible, roof.visible, ring.visible, ring.visible ? ring.position.x : 0, ring.visible ? ring.position.z : 0, legs[0].rotation.x]; let far = false;
  for (let i = 0; i < v.length; i++) if (Math.abs(seen[i] - v[i]) > 2e-5) { far = true; break; } if (far) v.forEach((x, i) => { seen[i] = x; }); return far;
}
function step(dt, draw = true, always = true) {
  clock += dt; move(dt); if (flat) { if (draw) plan.draw(pos, heading, performance.now()); return false; }
  if (!drag && (fling.x || fling.y)) { look(fling.x * dt, fling.y * dt); const f = Math.exp(-dt * 7); fling.x *= f; fling.y *= f; if (Math.hypot(fling.x, fling.y) < .02) fling.x = fling.y = 0; }
  placeCamera(dt); if (!draw) return false; point();
  if (renderer.shadowMap.needsUpdate) fresh = 2; const go = changed() || fresh > 0; if (fresh) fresh--; if (go || always) renderer.render(scene, camera); return go;
}
function tick(t) {
  requestAnimationFrame(tick); const gap = (t - last) / 1000; last = t; if (paused) return;
  if (crisp && (held.size || drag || fling.x || shift.lengthSq() || swing || now.dist !== want.dist)) { crisp = false; if (shownAt !== sharp) size(); }
  let left = clamp(gap, .001, .3); while (left > .034) { step(.033, false); left -= .033; } const drew = step(left, true, false);   // small steps, so walking keeps its speed when drawing is slow
  if (drew) { if (rest === 0 && shownAt === sharp && !loading.now) keepPace(gap); rest = 0; } else if (++rest === 90 && !flat && !mapped && !loading.now) { mapped = true; plan.show(); plan.hide(); }   // trace the floor plan while nothing else is going on, so the 2D map opens without a wait
  else if (rest === 24 && !flat && !crisp) { crisp = true; if (shownAt < FULL) { size(FULL); step(0); } }
}
renderer.domElement.addEventListener('webglcontextrestored', () => { fresh = 2; renderer.shadowMap.needsUpdate = true; });
goTo('rotunda'); size(); try { if (localStorage.getItem('office-2d')) setFlat(true); } catch {} const ro = new ResizeObserver(() => { size(shownAt || sharp); if (!paused && !flat) renderer.render(scene, camera); }); ro.observe(canvas);
$('#load').remove(); requestAnimationFrame(tick); warm(scene);

// for tests. 'walk' and 'fly' are the names the views had before.
window.__grand = {
  setMode(m) { setView(m === 'walk' ? 'eyes' : m === 'fly' ? 'overview' : m); if (m === 'fly') setRoof(true); placeCamera(0, true); }, setRoof, setView, goTo, zoom, jumpTo, focus: want.focus, plan, places, inside, airy, pos, step, camera,
  orbit: { get r() { return want.dist; }, set r(v) { want.dist = v; }, get p() { return Math.PI / 2 - want.tilt; }, set p(v) { want.tilt = Math.PI / 2 - v; } },
  get quality() { return { moving: sharp, now: shownAt, fixed: pace.fixed > 0 }; },
  dir: () => camera.getWorldDirection(V()).toArray(), look(y, p) { swing = 0; want.yaw = y; want.pitch = p; placeCamera(0, true); }, pause(v = true) { paused = v; fresh = 2; last = performance.now(); },
  get state() { return { view: flat ? 'plan' : view(), dist: now.dist, want: want.dist, fov: now.fov, yaw: want.yaw, reach, pos: pos.toArray(), roof: roof.visible, focus: now.focus.toArray() }; }
};
