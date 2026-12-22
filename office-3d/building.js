// A company office made of famous domes. The Main Reading Room of the Library of Congress is in the middle, three vaulted halls
// open from it, and a short hallway leads north to the U.S. Capitol Rotunda. Famous buildings are placed by sites.js; see BUILDINGS.md. A model of St. Peter's Basilica is kept in blender/st-peters, with the page code that placed it (page-*.js); it is not in the office.
// The reading room is a Blender model (reading-room.glb, built by blender/build.py); the halls and grounds are modelled here.
// Everything is modelled and textured by code. References: the Pantheon's dome and oculus,
// Bramante's and Raphael's barrel vaults (School of Athens), Michelangelo's Campidoglio pavement.
import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { mergeGeometries } from './BufferGeometryUtils.js';
import { RANKS, SPACES, seats, lines, chairs, taken } from './org.js';
import { SITES, HALL, edge, world, toLocal, siteInside, DIAGONALS } from './sites.js';

export const $ = s => document.querySelector(s), canvas = $('#view');
const still = matchMedia('(prefers-reduced-motion: reduce)');
try { await Promise.race([Promise.all([document.fonts.load('700 60px Cinzel'), document.fonts.load('600 56px "DM Sans"')]), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .78;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, .1, 900);
const roof = new THREE.Group(); scene.add(roof);

// ---------- textures, all painted on canvases ----------
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function tex(w, h, draw, rx = 1, ry = 1, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function veins(g, x, y, w, h, base, vein, n = 30) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < n * 4; i++) { g.fillStyle = `rgba(${rnd() < .5 ? '255,255,255' : '90,60,40'},${rnd() * .07})`; const s = (10 + rnd() * 60) * w / 512; g.beginPath(); g.ellipse(x + rnd() * w, y + rnd() * h, s, s * .5, rnd() * 3, 0, 7); g.fill(); }
  g.strokeStyle = vein; for (let i = 0; i < n; i++) { g.globalAlpha = .12 + rnd() * .3; g.lineWidth = .5 + rnd() * 1.8; g.beginPath(); let px = x + rnd() * w, py = y + rnd() * h; g.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (rnd() - .5) * w * .3; py += (rnd() - .3) * h * .25; g.lineTo(px, py); } g.stroke(); }
  g.restore(); g.globalAlpha = 1;
}
const CREAM = '#efe4cc', ROSSO = '#8e2f2b', VERDE = '#2f5d4e', GIALLO = '#d8a548', PORPH = '#5b1f33', NERO = '#26222c', AZURE = '#1c2f6b', GOLDC = '#e3b54f';
function frame(g, x, y, w, h, t, c) { g.fillStyle = c; g.fillRect(x, y, w, t); g.fillRect(x, y + h - t, w, t); g.fillRect(x, y, t, h); g.fillRect(x + w - t, y, t, h); }
function archPath(g, cx, base, half, rise) { g.beginPath(); g.moveTo(cx - half, base); g.lineTo(cx - half, base - rise); g.arc(cx, base - rise, half, Math.PI, 0); g.lineTo(cx + half, base); g.closePath(); }
function windowArt(g, cx, base, half, rise, glow) {
  archPath(g, cx, base, half + 10, rise); g.fillStyle = glow ? '#000' : GOLDC; g.fill();
  archPath(g, cx, base - 6, half, rise - 6); const l = g.createLinearGradient(0, base - rise - half, 0, base); l.addColorStop(0, glow ? '#ffe9b8' : '#fff6d8'); l.addColorStop(1, glow ? '#b98a4a' : '#e9d3a0'); g.fillStyle = l; g.fill();
  if (glow) return; g.strokeStyle = '#7a5a22'; g.lineWidth = 3; for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(cx + i * half / 2, base - 6); g.lineTo(cx + i * half / 2, base - rise - (i ? half * .85 : half)); g.stroke(); } for (let j = 1; j < 4; j++) { g.beginPath(); g.moveTo(cx - half, base - j * rise / 3.5); g.lineTo(cx + half, base - j * rise / 3.5); g.stroke(); }
}
const T = {};
T.marble = tex(512, 512, (g, w, h) => veins(g, 0, 0, w, h, CREAM, '#a08f78', 40), 2, 2);
T.giallo = tex(512, 512, (g, w, h) => veins(g, 0, 0, w, h, '#d9b06a', '#8a5a2a', 50), 2, 3);
T.flutes = tex(256, 8, (g, w, h) => { for (let i = 0; i < 16; i++) { const l = g.createLinearGradient(i * 16, 0, i * 16 + 16, 0); l.addColorStop(0, '#fff'); l.addColorStop(.5, '#444'); l.addColorStop(1, '#fff'); g.fillStyle = l; g.fillRect(i * 16, 0, 16, h); } }, 2, 1, false);
T.wood = tex(512, 512, (g, w, h) => { g.fillStyle = '#5a2f1b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${rnd() < .5 ? '30,12,6' : '150,90,50'},${.08 + rnd() * .18})`; g.lineWidth = 1 + rnd() * 2; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rnd() * 14 - 7, w * .6, y + rnd() * 14 - 7, w, y + rnd() * 8 - 4); g.stroke(); } });
function cofferArt(field) { return (g) => { g.fillStyle = '#eadcbb'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#b98a2e'; g.fillRect(12, 12, 232, 232); g.fillStyle = GOLDC; g.fillRect(16, 16, 224, 224); g.fillStyle = '#d9c9a2'; g.fillRect(26, 26, 204, 204); g.fillStyle = '#a8946a'; g.fillRect(42, 42, 172, 172); g.fillStyle = GOLDC; g.fillRect(54, 54, 148, 148); g.fillStyle = field; g.fillRect(58, 58, 140, 140); const l = g.createLinearGradient(58, 58, 198, 198); l.addColorStop(0, 'rgba(0,0,0,.45)'); l.addColorStop(.6, 'rgba(0,0,0,0)'); g.fillStyle = l; g.fillRect(58, 58, 140, 140); g.translate(128, 128); for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.fillStyle = i % 2 ? '#f6d977' : '#c9962b'; g.beginPath(); g.ellipse(0, -27, 12, 27, 0, 0, 7); g.fill(); } g.fillStyle = '#fff0b0'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill(); g.fillStyle = '#b07f1e'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill(); }; }
const cofferBump = (rx, ry) => tex(256, 256, g => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); [['#ccc', 12], ['#999', 26], ['#666', 42], ['#333', 56]].forEach(([c, i]) => { g.fillStyle = c; g.fillRect(i, i, 256 - 2 * i, 256 - 2 * i); }); g.fillStyle = '#888'; g.beginPath(); g.arc(128, 128, 40, 0, 7); g.fill(); }, rx, ry, false);
T.floorHall = tex(512, 512, (g, w, h) => {
  veins(g, 0, 0, w, h, '#eadfc6', '#a8977c', 30); g.strokeStyle = GIALLO; g.lineWidth = 6; g.strokeRect(0, 0, w, h);
  const dia = (cx, cy, s, c) => { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 4); veins(g, -s / 2, -s / 2, s, s, c, '#00000055', 8); g.strokeStyle = GIALLO; g.lineWidth = 5; g.strokeRect(-s / 2, -s / 2, s, s); g.restore(); };
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) dia(x, y, 190, ROSSO); dia(w / 2, h / 2, 190, VERDE);
  g.fillStyle = NERO; for (const [x, y] of [[w / 2, 0], [0, h / 2], [w, h / 2], [w / 2, h]]) { g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill(); } g.fillStyle = GIALLO; g.beginPath(); g.arc(w / 2, h / 2, 30, 0, 7); g.fill();
}, 4, 12);
T.floorRound = tex(2048, 2048, (g, w) => {
  const c = w / 2; veins(g, 0, 0, w, w, '#eadfc6', '#a8977c', 120); g.translate(c, c);
  const cols = [ROSSO, VERDE, NERO, GIALLO, PORPH];
  let b = 1000; g.fillStyle = PORPH; g.beginPath(); g.arc(0, 0, 1020, 0, 7); g.fill(); g.fillStyle = GIALLO; g.beginPath(); g.arc(0, 0, 1004, 0, 7); g.fill();
  for (let i = 0; i < 11; i++) { const a = b * .845, n = 48; for (let k = 0; k < n; k++) { const a0 = (k + i * .5) / n * Math.PI * 2, a1 = a0 + Math.PI * 2 / n; g.fillStyle = (k + i) % 2 ? '#efe6d0' : cols[i % cols.length]; g.beginPath(); g.arc(0, 0, b, a0, a1); g.arc(0, 0, a, a1 + Math.PI / n, a0 + Math.PI / n, true); g.closePath(); g.fill(); g.strokeStyle = 'rgba(40,25,15,.35)'; g.lineWidth = 2; g.stroke(); } b = a; }
  g.fillStyle = GIALLO; g.beginPath(); g.arc(0, 0, b + 6, 0, 7); g.fill(); g.fillStyle = '#efe6d0'; g.beginPath(); g.arc(0, 0, b - 4, 0, 7); g.fill();
  for (let i = 0; i < 16; i++) { g.rotate(Math.PI / 8); g.fillStyle = i % 2 ? ROSSO : VERDE; g.beginPath(); g.moveTo(0, -b + 8); g.lineTo(b * .16, -b * .4); g.lineTo(0, 0); g.lineTo(-b * .16, -b * .4); g.closePath(); g.fill(); }
  g.fillStyle = GIALLO; g.beginPath(); g.arc(0, 0, b * .3, 0, 7); g.fill(); g.fillStyle = PORPH; g.beginPath(); g.arc(0, 0, b * .25, 0, 7); g.fill();
});
function wallArt(glow) { return (g, w, h) => {
  if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); windowArt(g, w / 2, h * .46, w * .2, h * .2, true); return; }
  veins(g, 0, 0, w, h, CREAM, '#a08f78', 30);
  veins(g, 0, h * .84, w, h * .16, ROSSO, '#3a0f0f', 14); g.fillStyle = GIALLO; g.fillRect(0, h * .83, w, 8); g.fillRect(0, h * .985, w, 8);
  veins(g, w * .17, h * .52, w * .66, h * .27, VERDE, '#0c2a22', 12); frame(g, w * .17, h * .52, w * .66, h * .27, 8, GOLDC); frame(g, w * .2, h * .54, w * .6, h * .23, 4, '#efe6d0');
  g.fillStyle = GOLDC; g.beginPath(); g.arc(w / 2, h * .655, h * .1, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(w / 2, h * .655, h * .088, 0, 7); g.clip(); veins(g, w * .3, h * .5, w * .4, h * .3, PORPH, '#e8c8d0', 14); g.restore();
  windowArt(g, w / 2, h * .46, w * .2, h * .2, false);
  g.fillStyle = GIALLO; g.fillRect(0, 0, w, 10); g.fillStyle = AZURE; g.fillRect(0, 10, w, h * .05); g.fillStyle = GOLDC; for (let i = 0; i < 16; i++) { g.fillRect(i * w / 16 + 6, 16, w / 32, 6); g.fillRect(i * w / 16 + 6, 16, 5, 18); g.fillRect(i * w / 16 + 6 + w / 32, 28, w / 40, 6); } g.fillStyle = GIALLO; g.fillRect(0, 10 + h * .05, w, 8);
}; }
T.wall = tex(512, 640, wallArt(false), 6, 1); T.wallGlow = tex(512, 640, wallArt(true), 6, 1);
function pierArt(g, w, h) {
  veins(g, 0, 0, w, h, CREAM, '#a08f78', 60);
  veins(g, 0, h * .9, w, h * .1, ROSSO, '#3a0f0f', 20); g.fillStyle = GIALLO; g.fillRect(0, h * .895, w, 8);
  archPath(g, w / 2, h * .9, w * .19, h * .42); g.fillStyle = GOLDC; g.fill(); archPath(g, w / 2, h * .9, w * .17, h * .42); const l = g.createLinearGradient(w * .33, 0, w * .67, 0); l.addColorStop(0, '#3a2430'); l.addColorStop(.5, '#7a4a5a'); l.addColorStop(1, '#2c1a24'); g.fillStyle = l; g.fill();
  g.strokeStyle = 'rgba(240,200,120,.55)'; g.lineWidth = 4; for (let i = 0; i <= 10; i++) { const a = Math.PI + i * Math.PI / 10; g.beginPath(); g.moveTo(w / 2, h * .48); g.lineTo(w / 2 + Math.cos(a) * w * .17, h * .48 + Math.sin(a) * w * .17); g.stroke(); }
  for (const x of [.04, .74]) { veins(g, w * x, h * .3, w * .22, h * .52, x < .5 ? VERDE : VERDE, '#0c2a22', 14); frame(g, w * x, h * .3, w * .22, h * .52, 8, GOLDC); g.fillStyle = GOLDC; g.beginPath(); g.ellipse(w * (x + .11), h * .56, w * .075, h * .11, 0, 0, 7); g.fill(); g.save(); g.beginPath(); g.ellipse(w * (x + .11), h * .56, w * .065, h * .1, 0, 0, 7); g.clip(); veins(g, w * x, h * .4, w * .22, h * .3, PORPH, '#e8c8d0', 10); g.restore(); }
  for (const x of [.04, .3, .52, .74]) { veins(g, w * x, h * .08, w * .22, h * .16, x === .3 || x === .52 ? ROSSO : PORPH, '#f0d0c0', 8); frame(g, w * x, h * .08, w * .22, h * .16, 6, GOLDC); }
}
T.pier = tex(1024, 1024, pierArt);
T.books = tex(512, 512, (g, w, h) => { g.fillStyle = '#2a140c'; g.fillRect(0, 0, w, h); const C = ['#7a2424', '#254a3c', '#27406e', '#9a7430', '#553a66', '#c0aa80', '#5a2a1c', '#3c5a80', '#3f6a48', '#1e1e28']; for (let r = 0; r < 5; r++) { const top = r * h / 5 + 12, bh = h / 5 - 24; for (let x = 6; x < w - 8;) { const bw = 10 + rnd() * 16, hh = bh * (.72 + rnd() * .28); g.fillStyle = C[Math.floor(rnd() * C.length)]; g.fillRect(x, top + bh - hh, bw, hh); g.fillStyle = 'rgba(240,200,110,.8)'; g.fillRect(x + 1, top + bh - hh * .8, bw - 2, 2); g.fillRect(x + 1, top + bh - hh * .25, bw - 2, 2); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x + bw - 2, top + bh - hh, 2, hh); x += bw + (rnd() < .08 ? 10 : 1); } g.fillStyle = '#6b3a22'; g.fillRect(0, r * h / 5, w, 12); g.fillStyle = GOLDC; g.fillRect(0, r * h / 5 + 10, w, 2); } g.fillStyle = '#6b3a22'; g.fillRect(0, 0, 8, h); g.fillRect(w - 8, 0, 8, h); });
const WORDS = 'SAPIENTIA  ✦  SCIENTIA  ✦  PHILOSOPHIA  ✦  ARS  ✦  MATHEMATICA  ✦  POESIS  ✦  HISTORIA  ✦  MUSICA  ✦  ';
T.frieze = tex(4096, 160, (g, w, h) => { g.fillStyle = AZURE; g.fillRect(0, 0, w, h); g.fillStyle = GOLDC; g.fillRect(0, 0, w, 14); g.fillRect(0, h - 14, w, 14); g.fillStyle = '#efe6d0'; for (let i = 0; i < w; i += 16) { g.fillRect(i, 14, 9, 9); g.fillRect(i, h - 23, 9, 9); } g.fillStyle = '#f3cf6f'; g.font = '700 78px Cinzel, Georgia, serif'; g.textBaseline = 'middle'; const tw = g.measureText(WORDS).width; g.save(); g.scale(w / 2 / tw, 1); g.fillText(WORDS + WORDS, 0, h / 2 + 4); g.restore(); }, -1, 1);
function drumArt(glow) { return (g, w, h) => { if (glow) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); windowArt(g, w / 2, h * .9, w * .22, h * .45, true); return; } veins(g, 0, 0, w, h, CREAM, '#a08f78', 14); veins(g, 0, 0, w * .1, h, GIALLO, '#8a5a2a', 6); veins(g, w * .9, 0, w * .1, h, GIALLO, '#8a5a2a', 6); windowArt(g, w / 2, h * .9, w * .22, h * .45, false); g.fillStyle = GOLDC; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); }; }
T.drum = tex(256, 256, drumArt(false), -16, 1); T.drumGlow = tex(256, 256, drumArt(true), -16, 1);
T.stars = tex(512, 512, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#16285e'); l.addColorStop(1, '#2a4a9a'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = '#f3cf6f'; for (let i = 0; i < 90; i++) { const x = rnd() * w, y = rnd() * h, s = 3 + rnd() * 6; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? s * .35 : s; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); } }, 3, 1);
T.roof = tex(256, 256, (g, w, h) => { g.fillStyle = '#a5492f'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 * 16; x < w; x += 32) { g.fillStyle = `rgba(${rnd() < .5 ? '60,20,10' : '230,140,90'},${.1 + rnd() * .2})`; g.fillRect(x, y, 30, 14); g.fillStyle = 'rgba(40,15,8,.35)'; g.fillRect(x, y + 14, 32, 2); } }, 12, 6);
const rug = (a, b) => tex(512, 512, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; for (let y = 40; y < h - 30; y += 36) for (let x = 40 + (y / 36 % 2) * 18; x < w - 30; x += 36) { g.beginPath(); g.moveTo(x, y - 9); g.lineTo(x + 7, y); g.lineTo(x, y + 9); g.lineTo(x - 7, y); g.fill(); } frame(g, 0, 0, w, h, 10, '#7a5a1a'); frame(g, 14, 14, w - 28, h - 28, 6, GOLDC); frame(g, 26, 26, w - 52, h - 52, 3, b); g.fillStyle = GOLDC; g.beginPath(); g.ellipse(w / 2, h / 2, 70, 46, 0, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.ellipse(w / 2, h / 2, 58, 36, 0, 0, 7); g.fill(); });
const sky = tex(16, 512, (g) => { const l = g.createLinearGradient(0, 0, 0, 512); l.addColorStop(0, '#2f6bbd'); l.addColorStop(.45, '#a9cbea'); l.addColorStop(.52, '#f6e7c6'); l.addColorStop(.56, '#a9b48c'); l.addColorStop(1, '#7f9468'); g.fillStyle = l; g.fillRect(0, 0, 16, 512); });

