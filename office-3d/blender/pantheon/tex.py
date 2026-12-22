# Textures for the Pantheon, all painted by code. Run: python3 tex.py <output dir>
# Colours and the layout of the wall panels follow Panini's painting of the interior (about 1734, public domain),
# which shows the ancient upper wall before it was replaced in the 1750s.
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter, map_coordinates
OUT = sys.argv[1]; rng = np.random.default_rng(7)
def save(a, n, q=86): Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{n}.jpg', quality=q)
def noise(n, octs, p=.55):
    o = np.zeros((n, n), np.float32); amp = 1
    for k in octs:
        g = rng.standard_normal((k, k)); t = np.arange(n) * k / n; z = map_coordinates(g, np.meshgrid(t, t, indexing='ij'), order=3, mode='grid-wrap'); o += amp * z; amp *= p
    return o / o.std()
def marble(base, vein, n=512, veins=.5, cloud=.05, f=3, sharp=16):
    a = noise(n, (f, f * 2, f * 4, f * 8, f * 16)); b = noise(n, (f, f * 2, f * 4, f * 8, f * 16, f * 32)); v = np.exp(-np.abs(b) * sharp / 2) * np.clip(.5 + a * .5, 0, 1); c = np.clip(v * veins, 0, 1)[..., None]
    return np.array(base) * (1 + cloud * a[..., None] + .015 * noise(n, (64, 128))[..., None]) * (1 - c) + np.array(vein) * c
def speck(base, spots, n=512, amt=.2, size=1.1):
    r = np.ones((n, n, 3)) * base * (1 + .05 * noise(n, (3, 6, 12))[..., None])
    for col in spots: m = gaussian_filter(rng.random((n, n)), size, mode='wrap'); t = np.quantile(m, 1 - amt); r[m > t] = np.array(col) * (.9 + .2 * rng.random())
    return r
M = dict(white=marble((.84, .82, .77), (.56, .56, .56), veins=.5), giallo=marble((.74, .60, .38), (.47, .30, .18), veins=.75, cloud=.09, f=4),
    pavon=marble((.80, .77, .72), (.40, .27, .34), veins=.95, cloud=.07, f=5, sharp=9), porph=speck((.36, .17, .175), [(.58, .42, .42), (.25, .10, .11)], amt=.09),
    granite=speck((.53, .52, .50), [(.32, .33, .35), (.70, .70, .69), (.2, .2, .22)], amt=.18), pink=speck((.60, .44, .39), [(.42, .30, .27), (.74, .62, .56), (.3, .26, .26)], amt=.18),
    green=speck((.24, .35, .29), [(.40, .52, .43), (.15, .23, .19)], amt=.14, size=1.6), wood=None)
g = noise(512, (4, 8, 16)); yy, xx = np.mgrid[0:512, 0:512] / 512; M['wood'] = np.array((.30, .17, .09)) * (1 + .22 * np.sin(yy * 2 * np.pi * 22 + g * 1.6) + .06 * rng.standard_normal((512, 1)))[..., None]
for k in ('white', 'giallo', 'pavon', 'porph', 'granite', 'pink', 'green', 'wood'): save(M[k], k, 76)
class Pic:      # a picture measured in metres, y upward from y0
    def __init__(s, w, h, ppm, y0=0, W=None, H=None): s.W, s.H = W or round(w * ppm), H or round(h * ppm); s.sx, s.sy = s.W / w, s.H / h; s.y0 = y0; s.h = h; s.a = np.zeros((s.H, s.W, 3), np.float32)
    def put(s, mask, mat, sub, tone=1):
        ys, xs = sub; o = rng.integers(0, 512, 2); t = M[mat][(np.arange(ys.start, ys.stop) + o[0])[:, None] % 512, (np.arange(xs.start, xs.stop) + o[1])[None] % 512] * tone; s.a[sub] = np.where(mask[..., None], t, s.a[sub])
    def sub(s, x0, x1, y0, y1): return slice(max(0, round((s.h - (y1 - s.y0)) * s.sy)), min(s.H, round((s.h - (y0 - s.y0)) * s.sy))), slice(max(0, round(x0 * s.sx)), min(s.W, round(x1 * s.sx)))
    def rect(s, mat, x0, x1, y0, y1, tone=1, edge=True):
        q = s.sub(x0, x1, y0, y1); sh = s.a[q].shape[:2]
        if 0 in sh: return
        s.put(np.ones(sh, bool), mat, q, tone)
        if edge and min(sh) > 8: s.a[q][:2] *= .62; s.a[q][:, :2] *= .7; s.a[q][-2:] *= 1.12; s.a[q][:, -2:] *= 1.06
    def disc(s, mat, cx, cy, rx, ry=None, tone=1, rim=None):
        ry = ry or rx
        if rim: s.disc(rim, cx, cy, rx * 1.18, ry * 1.18 if ry != rx else rx * 1.18)
        q = s.sub(cx - rx, cx + rx, cy - ry, cy + ry); v, u = np.mgrid[q]; m = ((u + .5) / s.sx - cx) ** 2 / rx ** 2 + (s.h + s.y0 - (v + .5) / s.sy - cy) ** 2 / ry ** 2; s.put(m < 1, mat, q, tone); e = (m < 1) & (m > .93); s.a[q][e] *= .7
    def framed(s, mat, fr, x0, x1, y0, y1, t=.1, line='white'): s.rect(fr, x0, x1, y0, y1); s.rect(line, x0 + t, x1 - t, y0 + t, y1 - t); s.rect(mat, x0 + t * 1.45, x1 - t * 1.45, y0 + t * 1.45, y1 - t * 1.45)
