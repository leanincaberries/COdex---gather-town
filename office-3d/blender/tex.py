# Prepares the reading room's textures from Library of Congress photographs by Carol M. Highsmith
# (Prints & Photographs Division, "No known restrictions on publication"), plus a few painted ones.
import sys, os, math, textwrap
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
F = '/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf'
def L(n):
    im = Image.open(os.path.join(SRC, n + '.jpg')).convert('RGB')
    if n in ('frz', 'name'): im = Image.fromarray((np.asarray(im, np.float32) * (1.12, 1.0, .92)).clip(0, 255).astype(np.uint8))   # this photograph has a green cast
    return im
def save(im, n, q=88): im.save(os.path.join(OUT, n + '.jpg'), quality=q)
def flatten(im, amt=.8):  # even out lighting so a crop can repeat
    a = np.asarray(im, np.float32); s = im.resize((im.width // 8, im.height // 8)).filter(ImageFilter.GaussianBlur(im.width // 32)).resize(im.size, Image.BICUBIC)
    b = np.asarray(s, np.float32); m = b.mean((0, 1)); return Image.fromarray(np.clip(a * (1 - amt + amt * m / np.maximum(b, 8)), 0, 255).astype(np.uint8))
def mirror(im, size):
    w, h = size[0] // 2, size[1] // 2; t = im.resize((w, h), Image.LANCZOS); o = Image.new('RGB', (w * 2, h * 2)); o.paste(t, (0, 0)); o.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (w, 0)); top = o.crop((0, 0, w * 2, h)); o.paste(top.transpose(Image.FLIP_TOP_BOTTOM), (0, h)); return o
save(mirror(flatten(L('siena'), .6), (1024, 1024)), 'siena'); save(mirror(flatten(L('numid')), (1024, 1024)), 'numidian'); save(Image.fromarray((np.asarray(mirror(flatten(L('colm')), (1024, 1024)), np.float32) * (.97, .88, .74)).clip(0, 255).astype(np.uint8)), 'column')
cp = L('cappier'); save(mirror(cp, (512, 1024)).crop((0, 0, 512, 512)), 'cappier'); save(L('capcol'), 'capcol'); save(L('cell'), 'cell', 90); save(L('clockp'), 'clock', 90); save(L('collar'), 'collar', 88)
e = L('eagle'); save(e, 'eagle'); f = L('frz').resize((768, 594)); o = Image.new('RGB', (1536, 594)); o.paste(f, (0, 0)); o.paste(f.transpose(Image.FLIP_LEFT_RIGHT), (768, 0)); save(o, 'entab')
save(L('redwall'), 'redwall')
# a coffer of the alcove vaults: gilt rosette in an ivory field
iv = Image.new('RGB', (384, 384), (236, 226, 200)); c = L('vcof').resize((244, 224)); iv.paste(c, (70, 80)); save(iv, 'vault')
# the names in the frieze: sixteen portraits, then the eight subjects
NAMES = ['MOSES', 'ST. PAUL', 'COLUMBUS', 'FULTON', 'HERODOTUS', 'GIBBON', 'MICHAEL ANGELO', 'BEETHOVEN', 'PLATO', 'BACON', 'HOMER', 'SHAKESPEARE', 'SOLON', 'KENT', 'NEWTON', 'HENRY', 'RELIGION', 'COMMERCE', 'HISTORY', 'ART', 'PHILOSOPHY', 'POETRY', 'LAW', 'SCIENCE']
nm = L('name').resize((256, 243)); at = Image.new('RGB', (1536, 972)); ts = 512 / 256
for i, n in enumerate(NAMES):
    t = nm.copy(); d = ImageDraw.Draw(t); d.rectangle([68, 86, 186, 154], fill=(232, 216, 182)); s = 30
    while d.textlength(n, font=ImageFont.truetype(F, s)) > 112: s -= 1
    ft = ImageFont.truetype(F, s); d.text((127, 120), n, font=ft, fill=(150, 92, 60), anchor='mm'); at.paste(t, (i % 6 * 256, i // 6 * 243))
save(at, 'names', 92)
# the pendentives, each with its own inscription
Q = ['WHAT DOTH THE LORD REQUIRE OF THEE, BUT TO DO JUSTLY, AND TO LOVE MERCY, AND TO WALK HUMBLY WITH THY GOD?', 'WE TASTE THE SPICES OF ARABIA YET NEVER FEEL THE SCORCHING SUN WHICH BRINGS THEM FORTH.', 'ONE GOD, ONE LAW, ONE ELEMENT, AND ONE FAR-OFF DIVINE EVENT, TO WHICH THE WHOLE CREATION MOVES.', 'AS ONE LAMP LIGHTS ANOTHER, NOR GROWS LESS, SO NOBLENESS ENKINDLETH NOBLENESS.', None, 'HITHER, AS TO THEIR FOUNTAIN, OTHER STARS REPAIRING, IN THEIR GOLDEN URNS DRAW LIGHT.', 'OF LAW THERE CAN BE NO LESS ACKNOWLEDGED THAN THAT HER VOICE IS THE HARMONY OF THE WORLD.', 'THE HEAVENS DECLARE THE GLORY OF GOD; AND THE FIRMAMENT SHEWETH HIS HANDIWORK.']
p0 = L('pend'); W, H = p0.size; at = Image.new('RGB', (W * 2, H * 4)); print('pend', W, H)
for i, q in enumerate(Q):
    p = p0.copy()
    if q:
        big = Image.new('RGBA', (720, 390), (196, 184, 146, 255)); d = ImageDraw.Draw(big); s = 60
        while True:
            ft = ImageFont.truetype(F, s); lines = []; cur = ''
            for w in q.replace('U', 'V').split():
                if d.textlength((cur + ' ' + w).strip(), font=ft) > 670: lines.append(cur); cur = w
                else: cur = (cur + ' ' + w).strip()
            lines.append(cur)
            if len(lines) * s * 1.12 < 350: break
            s -= 2
        for j, ln in enumerate(lines): d.text((360, 195 + (j - (len(lines) - 1) / 2) * s * 1.12), ln, font=ft, fill=(255, 250, 224, 255), anchor='mm')
        TL, TR, BR, BL = (243, 164), (468, 184), (460, 290), (226, 266)  # the tablet's face in the photograph
        A = []; B = []
        for (X, Y), (u, v) in zip((TL, TR, BR, BL), ((0, 0), (720, 0), (720, 390), (0, 390))): A += [[X, Y, 1, 0, 0, 0, -u * X, -u * Y], [0, 0, 0, X, Y, 1, -v * X, -v * Y]]; B += [u, v]
        k = np.linalg.solve(np.array(A, float), np.array(B, float)); wp = big.transform((W, H), Image.PERSPECTIVE, tuple(k), Image.BICUBIC); p.paste(wp, (0, 0), wp)
    at.paste(p, (i % 2 * W, i // 2 * H))
save(at, 'pendentives', 88)
# the semicircular window: the photograph covers its upper part; the ring of seals is carried round to the foot
src = np.asarray(L('win'), np.float32); sh, sw = src.shape[:2]; R = 1000; cx, cy, r0 = 545 * 2, (1035 - 200) * 2, 798 * 2
yy, xx = np.mgrid[0:1024, 0:2048].astype(np.float32); dx = (xx - 1024) / R; dy = (1016 - yy) / R; rad = np.hypot(dx, dy); th = np.arctan2(dx, dy)
def samp(t, r):
    X = cx + r * r0 * np.sin(t); Y = cy - r * r0 * np.cos(t); ok = (np.abs(X - 524) > 34) & (np.abs(X - 1644) > 34) & (X >= 2) & (X < sw - 3) & (Y >= 2) & (Y < sh - 3); return src[np.clip(Y, 0, sh - 1).astype(int), np.clip(X, 0, sw - 1).astype(int)], ok
out = np.full((1024, 2048, 3), 232, np.float32); out[:] = (222, 230, 240)
g = 126; lines = ((np.abs(((xx - 1024) + g * 50.5) % g - 0) < 3) | (np.abs((1016 - yy) % g) < 3)); out[lines] = (52, 50, 70)
a, ok = samp(th, rad); out[ok] = a[ok]; ok = ok | (np.abs(dx) < .4)
b, ok2 = samp(th - np.sign(th) * math.radians(36.6), rad); m = ~ok & ok2 & (rad > .66) & (rad <= 1.0); out[m] = b[m]
for mx in (-.352, .352): out[np.abs(dx - mx) < .014] = (150, 142, 124)
for mx in (-.67, .67, -.13, .13): out[np.abs(dx - mx) < .005] = (24, 22, 30)
out[rad > .995] = (60, 50, 36); out[yy > 1008] = (90, 80, 64); out *= (1.06, 1.0, .93); save(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), 'window', 90)
# plain stuffs
rng = np.random.default_rng(3)
def noise(n, seed): 
    r = np.random.default_rng(seed); o = np.zeros((n, n), np.float32)
    for k, amp in ((8, .4), (32, .3), (128, .3)): q = r.random((k, k)).astype(np.float32); o += amp * np.asarray(Image.fromarray((np.pad(q, ((0, 1), (0, 1)), 'wrap') * 255).astype(np.uint8)).resize((n + n // k, n + n // k), Image.BICUBIC).crop((0, 0, n, n)), np.float32) / 255
    return o
def tone(c0, c1, t): return Image.fromarray((np.array(c0) + (np.array(c1) - np.array(c0)) * t[..., None]).clip(0, 255).astype(np.uint8))
save(tone((92, 62, 58), (62, 40, 40), noise(512, 1)), 'tennessee'); save(tone((240, 230, 204), (226, 214, 184), noise(256, 2)), 'ivory')
n = 512; y, x = np.mgrid[0:n, 0:n] / n; g = noise(n, 4); save(tone((104, 58, 34), (70, 36, 20), np.clip(.5 + .3 * np.sin(y * 60 * math.pi + g * 6) + .3 * (g - .5), 0, 1)), 'wood')
# a desk top: honey mahogany with a pool of light under each lamp
im = np.asarray(tone((172, 110, 58), (138, 82, 40), np.clip(.5 + .3 * np.sin(x * 40 * math.pi + g * 6), 0, 1)), np.float32); d = np.exp(-(((x - .5) / .2) ** 2 + ((y - .5) / .3) ** 2)); d2 = im * (.62 + .9 * d[..., None]) + np.array((70, 56, 26)) * d[..., None]; save(Image.fromarray(d2.clip(0, 255).astype(np.uint8)), 'desktop')
# the carpet: grey-green with dark gold medallions
n = 1024; im = Image.new('RGB', (n, n), (126, 124, 110)); d = ImageDraw.Draw(im)
for i in range(0, n, 16):
    for j in range(0, n, 16): d.ellipse([i + 5, j + 5, i + 9, j + 9], fill=(100, 99, 88))
for i, j in ((256, 256), (768, 768)):
    for r, col in ((92, (38, 32, 24)), (82, (150, 118, 62)), (74, (38, 32, 24)), (30, (150, 118, 62)), (20, (38, 32, 24))): d.ellipse([i - r, j - r, i + r, j + r], fill=col)
    for k in range(12): t = k * math.pi / 6; q = (i + 52 * math.cos(t), j + 52 * math.sin(t)); d.ellipse([q[0] - 12, q[1] - 12, q[0] + 12, q[1] + 12], outline=(170, 136, 74), width=4)
save(im, 'carpet')
im = Image.new('RGB', (512, 512), (126, 124, 110)); d = ImageDraw.Draw(im)   # the open book in its laurel wreath
for k in range(44):
    t = k * 2 * math.pi / 44; q = (256 + 200 * math.cos(t), 256 + 200 * math.sin(t))
    for s in (-1, 1): u = t + math.pi / 2 + s * .6; d.line([q, (q[0] + 34 * math.cos(u), q[1] + 34 * math.sin(u))], fill=(34, 62, 40), width=13)
d.polygon([(130, 190), (256, 215), (382, 190), (382, 318), (256, 342), (130, 318)], fill=(196, 178, 134), outline=(70, 50, 30)); d.line([256, 215, 256, 342], fill=(70, 50, 30), width=5)
for k in range(5):
    for s in (0, 126): d.line([150 + s, 220 + k * 20 + (6 if s == 0 else 0), 236 + s, 226 + k * 20], fill=(110, 90, 60), width=4)
save(im, 'wreath')
im = Image.new('RGB', (256, 1024), (126, 124, 110)); d = ImageDraw.Draw(im); d.rectangle([0, 0, 255, 1023], outline=(24, 58, 38), width=34); d.rectangle([34, 34, 221, 989], outline=(96, 28, 30), width=16); save(im, 'runner')
print(sorted(os.listdir(OUT)))