// ---------- materials ----------
const env = new THREE.Scene(); env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 16), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide })));
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env).texture;
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 16), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false })); scene.add(skyDome);
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .55, metalness: 0 }, o));
const M = {
  marble: std({ map: T.marble, roughness: .35 }), marble2: std({ map: T.marble, roughness: .35, side: THREE.DoubleSide }),
  white: std({ color: '#f4efe4', roughness: .42 }), gold: std({ color: '#e0aa3e', metalness: 1, roughness: .24 }), bronze: std({ color: '#7a5a34', metalness: .9, roughness: .38 }),
  wood: std({ map: T.wood, roughness: .5 }), wood2: std({ map: T.wood, roughness: .5, side: THREE.DoubleSide }), wine: std({ color: '#7a2228', roughness: .6 }), dark: std({ color: '#22202a', roughness: .5 }),
  shaft: std({ map: T.giallo, bumpMap: T.flutes, bumpScale: 3, roughness: .32 }),
  wall: std({ map: T.wall, emissiveMap: T.wallGlow, emissive: '#fff', emissiveIntensity: .6, roughness: .45, side: THREE.DoubleSide }),
  pier: std({ map: T.pier, roughness: .45, side: THREE.DoubleSide }),
  floorHall: std({ map: T.floorHall, roughness: .3, metalness: 0, envMapIntensity: .45 }), floorRound: std({ map: T.floorRound, roughness: .28, metalness: 0, envMapIntensity: .45 }),
  books: std({ map: T.books, roughness: .7 }), frieze: std({ map: T.frieze, roughness: .4, metalness: .2, side: THREE.BackSide }),
  drum: std({ map: T.drum, emissiveMap: T.drumGlow, emissive: '#fff', emissiveIntensity: 1.1, side: THREE.BackSide }),
  stars: std({ map: T.stars, roughness: .7, side: THREE.BackSide }), roof: std({ map: T.roof, roughness: .8 }), stone: std({ color: '#e6d9bd', roughness: .8 }),
  lamp: std({ color: '#1f7a55', emissive: '#2fd08a', emissiveIntensity: .7, roughness: .3 }), bulb: new THREE.MeshBasicMaterial({ color: '#fff3c8' }), screen: new THREE.MeshBasicMaterial({ color: '#9fd4ff' })
};
const cofferMat = (field, rx, ry) => std({ map: tex(256, 256, cofferArt(field), rx, ry), bumpMap: cofferBump(rx, ry), bumpScale: 6, roughness: .5, metalness: .15, side: THREE.BackSide });