# the wall between two recesses, 5.67 m wide, floor to architrave (10.6 m)
W = 5.67; p = Pic(W, 10.6, 0, 0, 1024, 1920); p.rect('white', 0, W, 0, 10.6)
p.rect('pavon', 0, W, 0, 2.1, .97); p.rect('white', 0, W, 1.9, 2.1); p.rect('white', 0, W, 0, .35)
p.rect('green', 0, W, 2.1, 7.0)
for x in (.0, W - .98):
    a, b = x + .1, x + .88
    p.framed('giallo', 'white', a, b, 2.25, 3.1, .05); p.framed('porph', 'white', a, b, 3.2, 5.6, .05); p.disc('white', (a + b) / 2, 4.4, .3, .62); p.disc('pavon', (a + b) / 2, 4.4, .2, .48, .82); p.framed('giallo', 'white', a, b, 5.7, 6.85, .05)
p.rect('white', 0, W, 7.0, 7.22); p.rect('green', 0, W, 7.22, 9.2)
for x in (.12, W - 1.57): p.framed('giallo', 'white', x, x + 1.45, 7.38, 9.05, .06); p.disc('porph', x + .725, 8.2, .46, rim='white')
p.framed('giallo', 'white', 1.72, W - 1.72, 7.38, 9.05, .06); p.rect('white', 0, W, 9.2, 9.36)
for i in range(7): p.rect('porph' if i % 2 == 0 else 'giallo', .06 + i * (W - .12) / 7, .06 + (i + 1) * (W - .12) / 7, 9.36, 10.6)
save(p.a, 'bay', 78)
# back wall of a recess, 9 m wide and repeated around the round ones
W = 9.0; p = Pic(W, 10.6, 0, 0, 1024, 1152); p.rect('white', 0, W, 0, 10.6); p.rect('pavon', 0, W, 0, 1.3)
for i in range(3):
    x = i * 3 + .15; p.framed('pavon', 'white', x, x + 2.7, 1.6, 6.2, .1, 'porph'); p.framed('giallo', 'white', x, x + 2.7, 6.9, 8.7, .1, 'porph'); p.disc('porph' if i % 2 else 'green', x + 1.35, 7.8, .6, rim='white')
p.rect('white', 0, W, 6.35, 6.75); p.rect('white', 0, W, 8.85, 9.2); p.rect('porph', 0, W, 9.35, 10.4); save(p.a, 'recess', 80)
# the ancient upper wall: one of 16 bays, a window and then panels between four small pilasters. 8.5 m by 6.7 m
W = 8.5; p = Pic(W, 6.7, 0, 0, 1408, 1120); p.rect('white', 0, W, 0, 6.7, .97)
def grille(p, x0, x1, y0, y1):
    p.rect('green', x0, x1, y0, y1, .13); n = 5; q = p.sub(x0, x1, y0, y1)
    for i in range(n + 1): x = x0 + (x1 - x0) * i / n; p.rect('giallo', x - .035, x + .035, y0, y1, .33, False)
    for j in range(9): y = y0 + (y1 - y0) * j / 8; p.rect('giallo', x0, x1, y - .035, y + .035, .33, False)
