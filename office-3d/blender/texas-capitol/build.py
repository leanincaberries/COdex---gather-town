# Models the rotunda and dome of the Texas State Capitol, Austin, in Blender, at full size in metres.
# Run:  python3 build.py <texture dir> <output dir>
# Every height and radius below is in FEET, read off the measured drawings of the Historic American Buildings Survey
# (HABS TEX,227-AUST,13-, sheets 14, 18, 59, 66, 68 and 69, public domain). One global scale turns feet into metres.
# The long wings are left out: the rotunda, its passages, the south foyer and a stub of the block round it are modelled.
# Local axes: origin on the floor under the dome, +z is the real south front (the way in), y up.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin, atan2, hypot
TEX, OUT = sys.argv[-2], sys.argv[-1]
FT = .3048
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

SCALE = dict(white=.16, wall=.14, grey=.2, red=.3, giallo=.3, pink=.25, green=.3, trav=.12, lead=.1)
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

# ---------- tools for a round room ----------
_emit = emit; WARP = [None]
def emit(mat, V, F, uv=None, smooth=False, scale=None):
    """Inside bend(R), x runs along the wall of a round room of radius R and z is depth, outward positive."""
    V = np.asarray(V, float)
    if WARP[-1]:
        R, a0, M = WARP[-1]; W = (np.linalg.inv(M) @ CUR[-1] @ np.c_[V, np.ones(len(V))].T).T; a = a0 + W[:, 0] / R; r = R + W[:, 2]
        CUR.append(M)
        try: _emit(mat, np.c_[r * np.sin(a), W[:, 1], r * np.cos(a)], F, uv, smooth, scale)
        finally: CUR.pop()
    else: _emit(mat, V, F, uv, smooth, scale)
class bend:
    def __init__(s, R, a=0): s.w = (R, a, CUR[-1])
    def __enter__(s): WARP.append(s.w)
    def __exit__(s, *a): WARP.pop()
class straight:
    def __enter__(s): WARP.append(None)
    def __exit__(s, *a): WARP.pop()
OUTSIDE = [False]
def box(mat, x0, x1, y0, y1, z0, z1, **k):
    """As the kit's box, but a box fixed to a curved wall has no face against the wall."""
    V = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]; F = [(1, 0, 3, 2), (4, 5, 6, 7), (0, 4, 7, 3), (5, 1, 2, 6), (3, 7, 6, 2), (0, 1, 5, 4)]
    if OUTSIDE[0] and z0 >= 57.9: F.pop(0)                 # backs of blocks laid against the granite walls
    hi = WARP[-1] and not OUTSIDE[0] and y0 > 9 and CUR[-1][1, 3] == 0          # nobody can see the top of a moulding above their head
    F = [f for i, f in enumerate(F) if not (WARP[-1] and i == (0 if OUTSIDE[0] else 1)) and not (hi and i == 4) and not (WARP[-1] and OUTSIDE[0] and i == (5 if y0 > 107 and y1 - y0 > 2.5 else 9))]
    V2 = []; F2 = []
    for f in F: F2.append(tuple(range(len(V2), len(V2) + 4))); V2 += [V[i] for i in f]
    emit(mat, V2, F2, **k)
def archring(mat, cx, sp, r0, r1, z0, z1, seg=16, a0=0, a1=pi):
    P = lambda r, t, z: (cx - r * cos(t), sp + r * sin(t), z); solid = r0 < .1
    if (sp > 100 or OUTSIDE[0]) and seg > 8: seg = max(8, round(seg * .75))
    if solid:                                              # a filled half or full disc
        m = seg if a1 - a0 > 6 else seg + 1; emit(mat, [P(r1, a0 + (a1 - a0) * i / seg, z1 if OUTSIDE[0] else z0) for i in range(m)], [tuple(range(m))[::-1]], uv=[[(.27, .4)] * m])
        if mat not in ('window', 'paneout'): [emit(mat, [P(r1, a0 + (a1 - a0) * i / seg, z0), P(r1, a0 + (a1 - a0) * (i + 1) / seg, z0), P(r1, a0 + (a1 - a0) * (i + 1) / seg, z1), P(r1, a0 + (a1 - a0) * i / seg, z1)], [(3, 2, 1, 0)]) for i in range(seg)]
        return
    for i in range(seg):
        ta, tb = a0 + (a1 - a0) * i / seg, a0 + (a1 - a0) * (i + 1) / seg; z = z1 if OUTSIDE[0] else z0
        emit(mat, [P(r0, ta, z), P(r0, tb, z), P(r1, tb, z), P(r1, ta, z)], [(1, 0, 3, 2)])
        if not (WARP[-1] and OUTSIDE[0]): emit(mat, [P(r0, ta, z0), P(r0, tb, z0), P(r0, tb, z1), P(r0, ta, z1)], [(0, 1, 2, 3)])
        if mat not in ('window', 'paneout') and (OUTSIDE[0] or sp < 30 or a1 - a0 > 6): emit(mat, [P(r1, ta, z0), P(r1, tb, z0), P(r1, tb, z1), P(r1, ta, z1)], [(3, 2, 1, 0)])
_tube = tube
def tube(mat, p0, p1, r0, r1=None, seg=8):
    """Thin rods are left open at the ends."""
    if seg > 5: return _tube(mat, p0, p1, r0, r1, seg)
    r1 = r0 if r1 is None else r1; p0 = np.array(p0, float); p1 = np.array(p1, float); d = p1 - p0; d /= np.linalg.norm(d); u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(d, u); V = []
    for p, q in ((p0, r0), (p1, r1)): V += [p + q * (u * cos(2 * pi * i / seg) + v * sin(2 * pi * i / seg)) for i in range(seg)]
    emit(mat, V, [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)], uv=[[(0, 0)] * 4] * seg, smooth=True)
N = 20; BAY = 2 * pi / N                                  # twenty bays; a pilaster stands on every boundary
OPEN = {0, 1, 19, 5, 10, 15}                               # bays with an archway: three to the south, then east, north, west
def ring(mat, prof, rep=None, seg=80, smooth=False, a0=0, a1=2 * pi):
    """A moulding running round the room: (radius, height) points."""
    L = np.r_[0, np.cumsum([hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)])]; L = L / L[-1]
    seg = min(seg, 60)                                     # three sides to a bay
    if mat == 'laurel2': lathe(mat, prof, seg, a0, a1, smooth=smooth, uvfn=lambda f, i: (L[i], f * rep))
    elif rep: lathe(mat, prof, seg, a0, a1, smooth=smooth, uvfn=lambda f, i: (-f * rep, L[i]))
    else: lathe(mat, prof, seg, a0, a1, smooth=smooth)
def frame(mat, x0, x1, y0, y1, z, w=.18, d=.12, notch=0):
    """A raised picture-frame moulding on a wall, with the cut-in corners used all over this building."""
    n = notch
    P = [(x0 + n, y0), (x1 - n, y0), (x1 - n, y0 + n), (x1, y0 + n), (x1, y1 - n), (x1 - n, y1 - n), (x1 - n, y1), (x0 + n, y1), (x0 + n, y1 - n), (x0, y1 - n), (x0, y0 + n), (x0 + n, y0 + n)] if n else [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    m = len(P); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; Q = []
    for i in range(m):
        p, a, b = P[i], P[i - 1], P[(i + 1) % m]; d1 = (p[0] - a[0], p[1] - a[1]); d2 = (b[0] - p[0], b[1] - p[1]); l1, l2 = hypot(*d1), hypot(*d2); n1 = (-d1[1] / l1, d1[0] / l1); n2 = (-d2[1] / l2, d2[0] / l2)
        k = 1 / max(.3, 1 + n1[0] * n2[0] + n1[1] * n2[1]); Q.append((p[0] + (n1[0] + n2[0]) * k * w, p[1] + (n1[1] + n2[1]) * k * w))
    V = [(x, y, z) for x, y in P] + [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, z - d) for p, q in zip(P, Q)] + [(x, y, z - .01) for x, y in Q]
    emit(mat, V, [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)] + [(m + i, m + (i + 1) % m, 2 * m + (i + 1) % m, 2 * m + i) for i in range(m)])
def scroll(mat, x, w, cy, cz, r, turns=1.9, s=1, th=.13):
    """A raised spiral on both cheeks of a bracket (the bracket's cheeks lie at x - w and x + w)."""
    n = 11 if cy < 25 else 8
    for sx in (-1, 1):
        V = []; F = []
        for i in range(n + 1):
            t = i / n; a = s * (2 * pi * turns * t) + pi / 2; q = r * (1 - .86 * t); h = th * (1.25 - .5 * t)
            V += [(x + sx * w, cy + (q + h) * sin(a), cz + (q + h) * cos(a)), (x + sx * (w + .12), cy + q * sin(a), cz + q * cos(a)), (x + sx * w, cy + (q - h) * sin(a), cz + (q - h) * cos(a))]
        for i in range(n): F += [(3 * i, 3 * i + 1, 3 * i + 4, 3 * i + 3), (3 * i + 1, 3 * i + 2, 3 * i + 5, 3 * i + 4)][:2 if cy < 25 else 1]
        emit(mat, V, F); 
def side(mat, x0, x1, pts):
    """An outline in (z, y) given thickness from x0 to x1."""
    n = len(pts); P = [(x0, y, z) for z, y in pts]; Q = [(x1, y, z) for z, y in pts]
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    T = tessellate_polygon([[Vector((z, y, 0)) for z, y in pts]]); emit(mat, P, T); emit(mat, Q, T)
    for i in range(n): j = (i + 1) % n; emit(mat, [P[i], P[j], Q[j], Q[i]], [(0, 1, 2, 3)])
def drop(mat, x, y, z, s=1): 
    with at(TR(x, y, z), SC(s, s, s)): lathe(mat, [(.02, -.75), (.16, -.62), (.1, -.5), (.3, -.28), (.42, 0)] if y < 25 else [(.02, -.75), (.14, -.55), (.42, 0)], 7 if y < 25 else 5)
def ionic(x, y0, y1, w, z, d):
    """Scrolled pilaster capital: leafy neck, egg moulding, two volutes and an abacus."""
    h = y1 - y0; box('trim', x - w, x + w, y0, y0 + .1 * h, z - d - .08, z); front('leaf', x - w, x + w, y0 + .1 * h, y0 + .52 * h, z - d - .05, 2); box('trim', x - w, x + w, y0 + .1 * h, y0 + .55 * h, z - d - .03, z)
    box('trim', x - w - .1, x + w + .1, y0 + .52 * h, y0 + .8 * h, z - d - .16, z); box('trim', x - w - .28, x + w + .28, y0 + .86 * h, y1, z - d - .3, z)
    for s in (-1, 1):
        with at(TR(x + s * w * 1.02, y0 + .62 * h, 0)):
            r = .3 * h; k = 9 if y0 < 25 else 6
            for q in range(k): a, b = 2 * pi * q / k, 2 * pi * (q + 1) / k; emit('trim', [(0, 0, z - d - .2), (r * cos(a), r * sin(a), z - d - .3), (r * cos(b), r * sin(b), z - d - .3)], [(0, 1, 2)]); emit('trim', [(r * cos(a), r * sin(a), z - d - .3), (r * cos(b), r * sin(b), z - d - .3), (r * cos(b), r * sin(b), z), (r * cos(a), r * sin(a), z)], [(0, 1, 2, 3)])
            if y0 < 25: cbox('trim', 0, 0, z - d - .27, r * .5, r * .5, .12)
