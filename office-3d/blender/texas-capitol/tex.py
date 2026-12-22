# Small ornament and plaster textures, painted here from the drawings; portraits cropped from HABS photographs (public domain).
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter
from math import pi
SRC, OUT = sys.argv[1:3]; rng = np.random.default_rng(3)
CREAM = np.array((.93, .885, .76)); TAN = np.array((.80, .66, .44)); BROWN = np.array((.50, .34, .18))
def save(a, n, q=86): Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{n}.jpg', quality=q)
def relief(h, col, d=1.0, amb=.5):
    gy, gx = np.gradient(gaussian_filter(h, .8, mode='wrap') * d); n = np.dstack([-gx, -gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); l = np.array([-.4, -.62, .68]); l /= np.linalg.norm(l); dif = np.clip(n @ l, 0, 1); ao = np.clip(1 + (h - gaussian_filter(h, 6, mode='wrap')) * .035, .5, 1.12)
    return col * ((amb + .72 * dif) * ao)[..., None]
def grid(w, h): v, u = np.mgrid[0:h, 0:w]; return u / w, v / h
def leaf(w, h, n, base, deep):         # running acanthus: scrolls with split leaves
    u, v = grid(w, h); H = np.zeros_like(u); p = u * n; asp = w / h / n
    for k in range(-1, n + 1):
        for s in (0, 1):
            cx, cy = k + .25 + .5 * s, .5 + (.1 if s else -.1); X, Y = (p - cx) * asp, v - cy; r = np.hypot(X, Y); t = np.arctan2(Y, X) * (1 if s else -1); sp = np.abs(((r * 11 - t / (2 * pi) * 2.2) % 2.2) - 1.1); H = np.maximum(H, np.where(r < .5, 12 * np.clip(1 - sp / .7, 0, 1) + 9 * (r < .1) + 5 * np.clip(np.cos(t * 7), 0, 1) * (r > .27), 0))
    m = np.clip(H / 7, 0, 1)[..., None]; return relief(H, deep * (1 - m) + base * m, .5)
save(leaf(512, 256, 2, CREAM, TAN * .92), 'leaf'); save(leaf(512, 64, 6, CREAM, TAN * .85), 'leaftrim')
u, v = grid(512, 64); f = (u * 8) % 1 - .5; e = 12 * np.clip(1 - (f / .33) ** 2 - ((v - .5) / .46) ** 2, 0, 1) ** .5 + 6 * np.clip(1 - np.abs(np.hypot(f / .45, (v - .5) / .62) - .95) / .12, 0, 1); save(relief(e, np.ones((64, 512, 3)) * CREAM * np.clip(.72 + e / 14, 0, 1)[..., None], .6), 'egg')
b = np.where((u * 10) % 1 < .6, 14.0, 0); save(relief(b, np.ones((64, 512, 3)) * CREAM * (.55 + .45 * (b > 0))[..., None], .5), 'dentil')
f = (u * 5) % 1 - .5; b = 14 * np.sqrt(np.clip(1 - (f / .36) ** 2 - ((v - .5) / .36) ** 2, 0, 1)); save(relief(b, np.ones((64, 512, 3)) * CREAM * (.72 + .28 * (b > 0))[..., None], .5), 'beads')
u, v = grid(128, 512); x = np.abs(u - .5) * 2; H = np.zeros_like(u)          # bound laurel, for the ribs, bands, wreaths and garlands
for r in range(10):
    for o in (.18, .52, .84): cy = (r + (.5 if o == .52 else 0)) / 10; dy = (v - cy - (x - o) * .06 + .5) % 1 - .5; H = np.maximum(H, 13 * np.sqrt(np.clip(1 - ((x - o) / .2) ** 2 - (dy / .056) ** 2, 0, 1)))
bnd = np.abs(((v + .25 * (u - .5)) % .5) - .25) < .022; H = np.where(bnd, 15, H); C = np.where((H > 3)[..., None], CREAM * .97, TAN * .72); C[bnd] = TAN * .95; lau = relief(H, C, .55); save(lau, 'laurel')
save(np.rot90(lau).copy(), 'laurel2')
def cap(col, bg, n):
    u, v = grid(256, 256); H = np.zeros_like(u); x = (u - .5) * 2
    for row, (y0, y1, k, off) in enumerate(((.16, .62, 3, 0), (.42, .8, 4, .5), (.62, 1.0, 5, 0))):
        f = (x + 1) * k / 2 + off; ff = f % 1 - .5; t = np.clip((v - y0) / (y1 - y0), 0, 1); wd = .5 * np.sqrt(np.clip(np.sin(np.clip(t + .06, 0, 1) * pi * .56 + .1), 0, 1)) * (1 - .12 * np.abs(np.sin(t * 22))); q = (v > y0) & (v <= y1) & (np.abs(ff) < wd); L = 10 + 13 * (1 - t) + 6 * row + 7 * np.cos(ff * 5) - 5 * np.exp(-(ff / .035) ** 2) + 2 * np.cos(np.abs(ff) * 45 - t * 14); H = np.where(q, np.maximum(H, L), H)
    for cx, s in ((-.72, 1), (.72, -1), (-.16, -1), (.16, 1)):
        R = .26 if abs(cx) > .5 else .15; r = np.hypot((x - cx), (v - .22) * 1.8) / R; t = np.arctan2((v - .22) * 1.8, (x - cx)) * s; H = np.where(r < 1, np.maximum(H, 16 + 14 * np.clip(np.cos((r * 2.6 - t / (2 * pi)) * 2 * pi), 0, 1)), H)
    H[v < .1] = 32; m = np.clip(H / 12, 0, 1)[..., None]; save(relief(H, bg * (1 - m) + col * m, .42), n)
cap(CREAM, TAN * .8, 'capital'); cap(np.array((.62, .44, .37)), np.array((.36, .23, .19)), 'capitalx')
def noise(n, ks):
    o = 0
    for i, k in enumerate(ks): o = o + .6 ** i * np.asarray(Image.fromarray(rng.standard_normal((k, k)).astype(np.float32)).resize((n, n), Image.BICUBIC))
    return o / o.std()
g = noise(512, (6, 14, 30, 128, 300)); G = np.array((.56, .38, .32)) * (1 + .07 * g[..., None]); course = np.zeros((512, 512))
for i in range(8):
    course[i * 64:i * 64 + 4] = 1
    for j in range(4): x = (j * 128 + 64 * (i % 2)) % 512; course[i * 64:i * 64 + 64, x:x + 4] = 1
save(G * (1 - .42 * gaussian_filter(course, .8)[..., None]), 'granite')
# star bowl: tan sky, moulded rings, lettering between the points as in the Highsmith photograph
n = 1024; yy, xx = np.mgrid[0:n, 0:n]; X = (xx / n - .5) * 2; Y = (yy / n - .5) * 2; r = np.hypot(X, Y); B = np.ones((n, n, 3)) * np.array((.97, .91, .72)) * (1.02 - .12 * r[..., None])
for a, b, c in ((.60, .605, .8), (.90, .93, .75), (.955, .97, .6)): B[(r > a) & (r < b)] *= c
from PIL import ImageFont
im = Image.fromarray((np.clip(B, 0, 1) * 255).astype(np.uint8)); F = ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf', 74)
im.save(OUT + '/starsky.jpg', quality=90)
# door leaf: glazed upper panels over solid oak
wood = Image.open(OUT + '/wood.jpg').convert('RGB').resize((256, 640)); wood = Image.fromarray((np.clip(np.asarray(wood, np.float32) * (1.25, 1.1, 1.0), 0, 255)).astype(np.uint8)); d = ImageDraw.Draw(wood)
def pan(b, c, l=(40, 20, 10), h=(170, 105, 60)): d.rectangle(b, fill=c, outline=l, width=5); d.line([(b[0] + 8, b[3] - 8), (b[2] - 8, b[3] - 8)], fill=h, width=3)
pan((40, 30, 216, 360), (205, 212, 206)); pan((40, 400, 216, 480), (104, 58, 32)); pan((40, 510, 216, 610), (104, 58, 32))
for i in range(5): d.ellipse([128 - 40 + i * 6, 195 - 110 + i * 18, 128 + 40 - i * 6, 195 + 110 - i * 18], outline=(170, 178, 172), width=2)
wood.save(OUT + '/door.jpg', quality=88)

# six governors' portraits, straightened out of the photograph of the rotunda and given an old varnish colour
Image.MAX_IMAGE_PIXELS = None; P = Image.open(SRC + '/p156213.tif').convert('L')
Q = [[(117, 147), (179, 158), (176, 243), (115, 229)], [(398, 206), (472, 214), (468, 296), (397, 289)], [(692, 240), (754, 240), (753, 318), (690, 318)], [(119, 892), (185, 894), (183, 984), (117, 983)], [(402, 907), (469, 907), (469, 991), (402, 990)], [(688, 912), (758, 912), (758, 996), (688, 996)]]
A = Image.new('RGB', (1024, 640))
for i in range(8):
    q = [(800 + 2 * x, 1500 + 2 * y) for x, y in Q[i % 6]]; tl, tr, br, bl = q; im = P.transform((256, 320), Image.QUAD, (*tl, *bl, *br, *tr), Image.BICUBIC).filter(ImageFilter.UnsharpMask(3, 90, 2)); a = np.asarray(im, np.float32) / 255
    a = np.clip((a - .04) / .62, 0, 1) ** .85; c = np.dstack([np.interp(a, (0, .3, .65, 1), k) for k in ((.10, .34, .74, .97), (.07, .22, .52, .86), (.05, .13, .36, .68))]); A.paste(Image.fromarray((c * 255).astype(np.uint8)), (i % 4 * 256, i // 4 * 320))
A.save(OUT + '/portraits.jpg', quality=90)

u, v = grid(128, 16); f = (u * 6) % 1; c = .62 + .38 * np.abs(np.cos(pi * f)) ** .5 * np.where(f < .5, .92, 1.0); save(CREAM * .97 * c[..., None], 'flute')