// ---------- helpers ----------
const add = (geo, mat, x = 0, y = 0, z = 0, parent = scene, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 24, open = false, s = 0, l = Math.PI * 2) => new THREE.CylinderGeometry(a, b, h, n, 1, open, s, l);
const R = 14, PIER_H = 11.5, HW = R * Math.sin(Math.PI / 8), APO = 15.24, SPRING = 22.86, Z0 = APO + 4.62, LEN = 30, Z1 = Z0 + LEN, WH = 6;
const floors = [], colliders = [], clickable = [], spinners = [];

const figureProfile = [[0, 0], [.42, 0], [.46, .06], [.36, .32], [.3, .9], [.35, 1.22], [.3, 1.42], [.13, 1.5], [.11, 1.56]].map(([x, y]) => new THREE.Vector2(x, y));
function statue(h, mat, pose = 0) {
  const g = new THREE.Group(), s = h / 1.82; add(new THREE.LatheGeometry(figureProfile, 14), mat, 0, 0, 0, g); add(new THREE.SphereGeometry(.14, 12, 10), mat, 0, 1.68, 0, g);
  const arm = add(cyl(.06, .07, .7, 8), mat, .34, pose % 2 ? 1.62 : 1.1, .08, g); arm.rotation.z = pose % 2 ? -.5 : .25; const arm2 = add(cyl(.06, .07, .6, 8), mat, -.33, 1.08, .12, g); arm2.rotation.z = -.3; arm2.rotation.x = -.5;
  if (pose % 2) add(new THREE.SphereGeometry(.1, 8, 8), M.gold, .52, 1.98, .08, g); else add(box(.26, .34, .06), M.gold, -.3, .95, .34, g);
  g.scale.setScalar(s); return g;
}
function pedestal(parent, x, z, h, w = 1.1) { add(box(w + .3, .25, w + .3), M.marble, x, .125, z, parent); add(box(w, h - .45, w), M.marble, x, h / 2, z, parent); add(box(w + .25, .2, w + .25), M.gold, x, h - .1, z, parent); }
function chandelier(parent, x, y, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.setScalar(s); parent.add(g);
  add(cyl(.03, .03, 4, 6), M.gold, 0, 2, 0, g, false); add(new THREE.TorusGeometry(1, .06, 8, 24), M.gold, 0, 0, 0, g, false).rotation.x = Math.PI / 2; add(new THREE.TorusGeometry(.55, .05, 8, 20), M.gold, 0, .5, 0, g, false).rotation.x = Math.PI / 2; add(new THREE.SphereGeometry(.16, 10, 8), M.gold, 0, -.35, 0, g, false);
  for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, r = i % 2 ? 1 : .55, y0 = i % 2 ? 0 : .5; add(cyl(.03, .03, .28, 6), M.white, Math.cos(a) * r, y0 + .2, Math.sin(a) * r, g, false); add(new THREE.SphereGeometry(.07, 8, 6), M.bulb, Math.cos(a) * r, y0 + .4, Math.sin(a) * r, g, false); }
}
function label(text, dot, lightStyle, scale = 1) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); g.font = '600 56px "DM Sans", system-ui, sans-serif'; const tw = g.measureText(text).width, w = tw + 70 + (dot ? 56 : 0); c.width = w; c.height = 104;
  g.font = '600 56px "DM Sans", system-ui, sans-serif'; g.fillStyle = lightStyle ? 'rgba(255,253,247,.94)' : 'rgba(23,20,28,.9)'; g.beginPath(); g.roundRect(0, 0, w, 104, 34); g.fill();
  if (dot) { g.fillStyle = dot; g.beginPath(); g.arc(54, 52, 18, 0, 7); g.fill(); } g.fillStyle = lightStyle ? '#241c1c' : '#fff'; g.textBaseline = 'middle'; g.fillText(text, 35 + (dot ? 56 : 0), 56);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(w / 104 * .42 * scale, .42 * scale, 1); return s;
}