def shaft(x, w, y0, y1, z, d, n=4, mat='trim'):
    """Fluted pilaster shaft."""
    box(mat, x - w, x + w, y0, y1, z - d, z); front('flute', x - w * .96, x + w * .96, y0, y1, z - d - .05, 1)          # painted flutes: thin real ones flicker from across the room
def pil(x, w, y0, y1, d, plain=2.6, cap=1.55, band=.65, z=0):
    """One of the rotunda's pilasters: moulded foot, plain lower shaft, band, fluted upper shaft, scrolled capital."""
    for i, (o, h) in enumerate(((.38, .3), (.26, .3), (.12, .35)) if y0 < 20 or y0 > 80 else ()): box('trim', x - w - o, x + w + o, y0 + .3 * i, y0 + .3 * i + h, z - d - o, z)
    a = y0 + .95; b = y0 + plain + .95
    box('trim', x - w, x + w, a, b, z - d, z); box('trim', x - w - .1, x + w + .1, b - .08, b + band, z - d - .1, z)
    shaft(x, w * .93, b + band, y1 - cap, z, d * .95); ionic(x, y1 - cap, y1, w * .93, z, d * .95)
def arc_wall(R, y0, y1, bays, mat='wall', top=None, hw=3.0, sp=11.6, segs=4, depth=2.0):
    """The wall behind the pilasters: solid bays, and archways cut through the bays listed."""
    for k in range(N):
        c = k * BAY; W = BAY * R / 2
        if k in bays:
            with bend(R, c): arcade(mat, -W, W, y0, y1, [(0, hw, sp)], 0, depth, 12)
        else: lathe(mat, [(R, y0), (R, y1)], segs, c - BAY / 2, c + BAY / 2, smooth=True)
def archtrim(hw, sp, y0, z=0, key=True, imp=1.2):
    """Impost block, moulded arch and keystone of an archway."""
    archring('trim', 0, sp, hw, hw + .28, z - .28, z, 14); archring('trim', 0, sp, hw + .28, hw + .62, z - .16, z, 14); archring('trim', 0, sp, hw + .56, hw + .72, z - .3, z, 14)
    i0 = sp - 1.45 - imp
    for s in (-1, 1):
        box('trim', min(s * hw, s * (hw + .66)), max(s * hw, s * (hw + .66)), y0, i0, z - .14, z + .01); box('trim', min(s * hw, s * (hw + .66)), max(s * hw, s * (hw + .66)), i0 + imp, sp, z - .16, z)
        for q, o in ((0, .05), (.4, .18), (.8, .32)): box('trim', min(s * (hw - o), s * (hw + .66)), max(s * (hw - o), s * (hw + .66)), i0 + q, i0 + q + .41, z - .2 - o, z + 7 if q == .4 else z + .3)
    if key:
        box('trim', -.42, .42, sp + hw - .1, sp + hw + 1.0, z - .55, z); archring('trim', 0, sp + hw + 1.0, .02, .5, z - .5, z, 8); cbox('trim', 0, sp + hw + .45, z - .6, .4, .7, .2)
        for s in (-1, 1): ball('trim', .24, s * .62, sp + hw + .75, z - .25, 7, 5)

# ---------- the galleried rotunda ----------
RW = 29.6; RO = 21.4                                      # wall of the round room; edge of the galleries above
def dado(R, f, bays, hw=3.0, h=3.1, d=.18):
    """Panelled oak along the foot of the wall. Upstairs the gallery edge hides it from the floor, so it is plain."""
    if f > 1:
        for k in range(N): lathe('wood', [(R - d - .16, f), (R - d - .16, f + h), (R, f + h)], 4, (k - .5) * BAY + (((hw + .75) / R + BAY / 2) if k in bays and 0 else 0), (k + .5) * BAY, smooth=True) if k not in bays else [lathe('wood', [(R - d - .16, f), (R - d - .16, f + h), (R, f + h)], 2, min(p, q), max(p, q), smooth=True) for sg in (-1, 1) for p, q in ((k * BAY + sg * BAY / 2, k * BAY + sg * (hw + .75) / R),)]
        return
    for k in range(N):
        W = BAY * R / 2
        with bend(R, k * BAY):
            for a, b in (((-W, -hw - .75), (hw + .75, W)) if k in bays else ((-W, -W / 3), (-W / 3, W / 3), (W / 3, W))):
                box('wood', a, b, f, f + h, -d, .02); box('wood', a, b, f, f + .55, -d - .16, 0); box('wood', a, b, f + h - .75, f + h - .55, -d - .1, 0); box('wood', a, b, f + h - .18, f + h, -d - .22, 0); box('wood', a, b, f + h - .3, f + h - .15, -d - .12, 0)
            if k not in bays:
                for s in (-1, 1): frame('wood', min(s * .95, s * 3.35), max(s * .95, s * 3.35), f + .85, f + 2.05, -d, .12, .1)
                archring('wood', 0, f + 1.45, .42, .62, -d - .1, -d, 10, 0, 2 * pi)
    for k in range(N):                                    # the wood swells round the foot of each pilaster
        with bend(R, (k + .5) * BAY): box('wood', -1.3, 1.3, f, f + .6, -1.42, 0); box('wood', -1.18, 1.18, f + .6, f + h - .72, -1.28, 0); box('wood', -1.3, 1.3, f + h - .72, f + h, -1.42, 0); frame('wood', -.85, .85, f + .8, f + h - .95, -1.28, .12, .08)
def console(yc, R=RW):
    """The great scrolled bracket under each gallery: a large volute at the wall, a smaller one, and an acanthus tongue with a drop."""
    y = yc; w = .52
    def P(r, h): return (r - R, y + h)
    out = [P(28.9, -.1), P(28.9, -2.45), P(28.2, -2.75), P(27.3, -2.55), P(26.3, -1.6), P(25.6, -1.75), P(24.9, -1.75), P(24.0, -1.1), P(23.0, -.95), P(22.2, -.5), P(21.95, -.1)]
    side('trim', -w, w, out); scroll('trim', 0, w, y - 1.25, 27.6 - R, .98); scroll('trim', 0, w, y - .92, 25.0 - R, .6, 1.6)
    for r, h, s in ((28.4, -2.6, .34), (27.9, -2.75, .3), (26.0, -1.78, .3), (25.3, -1.95, .34), (24.6, -1.6, .3), (23.4, -1.0, .32), (22.7, -.75, .3))[::1 if yc < 25 else 3]: ball('trim', s, 0, y + h, r - R, 6 if yc < 25 else 5, 3, 1.5, .8, 1.3)
    box('trim', -w - .14, w + .14, y - .34, y - .1, 22.6 - R, 28.9 - R); drop('trim', 0, y - .45, 22.35 - R, .95)
def gallery_ring(yc, f2, R=RO):
    """The moulded edge of the gallery above, seen from the floor, and its railing."""
    ring('trim', [(R + .55, yc), (R - .2, yc), (R - .25, yc + .35)]); ring('egg', [(R - .25, yc + .35), (R - .45, yc + .75)], 84); ring('trim', [(R - .45, yc + .75), (R - .5, yc + .95), (R - 1.0, yc + 1.05), (R - 1.45, yc + 1.35), (R - 1.55, yc + 1.75), (R - .7, yc + 2.05), (R - .15, yc + 2.12), (R - .15, f2 + .15), (R + .55, f2 + .15), (R + .55, f2)])
    rail(R + .15, f2 + .15, f2 + 2.85)
def rail(R, y0, y1, n=None, mat='dark'):
    n = n or int(2 * pi * R / (1.05 if y0 < 40 else 1.35 if y0 < 100 else 1.8)); h = y1 - y0 - .55
    for k in range(n):
        a = 2 * pi * k / n
        with at(TR(R * sin(a), y0 + .1, R * cos(a)), SC(1, h, 1)): lathe(mat, [(.21, 0), (.2, .35), (.1, .62), (.17, 1)] if R < 10 else [(.23, .06), (.1, .62), (.17, 1)], 4 if y0 > 40 else 5)
    m = 'metal' if mat == 'metal' else 'trim'; q = 32 if R < 10 else 72; ring(m, [(R - .32, y0), (R - .32, y0 + .12), (R + .32, y0 + .12)], seg=q); ring(m, [(R + .3, y1 - .45), (R - .3, y1 - .45), (R - .42, y1 - .3), (R - .42, y1 - .08), (R - .25, y1), (R + .4, y1)], seg=q)
def soffit(yc, R=RW, ri=RO):
    """The ceiling under a gallery: a sunk, leaf-edged panel and a lamp in every bay."""
    ring('soffit', [(R, yc), (ri + .54, yc)], seg=80)
    for k in range(N):
        with bend(R, k * BAY), at(TR(0, yc, 0), RX(-pi / 2)):      # x along the wall, local y toward the middle, local z up... pictures face down
            with at():
                frame('trim', -2.6, 2.6, 1.6, 6.3, 0, .28, .22); yc < 30 and frame('leaftrim', -2.1, 2.1, 2.05, 5.85, 0, .3, .12)
        with bend(R, k * BAY):
            ball('trim', .3, 0, yc - .1, 22.75 - R, 6 if yc < 30 else 5, 2, 1, .6, 1)
            ball('glow', .27, 0, yc - .52, 22.75 - R, 7 if yc < 30 else 5, 4 if yc < 30 else 3, 1, 1.35, 1)
def entabl(R, y):
    """Mouldings between the pilasters' capitals and a gallery ceiling, with a scrolled leaf frieze."""
    ring('trim', [(R + .1, y - .01), (R - .8, y), (R - .85, y + .25), (R - .7, y + .3)]); ring('leaf', [(R - .7, y + .3), (R - .7, y + 1.0)], 70); ring('trim', [(R - .7, y + 1.0), (R - 1.0, y + 1.15), (R - 1.0, y + 1.35)]); ring('dentil', [(R - 1.0, y + 1.35), (R - 1.15, y + 1.7)], 60); ring('trim', [(R - 1.15, y + 1.7), (R - 1.5, y + 1.95), (R - 1.5, y + 2.2), (R - 1.75, y + 2.45), (R - 1.75, y + 2.76)])
