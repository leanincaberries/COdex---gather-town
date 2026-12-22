# Models the Pantheon in Rome in Blender, at full size in metres, as it looked in the 2nd century AD: no altars, crosses or tombs.
# Run:  python3 build.py <texture dir> <output dir>      (build.py is head.py + helpers.py + body.py + tail.py)
# Published: rotunda 43.3 m across and high, oculus 8.9 m, 5 rings of 28 coffers, wall about 6.2 m thick, porch columns 11.9 m
# shafts and 1.5 m thick (8 + 4 + 4), doors 4.45 by 7.53 m, whole building 84 by 58 m, 64 small pilasters in the upper wall.
# Read off Panini's painting and old photographs, so approximate: heights of the cornices, widths of recesses and shrines, floor pattern.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin, degrees
TEX, OUT = sys.argv[-2], sys.argv[-1]

# ---------- collecting geometry ----------
ACC = {}
CUR = [np.eye(4)]
def RY(a): c, s = cos(a), sin(a); return np.array([[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]], float)
def RX(a): c, s = cos(a), sin(a); return np.array([[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]], float)
def TR(x, y, z): m = np.eye(4); m[:3, 3] = (x, y, z); return m
def SC(x, y, z): return np.diag([x, y, z, 1.0])
class at:
    def __init__(s, *ms):
        m = CUR[-1]
        for k in ms: m = m @ k
        s.m = m
    def __enter__(s): CUR.append(s.m)
    def __exit__(s, *a): CUR.pop()
GRP = ['Room']
class group:
    def __init__(s, g): s.g = g
    def __enter__(s): GRP.append(s.g)
    def __exit__(s, *a): GRP.pop()

SCALE = dict(white=.2, giallo=.3, pavon=.2, porph=.4, granite=.35, pink=.35, green=.4, wood=.5, brick=.25, dome=.1, lead=.1)
def emit(mat, V, F, uv=None, smooth=False, scale=None):
    scale = scale or SCALE.get(mat, .25)
    V = np.asarray(V, float); W = (CUR[-1] @ np.c_[V, np.ones(len(V))].T).T[:, :3]
    acc = ACC.setdefault((GRP[-1], mat), dict(v=[], f=[], uv=[], sm=[])); base = sum(len(a) for a in acc['v'])
    acc['v'].append(W)
    for i, f in enumerate(F):
        acc['f'].append(tuple(base + k for k in f)); acc['sm'].append(smooth)
        if uv is not None: acc['uv'].append(uv[i])
        else:
            p = W[list(f)]; n = np.cross(p[1] - p[0], p[2] - p[0]); ax = int(np.argmax(np.abs(n)))
            if ax == 1: acc['uv'].append([(q[0] * scale, q[2] * scale) for q in p])
            elif ax == 0: acc['uv'].append([(q[2] * scale, q[1] * scale) for q in p])
            else: acc['uv'].append([(q[0] * scale, q[1] * scale) for q in p])

def box(mat, x0, x1, y0, y1, z0, z1, **k):
    V = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
    F = [(1, 0, 3, 2), (4, 5, 6, 7), (0, 4, 7, 3), (5, 1, 2, 6), (3, 7, 6, 2), (0, 1, 5, 4)]
    V2, F2 = [], []
    for f in F: F2.append(tuple(range(len(V2), len(V2) + 4))); V2 += [V[i] for i in f]
    emit(mat, V2, F2, **k)
def cbox(mat, cx, cy, cz, w, h, d, **k): box(mat, cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, cz - d / 2, cz + d / 2, **k)

def lathe(mat, prof, seg=24, a0=0, a1=2 * pi, smooth=True, caps=False, uvfn=None, urep=None):
    n = len(prof); full = abs(a1 - a0 - 2 * pi) < 1e-6; V = []; F = []; UV = []
    for j in range(seg + 1):
        a = a0 + (a1 - a0) * j / seg
        for r, y in prof: V.append((r * sin(a), y, r * cos(a)))
    rmax = max(r for r, y in prof); urep = urep or max(1, round(rmax * (a1 - a0) * SCALE.get(mat, .25)))
    for j in range(seg):
        for i in range(n - 1):
            q = (j * n + i, (j + 1) * n + i, (j + 1) * n + i + 1, j * n + i + 1); F.append(q)
            if uvfn: UV.append([uvfn(j / seg, i), uvfn((j + 1) / seg, i), uvfn((j + 1) / seg, i + 1), uvfn(j / seg, i + 1)])
            else: UV.append([(j / seg * urep, prof[i][1] * SCALE.get(mat, .25)), ((j + 1) / seg * urep, prof[i][1] * SCALE.get(mat, .25)), ((j + 1) / seg * urep, prof[i + 1][1] * SCALE.get(mat, .25)), (j / seg * urep, prof[i + 1][1] * SCALE.get(mat, .25))])
    emit(mat, V, F, uv=UV, smooth=smooth)
    if caps:
        for (r, y), flip in ((prof[0], True), (prof[-1], False)):
            if r < 1e-6: continue
            P = [(r * sin(a0 + (a1 - a0) * j / seg), y, r * cos(a0 + (a1 - a0) * j / seg)) for j in range(seg)]
            emit(mat, P[::-1] if flip else P, [tuple(range(seg))])
def cyl(mat, r, y0, y1, seg=16, **k): lathe(mat, [(r, y0), (r, y1)], seg, caps=True, **k)
def ball(mat, r, cx, cy, cz, seg=12, rings=8, sx=1, sy=1, sz=1):
    prof = [(max(1e-4, r * sin(pi * i / rings)), -r * cos(pi * i / rings)) for i in range(rings + 1)]
    with at(TR(cx, cy, cz), SC(sx, sy, sz)): lathe(mat, prof, seg)
def tube(mat, p0, p1, r0, r1=None, seg=8):
    r1 = r0 if r1 is None else r1; p0 = np.array(p0, float); p1 = np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d); d /= L
    u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(d, u)
    m = np.eye(4); m[:3, 0] = v; m[:3, 1] = d; m[:3, 2] = u; m[:3, 3] = p0
    with at(m): lathe(mat, [(r0, 0), (r1, L)], seg, caps=True)
def prism(mat, pts, z0, z1, **k):
    """A flat outline in x,y pushed from z0 to z1 (outline given anticlockwise seen from -z)."""
    n = len(pts); emit(mat, [(x, y, z0) for x, y in pts], [tuple(range(n))], **k); emit(mat, [(x, y, z1) for x, y in pts][::-1], [tuple(range(n))], **k)
    for i in range(n):
        (xa, ya), (xb, yb) = pts[i], pts[(i + 1) % n]; emit(mat, [(xa, ya, z0), (xa, ya, z1), (xb, yb, z1), (xb, yb, z0)], [(0, 1, 2, 3)], **k)