for s in (-1, 1): p.rect('pavon', W / 2 + s * .95 - .3, W / 2 + s * .95 + .3, .1, 4.6)
p.rect('giallo', W / 2 - 1.05, W / 2 + 1.05, .1, 4.5, .8); grille(p, W / 2 - .85, W / 2 + .85, .3, 4.3); p.framed('porph', 'white', W / 2 - 1.2, W / 2 + 1.2, 5.05, 6.4, .08); p.disc('green', W / 2, 5.72, .42, rim='white')
for a, b, k in ((.25, .95, 0), (1.33, 2.55, 1), (W - 2.55, W - 1.33, 1), (W - .95, W - .25, 0)):
    if k: p.framed('pavon', 'green', a, b, 1.6, 5.0, .13); p.framed('porph', 'white', a, b, .15, 1.4, .05); p.framed('porph', 'white', a, b, 5.2, 6.4, .05)
    else: p.framed('porph', 'white', a, b, 1.95, 4.65, .05); p.framed('pavon', 'green', a, b, .15, 1.8, .06); p.framed('pavon', 'green', a, b, 4.8, 6.4, .06); p.disc('porph', (a + b) / 2, .97, .26, rim='white'); p.disc('porph', (a + b) / 2, 5.6, .26, rim='white')
save(p.a, 'upper', 78)
# floor: a chequer of squares holding circles and squares holding squares, between white bands. One repeat is 7.7 m
S = 7.7; p = Pic(S, S, 0, 0, 1536, 1536); p.rect('pavon', 0, S, 0, S, 1, False); h = S / 2; bw = .82
for i in range(2):
    for j in range(2):
        cx, cy = (i + .5) * h, (j + .5) * h; r = (h - bw) / 2; p.rect('white', cx - r - .07, cx + r + .07, cy - r - .07, cy + r + .07)
        if (i + j) % 2 == 0: p.rect('giallo', cx - r, cx + r, cy - r, cy + r); p.disc('porph' if i else 'granite', cx, cy, r * .86, rim='white')
        else: p.rect('granite' if i else 'porph', cx - r, cx + r, cy - r, cy + r); p.rect('white', cx - r * .74, cx + r * .74, cy - r * .74, cy + r * .74); p.rect('pavon' if i else 'giallo', cx - r * .69, cx + r * .69, cy - r * .69, cy + r * .69)
for i in range(2):
    for j in range(2): p.rect('porph', i * h - .3, i * h + .3, j * h - .3, j * h + .3)
q = p.a; q[-8:] = q[:8][::-1]; save(q * (1 + .05 * noise(1536, (2, 4, 7))[..., None]), 'floor', 78)
# dome concrete: three weathered coffers and one plain piece. Shadow deepens toward the bottom of each coffer
c = np.ones((1024, 1024, 3)) * np.array((.60, .57, .52)) * (1 + .07 * noise(1024, (4, 8, 16, 32, 64, 128), .7) - .05 * np.clip(noise(1024, (3, 6, 12, 40)), 0, 2))[..., None]
v, u = np.mgrid[0:512, 0:512] / 512; m = np.maximum(np.abs(u - .5), np.abs(v - .5)) * 2; dep = np.clip((.76 - m) / .5, 0, 1)
for i, j in ((0, 0), (0, 1), (1, 0)): c[i * 512:(i + 1) * 512, j * 512:(j + 1) * 512] *= (1 - .34 * dep + .05 * (np.abs(m - .78) < .012))[..., None] * np.array((1, .985, .96)) ** (dep[..., None] * 2)
save(c, 'dome', 80)
# brick with the relieving arches left to the model; one repeat is 4 m by 4 m
b = np.ones((1024, 1024, 3)) * np.array((.60, .50, .41)); rows = 64
for r in range(rows):
    y0 = r * 16; x = -rng.integers(0, 60)
    while x < 1024:
        w = rng.integers(54, 90); t = rng.uniform(.80, 1.14); col = np.array((.56, .34, .24)) * t if rng.random() < .8 else np.array((.62, .45, .32)) * t; b[y0 + 2:y0 + 16, max(0, x):x + w - 3] = col; x += w
save(b * (1 + .06 * noise(1024, (3, 6, 12, 64))[..., None]), 'brick', 80)
# the inscription on the porch
W, H = 2048, 104; im = Image.fromarray((np.clip(np.tile(M['white'], (1, 4, 1))[:H] * .93, 0, 1) * 255).astype(np.uint8)); f = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf', 104)
t = 'M·AGRIPPA·L·F·COS·TERTIVM·FECIT'; d = ImageDraw.Draw(im); w = d.textlength(t, font=f); lay = Image.new('L', (int(w) + 8, 80)); ImageDraw.Draw(lay).text((4, 40), t, font=f, fill=255, anchor='mm' if 0 else 'lm'); lay = lay.resize((1500, 84)); im.paste(Image.new('RGB', lay.size, (52, 42, 34)), (274, 10), lay); im.save(f'{OUT}/inscription.jpg', quality=90)
