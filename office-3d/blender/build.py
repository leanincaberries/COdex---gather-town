# Models the Main Reading Room of the Library of Congress (Thomas Jefferson Building) in Blender.
# Run:  python3 build.py <texture dir> <output dir>
# From the 1897 Handbook of the New Library of Congress (Project Gutenberg 59821): octagon 100 ft across; piers 44 ft with
# an 11 ft base; entablature 7 ft; alcoves 14 ft deep and 30 ft wide; screens of three arches and seven arches on a 4 ft base;
# windows 32 ft wide; upper entablature 7 ft; dome a half circle 100 ft across with 8 ribs and 320 coffers; 125 ft to the
# crown of the dome and 160 ft to the crown of the lantern; statues 10 ft 6 in; three rings of eight desks.
# Read off Carol M. Highsmith's photographs: heights inside the marble screens, column widths, vaults, lamps, carpet.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan
TEX, OUT = sys.argv[-2], sys.argv[-1]
FT = .3048
A = 50 * FT                      # apothem of the octagon: 15.24 m
AO = A + 14 * FT                     # inner face of the outer wall behind the alcoves
S = A * tan(pi / 8)              # half the length of one side
RV = A / cos(pi / 8)             # radius to the corners
SPRING = 75 * FT                 # where the dome springs: 22.86 m, so the crown is at 125 ft
LANT_TOP = 160 * FT
HALLS = (0, 1, 2, 4, 6, 7)       # sides that open to the halls of the office and to the capitols
CLOCK = 0                        # side that carries the clock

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

SCALE = dict(siena=.42, numidian=.45, column=.5, tennessee=.4, carpet=.38)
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
    """A robed standing figure facing +z, one unit tall scaled to h. Poses change the arms and what is held."""
    with at(SC(h, h, h)):
        if base: cbox(mat, 0, .015, 0, .42, .03, .34)
        with at(SC(1, 1, .72)): lathe(mat, [(.19, .03), (.2, .05), (.16, .3), (.135, .5), (.15, .62), (.175, .75), (.13, .825), (.05, .85)], 14)
        tube(mat, (0, .84, 0), (0, .9, 0), .04, .035); ball(mat, .066, 0, .935, .005, 12, 8, 1, 1.15, 1.05)
        ball(mat, .07, 0, .95, -.02, 10, 6, 1.02, .9, 1)                     # hair
        sh = [(-.17, .77, 0), (.17, .77, 0)]
        hands = [[(-.2, .46, .04), (.2, .46, .04)], [(-.1, .62, .17), (.2, .46, .04)], [(-.2, .46, .04), (.26, .98, .06)], [(-.09, .6, .18), (.09, .6, .18)], [(-.22, .6, .12), (.1, .68, .16)], [(-.24, .62, .1), (.24, .62, .1)]][pose % 6]
        for s, hd in zip(sh, hands):
            el = ((s[0] + hd[0]) / 2 + (.04 if s[0] > 0 else -.04), (s[1] + hd[1]) / 2 - .04, (s[2] + hd[2]) / 2 - .03)
            tube(mat, s, el, .045, .04); tube(mat, el, hd, .04, .03); ball(mat, .035, *hd, 8, 6)
        p = pose % 6
        if p == 1: cbox(mat, -.1, .66, .2, .14, .2, .04)                                   # a tablet or book
        if p == 2: tube(mat, (.26, .2, .08), (.26, 1.08, .06), .012); ball(mat, .035, .26, 1.1, .06, 8, 6)   # a staff or torch
        if p == 3: ball(mat, .08, 0, .62, .22, 10, 8)                                         # a globe
        if p == 4: tube(mat, (-.22, .05, .14), (-.22, .78, .12), .014); cbox(mat, .1, .74, .17, .16, .12, .1)     # staff and model temple
        if p == 5: cbox(mat, 0, .62, .13, .46, .03, .2)                                      # an open scroll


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

Y = lambda ft: ft * FT
BASE, CAP0, CAP1, ENT = Y(11), Y(39.2), Y(44), Y(51)
W, RA = 5.1, 5.18                # half width of an alcove bay; radius of its vault
SPR = ENT + .1                   # where the great arches spring
STEPS = ((1.12, 13.92), (1.6, 14.4), (2.02, 14.98))   # the pier's clustered plan: half width, front face

def slim(mat, x, y0, y1, z, r=.11, seg=12):
    """A small marble column with base and capital."""
    with at(TR(x, 0, z)):
        lathe(mat, [(r * 1.5, y0), (r * 1.5, y0 + .05), (r * 1.15, y0 + .1), (r, y0 + .14), (r * .88, y1 - .3), (r * 1.05, y1 - .28), (r * 1.6, y1 - .06), (r * 1.6, y1)], seg)