def slab(mat, pts, y0, y1, **k):
    """A flat outline in x,z pushed from y0 to y1."""
    with at(np.array([[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)): prism(mat, [(x, z) for x, z in pts], y0, y1, **k)
def arcade(mat, x0, x1, y0, y1, openings, z0, z1, seg=10, **k):
    """A wall from x0 to x1 with round-headed openings (centre, half width, springing height) that reach its foot."""
    pts = [(x0, y0)]
    for cx, hw, sp in sorted(openings):
        pts += [(cx - hw, y0)] + [(cx - hw * cos(pi * i / seg), sp + hw * sin(pi * i / seg)) for i in range(seg + 1)] + [(cx + hw, y0)]
    pts += [(x1, y0), (x1, y1), (x0, y1)]
    # cut into simple pieces so every face is convex enough to fill cleanly
    xs = [x0] + [c for cx, hw, sp in sorted(openings) for c in (cx - hw, cx + hw)] + [x1]
    for i in range(0, len(xs), 2): box(mat, xs[i], xs[i + 1], y0, y1, z0, z1, **k)
    for cx, hw, sp in openings:
        for i in range(seg):
            xa, xb = cx - hw * cos(pi * i / seg), cx - hw * cos(pi * (i + 1) / seg); ya, yb = sp + hw * sin(pi * i / seg), sp + hw * sin(pi * (i + 1) / seg)
            V = [(xa, ya, z0), (xb, yb, z0), (xb, y1, z0), (xa, y1, z0), (xa, ya, z1), (xb, yb, z1), (xb, y1, z1), (xa, y1, z1)]
            emit(mat, V, [(1, 0, 3, 2), (4, 5, 6, 7), (0, 1, 5, 4)], **k)
def archring(mat, cx, sp, r0, r1, z0, z1, seg=16, a0=0, a1=pi):
    for i in range(seg):
        ta, tb = a0 + (a1 - a0) * i / seg, a0 + (a1 - a0) * (i + 1) / seg
        P = lambda r, t, z: (cx - r * cos(t), sp + r * sin(t), z)
        V = [P(r0, ta, z0), P(r0, tb, z0), P(r1, tb, z0), P(r1, ta, z0), P(r0, ta, z1), P(r0, tb, z1), P(r1, tb, z1), P(r1, ta, z1)]
        emit(mat, V, [(1, 0, 3, 2), (4, 5, 6, 7), (0, 1, 5, 4), (3, 2, 6, 7)])

BAL = [(.07, 0), (.07, .06), (.045, .1), (.085, .3), (.05, .52), (.04, .6), (.07, .66), (.07, .72)]
def balustrade(mat, x0, x1, y, z, h=1.0, step=.3):
    n = max(1, int((x1 - x0) / step)); k = (h - .28) / .72
    for i in range(n):
        with at(TR(x0 + (i + .5) * (x1 - x0) / n, y + .1, z), SC(1.25, k, 1.25)): lathe(mat, BAL, 6)
    box(mat, x0, x1, y, y + .1, z - .16, z + .16); box(mat, x0, x1, y + h - .18, y + h, z - .19, z + .19)

def figure(mat, h, pose=0, base=True):
    """A robed standing figure facing +z, scaled to height h: folded robe, cloak over one shoulder, hair and beard."""
    p = pose % 6; m = -1 if pose % 2 else 1
    with at(SC(h * m, h, h)):
        if base: cbox(mat, 0, .015, 0, .42, .03, .34)
        prof = [(.185, .03), (.19, .06), (.172, .16), (.158, .28), (.148, .40), (.142, .50), (.138, .57), (.148, .64), (.162, .72), (.166, .77), (.135, .815), (.07, .845), (.045, .86)]; n = 26; V = []; F = []
        for k, (r, y) in enumerate(prof):
            f = .13 * (1 - k / 14) if k < 9 else .02; sway = .022 * sin(y * 5.5)
            for a in range(n):
                t = 2 * pi * a / n; rr = r * (1 + f * (.6 * sin(9 * t + 4 * y) + .4 * sin(5 * t - 7 * y + pose))); knee = .035 * math.exp(-((y - .33) / .1) ** 2 - ((t - .45) / .4) ** 2); V.append(((rr + knee) * sin(t) + sway, y, (rr * .74 + knee) * cos(t)))
        for k in range(len(prof) - 1): F += [(k * n + a, k * n + (a + 1) % n, (k + 1) * n + (a + 1) % n, (k + 1) * n + a) for a in range(n)]
        emit(mat, V, F, uv=[[(0, 0)] * 4] * len(F), smooth=True)
        V = []; F = []; K = 13                                  # the cloak: a heavy roll from the left shoulder to the right hip, falling in folds
        for a in range(K):
            t = -1.9 + 3.4 * a / (K - 1); y = .79 - .30 * (a / (K - 1)) ** 1.1
            for b, (o, dy) in enumerate(((.0, .03), (.045, .0), (.05, -.05), (.03, -.13 - .05 * sin(a * 1.7)), (.012, -.22 - .07 * cos(a * 2.1)))): R = .158 + o + .012 * sin(a * 2.6 + b); V.append((R * sin(t) * 1.02, y + dy, R * .80 * cos(t)))
        for a in range(K - 1): F += [(a * 5 + b, a * 5 + b + 1, a * 5 + b + 6, a * 5 + b + 5) for b in range(4)]
        emit(mat, V, F, uv=[[(0, 0)] * 4] * len(F), smooth=True)
        tube(mat, (0, .83, .005), (0, .90, .012), .042, .036, 8); ball(mat, .058, 0, .938, .022, 12, 9, .92, 1.22, 1.05); tube(mat, (0, .945, .078), (0, .925, .092), .008, .012, 5)
        for x, y, z, q in ((0, .975, -.008, .062), (-.042, .955, -.018, .042), (.042, .955, -.018, .042), (0, .93, -.04, .05), (0, .99, .035, .036), (-.034, .985, .022, .03), (.034, .985, .022, .03)): ball(mat, q, x, y, z, 8, 6)
        if p != 1 and p != 4:
            for x, y, z, q in ((0, .892, .062, .03), (-.024, .905, .05, .026), (.024, .905, .05, .026), (0, .866, .066, .02)): ball(mat, q, x, y, z, 7, 5)
        else:
            for x in (-.055, .055): ball(mat, .035, x, .9, -.02, 7, 5, .8, 1.5, 1)
        hands = [[(-.2, .46, .06), (.17, .55, .16)], [(-.08, .62, .19), (.2, .46, .04)], [(-.2, .46, .04), (.27, .98, .08)], [(-.1, .6, .19), (.1, .62, .2)], [(-.24, .62, .14), (.12, .68, .18)], [(-.24, .62, .14), (.24, .62, .14)]][p]
        for s, hd in zip(((-.155, .775, 0), (.155, .775, 0)), hands):
            q = 1 if s[0] > 0 else -1; el = ((s[0] + hd[0]) / 2 + .055 * q, (s[1] + hd[1]) / 2 - .05, (s[2] + hd[2]) / 2 - .03)
            ball(mat, .058, s[0], s[1], s[2], 8, 6); tube(mat, s, el, .056, .05, 9); ball(mat, .05, *el, 8, 6); tube(mat, el, hd, .052, .032, 9); ball(mat, .027, *hd, 7, 5); tube(mat, el, (el[0] + .01 * q, el[1] - .14, el[2]), .05, .015, 7)
        if p == 1: cbox(mat, -.08, .67, .215, .15, .2, .04)
        if p == 2: tube(mat, (.27, .03, .1), (.27, 1.12, .07), .011)
        if p == 3: cbox(mat, 0, .64, .225, .2, .15, .035)
        if p == 4: tube(mat, (-.24, .03, .16), (-.24, .92, .12), .012); ball(mat, .03, -.24, .94, .12, 7, 5)
        if p == 5: cbox(mat, 0, .585, .17, .46, .2, .012)
        for q in (-1, 1): ball(mat, .035, q * .07, .035, .15, 7, 5, .9, .6, 1.7)


def quad(mat, p0, p1, p2, p3, u0=0, v0=0, u1=1, v1=1):
    """p0 bottom left, p1 bottom right, p2 top right, p3 top left, as the picture is seen."""
    emit(mat, [p0, p1, p2, p3], [(0, 1, 2, 3)], uv=[[(u0, v0), (u1, v0), (u1, v1), (u0, v1)]])
def front(mat, x0, x1, y0, y1, z, rep=1, **k):
    """A picture on a wall facing the middle of the room (seen from -z, so local +x is on the viewer's left)."""
    quad(mat, (x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z), 0, 0, rep, 1, **k)
def wrap(mat, x, z0, z1, y0, y1, per):
    """The same picture round the front and two sides of a block."""
    n = max(1, round(2 * x / per)); front(mat, -x, x, y0, y1, z0, n); m = (z1 - z0) / per
    quad(mat, (-x, y0, z0), (-x, y0, z1), (-x, y1, z1), (-x, y1, z0), 0, 0, m, 1); quad(mat, (x, y0, z1), (x, y0, z0), (x, y1, z0), (x, y1, z1), 0, 0, m, 1)

def flat(mat, r0, r1, a0, a1, y, rep=(1, 1), seg=None):
    """A piece of a ring lying flat, with the picture's top toward the outside."""
    seg = seg or max(1, int((a1 - a0) * r1 / .4)); V = []; F = []; UV = []
    for j in range(seg + 1): a = a0 + (a1 - a0) * j / seg; V += [(r0 * sin(a), y, r0 * cos(a)), (r1 * sin(a), y, r1 * cos(a))]
    for j in range(seg): u0, u1 = j / seg * rep[0], (j + 1) / seg * rep[0]; F.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2)); UV.append([(u0, 0), (u0, rep[1]), (u1, rep[1]), (u1, 0)])
    emit(mat, V, F, uv=UV)
def lamp(rad):
    """A reading lamp: a brown metal hood on two brass stems over a lit strip."""
    for s in (-1, 1): tube('gold', (s * .16, 0, 0), (s * .16, .2, 0), .014, .014, 6)
    V = [(-.27, .2, -.17), (.27, .2, -.17), (.27, .2, .17), (-.27, .2, .17), (-.17, .3, -.09), (.17, .3, -.09), (.17, .3, .09), (-.17, .3, .09)]
    emit('hood', V, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); emit('glow', [(-.24, .195, -.14), (.24, .195, -.14), (.24, .195, .14), (-.24, .195, .14)], [(0, 1, 2, 3)])