def storey(f, c, f2, first=False):
    """One storey of the galleried rotunda: floor f, ceiling c, next floor f2."""
    pt = c - 2.75
    sp = f + (11.7 if first else 10.9)
    arc_wall(RW, f, c, OPEN, sp=sp, depth=.6 if not first else .6); dado(RW, f, OPEN)
    for k in range(N):
        with bend(RW, (k + .5) * BAY): pil(0, .74, f + 3.1, pt, .85); console(c - .02)
        if k in OPEN:
            with bend(RW, k * BAY): archtrim(3.0, sp, f); box('wood', -3.75, -2.95, f, f + 3.1, -.3, 6.4); box('wood', 2.95, 3.75, f, f + 3.1, -.3, 6.4)
    entabl(RW, pt); soffit(c); gallery_ring(c, f2); passages(f, sp, c, first)
def passages(f, sp, c, first):
    """Archways through the thick wall. Upstairs each ends at an oak door a little way in."""
    for k in OPEN:
        south = k in (0, 1, 19); D = 7.0 if first or not south else 7.0
        with bend(RW, k * BAY):
            for s in (-1, 1):
                x = s * 3.0; quadd('wall', (x, f, .5), (x, f, D), (x, sp, D), (x, sp, .5))
                for z in (3.5,): box('trim', min(x, x - s * .22), max(x, x - s * .22), f + 3.1, sp, z - .8, z + .8); box('wood', min(x, x - s * .3), max(x, x - s * .3), f, f + 3.1, z - .9, z + .9)
            V = []; n = 12
            for i in range(n + 1): a = pi * i / n; V += [(3 * cos(a), sp + 3 * sin(a), .5), (3 * cos(a), sp + 3 * sin(a), D)]
            emit('wall', V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], smooth=True)
            archring('trim', 0, sp, 2.78, 3.01, 2.7, 4.3, 12)
            if not first:
                quadd('wall', (-3.1, f, D), (3.1, f, D), (3.1, sp + 3.1, D), (-3.1, sp + 3.1, D)); doorway(f, D - .02, 1.5, 7.2, glass=True); quadd('carpetrun', (-3, f + .02, .4), (3, f + .02, .4), (3, f + .02, D), (-3, f + .02, D))
def quadd(mat, *p): emit(mat, list(p), [(0, 1, 2, 3)])
def doorway(f, z, hw, h, glass=False):
    """Carved oak door case, as on the first floor corridors: fluted posts, entablature and a small crest."""
    for s in (-1, 1):
        box('wood', s * (hw + .3) - .3, s * (hw + .3) + .3, f, f + h + .2, z - .45, z); box('wood', s * (hw + .3) - .38, s * (hw + .3) + .38, f, f + 1.4, z - .55, z); box('wood', s * (hw + .3) - .38, s * (hw + .3) + .38, f + h - .3, f + h + .2, z - .55, z)
        for q in () if glass else (-.14, 0, .14): box('wood', s * (hw + .3) + q - .035, s * (hw + .3) + q + .035, f + 1.5, f + h - .4, z - .52, z - .44)
        front('door', min(0, s * hw), max(0, s * hw), f, f + h * .8, z - .1)
    front('window', -hw + .1, hw - .1, f + h * .83, f + h - .1, z - .12); box('wood', -hw, hw, f + h * .79, f + h * .83, z - .25, z); box('wood', -hw - .7, hw + .7, f + h + .2, f + h + .7, z - .6, z); box('wood', -hw - .9, hw + .9, f + h + .7, f + h + .95, z - .85, z)
    prism('wood', [(-hw * .8, f + h + .95), (0, f + h + 1.75), (hw * .8, f + h + .95)][::-1], z - .5, z); ball('wood', .22, 0, f + h + 1.95, z - .3, 7, 5, 1, 1.5, 1)

