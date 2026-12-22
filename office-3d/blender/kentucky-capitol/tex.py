# Textures for the Kentucky State Capitol model.  python3 tex.py <photo dir> <output dir>
# Lunettes: T. Gilbert White's murals of about 1910 (out of copyright), from Wikimedia Commons photos. The pendentive pictures are
# new stand-ins on the real themes, because the murals of 2010 are still in copyright. Everything else is painted here.
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy.ndimage import gaussian_filter, zoom, map_coordinates, distance_transform_edt
from math import pi, sin, cos, sqrt, asin
REF, OUT = sys.argv[1:3]; rng = np.random.default_rng(1910)
def save(a, n, q=86):
    im = a if isinstance(a, Image.Image) else Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)); im.convert('RGB').save(f'{OUT}/{n}.jpg', quality=q)
def noise(n, octs, sx=1, sy=1, p=.55):
    o = np.zeros((n, n)); amp = 1
    for k in octs:
        g = rng.standard_normal((max(2, int(k * sy)), max(2, int(k * sx)))); g = np.pad(g, 3, 'wrap'); z = zoom(g, (n / (g.shape[0] - 6), n / (g.shape[1] - 6)), order=3)
        cy = int(3 * n / (g.shape[0] - 6)); cx = int(3 * n / (g.shape[1] - 6)); o += amp * z[cy:cy + n, cx:cx + n]; amp *= p
    return o / o.std()
def marble(base, vein, n=1024, veins=.5, cloud=.05, f=3, sharp=16):
    a = noise(n, (f, f * 2, f * 4, f * 8, f * 16)); b = noise(n, (f, f * 2, f * 4, f * 8, f * 16, f * 32)); v = np.exp(-np.abs(b) * sharp / 2) * np.clip(.5 + a * .5, 0, 1); c = np.clip(v * veins, 0, 1)[..., None]
    return np.array(base) * (1 + cloud * a[..., None] + .012 * noise(n, (128, 256))[..., None]) * (1 - c) + np.array(vein) * c
def streaky(n=1024):   # Georgia marble: white, with soft grey streaks running aslant
    y, x = np.mgrid[0:n, 0:n] / n; w = noise(n, (2, 4, 8, 16)) * .05; a = noise(n, (3, 6, 12, 24)); o = np.ones((n, n, 3)) * (.80, .785, .765)
    for k, (fx, fy, s, d) in enumerate(((2, 5, 11, .15), (3, 4, 22, .15), (5, 9, 20, .11))):
        t = (x * fx + y * fy + w * (3 + 2 * k)) % 1; v = np.exp(-np.minimum(t, 1 - t) * s) * np.clip(.35 + .5 * np.roll(a, 311 * k, 1), 0, 1); o = o * (1 - (d * 1.9 * v)[..., None] * np.array((1, .96, .88)))
    return o * (1 + .02 * a[..., None] + .012 * noise(n, (64, 128, 256))[..., None])