def chair():
    cbox('wood', 0, .45, 0, .46, .05, .44); cbox('wood', 0, .86, -.21, .44, .16, .04); cbox('wood', 0, .66, -.2, .1, .3, .03)
    for x in (-.2, .2):
        cbox('wood', x, .69, -.2, .04, .46, .04)
        for z in (-.19, .19): cbox('wood', x, .21, z, .04, .42, .04)

# ---------- the building ----------
def sweep(mat, path, prof, per=4.0, strip=False, smooth=False):
    """Mouldings: a profile of (how far out, height) carried along a floor path (x, z), standing out to one side of travel."""
    P = [np.array(p, float) for p in path]; n = len(P); N = []
    dirs = [(P[i + 1] - P[i]) / np.linalg.norm(P[i + 1] - P[i]) for i in range(n - 1)]; nor = [np.array((-d[1], d[0])) for d in dirs]
    for i in range(n):
        a, b = nor[max(0, i - 1)], nor[min(n - 2, i)]; m = a + b; N.append(m / (m @ a) if abs(m @ a) > 1e-6 else a)
    s = np.r_[0, np.cumsum([np.linalg.norm(P[i + 1] - P[i]) for i in range(n - 1)])]; rep = max(1, round(s[-1] / per)) / s[-1]; V = []; F = []; UV = []; m = len(prof); sc = SCALE.get(mat, .25)
    L = np.r_[0, np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(m - 1)])]; vv = L / L[-1] if strip else L * sc; rep = rep if strip else sc
    for i in range(n):
        for o, y in prof: q = P[i] + N[i] * o; V.append((q[0], y, q[1]))
    for i in range(n - 1):
        for j in range(m - 1): F.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1)); UV.append([(s[i] * rep, vv[j]), (s[i + 1] * rep, vv[j]), (s[i + 1] * rep, vv[j + 1]), (s[i] * rep, vv[j + 1])])
    emit(mat, V, F, uv=UV, smooth=smooth)
R = 21.65; EN = 10.6; C1 = 12.9; C2 = 21.65          # radius; underside and top of the lower entablature; foot of the dome
HWO = 4.5; ZB = 38.9                                  # half width of the recesses; face of the wall inside the porch
A0 = asin(HWO / R); A1 = pi / 4 - A0; AP = asin((HWO + 1.12) / R)
AH = asin(4.2 / R)

def cpanel(mat, a0, a1, y0, y1, r=R, u=(0, 1), v=(0, 1), seg=None):
    """A piece of curved wall seen from the middle, carrying one picture (left edge of the picture at the larger angle's side)."""
    seg = seg or max(1, round((a1 - a0) * r / .8)); V = []; F = []; UV = []
    for j in range(seg + 1): a = a0 + (a1 - a0) * j / seg; V += [(r * sin(a), y0, r * cos(a)), (r * sin(a), y1, r * cos(a))]
    for j in range(seg):
        ua, ub = u[1] + (u[0] - u[1]) * j / seg, u[1] + (u[0] - u[1]) * (j + 1) / seg; F.append((2 * j, 2 * j + 2, 2 * j + 3, 2 * j + 1)); UV.append([(ua, v[0]), (ub, v[0]), (ub, v[1]), (ua, v[1])])
    emit(mat, V, F, uv=UV, smooth=True)

def leaf(w, h, out, curl, n=5):
    """An acanthus leaf standing on the ring of a bell, bending outward at the tip (faces +z)."""
    V = []; F = []; prof = [(0, 0), (.02, .35), (.10, .68), (.42, .93), (.80, .98), (.98, .84)]
    wd = [.62, .95, 1.0, .9, .62, .16]
    for (o, y), ww in zip(prof, wd):
        for k in range(n): t = 2 * k / (n - 1) - 1; V.append((t * w / 2 * ww, y * h, o * out + curl * (1 - t * t) * .5 + (.35 * curl if k % 2 else 0)))
    for i in range(len(prof) - 1):
        for k in range(n - 1): F.append((i * n + k, i * n + k + 1, (i + 1) * n + k + 1, (i + 1) * n + k))
    emit('white', V, F, smooth=True)
def corinthian(r, h, y, detail=1, half=False):
    """Corinthian capital: bell, two rows of eight leaves, scrolls at the corners, hollow-sided top slab."""
    with at(TR(0, y, 0)):
        lathe('white', [(r * 1.04, 0), (r * 1.08, h * .04), (r * .97, h * .06), (r * .98, h * .5), (r * 1.12, h * .75), (r * 1.3, h * .87)], 12 if detail else 8)
        for row, (y0, hh, o) in enumerate(((.05, .36, .30), (.08, .60, .42))):
            m = 8 if detail else 6
            for k in range(m):
                if half and cos((k + .5 * row) * 2 * pi / m + (pi / m if m == 6 and 0 else 0)) > .2: continue
                with at(RY((k + .5 * row) * 2 * pi / m), TR(0, y0 * h, r * .97)): leaf(r * .80, hh * h, r * o, r * .10, 5 if detail else 3)
        for k in range(4):
            if half and k in (0, 3): continue
            with at(RY(pi / 4 + k * pi / 2)):
                tube('white', (0, h * .52, r * 1.02), (0, h * .80, r * 1.55), r * .10, r * .13, 6); ball('white', r * .22, 0, h * .76, r * 1.62, *((8, 5) if detail else (6, 4)), .55, 1, 1)
                if detail:
                    for s in (-1, 1): tube('white', (s * r * .45, h * .55, r * .95), (s * r * .16, h * .83, r * 1.5), r * .05, r * .08, 5)
            with at(RY(k * pi / 2)): ball('white', r * .17, 0, h * .93, r * 1.22, *((6, 4) if detail else (5, 3)), 1.2, 1, .6)
        pts = []
        for k in range(4):
            nn = 6 if detail else 3
            for j in range(nn + 1): t = -.82 + 1.64 * j / nn; a = k * pi / 2; x, z = t * 1.50 * r, r * (1.18 + .52 * (t / .82) ** 2 * .75); pts.append((x * cos(a) + z * sin(a), -x * sin(a) + z * cos(a)))
        slab('white', pts, h * .87, h)
def shaft(mat, r, y0, y1, flutes=24, top=.87):
    rows = [(0, 1), (.33, .995), (.7, .94), (1, top)]; V = []; F = []
    if not flutes: lathe(mat, [(r * k, y0 + (y1 - y0) * t) for t, k in rows], 24); return
    pat = ((0, 1), (.2, 1), (.38, .925), (.6, .895), (.82, .925)); n = flutes * len(pat)
    for t, k in rows:
        for f in range(flutes):
            for o, q in pat: a = 2 * pi * (f + o) / flutes; V.append((r * k * q * sin(a), y0 + (y1 - y0) * t, r * k * q * cos(a)))
    sc = SCALE[mat]; UV = []
    for i in range(3):
        for j in range(n): F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)); u0, u1 = j / n * 2, (j + 1) / n * 2; va, vb = [(y0 + (y1 - y0) * rows[q][0]) * sc for q in (i, i + 1)]; UV.append([(u0, va), (u1, va), (u1, vb), (u0, vb)])
    emit(mat, V, F, uv=UV)
def column(x, z, r, y0, y1, mat, flutes=24, cap=2.1, detail=1):
    h = r * cap
    with at(TR(x, 0, z)):
        cbox('white', 0, y0 + r * .14, 0, r * 2.74, r * .28, r * 2.74)
        lathe('white', [(r * 1.30, y0 + r * .28), (r * 1.36, y0 + r * .42), (r * 1.30, y0 + r * .56), (r * 1.12, y0 + r * .62), (r * 1.10, y0 + r * .74), (r * 1.20, y0 + r * .82), (r * 1.20, y0 + r * .92), (r * 1.04, y0 + r), (r, y0 + r * 1.02)], 14 if detail else 9)
        shaft(mat, r, y0 + r, y1 - h, flutes); corinthian(r * .87, h, y1 - h, detail)