// ---------- the ground and sky ----------
add(new THREE.CircleGeometry(500, 48), std({ color: '#7f9468', roughness: 1 }), 0, -.05, 0, scene, false).rotation.x = -Math.PI / 2;

// ---------- the Main Reading Room ----------
const indoors = tex(16, 256, g => { const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#fff4de'); l.addColorStop(.45, '#e2c79c'); l.addColorStop(.6, '#a88a62'); l.addColorStop(1, '#6e5a44'); g.fillStyle = l; g.fillRect(0, 0, 16, 256); });   // what gilding and marble reflect indoors
env.children[0].material.map = indoors; const roomLight = new THREE.PMREMGenerator(renderer).fromScene(env).texture;
const libraryParts = [];
// Send a model's pictures and materials to the graphics card a little at a time, before it is shown, so that turning toward it for the first time never stalls.
const loading = { now: true };
const breathe = () => new Promise(r => setTimeout(r, 8)), shown = new Set();
async function warm(root) {
  const mats = new Set(); root.traverse(o => { if (o.isMesh || o.isSprite) for (const m of [o.material].flat()) mats.add(m); });
  for (const m of mats) for (const k of ['map', 'bumpMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) { const t = m[k]; if (!t?.image || shown.has(t)) continue; shown.add(t); renderer.initTexture(t); await breathe(); }
  try { await renderer.compileAsync(root, camera, scene); } catch {}
}
function finish(o) {   // how a piece of a model takes the light
  o.receiveShadow = true; o.castShadow = !/glow|glass|window|cell|dove/.test(o.name);
  const m = o.material; m.side = THREE.DoubleSide; if (m.map) m.map.anisotropy = 8; m.envMap = roomLight; m.envMapIntensity = m.metalness > .2 ? .9 : /^White painted/.test(m.name) ? .75 : .18;
  for (const [k, v] of [['window', .75], ['understanding', .45], ['desktop', .3], ['glow', 1.6], ['glass', 1], ['dove', 1]]) if (new RegExp(k + '($|_|\\.)').test(o.name)) m.emissiveIntensity = v;
}
function place(gltf, z, list, x = 0, rot = 0) {     // put a Blender model into the page: pieces named Roof_ lift off in the overview
  gltf.scene.position.set(x, 0, z); gltf.scene.rotation.y = rot; gltf.scene.updateMatrixWorld(true); const parts = []; gltf.scene.traverse(o => { if (o.isMesh) parts.push(o); });
  for (const o of parts) {
    finish(o);
    (o.name.startsWith('Roof') ? roof : scene).attach(o); o.updateMatrix(); o.matrixAutoUpdate = false; o.userData.side = /^Roof_out/i.test(o.name) ? 'out' : /^(Roof_in|Inside)/i.test(o.name) ? 'in' : 'both'; list.push(o); if (/carpet|floor/.test(o.name)) floors.push(o);
  }
}
{
  const buf = await fetchModel('reading-room.glb').catch(e => { $('#load').textContent = e.message + '. Reload the page to try again.'; throw e; }), gltf = await new GLTFLoader().parseAsync(buf, '');
  place(gltf, 0, libraryParts);
  // outside: copper dome with gilt ribs over the octagon, lantern, and the Torch of Learning
  const copper = std({ color: '#5f8f7c', roughness: .55, metalness: .35, side: THREE.DoubleSide }), cut = Math.asin(4.6 / (APO + .8));
  add(cyl(18.4, 18.4, SPRING - 13.9, 96, true), M.stone, 0, (SPRING + 13.9) / 2, 0, roof); const lid = add(new THREE.RingGeometry(APO + .5, 18.4, 96), M.stone, 0, SPRING, 0, roof); lid.rotation.x = -Math.PI / 2;
  add(new THREE.SphereGeometry(APO + .8, 96, 32, 0, Math.PI * 2, cut, Math.PI / 2 - cut), copper, 0, SPRING, 0, roof);
  for (let k = 0; k < 16; k++) add(new THREE.TorusGeometry(APO + .85, .2, 6, 32, Math.PI / 2 - cut), M.gold, 0, SPRING, 0, roof, false).rotation.y = k * Math.PI / 8;
  const y0 = SPRING + (APO + .8) * Math.cos(cut) - .3, y1 = 49.4; add(cyl(4.7, 4.7, y1 - y0, 48, true), M.stone, 0, (y0 + y1) / 2, 0, roof);
  for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; add(cyl(.22, .26, y1 - y0, 10), M.white, Math.cos(a) * 5.1, (y0 + y1) / 2, Math.sin(a) * 5.1, roof, false); }
  add(cyl(5.5, 5.5, .5, 48), M.white, 0, y1, 0, roof, false); add(new THREE.SphereGeometry(4.6, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), copper, 0, y1, 0, roof);
  add(cyl(.5, .9, 3, 16), M.gold, 0, y1 + 5.8, 0, roof, false); add(new THREE.SphereGeometry(1, 16, 12), M.gold, 0, y1 + 8.1, 0, roof, false).scale.set(1, 1.5, 1);
  // where a visitor cannot walk: the central desk, the readers' desks between the eight aisles, the piers
  colliders.push({ x: 0, z: 0, r: 3.9 }); for (let k = 0; k < 8; k++) { const a = (k + .5) * Math.PI / 4; for (const [d, r] of [[13.7, 1.3], [15.7, 2.3]]) colliders.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, r }); }
}
async function fetchModel(url, say = t => { $('#load').textContent = t; }, what = 'the reading room') {
  const res = await fetch(url); if (!res.ok) throw new Error('The model of ' + what + ' did not load (' + res.status + ')');
  const rd = res.body.getReader(), all = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; all.push(value); n += value.length; say('Opening ' + what + ', ' + (n / 1048576).toFixed(1) + ' MB loaded'); await 0; }
  const out = new Uint8Array(n); let p = 0; for (const c of all) { out.set(c, p); p += c.length; } return out.buffer;
}