GA = streaky(); save(GA, 'marble')
def ashlar(src, w, h, nx, ny, tone, groove, n=1024, gw=3):
    """Courses of large blocks, each cut from a different piece of stone."""
    o = np.zeros((n, n, 3)); ch = n // ny
    for j in range(ny):
        off = (n // nx // 2) * (j % 2); bw = n // nx
        for i in range(-1, nx + 1):
            x0, x1 = max(0, i * bw + off), min(n, (i + 1) * bw + off)
            if x1 <= x0: continue
            sx, sy = rng.integers(0, src.shape[1] - bw), rng.integers(0, src.shape[0] - ch); rs = np.random.default_rng(j * 97 + i % nx); t = 1 + tone * rs.standard_normal(); p = src[sy:sy + ch, sx:sx + x1 - x0]; o[j * ch:(j + 1) * ch, x0:x1] = (p if rs.random() < .5 else p[:, ::-1]) * t
            for q in (x0, x1 - 1):
                if 0 < q < n - 1: o[j * ch:(j + 1) * ch, q - 1:q + 1] *= groove + .15
        o[j * ch:j * ch + gw] *= groove; o[j * ch + gw:j * ch + gw + 2] *= 1.08
    return o
save(ashlar(GA, 1, 1, 3, 8, .035, .55), 'ashlar', 88)
save(np.ones((512, 512, 3)) * (.56, .56, .555) * (1 + .10 * noise(512, (128, 256)) + .03 * noise(512, (3, 6)))[..., None], 'granite', 88)
LS = marble((.70, .655, .57), (.60, .55, .47), 512, veins=.15, cloud=.03, f=4); save(ashlar(np.tile(LS, (2, 2, 1)), 1, 1, 3, 8, .04, .7), 'limestone', 86)
VERDE = marble((.10, .16, .13), (.55, .63, .55), 1024, veins=.7, cloud=.25, f=6, sharp=22); 
SERP = marble((.34, .37, .345), (.60, .62, .56), 512, veins=.45, cloud=.09, f=7); SERP *= (1 + .07 * noise(512, (64, 128)))[..., None]; save(SERP, 'serpentine')
CREAM = marble((.80, .73, .63), (.70, .60, .50), 1024, veins=.35, cloud=.035, f=5)
def relief(h, col, depth=1.0, wrap=True, amb=.42, spec=.12):
    m = 'wrap' if wrap else 'nearest'; gy, gx = np.gradient(gaussian_filter(h, .8, mode=m) * depth); n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    l = np.array([-.4, -.62, .68]); l /= np.linalg.norm(l); dif = np.clip(n @ l, 0, 1); r = np.clip(2 * dif * n[..., 2] - l[2], 0, 1) ** 10; ao = np.clip(1 + (gaussian_filter(h, 5, mode=m) - h) * -.05 * depth, .55, 1.15)[..., None]
    return col * (amb + .85 * dif[..., None]) * ao + spec * r[..., None] * np.array((1, .9, .7))
GOLD = np.array((.70, .50, .22)); WH = np.array((.80, .785, .76)); BLUE = np.array((.62, .74, .75)); PALE = np.array((.88, .82, .62))
def rosette(X, Y, R, n=8):
    r = np.hypot(X, Y) / R; t = np.arctan2(Y, X); o = np.zeros_like(X)
    for rad, ph, a in ((1, 0, 14), (.66, pi / n, 20), (.36, 0, 25)):
        e = rad * (.76 + .24 * np.abs(np.cos(n / 2 * (t + ph)))); o = np.maximum(o, np.where(r < e, a * np.sqrt(np.clip(1 - (r / e) ** 4, 0, 1)) + 2 * np.cos(n * (t + ph)), 0))
    return o
# Greek key with small rosettes, one repeat, as on the marble arches
im = Image.new('L', (1024, 256), 0); d = ImageDraw.Draw(im); g = 26
def path(P): d.line(P, fill=255, width=g); [d.rectangle([a - g // 2, b - g // 2, a + g // 2, b + g // 2], fill=255) for a, b in P]
for m in (1, -1): f = lambda x: x if m > 0 else 760 - x; path([(f(0), 205), (f(60), 205), (f(60), 55), (f(310), 55), (f(310), 150), (f(180), 150), (f(180), 105), (f(245), 105)]); path([(f(125), 205), (f(125), 105)])
path([(125, 205), (635, 205)]); path([(760, 205), (1024, 205)]); path([(380, 205), (380, 55)])
d.rectangle([800, 40, 984, 180], outline=255, width=14)
sunk = gaussian_filter(np.asarray(im, float) / 255, 1.2); h = sunk * 9; yy, xx = np.mgrid[0:256, 0:1024]; h += rosette(xx - 892., yy - 110., 50) * .7; h[:10] = 9; h[-10:] = 9
save(relief(h, np.resize(GA[:256], (256, 1024, 3)) * (.80 + .24 * np.clip(h / 9, 0, 1))[..., None], .6), 'key', 90)
yy, xx = np.mgrid[0:384, 0:384]; X = (xx - 191.5) / 192; Y = (yy - 191.5) / 192; m = np.maximum(abs(X), abs(Y)); h = np.where(m > .86, 10, np.where(m > .78, 5, np.where(m > .70, 7 * np.abs(np.sin(np.where(abs(X) > abs(Y), Y, X) * 40)), -9))); h = np.where(m < .7, h + rosette(X, Y, .5) * .7, h); save(relief(h, GA[:384, :384] * .97, .55), 'coffer', 90)
# the ring under the dome: gilt brackets with a rosette in each square between them
v, u = np.mgrid[0:256, 0:512]; p = (u / 256.) % 1; b = np.abs(p) < .12; b |= p > .88; X = (p - .5) * 2; Y = (v / 256. - .5) * 2; h = np.where(b, 20 + 5 * np.cos(p * 2 * pi * 12) + 4 * np.sin(v / 9.), -6 + rosette(X, Y, .56)); fr = (np.maximum(abs(X) / .72, abs(Y) / .82)); h = np.where(~b & (fr > .93), 6, h); c = np.ones((256, 512, 3)) * GOLD * (.74, .70, .62); c[~b & (fr < .93)] *= .62; c[(rosette(X, Y, .56) > 3) & ~b] = GOLD * (.66, .62, .55); RINGT = relief(h, c, .6, spec=.4)
v, u = np.mgrid[0:128, 0:512]; H = np.where(v > 84, np.where((u / 32.) % 1 < .6, 14, 0), 0) + np.where((v > 30) & (v < 78), 12 * np.sqrt(np.clip(1 - (((u / 64.) % 1 - .5) / .36) ** 2 - ((v - 54) / 23.) ** 2, 0, 1)), 0) + np.where(v < 22, 9, 0); BANDT = relief(H, np.ones((128, 512, 3)) * GOLD, .6, spec=.4)
def cap(w=256, hh=256):
    v, u = np.mgrid[0:hh, 0:w]; u = u / w; v = v / hh; H = np.zeros_like(u); x = (u - .5) * 2
    for row, (y0, y1, n, off) in enumerate(((.16, .62, 3, 0), (.42, .8, 4, .5), (.62, 1.0, 5, 0))):
        f = ((x + 1) * n / 2 + off) % 1 - .5; t = np.clip((v - y0) / (y1 - y0), 0, 1); wd = .5 * np.sqrt(np.clip(np.sin(np.clip(t + .06, 0, 1) * pi * .56 + .1), 0, 1)); q = (v > y0) & (v <= y1) & (np.abs(f) < wd); H = np.where(q, np.maximum(H, 10 + 13 * (1 - t) + 6 * row + 7 * np.cos(f * 5) - 5 * np.exp(-(f / .035) ** 2)), H)
    for cx, s in ((-.72, 1), (.72, -1)):
        r = np.hypot(x - cx, (v - .22) * 1.8) / .28; t = np.arctan2((v - .22) * 1.8, x - cx) * s; H = np.where(r < 1, np.maximum(H, 16 + 14 * np.clip(np.cos((r * 2.6 - t / (2 * pi)) * 2 * pi), 0, 1)), H)
    H[v < .1] = 30; return relief(H, np.ones((hh, w, 3)) * GOLD * 1.1, .42, spec=.4)
save(np.concatenate([RINGT, BANDT, np.repeat(cap(), 2, 1)], 0), 'gilt', 90)      # rows of one picture, from the top: ring, band, capital
# skylight of the nave: clear leaded panes, dark bars, green and amber glass at the ends
W, HH = 1024, 384; v, u = np.mgrid[0:HH, 0:W]; a = np.ones((HH, W, 3)) * (.93, .96, 1.0); fine = ((u % 21) < 2) | ((v % 32) < 2); a[fine] *= .72; e = np.minimum(u, W - 1 - u); end = e < 190; q = end & ((((u // 21) + (v // 32)) % 3) == 0) & ((e < 60) | (v < 80) | (v > HH - 80)); a[q] = (.35, .62, .36); q = end & ((((u // 21) + 2 * (v // 32)) % 5) == 1) & ((e < 90) | (v < 90) | (v > HH - 90)); a[q] = (.86, .68, .28)
for x in (190, 351, 512, 673, 834): a[:, x - 5:x + 5] = .06
a[HH // 2 - 5:HH // 2 + 5] = .06; save(a, 'skylight', 90)
# drum windows: a pierced metal grille of rings against the sky
im = Image.new('L', (240 * 2, 400 * 2), 255); d = ImageDraw.Draw(im); s = 160
for j in range(5):
    for i in range(3): x, y = i * s, j * s; d.rectangle([x, y, x + s, y + s], outline=0, width=17); d.ellipse([x + 34, y + 34, x + s - 34, y + s - 34], outline=0, width=22); [d.line([(x + s / 2, y + s / 2), (x + s / 2 + 90 * cos(k), y + s / 2 + 90 * sin(k))], fill=0, width=15) for k in (pi / 4, 3 * pi / 4, 5 * pi / 4, 7 * pi / 4)]; d.ellipse([x + 46, y + 46, x + s - 46, y + s - 46], fill=255)
g = np.asarray(im.resize((240, 400), Image.LANCZOS), float)[..., None] / 255; save(g * (.92, .96, 1.0) + (1 - g) * .03, 'window', 90)
# rotunda floor, 20 m square: white disc of wedges, cream ring, broad verde antique ring, cream marble, dark border along the walls
n = 2048; y, x = (np.mgrid[0:n, 0:n] / n - .5) * 20; r = np.hypot(x, y); t = np.arctan2(y, x); F = np.tile(CREAM, (2, 2, 1)).copy(); GAt = np.tile(GA, (2, 2, 1)); V2 = np.tile(VERDE, (2, 2, 1))
R1, R2, R3 = 2.55, 3.0, 3.85; tile = ((np.floor(t / (2 * pi) * 32)).astype(int) * 7 + np.floor((r - R3) / .95).astype(int) * 3) % 5; F *= (1 + .018 * (tile - 2))[..., None]
j = (np.abs(((t / (2 * pi) * 32) % 1) - .5) * 2 * pi * r / 32 > pi * r / 32 - .012) | (((r - R3) % .95) < .02); F[j & (r > R3)] *= .86
dd = r < R1; F[dd] = GAt[dd] * 1.03; w = np.abs(((t / (2 * pi) * 16) % 1) - .5) * 2 * pi * r / 16 > pi * r / 16 - .01; F[dd & w] *= .75; q = (r > R2) & (r < R3); F[q] = V2[q] * 1.05; q = (r > R1 - .012) & (r < R1 + .012); F[q] *= .6
D, Hh = 8.69, 5.2; wall = np.minimum(D - np.maximum(abs(x), abs(y)), (Hh + D) / sqrt(2) - (abs(x) + abs(y)) / sqrt(2)); q = (wall > .28) & (wall < .72); F[q] = V2[q]; save(F, 'floor', 84)
# herringbone of the upper floors
n = 512; F = np.zeros((n, n, 3)); y, x = np.mgrid[0:n, 0:n]; c = 32; i, j = x // c, y // c; k = (i - j) % 8; hor = k < 4; idx = np.where(hor, (i - k) * 5 + j * 3, i * 7 + (j - (7 - k)) * 2); e = np.where(hor, (y % c < 2) | ((k == 0) & (x % c < 2)), (x % c < 2) | ((k == 7) & (y % c < 2))); F = CREAM[:n, :n] * (.95 + .025 * (idx % 5))[..., None]; F[e] *= .85; save(F, 'floor2')
# ---- lunettes from the photographs: the half round of each picture made square to the eye
def lunette(src, x0, x1, yb, yt, w=1024):
    L = Image.open(f'{REF}/{src}.jpg').convert('RGB').crop((x0, yt, x1, yb)).resize((w, w // 2), Image.LANCZOS); a = np.asarray(L.filter(ImageFilter.UnsharpMask(3, 70, 2)), float) / 255; return a
atl = np.concatenate([lunette('03', 458, 832, 676, 512), lunette('07', 519, 808, 451, 312)], 0); LUN = np.clip((atl - .03) * 1.05, 0, 1)
# ---- pendentive pictures, 12.4 m wide by 5.2 m high each
S = 200; PW, PH = int(12.4 * S), int(5.2 * S); RS = sqrt(D * D + Hh * Hh)
yy, xx = np.mgrid[0:PH, 0:PW]; lx = xx / S - 6.2; hh_ = 5.2 - yy / S; rr = np.sqrt(RS ** 2 - hh_ ** 2); half = pi / 4 - np.arcsin(np.clip(np.sqrt(np.clip(Hh ** 2 - hh_ ** 2, 0, None)) / rr, 0, 1)); edge = rr * np.sin(half); mask = np.abs(lx) < edge
dist = distance_transform_edt(np.pad(mask, 4)[::4, ::4]) * 4 / S; dist = np.clip(zoom(dist[1:-1, 1:-1], (PH / (dist.shape[0] - 2), PW / (dist.shape[1] - 2)), order=1)[:PH, :PW], 0, None)
def shade(img, poly, col, light=.35, fold=0, seed=0):
    """Paint one shape with light from the left, folds if it is cloth, and a soft brush."""
    x0 = max(0, int(min(p[0] for p in poly)) - 4); x1 = min(PW, int(max(p[0] for p in poly)) + 4); y0 = max(0, int(min(p[1] for p in poly)) - 4); y1 = min(PH, int(max(p[1] for p in poly)) + 4)
    if x1 <= x0 or y1 <= y0: return
    m = Image.new('L', (x1 - x0, y1 - y0), 0); ImageDraw.Draw(m).polygon([(a - x0, b - y0) for a, b in poly], fill=255); m = np.asarray(m.filter(ImageFilter.GaussianBlur(1.6)), float) / 255
    dm = distance_transform_edt(m > .5); dm = dm / (dm.max() + 1e-6); gx = np.gradient(gaussian_filter(dm, 3), axis=1); gx = gx / (np.abs(gx).max() + 1e-6); Y, X = np.mgrid[y0:y1, x0:x1]
    s = .80 + light * gx + .22 * dm + (fold * np.sin((X + (Y - y0) * .22) / 6.5 + 2.2 * np.sin(Y / 40. + seed) + seed) if fold else 0) + .03 * rng.standard_normal(X.shape); img[y0:y1, x0:x1] = img[y0:y1, x0:x1] * (1 - m[..., None]) + np.array(col) * s[..., None] * m[..., None]
def ell(cx, cy, a, b, rot=0, n=26): return [(cx + a * cos(t) * cos(rot) - b * sin(t) * sin(rot), cy + a * cos(t) * sin(rot) + b * sin(t) * cos(rot)) for t in np.linspace(0, 2 * pi, n, endpoint=False)]
def limb(p, q, w0, w1):
    p, q = np.array(p, float), np.array(q, float); d_ = q - p; d_ /= np.linalg.norm(d_) + 1e-6; k = np.array((-d_[1], d_[0])); return [tuple(p + k * w0), tuple(q + k * w1), tuple(q + d_ * w1), tuple(q - k * w1), tuple(p - k * w0), tuple(p - d_ * w0)]
def person(img, x, foot, H_, robe, cloak, skin, hair, hands, seed, turn=1, seat=False):
    u = H_ / 8; hip = foot - 4 * u; sh = foot - 6.6 * u; hd = foot - 7.45 * u
    if seat: hip += 1.6 * u; sh += 1.6 * u; hd += 1.6 * u
    w = 1.25 * u; bod = [(x - .95 * u, sh), (x - w, sh + 1.2 * u), (x - .8 * u, hip - .5 * u), (x - 1.25 * u, hip + 1.2 * u), (x - 1.5 * u, foot), (x + 1.5 * u, foot), (x + (2.3 * u if seat else 1.2 * u), hip + 1.2 * u), (x + .85 * u, hip - .5 * u), (x + w, sh + 1.2 * u), (x + .95 * u, sh), (x + .35 * u, sh - .32 * u), (x - .35 * u, sh - .32 * u)]
    shade(img, bod, robe, .4, .11, seed)
    shade(img, [(x - .95 * u * turn, sh - .1 * u), (x - .2 * u * turn, sh - .2 * u), (x + 1.15 * u * turn, hip - .3 * u), (x + 1.4 * u * turn, foot - .9 * u), (x + .5 * u * turn, foot - .7 * u), (x + .2 * u * turn, hip + .2 * u), (x - 1.15 * u * turn, sh + 1.5 * u)], cloak, .4, .13, seed + 2)
    for s, (hx, hy, el) in zip((-1, 1), hands):
        S0 = (x + s * .95 * u, sh + .28 * u); E0 = (x + s * el[0] * u, sh + el[1] * u); H0 = (x + hx * u, sh + hy * u); shade(img, limb(S0, E0, .36 * u, .3 * u), robe if s * turn > 0 else skin, .35, .06, seed); shade(img, limb(E0, H0, .27 * u, .17 * u), skin, .35); shade(img, ell(*H0, .24 * u, .2 * u), skin, .3)
    shade(img, limb((x, sh), (x, hd + .3 * u), .3 * u, .26 * u), np.array(skin) * .85); shade(img, ell(x - .08 * u * turn, hd - .12 * u, .5 * u, .6 * u), hair, .3, .08, seed); shade(img, ell(x + .08 * u * turn, hd, .38 * u, .52 * u, .1 * turn), skin, .35)
    for q in (-.1, .22): shade(img, ell(x + (q + .08) * u * turn, hd - .06 * u, .05 * u, .035 * u), np.array(hair) * .6)
    shade(img, ell(x + .16 * u * turn, hd + .27 * u, .1 * u, .035 * u), np.array(skin) * .62)
SK = [(.86, .62, .47), (.52, .33, .23), (.78, .55, .40), (.68, .46, .33)]
def picture(kind, seed):
    rs = np.random.default_rng(seed); t = np.clip(hh_ / 5.2, 0, 1); c = gaussian_filter(rs.standard_normal((PH // 4, PW // 4)), (9, 26)); c = zoom(c / c.std(), (4, 4), order=1); c = np.pad(c, ((0, PH - c.shape[0]), (0, PW - c.shape[1])), 'edge')
    img = np.array((.93, .80, .62)) * (1 - t[..., None]) + np.array((.50, .68, .80)) * t[..., None]; cl = np.clip(c * .35 - .05, 0, .7)[..., None]; img = img * (1 - cl) + np.array((.98, .93, .86)) * cl
    G = lambda x, y: (int((x + 6.2) * S), int((5.2 - y) * S))
    def hills(y0, a, col, k):
        xs = np.linspace(-6.2, 6.2, 120); P = [G(x, y0 + a * sin(x * k + seed) + a * .5 * sin(x * k * 2.3 + 1)) for x in xs]; shade(img, P + [(PW, PH), (0, PH)], col, .1, .02, seed)
    def rect(x, y, w, h_, col): shade(img, [G(x, y), G(x + w, y), G(x + w, y + h_), G(x, y + h_)], col, .25)
    hills(3.0, .22, (.50, .60, .66), 1.1); hills(2.7, .16, (.52, .62, .48), 1.7)
    if kind == 0:      # Nature: fields, fences, a barn and horses
        hills(2.35, .06, (.80, .70, .38), .9); rect(1.7, 2.6, .9, .5, (.42, .20, .15)); shade(img, [G(1.6, 3.1), G(2.15, 3.45), G(2.7, 3.1)], (.33, .29, .28))
        for i in range(24): x = -4 + i * .36; rect(x, 2.3, .05, .35, (.92, .90, .84))
        for yv in (2.42, 2.56): rect(-4, yv, 8.6, .045, (.92, .90, .84))
        for x in (-2.3, 2.9): shade(img, ell(*G(x, 2.72), .30 * S, .15 * S), (.36, .20, .12)); shade(img, limb(G(x + .25, 2.8), G(x + .45, 3.08), 16, 11), (.36, .20, .12)); shade(img, ell(*G(x + .53, 3.08), 26, 11, .4), (.36, .20, .12)); [shade(img, limb(G(x + q, 2.65), G(x + q, 2.32), 7, 4), (.30, .17, .10)) for q in (-.24, -.16, .14, .22)]
    if kind == 1:      # Industry: river, steamboat, chimneys
        hills(2.45, .02, (.48, .60, .64), .3)
        for i, x in enumerate((1.5, 1.9, 2.3, 2.75, -2.6, -2.2)): h_ = .9 + .25 * (i % 3); rect(x, 2.6, .16, h_, (.56, .36, .30)); [shade(img, ell(*G(x + .1 + .16 * k, 2.7 + h_ + .1 * k), (.09 + .05 * k) * S, (.07 + .03 * k) * S), (.80, .76, .72), .1) for k in range(4)]
        rect(1.35, 2.5, 1.7, .32, (.48, .32, .27)); rect(-3.3, 2.42, 1.3, .14, (.92, .88, .80)); rect(-3.2, 2.56, 1.05, .12, (.86, .80, .70)); rect(-3.1, 2.68, .7, .1, (.93, .90, .84)); shade(img, ell(*G(-1.95, 2.55), 30, 30), (.62, .20, .16)); [rect(x, 2.78, .06, .4, (.16, .14, .14)) for x in (-2.9, -2.7)]
    if kind == 2:      # Culture: a stone arch in the woods, a pillared house
        shade(img, [G(-3.6, 2.4), G(-3.5, 3.4), G(-2.9, 3.65), G(-1.7, 3.55), G(-1.25, 3.2), G(-1.2, 2.4), G(-1.65, 2.4), G(-1.8, 2.95), G(-2.3, 3.2), G(-2.9, 3.0), G(-3.1, 2.4)], (.66, .56, .44), .3, .04); rect(1.6, 2.5, 1.7, .75, (.62, .36, .29)); [rect(1.75 + .33 * i, 2.5, .09, .7, (.93, .91, .86)) for i in range(5)]; shade(img, [G(1.5, 3.25), G(2.45, 3.62), G(3.4, 3.25)], (.88, .85, .78))
    if kind == 3:      # Civitas: a city by the river, a bridge
        for i in range(16): x = -3.6 + i * .27 + (i > 7) * 1.3; rect(x, 2.5, .22, .35 + .8 * abs(sin(i * 2.4)), [(.80, .72, .60), (.70, .64, .60), (.86, .80, .70)][i % 3])
        for x in (1.5, 3.1): rect(x, 2.45, .12, 1.15, (.62, .55, .48))
        rect(.6, 2.72, 3.5, .06, (.52, .46, .42)); xs = np.linspace(1.5, 3.1, 14); P = [G(x, 2.85 + .9 * ((x - 2.3) / .8) ** 2 * .82) for x in xs]; [shade(img, limb(a, b, 3, 3), (.45, .38, .34)) for a, b in zip(P, P[1:])]
    hills(2.1, .05, (.46, .52, .26), 2.1); g = rs.integers(0, 3, 900); 
    for i in range(700): x = rs.uniform(-3.4, 3.4); y_ = rs.uniform(.9, 2.05); shade(img, ell(*G(x, y_), rs.uniform(3, 8), rs.uniform(3, 7)), [(.80, .30, .34), (.95, .86, .60), (.32, .42, .20)][g[i]], .2)
    f0 = G(0, 1.5)[1]; hgt = 2.55 * S
    rob = [((.80, .72, .50), (.30, .44, .28)), ((.36, .46, .58), (.60, .32, .20)), ((.86, .80, .70), (.72, .16, .16)), ((.44, .30, .46), (.84, .66, .34))]; a, b = rob[kind], rob[(kind + 1) % 4]; cc = rob[(kind + 2) % 4]
    person(img, G(-.72, 0)[0], f0 - 10, hgt * .97, a[0], a[1], SK[kind % 4], (.22, .14, .10), [(-1.9, -1.4, (-1.75, .2)), (.5, 1.9, (1.35, 1.5))], 1 + seed, 1)
    person(img, G(.72, 0)[0], f0 - 6, hgt * .95, b[0], b[1], SK[(kind + 1) % 4], (.16, .11, .09), [(-.5, 1.6, (-1.3, 1.5)), (1.6, .9, (1.6, 1.7))], 3 + seed, -1)
    person(img, G(.02, 0)[0], f0 + 26, hgt * .80, cc[0], cc[1], SK[(kind + 2) % 4], (.30, .19, .11), [(-1.0, 2.4, (-1.45, 1.4)), (1.1, 2.3, (1.4, 1.4))], 5 + seed, 1, True)
    hx, hy = G(-.72 - 1.9 * 2.47 / 8, 0)[0], f0 - 10 - hgt * .97 * (6.6 + 1.4) / 8       # what the raised hand holds
    if kind == 0: [shade(img, ell(hx + 9 * i - 18, hy - 34 - 6 * (i % 2), 5, 24, .15 * (i - 2)), (.90, .74, .34)) for i in range(5)]
    if kind == 1: shade(img, limb((hx, hy + 30), (hx, hy - 60), 5, 5), (.45, .30, .18)); shade(img, [(hx - 32, hy - 80), (hx + 32, hy - 80), (hx + 32, hy - 50), (hx - 32, hy - 50)], (.36, .37, .40))
    if kind == 2: shade(img, [(hx - 28, hy - 60), (hx + 26, hy - 68), (hx + 30, hy - 6), (hx - 24, hy + 2)], (.55, .20, .16)); shade(img, [(hx - 22, hy - 56), (hx + 20, hy - 62), (hx + 24, hy - 12), (hx - 18, hy - 5)], (.95, .91, .80))
    if kind == 3: shade(img, limb((hx, hy + 20), (hx, hy - 40), 6, 9), (.72, .54, .24)); shade(img, [(hx - 16, hy - 42), (hx - 6, hy - 92), (hx + 4, hy - 70), (hx + 14, hy - 86), (hx + 16, hy - 42)], (.98, .74, .28))
    # painted relief panel at the foot
    q = (np.abs(lx) < 1.35) & (hh_ > .62) & (hh_ < 1.42); hm = np.zeros((PH, PW)); y0, y1, x0, x1 = int((5.2 - 1.42) * S), int((5.2 - .62) * S), int((6.2 - 1.35) * S), int((6.2 + 1.35) * S); m = Image.new('L', (x1 - x0, y1 - y0), 0); dr = ImageDraw.Draw(m)
    for i in range(6): cx = 60 + i * 84; dr.ellipse([cx - 11, 26, cx + 11, 50], fill=255); dr.polygon([(cx - 17, 50), (cx + 17, 50), (cx + 12, 90), (cx + 20, 138), (cx + 7, 138), (cx, 98), (cx - 9, 138), (cx - 20, 138), (cx - 12, 90)], fill=235); dr.line([(cx, 60), (cx + 36 * (-1) ** i, 72 + 14 * (i % 3))], fill=235, width=9)
    hgt_ = np.asarray(m.filter(ImageFilter.GaussianBlur(3)), float) / 255 * 9; Fm = np.zeros_like(hgt_); Fm[:9] = Fm[-9:] = 10; Fm[:, :9] = Fm[:, -9:] = 10; img[y0:y1, x0:x1] = relief(np.maximum(hgt_, Fm), np.ones((*hgt_.shape, 3)) * (.80, .66, .47), .8, False, spec=0)
    for s in (-1, 1):
        for i in range(60): shade(img, ell(*G(s * (1.5 + .22 * abs(sin(i))), .55 + .017 * i + .1 * sin(i * 2)), rs.uniform(7, 15), rs.uniform(6, 12), rs.uniform(0, 3)), [(.30, .36, .18), (.74, .20, .18), (.86, .66, .28), (.24, .30, .15)][i % 4], .3)
    # borders: blue-green field, gilt line, flowered band
    ang = np.arctan2(hh_ - 2.8, lx); per = lx * 5.2 + hh_ * 5.2; band = (dist > .40) & (dist < .62); k = np.sin(lx * 17) * np.sin(hh_ * 17); fl = np.where((k > .55)[..., None], np.array((.62, .10, .12)), np.where((k < -.35)[..., None], np.array((.33, .38, .18)), np.array((.86, .74, .46))))
    out = np.where((dist < .40)[..., None], BLUE * (.86, .90, .84), img); out = np.where(band[..., None], fl, out); ln = ((dist > .37) & (dist < .41)) | ((dist > .61) & (dist < .65)) | ((dist > .10) & (dist < .13)); out = np.where(ln[..., None], GOLD * 1.05, out); out = np.where((dist > .65)[..., None], out * .84 + np.array((.86, .74, .58)) * .16, out); return np.where((dist <= 0)[..., None], BLUE * .85, out)
rows = [np.asarray(Image.fromarray((np.clip(picture(k, 11 + k), 0, 1) * 255).astype(np.uint8)).resize((2048, 512), Image.LANCZOS)) for k in range(4)]; save(Image.fromarray(np.concatenate(rows, 0)), 'pend', 88)
save(Image.fromarray(rows[1]).resize((2480, 1040)), '../out/pendtest'); 
F_ = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf'
L_ = GA[:192].copy(); L_[128:] = np.tile(SERP, (1, 2, 1))[:64, :1024]; a = Image.fromarray((np.clip(L_, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(a)
for i, tx in enumerate(('HOVSE OF REPRESENTATIVES', 'SENATE', 'LINCOLN')): f = ImageFont.truetype(F_, 40 if i < 2 else 50); d.text((512, 32 + 64 * i), tx, font=f, fill=(58, 50, 42) if i < 2 else (26, 30, 26), anchor='mm')
save(np.concatenate([LUN, np.asarray(a, float) / 255], 0), 'art', 90)                     # one picture: two murals, then three lines of lettering