def pilaster(x, w, d, y0, y1, mat, flutes=7, cap=1.15, z=0):
    """A flat pilaster on a wall whose face is z, standing out toward -z."""
    h = w / 2; ch = cap
    box('white', x - h * 1.25, x + h * 1.25, y0, y0 + w * .14, z - d * 1.7, z); box('white', x - h * 1.18, x + h * 1.18, y0 + w * .14, y0 + w * .3, z - d * 1.5, z); box('white', x - h * 1.08, x + h * 1.08, y0 + w * .3, y0 + w * .46, z - d * 1.25, z)
    ya, yb = y0 + w * .46, y1 - ch; f = w / (flutes * 2 + 1) if flutes else 0
    if flutes:
        P = [(x - h, z), (x - h, z - d)]
        for i in range(flutes): a = x - h + f * (2 * i + 1) - f * .25; P += [(a, z - d), (a + f * .3, z - d + d * .38), (a + f * 1.2, z - d + d * .38), (a + f * 1.5, z - d)]
        P += [(x + h, z - d), (x + h, z)]; V = [(a, y, b) for y in (ya, yb) for a, b in P]; n = len(P); emit(mat, V, [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)])
    else: box(mat, x - h, x + h, ya, yb, z - d, z)
    with at(TR(x, y1 - ch, z), SC(1, 1, d * 1.9 / (h * 1.5) if d < h else 1)): corinthian(h * .93, ch, 0, int(w > 1.05), True)

def modillions(points, y, d=.34, w=.2, h=.17, mat='white'):
    for x, z, a in points:
        with at(TR(x, y, z), RY(a)): q = w / 2; emit(mat, [(-q, -h, 0), (q, -h, 0), (q, -h, -d), (-q, -h, -d), (-q, -h, -d), (q, -h, -d), (q, 0, -d), (-q, 0, -d), (-q, -h, 0), (-q, -h, -d), (-q, 0, -d), (-q, 0, 0), (q, -h, -d), (q, -h, 0), (q, 0, 0), (q, 0, -d)], [(0, 1, 2, 3), (4, 5, 6, 7), (8, 9, 10, 11), (12, 13, 14, 15)])
def ring_points(r, a0, a1, step): n = max(1, round((a1 - a0) * r / step)); return [(r * sin(a), r * cos(a), a) for a in (a0 + (a1 - a0) * (i + .5) / n for i in range(n))]
def line_points(x0, z0, x1, z1, step, a): L = math.hypot(x1 - x0, z1 - z0); n = max(1, round(L / step)); return [(x0 + (x1 - x0) * (i + .5) / n, z0 + (z1 - z0) * (i + .5) / n, a) for i in range(n)]

def flat_pediment(x, w, y, z, d, rnd=False, h=None, mat='white', back='green'):
    """Triangular or curved gable on a wall face z, standing d toward -z."""
    h = h or w * .24; t = w * .05; box(mat, x - w / 2, x + w / 2, y, y + t, z - d, z)
    if rnd: Rr = (w * w / 4 + h * h) / 2 / h; a = asin(min(1, w / 2 / Rr)); up = [(x - Rr * cos(pi / 2 - a + 2 * a * i / 14), y + t + h - Rr + Rr * sin(pi / 2 - a + 2 * a * i / 14)) for i in range(15)]
    else: up = [(x - w / 2, y + t), (x, y + t + h), (x + w / 2, y + t)]
    for m, (o0, o1, dd) in enumerate(((0, .6, 0), (.6, 1.25, .28))):
        def off(o): k = 1 - 2.2 * o * t / w * (1 if rnd else 2.2); return [(x + (u - x) * k, y + t + (v - y - t) * (1 - o * t / h * 1.15)) for u, v in up]
        U, L = off(o0), off(o1); za = z - d + dd * d
        for i in range(len(up) - 1): emit(mat, [(*U[i], za), (*U[i + 1], za), (*L[i + 1], za), (*L[i], za), (*U[i], z), (*U[i + 1], z), (*L[i], za + .3 * d), (*L[i + 1], za + .3 * d)], [(0, 1, 2, 3), (0, 1, 5, 4), (3, 2, 7, 6)])
    emit(back, [(u, v - .01, z - d * .42) for u, v in up], [tuple(range(len(up)))])

def shrine(k):
    """One of the eight small temple fronts between the recesses."""
    tri = k in (0, 3, 4, 7); mat, fl = {0: ('giallo', 16), 7: ('giallo', 16), 1: ('porph', 0), 6: ('porph', 0), 2: ('granite', 0), 5: ('granite', 0), 3: ('giallo', 16), 4: ('giallo', 16)}[k]
    with at(RY(pi / 8 + k * pi / 4), TR(0, 0, R + .1)):
        box('white', -2.35, 2.35, 0, .17, -2.1, 0); box('white', -2.2, 2.2, .17, .34, -1.8, 0)
        box('white', -2.0, 2.0, .34, 2.0, -.8, 0); box('white', -2.08, 2.08, 2.0, 2.14, -.88, 0); front('pavon', -1.0, 1.0, .6, 1.8, -.815)
        for s in (-1, 1):
            box('white', s * 1.5 - .46, s * 1.5 + .46, .34, 1.98, -1.5, 0); box('white', s * 1.5 - .54, s * 1.5 + .54, 1.98, 2.15, -1.58, 0); box('green', s * 1.5 - .4, s * 1.5 + .4, 2.15, 2.36, -1.42, -.62)
            column(s * 1.5, -1.02, .25, 2.36, 6.05, mat, fl, 2.3, 0); box(mat, s * 1.5 - .22, s * 1.5 + .22, 2.15, 5.5, -.2, 0); box('white', s * 1.5 - .27, s * 1.5 + .27, 5.5, 6.05, -.26, 0)
            box('white', s * 1.17 - .1, s * 1.17 + .1, 2.15, 5.75, -.24, 0)
        box('white', -1.27, 1.27, 5.6, 5.8, -.26, 0); box('porph', -1.07, 1.07, 2.15, 5.62, -.1, 0)
        box('white', -1.9, 1.9, 6.05, 6.32, -1.4, 0); box('white', -1.86, 1.86, 6.32, 6.62, -1.34, 0); box('white', -1.98, 1.98, 6.62, 6.72, -1.5, 0); modillions(line_points(-1.95, -1.5, 1.95, -1.5, .26, 0), 6.88, .14, .12, .12); box('white', -2.12, 2.12, 6.86, 6.96, -1.68, 0)
        flat_pediment(0, 4.5, 6.96, 0, 1.78, not tri, 1.0 if tri else 1.12)
        with at(TR(0, 2.14, -.52), RY(pi)): figure('statue', 2.85, (0, 2, 4, 0, 2, 4, 0, 2)[k])

def recess(k):
    """The six deep recesses behind a screen of two columns: rectangular on the diagonals, round on the cross axis."""
    col = 'pavon' if k in (2, 6) else 'giallo'
    with at(RY(k * pi / 4)):
        zf = R * cos(A0)
        if k in (2, 6):
            for i in range(2): cpanel_at(0, 22.3, HWO, -pi / 2 + i * pi / 2, i * pi / 2, 0, EN, 'recess')
            for s in (-1, 1): quad('recess', (s * HWO, 0, zf - .1 if s < 0 else 22.3), (s * HWO, 0, 22.3 if s < 0 else zf - .1), (s * HWO, EN, 22.3 if s < 0 else zf - .1), (s * HWO, EN, zf - .1 if s < 0 else 22.3), 0, 0, .1, 1)
            P = arc(HWO, pi / 2, -pi / 2, 24, 22.3); nz = 22.3 + HWO
        else:
            front('recess', -HWO, HWO, 0, EN, 26.2)
            for s in (-1, 1): quad('recess', (s * HWO, 0, zf - .1 if s < 0 else 26.2), (s * HWO, 0, 26.2 if s < 0 else zf - .1), (s * HWO, EN, 26.2 if s < 0 else zf - .1), (s * HWO, EN, zf - .1 if s < 0 else 26.2), 0, 0, .56, 1)
            P = [(HWO, zf), (HWO, 26.2), (-HWO, 26.2), (-HWO, zf)]; nz = 26.2
        for y, d in ((1.3, .10), (6.35, .22), (8.95, .16)): sweep('white', P, [(0, y), (d * .5, y), (d, y + .2), (d, y + .32), (0, y + .34)])
        # three niches with statues against the back
        for a in (-1, 0, 1):
            m = (TR(0, 0, 22.3), RY(a * radians(52)), TR(0, 0, HWO)) if k in (2, 6) else (TR(a * 2.95, 0, 26.2),)
            with at(*m): box('white', -.95, .95, 0, 1.55, -.95, .05); box('white', -1.02, 1.02, 1.45, 1.6, -1.02, .05); box('green', -.78, .78, 1.75, 5.2, -.08, .05); [box('white', s * .87 - .1, s * .87 + .1, 1.6, 5.3, -.2, .05) for s in (-1, 1)]; box('white', -1.05, 1.05, 5.2, 5.45, -.3, .05); at_figure(1.6, -.45, 2.9, k + 1, 'statue') if a == 0 else urn()
        emit('white', [(-HWO - .1, EN + .01, 21), (HWO + .1, EN + .01, 21), (HWO + .1, EN + .01, 27), (-HWO - .1, EN + .01, 27)], [(0, 1, 2, 3)])
        for s in (-1, 1): column(s * 1.95, 22.0, .55, 0, EN, col)
        with group('Room'): emit('white', [(-5, C1 - .03, 21.5), (5, C1 - .03, 21.5), (5, C1 - .03, 27.5), (-5, C1 - .03, 27.5)], [(0, 1, 2, 3)])