def pier(k):
    """One of the eight clustered piers with its engaged column, statue, and inscribed pendentive above."""
    for x, z in STEPS:
        box('tennessee', -x - .16, x + .16, 0, BASE, z - .16, 17.6); box('tennessee', -x - .26, x + .26, 0, .3, z - .26, 17.6); box('tennessee', -x - .24, x + .24, BASE - .28, BASE - .08, z - .24, 17.6)
        box('numidian', -x - .1, x + .1, BASE, BASE + .5, z - .1, 17.6); box('numidian', -x, x, BASE + .5, CAP0, z, 17.6); box('numidian', -x - .05, x + .05, CAP0 - .1, CAP0, z - .05, 17.6)
        n = 4                                                  # the capital flares outward under a moulded abacus
        for i in range(n):
            a, b = .28 * (i / n) ** 2, .28 * ((i + 1) / n) ** 2; ya, yb = CAP0 + (CAP1 - .2 - CAP0) * i / n, CAP0 + (CAP1 - .2 - CAP0) * (i + 1) / n; m = max(1, round(2 * x / .62)); d = (17.6 - z) / .62
            quad('cappier', (x + a, ya, z - a), (-x - a, ya, z - a), (-x - b, yb, z - b), (x + b, yb, z - b), 0, i / n, m, (i + 1) / n)
            quad('cappier', (-x - a, ya, z - a), (-x - a, ya, 17.6), (-x - b, yb, 17.6), (-x - b, yb, z - b), 0, i / n, d, (i + 1) / n); quad('cappier', (x + a, ya, 17.6), (x + a, ya, z - a), (x + b, yb, z - b), (x + b, yb, 17.6), 0, i / n, d, (i + 1) / n)
        box('gold', -x - .32, x + .32, CAP1 - .2, CAP1, z - .32, 17.6)
        for s in (-1, 1): ball('gold', .15, s * (x + .12), CAP1 - .38, z - .12, 10, 8)
        entab(x, z, 17.6)
    # the engaged column, paler than the pier
    r = .56; zc = 13.62
    with at(TR(0, 0, zc)):
        box('tennessee', -.8, .8, 0, BASE, -.8, .5); box('tennessee', -.9, .9, 0, .3, -.9, .5); box('tennessee', -.88, .88, BASE - .28, BASE - .08, -.88, .5)
        lathe('column', [(r + .2, BASE), (r + .2, BASE + .14), (r + .1, BASE + .2), (r + .16, BASE + .3), (r + .1, BASE + .42), (r, BASE + .5)], 32)
        n = 14; y0 = BASE + .5; lathe('column', [(r - .07 * (i / n) ** 2, y0 + (CAP0 - y0) * i / n) for i in range(n + 1)], 36, urep=2)
        lathe('column', [(r - .07, CAP0 - .1), (r - .01, CAP0 - .05), (r - .07, CAP0)], 32)
        h = CAP1 - .2 - CAP0; pr = [(r - .06 + .3 * (i / 8) ** 2.2, CAP0 + h * i / 8) for i in range(9)]
        lathe('capcol', pr, 36, uvfn=lambda u, i: (u * 3, i / 8))
        for i in range(4):
            a = pi / 4 + i * pi / 2; ball('gold', .16, .82 * sin(a), CAP1 - .4, .82 * cos(a), 12, 8)
        box('gold', -.92, .92, CAP1 - .2, CAP1, -.92, .5)
    entab(.86, 12.76, 14.2)
    sub = 16 + k; name_tablet(sub, 0, 12.735)
    with group('Roof'):
        y = ENT; box('ivory', -1.0, 1.0, y, y + .16, 12.7, 14.7); box('ivory', -.8, .8, y + .16, y + .82, 12.9, 14.7); box('ivory', -.9, .9, y + .82, y + .94, 12.8, 14.7); box('gold', -.82, .82, y + .16, y + .2, 12.88, 14.7)
        with at(TR(0, y + .94, 13.62), RY(pi)): figure('plaster', 10.5 * FT, (5, 4, 1, 4, 1, 0, 5, 3)[k])
        for s in (-1, 1): box('ivory', s * 1.02 - .16, s * 1.02 + .16, y, y + 3.2, 14.55, 15.6)
        pendentive(k)

def entab(x, z0, z1):
    """The great entablature broken round a block: photographed mouldings with a real projecting cornice."""
    wrap('entab', x, z0, z1, CAP1, ENT - .28, 2.75); box('ivory', -x + .01, x - .01, CAP1, ENT - .28, z0 + .01, z1)
    box('ivory', -x - .3, x + .3, ENT - .28, ENT - .1, z0 - .3, z1); box('ivory', -x - .4, x + .4, ENT - .1, ENT, z0 - .4, z1); box('gold', -x - .34, x + .34, ENT - .12, ENT - .08, z0 - .34, z1)
def name_tablet(i, x, z):
    c, r = i % 6, i // 6; h = .5; front_uv('names', x - h, x + h, Y(45.9), Y(48.95), z, c / 6, 1 - (r + 1) / 4, (c + 1) / 6, 1 - r / 4)
def front_uv(mat, x0, x1, y0, y1, z, u0, v0, u1, v1): quad(mat, (x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z), u0, v0, u1, v1)

RO = 5.72                        # outer edge of the moulded arch face
def pendentive(k):
    """The curved triangle between two arches, from the statue up to the ring, carrying a photographed relief."""
    rows, cols = 14, 12; top = SPR + RO * .9995; V = []; F = []; UV = []; cu, cv = k % 2, k // 2
    ys = [SPR + (top - SPR) * i / rows for i in range(rows + 1)]
    for y in ys:
        h = sqrt(max(0, RO ** 2 - (y - SPR) ** 2)); fe = math.atan2(h, A) - pi / 8     # the arch edge, measured from the corner line
        rho = A / cos(fe + pi / 8)
        for j in range(cols + 1):
            f = fe + (-2 * fe) * j / cols; V.append((rho * sin(f), y, rho * cos(f)))
    def uv(i, j):
        x, y, z = V[i * (cols + 1) + j]; ph = math.atan2(x, z) * A; u = .463 - ph / 7.4; v = .98 - (20.75 - y) / 7.4 * 740 / 566 - .17 + (.463 - u) * .09
        return ((min(.985, max(.015, u)) + cu) / 2, (min(.985, max(.012, v)) + (3 - cv)) / 4)
    n = cols + 1
    for i in range(rows):
        for j in range(cols): F.append((i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j)); UV.append([uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)])
    emit('pendentives', V, F, uv=UV, smooth=True)

