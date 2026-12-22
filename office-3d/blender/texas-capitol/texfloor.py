# Floor: the terrazzo plan drawn for the Historic American Buildings Survey (HABS TEX,227-AUST,13-, sheet 18, public domain),
# tinted with the terrazzo colours seen in Carol Highsmith's photograph of the first-floor corridor (public domain).
import numpy as np, sys
from PIL import Image
from math import pi
from scipy.ndimage import gaussian_filter, median_filter
Image.MAX_IMAGE_PIXELS = None; SRC, OUT = sys.argv[1:3]; rng = np.random.default_rng(4)
im = np.asarray(Image.open(SRC + '/s18.tif').convert('L')); CX, CY, PX = 4829, 8639, 50.0
PAL = [(0, (.90, .85, .74)), (.012, (.86, .77, .60)), (.06, (.84, .73, .55)), (.13, (.66, .33, .24)), (.36, (.60, .29, .21)), (.5, (.17, .21, .20)), (1, (.13, .16, .16))]
def crop(half):
    n = int(half * PX); y0, x0 = CY - n, CX - n; A = np.full((2 * n, 2 * n), 255, np.uint8); ys, xs = max(0, y0), max(0, x0); ye, xe = min(im.shape[0], y0 + 2 * n), min(im.shape[1], x0 + 2 * n); A[ys - y0:ye - y0, xs - x0:xe - x0] = im[ys:ye, xs:xe]; return (A < 128).astype(np.float32)
def tint(ink, size, s1, line, med):
    """Local density of the pen stipple says which marble chips were used; long thin strokes are kept as brass and dark strips."""
    d = gaussian_filter(ink, s1); h = d[::3, ::3]; h = median_filter(h, size=med); k = [p[0] for p in PAL]          # the median drops lines and keeps filled areas
    L = np.asarray(Image.fromarray((ink * 255).astype(np.uint8)).resize((size, size), Image.BOX if ink.shape[0] > size else Image.BICUBIC), np.float32) / 255
    D = np.asarray(Image.fromarray(h).resize((size, size), Image.BICUBIC)); C = np.dstack([np.interp(D, k, [p[1][c] for p in PAL]) for c in range(3)])
    g = np.asarray(Image.fromarray((rng.random((size // 2, size // 2)) * 255).astype(np.uint8)).resize((size, size), Image.BICUBIC), np.float32) / 255 - .5
    C *= (1 + .12 * g)[..., None]; w = np.clip(L * line, 0, 1)[..., None] * np.interp(D, (0, .05, .13, .4, .5), (1, .8, .28, .25, .6))[..., None]; return C * (1 - w) + np.array((.16, .17, .15)) * w
def save(a, n, q): Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/{n}.jpg', quality=q, subsampling=0 if n == 'seal' else 2)
a = tint(crop(58.0), 4096, 3, .8, 15)
# clean the drawing sheet's own marks away outside the building's floor
save(a, 'floor', 50)
# the seal is coloured part by part from the plan's own geometry, and the pen drawing is laid over it
n = 2048; yy, xx = np.mgrid[0:n, 0:n]; X = (xx + .5) / n * 2 - 1; Y = 1 - (yy + .5) / n * 2; r = np.hypot(X, Y); ink = np.asarray(Image.fromarray((crop(16.1) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC), np.float32) / 255
c = dict(cream=(.90, .85, .74), tan=(.83, .70, .50), red=(.62, .29, .20), dark=(.15, .19, .18), blue=(.20, .28, .40), green=(.33, .42, .33), white=(.93, .90, .83)); c = {k: np.array(v) for k, v in c.items()}
C = np.ones((n, n, 3)) * c['cream']; W = np.ones((n, n)) * .9
def put(m, k, w=None):
    C[m] = c[k]
    if w is not None: W[m] = w
def pol(a, d): return d * np.sin(a), d * np.cos(a)
put(r < .994, 'dark', .4); put(r < .967, 'white', 1); put(r < .898, 'dark', .4); put(r < .875, 'red', .22)
for k in range(5): x, y = pol(k * 2 * pi / 5, .644); m = (np.hypot(X - x, Y - y) < .236) & (r < .872) & (r > .66); put(m, 'tan', .7)
put((r > .635) & (r < .672), 'tan', .8)
m = np.zeros((n, n), bool); a = np.arctan2(X, Y)
for k in range(5):                                     # five-pointed star, one point to the north
    f = (a - k * 2 * pi / 5 + pi) % (2 * pi) - pi; x, y = r * np.sin(f), r * np.cos(f); hi, ho = .876 * .382, .876; ex, ey = hi * np.sin(pi / 5), hi * np.cos(pi / 5); m |= (np.abs(f) <= pi / 5) & (np.abs(x) * (ho - ey) <= ex * (ho - y))
put(m, 'white', 1)
for k, col in enumerate(('blue', 'red', 'blue', 'tan', 'green')):       # France, Spain, the United States, the Confederate States, Mexico
    x, y = pol((k + .5) * 2 * pi / 5, .644); d = np.hypot(X - x, Y - y); put(d < .229, 'cream', 1); put(d < .19, col, .95)
    if col == 'red': put((d < .19) & ((X - x) * (Y - y) > 0), 'cream')
    if k in (0, 2): lit = (d < .183) & (gaussian_filter(ink, 3) > (.16 if k == 0 else .1)); put(lit, 'cream' if k == 2 else 'tan', .95)
    x, y = pol((k + .5) * 2 * pi / 5, .36); d = np.hypot(X - x, Y - y); put(d < .068, 'cream', 1); put(d < .038, 'dark')
put(r < .335, 'cream', 1); put(r < .285, 'white', 1); put(r < .2, 'blue', .9); put((r < .19) & (gaussian_filter(ink, 3) > .22), 'tan')
g = np.asarray(Image.fromarray((rng.random((n // 2, n // 2)) * 255).astype(np.uint8)).resize((n, n), Image.BICUBIC), np.float32) / 255 - .5; C *= (1 + .13 * g)[..., None]
w = (ink * W)[..., None]; save(gaussian_filter(C, (.8, .8, 0)) * (1 - w) + np.array((.13, .13, .12)) * w, 'seal', 72)
