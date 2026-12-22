# Textures for St. Peter's. Dome mosaics: Weldon Kennedy's photo (CC BY 2.0), unwrapped by unwrap.py + straighten.py.
# Star bands, egg-and-dart and gilt vault: "Saint Peter's Baldachin.jpg" (public domain). Pendentive: photo of the St. Luke mosaic.
import numpy as np, sys, os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, zoom, map_coordinates
from math import pi
REF, MID, OUT = sys.argv[1:4]; rng = np.random.default_rng(3)
FT = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'
def save(a, n, q=86):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); im.convert('RGB').save(f'{OUT}/{n}.jpg', quality=q)
d = np.asarray(Image.open(MID + '/dome2.png').convert('RGB'), np.float32) / 255
# mosaic glints and a little sharpening where the photo runs out of detail
d = d + .8 * (d - gaussian_filter(d, (2.2, 2.2, 0))); d = d * (1 + .05 * rng.standard_normal(d.shape[:2])[..., None]); save(d * 1.08, 'dome', 88)
def noise(n, octs, sx=1, sy=1, p=.55):
    o = np.zeros((n, n)); amp = 1
    for k in octs:
        g = rng.standard_normal((max(2, int(k * sy)), max(2, int(k * sx)))); g = np.pad(g, ((3, 3), (3, 3)), 'wrap'); z = zoom(g, (n / (g.shape[0] - 6), n / (g.shape[1] - 6)), order=3)
        cy = int(3 * n / (g.shape[0] - 6)); cx = int(3 * n / (g.shape[1] - 6)); o += amp * z[cy:cy + n, cx:cx + n]; amp *= p
    return o / o.std()
def marble(base, vein, n=768, veins=.5, cloud=.05, f=3, sharp=16):
    a = noise(n, (f, f * 2, f * 4, f * 8, f * 16)); b = noise(n, (f, f * 2, f * 4, f * 8, f * 16, f * 32)); v = np.exp(-np.abs(b) * sharp / 2) * np.clip(.5 + a * .5, 0, 1); c = np.clip(v * veins, 0, 1)[..., None]
    return np.array(base) * (1 + cloud * a[..., None] + .012 * noise(n, (128, 256))[..., None]) * (1 - c) + np.array(vein) * c
M = dict(white=marble((.86, .84, .80), (.55, .55, .56), veins=.55), grey=marble((.55, .57, .60), (.82, .83, .84), veins=.6, cloud=.09), red=marble((.52, .25, .20), (.83, .70, .62), veins=.6, cloud=.16, f=5), giallo=marble((.80, .60, .32), (.50, .28, .16), veins=.5, cloud=.1, f=4), green=marble((.20, .30, .25), (.62, .70, .62), veins=.5, cloud=.2, f=5), pink=marble((.76, .60, .52), (.92, .86, .80), veins=.6, cloud=.1, f=4))
for k, v in M.items(): save(v, k)
save(marble((.75, .69, .61), (.90, .87, .82), veins=.5, cloud=.05, f=3), 'wall')
def relief(h, col, depth=1.0, wrap=True, amb=.42, spec=.55):
    """Light a height map so painted ornament reads as carving."""
    gy, gx = np.gradient(gaussian_filter(h, .8, mode='wrap' if wrap else 'nearest') * depth); n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    l = np.array([-.4, -.62, .68]); l /= np.linalg.norm(l); dif = np.clip(n @ l, 0, 1); r = np.clip(2 * dif * n[..., 2] - l[2], 0, 1) ** 10
    ao = np.clip(1 + (gaussian_filter(h, 5, mode='wrap' if wrap else 'nearest') - h) * -.05 * depth, .55, 1.15)[..., None]
    return col * (amb + .8 * dif[..., None]) * ao + spec * r[..., None] * np.array((1, .88, .6))