PORTRAITS = [15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]   # two per side, from the clock side round by the right
LOW, MID, SILL, UP, TOP, RAIL = Y(4), Y(17), Y(23.4), Y(31.2), Y(33.4), Y(36.6)
def side(k):
    """One alcove bay: marble screen, bookcases, gallery, red wall, coffered vault and stained-glass window."""
    hall = k in HALLS; axis = k in (0, 4); z0, z1 = A - .3, A + .4; zf = z0 - .08
    # ---- first storey: three arches on a low brown base; only the middle one opens to the floor
    ops = [(-3.02, 1.02, Y(11.2)), (0, 1.02, Y(11.2)), (3.02, 1.02, Y(11.2))]
    for s in (-1, 1): box('tennessee', *sorted((s * 1.02, s * W)), 0, LOW, z0 - .1, z1 + .1); box('tennessee', *sorted((s * 1.02, s * W)), 0, .25, z0 - .18, z1 + .1); box('tennessee', *sorted((s * .98, s * W)), LOW - .14, LOW, z0 - .17, z1 + .1)
    arcade('siena', -W, W, LOW, MID, ops, z0, z1, 14)
    for cx, hw, sp in ops:
        archring('siena', cx, sp, hw - .02, hw + .2, z0 - .07, z0 + .02, 16); archring('siena', cx, sp, hw + .12, hw + .22, z0 - .1, z0 - .05, 16); box('siena', cx - .13, cx + .13, sp + hw - .08, sp + hw + .42, z0 - .16, z0)
        for s in (-1, 1): box('siena', cx + s * (hw + .1) - .12, cx + s * (hw + .1) + .12, sp - .16, sp, z0 - .1, z1)
    for cx in (-4.62, -1.72, -1.3, 1.3, 1.72, 4.62):                                   # pilasters, paired between the arches
        if axis and abs(cx) < 2: continue
        box('siena', cx - .15, cx + .15, LOW, MID - .5, z0 - .1, z0); box('siena', cx - .19, cx + .19, LOW, LOW + .2, z0 - .14, z0); box('siena', cx - .2, cx + .2, MID - .5, MID - .12, z0 - .15, z0)
    if axis:                                                                          # free-standing columns mark the two main entrances
        for cx in (-1.72, -1.28, 1.28, 1.72): box('tennessee', cx - .24, cx + .24, 0, LOW, z0 - .75, z0); slim('siena', cx, LOW, MID, z0 - .45, .15, 16)
    ledge = .8 if axis else 0
    box('siena', -W, W, MID, MID + .5, z0 - .08, z1); box('siena', -W, W, MID + .5, MID + .95, z0 - .02, z1); box('siena', -W, W, MID + .95, MID + 1.12, z0 - .22, z1); box('siena', -W, W, MID + 1.12, MID + 1.24, z0 - .32, z1)
    for i in range(34): box('siena', -W + .1 + i * .3, -W + .22 + i * .3, MID + .84, MID + .95, z0 - .14, z0)
    if ledge: box('siena', -2.05, 2.05, MID, MID + 1.24, z0 - .85, z0); box('siena', -2.12, 2.12, MID + 1.08, MID + 1.26, z0 - .95, z0)
    y = MID + 1.24
    # ---- second storey: seven arches grouped two, three, two
    ops = [(c, .5, Y(28.3)) for c in (-3.66, -2.5, -1.18, 0, 1.18, 2.5, 3.66)]; ops[0] = (-3.72, .5, Y(28.3)); ops[-1] = (3.72, .5, Y(28.3))
    if k == CLOCK: ops = [o for o in ops if abs(o[0]) > 2]
    box('siena', -W, W, y, SILL, z0, z1); box('siena', -W, W, SILL - .12, SILL, z0 - .1, z1)
    for a, b in ((-4.4, -1.95), (1.95, 4.4)): box('siena', a, b, y + .16, SILL - .24, z0 - .05, z0); ball('siena', .2, (a + b) / 2, (y + SILL) / 2 - .04, z0 - .05, 14, 6, 1, 1, .3)
    if k != CLOCK: balustrade('siena', -1.7, 1.7, y + .02, z0 - (.7 if ledge else .16), SILL - y + (.35 if ledge else 0), .24)
    arcade('siena', -W, W, SILL, UP, ops, z0 + .06, z1 - .06, 10)
    for cx, hw, sp in ops: archring('siena', cx, sp, hw, hw + .1, z0, z0 + .07, 10); box('siena', cx - .06, cx + .06, sp + hw - .02, sp + hw + .2, z0 - .04, z0 + .06)
    for cx in ((-4.3, -3.11, -1.96, -1.76, -.59, .59, 1.76, 1.96, 3.11, 4.3) if k != CLOCK else (-4.3, -3.11, 3.11, 4.3)): slim('siena', cx, SILL, Y(28.3), z0 - .02, .1)
    for cx in (-4.75, 4.75, -1.86, 1.86): box('siena', cx - .12, cx + .12, SILL, UP, z0 - .04, z0 + .06)
    box('siena', -W, W, UP, UP + .3, z0 - .06, z1); box('siena', -W, W, UP + .3, UP + .5, z0 - .16, z1); box('siena', -W, W, UP + .5, TOP, z0 - .32, z1)
    for i in range(34): box('siena', -W + .1 + i * .3, -W + .22 + i * .3, UP + .36, UP + .5, z0 - .24, z0)
    if k == CLOCK: clock(z0)
    # ---- the visitors' gallery on top of the screen, with two bronze portraits on pedestals
    for a, b in ((-W, -2.4), (-1.8, 1.8), (2.4, W)): balustrade('siena', a, b, TOP, z0 + .05, RAIL - TOP, .25)
    for i, s in enumerate((-1, 1)):
        box('siena', s * 2.1 - .32, s * 2.1 + .32, TOP, RAIL + .06, z0 - .24, z0 + .34); box('siena', s * 2.1 - .38, s * 2.1 + .38, RAIL + .06, RAIL + .16, z0 - .3, z0 + .4); box('bronze', s * 2.1 - .26, s * 2.1 + .26, RAIL + .16, RAIL + .22, z0 - .2, z0 + .32)
        with at(TR(s * 2.1, RAIL + .22, z0 + .05), RY(pi)): figure('bronze', 2.05, k * 2 + i + 2)
    box('ivory', -W, W, TOP - .25, TOP, z1, AO); box('wood2', -W, W, SILL - .5, SILL - .3, z1, AO)                  # gallery floors
    # ---- back wall and side walls of the alcove
    for lvl, (ya, yb) in enumerate(((.1, Y(10)), (Y(11), Y(18.6)), (SILL - .3, Y(30.6)))):
        for a, b in ([(-W, -1.75), (1.75, W)] if (hall and ya < 5) else [(-W, W)]):
            box('wood', a, b, ya, ya + .06, AO - .5, AO); box('wood', a, b, yb, yb + .1, AO - .5, AO); n = (b - a) / 3.4; front_uv('books', a, b, ya + .06, yb, AO - .45, 0, 0, n, 1); box('wood', a, b, ya, yb, AO - .43, AO - .4)
        for s in (-1, 1):
            x = s * (W - .42); a, b = z1 + .3, AO - .5; quad('books', *(((x, ya, a), (x, ya, b), (x, yb, b), (x, yb, a)) if s > 0 else ((x, ya, b), (x, ya, a), (x, yb, a), (x, yb, b))), 0, 0, .8, 1); box('wood', *sorted((x, s * W)), yb, yb + .1, a, b)
    for s in (-1, 1): box('siena', *sorted((s * 1.9, s * W)), Y(10.2), Y(10.6), z1 + 1.9, AO); balustrade('gold', *sorted((s * 1.95, s * (W - .4))), Y(10.6), z1 + 1.95, .8, .3)   # the iron gallery to the upper shelves
    if hall: arcade('ivory', -W, W, 0, TOP, [(0, 1.45, Y(9.6))], AO, AO + .35, 14); archring('siena', 0, Y(9.6), 1.45, 1.7, AO - .55, AO + .02, 14)
    else: box('ivory', -W, W, 0, TOP, AO, AO + .35)
    front('redwall', -W, W, TOP, CAP1, AO - .02, 3); box('ivory', -W, W, TOP, CAP1, AO, AO + .35)
    for s in (-1, 1):
        box('red', *sorted((s * W, s * (W + .1))), 0, CAP1, z1, AO); x = s * W
        quad('entab', *(((x, CAP1, A - .1), (x, CAP1, AO), (x, ENT - .28, AO), (x, ENT - .28, A - .1)) if s > 0 else ((x, CAP1, AO), (x, CAP1, A - .1), (x, ENT - .28, A - .1), (x, ENT - .28, AO))), 0, 0, 1.6, 1)
        box('ivory', *sorted((x, s * (W + .2))), CAP1, ENT, A - .1, AO); box('ivory', *sorted((s * (W - .34), s * (W + .1))), ENT - .28, ENT, A - .1, AO)
    front('entab', -W, W, CAP1, ENT - .28, AO - .3, 4); box('ivory', -W, W, CAP1, ENT - .28, AO - .29, AO + .35); box('ivory', -W, W, ENT - .28, ENT, AO - .7, AO + .35)
    for i, s in enumerate((-1, 1)): name_tablet(PORTRAITS[(2 * k + i) % 16], s * 2.1, AO - .32)
    # ---- brass stars and lamps in the upper arches
    for cx in ((-2.5, 0, 2.5) if k != CLOCK else (-2.5, 2.5)): tube('gold', (cx, Y(28.6), A), (cx, Y(29.8), A), .015); ball('glow', .13, cx, Y(28.3), A, 10, 8)
    with group('Roof'):
        # the moulded arch, the coffered vault and the window
        archring('ivory', 0, SPR, RA, RO, A - .12, A + .1, 40); archring('ivory', 0, SPR, RA + .1, RA + .3, A - .2, A - .1, 40); archring('gold', 0, SPR, RA + .3, RA + .35, A - .19, A - .1, 40); archring('gold', 0, SPR, RA - .01, RA + .04, A - .16, A - .1, 40); archring('ivory', 0, SPR, RO - .1, RO + .04, A - .24, A - .1, 40)
        rows, cols = 3, 11; dz = (AO - A - .3) / rows
        for i in range(cols * 2):
            t0, t1 = pi * i / (cols * 2), pi * (i + 1) / (cols * 2); P = lambda t, z, r=RA: (-r * cos(t), SPR + r * sin(t), z)
            for j in range(rows):
                za, zb = A + .1 + j * dz, A + .1 + (j + 1) * dz; u = i % 2 / 2; emit('vault', [P(t0, za), P(t1, za), P(t1, zb), P(t0, zb)], [(0, 1, 2, 3)], uv=[[(u, 0), (u + .5, 0), (u + .5, 1), (u, 1)]])
        rw = 16 * FT; n = 40; zw = AO - .06; archring('ivory', 0, SPR, rw - .02, RA + .02, zw - .2, zw + .02, 40); archring('gold', 0, SPR, rw - .05, rw + .02, zw - .24, zw, 40)
        V = [(0, SPR, zw)] + [(-rw * cos(pi * i / n), SPR + rw * sin(pi * i / n), zw) for i in range(n + 1)]; uvp = lambda i: (.5 + .488 * cos(pi * i / n), .008 + .976 * sin(pi * i / n))
        emit('window', V, [(0, i + 2, i + 1) for i in range(n)], uv=[[(.5, .008), uvp(i + 1), uvp(i)] for i in range(n)])
        box('ivory', -6.0, 6.0, ENT, 21.2, AO + .02, AO + .35)
        box('ivory', -.32, .32, SPR + RA - .15, Y(68.6), A - .55, A); box('gold', -.05, .05, SPR + RA - .15, Y(68.6), A - .57, A - .5); box('ivory', -.38, .38, Y(68.3), Y(68.8), A - .62, A)   # keystone
        for s in (-1, 1): box('ivory', *sorted((s * RO * .98, s * 6.4)), ENT - .3, ENT + .02, A - .1, AO)