// ---------- the four halls ----------
const places = {};
function hall(k, kind) {
  const g = new THREE.Group(); g.rotation.y = k * Math.PI / 2; scene.add(g); g.updateMatrixWorld(true);
  const f = add(new THREE.PlaneGeometry(HW * 2, LEN), M.floorHall, 0, 0, Z0 + LEN / 2, g); f.rotation.x = -Math.PI / 2; floors.push(f);
  for (const s of [-1, 1]) {
    const w = add(new THREE.PlaneGeometry(LEN, WH), M.wall, s * HW, WH / 2, Z0 + LEN / 2, g); w.rotation.y = -s * Math.PI / 2;
    add(box(.5, .45, LEN), M.gold, s * (HW - .2), WH - .1, Z0 + LEN / 2, g, false); add(box(.7, .2, LEN), M.marble, s * (HW - .3), WH + .2, Z0 + LEN / 2, g, false);
    for (let i = 0; i <= 6; i++) { const z = Z0 + i * 5; add(box(.3, WH - .5, .7), M.marble, s * (HW - .15), (WH - .5) / 2, z, g); add(box(.42, .5, .9), M.gold, s * (HW - .18), WH - .55, z, g, false); add(box(.42, .3, .9), M.gold, s * (HW - .18), .15, z, g, false); }
  }
  const v = add(cyl(HW, HW, LEN, 40, true, Math.PI / 2, Math.PI), cofferMat(kind === 'library' ? AZURE : PORPH, -7, 13), 0, WH, Z0 + LEN / 2, roof, false); v.rotation.x = Math.PI / 2; roofInto(g, v);
  const o = add(cyl(HW + .5, HW + .5, LEN + .4, 32, true, Math.PI / 2, Math.PI), M.roof, 0, WH, Z0 + LEN / 2, roof, false); o.rotation.x = Math.PI / 2; roofInto(g, o);
  for (let i = 0; i <= 6; i++) roofInto(g, add(new THREE.TorusGeometry(HW - .12, .2, 8, 40, Math.PI), M.gold, 0, WH, Z0 + i * 5 + (i ? 0 : .3), roof, false));
  for (const z of [Z0 + 7.5, Z0 + 15, Z0 + 22.5]) { const h = new THREE.Group(); roof.add(h); chandelier(h, 0, WH + .3, z, 1.1); roofInto(g, h); }
  // apse with a star-painted half dome and a colossal figure
  add(cyl(HW, HW, WH, 32, true, -Math.PI / 2, Math.PI), M.pier, 0, WH / 2, Z1, g);
  roofInto(g, add(new THREE.SphereGeometry(HW, 32, 16, 0, Math.PI, 0, Math.PI / 2), M.stars, 0, WH, Z1, roof, false)); roofInto(g, add(new THREE.SphereGeometry(HW + .5, 24, 12, 0, Math.PI, 0, Math.PI / 2), M.roof, 0, WH, Z1, roof, false));
  roofInto(g, add(new THREE.TorusGeometry(HW - .12, .25, 8, 40, Math.PI), M.gold, 0, WH, Z1, roof, false));
  pedestal(g, 0, Z1 + 3, 1.8, 1.8); const col = statue(4.4, kind === 'library' ? M.gold : M.white, k); col.position.set(0, 1.8, Z1 + 3); col.rotation.y = Math.PI; g.add(col); col.traverse(o => o.castShadow = true);
  for (const s of [-1, 1]) { pedestal(g, s * 3.2, Z1 + 1.2, 1.2, .8); const b = statue(2.2, M.bronze, k + (s > 0 ? 1 : 0)); b.position.set(s * 3.2, 1.2, Z1 + 1.2); b.rotation.y = Math.PI - s * .5; g.add(b); }
  const W = (x, z) => g.localToWorld(new THREE.Vector3(x, 0, z));
  const collide = (x, z, r) => { const p = W(x, z); colliders.push({ x: p.x, z: p.z, r }); };
  collide(0, Z1 + 3, 1.6);
  if (kind === 'library') {
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = Z0 + 2.5 + i * 5; add(box(.55, 4.4, 4.1), M.wood, s * (HW - .5), 2.2, z, g); const b = add(new THREE.PlaneGeometry(3.9, 4.1), M.books, s * (HW - .78), 2.2, z, g, false); b.rotation.y = -s * Math.PI / 2; add(box(.7, .22, 4.3), M.gold, s * (HW - .5), 4.5, z, g, false);
      if (i < 5) { pedestal(g, s * (HW - 1), z + 2.5, 1.3, .5); add(new THREE.SphereGeometry(.2, 12, 10), M.white, s * (HW - 1), 1.75, z + 2.5, g); add(cyl(.22, .3, .3, 10), M.white, s * (HW - 1), 1.45, z + 2.5, g); } }
    for (const s of [-1, 1]) { const z = Z0 + 14; add(cyl(.5, .7, .9, 12), M.wood, s * 2.6, .45, z, g); add(new THREE.SphereGeometry(.7, 24, 16), std({ color: s > 0 ? '#2f5a8a' : '#7a6a3a', roughness: .35, metalness: .2 }), s * 2.6, 1.6, z, g); add(new THREE.TorusGeometry(.78, .04, 6, 32), M.gold, s * 2.6, 1.6, z, g).rotation.x = Math.PI / 2 - .4; collide(s * 2.6, z, 1); }
    const l = label('Library', null, true, 1.5); l.position.copy(W(0, Z0 + 15)).setY(4.6); scene.add(l);
  }
  if (kind === 'conference') {
    const sh = new THREE.Shape(); sh.moveTo(-HW, 0); sh.lineTo(HW, 0); sh.lineTo(HW, WH); sh.lineTo(-HW, WH); sh.closePath(); const hole = new THREE.Path(); hole.moveTo(-1.7, 0); hole.lineTo(-1.7, 3); hole.absarc(0, 3, 1.7, Math.PI, 0, true); hole.lineTo(1.7, 0); hole.closePath(); sh.holes.push(hole);
    ['Jefferson Room', 'Adams Room', 'Madison Room'].forEach((name, n) => {
      const zc = Z0 + 5 + n * 10;
      if (n) { add(new THREE.ShapeGeometry(sh, 24), M.wood2, 0, 0, zc - 5, g); add(new THREE.TorusGeometry(1.7, .12, 8, 24, Math.PI), M.gold, 0, 3, zc - 5, g); add(box(HW * 2, .25, .3), M.gold, 0, WH - .6, zc - 5, g, false); }
      const r = add(new THREE.PlaneGeometry(HW * 2 - 1.6, 8.4), std({ map: rug('#6f2a33', '#c99a4b'), roughness: .9 }), 0, .012, zc, g, false); r.rotation.x = -Math.PI / 2;
      for (const s of [-1, 1]) { add(box(1.5, .1, 6), M.wood, s * 2.9, .8, zc, g); add(box(1.54, .04, 6.04), M.gold, s * 2.9, .74, zc, g, false); for (const dz of [-2.4, 2.4]) add(box(1, .74, .5), M.wood, s * 2.9, .37, zc + dz, g); for (let i = 0; i < 4; i++) for (const side of [-1, 1]) { const cx = s * 2.9 + side * 1.15, cz = zc - 2.1 + i * 1.4; add(box(.5, .08, .5), M.wine, cx, .5, cz, g); add(box(.08, .7, .5), M.wine, cx + side * .26, .9, cz, g); } for (const dz of [-2, 0, 2]) collide(s * 2.9, zc + dz, 1.6); }
      const l = label(name, null, true, 1.2); l.position.copy(W(0, zc)).setY(4.3); scene.add(l);
    });
  }
  return g;
}
function roofInto(g, m) { m.removeFromParent(); const h = new THREE.Group(); h.position.copy(g.position); h.rotation.copy(g.rotation); h.add(m); roof.add(h); return m; }
hall(0, 'conference'); hall(1, 'desks');
places.rotunda = [0, -13.1, 0, 1]; places.gallery = [0, -APO - .75, 0, 1, 11.95]; places.south = [0, Z0 + 1, 0, 1]; places.east = [Z0 + 9.5, 0, 1, 0];


places.rotunda.label = 'Library: Main Reading Room';