def portraits(f, bays, which):
    for k, w in zip(bays, which):
        with bend(RW, k * BAY), at(TR(0, f + 7.3, -.12), RX(.05)):
            box('dark', -1.45, 1.45, -1.75, 1.75, -.12, .1); frame('goldframe', -1.62, 1.62, -1.92, 1.92, -.1, .42, .2)
            u0, u1 = (w % 4) / 4, (w % 4 + 1) / 4; v1 = 1 - (w // 4) / 2; quad('portraits', (1.24, -1.54, -.14), (-1.24, -1.54, -.14), (-1.24, 1.54, -.14), (1.24, 1.54, -.14), u0, v1 - .5, u1, v1)

# ---------- above the galleries ----------
def fourth():
    f, R = 63.4, 30.4; sp = f + 9.9
    arc_wall(R, f, 83, OPEN, sp=sp, depth=.6, hw=3.0); dado(R, f, OPEN)
    for k in range(N):
        with bend(R, (k + .5) * BAY): pil(0, .85, f + 3.1, 82.8, .95, 3.0)
        if k in OPEN:
            with bend(R, k * BAY): archtrim(3.0, sp, f); box('wood', -3.75, -2.95, f, f + 3.1, -.3, 6); box('wood', 2.95, 3.75, f, f + 3.1, -.3, 6)
        with bend(R, k * BAY): drop('trim', 0, 85.2, -1.7, 1.2)
    passages(f, sp, 83, False)
    ring('trim', [(30.5, 82.78), (29.5, 82.8), (29.2, 83.0), (29.2, 84.3)]); ring('dentil', [(29.2, 84.3), (28.9, 85.3)], 70); ring('trim', [(28.9, 85.3), (28.4, 85.6), (28.2, 86.4), (28.4, 86.6), (30.7, 87.0)])
def paneldrum():
    R = 31.0; ring('wall', [(R - .3, 87), (R, 88), (R, 98.7)], smooth=True)
    for k in range(N):
        with bend(R, k * BAY): frame('trim', -3.45, 3.45, 88.6, 97.9, 0, .4, .3, .75)
        with bend(R, (k + .5) * BAY):
            for i, (o, a, b) in enumerate(((.4, 87, 88), (.22, 88, 88.9), (.32, 88.9, 89.4))): box('trim', -.85 - o, .85 + o, a, b, -.8 - o, 0)
            box('trim', -.85, .85, 89.4, 91.2, -.8, 0); shaft(0, .82, 91.2, 97, 0, .78); ionic(0, 97, 98.6, .8, 0, .78)
            box('trim', -.5, .5, 100.6, 103.4, -1.45, 0); ball('trim', .42, 0, 103.0, -1.9, 5, 3, 1, 1.2, 1); drop('trim', 0, 101.6, -1.6, 1.0)
        with bend(R, k * BAY):
            for s in (-1, 1): frame('trim', min(s * 1.0, s * 3.9), max(s * 1.0, s * 3.9), 100.95, 101.95, -1.02, .12, .12)
            archring('trim', 0, 101.45, .36, .52, -1.15, -1.0, 10, 0, 2 * pi)
    ring('trim', [(R + .1, 98.58), (R - .8, 98.6), (R - .9, 98.9), (R - 1.3, 99.5), (R - 1.3, 100.3), (R - 1.55, 100.45), (R - 1.0, 100.7), (R - 1.0, 102.2), (R - 1.35, 102.35)]); ring('dentil', [(R - 1.35, 102.35), (R - 1.35, 102.8)], 80); ring('leaf', [(R - 1.35, 102.8), (R - 2.2, 103.95)], 72, smooth=True); ring('trim', [(R - 2.2, 103.95), (R - 2.75, 104.2), (R - 2.85, 104.8), (R - 1.5, 105.2), (R - 1.4, 106.3), (R - .8, 107), (R - .6, 107.8), (R - .1, 108.2)])
COVE = [(30.9, 108.2), (30.95, 110.5), (30.9, 113), (30.75, 115), (30.35, 117), (29.75, 118.9), (28.9, 120.6), (27.7, 122.2), (26.2, 123.5), (24.6, 124.3), (23.6, 124.6)]
def on(prof, y=None, i=None):
    return next((prof[j][0] + (prof[j + 1][0] - prof[j][0]) * (y - prof[j][1]) / (prof[j + 1][1] - prof[j][1]) for j in range(len(prof) - 1) if prof[j][1] <= y <= prof[j + 1][1]), prof[-1][0])
def rib(mat, prof, a, w, d, uvrep, side_='trim'):
    """A garlanded rib following the curve of a vault. w: half width in feet; narrows with the vault."""
    n = len(prof); L = np.r_[0, np.cumsum([hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(n - 1)])] / uvrep; V = []; nrm = []
    for i in range(n):
        p, q = prof[max(0, i - 1)], prof[min(n - 1, i + 1)]; t = np.array((q[0] - p[0], q[1] - p[1])); t /= np.hypot(*t); nrm.append((-t[1], t[0]) if t[1] >= 0 else (-t[1], t[0]))
    r0 = prof[0][0]
    for i, (r, y) in enumerate(prof):
        ww = w * (.55 + .45 * r / r0)
        for x, o in ((-ww, -.05), (-ww, d), (0, d * 1.45), (ww, d), (ww, -.05)): rr, yy = r + nrm[i][0] * o, y + nrm[i][1] * o; V.append((rr * sin(a) + x * cos(a), yy, rr * cos(a) - x * sin(a)))
    F = []; UV = []; G = []
    for i in range(n - 1):
        for j in (1, 2): F.append((5 * i + j, 5 * i + j + 1, 5 * i + j + 6, 5 * i + j + 5)); u0, u1 = (j - 1) / 2, j / 2; UV.append([(u0, L[i]), (u1, L[i]), (u1, L[i + 1]), (u0, L[i + 1])])
        for j in (0, 3): G.append((5 * i + j, 5 * i + j + 1, 5 * i + j + 6, 5 * i + j + 5))
    emit(mat, V, F, uv=UV, smooth=True); emit(side_, V, G)
def onvault(prof, a, pts, mat, d=.2, w=.16, close=True):
    """A thin raised line drawn on a vault: points are (feet along the wall at that height, height)."""
    P = []
    for x, y in pts:
        r = on(prof, y); q = on(prof, y + .05); t = np.array((q - r, .05)); t /= np.hypot(*t); b = a + x / r; o = -d * .5
        P.append(((r - t[1] * d * .5) * sin(b), y + t[0] * d * .5, (r - t[1] * d * .5) * cos(b)))
    if close: P.append(P[0])
    P = [np.array(p) for p in P]; m = len(P) - 1 if close else len(P); V = []; F = []; A = []
    for i in range(m):
        p = P[i]; t = P[(i + 1) % m] - P[i - 1]; t /= np.linalg.norm(t); up = np.array((-sin(a), -.35 if d > 0 else .3, -cos(a))) * (1 if d > 0 else -1); up /= np.linalg.norm(up); s_ = np.cross(t, up); s_ /= np.linalg.norm(s_); V += [p + s_ * w - up * .12, p + up * w * 1.3, p - s_ * w - up * .12]
    for i in range(m): j = (i + 1) % m; F += [(3 * i, 3 * i + 1, 3 * j + 1, 3 * j), (3 * i + 1, 3 * i + 2, 3 * j + 2, 3 * j + 1)]
    emit(mat, V, F)
def cove():
    ring('vault', COVE, smooth=True)
    for k in range(N):
        a = (k + .5) * BAY; low = [(on(COVE, y), y) for y in np.linspace(108.4, 124.3, 13)]; rib('laurel', low, a, .52, .32, 3.4)
        with bend(31, a): box('trim', -.6, .6, 110.4, 111.1, -.75, .1); side('trim', -.55, .55, [(.1, 110.3), (-.7, 110.2), (-.95, 109.2), (-1.1, 107.8), (-1.35, 107.2), (-1.1, 106.6), (.1, 106.5)]); scroll('trim', 0, .55, 107.5, -.75, .42, 1.4)
        c = k * BAY; m = 16
        for r, t in ((3.3, .2),): onvault(COVE, c, [(r * cos(2 * pi * i / m), 117.0 + r * .98 * sin(2 * pi * i / m)) for i in range(m)], 'trim', .24, t)
        onvault(COVE, c, [(-3.5, 108.7), (3.5, 108.7), (3.45, 113.6)] + [(4.35 * cos(t), 117.0 + 4.35 * sin(t)) for t in np.linspace(-.68, -pi + .68, 9)] + [(-3.45, 113.6)], 'line', .2, .12)
def upper_gallery():
    ring('trim', [(24.6, 124.4), (24.0, 123.4), (23.0, 123.3), (22.6, 124.1), (22.5, 124.7)]); ring('leaf', [(22.5, 124.7), (22.1, 125.4)], 60); ring('trim', [(22.1, 125.4), (21.4, 125.6), (20.9, 126.1), (21.8, 126.5), (21.9, 127.1), (22.7, 127.1), (22.7, 126.4), (33, 126.4)]); rail(22.3, 127.1, 129.6)
    for k in range(N): 
        for s in (-1, 1):
            a = k * BAY + s * .083; drop('trim', 23.6 * sin(a), 123.3, 23.6 * cos(a), 1.1)
        ball('glow', .3, 23.6 * sin(k * BAY), 122.95, 23.6 * cos(k * BAY), 5, 3, 1, 1.2, 1)
    # tall windows, bull's-eyes and giant pilasters
    R = 31.0; W = BAY * R / 2
    for k in range(N):
        with bend(R, k * BAY):
            arcade('wall', -W, W, 126.4, 149.4, [(0, 2.75, 145.4)], 0, 1.9, 12); disc_wall('wall', -W, W, 149.4, 158.6, 0, 154.0, 2.75, 0, 1.9)
            front('window', -2.75, 2.75, 129.2, 141.6, 1.5, 2); archwin(0, 145.4, 2.75, 143.2, 1.5); front('window', -2.75, 2.75, 142.0, 143.0, 1.5, 2); box('trim', -2.75, 2.75, 126.4, 129.2, 1.3, 1.6); box('trim', -2.75, 2.75, 141.5, 142.05, 1.2, 1.6); box('trim', -2.75, 2.75, 142.95, 143.3, 1.1, 1.6); box('trim', -2.75, 2.75, 135.1, 135.4, 1.35, 1.6); box('trim', -.1, .1, 129.2, 143, 1.35, 1.55)
            for s in (-1, 1): box('trim', min(s * 2.45, s * 2.75), max(s * 2.45, s * 2.75), 126.4, 145.4, .9, 1.6); box('trim', min(s * 2.75, s * 3.2), max(s * 2.75, s * 3.2), 126.4, 145.4, -.18, .02)
            archring('trim', 0, 145.4, 2.75, 3.2, -.2, .02, 14); archring('trim', 0, 145.4, 3.2, 3.45, -.32, .02, 14); archring('trim', 0, 145.4, 2.45, 2.76, .9, 1.6, 14)
            wreath(0, 154.0, 2.75, 3.75, -.3, .02); archring('trim', 0, 154, 2.35, 2.78, .7, 1.4, 18, 0, 2 * pi); archring('window', 0, 154.0, .01, 2.4, 1.2, 1.22, 18, 0, 2 * pi)
        with bend(R, (k + .5) * BAY):
            box('trim', -1.75, 1.75, 126.4, 130, -2.3, 0); box('trim', -1.95, 1.95, 126.4, 127.2, -2.5, 0); box('trim', -1.95, 1.95, 129.5, 130, -2.5, 0); frame('trim', -1.2, 1.2, 127.5, 129.2, -2.3, .15, .1)
            for i, o in enumerate((.42, .3, .16)): box('trim', -1.2 - o, 1.2 + o, 130 + .4 * i, 130.42 + .4 * i, -1.6 - o, 0)
            front('leaf', -1.25, 1.25, 131.2, 131.9, -1.68, 3); box('trim', -1.22, 1.22, 131.2, 132, -1.64, 0); box('trim', -1.18, 1.18, 132, 137.2, -1.55, 0); box('trim', -1.32, 1.32, 137.2, 138.7, -1.72, 0); front('beads', -1.2, 1.2, 137.5, 138.4, -1.74, 5); shaft(0, 1.14, 138.7, 155, 0, 1.55, 8)
            corinth(1.14, 155, 158.5, 1.5)
    ring('trim', [(31.2, 158.38), (29.4, 158.4), (29.2, 158.8), (29.2, 160), (28.9, 160.2), (28.9, 162.4)]); ring('dentil', [(28.9, 162.4), (28.5, 163.1)], 80); ring('leaf', [(28.5, 163.1), (27.2, 163.9)], 70); ring('trim', [(27.2, 163.9), (25.6, 164.1), (25.0, 164.5), (24.9, 165.1), (26.2, 165.5), (26.2, 166.6)])
    for k in range(2 * N):
        a = k * BAY / 2; p = (27.7 * sin(a), 163.0, 27.7 * cos(a)); (ball('glow', .3, *p, 5, 3, 1, 1.2, 1) if k % 2 == 0 else drop('trim', *p, 1.2))
def disc_wall(mat, x0, x1, y0, y1, cx, cy, r, z0, z1, n=16):
    """A wall panel pierced by a round window."""
    B = []
    for i in range(n + 1):
        a = 2 * pi * i / n - 3 * pi / 4; c, s = cos(a), sin(a); k = min((x1 - cx) / abs(c) if abs(c) > 1e-6 else 1e9, (y1 - cy if s > 0 else cy - y0) / abs(s) if abs(s) > 1e-6 else 1e9); B.append(((cx + r * c, cy + r * s), (cx + k * c, cy + k * s)))
    for (p, q), (p2, q2) in zip(B, B[1:]): emit(mat, [(*p, z0), (*p2, z0), (*q2, z0), (*q, z0)], [(0, 1, 2, 3)]); emit(mat, [(*p, z0), (*p2, z0), (*p2, z1), (*p, z1)], [(0, 1, 2, 3)])
    for cx_, cy_ in ((x0, y0), (x1, y0), (x1, y1), (x0, y1)):     # corners between two rays
        a = atan2(cy_ - cy, cx_ - cx)
        for (p, q), (p2, q2) in zip(B, B[1:]):
            if abs(q[0] - q2[0]) > 1e-4 and abs(q[1] - q2[1]) > 1e-4 and min(abs(q[0] - cx_), abs(q2[0] - cx_)) < 1e-4 and min(abs(q[1] - cy_), abs(q2[1] - cy_)) < 1e-4: emit(mat, [(*q, z0), (*q2, z0), (cx_, cy_, z0)], [(0, 1, 2)])
def archwin(cx, sp, r, y0, z):
    n = 10; P = [(cx + r, y0)] + [(cx + r * cos(pi * i / n), sp + r * sin(pi * i / n)) for i in range(n + 1)] + [(cx - r, y0)]; emit('window', [(x, y, z) for x, y in P], [tuple(range(len(P)))], uv=[[(.5 - x / r / 2, (y - y0) / 6) for x, y in P]])
def wreath(cx, cy, r0, r1, z0, z1, n=16):
    rm = (r0 + r1) / 2; V = []; F = []; UV = []
    for i in range(n + 1):
        a = 2 * pi * i / n
        for r, z in ((r0, z1), (r0 + .12, z0 * .6), (rm, z0), (r1 - .12, z0 * .6), (r1, z1)): V.append((cx + r * cos(a), cy + r * sin(a), z))
    for i in range(n):
        for j in range(4): F.append((5 * i + j, 5 * i + j + 1, 5 * i + j + 6, 5 * i + j + 5)); UV.append([(j / 4, i / n * 7), ((j + 1) / 4, i / n * 7), ((j + 1) / 4, (i + 1) / n * 7), (j / 4, (i + 1) / n * 7)])
    emit('laurel', V, F, uv=UV, smooth=True)
def corinth(w, y0, y1, d, mat='capital', trim='trim', z=0):
    t = w * 1.42; e = d + w * .42
    for (xa, za, xb, zb, xc, zc, xd, zd, u) in ((w, z - d, -w, z - d, -t, z - e, t, z - e, 1), (-w, z - d, -w, z, -t, z, -t, z - e, .5), (w, z, w, z - d, t, z - e, t, z, .5)): quad(mat, (xa, y0, za), (xb, y0, zb), (xc, y1 - .3, zc), (xd, y1 - .3, zd), 0, 0, u, 1)
    box(trim, -t - .1, t + .1, y1 - .3, y1, z - e - .12, z); box(trim, -w - .1, w + .1, y0 - .15, y0 + .1, z - d - .1, z)
DOME = [(26.0, 180.0), (26.05, 183), (25.8, 186), (25.2, 189), (24.3, 192), (23.0, 195), (21.3, 198), (19.2, 200.6), (16.9, 202.8), (14.4, 204.7), (11.4, 206.4)]
def inner_dome():
    # little attic of scrolled pilasters and panels
    R = 26.4; ring('wall', [(R - .2, 166.6), (R, 167.2), (R, 171.8)], smooth=True)
    for k in range(N):
        with bend(R, k * BAY): frame('trim', -2.95, 2.95, 167.2, 171.4, 0, .3, .25, .6)
        with bend(R, (k + .5) * BAY):
            for o, a, b in ((.4, 165.5, 166.1), (.25, 166.1, 166.7), (.1, 166.7, 167.3)): box('trim', -.62 - o, .62 + o, a, b, -.6 - o, 0)
            box('trim', -.62, .62, 167.3, 168, -.55, 0); shaft(0, .6, 168, 170.7, 0, .55, 5); ionic(0, 170.7, 171.8, .6, 0, .55)
    ring('trim', [(26.6, 171.78), (25.8, 171.8), (25.6, 172.4), (25.6, 173)]); ring('beads', [(25.5, 173), (25.4, 173.6)], 70); ring('trim', [(25.4, 173.6), (24.9, 174.1), (24.8, 174.5), (25.7, 174.8), (25.7, 175.8), (26, 176), (26, 180)])
    ring('vault', DOME, smooth=True)
    for k in range(N):
        a = (k + .5) * BAY; rib('laurel', DOME, a, .55, .3, 3.2)
        # garlands
        with bend(26.0, k * BAY):
            W = BAY * 13; n = 8; P = [(-W + 2 * W * i / n, 180.2 - 2.5 * (1 - (2 * i / n - 1) ** 2), -.35) for i in range(n + 1)]
            for i in range(n): g = .28 + .34 * sin(pi * (i + .5) / n); ltube('laurel', P[i], P[i + 1], .28 + .34 * sin(pi * i / n), .28 + .34 * sin(pi * (i + 1) / n), i)
        with bend(26.0, (k + .5) * BAY): lathe_drop(0, 179.6, -.5)
        c = k * BAY
        for y0, y1 in ((181.9, 187.1), (190.0, 194.6), (196.9, 200.9), (203.0, 205.3)):
            m = .62; w0, w1 = [on(DOME, y) * BAY / 2 - .55 - m - .3 for y in (y0, y1)]; q = min(.65, w1 * .4)
            P = [(-w0 + q, y0), (w0 - q, y0), (w0 - q, y0 + q * .8), (w0, y0 + q * .8), (w1, y1 - q * .8), (w1 - q, y1 - q * .8), (w1 - q, y1), (-w1 + q, y1), (-w1 + q, y1 - q * .8), (-w1, y1 - q * .8), (-w0, y0 + q * .8), (-w0 + q, y0 + q * .8)]
            onvault(DOME, c, P, 'line', .2, .17)
    for y, h in ((180.6, .5), (188.6, .5), (195.7, .48), (202.0, .42)):
        p = [(on(DOME, y - h), y - h), (on(DOME, y + h), y + h)]; t = np.array((p[1][0] - p[0][0], 2 * h)); t /= np.hypot(*t); nx, ny = -t[1], t[0]
        ring('laurel2', [(p[0][0], p[0][1]), (p[0][0] + nx * .3, p[0][1] + ny * .3), (p[1][0] + nx * .3, p[1][1] + ny * .3), p[1]], 48, smooth=True)
        for k in range(N):
            a = (k + .5) * BAY; r = on(DOME, y) + nx * .5
            with at(TR(r * sin(a), y + ny * .5, r * cos(a)), RY(a), RX(-atan2(ny, -nx))): ball('trim', .72, 0, 0, 0, 6, 2, 1, 1, .5)
    ring('trim', [(11.8, 206.2), (11.2, 205.6), (10.4, 205.5), (10.2, 205.9), (9.4, 205.6), (9.3, 206.4)], seg=60); ring('leaf', [(9.3, 206.4), (9.0, 207.4)], 30, seg=60); ring('trim', [(9.0, 207.4), (8.4, 207.7), (8.0, 208.3), (8.9, 208.7), (8.9, 209.2)], seg=60); rail(8.75, 209.2, 211.7, 60)
    # the bowl above the opening, with the star. It hangs clear of the ring so that daylight reaches it.
    prof = [(12.6 * sin(t * .98) / sin(.98), 218.4 - 4.6 * (1 - cos(t * .98)) / (1 - cos(.98))) for t in np.linspace(1, 0, 7)]; prof[-1] = (.01, 218.4)
    lathe('starsky', prof, 40, uvfn=lambda f, i: (.5 + prof[i][0] / 25.4 * sin(f * 2 * pi), .5 - prof[i][0] / 25.4 * cos(f * 2 * pi))); lathe('skyglow', [(12.6, 213.8), (16, 211), (16, 207), (11.4, 206.6)], 40)
    star('stargold', 4.0, 1.7, 217.1, .45)
def ltube(mat, p, q, r0, r1, i, seg=5):
    p, q = np.array(p), np.array(q); d = q - p; d /= np.linalg.norm(d); u = np.array((0, 0, 1.0)); v = np.cross(d, u); V = []; F = []; UV = []
    for c, r in ((p, r0), (q, r1)):
        for j in range(seg + 1): a = 2 * pi * j / seg; V.append(c + r * (v * cos(a) + u * sin(a)))
    for j in range(seg): F.append((j, j + 1, seg + 2 + j, seg + 1 + j)); UV.append([(j / seg, i / 5), ((j + 1) / seg, i / 5), ((j + 1) / seg, (i + 1) / 5), (j / seg, (i + 1) / 5)])
    emit(mat, V, F, uv=UV, smooth=True)
def lathe_drop(x, y, z):
    with at(TR(x, y, z)): lathe('trim', [(.02, -2.6), (.42, -1.6), (.3, -1.3), (.55, -.9), (.4, 0)], 5)
def star(mat, R, r, y, h):
    """A five-pointed star with folded points, lying flat and facing down; one point toward the north."""
    P = [((R if i % 2 == 0 else r) * sin(pi * i / 5 + pi), y, (R if i % 2 == 0 else r) * cos(pi * i / 5 + pi)) for i in range(10)]
    for i in range(10): emit(mat, [P[i], P[(i + 1) % 10], (0, y - h, 0)], [(0, 1, 2)]); emit(mat, [P[i], P[(i + 1) % 10], (0, y + .1, 0)], [(0, 1, 2)])

# ---------- ground floor: passages, corridor stubs and the south foyer ----------
C0, C1, CH = 36.4, 56.8, 20.3; FOY, COR = 20.0, 10.6
def column(x, z, y1, r=.95):
    """Iron column of the foyer and corridors: octagonal pedestal, plain and fluted shaft, leafy capital."""
    with at(TR(x, 0, z)):
        lathe('trim', [(r * 1.75, 0), (r * 1.75, .8), (r * 1.5, .95), (r * 1.5, 3.4), (r * 1.7, 3.6), (r * 1.7, 4.0), (r * 1.25, 4.3), (r * 1.3, 4.6), (r * 1.1, 4.8)], 8, smooth=False); lathe('trim', [(r, 4.8), (r, 7), (r * 1.12, 7.05), (r * 1.12, 7.6), (r * .97, 7.7)], 16)
        n = 16; V = []; F = []
        for y, k in ((7.7, .97), (y1 - 2.4, .86)):
            for i in range(2 * n): a = pi * i / n; q = r * k * (1 if i % 2 else .9); V.append((q * sin(a), y, q * cos(a)))
        emit('trim', V, [(i, (i + 1) % (2 * n), 2 * n + (i + 1) % (2 * n), 2 * n + i) for i in range(2 * n)])
        lathe('capital', [(r * .86, y1 - 2.4), (r * 1.0, y1 - 1.3), (r * 1.55, y1 - .35)], 16, uvfn=lambda f, i: (f * 4, (0, .5, 1)[i])); cbox('trim', 0, y1 - .17, 0, r * 3.1, .34, r * 3.1)
def wallrun(x0, z0, x1, z1, doors=(), h=CH):
    """A corridor wall between two points, facing left of the way it runs: oak dado, plaster, cornice, and door cases at the distances listed."""
    L = hypot(x1 - x0, z1 - z0); a = atan2(-(z1 - z0), x1 - x0)
    with at(TR(x0, 0, z0), RY(a)):                          # local x along the wall, the room on the -z side
        quadd('wall', (0, 0, 0), (L, 0, 0), (L, h, 0), (0, h, 0))
        xs = [0] + [v for c, hw in doors for v in (c - hw - .7, c + hw + .7)] + [L]
        for i in range(0, len(xs), 2):
            p, q = xs[i], xs[i + 1]
            if q - p < .2: continue
            box('wood', p, q, 0, 3.1, -.2, .02); box('wood', p, q, 0, .55, -.36, 0); box('wood', p, q, 2.88, 3.1, -.42, 0); n = max(1, round((q - p) / 3.6)); w = (q - p) / n
            for j in range(n): frame('wood', p + j * w + .35, p + (j + 1) * w - .35, .85, 2.3, -.2, .12, .1)
        for c, hw in doors:
            with at(TR(c, 0, 0)): doorway(0, 0, hw, 10.5)
        n = max(2, round(L / 7)); 
        with group('Roof_in' if h > 19.9 else GRP[-1]):
            box('trim', 0, L, h - 2.6, h - 2.2, -.35, 0); box('trim', 0, L, h - .9, h - .5, -.8, 0); box('trim', 0, L, h - .5, h, -1.2, 0); front('leaf', 0, L, h - 2.2, h - 1.3, -.2, max(1, round(L / 2.6))); front('dentil', 0, L, h - 1.3, h - .9, -.45, max(1, round(L / 3)))
def flatfloor(x0, x1, z0, z1, mat='floor', y=0):
    U = lambda x, z: (.5 + x / 116.0, .5 - z / 116.0)
    emit(mat, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(3, 2, 1, 0)], uv=[[U(x0, z1), U(x1, z1), U(x1, z0), U(x0, z0)]])