def clock(z0):
    """Flanagan's clock: the photographed bronze and mosaic, framed by the four Siena columns that stand before it."""
    y0, y1 = SILL - .05, UP + .02; front('clock', -1.26, 1.26, y0, y1, z0 - .02, 1)
    for cx in (-2.0, -1.42, 1.42, 2.0): box('siena', cx - .22, cx + .22, MID + 1.24, SILL, z0 - .5, z0); slim('siena', cx, SILL, UP, z0 - .26, .15, 18)
    box('siena', -2.3, 2.3, UP, TOP, z0 - .5, z0); box('siena', -2.4, 2.4, TOP - .16, TOP, z0 - .62, z0)
    zc = z0 - .1; cy = y0 + (y1 - y0) * (1 - 460 / 600); r = .5
    n = 40; V = [(0, cy, zc)] + [(r * cos(2 * pi * i / n), cy + r * sin(2 * pi * i / n), zc) for i in range(n)]; cu, cv, ru, rv = 290 / 580, 1 - 460 / 600, 98 / 580, 98 / 600
    q = lambda i: (cu - ru * cos(2 * pi * i / n), cv + rv * sin(2 * pi * i / n)); emit('clock', V, [(0, (i + 1) % n + 1, i + 1) for i in range(n)], uv=[[(cu, cv), q(i + 1), q(i)] for i in range(n)])
    archring('bronze', 0, cy, r, r + .09, zc - .06, z0, 40, 0, 2 * pi)