// ---------- famous buildings, each at the end of a short hallway (sites.js) ----------
const gilt = M.gold.clone(); gilt.envMap = roomLight; gilt.envMapIntensity = .9;
function hallway(s) {                    // from the building's front, along its own +z, to the wall it is joined to
  const g = new THREE.Group(), e = edge(s.b), L = s.hall, h = HALL.half, y = s.wall ?? HALL.wall, mid = e + L / 2; g.position.set(s.x, 0, s.z); g.rotation.y = s.rot; scene.add(g); g.updateMatrixWorld(true);
  const f = add(new THREE.PlaneGeometry(h * 2, L), M.floorHall, 0, .002, mid, g); f.rotation.x = -Math.PI / 2; floors.push(f); const run = add(new THREE.PlaneGeometry(1.5, L - .6), std({ color: '#1d2a4d', roughness: .95 }), 0, .012, mid, g, false); run.rotation.x = -Math.PI / 2; floors.push(run);
  const n = Math.max(2, Math.round(L / 3.4));
  for (const sd of [-1, 1]) {
    add(box(.3, y, L), M.wall, sd * (h + .15), y / 2, mid, g); add(box(.42, .22, L), gilt, sd * (h - .02), y - .1, mid, g, false); add(box(.36, .3, L), M.marble2, sd * (h + .02), .15, mid, g, false);
    for (let i = 0; i <= n; i++) { const z = e + .3 + (L - .6) * i / n; add(box(.2, y - .5, .5), M.marble, sd * (h - .06), (y - .5) / 2, z, g, false); add(box(.28, .3, .62), gilt, sd * (h - .06), y - .38, z, g, false); }
    for (let i = 0; i < n; i++) { const z = e + .3 + (L - .6) * (i + .5) / n; add(cyl(.05, .1, .34, 10), gilt, sd * (h - .1), 2.0, z, g, false); add(new THREE.SphereGeometry(.1, 14, 10), M.bulb, sd * (h - .1), 2.25, z, g, false); }
  }
  const v = add(cyl(h, h, L, 28, true, Math.PI / 2, Math.PI), cofferMat(AZURE, -4, Math.max(2, Math.round(L / 1.1))), 0, y, mid, roof, false); v.rotation.x = Math.PI / 2; roofInto(g, v);
  const o = add(cyl(h + .35, h + .35, L, 20, true, Math.PI / 2, Math.PI), M.roof, 0, y, mid, roof, false); o.rotation.x = Math.PI / 2; roofInto(g, o);
  for (const z of [e + .06, e + L - .06]) { const c = new THREE.Shape(); c.absarc(0, 0, h + .34, 0, Math.PI); const q = add(new THREE.ShapeGeometry(c, 20), M.wall, 0, y, z, roof, false); roofInto(g, q); }
}
for (const s of SITES) {
  const b = s.b, [vx, vz] = world(s, b.view.x, b.view.z), a = s.rot + b.view.look; s.parts = []; hallway(s);
  places[s.key] = Object.assign([vx, vz, -Math.sin(a), -Math.cos(a)], { label: b.label, pitch: b.view.pitch });
}
{ // they load one after another once the reading room is open, so nobody waits for them
  const note = document.createElement('p'); note.setAttribute('role', 'status'); note.className = 'box'; $('#top').append(note);
  (async () => {
    for (const s of SITES) try {
      const g = await new GLTFLoader().parseAsync(await fetchModel('buildings/' + s.b.glb, t => { note.textContent = t; }, s.b.what || s.b.name), '');
      if (s.b.open) for (const o of [...g.scene.children]) for (const d of s.b.open) if (o.name.startsWith(d)) g.scene.remove(o);
      g.scene.traverse(o => { if (o.isMesh) finish(o); }); await warm(g.scene); place(g, s.z, s.parts, s.x, s.rot); renderer.shadowMap.needsUpdate = true;
    } catch (e) { note.textContent = e.message + '. Reload the page to try again.'; loading.now = false; return; }
    note.remove(); loading.now = false;
  })();
}
// Draw only what can be seen: rooms the visitor is not in are skipped, and so is the outside of the building they are in.
// One pair of lamps serves whichever building is nearest.
const lamps = [0, 1].map(() => { const l = new THREE.PointLight('#fff0dc', 1, 60, 1.6); scene.add(l); return l; });
scene.onBeforeRender = () => {
  const p = camera.position, all = !roof.visible || renderer.shadowMap.needsUpdate, inLib = !all && p.y < 21 && Math.hypot(p.x, p.z) < 16.5; let hideLib = false, near = null, best = 1e9;
  for (const s of SITES) {
    const [lx, lz] = toLocal(s, p.x, p.z), r = Math.hypot(lx, lz), here = !all && r < (s.room ?? s.b.room ?? 12) && p.y < s.b.size.top * .72, line = p.y < 6 && ((Math.abs(lx) < 5 && lz > 0) || (Math.abs(lz) < 5 && !!s.b.open?.has(lx > 0 ? 'DoorEast' : 'DoorWest'))); if (r < best) { best = r; near = s; }
    if (here && !line) hideLib = true;
    for (const o of s.parts) o.visible = all || (o.userData.side === 'out' ? !here : o.userData.side === 'in' ? here || line : !inLib || line);
  }
  for (const o of libraryParts) o.visible = !hideLib;
  if (near) (near.lights ?? near.b.lights).forEach((q, i) => { const l = lamps[i], [x, z] = world(near, q.x || 0, q.z || 0); if (l.position.x !== x || l.position.z !== z || l.position.y !== q.y) { l.position.set(x, q.y, z); l.updateMatrixWorld(); } l.intensity = q.power; l.distance = q.reach; });
};

// ---------- outside: piazza, drum colonnade, four tempietti, roofline statues, obelisks, cypresses ----------
{
  const piazza = tex(1024, 1024, (g, w) => { veins(g, 0, 0, w, w, '#d8cdb4', '#9a8c74', 80); g.translate(w / 2, w / 2); g.strokeStyle = '#5a5148'; g.lineWidth = 7; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -500); g.bezierCurveTo(s * 300, -360, s * 330, -120, 0, 0); g.stroke(); } } for (const r of [500, 380, 250]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } });
  add(new THREE.CircleGeometry(128, 128), std({ map: piazza, roughness: .85 }), 0, -.02, 0, scene, false).rotation.x = -Math.PI / 2;
  add(new THREE.RingGeometry(128, 134, 128), M.marble, 0, -.01, 0, scene, false).rotation.x = -Math.PI / 2;
  const ring = (r0, r1, y, mat = M.marble2) => { const m = add(new THREE.RingGeometry(r0, r1, 96), mat, 0, y, 0, roof, false); m.rotation.x = -Math.PI / 2; return m; };
  // a colonnade around the drum, after Bramante
  const RO = 18, base = 14.4, colH = SPRING - base - .9, n = 40, im = new THREE.InstancedMesh(cyl(.34, .4, colH, 12), M.white, n), caps = new THREE.InstancedMesh(cyl(.6, .36, .5, 10), M.gold, n), m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a) * (RO + 2.3), z = Math.sin(a) * (RO + 2.3); im.setMatrixAt(i, m4.makeTranslation(x, base + colH / 2, z)); caps.setMatrixAt(i, m4.makeTranslation(x, base + colH + .25, z)); }
  roof.add(im, caps); ring(RO + .4, RO + 3.7, base); ring(RO + .4, RO + 3.7, base + colH + .5);
  add(cyl(RO + 3.7, RO + 3.7, .5, 96, true), M.stone, 0, base - .25, 0, roof, false); add(cyl(RO + 3.7, RO + 3.7, .7, 96, true), M.stone, 0, base + colH + .85, 0, roof, false); add(new THREE.TorusGeometry(RO + 3.7, .16, 6, 96), M.gold, 0, base + colH + 1.2, 0, roof, false).rotation.x = Math.PI / 2;
  const rail = new THREE.InstancedMesh(cyl(.09, .13, .9, 6), M.white, 96); for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2; rail.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * (RO + 3.4), base + colH + 1.65, Math.sin(a) * (RO + 3.4))); } roof.add(rail); add(new THREE.TorusGeometry(RO + 3.4, .12, 6, 96), M.white, 0, base + colH + 2.15, 0, roof, false).rotation.x = Math.PI / 2;
  // statues along every roofline
  const fig = new THREE.InstancedMesh(new THREE.LatheGeometry(figureProfile, 10), M.white, 32), head = new THREE.InstancedMesh(new THREE.SphereGeometry(.15, 8, 8), M.white, 32); let i = 0;
  for (const k of [0, 1]) for (const sd of [-1, 1]) for (let j = 0; j < 8; j++) { const t = k * Math.PI / 2, lx = sd * (HW + .15), lz = Z0 + 2 + j * 3.7, x = lx * Math.cos(t) + lz * Math.sin(t), z = -lx * Math.sin(t) + lz * Math.cos(t); fig.setMatrixAt(i, m4.makeScale(1.1, 1.1, 1.1).setPosition(x, WH + .3, z)); head.setMatrixAt(i, m4.makeTranslation(x, WH + .3 + 1.85, z)); i++; }
  roof.add(fig, head);
  // two tempietti either side of the U.S. Capitol
  const tc = new THREE.InstancedMesh(cyl(.3, .36, 5.4, 12), M.shaft, 24), tcap = new THREE.InstancedMesh(cyl(.52, .32, .45, 10), M.gold, 24); let q = 0;
  for (let k = 0; k < 2; k++) {
    const cx = k ? -28 : 28, cz = -20.5, g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
    for (let s = 0; s < 3; s++) add(cyl(7.4 - s * .5, 7.4 - s * .5, .3, 48), M.marble, 0, .15 + s * .3, 0, g);
    add(cyl(4, 4, 7, 32), M.pier, 0, .9 + 3.5, 0, g); add(cyl(6.2, 6.2, .7, 48), M.marble, 0, .9 + 5.4 + .8, 0, g, false); add(new THREE.TorusGeometry(6.2, .14, 6, 48), M.gold, 0, .9 + 6.55, 0, g, false).rotation.x = Math.PI / 2;
    for (let j = 0; j < 12; j++) { const b = j / 12 * Math.PI * 2, x = cx + Math.cos(b) * 5.6, z = cz + Math.sin(b) * 5.6; tc.setMatrixAt(q, m4.makeTranslation(x, .9 + 2.7, z)); tcap.setMatrixAt(q, m4.makeTranslation(x, .9 + 5.6, z)); q++; }
    add(cyl(4.3, 4.3, 2.4, 32), M.stone, 0, 9, 0, g); add(new THREE.TorusGeometry(4.3, .14, 6, 48), M.gold, 0, 10.2, 0, g, false).rotation.x = Math.PI / 2;
    add(new THREE.SphereGeometry(4.3, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.roof, 0, 10.2, 0, g); for (let j = 0; j < 8; j++) add(new THREE.TorusGeometry(4.34, .12, 6, 16, Math.PI / 2), M.white, 0, 10.2, 0, g, false).rotation.y = j * Math.PI / 4;
    add(cyl(.7, .7, 1.4, 12), M.white, 0, 15.1, 0, g); add(new THREE.ConeGeometry(.9, 1.2, 12), M.roof, 0, 16.4, 0, g); add(new THREE.SphereGeometry(.3, 10, 8), M.gold, 0, 17.2, 0, g);
  }
  tc.castShadow = true; scene.add(tc, tcap);
  // obelisks on three axes and a ring of cypresses
  for (const k of [0, 1]) { const t = k * Math.PI / 2, x = Math.sin(t) * 66, z = Math.cos(t) * 66; add(box(2.6, 1.6, 2.6), M.marble, x, .8, z); add(cyl(.45, .95, 13, 4), std({ color: '#b98f7a', roughness: .6 }), x, 8.1, z).rotation.y = Math.PI / 4; add(new THREE.ConeGeometry(.64, 1.2, 4), M.gold, x, 15.2, z).rotation.y = Math.PI / 4; }
  const tree = new THREE.InstancedMesh(new THREE.ConeGeometry(1.5, 11, 10), std({ color: '#24402c', roughness: 1 }), 48), trunk = new THREE.InstancedMesh(cyl(.25, .3, 1.6, 6), std({ color: '#4a3524' }), 48);
  for (let j = 0; j < 48; j++) { const a = (j + .5) / 48 * Math.PI * 2, x = Math.cos(a) * 121, z = Math.sin(a) * 121; tree.setMatrixAt(j, m4.makeTranslation(x, 7, z)); trunk.setMatrixAt(j, m4.makeTranslation(x, .8, z)); } tree.castShadow = true; scene.add(tree, trunk);
}