def ceilpanels(x0, x1, z0, z1, nx, nz):
    quadd('soffit', (x0, CH, z0), (x1, CH, z0), (x1, CH, z1), (x0, CH, z1)); w, d = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx + 1): c = x0 + i * w; box('trim', c - .7, c + .7, CH - 1.1, CH - .01, z0, z1)
    for j in range(nz + 1): c = z0 + j * d; box('trim', x0, x1, CH - 1.08, CH - .02, c - .7, c + .7)
    for i in range(nx):
        for j in range(nz):
            with at(TR(x0 + (i + .5) * w, CH, z0 + (j + .5) * d), RX(-pi / 2)): frame('trim', -w / 2 + 1.1, w / 2 - 1.1, -d / 2 + 1.1, d / 2 - 1.1, 0, .3, .25)
def lantern(x, z, y=12.5):
    tube('dark', (x, CH, z), (x, y + 1.9, z), .05, .05, 5); tube('goldframe', (x, y + 1.5, z), (x, y + 1.95, z), .5, .15, 8); tube('glow', (x, y, z), (x, y + 1.5, z), .42, .42, 8); tube('goldframe', (x, y - .25, z), (x, y, z), .2, .5, 8)
def ground():
    # floor: one disc of the drawing for the seal, the rest of the drawing for everything else
    U = lambda x, z: (.5 + x / 116.0, .5 - z / 116.0); n = 80; RS = 16.02; V = []; F = []; UV = []
    for i in range(n + 1):
        a = 2 * pi * i / n; V += [(RS * sin(a), 0, RS * cos(a)), (29.8 * sin(a), 0, 29.8 * cos(a))]
    for i in range(n): f = (2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2); F.append(f); UV.append([U(V[k][0], V[k][2]) for k in f])
    emit('floor', V, F, uv=UV); P = [(RS * sin(2 * pi * i / n), 0, RS * cos(2 * pi * i / n)) for i in range(n)]; emit('sealfloor', P, [tuple(range(n))], uv=[[(.5 + p[0] / 32.2, .5 - p[2] / 32.2) for p in P]])
    for k in OPEN:
        a = k * BAY; r0, r1 = 29.5, 37.6; w0, w1 = 3.3, 3.75; P = [(r0, -w0), (r1, -w1), (r1, w1), (r0, w0)]; P = [(r * sin(a) + x * cos(a), .004, r * cos(a) - x * sin(a)) for r, x in P]; emit('floor', P, [(0, 1, 2, 3)], uv=[[U(p[0], p[2]) for p in P]])
    flatfloor(-FOY, FOY, 36.6, C1 + 1.6)
    # south foyer
    three = [(0, 3.75, 11.7)]
    with group('Room'):
        for s in (-1, 1): box('wall', min(s * 3.4, s * FOY), max(s * 3.4, s * FOY), 14.9, CH, 37.0, 37.3)
        foyer_screen()
        wallrun(FOY, C1, FOY, 37.2, [(12, 2.2)]); wallrun(-FOY, 37.2, -FOY, C1, [(C1 - 37.2 - 12, 2.2)])
        for x in (-7.4, 7.4): column(x, 46.2, CH - 1.0)
        # the front doors: the middle pair stands open to the hallway
        with at(TR(0, 0, C1)):
            arcs = []; box('wall', -FOY, -5.2, 0, CH, 0, 1.15); box('wall', 5.2, FOY, 0, CH, 0, 1.15); box('wall', -5.2, 5.2, 12.5, CH, 0, 1.15)
            for s in (-1, 1): box('wood', s * 5.55 - .35, s * 5.55 + .35, 0, 12.6, -.45, 1.7); box('wood', min(s * 5.95, s * FOY), max(s * 5.95, s * FOY), 0, 3.1, -.2, .1); box('wood', min(s * 5.95, s * FOY), max(s * 5.95, s * FOY), 2.88, 3.1, -.42, 0); [frame('wood', s * c - 1.9, s * c + 1.9, .85, 2.3, -.2, .12, .1) for c in (8.6, 16.8)]
            for s in (-1, 1): 
                with at(TR(s * 14, 0, 0)): 
                    pass
            box('wood', -5.9, 5.9, 12.5, 13.1, -.6, 1.7); box('wood', -6.2, 6.2, 13.1, 13.45, -.9, 1.8); front('window', -5.2, 5.2, 13.7, 17.2, -.05, 4); frame('wood', -5.5, 5.5, 13.5, 17.5, -.02, .35, .2)
    with group('Roof_in'): ceilpanels(-FOY, FOY, 37.0, C1, 3, 2); [lantern(x, z) for x in (-13.3, 13.3) for z in (42, 52)]
    # statues of Austin and Houston stand either side of the way in to the rotunda
    for s in (-1, 1):
        with at(TR(s * 7.4, 0, 39.6)):
            box('trim', -1.5, 1.5, 0, .5, -1.4, 1.4); box('trim', -1.25, 1.25, .5, 2.3, -1.15, 1.15); box('trim', -1.4, 1.4, 2.3, 2.55, -1.3, 1.3)
            with at(TR(0, 2.55, 0)): figure('statue', 6.3, 1 if s > 0 else 2)
    # corridor stubs to east, north and west, closed for now by glazed oak doors
    for q in (1, 2, 3):
        with at(RY(q * pi / 2)):
            wallrun(COR, C1, COR, 37.0, [(10.5, 2.0)]); wallrun(-COR, 37.0, -COR, C1, [(9.3, 2.0)])
            for s in (-1, 1): box('wall', min(s * 3.3, s * COR), max(s * 3.3, s * COR), 0, CH, 36.7, 37.0)
            arch_face(0, 36.99); box('wood', -COR, -4.1, 0, 3.1, 37.0, 37.2); box('wood', 4.1, COR, 0, 3.1, 37.0, 37.2)
            with at(TR(0, 0, C1)):
                box('wall', -COR, COR, 0, CH, 0, 1.15); doorway(0, 0, 3.0, 11.5)
                for s in (-1, 1): box('wood', min(s * 3.7, s * COR), max(s * 3.7, s * COR), 0, 3.1, -.2, 0); frame('wood', s * 7.1 - 2.6, s * 7.1 + 2.6, .85, 2.3, -.2, .12, .1)
            for s in (-1, 1): column(s * 7.7, 50.5, CH - 1.0, .8)
            with group('Roof_in'): ceilpanels(-COR, COR, 37.0, C1, 1, 2); lantern(0, 47)
        a = q * pi / 2; P = [(-COR, 36.6), (-COR, C1 + .1), (COR, C1 + .1), (COR, 36.6)]; P = [(x * cos(a) + z * sin(a), 0, -x * sin(a) + z * cos(a)) for x, z in P]; emit('floor', P, [(0, 1, 2, 3)], uv=[[U(p[0], p[2]) for p in P]])
    # the thick walls, cut level where the roof lifts off
    y = CH - .02
    for k in range(N):
        for s in range(6):
            a0, a1 = [(k - .5 + (s + t) / 6) * BAY for t in (0, 1)]; K = [37.1 / max(abs(sin(a)), abs(cos(a))) for a in (a0, a1)]
            emit('cut', [(29.7 * sin(a0), y, 29.7 * cos(a0)), (K[0] * sin(a0), y, K[0] * cos(a0)), (K[1] * sin(a1), y, K[1] * cos(a1)), (29.7 * sin(a1), y, 29.7 * cos(a1))], [(0, 1, 2, 3)])
    for x0, x1, z0, z1 in ((-58.4, -COR, -58.4, -37), (COR, 58.4, -58.4, -37), (-58.4, -37, -37, -COR), (37, 58.4, -37, -COR), (-58.4, -37, COR, 37), (37, 58.4, COR, 37), (-58.4, -FOY, 37, 58.4), (FOY, 58.4, 37, 58.4)): quadd('cut', (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))