GOLD = np.array((.80, .58, .24)); WH = np.array((.88, .85, .79)); BL = np.array((.13, .19, .42))
yy, xx = np.mgrid[0:512, 0:512]; X = (xx - 255.5) / 256; Y = (yy - 255.5) / 256; rr = np.hypot(X, Y); th = np.arctan2(Y, X)
def rosette(R, n=8, x0=0, y0=0):
    r = np.hypot(X - x0, Y - y0) / R; t = np.arctan2(Y - y0, X - x0); o = np.zeros_like(X)
    for rad, ph, a in ((1, 0, 18), (.68, pi / n, 24), (.4, 0, 28)):
        e = rad * (.78 + .22 * np.abs(np.cos(n / 2 * (t + ph)))); o = np.maximum(o, np.where(r < e, a * np.sqrt(np.clip(1 - (r / e) ** 4, 0, 1)) + 3 * np.cos(n * (t + ph)) + 6 * (rad < 1), 0))
    return np.maximum(o, np.where(r < .16, 40 * np.sqrt(np.clip(1 - (r / .16) ** 2, 0, 1)), 0))
def egg(u, v):  # egg-and-dart along u (0..n), v 0..1
    f = u % 1 - .5; e = np.clip(1 - (f / .33) ** 2 - ((v - .5) / .46) ** 2, 0, 1) ** .5; s = np.clip(1 - np.abs(np.hypot(f / .45, (v - .5) / .62) - .95) / .12, 0, 1); return 12 * e + 6 * s
# one coffer of the great vaults: white ribs, gilt egg-and-dart, deep gilt panel with a rosette
m = np.maximum(np.abs(X), np.abs(Y)); along = np.where(np.abs(X) > np.abs(Y), Y, X)
h = np.zeros_like(X); c = np.ones((512, 512, 3)) * WH
def ring(a, b): return (m > a) & (m <= b)
g = ring(.66, .80); h[g] = egg(along[g] * 8 + .5, (m[g] - .66) / .14); c[g] = GOLD * .85
g = ring(.58, .66); c[g] = WH; h[g] = 4; g = ring(.50, .58); h[g] = 6 * np.clip(np.cos(along[g] * 60), 0, 1); c[g] = GOLD
g = m <= .50; h[g] = -10 + rosette(.47)[g] + 1.2 * np.sin(X * 90)[g] * np.sin(Y * 90)[g]; c[g] = GOLD * (.62 + .5 * np.clip(rosette(.47)[g] / 24, 0, 1))[:, None]
g = ring(.86, .97); q = rosette(.05); c[g] = GOLD * .9; h[g] = (5 * np.abs(np.sin(along * 22)) + 3)[g]; h = gaussian_filter(h, 1)
save(relief(h, c, .55), 'coffer', 90)
# strips: egg-and-dart, acanthus/rinceau, dentils and modillions
def strip(n, w, hh, fn, col, dep=.6): v, u = np.mgrid[0:hh, 0:w]; H, C = fn(u / w, v / hh, col); save(relief(H, C, dep), n, 90)
strip('egg', 512, 64, lambda u, v, c: (egg(u * 8, v), np.ones((*u.shape, 3)) * GOLD), None)
def rin(u, v, c):
    H = np.zeros_like(u); p = u * 4
    for k in range(-1, 5):
        for s in (0, 1):
            cx = k + .25 + .5 * s; cy = .5 + (.1 if s else -.1); r = np.hypot((p - cx) * 1.5, (v - cy) * 1.05); t = np.arctan2(v - cy, p - cx) * (1 if s else -1); sp = np.abs(((r * 13 - t / (2 * pi) * 2.2) % 2.2) - 1.1); H = np.maximum(H, np.where(r < .47, 12 * np.clip(1 - sp / .75, 0, 1) + 9 * (r < .1) + 4 * np.clip(np.cos(t * 7), 0, 1) * (r > .3), 0))
    C = np.where((H > 2)[..., None], GOLD, WH * .97); return H, C