// ---------- light ----------
scene.add(new THREE.HemisphereLight('#fff3dc', '#8a765a', .95));
const sun = new THREE.DirectionalLight('#ffe9c4', 2.2); sun.position.set(80, 200, 65); sun.target.position.x = -15; scene.add(sun.target); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -125, right: 125, top: 125, bottom: -125, near: 1, far: 420 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .09; scene.add(sun);
const glow = new THREE.PointLight('#ffe6c4', 330, 70, 1.6); glow.position.set(0, 19, 0); scene.add(glow); const low = new THREE.PointLight('#ffd9a0', 70, 40, 1.6); low.position.set(0, 6, 0); scene.add(low);
scene.fog = new THREE.FogExp2('#e6e0cc', .0014);

let repaint = () => {};
// ---------- the desks, the people at them and the lines between them (org.js says who sits where) ----------
{
  const up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), at = (q, y = 0, back = 0) => new THREE.Matrix4().compose(new THREE.Vector3(q.x + Math.sin(q.rot) * back, y, q.z + Math.cos(q.rot) * back), new THREE.Quaternion().setFromAxisAngle(up, q.rot), one);
  const many = (geo, mat, list, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m; };
  // reporting lines laid into the floor: gold from a head to the leads, blue from a lead to the team
  const paint = { head: gilt, lead: std({ color: '#2f5bb8', roughness: .35 }) }, edging = std({ color: '#1b1712', roughness: .6 });
  for (const l of lines) for (const [mat, w, y] of [[edging, l.rank === 'head' ? .13 : .1, .022], [paint[l.rank], l.rank === 'head' ? .085 : .06, .03]]) {
    const p = world(l.frame, ...l.from), q = world(l.frame, ...l.to), d = Math.hypot(p[0] - q[0], p[1] - q[1]); const m = add(new THREE.PlaneGeometry(w * 2, d + w * 2), mat, (p[0] + q[0]) / 2, y, (p[1] + q[1]) / 2, scene, false); m.rotation.set(-Math.PI / 2, Math.atan2(q[0] - p[0], q[1] - p[1]), 0, 'YXZ');
    floors.push(m);
  }
  // the people: one figure, repeated, in the colour of their rank
  const spot = seats.map(q => at(q, q.y ?? RANKS[q.rank].y, RANKS[q.rank].chair)), geo = (g, x, y, z, rx = 0) => g.rotateX(rx).translate(x, y, z), rough = new THREE.MeshStandardMaterial({ roughness: .8 });
  const figures = [], tags = [], away = new THREE.Vector3(0, 0, 0), shirt = seats.map(q => RANKS[q.rank].color), skin = ['#e9b98f', '#9a6541', '#f6d3b3', '#c98f62', '#6f4630'], hair = ['#2b2330', '#5a3a26', '#d9b25f', '#8a8d99', '#b3452f', '#1d1a1f', '#7a4a2c'];
  for (const [g, colors] of [[geo(new THREE.CapsuleGeometry(.2, .42, 4, 10), 0, .92, .03), shirt], [geo(new THREE.CapsuleGeometry(.055, .3, 3, 6), -.24, 1, -.18, -1.1), shirt], [geo(new THREE.CapsuleGeometry(.055, .3, 3, 6), .24, 1, -.18, -1.1), shirt],
    [geo(new THREE.BoxGeometry(.36, .14, .46), 0, .6, -.22), seats.map(() => '#2c3046')], [geo(new THREE.SphereGeometry(.15, 14, 12), 0, 1.42, 0), seats.map((q, i) => skin[i * 7 % 5])], [geo(new THREE.SphereGeometry(.16, 14, 10, 0, Math.PI * 2, 0, Math.PI * .56), 0, 1.44, .015), seats.map((q, i) => hair[i * 5 % 7])]]) {
    const m = many(g, rough, spot); colors.forEach((c, i) => m.setColorAt(i, new THREE.Color(c))); figures.push([m, colors]);
  }
  const reach = new THREE.BoxGeometry(.7, 1.7, .8), wide = new THREE.BoxGeometry(1, 1.4, 1.5).translate(0, -.15, -.4), unseen = new THREE.MeshBasicMaterial({ visible: false });
  for (const [i, q] of seats.entries()) {
    const g = new THREE.Group(), hit = new THREE.Mesh(q.desk === false ? wide : reach, unseen); g.applyMatrix4(spot[i]); hit.position.y = .85; g.add(hit); g.updateMatrixWorld(true); clickable.push(g);   // only the pointer looks for these, so they are not part of the drawing
    g.userData.agent = q; const k = RANKS[q.rank]; if (!k.label) continue;
    if (q.desk === false) {   // at the reading room's own desks: a mat in the colour of the rank, and a small label close to the person
      const [w, d] = q.rank === 'head' ? [1.5, .8] : [1.1, .62]; for (const [c, e, y] of [['#c9973a', .1, .014], [k.color, 0, .018]]) { const m = add(new THREE.PlaneGeometry(w + e, d + e).rotateX(-Math.PI / 2), std({ color: c, roughness: .9 }), q.x + Math.sin(q.rot) * k.chair, y, q.z + Math.cos(q.rot) * k.chair, scene, false); m.rotation.y = q.rot; }
      const l = label(q.rank === 'head' ? 'Head' : 'Lead · ' + q.team, k.dot, q.rank === 'head', q.rank === 'head' ? .62 : .5); l.position.set(q.x + Math.sin(q.rot) * k.chair, 1.95, q.z + Math.cos(q.rot) * k.chair); l.userData.near = true; scene.add(l); tags.push([l, q]); continue;
    }
    const l = label(k.title + ' · ' + (q.team ?? q.space.name), k.dot, q.rank === 'head', q.rank === 'head' ? 1.35 : .9); l.position.set(q.x, k.label, q.z); scene.add(l); tags.push([l, q]);
  }
  for (const s of SPACES) if (s.at) {   // the sign over a section of the reading room
    const l = label(s.name, s.color, true, .95); l.position.set(s.at[0], 3.3, s.at[1]); scene.add(l); tags.push([l, seats.find(q => q.space === s)]);
    const n = Math.sin(s.angle), c = Math.cos(s.angle); places[s.key] = Object.assign([n * 5, c * 5, n, c], { label: 'Library: ' + s.name, pitch: -.02 });
  }
  const parts = ['shirt', 'shirt', 'shirt', '', 'skin', 'hair'];                 // which colour each piece of a figure takes
  // How someone sits says what they are doing: leaning in at work, a hand up for the owner, slumped when something is wrong, asleep when paused, else hands down.
  const bend = (y, z, a, up = 0) => new THREE.Matrix4().makeTranslation(0, y + up, z).multiply(new THREE.Matrix4().makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(0, -y, -z));
  const none = new THREE.Matrix4(), lap = bend(.91, 0, -1.75, .2), over = a => bend(.62, .05, a), poses = {   // body, left arm, right arm, legs, head, hair
    work: Array(6).fill(none), sit: [none, lap, lap, none, none, none], hand: [none, lap, bend(.91, 0, 1.1, .3), none, none, none],
    slump: [over(-.42), over(-.42).multiply(lap), over(-.42).multiply(lap), none, over(-.42).multiply(bend(1.25, 0, -.45)), over(-.42).multiply(bend(1.25, 0, -.45))],
    rest: [over(-.75), over(-.75).multiply(lap), over(-.75).multiply(lap), none, over(-.75).multiply(bend(1.25, 0, -.5)), over(-.75).multiply(bend(1.25, 0, -.5))] };
  repaint = () => {
    figures.forEach(([m, was], n) => { seats.forEach((q, i) => { m.setMatrixAt(i, q.who === null ? spot[i].clone().scale(away) : spot[i].clone().multiply((poses[q.who?.pose] ?? poses.work)[n])); m.setColorAt(i, new THREE.Color(q.who?.[parts[n]] ?? was[i])); }); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; });
    for (const [l, q] of tags) l.visible = q.who === undefined; renderer.shadowMap.needsUpdate = true;
  };
  if (seats.some(q => q.who !== undefined)) repaint();
  fetchModel('ranks.glb', () => {}, 'the desks').then(b => new GLTFLoader().parseAsync(b, '')).then(({ scene: set }) => {
    set.updateMatrixWorld(true); const own = r => seats.filter(q => q.rank === r && q.desk !== false), where = { Head: own('head'), Lead: own('lead'), Member: own('member'), Chair: chairs };
    set.traverse(o => { if (!o.isMesh) return; const m = o.material; m.side = THREE.DoubleSide; m.envMap = roomLight; m.envMapIntensity = m.metalness > .2 ? .9 : .3; many(o.geometry, m, where[o.name.split('_')[0]].map(q => at(q).multiply(o.matrixWorld)), !/glow|desktop/.test(o.name)); });
    warm(scene); renderer.shadowMap.needsUpdate = true;
  }).catch(e => { $('#help').textContent = e.message + '. Reload the page to try again.'; });
}
function showCard(a) {
  const c = $('#card'); if (!a) { c.hidden = true; return; }
  if (a.who === null) a = { ...a, name: 'Free desk', under: [] };
  c.hidden = false; c.innerHTML = ''; const h = document.createElement('header'), t = document.createElement('h2'), x = document.createElement('button'); t.textContent = a.name; x.textContent = '×'; x.setAttribute('aria-label', 'Close'); x.onclick = () => showCard(null); h.append(t, x);
  const dl = document.createElement('dl'); for (const [k, v] of [['Role', RANKS[a.rank].title], ['Space', a.space.name], ...(a.team ? [['Team', a.team]] : []), ['Reports to', a.boss?.name ?? 'You'], ...(a.under.length ? [['In charge of', a.under.map(q => q.name).join(', ')]] : [])]) { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd); }
  const s = document.createElement('small'), link = document.createElement('a'); s.textContent = 'This page is only for walking around, and the people are placeholders. '; link.href = 'https://claude.ai/artifact/3C8TQn2Q9o7cUfkvgSQLnj'; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'Hire and edit agents on the command screen'; s.append(link); c.append(h, dl, s);
}