def arch_face(x, z):
    """The corridor side of an archway."""
    with at(TR(x, 0, z), RY(pi)):
        for s in (-1, 1): box('wall', min(s * 2.95, s * 3.7), max(s * 2.95, s * 3.7), 0, 11.7, 0, .7)
        archring('wall', 0, 11.7, 2.95, 3.35, 0, .7, 12); W = 3.3; n = 12
        for i in range(n):
            xa, xb = -W * cos(pi * i / n), -W * cos(pi * (i + 1) / n); ya, yb = 11.7 + W * sin(pi * i / n), 11.7 + W * sin(pi * (i + 1) / n); quadd('wall', (xa, ya, 0), (xb, yb, 0), (xb, CH, 0), (xa, CH, 0))
        archtrim_flat(W, 11.7)
def archtrim_flat(hw, sp):
    archring('trim', 0, sp, hw - .1, hw + .5, -.25, .02, 14); archring('trim', 0, sp, hw + .5, hw + .8, -.4, .02, 14); box('trim', -.42, .42, sp + hw - .15, sp + hw + 1.2, -.7, 0)
    for s in (-1, 1): box('trim', s * (hw + .33) - .43, s * (hw + .33) + .43, 3.1, sp, -.25, 0); box('trim', s * (hw + .33) - .6, s * (hw + .33) + .6, sp - 1.6, sp - .3, -.45, 0); box('wood', s * (hw + .33) - .55, s * (hw + .33) + .55, 0, 3.1, -.4, 0)
def foyer_screen():
    """Three arches between the foyer and the rotunda."""
    xs = (-12.1, 0, 12.1)
    for x in xs: arch_face(x, 37.0)
    for a, b in ((-FOY, -15.4), (-8.8, -3.3), (3.3, 8.8), (15.4, FOY)): box('wall', a, b, 0, CH, 36.72, 37.0); box('wood', a + (.9 if a > -FOY else 0), b - (.9 if b < FOY else 0), 0, 3.1, 37.0, 37.2)
    # the outer two passages run out at an angle: cheeks that join the round wall to the screen
    for s in (-1, 1):
        a = s * BAY
        for side_x in (-1, 1):
            p = (RW + .5) * sin(a) + side_x * 3.0 * cos(a), (RW + .5) * cos(a) - side_x * 3.0 * sin(a); q = (s * 12.1 + side_x * 3.3, 36.8); quadd('wall', (p[0], 0, p[1]), (q[0], 0, q[1]), (q[0], CH, q[1]), (p[0], CH, p[1]))

# ---------- desks ----------
DESKS = []             # the desks are in blender/furniture, placed by org.js
def desk(a, r):
    """A walnut desk; the person sits on the outer side, facing the middle of the rotunda."""
    m = 1 / FT
    with at(RY(a), TR(0, 0, r), SC(m, m, m)):
        cbox('wood', 0, .76, 0, 1.9, .06, .9); cbox('leather', 0, .795, 0, 1.5, .012, .66); cbox('goldframe', 0, .73, 0, 1.93, .02, .93)
        for u in (-.7, .7): cbox('wood', u, .4, 0, .44, .68, .8); [cbox('goldframe', u, y, .41, .12, .02, .02) for y in (.25, .45, .62)]
        cbox('wood', 0, .5, -.34, 1.0, .48, .05); frame('wood', -.9, .9, .15, .68, -.4, .05, .03)
        cbox('dark', -.35, .96, -.12, .52, .32, .03); quad('desktop', (-.59, .82, -.1), (-.11, .82, -.1), (-.11, 1.1, -.1), (-.59, 1.1, -.1)); cbox('dark', -.35, .81, -.12, .16, .04, .14)
        with at(TR(.6, .79, -.1), SC(1.25, 1.25, 1.25)): lamp(0)
        with at(TR(0, .0, .85), RY(pi)): chair()

# ---------- outside, in Sunset Red granite ----------
def windows_face(L, floors, z, south=False):
    """Paired sash windows with granite piers between, on one side of the block."""
    xs = (-46, -34.5, -23, -11.5, 0, 11.5, 23, 34.5, 46) if not south else (-40, 40)
    for f, h in floors:
        for x in xs:
            for s in (-1, 1): quadd('paneout', (x + s * 3.3 - 2.3 if s > 0 else x - 5.6 + 0, f, z + .05), (x + 5.6 if s > 0 else x - 1.0, f, z + .05), (x + 5.6 if s > 0 else x - 1.0, f + h, z + .05), (x + 1.0 if s > 0 else x - 5.6, f + h, z + .05))
            box('granite2', x - 6.1, x + 6.1, f - .9, f, z, z + .7); box('granite2', x - 6.1, x + 6.1, f + h, f + h + 1, z, z + .5); box('granite2', x - .5, x + .5, f, f + h, z, z + .35)