strip('rinceau', 1024, 256, rin, None, .45)
def cor(u, v, c):  # cornice: dentils, eggs, modillions with rosettes between, leafy edge (v runs downward)
    H = np.zeros_like(u); C = np.ones((*u.shape, 3)) * WH; p = u * 4
    b = v > .82; H[b] = np.where((u[b] * 16) % 1 < .62, 14, 0); b = (v > .68) & (v <= .8); H[b] = egg(u[b] * 16, (v[b] - .68) / .12)
    b = (v > .28) & (v <= .66); f = p % 1 - .5; md = np.abs(f) < .2; H[b] = np.where(md[b], 26 + 5 * np.cos(f[b] * 40) + 6 * np.cos((v[b] - .28) * 20), 0); q = (np.hypot(np.abs(f) - .5, (v - .48) * 1.05) < .16) & b; H[q] = 10 + 4 * np.cos(np.arctan2(v[q] - .48, np.abs(f[q]) - .5) * 6); C[b & ~md] *= .8; C[q] = GOLD
    b = v <= .1; H[b] = 8 * np.abs(np.sin(u[b] * pi * 24)) + 6; C[b] = GOLD; return H, C
strip('cornice', 1024, 256, cor, None, .5)
# gold cornice under the drum (paired gilt modillions, as in the photograph)
strip('modil', 1024, 256, lambda u, v, c: (lambda f: (np.where((np.abs(f - .3) < .13) | (np.abs(f - .68) < .13), 22 * (v > .3) * (v < .85), 0) + 9 * (v > .87) * ((u * 32) % 1 < .6) + egg(u * 16, np.clip(v / .22, 0, 1)) * (v < .22), np.where(((np.abs(f - .3) < .13) | (np.abs(f - .68) < .13) | (v > .87) | (v < .22))[..., None], WH, GOLD * .75)))((u * 8) % 1), None, .5)
# Corinthian capital: two rows of leaves, corner scrolls, abacus
def cap(u, v, c):
    H = np.zeros_like(u); x = (u - .5) * 2; k = 1
    for row, (y0, y1, n, off) in enumerate(((.16, .62, 3, 0), (.42, .8, 4, .5), (.62, 1.0, 5, 0))):
        f = (x + 1) * n / 2 + off; ff = f % 1 - .5; t = np.clip((v - y0) / (y1 - y0), 0, 1); wd = .5 * np.sqrt(np.clip(np.sin(np.clip(t + .06, 0, 1) * pi * .56 + .1), 0, 1)) * (1 - .12 * np.abs(np.sin(t * 22))); q = (v > y0) & (v <= y1) & (np.abs(ff) < wd); L = 10 + 13 * (1 - t) + 6 * row + 7 * np.cos(ff * 5) - 5 * np.exp(-(ff / .035) ** 2) + 2 * np.cos(np.abs(ff) * 45 - t * 14); H = np.where(q, np.maximum(H, L), H)
    for cx, s in ((-.72, 1), (.72, -1), (-.16, -1), (.16, 1)):
        R = .26 if abs(cx) > .5 else .15; r = np.hypot((x - cx), (v - .22) * 1.8) / R; t = np.arctan2((v - .22) * 1.8, (x - cx)) * s; H = np.where(r < 1, np.maximum(H, 16 + 14 * np.clip(np.cos((r * 2.6 - t / (2 * pi)) * 2 * pi), 0, 1)), H)
    b = v < .1; H[b] = 32; H = np.where(np.hypot(x, (v - .07) * 1.8) < .12, 40, H); return H, np.ones((*u.shape, 3)) * c
strip('capwhite', 384, 384, cap, WH, .42); strip('capgold', 384, 384, cap, GOLD * 1.05, .42)
# lettered bands
def band(n, texts, w, hh, col=(26, 38, 92), bg=GOLD, size=.74, dark=False):
    a = np.ones((hh, w, 3)) * bg * (1 + .10 * rng.standard_normal((hh, w)))[..., None] * 1.05; im = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); dr = ImageDraw.Draw(im)
    f = ImageFont.truetype(FT, int(hh * size)); need = dr.textlength(texts, font=f); lay = Image.new('L', (int(need) + 20, hh)); ImageDraw.Draw(lay).text((10, hh * .5), texts, font=f, fill=255, anchor='lm'); lay = lay.resize((int(w * .985), hh)); im.paste(Image.new('RGB', lay.size, col), (int(w * .008), 0), lay); save(im, n, 88)