def urn():
    with at(TR(0, 1.6, -.45)): lathe('porph', [(.3, 0), (.3, .1), (.1, .2), (.1, .45), (.42, .9), (.5, 1.4), (.42, 1.7), (.26, 1.85), (.34, 2.0), (.3, 2.05)], 16)
def at_figure(y, z, h, pose, mat):
    with at(TR(0, y, z), RY(pi)): figure(mat, h, (0, 4, 2)[pose % 3])
def cpanel_at(cx, cz, r, a0, a1, y0, y1, mat):
    with at(TR(cx, 0, cz)): cpanel(mat, a0, a1, y0, y1, r, seg=12)
def arc(r, a0, a1, n, cz): return [(r * sin(a0 + (a1 - a0) * i / n), cz + r * cos(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
def ringpath(a0, a1, r=R): n = max(2, round(abs(a1 - a0) / radians(2.5))); return [(r * sin(a0 + (a1 - a0) * i / n), r * cos(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]

ZA = -R * cos(A0)
def lower_wall():
    for k in range(8):
        with at(RY(k * pi / 4)): cpanel('bay', AP - .004, pi / 4 - AP + .004, 0, EN, R + .02, seg=8)
        for s in (-1, 1):
            c = asin((HWO + .56) / R)
            with at(RY(k * pi / 4 + s * c), TR(0, 0, R + .06)): pilaster(0, 1.12, .2, 0, EN, 'pavon' if k in (2, 6, 4) else 'giallo')
        shrine(k)
    # the great entablature runs round the room, through the apse and out along the entrance passage
    W = 4.5
    P = [(-W, 30.5), (-W, R * cos(A0))] + ringpath(-A0, -pi + A0)[1:] + arc(-HWO, pi / 2, -pi / 2, 24, ZA)[1:-1] + ringpath(pi - A0, A0) + [(W, 30.5)]
    sweep('white', P, [(-.1, EN), (.06, EN), (.06, EN + .22), (.11, EN + .24), (.11, EN + .5), (.16, EN + .52), (.16, EN + .72), (.26, EN + .8), (.05, EN + .82)])
    sweep('porph', P, [(.05, EN + .82), (.05, EN + 1.42)])
    sweep('white', P, [(.05, EN + 1.42), (.16, EN + 1.5), (.18, EN + 1.7), (.32, EN + 1.74), (.36, EN + 1.95), (.86, EN + 1.96), (.86, EN + 2.1), (.98, EN + 2.24), (.98, EN + 2.3), (-.1, C1)])
    for s in (-1, 1):
        q = ring_points(R - .3, A0 + .03, pi - A0 - .03, .62); modillions([(s * x, z, s * a) for x, z, a in q], EN + 1.96, .46, .2, .17)
        q = ring_points(R - .16, A0 + .02, pi - A0 - .02, .27); modillions([(s * x, z, s * a) for x, z, a in q], EN + 1.72, .13, .15, .17)
    # the wall seen from above when the roof is off
    for s in (-1, 1): lathe('brick', [(R, C1 - .015), (27.7, C1 - .015)], 60, s * (A0 + .0), s * (pi - A0), smooth=False, uvfn=lambda f, i: (f * 14, i * 1.5))

def apse():
    with at(RY(pi)):
        zf = R * cos(A0)
        with at(TR(0, 0, zf)): [cpanel('recess', -pi / 2 + i * pi / 2, i * pi / 2, 0, EN, HWO, seg=14) for i in range(2)]
        P = arc(HWO, pi / 2, -pi / 2, 24, zf)
        for y, d in ((1.3, .10), (6.35, .22), (8.95, .16)): sweep('white', P, [(0, y), (d * .5, y), (d, y + .2), (d, y + .32), (0, y + .34)])
        for s in (-1, 1):
            column(s * 5.06, 20.55, .58, 0, EN, 'pavon')
            for w, y0, y1, mt in ((.62, EN, EN + .8, 'white'), (.56, EN + .8, EN + 1.44, 'porph'), (.72, EN + 1.44, EN + 1.95, 'white'), (1.15, EN + 1.95, EN + 2.12, 'white'), (1.25, EN + 2.12, C1 + .01, 'white')): box(mt, s * 5.06 - w, s * 5.06 + w, y0, y1, 20.55 - w, 22)
        # Agrippa's temple honoured many gods; a plain colossal figure stands for them here
        box('porph', -1.5, 1.5, .0, .35, 22.0, 24.9); box('white', -1.25, 1.25, .35, 2.2, 22.3, 24.7); box('white', -1.4, 1.4, 2.2, 2.45, 22.15, 24.85); front('porph', -.95, .95, .65, 1.95, 22.28)
        with at(TR(0, 2.45, 23.5), RY(pi)): figure('statue', 5.6, 2)
        with group('Roof_in'):
            with at(TR(0, 0, zf)): lathe('dome', [(max(.02, HWO * cos(pi / 2 * i / 10)), C1 + HWO * sin(pi / 2 * i / 10)) for i in range(11)], 28, -pi / 2, pi / 2, uvfn=lambda f, i: (.52 + .46 * f, .02 + i * .046))

def upper():
    """The ancient upper wall: sixteen windows with panels between them, broken by the arches of entrance and apse."""
    n = 16 * 14
    def low(a, y):
        for c, hw in ((0, 4.5), (pi, 4.5)):
            x = R * sin((a - c + pi) % (2 * pi) - pi)
            if cos(a - c) > 0 and abs(x) < hw: return max(y, C1 + sqrt(hw * hw - x * x))
        return y
    for mat, y0, y1, vv in (('white', C1 - .05, 13.95, None), ('upper', 13.95, 20.65, 1)):
        V = []; F = []; UV = []; H = 2
        for j in range(n + 1):
            a = 2 * pi * j / n + pi / 16
            for i in range(H + 1): lo = min(low(a, y0), y1); V.append((R * sin(a), lo + (y1 - lo) * i / H, R * cos(a)))
        for j in range(n):
            for i in range(H):
                f = (j * (H + 1) + i, (j + 1) * (H + 1) + i, (j + 1) * (H + 1) + i + 1, j * (H + 1) + i + 1)
                if abs(V[f[2]][1] - V[f[1]][1]) + abs(V[f[3]][1] - V[f[0]][1]) < 1e-5: continue
                F.append(f); u0, u1 = -(j % 14) / 14, -(j % 14 + 1) / 14
                UV.append([(u, (V[q][1] - y0) / (y1 - y0) if vv else V[q][1] * .2) for q, u in zip(f, (u0, u1, u1, u0))] if vv else [(u * 1.6, V[q][1] * .2) for q, u in zip(f, (u0, u1, u1, u0))])
        emit(mat, V, F, uv=UV, smooth=True)
    for s in (-1, 1): lathe('white', [(R - .02, 13.8), (R - .14, 13.86), (R - .14, 13.98), (R - .02, 14.0)], 80, s * .24, s * (pi - .24))
    for k in range(16):
        c = k * pi / 8
        with at(RY(c), TR(0, 0, R)):
            if k not in (0, 8):
                for s in (-1, 1): box('white', s * 1.02 - .13, s * 1.02 + .13, 14.0, 18.5, -.2, .1)
                box('white', -1.2, 1.2, 18.45, 18.75, -.24, .1); box('white', -1.35, 1.35, 18.75, 18.93, -.42, .1); box('white', -1.25, 1.25, 13.97, 14.15, -.26, .1)
        for o in (1.6, 3.03):
            for s in (-1, 1):
                a = c + s * (o + .02) / R
                if low(a, 0) > 13.9 and low(a, 0) > 0: y0 = low(a, 0) + 1.15
                else: y0 = 14.0
                with at(RY(a), TR(0, 0, R)): box('porph', -.13, .13, y0, 19.95, -.07, .1); box('white', -.17, .17, y0, y0 + .22, -.12, .1); box('white', -.16, .16, 19.95, 20.15, -.11, .1); box('white', -.21, .21, 20.15, 20.5, -.17, .1)
    lathe('white', [(R, 20.5), (R - .1, 20.55), (R - .12, 20.8), (R - .2, 20.86), (R - .24, 21.08), (R - .62, 21.1), (R - .64, 21.3), (R - .74, 21.42), (R - .74, 21.5), (R + .1, C2)], 84)
    modillions(ring_points(R - .2, 0, 2 * pi, .72), 21.1, .34, .18, .15)
    for z, f in ((R * cos(A0), 0), (R * cos(A0), pi)):        # the two great arches
        with at(RY(f)): archring('white', 0, C1, 4.5, 5.0, z - .12, z + .55, 32); archring('white', 0, C1, 5.0, 5.4, z - .22, z + .55, 32); archring('white', 0, C1, 5.4, 5.56, z - .34, z + .55, 32)

def coffers():
    """Five rings of twenty-eight stepped coffers, cut upward so the steps look even from the floor."""
    N = 28; da = 2 * pi / N; e = radians(3.2); K = 2
    P = lambda az, el, d: ((R + d) * cos(el) * sin(az), C2 + (R + d) * sin(el), (R + d) * cos(el) * cos(az))
    for row in range(5):
        h = da * cos(e) * (1 - .035 * row); h = da * cos(e + h / 2); dp = .30 - .025 * row
        for c in range(N):
            loops = []; tile = ((0, .5), (.5, .5), (0, 0))[(c * 5 + row * 3) % 3]
            for i in range(4):
                f = (.125 + .085 * i); up = .022 * i
                for d in ((dp * i, dp * (i + 1))): loops.append((f, up, d))
            loops = [(0, 0, 0)] + loops; V = []; UVv = []
            for f, up, d in loops:
                q = []
                for side in range(4):
                    for t in range(K): t /= K; q.append(((f + (1 - 2 * f) * t, f), (1 - f, f + (1 - 2 * f) * t), (1 - f - (1 - 2 * f) * t, 1 - f), (f, 1 - f - (1 - 2 * f) * t))[side])
                for u, v in q: V.append(P(c * da + u * da, e + (v + up) * h, d)); UVv.append((tile[0] + .5 * min(.995, max(.005, u)), tile[1] + .5 * min(.995, max(.005, v))))
            m = 4 * K; F = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(len(loops) - 1) for j in range(m)]; F.append(tuple((len(loops) - 1) * m + j for j in range(m)))
            emit('dome', V, F, uv=[[UVv[k] for k in f] for f in F])
        e += h
    top = acos(4.45 / R); V = []; F = []; UV = []; rows = 6; n = 56
    for els, base in (((0, radians(3.2)), 0), ((e, top), 1)):
        V = []; F = []; UV = []; rr = rows if base else 1
        for j in range(n + 1):
            for i in range(rr + 1): V.append(P(2 * pi * j / n, els[0] + (els[1] - els[0]) * i / rr, 0))
        for j in range(n):
            for i in range(rr): F.append((j * (rr + 1) + i, (j + 1) * (rr + 1) + i, (j + 1) * (rr + 1) + i + 1, j * (rr + 1) + i + 1)); b = (j % 8); u0, u1 = [.52 + .46 * (x / 4 if x <= 4 else 2 - x / 4) for x in (b, b + 1)]; v0, v1 = .02 + .46 * i / rr, .02 + .46 * (i + 1) / rr; UV.append([(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
        emit('dome', V, F, uv=UV, smooth=True)
    y = C2 + R * sin(top); print('coffers end', round(degrees(e), 1), 'oculus edge', round(y, 2))
    lathe('bronze', [(4.5, y - .02), (4.32, y), (4.32, y + .22), (4.4, y + .3), (4.4, 44.15), (4.6, 44.3), (5.1, 44.3), (5.15, 44.1)], 64)

def passage():
    """The entrance passage, its bronze doors and the wall behind the porch."""
    z0, zd = R * cos(A0) - .1, 30.9
    for s in (-1, 1):
        a, b = (z0, ZB - .61) if s < 0 else (ZB - .61, z0); quad('pavon', (s * 4.5, 0, a), (s * 4.5, 0, b), (s * 4.5, EN, b), (s * 4.5, EN, a), 0, 0, 2.6, 2.1)
        for z in (24.4, 27.8, 33.6, 37.0):
            with at(TR(s * 4.5, 0, z), RY(s * pi / 2)): pilaster(0, 1.0, .16, 0, EN, 'white')
        front('porph', s * 0 - .001, .001, 0, .01, zd)
        for za, zb in ((25.2, 27.0), (34.4, 36.2)): x = s * 4.47; q = [(x, 1.9, za), (x, 1.9, zb), (x, 8.6, zb), (x, 8.6, za)]; quad('porph', *(q if s < 0 else (q[1], q[0], q[3], q[2]))); x = s * 4.44; q = [(x, 2.1, za + .2), (x, 2.1, zb - .2), (x, 8.4, zb - .2), (x, 8.4, za + .2)]; quad('giallo', *(q if s < 0 else (q[1], q[0], q[3], q[2])))
    sweep('white', [(-4.5, ZB), (-4.5, 31.4)], [(-.1, EN), (.1, EN), (.16, EN + .75), (.05, EN + .8), (.05, EN + 1.4), (.3, EN + 1.7), (.62, EN + 1.95), (.7, EN + 2.25), (-.1, C1)]); sweep('white', [(4.5, 31.4), (4.5, ZB)], [(-.1, EN), (.1, EN), (.16, EN + .75), (.05, EN + .8), (.05, EN + 1.4), (.3, EN + 1.7), (.62, EN + 1.95), (.7, EN + 2.25), (-.1, C1)])
    # door wall: a marble frame, bronze pilasters, two leaves standing open and a bronze grille above
    for s in (-1, 1):
        box('white', s * 4.5 if s < 0 else 3.05, 4.5 if s > 0 else -3.05, 0, C1, zd - .5, zd + .5); box('bronze', *sorted((s * 2.25, s * 3.05)), 0, 11.4, zd - .3, zd + .3)
        for z, q in ((zd - .3, 0), (zd + .3, pi)):
            with at(TR(0, 0, z), RY(q)): [box('bronze', s * 2.65 + .1 * i - .02, s * 2.65 + .1 * i + .02, .6, 6.9, -.04, 0) for i in (-2, -1, 0, 1, 2)]; box('bronze', s * 2.65 - .42, s * 2.65 + .42, 0, .5, -.12, 0); box('bronze', s * 2.65 - .44, s * 2.65 + .44, 7.0, 7.4, -.14, 0)
        with at(TR(s * 2.22, 0, zd - .3), RY(s * radians(-8))):       # open leaf, folded back into the passage
            box('bronze', -.09, .09, .05, 7.5, -2.2, 0)
            for y0, y1 in ((.5, 2.0), (2.4, 5.0), (5.4, 7.1)):
                for x in (-.1, .1): box('bronze', x - .02, x + .02, y0, y1, -1.95, -.25); box('gold', x * 1.2 - .012, x * 1.2 + .012, y0 + .15, y0 + .2, -1.8, -.4); box('gold', x * 1.2 - .012, x * 1.2 + .012, y1 - .2, y1 - .15, -1.8, -.4)
                for zz in (-2.08, -1.1, -.12):
                    for yy in (y0 - .2, y1 + .2): ball('gold', .055, -.1, yy, zz, 5, 3); ball('gold', .055, .1, yy, zz, 5, 3)
    box('bronze', -3.05, 3.05, 7.53, 8.05, zd - .34, zd + .34); box('bronze', -3.05, 3.05, 11.1, 11.5, zd - .34, zd + .34); box('white', -3.06, 3.06, 11.5, C1, zd - .5, zd + .5)
    for i in range(7): x = -2.25 + .75 * i; box('bronze', x - .07, x + .07, 8.05, 11.1, zd - .12, zd + .12)
    for i in range(6):
        for j in range(1, 6): x = -2.25 + .75 * i; y = 8.05 + 3.05 * j / 6; tube('bronze', (x, y - .25, zd), (x + .75, y + .25, zd), .03, .03, 4); tube('bronze', (x, y + .25, zd), (x + .75, y - .25, zd), .03, .03, 4)
    with group('Roof_passage'):
        with at(TR(0, 0, 0)):
            V = []; F = []; UV = []; seg = 28
            for i in range(seg + 1): a = pi * i / seg; V += [(4.5 * cos(a), C1 + 4.5 * sin(a), z0), (4.5 * cos(a), C1 + 4.5 * sin(a), ZB + .1)]
            for i in range(seg): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)); UV.append([(i / seg * 3, 0), (i / seg * 3, 3.6), ((i + 1) / seg * 3, 3.6), ((i + 1) / seg * 3, 0)])
            emit('white', V, F, uv=UV, smooth=True)
        for z in (24.4, 27.8, 33.6, 37.0): archring('white', 0, C1, 4.25, 4.5, z - .5, z + .5, 24)
        archring('white', 0, C1, .02, 4.49, zd - .4, zd + .4, 24)

XC = (2.45, 6.9, 11.35, 15.8); PH = 14.15; PE = 17.15; ZF = 53.4
def porch():
    for i, x in enumerate(XC):
        for s in (-1, 1):
            column(s * x, ZF, .74, 0, PH, 'pink' if (i == 3 and s < 0) else 'granite', 0, 2.6)
            if i in (1, 3):
                for z in (48.9, 44.4): column(s * x, z, .74, 0, PH, 'pink', 0, 2.6)
                with at(TR(s * x, 0, ZB)): 
                    with at(RY(pi)): pilaster(0, 1.4, .3, 0, PH, 'white', 7, 1.7, 0)
    # wall behind the porch, with the two great niches
    for s in (-1, 1):
        with at(TR(0, 0, ZB), RY(pi)):
            arcade('white', *sorted((s * 4.5, s * 17)), 0, PH, [(s * 11.35, 2.4, 7.6)], 0, .6, 16); niche(s * 11.35, 2.4, 1.6, 7.6, .5)
            box('white', s * 11.35 - 2.4, s * 11.35 + 2.4, 0, 1.6, .02, .6); front('pavon', s * 11.35 - 1.6, s * 11.35 + 1.6, 11.0, 13.2, -.04, 1)
            archring('white', s * 11.35, 7.6, 2.4, 2.75, -.14, 0, 16)
            with at(TR(s * 11.35, 1.6, 1.0), RY(pi)): figure('statue', 4.7, 0 if s < 0 else 4)
        box('brick', *sorted((s * 16.72, s * 17)), 0, C1 + .02, 21.6, ZB - .6); box('white', *sorted((s * 4.62, s * 16.98)), C1 - .2, C1 - .005, 35.9, ZB - .02); box('brick', *sorted((s * 4.6, s * 16.7)), 0, C1 - .012, 27.2, 36)
    for s in (-1, 1): box('brick', *sorted((s * 4.62, s * 16.75)), C1 - .2, C1 - .045, 21.7, 27.3)
    with group('Roof'):
        # beam over the front and sides
        for y0, y1, o in ((PH, PH + .42, .62), (PH + .42, PH + .85, .66), (PH + .85, PH + 1.02, .74), (PH + 1.02, PH + 2.0, .62), (PH + 2.0, PH + 2.2, .78)):
            box('white', -15.8 - o, 15.8 + o, y0, y1, ZF - o, ZF + o)
            for s in (-1, 1): box('white', *sorted((s * (15.8 - o), s * (15.8 + o))), y0, y1, ZB, ZF - o + .01); box('white', *sorted((s * (6.9 - o), s * (6.9 + o))), y0, y1, ZB, ZF - o + .01) if y1 < PH + 1.1 else None
        front_out('inscription', -15.6, 15.6, PH + 1.04, PH + 1.98, ZF + .66)
        E = 17.15; zf = ZF + 1.35; box('white', -E, E, PH + 2.42, PE - .02, ZF - .6, zf); box('white', -E - .12, E + .12, PE - .22, PE, ZF - .6, zf + .12)
        for s in (-1, 1): box('white', *sorted((s * 15.2, s * E)), PH + 2.42, PE - .02, ZB + .2, ZF - .6); box('white', *sorted((s * 15.2, s * (E + .12))), PE - .22, PE, ZB + .2, ZF - .6)
        modillions([(x, z, a + pi) for x, z, a in line_points(-16.8, ZF + .7, 16.8, ZF + .7, .82, 0)], PH + 2.42, .55, .26, .22)
        for s in (-1, 1): modillions(line_points(s * 16.5, ZB + .6, s * 16.5, ZF, .82, -s * pi / 2), PH + 2.42, .55, .26, .22)
        # gable
        ap = PE + 8.35; X = E + .12; emit('white', [(-X, PE, ZF + .55), (X, PE, ZF + .55), (0, ap - .1, ZF + .55)], [(0, 1, 2)])
        L = math.hypot(X, ap - PE); th = atan(ap - PE, X)
        for s in (-1, 1):
            with at(TR(s * X, PE, 0), RY(0 if s < 0 else pi), RZ(th)):
                q = 1 if s < 0 else -1; za, zb = sorted((q * (ZF + .5), q * (zf + .12))); box('white', 0, L + .15, -.05, .32, za, zb); za, zb = sorted((q * (ZF + .5), q * (ZF + .85))); box('white', .6, L, -.62, -.28, za, zb); za, zb = sorted((q * (ZF + .5), q * (ZF + 1.2)))
                for i in range(22): box('white', 1 + i * .79, 1.26 + i * .79, -.28, -.05, za, zb)
                za, zb = sorted((q * (ZB - .1), q * (ZF + .6))); box('lead', -.1, L + .1, .1, .3, za, zb); box('wood', 1, L, -.1, .09, za, zb - .1 if q > 0 else zb)
        for z in (41.6, 46.6, 51.2):      # timber trusses
            box('wood', -15.2, 15.2, PE - .5, PE - .05, z - .16, z + .16); box('wood', -.16, .16, PE, ap - .6, z - .16, z + .16)
            for s in (-1, 1): tube('wood', (s * .1, PE + .4, z), (s * 7.6, PE + 4.1, z), .16, .16, 5); tube('wood', (s * 15.4, PE - .1, z), (0, ap - .6, z), .2, .2, 5)
    with group('Roof_out'):
        # the tall block between porch and rotunda
        for s in (-1, 1): box('brick', *sorted((s * 4.85, s * 16.7)), C1, 29.4, 26.5, ZB); box('brick', *sorted((s * 16.71, s * 17)), C1, 29.4, 21.6, ZB)
        arcade('brick', -4.86, 4.86, C1, 29.4, [(0, 4.8, C1)], 26.5, ZB, 24)
        with at(TR(0, 0, ZB), RY(pi)): arcade('white', -17.0, 17.0, C1 + .01, PE, [(0, 4.5, C1 + .01)], -.06, .1, 24); archring('white', 0, C1, 4.5, 5.1, -.2, 0, 24)
        for y0, y1, o in ((12.5, 13.1, .25), (21.3, 21.6, .2), (21.6, 21.9, .5), (29.4, 29.9, .35), (29.9, 30.4, .8)):
            for s in (-1, 1): box('white', *sorted((s * 16.9, s * (17 + o))), y0, y1, 21.7, ZB + o)
            if y0 > 20: box('white', -17, 17, y0, y1, ZB - .3, ZB + o)
        modillions([(x, z, a + pi) for x, z, a in line_points(-17, ZB + .3, 17, ZB + .3, .9, 0)], 29.92, .45, .28, .24); box('lead', -17, 17, 30.36, 30.43, 21.7, ZB)
def atan(a, b): return math.atan2(a, b)
def RZ(a): c, s = cos(a), sin(a); return np.array([[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], float)
def front_out(mat, x0, x1, y0, y1, z): quad(mat, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z))
def niche(cx, hw, y0, sp, z, mat='pavon', shell='white', seg=16):
    with at(TR(cx, 0, z)):
        lathe(mat, [(hw, y0), (hw, sp)], seg, -pi / 2, pi / 2); emit('white', [(-hw, y0, -.4), (hw, y0, -.4), (hw, y0, hw), (-hw, y0, hw)], [(0, 1, 2, 3)])
        lathe(shell, [(max(.01, hw * cos(pi / 2 * i / 7)), sp + hw * sin(pi / 2 * i / 7)) for i in range(8)], seg, -pi / 2, pi / 2)

RO = 27.85
def outside():
    c = radians(37)
    lathe('brick', [(RO, 0), (RO, 12.5)], 72, c, 2 * pi - c, uvfn=lambda f, i: (f * 36, (0, 12.5)[i] * .25)); lathe('white', [(RO, 12.5), (RO + .2, 12.55), (RO + .3, 12.85), (RO + .5, 12.95), (RO + .5, 13.1), (RO - .2, 13.12)], 72, c, 2 * pi - c); lathe('white', [(RO, 0), (RO + .35, 0), (RO + .35, .6), (RO + .1, .8), (RO, .8)], 72, c, 2 * pi - c)
    with group('Roof_out'):
        lathe('brick', [(RO - .1, 13.1), (RO - .1, 21.3)], 72, c, 2 * pi - c, uvfn=lambda f, i: (f * 36, (13.1, 21.3)[i] * .25)); lathe('white', [(RO - .1, 21.3), (RO + .1, 21.35), (RO + .2, 21.6), (RO + .7, 21.7), (RO + .7, 21.95), (RO - .3, 21.97)], 72, c, 2 * pi - c)
        lathe('brick', [(RO - .2, 21.9), (RO - .2, 29.5)], 72, c, 2 * pi - c, uvfn=lambda f, i: (f * 36, (21.9, 29.5)[i] * .25)); lathe('white', [(RO - .2, 29.4), (RO + .1, 29.6), (RO + .2, 29.9), (RO + .8, 30.0), (RO + .8, 30.35), (RO - .6, 30.4)], 72, c, 2 * pi - c)
        modillions([(x, z, a + pi) for x, z, a in ring_points(RO, c, 2 * pi - c, .95)], 30.0, .55, .28, .26)
        for k in range(8):                                      # relieving arches showing in the brickwork
            for y, r in ((16.4, 3.6), (24.4, 3.6)):
                if k == 0: continue
                for i in range(12):
                    t0, t1 = pi * i / 12, pi * (i + 1) / 12; b = k * pi / 4; rr = RO - .06 if y < 20 else RO - .16; Q = lambda q, t: (rr * sin(b + q * cos(t) / rr), y + q * sin(t), rr * cos(b + q * cos(t) / rr)); emit('brick', [Q(r, t0), Q(r, t1), Q(r + .6, t1), Q(r + .6, t0)], [(0, 1, 2, 3)], uv=[[(0, t0), (0, t1), (.15, t1), (.15, t0)]])
        prof = [(RO - .6, 30.4), (25.9, 30.45)]; y = 30.45; r = 25.9
        for i in range(7): y += .85; prof.append((r, y)); r -= 1.12 if i < 6 else .5; prof.append((r, y + .03))
        lathe('lead', prof, 64, smooth=False); a = np.array((r, y)); b = np.array((5.1, 44.12)); mid = (a + b) / 2 + np.array((1.3, 1.35)); cur = [tuple((1 - t) ** 2 * a + 2 * t * (1 - t) * mid + t * t * b) for t in np.linspace(0, 1, 9)]; lathe('lead', cur, 64); print('saucer starts', r, y)

DESKS = []             # the desks are in blender/furniture, placed by org.js
def lamp_(): cyl('gold', .11, 0, .03, 10); cyl('gold', .018, .03, .42, 6); lathe('green', [(.17, .34), (.13, .44), (.04, .48)], 12); ball('glow', .05, 0, .37, 0, 7, 5)
def chair():
    cbox('wood', 0, .45, 0, .5, .05, .46); cbox('red', 0, .495, 0, .46, .05, .42); cbox('wood', 0, .88, -.22, .5, .2, .05)
    for x in (-.22, .22):
        cbox('wood', x, .7, -.22, .05, .5, .05)
        for z in (-.19, .19): cbox('wood', x, .21, z, .05, .42, .05)
def desks():
    """Six desks, three a side. The person sits on the outer side and faces the middle of the room."""
    for a, d in DESKS:
        with at(RY(a), TR(0, 0, d), RY(pi)):      # local -z points outward, to the chair
            cbox('red', 0, .010, -.35, 4.0, .02, 3.3); cbox('gold', 0, .006, -.35, 4.15, .012, 3.45)
            cbox('white', 0, .77, 0, 2.2, .07, 1.0); cbox('green', 0, .811, 0, 1.9, .012, .75)
            for u in (-.8, .8): cbox('giallo', u, .37, 0, .34, .73, .8); cbox('white', u, .05, 0, .44, .1, .9)
            cbox('bronze', .35, 1.0, .15, .56, .35, .03); front('desktop', .09, .61, .84, 1.16, .13); cbox('bronze', .35, .83, .15, .18, .05, .14)
            with at(TR(-.75, .81, .15), SC(1.15, 1.15, 1.15)): lamp_()
            with at(TR(0, .02, -.9)): chair()
def floors():
    lathe('floor', [(.01, 0), (27, 0)], 64, uvfn=None) if 0 else None
    n = 72; V = [(0, 0, 0)] + [(27.2 * sin(2 * pi * i / n), 0, 27.2 * cos(2 * pi * i / n)) for i in range(n)]; S = 7.7; o = S / 4
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]; emit('floor', V, F, uv=[[((V[k][0] + o) / S, (V[k][2] + o) / S) for k in f] for f in F])
    V = [(-17.6, 0, 22), (17.6, 0, 22), (17.6, 0, 55.6), (-17.6, 0, 55.6)]; V = [(-4.6, 0, 26.0), (4.6, 0, 26.0), (4.6, 0, ZB), (-4.6, 0, ZB)]; W = [(-17.6, 0, ZB), (17.6, 0, ZB), (17.6, 0, 55.6), (-17.6, 0, 55.6)]
    for q, y in ((V, .003), (W, 0)): emit('floor', [(a, y, c) for a, b, c in q], [(0, 1, 2, 3)], uv=[[((a + o) / S, (c + o) / S) for a, b, c in q]])
    for i in range(22): a = 2 * pi * i / 22; r = 1.1 if i < 6 else 2.4; cyl('bronze', .07, 0, .008, 8) if 0 else None
def beam():
    """Sunlight falling through the oculus, along the direction of the page's sun."""
    d = np.array((-7.1, -43.0, 20.6)) / 43.0; V = []; n = 40; y0 = 42.9
    for i in range(n): a = 2 * pi * i / n; p = np.array((4.2 * sin(a), y0, 4.2 * cos(a))); V += [tuple(p), tuple(p + d * (y0 - .1))]
    emit('beamglass', V, [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1) for i in range(n)], smooth=True, uv=[[(0, 0)] * 4] * n)

with group('Inside'):
    lower_wall(); [recess(k) for k in (1, 2, 3, 5, 6, 7)]; apse(); desks()
passage(); porch(); outside(); floors()
with group('Roof_in'): upper(); coffers(); beam()
# ---------- into Blender ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
IMG = {}
def image(name): IMG[name] = IMG.get(name) or bpy.data.images.load(os.path.join(TEX, name)); return IMG[name]
def material(name, tex=None, color=(1, 1, 1), rough=.5, metal=0, emit=None, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if tex: t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image(tex); m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if emit is True: b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = strength
    elif emit: m.node_tree.links.new(t.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
    return m
T = lambda n, tex, **k: material(n, tex + '.jpg', **k)
MATS = dict(white=T('Marble', 'white', rough=.42), giallo=T('Giallo antico', 'giallo', rough=.3), pavon=T('Pavonazzetto', 'pavon', rough=.32), porph=T('Porphyry', 'porph', rough=.3), granite=T('Grey granite', 'granite', rough=.6), pink=T('Pink granite', 'pink', rough=.6), green=T('Green marble', 'green', rough=.32),
    bay=T('Wall panels', 'bay', rough=.32), recess=T('Recess panels', 'recess', rough=.35), upper=T('Upper wall panels', 'upper', rough=.4), floor=T('Marble floor', 'floor', rough=.25), dome=T('Dome concrete', 'dome', rough=.9), brick=T('Brick', 'brick', rough=.9), inscription=T('Inscription', 'inscription', rough=.6), wood=T('Timber', 'wood', rough=.6), desktop=T('Screen', 'desktop', rough=.4, emit='t', strength=.4),
    statue=material('Statuary marble', color=(.84, .82, .77), rough=.5), bronze=material('Bronze', color=(.16, .12, .065), rough=.42, metal=.85), gold=material('Gilt bronze', color=(.72, .50, .20), rough=.34, metal=1), lead=material('Lead roofing', color=(.42, .45, .47), rough=.75, metal=.1), red=material('Roman red cloth', color=(.30, .045, .035), rough=.95), glow=material('Lamplight', color=(1, .78, .42), emit=True, strength=4), beamglass=material('Sunbeam glass', color=(1, .93, .78), emit=True, strength=1))
m = MATS['beamglass']; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Alpha'].default_value = .011; m.surface_render_method = 'BLENDED'
tris = 0
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{grp}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update()
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in acc['uv'] for uv in f for c in uv])
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{grp}_{mat}', me); bpy.context.scene.collection.objects.link(ob); t = sum(len(f) - 2 for f in acc['f']); tris += t
    if t > 12000: print(grp, mat, t)
print('triangles', tris, 'objects', len(ACC))
for o in bpy.data.objects:          # the figures carry more facets than anyone sees
    if o.name.endswith('statue'):
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .25; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='d'); print('statue triangles', sum(len(p.vertices) - 2 for p in o.data.polygons))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'pantheon.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'pantheon.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
import subprocess; subprocess.run([sys.executable, 'pack.py', os.path.join(OUT, 'pantheon.glb')], check=True)
print('saved', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('pantheon.blend', 'pantheon.glb')])