def dome():
    R = A; cy = SPRING
    def P(a, e, rr=R): return (rr * cos(e) * sin(a), cy + rr * sin(e), rr * cos(e) * cos(a))
    # the circular entablature, 7 ft high, with its eagles and garlands
    r0 = A - .62; ye = Y(68.2)
    lathe('ivory', [(A + .5, ye), (r0, ye), (r0, ye + .05)], 96, smooth=False); lathe('eagle', [(r0, ye + .05), (r0, Y(74.2))], 128, uvfn=lambda u, i: (u * 60, i))
    lathe('ivory', [(r0, Y(74.2)), (r0 - .22, Y(74.35)), (r0 - .34, Y(74.4)), (r0 - .34, Y(74.8)), (r0 - .24, SPRING), (R, SPRING)], 96, smooth=False); lathe('gold', [(r0 - .33, Y(74.34)), (r0 - .37, Y(74.42)), (r0 - .33, Y(74.5))], 96)
    for i in range(8):
        for s in (-1, 1):
            with at(RY(i * pi / 4 + pi / 8 + s * .024)): cbox('ivory', 0, Y(71.4), r0 - .1, .34, 1.75, .34); cbox('gold', 0, Y(71.4), r0 - .28, .06, 1.6, .03)
    for i in range(4):
        with at(RY(i * pi / 2), TR(0, Y(71.4), r0 - .1)):                 # seated figures and a cartouche on the four main axes
            ball('ivory', .62, 0, .1, 0, 18, 10, .8, 1.1, .35); ball('gold', .46, 0, .1, -.12, 18, 10, .8, 1.1, .3)
            for s in (-1, 1):
                with at(TR(s * .95, -1.0, -.05), RY(pi - s * .4)): figure('ivory', 1.95, 3, False)
    # eight ribs and eight sections of forty coffers, from the photographed plasterwork
    rc = 26.5 * FT; ec = math.acos(rc / R); e_lo = radians(1.2); rows = 8; k = 1.0
    rib = radians(4.8); cw = (pi / 4 - rib) / 5
    for _ in range(60):
        e = e_lo; es = [e]
        for i in range(rows): e += cw * .945 * cos(e) * k; es.append(e)
        k *= (ec - e_lo) / (es[-1] - e_lo)
    lathe('ivory', [(R * cos(0), cy), (R * cos(e_lo), cy + R * sin(e_lo))], 96)
    for s in range(8):
        a0 = s * pi / 4 + pi / 8; n = 24
        for mat, h0, h1, off in (('ivory', -.5, -.19, .12), ('gold', -.19, .19, .06), ('ivory', .19, .5, .12)):
            V = []; F = []
            for i in range(n + 1): e = ec * i / n; q = max(.5, cos(e) ** .0); V += [P(a0 + rib * h0, e, R - off), P(a0 + rib * h1, e, R - off)]
            for i in range(n): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
            emit(mat, V, F, smooth=True)
        for h in (-.5, .5):
            V = []
            for i in range(n + 1): e = ec * i / n; V += [P(a0 + rib * h, e, R - .12), P(a0 + rib * h, e, R + .02)]
            emit('ivory', V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)])
        for i in range(34):
            e = ec * (i + .5) / 34; x, y, z = P(a0, e, R - .05); ball('gold', .13, x, y, z, 6, 4)
        for c in range(5):
            b0 = a0 + rib / 2 + c * cw
            for r in range(rows):
                e0, e1 = es[r], es[r + 1]; g = lambda u, v, d=0: P(b0 + cw * u, e0 + (e1 - e0) * v, R + d); t = lambda u, v: (1 - u, v)
                ua, ub, va, vb = .325, .675, .30, .67   # the recessed panel behind the rosette, as it lies in the photograph
                us, vs = (0, ua, ub, 1), (0, va, vb, 1); V = []; F = []; UV = []
                for i in range(3):
                    for j in range(3):
                        if i == j == 1: continue
                        m = len(V); q = [(us[i], vs[j]), (us[i + 1], vs[j]), (us[i + 1], vs[j + 1]), (us[i], vs[j + 1])]; V += [g(*p) for p in q]; F.append((m, m + 1, m + 2, m + 3)); UV.append([t(*p) for p in q])
                q = [(ua, va), (ub, va), (ub, vb), (ua, vb)]; m = len(V); V += [g(*p, .16) for p in q]; F.append((m, m + 1, m + 2, m + 3)); UV.append([t(*p) for p in q]); emit('cell', V, F, uv=UV)
                for j in range(4): a, b = q[j], q[(j + 1) % 4]; emit('ivory', [g(*a), g(*b), g(*b, .16), g(*a, .16)], [(0, 1, 2, 3)])
    # the collar and lantern painting, straight from the photograph taken from the floor looking up:
    # west is on the right of the photograph and south at its foot, so Italy stands over the clock
    e1 = math.acos(4.4 / R); n = 128; m = 8; photo = lambda a, r: (.499 + r * cos(a), 1 - (.4995 + r * sin(a)))
    V = []; F = []; UV = []
    for j in range(n + 1):
        for i in range(m + 1): V.append(P(2 * pi * j / n, ec + (e1 - ec) * i / m, R - .03))
    def ph(j, i): e = ec + (e1 - ec) * i / m; ang = R * cos(e) / (cy + R * sin(e) - 1.5); a0_, a1_ = R * cos(ec) / (cy + R * sin(ec) - 1.5), 4.4 / (cy + R * sin(e1) - 1.5); return photo(2 * pi * j / n, .243 + (.478 - .243) * (ang - a1_) / (a0_ - a1_))
    for j in range(n):
        for i in range(m): F.append((j * (m + 1) + i, (j + 1) * (m + 1) + i, (j + 1) * (m + 1) + i + 1, j * (m + 1) + i + 1)); UV.append([ph(j, i), ph(j + 1, i), ph(j + 1, i + 1), ph(j, i + 1)])
    emit('collar', V, F, uv=UV, smooth=True)
    yl = cy + R * sin(e1); y7 = cy + R * sin(ec); lathe('gold', [(rc + .06, y7 - .12), (rc - .12, y7 - .02), (rc - .04, y7 + .14)], 96); lathe('gold', [(4.52, yl - .14), (4.3, yl), (4.36, yl + .24)], 64)
    yw = LANT_TOP - 1.7; lathe('ivory', [(4.36, yl + .24), (4.36, yl + 2.2)], 64); lathe('ivory', [(4.36, yw), (4.1, yw + .1), (4.1, yw + .35), (4.2, yw + .45)], 64, smooth=False)
    for i in range(8):
        a = i * pi / 4
        with at(RY(a)): arcade('ivory', -1.85, 1.85, yl + 2.2, yw, [(0, .9, yw - 1.9)], 3.98, 4.2, 10); front('glass', -.9, .9, yl + 2.2, yw - .9, 4.15); archring('gold', 0, yw - 1.9, .9, 1.02, 3.93, 3.99, 12)
        with at(RY(a + pi / 8), TR(0, 0, 4.1)): lathe('ivory', [(.2, yl + 2.2), (.16, yl + 2.5), (.14, yw - .6), (.24, yw - .1), (.24, yw)], 10); ball('gold', .2, 0, yw - .3, -.05, 8, 6)
    n = 64; V = []; F = []; UV = []; rr0 = 4.2
    for j in range(n + 1):
        for i in range(7): f = i / 6; q = rr0 * (1 - f); V.append((q * sin(2 * pi * j / n), yw + .45 + 1.2 * sqrt(max(0, 1 - (1 - f) ** 2)), q * cos(2 * pi * j / n)))
    for j in range(n):
        for i in range(6): F.append((j * 7 + i, (j + 1) * 7 + i, (j + 1) * 7 + i + 1, j * 7 + i + 1)); UV.append([photo(2 * pi * j / n, .164 * (1 - i / 6)), photo(2 * pi * (j + 1) / n, .164 * (1 - i / 6)), photo(2 * pi * (j + 1) / n, .164 * (1 - (i + 1) / 6)), photo(2 * pi * j / n, .164 * (1 - (i + 1) / 6))])
    emit('understanding', V, F, uv=UV, smooth=True)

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