B = 58.4
def block():
    O = B
    fl = [(4.5, 11.5), (27, 12.5), (45, 12)]; 
    for q in range(4):
        with at(RY(q * pi / 2)):
            south = q == 0; e = .02 * (q % 2)
            if south:
                for s in (-1, 1): box('granite', min(s * 5.6, s * O), max(s * 5.6, s * O), 0, CH - .05, O - .4, O)
                box('granite', -5.6, 5.6, 13, CH - .05, O - .4, O)
                for s in (-1, 1): box('granite2', s * 7 - 1.1, s * 7 + 1.1, 0, 16.5, O, O + 1.6); box('granite2', s * 7 - 1.4, s * 7 + 1.4, 0, 3.5, O, O + 2.0); box('granite2', s * 7 - 1.4, s * 7 + 1.4, 15.3, 16.6, O, O + 2.0)
                box('granite2', -9, 9, 16.6, 18.8, O, O + 2.6)
            else: box('granite', -O + e, O - e, 0, CH - .05, O - .4, O - e)
            windows_face(O, fl[:1], O, south)
            for x in ((-55, -27.5, 27.5, 55) if south else (-55, -40.2, -28.7, -17.2, -5.7, 5.7, 17.2, 28.7, 40.2, 55)):
                for i in range(6): w = 2.4 if abs(x) > 50 else 1.0; box('granite2' if i % 2 else 'granite', x - w, x + w, i * 3.3, i * 3.3 + 3.1, O, O + (.8 if abs(x) > 50 else .5))
    with group('Roof_out'):
        for q in range(4):
            with at(RY(q * pi / 2)):
                south = q == 0; e = .02 * (q % 2)
                if south:
                    arcade('granite', -O, O, CH - .05, 84, [(0, 20.5, 43)], O - 3, O, 20); archring('granite2', 0, 43, 20.5, 23.5, O - .1, O + .8, 20); archring('granite2', 0, 43, 23.6, 24.6, O - .1, O + 1.3, 20)
                    box('granite', -21, 21, CH, 66, O - 6, O - 5); box('granite2', -20.5, 20.5, CH + .02, CH + .7, O - 5, O + .1); [quadd('paneout', (x - 2, y, O - 4.95), (x + 2, y, O - 4.95), (x + 2, y + h, O - 4.95), (x - 2, y + h, O - 4.95)) for x in (-16.5, -11, -2.8, 2.8, 11, 16.5) for y, h in ((25.5, 13), (44.5, 12))]; box('granite2', -20.5, 20.5, 40.5, 42.5, O - 5, O - 4); [box('granite2', x - .9, x + .9, 23, 62, O - 5, O - 4.2) for x in (-7, 7)]
                    # gable with its six round shields
                    box('granite', -32, 32, 84, 105, O - 10, O + .4); box('granite2', -34, 34, 104.6, 107, O - 10.4, O + 2.6); prism('granite', [(-32, 107), (0, 118), (32, 107)][::-1], O - 10, O + .4)
                    for s in (-1, 1): L_ = hypot(34, 12); 
                    for s in (-1, 1): emit('granite2', [(s * 34, 107, O + 2.6), (0, 119, O + 2.6), (0, 117.4, O + 2.6), (s * 30, 107, O + 2.6), (s * 34, 107, O - 10.4), (0, 119, O - 10.4)], [(0, 1, 2, 3), (0, 1, 5, 4)]); emit('granite2', [(s * 30, 107, O + 2.6), (0, 117.4, O + 2.6), (0, 117.4, O), (s * 30, 107, O)], [(0, 1, 2, 3)])
                    archring('granite2', 0, 111.2, 2.3, 3.1, O + .3, O + .9, 16, 0, 2 * pi); archring('paneout', 0, 111.2, .01, 2.3, O + .3, O + .5, 16, 0, 2 * pi)
                    for i in range(6): x = -17.5 + 7 * i; frame('granite2', x - 3.2, x + 3.2, 92.5, 99, O + .41, .4, -.4); archring('granite2', x, 95.8, 1.9, 2.3, O + .4, O + .7, 14, 0, 2 * pi); archring('metal', x, 95.8, .01, 1.9, O + .4, O + .5, 14, 0, 2 * pi)
                else: box('granite', -O + e, O - e, CH - .05, 84, O - 3, O - e)
                windows_face(O, fl[1:] + [(67.5, 10.5)], O, south)
                for y0, y1, d in ((CH, 22.6, 1.9), (22.6, 23.3, 1.2), (62, 63.5, 1.4), (63.5, 65.2, 2.4), (81, 82.6, 1.8), (82.6, 84.3, 3.0)):
                    for a_, b_ in (((-O - d, -21), (21, O + d)) if south and y0 < 65 else ((-O - d, O + d),)): box('granite2', a_ + e, b_ - e, y0, y1, O - .1, O + d - e)
                if not south: box('granite', -O + e, O - e, 84.3, 91, O - 2, O - e); box('granite2', -O - .5, O + .5, 91, 92, O - 2.2, O + .5 - e)
                else: [box('granite', min(s * 32, s * O), max(s * 32, s * O), 84.3, 91, O - 2, O) or box('granite2', min(s * 32, s * (O + .5)), max(s * 32, s * (O + .5)), 91, 92, O - 2.2, O + .5) for s in (-1, 1)]
                for x in ((-55.5, -49, -30.5, -25.6, 25.6, 30.5, 49, 55.5) if south else (-55.5, -40.2, -28.7, -17.2, -5.7, 5.7, 17.2, 28.7, 40.2, 55.5)):
                    w = 1.45; box('granite2', x - w - .3, x + w + .3, 23.3, 30, O, O + 1.25); box('granite2', x - w, x + w, 30, 58.5, O, O + .95); box('granite2', x - w - .3, x + w + .3, 58.5, 62, O, O + 1.3); box('granite2', x - w, x + w, 65.2, 81, O, O + .7)
                quadd('copper', (-O, 91.6, O - 1), (O, 91.6, O - 1), (40, 99, 40), (-40, 99, 40))
        dome_outside()
def dome_outside():
    M = 'granite'; ring(M, [(52, 94), (52, 99), (50.2, 99.4), (49.6, 103), (48.7, 104), (48.2, 106.5), (47.6, 107), (47.0, 121)], seg=60); ring('metal', [(47, 121), (47.6, 121.3), (49.2, 122.6), (49.4, 123.6), (46.8, 124.6), (46.2, 126.5), (46.6, 126.8), (46.6, 127.3)], seg=60); ring('metal', [(46.6, 126.5), (33, 126.5)], seg=60)
    for k in range(N):
        with bend(47.0, k * BAY): box('metal', -2.6, 2.6, 107.5, 119.5, -.2, 1.0); 
        with bend(48.1, k * BAY): 
            if k % 2 == 0: box('paneout', -1.6, 1.6, 109, 116, -.3, .1); frame2('metal', -1.6, 1.6, 109, 116, .12)
        with bend(47.6, (k + .5) * BAY): box('granite2', -2.6, 2.6, 107, 121, -.5, 1.2); box('metal', -2.9, 2.9, 119, 121, -.5, 1.7)
        # the ring of iron columns
        with bend(44.8, (k + .5) * BAY):
            box('metal', -2, 2, 126.6, 130.6, -2, 2); box('metal', -2.2, 2.2, 129.9, 130.6, -2.2, 2.2)
            for i, (r, y) in enumerate(((1.95, 130.6), (1.75, 131.3))): cbox('metal', 0, y + .3, 0, 2 * r, .7, 2 * r)
        a = (k + .5) * BAY
        with at(TR(44.8 * sin(a), 0, 44.8 * cos(a))): lathe('metal', [(1.45, 131.9), (1.45, 137.4), (1.65, 138.2), (1.35, 138.9), (1.2, 155)], 8); lathe('capitalx', [(1.2, 155), (1.4, 156.6), (2.1, 158)], 8, uvfn=lambda f, i: (f * 3, (0, .5, 1)[i])); cbox('metal', 0, 158.2, 0, 4.2, .4, 4.2)
        with bend(36.4, (k + .5) * BAY): box('metal', -1.6, 1.6, 126.6, 158.4, -.4, 1.5)
        with bend(36.4, k * BAY):
            box('paneout', -2.4, 2.4, 128.5, 145.4, -.1, .15); archring('paneout', 0, 145.4, .01, 2.4, -.1, .15, 10); archring('metal', 0, 145.4, 2.4, 3.3, -.1, .8, 12); archring('paneout', 0, 154, .01, 2.4, -.1, .15, 14, 0, 2 * pi); archring('metal', 0, 154, 2.4, 3.5, -.1, .6, 16, 0, 2 * pi)
            for s in (-1, 1): box('metal', s * 2.85 - .45, s * 2.85 + .45, 126.6, 145.4, -.1, .7)
        with bend(45, k * BAY): xbal(-5.0, 5.0, 127.3, 130.4)
        with bend(45.6, k * BAY): xbal(-5.2, 5.2, 166, 169.4)
        with bend(45.6, (k + .5) * BAY): box('metal', -1.9, 1.9, 164.7, 169.9, -.9, .9)
        # the arcaded storey above
        with bend(37, k * BAY): box('paneout', -2.3, 2.3, 175, 184.6, -.1, .15); archring('paneout', 0, 184.6, .01, 2.3, -.1, .15, 10); archring('metal', 0, 184.6, 2.3, 3.1, -.1, .7, 12); archring('metal', 0, 184.6, 3.4, 4.1, -.1, .9, 12); box('metal', -.4, .4, 187.2, 188.9, 0, 1.2); [box('metal', s * 2.7 - .4, s * 2.7 + .4, 174, 184.6, -.1, .6) for s in (-1, 1)]; box('metal', -3.4, 3.4, 173.4, 174.6, -.1, .8)
        with bend(37, (k + .5) * BAY): box('metal', -1.05, 1.05, 170, 186, -.1, 1.4); corinth_out(1.05, 186, 189.4, 1.4); box('metal', -1.2, 1.2, 189.4, 192, 0, 2.2)
        with bend(33.6, (k + .5) * BAY): side('metal', -.75, .75, [(-.5, 193.2), (5.2, 193.2), (5.6, 194.4), (4.8, 195.9), (3.2, 196.4), (2.2, 198.4), (2.4, 200.6), (-.5, 200.6)]); scroll('metal', 0, .75, 194.6, 4.2, .85, 1.5); [emit('metal', [(-.9, 201, .6), (.9, 201, .6), (1.2, 203.2, 1.6), (-1.2, 203.2, 1.6)], [(0, 1, 2, 3)])]
        with bend(33.6, k * BAY): frame2('metal', -3.4, 3.4, 195, 199, -.05)
    ring('metal', [(36.4, 126.5), (36.4, 158.5)], seg=60); ring('metal', [(36.6, 158.4), (43.4, 158.4), (43.2, 160), (43.2, 158.4), (46.3, 158.4), (46.3, 160), (46.9, 160.3), (46.9, 162.6), (47.6, 163), (49.2, 164.2), (49.3, 164.8), (46.2, 165.2), (46.2, 166.0), (44.6, 166), (44.6, 165.2), (37, 165.2), (37, 189.4), (37.8, 189.6), (37.8, 191), (40.6, 192.2), (40.6, 193), (33.6, 193.4), (33.6, 200.2), (35, 200.6), (35.2, 201.6), (32.8, 202.2), (32.6, 204.2), (31.9, 204.6), (31.9, 207)], seg=40)
    D = [(31.9, 207), (31.6, 210), (30.9, 214), (29.8, 218), (28.2, 222), (25.9, 226), (22.7, 229.8), (18.6, 233), (14.5, 235.2), (12.4, 236.1)]; ring('domered', D, seg=60, smooth=True)
    for k in range(N):
        a = (k + .5) * BAY; P = [((r + .1) * sin(a), y, (r + .1) * cos(a)) for r, y in D]
        for i, (p, q) in enumerate(zip(P, P[1:])): tube('metal', p, q, .6 - .025 * i, .58 - .025 * i, 4)
        c = k * BAY; m = [(-1.6, 213), (1.6, 213), (1.9, 214), (1.9, 220), (1.4, 221), (-1.4, 221), (-1.9, 220), (-1.9, 214)]; onvault(D, c, m, 'metal', -.5, .28)
        for s in range(2): r = on(D, 222 + .3 * s); ball('metal', .7 - .15 * s, (r + .1) * sin(c), 221.6 + .75 * s, (r + .1) * cos(c), 4, 3)
        for u, y, s in ((0, 208.8, .95), (2.4, 208.4, .6), (-2.4, 208.4, .6)): b = c + u / 32; r = on(D, y) + .15; ball('metal', s, r * sin(b), y, r * cos(b), 4, 3)
    ring('metal', [(12.4, 236.1), (12.6, 236.6), (12.6, 237.4), (8.6, 237.4), (8.6, 246), (9.4, 246.4), (9.4, 247.2), (6.3, 247.3), (6.3, 263), (8.6, 263.4), (9.4, 264.6), (9.4, 265.2), (5.9, 266), (5.9, 270.4), (7.0, 271), (7.0, 271.6), (5.7, 272), (5.7, 273.6), (5.3, 276), (4.3, 278.4), (3.0, 280), (2.3, 281.4), (2.2, 283.4), (2.9, 284), (2.9, 284.7), (.01, 284.8)], seg=32); rail(12.2, 237.4, 241.4, 28, 'metal')
    for k in range(8):
        with bend(6.3, k * pi / 4): box('paneout', -1.0, 1.0, 249.5, 257.5, -.1, .12); archring('paneout', 0, 257.5, .01, 1.0, -.1, .12, 8); archring('metal', 0, 257.5, 1.0, 1.4, -.1, .35, 8)
        with bend(5.9, k * pi / 4): archring('paneout', 0, 268.2, .01, .9, -.05, .1, 10, 0, 2 * pi); archring('metal', 0, 268.2, .9, 1.25, -.05, .25, 10, 0, 2 * pi)
        for s in (-1, 1):
            a = (k + .5) * pi / 4 + s * .085; p = (7.8 * sin(a), 7.8 * cos(a)); tube('metal', (p[0], 247.2, p[1]), (p[0], 250.3, p[1]), .72, .62, 8); tube('metal', (p[0], 250.3, p[1]), (p[0], 261, p[1]), .5, .42, 8); tube('metal', (p[0], 261, p[1]), (p[0], 263.4, p[1]), .45, .8, 8)
        a = (k + .5) * pi / 4; tube('metal', (8.4 * sin(a), 265, 8.4 * cos(a)), (8.4 * sin(a), 266.5, 8.4 * cos(a)), .35, .55, 7); ball('metal', .55, 8.4 * sin(a), 267.2, 8.4 * cos(a), 7, 5, 1, 1.4, 1)
    # the Goddess of Liberty with her star and sword
    with at(TR(0, 284.8, 0)):
        figure('goddess', 12.4, 1); tube('goddess', (1.4, 9.4, 0), (3.2, 11.4, .3), .62, .45, 7); tube('goddess', (3.2, 11.4, .3), (3.5, 14.6, .5), .42, .3, 7); tube('goddess', (-1.6, 9.3, 0), (-2.7, 6.6, .5), .55, .4, 7); tube('stargold', (-2.7, 7.4, .6), (-2.0, 1.2, .9), .16, .07, 5)
        with at(TR(3.55, 15.6, .5), RX(pi / 2)): star('stargold', 1.35, .56, 0, .25)