// ---------- fewer, larger pieces ----------
// The halls, hallways and grounds are built from well over a thousand small parts. Parts of one material that stand near each
// other are joined here into one, because every separate part costs time in every frame. Models are joined already in Blender.
{
  scene.updateMatrixWorld(true); const heaps = new Map(), twins = new Map(), skip = new Set(libraryParts);
  const under = o => { for (; o; o = o.parent) if (o === roof) return true; return false; };
  const same = m => { const c = x => x ? '#' + x.getHexString() : ''; const k = [m.type, c(m.color), m.roughness, m.metalness, m.side, m.map?.uuid, m.bumpMap?.uuid, m.bumpScale, c(m.emissive), m.emissiveIntensity, m.emissiveMap?.uuid, m.envMap?.uuid, m.envMapIntensity].join(); if (!twins.has(k)) twins.set(k, m); return twins.get(k); };
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || skip.has(o) || o === skyDome || !o.visible || Array.isArray(o.material) || o.material.transparent || !o.geometry.attributes.uv) return;
    o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere, c = s.center.clone().applyMatrix4(o.matrixWorld); if (s.radius > 60) return;
    const m = same(o.material), k = [m.uuid, under(o), o.castShadow, o.receiveShadow, Math.round(c.x / 36), Math.round(c.z / 36)].join(); if (!heaps.has(k)) heaps.set(k, []); heaps.get(k).push([o, m]);
  });
  for (const list of heaps.values()) {
    if (list.length < 2) continue;
    const geos = list.map(([o]) => {
      const g = new THREE.BufferGeometry(), src = o.geometry; for (const n of ['position', 'normal', 'uv']) g.setAttribute(n, src.attributes[n].clone()); const n = src.attributes.position.count;
      const ix = src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i); g.applyMatrix4(o.matrixWorld);
      if (o.matrixWorld.determinant() < 0) for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]];   // a mirrored part would turn inside out
      g.setIndex(ix); return g;
    }), [first, mat] = list[0], one = new THREE.Mesh(mergeGeometries(geos), mat); one.castShadow = first.castShadow; one.receiveShadow = first.receiveShadow; one.name = 'joined';
    (under(first) ? roof : scene).add(one); for (const [o] of list) o.removeFromParent();
  }
  const bare = []; scene.traverse(o => { if (o.isGroup && o !== roof && !o.children.length) bare.push(o); }); for (const o of bare) o.removeFromParent();
  scene.traverse(o => { if (o !== scene && !o.isSprite) { o.updateMatrix(); o.matrixAutoUpdate = false; } });   // none of this ever moves
}

// ---------- where a visitor may stand ----------
const LIM = [3.4, 4.75, 4.2, 4.75];
function inside(x, z, air) {
  if (!air && taken(x, z)) return false;
  const f = siteInside(x, z, air); if (f !== undefined) return f; if (air) return false;
  for (const c of colliders) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return false;
  const rr = Math.hypot(x, z), oct = Math.PI / 4; let a = Math.atan2(x, z); a -= Math.round(a / oct) * oct;
  if (rr > 5.2 && rr < 12.6 && Math.abs(rr * Math.sin(a)) > .62) return false;            // desks fill the space between the aisles
  if (rr * Math.cos(a) < APO - .75) return true;
  for (const k of [0, 1, 2, 3, ...DIAGONALS]) { const t = k * Math.PI / 2, lx = x * Math.cos(t) - z * Math.sin(t), lz = x * Math.sin(t) + z * Math.cos(t); if (lz > APO - 1 && lz < (k > 1 || k % 1 ? Z0 + .7 : Z1 + 1.2) && Math.abs(lx) < (lz < Z0 + .6 ? .8 : LIM[k])) return true; }
  return false;
}

// ---------- what the controls use ----------
export { THREE, renderer, scene, camera, roof, still, floors, colliders, clickable, spinners, places, showCard, inside, repaint, warm, loading };