def floor_and_desks():
    ro = (AO + .39) / cos(pi / 8); slab('carpet', [(ro * cos(pi / 8 + i * pi / 4), ro * sin(pi / 8 + i * pi / 4)) for i in range(8)], -.2, 0)
    for i in range(8):
        a = i * pi / 4
        with at(RY(a)): quad('wreath', (.62, .008, 4.0), (-.62, .008, 4.0), (-.62, .008, 5.24), (.62, .008, 5.24))
    for i in (0, 4):
        with at(RY(i * pi / 4)):
            quad('runner', (.8, .01, 5.4), (-.8, .01, 5.4), (-.8, .01, 14.6), (.8, .01, 14.6))
            for s in (-1, 1):                                             # the panelled rails either side of the entrance aisle
                box('wood', *sorted((s * .9, s * .98)), .06, .98, 5.5, 12.9); box('wood', *sorted((s * .86, s * 1.02)), .98, 1.08, 5.4, 13.0)
                for z in (5.5, 9.2, 12.9): box('wood', *sorted((s * .84, s * 1.04)), 0, 1.16, z - .1, z + .1)
    # the distributing desk: a round counter, an opening on the main axis, and the superintendent's high station
    lathe('wood', [(3.55, 0), (3.55, .12), (3.46, .16), (3.46, .98), (3.56, 1.02), (3.56, 1.1)], 64, smooth=False); lathe('stone', [(3.58, 1.1), (3.58, 1.15), (2.74, 1.15), (2.74, 1.1)], 64, smooth=False); lathe('wood', [(2.8, 1.1), (2.8, 0)], 64, smooth=False)
    for i in range(28):
        with at(RY(i * 2 * pi / 28)): cbox('wood2', 0, .57, 3.47, .56, .66, .04); cbox('wood', .39, .56, 3.48, .1, .86, .06)
    for r0, y0_, r1, y1_ in ((1.3, 0, 1.3, 1.5), (1.72, 1.5, 1.82, 1.62), (1.82, 1.62, 1.82, 1.7), (1.5, 1.7, 1.5, 2.05), (1.95, 2.05, 2.05, 2.2), (2.05, 2.2, 2.05, 2.34)): lathe('wood', [(r0, y0_), (r1, y1_)], 48, smooth=False)
    for r0, r1, yy in ((1.3, 1.72, 1.5), (1.5, 1.82, 1.7), (1.5, 1.95, 2.05), (1.45, 2.05, 2.34)): flat('wood', r0, r1, 0, 2 * pi, yy, (12, 1), 48)
    lathe('wood', [(1.45, 2.34), (1.45, 1.9), (0, 1.9)], 48, smooth=False); lathe('gold', [(2.055, 2.24), (2.07, 2.27), (2.055, 2.3)], 48)
    for i in range(16):
        with at(RY(i * pi / 8)): cbox('wood2', 0, .8, 1.31, .4, 1.1, .04); cbox('wood', 0, 1.88, 1.56, .12, .32, .12)
    with at(RY(pi)):
        for s in (-1, 1): box('wood', *sorted((s * .55, s * 1.5)), 0, 1.5, 2.2, 3.5); box('wood', *sorted((s * .48, s * 1.57)), 1.5, 1.58, 2.13, 3.6); box('wood2', *sorted((s * .7, s * 1.35)), .25, 1.05, 3.5, 3.53); box('gold', *sorted((s * .75, s * 1.3)), 1.2, 1.36, 3.5, 3.515)
    with at(TR(0, 0, 1.0)): box('wood', -.75, .75, 1.9, 3.0, -.45, .35); box('wood', -.85, .85, 3.0, 3.1, -.55, .45); box('wood2', -.55, .55, 2.45, 2.9, .35, .38)
    # three rings of eight desks, one department per section: a chair for the head, two for the leads, twelve for the teams (org.js puts people in them); the inner ring is backed by shelves of reference books facing the counter
    for ring, rad in enumerate((6.5, 9.05, 11.55)):
        gap = 1.08 / rad
        for k in range(8):
            a0, a1 = k * pi / 4 + gap, (k + 1) * pi / 4 - gap; L = (a1 - a0) * rad; m = max(2, round(L / 1.25)); da = (a1 - a0) / m; seg = m * 3
            if ring == 0:
                lathe('wood', [(rad - .5, 0), (rad - .5, 1.12), (rad - .1, 1.12), (rad - .1, 0)], seg, a0, a1, smooth=False); lathe('books', [(rad - .51, .14), (rad - .51, 1.0)], seg, a0, a1, smooth=False, uvfn=lambda u, i: (u * L / 3.4, i * .5)); decks = ((rad - .1, rad + .8),)
                for a in (a0, a1):
                    with at(RY(a)): cbox('wood', 0, .56, rad - .3, .06, 1.16, .5)
            else: decks = ((rad - .78, rad), (rad, rad + .78)); lathe('wood', [(rad - .06, .8), (rad - .06, .96), (rad + .06, .96), (rad + .06, .8)], seg, a0, a1, smooth=False)
            lo, hi = decks[0][0], decks[-1][1]; lathe('wood', [(lo, .8), (lo, .7), (hi, .7), (hi, .8)], seg, a0, a1, smooth=False)
            for d0, d1 in decks: flat('desktop', d0, d1, a0, a1, .802, (m, 1), seg)
            for j in range(m):
                with at(RY(a0 + da * (j + .5)), TR(0, .96 if ring else 1.12, rad - (.3 if ring == 0 else 0) + (.25 if ring == 0 else 0))): lamp(rad)
            for j, s in (((1, 1),), ((1, 1), (3, 1)), [(i + .5, s) for i in range(m) for s in (-1, 1)])[ring]:
                with at(RY(a0 + da * j), TR(0, 0, rad + s * 1.0 + (.05 if ring == 0 else 0)), RY(0 if s < 0 else pi)): chair()
            for j in (0, .4, 1.6, 2) if ring == 0 else range(0, m + 1, 2):
                with at(RY(a0 + da * j)): cbox('wood', 0, .36, (lo + hi) / 2, .1, .72, hi - lo - .25)