def frame2(mat, x0, x1, y0, y1, z, w=.4):
    for a, b, c, d in ((x0 - w, x1 + w, y0 - w, y0), (x0 - w, x1 + w, y1, y1 + w), (x0 - w, x0, y0, y1), (x1, x1 + w, y0, y1)): box(mat, a, b, c, d, z, z + .3)
def corinth_out(w, y0, y1, d): 
    with at(RY(pi)): corinth(w, y0, y1, d, 'capitalx', 'metal')
def xbal(x0, x1, y0, y1):
    n = 4
    for i in range(n): x = x0 + (i + .5) * (x1 - x0) / n; tube('metal', (x, y0, 0), (x, y1 - .4, 0), .36, .24, 4)
    m = (x0 + x1) / 2
    for a, b in ((x0, m), (m, x1)): box('metal', a, b, y1 - .4, y1, -.4, .4); box('metal', a, b, y0 - .3, y0 + .1, -.4, .4)

CUR[0] = SC(FT, FT, FT)
with group('Inside'): pass
with group('Room'): ground(); [desk(*d) for d in DESKS]
storey1 = [2, 3, 4, 6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18]
with group('Room'):
    f, c = 0.0, 20.3; arc_wall(RW, 0, c, OPEN, sp=11.7, depth=.6); dado(RW, 0, OPEN); passages(0, 11.7, c, True)
    for k in range(N):
        with bend(RW, (k + .5) * BAY): pil(0, .74, 3.1, c - 2.75, .85)
        if k in OPEN:
            with bend(RW, k * BAY): archtrim(3.0, 11.7, 0); box('wood', -3.75, -2.95, 0, 3.1, -.3, 6.4); box('wood', 2.95, 3.75, 0, 3.1, -.3, 6.4)
    portraits(0, storey1, [i % 8 for i in range(14)])
with group('Roof_in'):
    entabl(RW, 17.55); soffit(20.3); gallery_ring(20.3, 22.3)
    for k in range(N):
        with bend(RW, (k + .5) * BAY): console(20.28)
    def shelf(f, c): ring('gfloor', [(RO + .6, f), (RW + .3, f)], seg=60)
    storey(22.3, 41.6, 43.4); shelf(22.3, 41.6); portraits(22.3, storey1, [(i + 3) % 8 for i in range(14)])
    storey(43.4, 61.3, 63.4); shelf(43.4, 61.3); portraits(43.4, storey1, [(i + 5) % 8 for i in range(14)])
    ring('gfloor', [(RO + .6, 63.4), (30.5, 63.4)], seg=60)
    fourth(); paneldrum(); cove(); upper_gallery(); inner_dome()
OUTSIDE[0] = True; block()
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
CREAM = (.84, .755, .52); PL = dict(rough=.62)
MATS = dict(wall=material('Buttercream plaster', color=(.80, .70, .46), rough=.7), trim=material('Cream painted plaster', color=(.86, .79, .60), rough=.5), soffit=material('Ceiling plaster', color=(.76, .64, .41), rough=.7), vault=material('Dome plaster', color=(.83, .73, .50), rough=.7),
    line=material('Panel mouldings', color=(.42, .25, .10), rough=.6), leaf=T('Scrolled leaf frieze', 'leaf', **PL), leaftrim=T('Leaf moulding', 'leaftrim', **PL), egg=T('Egg and dart', 'egg', **PL), dentil=T('Dentils', 'dentil', **PL), beads=T('Beads', 'beads', **PL), laurel=T('Bound laurel', 'laurel', **PL), flute=T('Flutes', 'flute', **PL), capital=T('Leafy capital', 'capital', **PL),
    wood=T('Oak', 'wood', rough=.42), door=T('Oak door', 'door', rough=.4), dark=material('Bronze green', color=(.045, .10, .085), rough=.4, metal=.3), goldframe=material('Gilt frame', color=(.50, .32, .10), rough=.4, metal=.75), portraits=T('Portraits', 'portraits', rough=.45), statue=material('White marble', color=(.84, .80, .72), rough=.4),
    floor=T('Terrazzo', 'floor', rough=.2), sealfloor=T('Terrazzo seals', 'seal', rough=.2), gfloor=material('Gallery terrazzo', color=(.62, .50, .33), rough=.3), carpetrun=None, cut=material('Cut masonry', color=(.42, .36, .29), rough=.9),
    window=T('Window', 'window', rough=.5, emit='t', strength=1.6), glow=material('Lamplight', color=(1, .82, .52), emit=True, strength=4), starsky=T('Star bowl', 'starsky', rough=.7, emit='t', strength=.55), skyglow=material('Lantern window glow', color=(1, .95, .82), emit=True, strength=1.2), stargold=material('Gilded star', color=(.80, .50, .13), rough=.3, metal=.85), leather=material('Desk leather', color=(.05, .12, .08), rough=.7), hood=None, desktop=T('Screen', 'desktop', rough=.4, emit='t', strength=.4),
    granite=T('Sunset Red granite', 'granite', rough=.85), granite2=material('Dressed granite', color=(.40, .225, .165), rough=.75), metal=material('Painted iron and zinc', color=(.40, .235, .175), rough=.6), domered=material('Dome', color=(.37, .20, .145), rough=.55), capitalx=T('Iron capital', 'capitalx', rough=.6), copper=material('Copper roof', color=(.30, .36, .31), rough=.6, metal=.2), paneout=material('Window from outside', color=(.05, .06, .075), rough=.2), goddess=material('Goddess of Liberty', color=(.85, .84, .80), rough=.5))
ALIAS = dict(paneout='dark', gold='goldframe', hood='dark', carpetrun='cut', gfloor='cut', laurel2='laurel', goddess='statue', leaftrim='trim', beads='egg', skyglow='glow', vault='wall', soffit='wall', metal='granite2', domered='granite2', leather='dark', capitalx='granite2', stargold='goldframe')
tris = 0
J = {}
for (grp, mat), acc in ACC.items():
    j = J.setdefault((grp, ALIAS.get(mat, mat)), dict(v=[], f=[], uv=[], sm=[])); b0 = sum(len(a) for a in j['v']); j['v'] += acc['v']; j['f'] += [tuple(b0 + k for k in f) for f in acc['f']]; j['uv'] += acc['uv']; j['sm'] += acc['sm']
ACC = J
for m_ in [k for k in MATS if k not in {q for _, q in ACC}]: MATS[m_] and bpy.data.materials.remove(MATS[m_])
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{grp}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update()
    if any(n.type == 'TEX_IMAGE' for n in MATS[mat].node_tree.nodes): uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in acc['uv'] for uv in f for c in uv])
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{grp}_{mat}', me); bpy.context.scene.collection.objects.link(ob); t = sum(len(f) - 2 for f in acc['f']); tris += t
    print('  ', grp, mat, t) if t > 4000 else None
print('triangles', tris, 'objects', len(ACC))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'texas-capitol.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'texas-capitol.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
print('saved', len({q for _, q in ACC}), 'materials', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('texas-capitol.blend', 'texas-capitol.glb')])