band('tves', 'TV ES PETRVS ET SVPER HANC PETRAM AEDIFICABO ECCLESIAM MEAM ET TIBI DABO CLAVES REGNI CAELORVM ✠'.replace('✠', '+'), 4096, 96)
band('frieze', 'HINC VNA FIDES MVNDO REFVLGET  +  HINC SACERDOTII VNITAS EXORITVR  +  ', 4096, 160)
# pendentives: straighten the St. Luke photograph so the oval medallion is a circle
def star(dr, x, y, r, col=(214, 170, 78)):
    p = []
    for i in range(16): a = i * pi / 8 + .2; q = r if i % 2 == 0 else r * .36; p.append((x + q * np.cos(a), y + q * np.sin(a)))
    dr.polygon(p, fill=col)
N = 1024; v, u = np.mgrid[0:N, 0:N]; u = (u / N - .5) * 2; v = (v / N - .5) * 2       # picture spans 17 m
im = Image.fromarray((np.clip(np.ones((N, N, 3)) * np.array((.27, .35, .53)) * (1.0 + .12 * rng.standard_normal((N, N)))[..., None], 0, 1) * 255).astype(np.uint8)); dr = ImageDraw.Draw(im)
for i in range(22):
    for j in range(22): star(dr, (i + .5 * (j % 2)) * 48, j * 48, 13)
bg = np.asarray(im, np.float32) / 255
def pend(n, src, c, cov, hide):  # the ellipse of the mosaic itself becomes a circle; the spandrels round it follow
    L = np.asarray(Image.open(f'{REF}/{src}.jpg').convert('RGB'), np.float32) / 255; ew, ev = np.linalg.eigh(np.array(cov, float)); Q = ev @ np.diag(np.sqrt(ew)) @ ev.T / .41
    Px = c[0] + Q[0, 0] * u + Q[0, 1] * v; Py = c[1] + Q[1, 0] * u + Q[1, 1] * v; ok = (Px > 4) & (Px < 1275) & (Py > 4) & (Py < 848) & ~hide(Px, Py)
    S = np.dstack([map_coordinates(L[..., k], [Py, Px], order=1, mode='nearest') for k in range(3)]); w = gaussian_filter(ok.astype(np.float32), 9)[..., None]; w = np.clip(w * 2 - 1, 0, 1); save(bg * (1 - w) + np.clip(S, 0, 1) ** .8 * 1.1 * w, n, 90)