floor_and_desks()
for k in range(8):
    with at(RY(k * pi / 4)): side(k)
    with at(RY(k * pi / 4 + pi / 8)):
        pier(k); box('ivory', -2.4, 2.4, 0, ENT, 17.6, AO / cos(pi / 8) + .3)
        c8, s8 = cos(pi / 8), sin(pi / 8); q = [((W + .15) * c8 - z * s8, (W + .15) * s8 + z * c8) for z in (A + .3, AO + .35)]
        slab('ivory', [(q[0][0], q[0][1]), (-q[0][0], q[0][1]), (-q[1][0], q[1][1]), (q[1][0], q[1][1])], ENT - .3, ENT - .01)
        with group('Roof'): box('ivory', -2.2, 2.2, ENT, 21.2, 17.9, AO / cos(pi / 8) + .3)
with group('Roof'): dome()

# ---------- into Blender ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
def image(name): return bpy.data.images.load(os.path.join(TEX, name))
def material(name, tex=None, color=(1, 1, 1), rough=.5, metal=0, emit=None, strength=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; m.use_backface_culling = False
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if tex:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = image(tex); m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if emit:
        e = m.node_tree.nodes.new('ShaderNodeTexImage'); e.image = image(emit); m.node_tree.links.new(e.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = strength
    return m
MATS = dict(
    siena=material('Siena marble', 'siena.jpg', rough=.35), numidian=material('Numidian marble, dark', 'numidian.jpg', rough=.28), column=material('Numidian marble, light', 'column.jpg', rough=.25), tennessee=material('Tennessee marble', 'tennessee.jpg', rough=.35),
    ivory=material('Ivory stucco', 'ivory.jpg', rough=.8), red=material('Pompeiian red wall', color=(.36, .1, .09), rough=.85), gold=material('Gilding', color=(.72, .5, .2), rough=.34, metal=1), plaster=material('Plaster statue', color=(.8, .72, .55), rough=.7),
    bronze=material('Bronze', color=(.13, .085, .06), rough=.42, metal=.8), wood=material('Mahogany', 'wood.jpg', rough=.42), wood2=material('Mahogany panel', 'wood.jpg', rough=.55), hood=material('Lamp hood', color=(.17, .13, .08), rough=.45, metal=.5),
    stone=material('Counter marble', color=(.27, .26, .25), rough=.25), carpet=material('Carpet', 'carpet.jpg', rough=.95), wreath=material('Wreath medallion', 'wreath.jpg', rough=.95), runner=material('Aisle runner', 'runner.jpg', rough=.95),
    books=material('Books', 'books.jpg', rough=.8), redwall=material('Gallery wall', 'redwall.jpg', rough=.85), entab=material('Entablature', 'entab.jpg', rough=.8), names=material('Names', 'names.jpg', rough=.8), eagle=material('Eagle frieze', 'eagle.jpg', rough=.75),
    pendentives=material('Pendentives', 'pendentives.jpg', rough=.8), vault=material('Vault coffer', 'vault.jpg', rough=.7), cell=material('Dome coffer', 'cell.jpg', rough=.65), capcol=material('Column capital', 'capcol.jpg', rough=.45, metal=.25), cappier=material('Pier capital', 'cappier.jpg', rough=.45, metal=.25),
    clock=material('Clock', 'clock.jpg', rough=.5), desktop=material('Lit desk top', 'desktop.jpg', rough=.4, emit='desktop.jpg', strength=.35), collar=material('Evolution of Civilization', 'collar.jpg', rough=.75), understanding=material('Human Understanding', 'collar.jpg', rough=.75, emit='collar.jpg', strength=.4),
    window=material('Stained glass', 'window.jpg', rough=.5, emit='window.jpg', strength=1.1), glass=material('Lantern light', color=(.95, .95, 1), rough=.5), glow=material('Lamplight', color=(1, .85, .55), rough=.5))
for n, c, st in (('glow', (1, .8, .5, 1), 4), ('glass', (.93, .95, 1, 1), 1.6)):
    b = next(q for q in MATS[n].node_tree.nodes if q.type == 'BSDF_PRINCIPLED'); b.inputs['Emission Color'].default_value = c; b.inputs['Emission Strength'].default_value = st
tris = 0
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{grp}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update()
    uvl = me.uv_layers.new(name='UVMap'); flat = [c for f in acc['uv'] for uv in f for c in uv]; uvl.data.foreach_set('uv', flat)
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{grp}_{mat}', me); bpy.context.scene.collection.objects.link(ob); tris += sum(len(f) - 2 for f in acc['f'])
print('triangles', tris, 'objects', len(ACC))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'reading-room.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'reading-room.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
print('saved', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('reading-room.blend', 'reading-room.glb')])