pend('pend0', 'luke', (650, 450), [[340 ** 2, -11000], [-11000, 290 ** 2]], lambda x, y: x < 0)
pend('pend1', 'mark', (684, 497), [[266 ** 2, 11000], [11000, 240 ** 2]], lambda x, y: (x > 1130) & (y < 130) | (x > 1200) & (y < 400))
# God the Father in the lantern, from the dome photograph
b = Image.open(REF + '/dome_b.jpg').convert('RGB'); cx, cy, R = 1881, 1000, 100; c = np.asarray(b.crop((cx - R, cy - R, cx + R, cy + R)).resize((512, 512), Image.LANCZOS), np.float32) / 255; save(c ** .75, 'father', 90)
# window: leaded glass against a bright sky
w = np.ones((512, 256, 3)) * (.93, .96, 1.0) * (1 + .03 * noise(512, (4, 8))[:, :256, None]); w[:, ::64] = .35; w[:, 1::64] = .35; w[::64] = .35; w[1::64] = .35; w[:, -4:] = .3; w[:4] = .3; save(w, 'window')
# floor under the dome: rings, a sixteen-point star and discs in coloured marbles
n = 2048; Yf, Xf = np.mgrid[0:n, 0:n]; Xf = (Xf / n - .5) * 2; Yf = (Yf / n - .5) * 2; r = np.hypot(Xf, Yf); t = np.arctan2(Yf, Xf)
T = {k_: np.tile(v_, (3, 3, 1))[:n, :n] for k_, v_ in M.items()}; F = T['white'].copy()
def put(mk, k_): F[mk] = T[k_][mk]
ck = ((np.floor((Xf + Yf) * 14) + np.floor((Xf - Yf) * 14)) % 2 == 0); put(ck, 'grey'); put(r < .97, 'white'); put((r < .97) & (r > .95), 'grey'); put((r < .93) & (r > .90), 'red'); a = np.abs(((t / (2 * pi) * 32) % 1) - .5) * 2
put((r < .88) & (r > .66) & (a * 1.0 > (r - .66) / .22), 'grey'); put((r < .66) & (r > .635), 'giallo'); s16 = np.abs(((t / (2 * pi) * 16) % 1) - .5) * 2
put((r < .635), 'grey'); put((r < .28 + .33 * s16) & (r < .62), 'white'); put((r < .24 + .26 * s16), 'red'); put((r < .22 + .18 * s16), 'giallo'); put(r < .22, 'white')
tt = (np.floor(t / (2 * pi) * 16) + .5) / 16 * 2 * pi; dd = np.hypot(Xf - .79 * np.cos(tt), Yf - .79 * np.sin(tt)); put(dd < .055, 'white'); put(dd < .047, 'red'); put(dd < .02, 'giallo'); save(F * .97, 'floor', 86)
# floor of the arms: squares framing discs
n = 1024; Yf, Xf = np.mgrid[0:n, 0:n]; Xf = (Xf / n - .5) * 2; Yf = (Yf / n - .5) * 2; T = {k_: np.tile(v_, (2, 2, 1))[:n, :n] for k_, v_ in M.items()}; F = T['white'].copy(); m = np.maximum(abs(Xf), abs(Yf)); r = np.hypot(Xf, Yf)
put(m > .88, 'grey'); put((m < .84) & (abs(Xf) + abs(Yf) > .86), 'grey'); put((abs(Xf) + abs(Yf) < .8) & (abs(Xf) + abs(Yf) > .74), 'red'); put(r < .5, 'grey'); put(r < .44, 'red'); put(r < .3, 'giallo'); put(r < .1, 'white'); save(F * .97, 'floor2', 86)
# wall panel: white frame, coloured field, inlaid oval with a dove-like cartouche
for nm, a_, b_ in (('panel', 'pink', 'grey'), ('panel2', 'grey', 'red')):
    F = M['white'][:512, :512].copy(); T = {k_: v_[:512, :512] for k_, v_ in M.items()}; mx = np.maximum(abs(X), abs(Y)); put(mx < .84, 'giallo'); put(mx < .81, a_); put(mx < .62, 'white'); put(mx < .59, b_); e = np.hypot(X / .42, Y / .52); put(e < 1, 'white'); put(e < .9, 'green' if nm == 'panel' else 'pink'); save(F, nm)
# dove window of the tribune
n = 512; r = np.hypot(X, Y * .8); t = np.arctan2(Y, X); g = np.exp(-(r / .55) ** 2)[..., None]; A = np.array((1, .55, .1)) * (1 - g) + np.array((1, .93, .6)) * g; A = A * (.86 + .14 * np.cos(t * 24))[..., None]; im = Image.fromarray((np.clip(A, 0, 1) * 255).astype(np.uint8)); dr = ImageDraw.Draw(im)
dr.polygon([(256, 215), (150, 150), (70, 170), (150, 205), (225, 262), (238, 330), (215, 372), (256, 356), (297, 372), (274, 330), (287, 262), (362, 205), (442, 170), (362, 150)], fill=(255, 252, 232)); dr.ellipse([240, 196, 272, 236], fill=(255, 252, 232)); save(im.filter(ImageFilter.GaussianBlur(2)), 'dove')
