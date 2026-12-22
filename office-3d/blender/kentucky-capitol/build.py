# Models the rotunda and dome of the Kentucky State Capitol, Frankfort, in Blender, at full size in metres.
# Run:  python3 build.py <texture dir> <output dir>
# Published (Kentucky's New State Capitol, 1910): rotunda 57 ft across, dome 212 ft from terrace to the top of the lantern, block
# 80 ft high, pediment 74 ft wide, portico columns 27 ft 10 in. Nave columns about 26 ft (state's own history). The other heights
# were worked out from photographs. The naves are cut short after two bays, and the office wings are left out.
import bpy, sys, os, math
import numpy as np
from math import sin, cos, pi, sqrt, radians, tan, acos, asin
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

SCALE = dict(marble=.22, ashlar=.2273, granite=.6, limestone=.2273, verde=.5, serp=.6, floor2=.4, wood=.6)
def emit(mat, V, F, uv=None, smooth=False, scale=None):
    if mat in GILT: uv = gilt(mat, uv); mat = 'gilt'
    if mat == 'lunette': uv = [[(u, 192 / 1216 + v * 1024 / 1216) for u, v in f] for f in uv]; mat = 'art'
    if mat == 'letters': uv = [[(u, v * 192 / 1216) for u, v in f] for f in uv]; mat = 'art'
    scale = scale or SCALE.get(mat, .25)
    V = np.asarray(V, float); W = (CUR[-1] @ np.c_[V, np.ones(len(V))].T).T[:, :3]
    acc = ACC.setdefault((GRP[-1], mat), dict(v=[], f=[], uv=[], sm=[])); base = sum(len(a) for a in acc['v'])
    acc['v'].append(W)
    for i, f in enumerate(F):
        acc['f'].append(tuple(base + k for k in f)); acc['sm'].append(smooth)
        if uv is not None: acc['uv'].append(uv[i])
        else:
            p = V[list(f)]; n = np.cross(p[1] - p[0], p[2] - p[0]); ax = int(np.argmax(np.abs(n)))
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

BAL = [(.075, 0), (.05, .1), (.088, .3), (.042, .56), (.075, .72)]
def balustrade(mat, x0, x1, y, z, h=1.0, step=.3):
    n = max(1, int((x1 - x0) / step)); k = (h - .28) / .72
    for i in range(n):
        with at(TR(x0 + (i + .5) * (x1 - x0) / n, y + .1, z), SC(1.25, k, 1.25)): lathe(mat, BAL, 5)
    box(mat, x0, x1, y, y + .1, z - .16, z + .16); box(mat, x0, x1, y + h - .18, y + h, z - .19, z + .19)

GILT = dict(ring=(.6, 1.), goldband=(.4, .6), capgold=(0., .4))
def gilt(name, uv):
    a, b = GILT[name]; return [[(u, a + (b - a) * min(.985, max(.015, v))) for u, v in f] for f in uv]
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
    emit('serp', V, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]); emit('glow', [(-.24, .195, -.14), (.24, .195, -.14), (.24, .195, .14), (-.24, .195, .14)], [(0, 1, 2, 3)])
def chair():
    cbox('wood', 0, .45, 0, .46, .05, .44); cbox('wood', 0, .86, -.21, .44, .16, .04); cbox('wood', 0, .66, -.2, .1, .3, .03)
    for x in (-.2, .2):
        cbox('wood', x, .69, -.2, .04, .46, .04)
        for z in (-.19, .19): cbox('wood', x, .21, z, .04, .42, .04)

# ---------- bronze statues: rounded parts fused by Blender's voxel remesh, smoothed and thinned ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
def fuse(parts, voxel, faces, smooth=2):
    """parts: capsules (p, q, r0, r1), ellipsoids ((centre), (radii), rotation about x) and boxes; returns vertices and faces, y up."""
    import bmesh
    from mathutils import Matrix, Vector
    bm = bmesh.new()
    for p in parts:
        if p[0] == 'c':
            a, b = Vector(p[1]), Vector(p[2]); d = b - a; L = d.length; m = Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); fl = p[5] if len(p) > 5 else 1
            bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=p[3], radius2=p[4], depth=L, matrix=m @ Matrix.Scale(fl, 4, (0, 1, 0)))
            for c, r in ((a, p[3]), (b, p[4])): bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=r, matrix=Matrix.Translation(c) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Scale(fl, 4, (0, 1, 0)))
        elif p[0] == 'e':
            m = Matrix.Translation(p[1]) @ Matrix.Rotation(p[3] if len(p) > 3 else 0, 4, 'X') @ Matrix.Rotation(p[4] if len(p) > 4 else 0, 4, 'Z') @ Matrix.Diagonal((*p[2], 1)); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=1, matrix=m)
        elif p[0] == 'b': m = Matrix.Translation(p[1]) @ Matrix.Rotation(p[3] if len(p) > 3 else 0, 4, 'X') @ Matrix.Rotation(p[4] if len(p) > 4 else 0, 4, 'Z') @ Matrix.Diagonal((*p[2], 1)); bmesh.ops.create_cube(bm, size=1, matrix=m)
        elif p[0] == 'l':                       # a loft: list of (y, cx, cz, rx, rz)
            n = 20; rows = []
            for y, cx, cz, rx, rz in p[1]: rows.append([bm.verts.new((cx + rx * cos(2 * pi * i / n), y, cz + rz * sin(2 * pi * i / n))) for i in range(n)])
            for r0, r1 in zip(rows, rows[1:]): [bm.faces.new((r0[i], r1[i], r1[(i + 1) % n], r0[(i + 1) % n])) for i in range(n)]
            bm.faces.new(rows[0]); bm.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(ob)
    r = ob.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.adaptivity = 0
    s = ob.modifiers.new('m', 'SMOOTH'); s.factor = .5; s.iterations = smooth
    dg = bpy.context.evaluated_depsgraph_get(); n0 = len(ob.evaluated_get(dg).to_mesh().polygons) * 2; d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, faces / n0); dg = bpy.context.evaluated_depsgraph_get(); ev = ob.evaluated_get(dg).to_mesh()
    V = np.array([v.co[:] for v in ev.vertices]); F = [tuple(f.vertices) for f in ev.polygons]; bpy.data.objects.remove(ob); return V, F
def head(y, z=0, beard=0, s=1.12):
    """Skull, brow, sunk eyes, nose, lips, chin, ears and parted hair; a chin beard without a moustache for Lincoln."""
    def E(x, a, b, rx, ry, rz, *r): return ('e', (x * s, y + a * s, z + b * s), (rx * s, ry * s, rz * s), *r)
    P = [E(0, .035, -.01, .074, .088, .094), E(0, -.045, .03, .057, .062, .058), E(0, -.095, .052, .03, .024, .03), ('c', (0, y - .24 * s, z - .025), (0, y - .06 * s, z - .012), .062 * s, .055 * s)]
    P += [('c', (0, y + .012 * s, z + .086 * s), (0, y - .03 * s, z + .110 * s), .010 * s, .016 * s), E(-.012, -.034, .096, .011, .009, .012), E(.012, -.034, .096, .011, .009, .012), E(0, -.058, .084, .026, .007, .012), E(0, -.071, .081, .022, .008, .012)]
    for q in (-1, 1): P += [('c', (q * .012 * s, y + .024 * s, z + .085 * s), (q * .052 * s, y + .022 * s, z + .066 * s), .011 * s, .010 * s), E(q * .029, .002, .071, .014, .010, .012), E(q * .046, -.024, .056, .021, .016, .021), E(q * .078, -.004, -.006, .011, .030, .019), E(q * .076, .03, -.035, .018, .062, .05), E(q * .040, .084, .012, .050, .030, .066)]
    P += [E(0, .05, -.055, .084, .085, .070), E(.012, .100, -.005, .058, .026, .072), E(-.03, .088, .056, .034, .020, .022), E(0, -.02, -.075, .062, .06, .035)]
    if beard: P += [E(0, -.118, .060, .040, .036, .034), E(0, -.14, .052, .024, .03, .024)] + [('c', (q * .066 * s, y + .0 * s, z + .012 * s), (q * .034 * s, y - .105 * s, z + .052 * s), .014 * s, .024 * s) for q in (-1, 1)]
    return P
def man(ra, la, coat=.72, beard=0, step=.09, stout=1.0):
    """A standing man in a long open coat, two metres tall, facing +z. ra and la: elbow and hand of the right and left arm."""
    k = stout; P = [('c', (-.10, .97, 0), (-.115, .52, .03), .10, .072), ('c', (-.115, .52, .03), (-.12, .1, -.02), .072, .058), ('c', (.10, .97, 0), (.12, .52, .05 + step), .10, .072), ('c', (.12, .52, .05 + step), (.13, .1, step), .072, .058)]
    P += [('e', (-.12, .045, .05), (.055, .045, .15)), ('e', (.14, .045, step + .07), (.055, .045, .15))]
    P += [('l', [(.92, 0, 0, .185 * k, .125 * k), (1.08, 0, 0, .175 * k, .125 * k), (1.25, 0, .005, .19 * k, .135 * k), (1.42, 0, 0, .215, .135), (1.54, 0, -.01, .19, .115), (1.62, 0, -.015, .09, .08)])]
    for s in (-1, 1):       # skirts of the coat hang open in front, with folds
        P += [('c', (s * .15, 1.12, .03), (s * .215, coat, .06), .075, .06, 1.5), ('c', (s * .12, 1.12, -.06), (s * .15, coat - .02, -.09), .09, .085, 1.0), ('c', (s * .185, 1.0, -.02), (s * .235, coat + .01, -.02), .07, .055, 1.3), ('c', (s * .05, 1.55, .115), (s * .115, 1.14, .15), .020, .024), ('c', (s * .115, 1.14, .15), (s * .18, coat + .02, .13), .024, .02), ('b', (s * .115, 1.42, .122), (.055, .15, .022), -.12, s * .38)]
        P += [('c', (s * .205, coat + .32, .10), (s * .24, coat + .01, .09), .018, .02), ('c', (s * .2, coat + .3, -.10), (s * .23, coat, -.13), .02, .026)]
    P += [('c', (0, 1.0, -.10), (0, coat, -.13), .08, .09, .9), ('b', (-.04, 1.565, .105), (.075, .04, .03), 0, .25), ('b', (.04, 1.565, .105), (.075, .04, .03), 0, -.25), ('e', (0, 1.55, .12), (.018, .02, .016))] + [('e', (0, y, .140 * k), (.012, .012, .010)) for y in (1.14, 1.22, 1.3, 1.38)]
    for s, (el, hd) in ((-1, ra), (1, la)):
        sh = (s * .205, 1.49, -.01); P += [('e', sh, (.068, .066, .068)), ('c', (s * .07, 1.575, -.012), (s * .195, 1.515, -.01), .05, .056), ('c', sh, el, .068, .056), ('c', el, tuple(np.array(el) + (np.array(hd) - np.array(el)) * .8), .058, .046), ('c', tuple(np.array(el) + (np.array(hd) - np.array(el)) * .74), tuple(np.array(el) + (np.array(hd) - np.array(el)) * .82), .054, .054), ('e', hd, (.035, .05, .04)), ('c', hd, tuple(np.array(hd) + np.array((-.02 * s, -.055, .025))), .02, .014)]
    return P + head(1.80, .02, beard)
def statue(name):
    if name == 'CLAY': P = man(((-.30, 1.24, .10), (-.42, 1.32, .33)), ((.29, 1.23, -.05), (.25, .98, .03)))
    elif name == 'BARKLEY': P = man(((-.30, 1.23, -.03), (-.20, 1.05, .2)), ((.31, 1.24, .02), (.36, 1.22, .28)), .84, stout=1.14)
    else: P = man(((-.29, 1.24, .02), (-.05, 1.33, .19)), ((.29, 1.23, -.03), (.27, .97, .06)), .60) + [('c', (.16, .1, -.13), (.5, .55, -.16), .06, .16), ('b', (.45, .3, -.16), (.36, .6, .3))]
    P += [('b', (0, .0, .04), (.72, .05, .62))]; V, F = fuse(P, .0085, 6500); emit('bronze', V * 1.12, F, uv=[[(0, 0)] * len(f) for f in F], smooth=True)
def lincoln():
    """Weinman's Lincoln: hand on the draped chair, head a little bowed, on an eight-sided base of green serpentine."""
    def oct_(w, y0, y1, c=.28, mat='serp'): p = w / 2; k = p - c; slab(mat, [(-k, -p), (k, -p), (p, -k), (p, k), (k, p), (-k, p), (-p, k), (-p, -k)], y0, y1)
    oct_(2.35, 0, .28, .5); oct_(2.15, .28, .42, .46); oct_(1.95, .42, .55, .42); oct_(1.72, .55, 2.0, .3); oct_(1.68, 2.0, 2.12, .3, 'bronze')
    for z, m in ((.861, RY(0)), (.861, RY(pi))):
        with at(m): quad('letters', (-.52, 1.62, z + .003), (.52, 1.62, z + .003), (.52, 1.84, z + .003), (-.52, 1.84, z + .003), .38, .03, .62, .30)
    P = man(((-.285, 1.22, -.02), (-.27, .95, .05)), ((.33, 1.25, .0), (.40, 1.03, .08)), .64, 1, .10)
    # chair with a curved back at his left, cloak thrown over it
    P += [('c', (.36, .5, -.05), (.62, 1.0, -.12), .03, .035), ('c', (.36, .5, -.34), (.62, 1.0, -.30), .03, .035), ('l', [(.46, .30, -.2, .25, .23), (.55, .32, -.2, .27, .25), (.60, .36, -.2, .22, .22)]), ('b', (.50, .8, -.2), (.05, .50, .36), 0, -.45), ('c', (.52, 1.0, .0), (.60, 1.0, -.40), .06, .06)]
    P += [('c', (.12, .03, .0), (.18, .5, -.06), .04, .05), ('c', (.12, .03, -.42), (.18, .5, -.34), .04, .05), ('c', (.60, .03, .0), (.42, .5, -.06), .04, .05), ('c', (.60, .03, -.42), (.42, .5, -.34), .04, .05)]
    rs = np.random.default_rng(4)                # the cloak: a heavy fall of close folds over the chair back, and a train behind him on the floor
    for i in range(13):
        t = i / 12; z = .10 - .56 * t; r = .034 + .010 * (i % 2); bot = .60 + .10 * sin(i * 1.3) - .06 * t
        P += [('c', (.50, 1.03, z), (.66, 1.02, z - .01), r + .012, r + .012), ('c', (.66, 1.02, z), (.735 + .02 * (i % 2), .82, z), r + .008, r + .004), ('c', (.735 + .02 * (i % 2), .82, z), (.75 + .035 * (i % 2), bot, z + .02 * sin(i)), r + .004, r + .010), ('c', (.50, 1.03, z), (.475 - .012 * (i % 2), .84 + .05 * sin(i * 2.), z), r + .006, r)]
    for i in range(8): t = i / 7; P += [('c', (.14 - .16 * t, .60 - .10 * t, -.20 - .03 * sin(i * 2)), (-.02 - .36 * t, .07, -.18 - .10 * cos(i * 1.7)), .05, .04)]
    P += [('b', (.12, .0, -.08), (1.12, .05, .95))]; V, F = fuse(P, .0075, 19000)
    with at(TR(-.15, 2.13, .08), SC(1.4, 1.4, 1.4)): emit('bronze', V, F, uv=[[(0, 0)] * len(f) for f in F], smooth=True)
# ---------- the building ----------
D, H, NF, YS = 8.69, 5.2, 4.9, 15.7           # rotunda wall; half span of the big arches; upper floor; where arches spring
CH, CW = (H + D) / sqrt(2), (D - H) / sqrt(2)  # distance and half width of the canted walls
RS, RING = sqrt(H * H + D * D), YS + H          # sphere of the pendentives, foot of the ring
YC0, YC1 = NF + 1.07, 13.9                     # granite columns: top of pedestal, top of capital
RK, RO, RI = 4.45, 5.2, 3.35                   # arch orders: Greek key band, outer band, opening
ZK, ZB = 9.0, 11.7                             # plane of the key band, back of the arch
FRONT, BACK, SIDE = 15.6, -16.2, 19.25         # outside walls
Z_IN = 19.7                                    # the entrance, where the hallway meets the building

def ring(mat, prof, rep=None, seg=72, smooth=True):
    L = np.r_[0, np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)])]; L = L / L[-1]
    if rep: lathe(mat, prof, seg, smooth=smooth, uvfn=lambda f, i: (-f * rep, L[i]))
    else: lathe(mat, prof, seg, smooth=smooth)
def sweep(mat, path, prof, closed=False):
    P = [np.array(p, float) for p in path]; n = len(P); dirs = [(P[i + 1] - P[i]) / np.linalg.norm(P[i + 1] - P[i]) for i in range(n - 1)]; nor = [np.array((-d[1], d[0])) for d in dirs]; N = []
    for i in range(n): a, b = nor[max(0, i - 1)], nor[min(n - 2, i)]; m = a + b; N.append(m / (m @ a))
    s = np.r_[0, np.cumsum([np.linalg.norm(P[i + 1] - P[i]) for i in range(n - 1)])]; m = len(prof); sc = SCALE.get(mat, .25); V = []; F = []; UV = []
    vv = np.r_[0, np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(m - 1)])] * sc
    for i in range(n):
        for o, y in prof: q = P[i] + N[i] * o; V.append((q[0], y, q[1]))
    for i in range(n - 1):
        for j in range(m - 1): F.append((i * m + j, (i + 1) * m + j, (i + 1) * m + j + 1, i * m + j + 1)); UV.append([(s[i] * sc, vv[j]), (s[i + 1] * sc, vv[j]), (s[i + 1] * sc, vv[j + 1]), (s[i] * sc, vv[j + 1])])
    emit(mat, V, F, uv=UV)
def annulus(mat, sp, r0, r1, z, rep, seg=36):
    V = []; F = []; UV = []
    for i in range(seg + 1): a = pi * i / seg; V += [(r0 * cos(a), sp + r0 * sin(a), z), (r1 * cos(a), sp + r1 * sin(a), z)]
    for i in range(seg): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)); u0, u1 = i / seg * rep, (i + 1) / seg * rep; UV.append([(u0, 0), (u0, 1), (u1, 1), (u1, 0)])
    emit(mat, V, F, uv=UV)
def barrel(mat, sp, r, z0, z1, ru, rv, seg=36, a0=0, a1=pi, smooth=True):
    V = []; F = []; UV = []
    for i in range(seg + 1): a = a0 + (a1 - a0) * i / seg; V += [(r * cos(a), sp + r * sin(a), z0), (r * cos(a), sp + r * sin(a), z1)]
    for i in range(seg): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)); u0, u1 = i / seg * ru, (i + 1) / seg * ru; UV.append([(u0, 0), (u0, rv), (u1, rv), (u1, 0)])
    emit(mat, V, F, uv=UV, smooth=smooth)

# an entablature: architrave of two bands, plain frieze, dentil blocks, projecting cornice, top blocking
ENT = [(0, 0), (.0, .28), (.05, .28), (.05, .55), (.14, .55), (.14, .66), (.04, .68), (.04, 1.02), (.12, 1.05), (.12, 1.32)]
COR = [(.12, 1.32), (.52, 1.34), (.52, 1.50), (.58, 1.52), (.68, 1.70), (.68, 1.80), (0, 1.80)]
def entab(path, y=YC1, mat='marble', step=.42, out=1.0):
    sweep(mat, path, [(o * out, y + v) for o, v in ENT + COR])
    P = [np.array(p, float) for p in path]
    for p, q in zip(P, P[1:]):
        L = np.linalg.norm(q - p); d = (q - p) / L; p = p + d * .14; L -= .28
        if L < .25: continue
        n = max(1, round(L / step)); a = math.atan2(-d[1], d[0])
        for i in range(n):
            c = p + d * (i + .5) * L / n
            with at(TR(c[0], y, c[1]), RY(a)): box(mat, -.10, .10, 1.08, 1.33, 0, .40 * out)
def ionic(x, z, y0=YC0, y1=YC1, r=.43, mat='granite', cap='marble', seg=20, detail=True):
    """A column of polished granite with a marble base and a capital of four angled scrolls."""
    seg = 16 if detail else 10
    with at(TR(x, 0, z)):
        cbox(cap, 0, y0 + .07, 0, r * 2.75, .14, r * 2.75); lathe(cap, [(r * 1.34, y0 + .14), (r * 1.40, y0 + .22), (r * 1.32, y0 + .31), (r * 1.14, y0 + .35), (r * 1.12, y0 + .42), (r * 1.22, y0 + .47), (r * 1.2, y0 + .54), (r * 1.02, y0 + .6)], seg)
        t = r * .86; lathe(mat, [(r, y0 + .6), (r * 1.0, y0 + (y1 - y0) * .35), (t, y1 - .62)], seg); lathe(cap, [(t * 1.08, y1 - .62), (t * 1.1, y1 - .56), (t * 1.0, y1 - .54), (t * 1.05, y1 - .42), (t * 1.38, y1 - .28), (t * 1.38, y1 - .12)], seg)
        k = t * 1.38; cbox(cap, 0, y1 - .055, 0, k * 2.15, .11, k * 2.15)
        for q in range(4):
            with at(RY(pi / 4 + q * pi / 2), TR(0, y1 - .30, k * 1.16)):
                with at(np.array([[0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], float)): lathe(cap, [(.03, -.13), (.09, -.08), (.13, -.12), (.2, -.12), (.2, .12), (.13, .12), (.09, .08), (.03, .13)] if detail else [(.03, -.12), (.2, -.12), (.2, .12), (.03, .12)], 10, smooth=False)
            if detail:
                with at(RY(q * pi / 2)): ball(cap, .09, 0, y1 - .10, k * 1.06, 6, 4)
def pedestal(x, z, w=1.2, y0=NF, y1=YC0): cbox('marble', x, (y0 + y1) / 2, z, w, y1 - y0, w); cbox('marble', x, y0 + .1, z, w + .08, .2, w + .08); cbox('marble', x, y1 - .07, z, w + .07, .1, w + .07)
def door(w, h, z, lit=True):
    """A panelled bronze door with glass, in a marble frame on scrolled brackets, as under the balconies."""
    for s in (-1, 1): box('marble', s * (w / 2 + .16) - .16, s * (w / 2 + .16) + .16, 0, h + .3, z - .12, z + .3); box('marble', s * (w / 2 + .55) - .2, s * (w / 2 + .55) + .2, h - .15, h + .75, z - .42, z); box('marble', s * (w / 2 + .55) - .15, s * (w / 2 + .55) + .15, h - .4, h - .15, z - .25, z)
    box('marble', -w / 2, w / 2, h, h + .3, z - .12, z + .3)

def sconce(y=9.3):
    """The big gilt brackets with crystal bowls on the canted walls."""
    ball('gold', .22, 0, y - .1, -.02, 8, 6, .7, 2.4, .5); tube('gold', (0, y, -.06), (0, y + .9, -.10), .09, .07, 8); ball('gold', .16, 0, y + 1.0, -.12, 8, 6, 1, 1.5, 1); P = [(0, y + .7 + .45 * sin(t), -.15 - .62 * (1 - cos(t)) / 1.0) for t in np.linspace(0, 2.4, 9)]
    for a, b in zip(P, P[1:]): tube('gold', a, b, .06, .05, 6)
    x, yy, z = P[-1]; tube('gold', P[-1], (0, y + .25, z), .02, .02, 5)
    with at(TR(0, y - .25, z)): lathe('gold', [(.46, .44), (.48, .5), (.44, .54)], 16); lathe('glow', [(.02, 0), (.24, .06), (.40, .24), (.45, .44)], 16)

DOORW, DOORH = 2.2, 3.35
def side(q):
    """One of the four sides under a great arch. 0 and 2 have balconies; 1 and 3 open into the naves."""
    nave = q % 2 == 1; hole = [(0, DOORW / 2, DOORH)]
    # ground storey
    for s in (-1, 1): box('ashlar', min(s * H, s * DOORW / 2), max(s * H, s * DOORW / 2), 0, NF - .35, D, D + .6)
    box('ashlar', -DOORW / 2, DOORW / 2, DOORH + .02, NF - .35, D, D + .6)
    door(DOORW - .3, DOORH, D)
    if q:                                      # closed doors
        front('wood', -1.0, 1.0, 0, DOORH, D + .25); [box('gold', x - .025, x + .025, 1.0, 1.25, D + .19, D + .25) for x in (-.1, .1)]; front('glassdark', -.85, -.15, 1.5, 3.0, D + .22); front('glassdark', .15, .85, 1.5, 3.0, D + .22); box('wood', -.02, .02, 0, DOORH, D + .2, D + .26)
    box('marble', -H, H, NF - .3, NF, D + .3, ZB if not nave else SIDE - .3)          # floor slab of the upper level
    quad('floor2', (-7.6 if nave else -4.6, NF + .012, ZK - .2), (7.6 if nave else 4.6, NF + .012, ZK - .2), (7.6 if nave else 4.6, NF + .012, (SIDE - .6) if nave else 13.5), (-7.6 if nave else -4.6, NF + .012, (SIDE - .6) if nave else 13.5), 0, 0, 5, 3.4)
    # balustrade between the columns
    with group('Room'):
        for s in (-1, 1): pedestal(s * 3.75, 9.55); balustrade('marble', min(s * 1.75, s * 3.1), max(s * 1.75, s * 3.1), NF, D + .32, 1.05, .27); box('marble', min(s * 1.3, s * 1.75), max(s * 1.3, s * 1.75), NF, NF + 1.12, D + .1, D + .55)
        box('marble', -1.3, 1.3, NF, NF + .95, D + .2, D + .45); box('marble', -1.32, 1.32, NF + .95, NF + 1.07, D + .12, D + .53)
    with group('RoofIn'):
        for s in (-1, 1):
            ionic(s * 3.75, 9.55); ionic(s * 3.75, 11.1)
            box('marble', min(s * 4.55, s * H), max(s * 4.55, s * H), YC0, YC1, D + .02, ZB); box('marble', min(s * 4.3, s * 4.55), max(s * 4.3, s * 4.55), YC0, YC1, ZK + .1, ZB)
            pts = [(s * 4.5, ZB), (s * 3.33, ZB), (s * 3.33, D + .42), (s * 4.5, D + .42), (s * 4.5, D + .02), (s * H, D + .02)]; entab(pts if s < 0 else pts[::-1]); box('marble', min(s * 3.34, s * H), max(s * 3.34, s * H), YC1, YC1 + 1.3, D + .43, ZB); box('marble', min(s * 3.34, s * H), max(s * 3.34, s * H), YC1 + 1.3, YS, D + .43, ZB)
        # the arch in its orders
        annulus('marble', YS, RK, RO, D, 1); barrel('marble', YS, RK, D, ZK + .02, 3, .1); annulus('key', YS, RI, RK, ZK + .01, 9, 45); barrel('coffer', YS, RI, ZK, ZB + (.02 if nave else .24), 9, 2.3, 45); archring('marble', 0, YS, RK - .1, RK + .06, D - .06, D + .06, 36); archring('marble', 0, YS, RI - .03, RI + .06, ZK - .05, ZK + .1, 36); archring('marble', 0, YS, RO - .12, RO + .02, D - .05, D + .1, 36)
    for s in (-1, 1): pedestal(s * 3.75, 11.1); box('marble', min(s * 4.3, s * H), max(s * 4.3, s * H), NF, YC0, D + .02, ZB)
    (nave_end if nave else balcony)(q)

def balcony(q):
    z = ZB + .2
    with group('RoofIn'):
        for s in (-1, 1): box('marble', min(s * 2.35, s * 4.6), max(s * 2.35, s * 4.6), NF, YC1 + .1, z - .01, z + .5); box('marble', min(s * 4.3, s * 4.6), max(s * 4.3, s * 4.6), NF, YS, ZB - .02, z + .1); box('marble', min(s * 2.5, s * 3.1), max(s * 2.5, s * 3.1), YC0, 13.3, z - .1, z); box('marble', min(s * 2.42, s * 3.18), max(s * 2.42, s * 3.18), 13.3, YC1 - .02, z - .16, z)
        box('marble', -2.35, 2.35, 8.95, 9.9, z + .02, z + .5); box('marble', -2.4, 2.4, 9.8, 9.92, z - .06, z + .5); balustrade('marble', -2.35, 2.35, 9.92, z + .25, 1.0, .27); box('marble', -2.35, 2.35, 13.0, YC1, z + .02, z + .5); entab([(-3.35, z), (3.35, z)][::-1], out=.8)
        box('marble', -3.4, 3.4, YC1, YS, z + .05, z + .5)
        annulus('blue', YS, 2.85, RI, z - .02, 1); annulus('cream', YS, .01, 2.86, z + .02, 1)
        for y0, y1 in ((NF, 8.95), (9.9, 13.0)): front('red', -3.4, 3.4, y0, y1, 13.9); [box('red', min(s * 3.4, s * 3.5), max(s * 3.4, s * 3.5), y0, y1, z + .5, 13.9) for s in (-1, 1)]; box('cream', -3.5, 3.5, y1 - .06 if y1 < 10 else y1 - .5, y1, z + .5, 13.95)
        box('marble', -3.5, 3.5, 9.5, 9.9, z + .5, 13.9)
        for y in (NF, 9.9): box('wood', -.6, .6, y, y + 2.3, 13.8, 13.89); [box('marble', s * .7 - .1, s * .7 + .1, y, y + 2.4, 13.76, 13.89) for s in (-1, 1)]; box('marble', -.9, .9, y + 2.4, y + 2.62, 13.72, 13.89)
        for y in (8.5, 12.3): ball('glow', .16, 0, y, 13.0, 10, 7)

def stair(x0, x1, z0, z1, y0, y1, n):
    for i in range(n): za = z0 + (z1 - z0) * i / n; box('marble', x0, x1, y0, y0 + (y1 - y0) * (i + 1) / n, za, za + (z1 - z0) / n + (.0 if i < n - 1 else 0))
def nave_end(q):
    """Two bays of a nave: granite columns, galleries, glass in the vault, the great stair and the mural above it."""
    E, XC, R = SIDE - .55, 5.1, 4.75; G = NF + 4.9; zs = (13.6, 16.6)
    for s in (-1, 1):
        for z in zs: pedestal(s * XC, z, 1.15)
        box('marble', min(s * H, s * 8), max(s * H, s * 8), NF - .3, NF, ZB, E)
    with group('RoofIn'):
        for s in (-1, 1):
            lo, hi = sorted((s * 7.6, s * 7.7)); box('red', lo, hi, NF, 12.6, ZB, E); box('cream', lo, hi, 12.6, YS, ZB, E); lo, hi = sorted((s * 5.0, s * 7.6)); box('marble', lo, hi, G - .55, G, ZB, E); box('cream', lo, hi, YC1 - .1, YC1 + .1, ZB, E)
            for z in zs: ionic(s * XC, z); box('marble', min(s * 5.75, s * 6.05), max(s * 5.75, s * 6.05), NF, YC1, z - .4, z + .4)
            m = np.array([[0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1]], float)
            with at(TR(s * 5.75, 0, 0), m): balustrade('marble', ZB, E, G, 0, 1.0, .3)
            P = [(s * 4.68, ZB), (s * 4.68, E)]; entab(P if s > 0 else P[::-1]); box('marble', min(s * 4.7, s * 5.7), max(s * 4.7, s * 5.7), YC1, YS, ZB, E)
        for s in (-1, 1): box('marble', min(s * RI, s * 7.7), max(s * RI, s * 7.7), YS, YS + 5.4, ZB + .01, ZB + .12)
        # vault with its leaded skylights
        barrel('cream', YS, R, ZB, E, 1, 1, 36); annulus('cream', YS, RI, R + .02, ZB + .02, 1)
        for zc in (13.7, 16.9): skylight(R - .05, zc, 1.1)
        for s in (0, 1):                      # pale blue recesses at the foot of the vault
            for zc in zs:
                V = []; n = 10
                for i in range(n + 1):
                    w = .8 * sqrt(max(0, 1 - (i / n) ** 2)); a = .02 + .62 * i / n; a = pi - a if s else a; V += [((R - .03) * cos(a), YS + (R - .03) * sin(a), zc - w), ((R - .03) * cos(a), YS + (R - .03) * sin(a), zc + w)]
                emit('blue', V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)], uv=[[(0, 0)] * 4] * n)
        # end wall
        z = E
        for s in (-1, 1): box('marble', min(s * 2.4, s * 5.4), max(s * 2.4, s * 5.4), NF, YC1, z, z + .3); box('marble', min(s * 2.55, s * 3.1), max(s * 2.55, s * 3.1), YC0, YC1, z - .1, z); ionic(s * 3.75, z - .5, r=.40)
        box('marble', -5.4, 5.4, YC1, YS, z + .02, z + .3); entab([(4.7, z - .1), (-4.7, z - .1)], out=.8); box('marble', -2.4, 2.4, 8.6, G, z, z + .3); balustrade('marble', -2.4, 2.4, G, z + .1, 1.0, .27); box('marble', -2.4, 2.4, 12.9, YC1, z, z + .3)
        front('red', -2.4, 2.4, G, 12.0, z + .42); front('cream', -2.4, 2.4, 12.0, 12.9, z + .42); front('wood', -.75, .75, G, G + 2.2, z + .40); front('glow', -.45, .45, G + 1.0, G + 2.0, z + .39); box('marble', -1.25, 1.25, G + 2.2, G + 2.55, z + .3, z + .41); k = q // 2; quad('letters', (1.2, G + 2.23, z + .29), (-1.2, G + 2.23, z + .29), (-1.2, G + 2.52, z + .29), (1.2, G + 2.52, z + .29), .18, 1 - (k + 1) / 3, .82, 1 - k / 3)
        front('red', -2.4, 2.4, NF, 8.6, z + .05)
        annulus('key', YS, 3.45, 4.5, z - .12, 9, 40); barrel('marble', YS, 3.45, z - .12, z + .2, 6, .1); annulus('blue', YS, 2.75, 3.46, z + .1, 1); barrel('marble', YS, 4.5, z - .12, z + .2, 6, .1); annulus('cream', YS, 4.4, R + .05, z + .0, 1)
        V = [(0, YS + .12, z + .08)] + [(2.8 * cos(pi * i / 28), YS + .12 + 2.75 * sin(pi * i / 28), z + .08) for i in range(29)]
        uv = lambda p: (.5 - p[0] / 5.75, (1 - k) / 2 + (p[1] - YS - .12) / 5.75 + .003); emit('lunette', V, [(0, i + 1, i + 2) for i in range(28)], uv=[[uv(V[0]), uv(V[i + 1]), uv(V[i + 2])] for i in range(28)])
    # the stair: one broad flight, then a branch to each side
    yl = NF + 2.45; z0, z1 = 12.9, 16.6; stair(-1.7, 1.7, z0, z1, NF, yl, 14); box('marble', -1.95, 1.95, NF, yl, z1, z1 + 1.5)
    for s in (-1, 1):
        cbox('marble', s * 1.9, NF + .65, z0 - .1, .5, 1.3, .5); V = [(s * 1.72, NF, z0), (s * 2.08, NF, z0), (s * 2.08, NF + 1.05, z0), (s * 1.72, NF + 1.05, z0), (s * 1.72, NF, z1), (s * 2.08, NF, z1), (s * 2.08, yl + .95, z1), (s * 1.72, yl + .95, z1)]; emit('marble', V, [(1, 0, 3, 2), (4, 5, 6, 7), (0, 4, 7, 3), (5, 1, 2, 6), (3, 7, 6, 2)]); cbox('marble', s * 1.9, yl + .5, z1 + .1, .45, 1.15, .45)
        n = 13
        for i in range(n): xa = 1.95 + (4.9 - 1.95) * i / n; ya = yl + (G - yl) * (i + 1) / n; box('marble', min(s * xa, s * (xa + .24)), max(s * xa, s * (xa + .24)), ya - .55, ya, z1 + .1, z1 + 1.5)
        for zz in (z1 + .1, z1 + 1.45):
            for i in range(12): xa = 2.1 + 2.7 * i / 12; ya = yl + (G - yl) * (xa - 1.95) / 2.95 + .1; lathe_at('marble', s * xa, ya, zz, [(.08, 0), (.08, .08), (.05, .12), (.1, .35), (.05, .6), (.08, .78)], 6)
            tube('marble', (s * 1.95, yl + .95, zz), (s * 4.9, G + .95, zz), .11, .11, 6); tube('marble', (s * 1.95, yl + .05, zz), (s * 4.9, G + .05, zz), .13, .13, 6)
def lathe_at(mat, x, y, z, prof, seg=12):
    with at(TR(x, y, z)): lathe(mat, prof, seg)
def skylight(R, zc, hw):
    """Leaded glass set in the curve of the vault: a long panel with rounded ends in a pale blue frame."""
    n = 28; A = .74                                     # half angle
    def w(t): e = (abs(t) - .72) / .28; return hw if e < 0 else hw * .72 * sqrt(max(0, 1 - e * e))
    def strip(mat, r, grow, dz):
        V = []; F = []; UV = []; T = sorted(set(np.linspace(-1, 1, n + 1).tolist() + [-.7201, .7201]))
        for t in T: a = pi / 2 + t * A * grow; ww = w(t) + dz; V += [(r * cos(a), YS + r * sin(a), zc - ww), (r * cos(a), YS + r * sin(a), zc + ww)]; UV.append((.5 - t / 2, .5 - w(t) / hw / 2, .5 + w(t) / hw / 2))
        for i in range(len(T) - 1): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        emit(mat, V, F, uv=[[(UV[i][0], UV[i][1]), (UV[i][0], UV[i][2]), (UV[i + 1][0], UV[i + 1][2]), (UV[i + 1][0], UV[i + 1][1])] for i in range(len(T) - 1)])
    strip('blue', R + .02, 1.045, .16); strip('skylight', R - .02, 1, 0)

STATUES = {0: 'McDOWELL', 1: 'BARKLEY', 2: 'CLAY'}     # the fourth corner has been empty since 2020
def corner(q):
    """A canted wall: marble courses, a gilt bracket lamp, a statue at its foot and a pendentive above."""
    with at(RY(pi / 4 + q * pi / 2)):
        with at(TR(0, 0, CH)):
            box('ashlar', -CW - .02, CW + .02, 0, NF - .35, 0, .5)
            with group('RoofIn'): box('ashlar', -CW - .02, CW + .02, NF, YC1, 0, .5); box('marble', -CW, CW, NF, YC0, -.06, 0); sconce(); entab([(CW, 0), (-CW, 0)])
        with group('RoofIn'): pendentive(q)
    if q in STATUES:
        with at(RY(pi / 4 + q * pi / 2), TR(0, 0, CH - 1.0)):
            cbox('cream2', 0, .1, 0, 1.55, .2, 1.45); cbox('cream2', 0, .27, 0, 1.3, .16, 1.2); cbox('cream2', 0, 1.05, 0, 1.05, 1.42, .95); cbox('cream2', 0, 1.8, 0, 1.15, .1, 1.05)
            with at(TR(0, 1.85, 0), RY(pi)): statue(STATUES[q])
def pendentive(q):
    n, m = 22, 14; V = []; F = []; UV = []; r1 = RS - .02
    for j in range(m + 1):
        h = H * j / m; r = sqrt(RS * RS - h * h); half = pi / 4 - asin(min(1, sqrt(max(0, H * H - h * h)) / r))
        for i in range(n + 1): a = half * (2 * i / n - 1); V.append((r * sin(a), YS + h, r * cos(a)))
    uv = lambda p: (.5 - p[0] / 12.4, (3 - q) / 4 + min(.997, max(.003, (p[1] - YS) / 5.2)) / 4)
    for j in range(m):
        for i in range(n): f = (j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i); F.append(f); UV.append([uv(V[k]) for k in f])
    emit('pend', V, F, uv=UV, smooth=True)

W12 = 2 * pi / 12
def drum_inside():
    """Gilt ring with its rosettes, iron-railed walk, twelve windows between pale blue pilasters, and the inner dome."""
    ring('blue', [(D + .02, RING - .02), (D - .08, RING + .05), (D - .08, RING + .2)]); ring('gold', [(D - .08, RING + .2), (D - .16, RING + .25), (D - .16, RING + .32)]); ring('blue', [(D - .16, RING + .32), (D - .22, RING + .4), (D - .22, RING + .6)]); ring('gold', [(D - .22, RING + .6), (D - .32, RING + .66), (D - .32, RING + .74)])
    ring('ring', [(D - .32, RING + .74), (D - 1.0, RING + 1.12)], 36); ring('gold', [(D - 1.0, RING + 1.12), (D - 1.08, RING + 1.14), (D - 1.08, RING + 1.2)]); ring('blue', [(D - 1.08, RING + 1.2), (D - 1.12, RING + 1.25), (D - 1.12, RING + 1.42), (D - 1.2, RING + 1.46), (D - 1.2, RING + 1.6), (D, RING + 1.6)])
    y = RING + 1.6; R = 8.5; r = D - 1.05
    ring('iron', [(r, y + 1.0), (r - .05, y + 1.0), (r - .05, y + 1.06), (r + .02, y + 1.06), (r + .02, y + 1.0)]); ring('iron', [(r, y + .1), (r - .04, y + .1), (r - .04, y + .14)])
    for k in range(216): a = 2 * pi * k / 216; big = k % 6 == 0; w = .035 if big else .011; tube('iron', (r * sin(a), y, r * cos(a)), (r * sin(a), y + 1.05, r * cos(a)), w, w, 4 if big else 3)
    ring('cream', [(R, y), (R, 28.2)]); ring('blue', [(R, 28.2), (R - .12, 28.25), (R - .12, 28.5), (R, 28.55)])
    wy0, wy1, hw = 34.9, 38.2, .66; wa = asin(hw / R)
    for k in range(12):
        c = k * W12; lathe('cream', [(R, 28.5), (R, 40.2)], 5, c + wa, c + W12 - wa); lathe('cream', [(R, 28.5), (R, wy0)], 2, c - wa, c + wa); lathe('cream', [(R, wy1), (R, 40.2)], 2, c - wa, c + wa)
        lathe('blue', [(R, 30.9), (R - .12, 30.95), (R - .16, 31.15), (R - .12, 31.3), (R, 31.35)], 6, c, c + W12)
        with at(RY(c), TR(0, 0, R * cos(wa))):
            front('window', -hw, hw, wy0, wy1, .42); [box('cream', s * hw - .02, s * hw + .02, wy0, wy1, -.02, .45) for s in (-1, 1)]; box('cream', -hw, hw, wy0 - .04, wy0, -.02, .45); box('cream', -hw, hw, wy1, wy1 + .04, -.02, .45); ball('glow', .14, 0, y + 1.5, -.12, 8, 6)
        with at(RY(c + W12 / 2), TR(0, 0, R)):
            box('blue', -.72, .72, 28.3, 31.0, -.16, .2); box('blue', -.78, .78, 30.9, 31.35, -.24, .2); box('blue', -.58, .58, 31.35, 38.5, -.16, .2); box('blue', -.66, .66, 31.35, 31.6, -.22, .2); quad('capgold', (.58, 38.5, -.17), (-.58, 38.5, -.17), (-.78, 40.0, -.34), (.78, 40.0, -.34)); [quad('capgold', (s * .58, 38.5, .1), (s * .58, 38.5, -.17), (s * .78, 40.0, -.34), (s * .78, 40.0, .1), 0, 0, .3, 1) for s in (-1, 1)]
            box('blue', -.8, .8, 40.0, 40.6, -.4, .2); front('goldband', -.95, .95, 40.6, 41.2, -.62, 2); box('blue', -.94, .94, 40.61, 41.19, -.61, .2); box('gold', -1.02, 1.02, 41.2, 41.32, -.74, .2); box('blue', -1.05, 1.05, 41.32, 41.6, -.78, .2)
    ring('blue', [(R, 40.0), (R - .22, 40.0), (R - .22, 40.6), (R - .3, 40.6)]); ring('goldband', [(R - .32, 40.6), (R - .46, 41.2)], 27); ring('gold', [(R - .46, 41.2), (R - .58, 41.22), (R - .58, 41.32)]); ring('blue', [(R - .58, 41.32), (R - .62, 41.34), (R - .62, 41.6), (R - .3, 41.62), (R - .3, 42.1)])
    # inner dome, twelve pale ribs, a ring of bulbs round the eye
    r0, y0, yt, e = R - .3, 42.1, 48.4, 1.35; T = np.linspace(0, acos(e / r0), 15); P = [(r0 * cos(t), y0 + (yt - y0) * sin(t)) for t in T]; ring('cream', P); ye = P[-1][1]
    for k in range(12):
        with at(RY((k + .5) * W12)):
            for w, o, mt in ((.42, .07, 'blue'),):
                V = []
                for (r, y_) in P: ww = w * (.35 + .65 * r / r0); V += [(-ww, y_ - o * .7, r - o), (ww, y_ - o * .7, r - o)]
                emit(mt, V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(P) - 1)], uv=[[(0, 0)] * 4] * (len(P) - 1), smooth=True)
    ring('gold', [(e + .3, ye - .12), (e + .1, ye - .2), (e - .02, ye - .05), (e - .02, ye + .15)], seg=36); ring('cream', [(e, ye + .1), (e, ye + 1.4)], seg=24); [ball('glow', .07, (e + .16) * sin(2 * pi * k / 24), ye - .24, (e + .16) * cos(2 * pi * k / 24), 6, 4) for k in range(24)]
    lathe('glow', [(e, ye + 1.4), (.01, ye + 1.42)], 24)

def outside():
    """Limestone block with its Ionic portico, the colonnaded drum, ribbed dome and lantern."""
    L = 'limestone'; TOP = 24.4
    def body(y0, y1, g):
        with group(g):
            box(L, -SIDE, SIDE, y0, y1, BACK - .02, BACK + .5)
            for s in (-1, 1): lo, hi = sorted((s * SIDE, s * (SIDE - .2))); box(L, lo, hi, y0, y1, BACK + .48, FRONT - .48)
    body(0, 6, 'Outside'); body(6, TOP, 'Roof')
    with group('Outside'): [box(L, min(s * SIDE, s * 2.0), max(s * SIDE, s * 2.0), 0, 6, FRONT - .5, FRONT) for s in (-1, 1)]; box(L, -2.0, 2.0, 4.7, 6, FRONT - .5, FRONT)
    with group('Roof'):
        box(L, -SIDE, SIDE, 6, TOP, FRONT - .5, FRONT)
        # roof deck, with a round hole for the drum
        O = 10.2; n = 48; V = []; F = []
        for i in range(n + 1):
            a = 2 * pi * i / n; ca, sa = cos(a), sin(a); k = min(SIDE / max(abs(sa), 1e-6), (FRONT if ca > 0 else -BACK) / max(abs(ca), 1e-6)); V += [(O * sa, TOP - .4, O * ca), (k * sa, TOP - .4, k * ca)]
        emit(L, V, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)])
        path = [(-SIDE, BACK), (-SIDE, FRONT), (SIDE, FRONT), (SIDE, BACK), (-SIDE, BACK)]
        sweep(L, path, [(0, 15.0), (.12, 15.0), (.12, 15.8), (.2, 15.8), (.6, 16.5), (.6, 16.8), (0, 16.9)]); sweep(L, path, [(0, 22.9), (.1, 23.0), (.35, 23.5), (.35, 23.8), (.0, 23.9)]); sweep(L, path, [(0, 5.0), (.18, 5.05), (.18, 5.5), (0, 5.6)])
        # windows along the sides and back
        for m, xs in ((RY(pi), (-15, -11, -7, 7, 11, 15)), (RY(0), (-15.4, 15.4))):
            with at(m):
                z = (FRONT if m[0, 0] > 0 else -BACK) + .03
                for x in xs:
                    for y0, y1 in ((7, 10), (11.4, 13.6)): win(x, y0, y1, z)
        for x in (-2.8, 0, 2.8):
            with at(RY(pi)): [win(x, y0, y1, -BACK + .03) for y0, y1 in ((7, 10), (11.4, 13.6))]
        with at(RY(pi)):
            for x in (-9, -5, -1.4, 1.4, 5, 9): halfcol(x, 6.3, 14.9, -BACK, .42)
        # urns at the corners
        for sx in (-1, 1):
            for z in (FRONT - 2.2, BACK + 2.2): cbox(L, sx * (SIDE - 2.2), TOP + .5, z, 3.2, 1.0, 3.2); cbox(L, sx * (SIDE - 2.2), TOP + 1.25, z, 2.0, .5, 2.0); lathe_at(L, sx * (SIDE - 2.2), TOP + 1.5, z, [(.5, 0), (.35, .3), (.75, 1.4), (.85, 2.3), (.6, 2.5), (.05, 2.6)], 12)
    # portico
    PZ = Z_IN; hw = 11.3
    with group('Outside'):
        ops = [(x, 1.3, 2.5) for x in (-4.4, 0, 4.4)] ; arcade(L, -hw, hw, 0, 4.9, ops, PZ - .6, PZ, 12)
        for s in (-1, 1): box(L, min(s * hw, s * (hw - .5)), max(s * hw, s * (hw - .5)), 0, 4.9, FRONT, PZ - .6); front('glassdark', s * 4.4 - 1.3, s * 4.4 + 1.3, 0, 3.8, PZ - .3); 
        box(L, -hw - .1, hw + .1, 4.9, 5.3, FRONT - .1, PZ + .1)
        for i in range(6): x = -9.75 + 3.9 * i; cbox(L, x, 5.75, PZ - .85, 1.5, .9, 1.5)
        for i in range(5): x = -9.75 + 3.9 * i; balustrade(L, x + .75, x + 3.15, 5.3, PZ - .5, .9, .4)
        box(L, -SIDE, SIDE, -.35, -.02, BACK - .3, PZ + .0)
    with group('Roof'):
        for i in range(6): ionic(-9.75 + 3.9 * i, PZ - .85, 6.2, 14.7, .50, L, L, 16, False)
        for x in (-7.8, -3.9, 0, 3.9, 7.8): win(x, 6.3, 9.4, FRONT + .03); win(x, 11.2, 13.2, FRONT + .03)
        box(L, -hw, hw, 14.7, 16.6, PZ - 1.5, PZ - .2); [box(L, min(s * hw, s * (hw - 1.2)), max(s * hw, s * (hw - 1.2)), 14.7, 16.6, FRONT, PZ - 1.5) for s in (-1, 1)]; box(L, -hw, hw, 16.45, 16.59, FRONT, PZ - .3); box(L, -hw - .5, hw + .5, 16.6, 17.0, FRONT, PZ + .25)
        [box(L, -hw + .3 * i * 1.6, -hw + .3 * i * 1.6 + .24, 16.3, 16.6, PZ - .2, PZ + .05) for i in range(48)]
        ax = 21.5; emit(L, [(-hw, 17.0, PZ - .5), (hw, 17.0, PZ - .5), (0, ax - .5, PZ - .5)], [(0, 1, 2)])
        for s in (-1, 1):
            V = [(s * (hw + .5), 17.0, PZ + .25), (0, ax, PZ + .25), (0, ax - .55, PZ + .25), (s * (hw - .8), 17.0, PZ + .25)]; W_ = [(x, y, FRONT - .3) for x, y, z in V]; emit(L, V + W_, [(0, 1, 2, 3), (0, 1, 5, 4), (3, 2, 6, 7)])
        for i, x in enumerate(np.linspace(-8.6, 8.6, 17)):
            t = (ax - .7 - 17.0) * (1 - abs(x) / hw); h_ = max(.5, t * .86); k = min(1.0, h_ / 2.2)
            with at(TR(x, 17.0, PZ - .38), SC(.9 + .3 * k, 1, 1)): robed(L, h_, i)
        with at(TR(0, 0, 0)): quad(L, (-hw, 17.0, FRONT), (-hw, 17.0, PZ), (0, ax, PZ), (0, ax, FRONT)); quad(L, (hw, 17.0, PZ), (hw, 17.0, FRONT), (0, ax, FRONT), (0, ax, PZ))
        # drum
        ring(L, [(10.95, TOP - .4), (10.95, 32.6), (11.2, 32.8), (11.2, 33.1), (10.7, 33.2), (10.7, 34.4), (8.95, 34.4)]); ring(L, [(9.1, 34.4), (9.1, 42.8)])
        for k in range(12):
            with at(RY(k * W12)):
                with at(TR(0, 0, 9.12)): win(0, 35.1, 39.0, .04, .75)
                for s in (-1, 1):
                    with at(RY(W12 / 2 + s * .072)): ionic(0, 10.05, 34.4, 42.7, .36, L, L, 12, False)
                with at(RY(W12 / 2)): box(L, -1.1, 1.1, 45.4, 46.65, 10.3, 10.75); box(L, -.45, .45, 46.4, 49.0, 9.0, 9.4)
                with at(TR(0, 0, 9.12)): win(0, 47.2, 48.6, .03, .7)
        ring(L, [(9.1, 42.7), (10.6, 42.7), (10.6, 43.5), (10.7, 43.5), (10.7, 44.4), (10.85, 44.4), (11.3, 45.0), (11.3, 45.3), (10.9, 45.4), (9.1, 45.4)])
        for k in range(120):
            with at(RY(2 * pi * k / 120), TR(0, 0, 0)): box(L, -.12, .12, 44.45, 44.8, 10.7, 11.1)
        for k in range(12):
            for j in range(9):
                with at(RY(k * W12 + (j - 4) * .043), TR(0, 45.5, 10.5)): lathe(L, [(.1, 0), (.06, .12), (.13, .4), (.07, .8)], 5)
        ring(L, [(10.35, 45.4), (10.65, 45.4), (10.65, 45.55), (10.35, 45.55)]); ring(L, [(10.3, 46.3), (10.7, 46.3), (10.7, 46.5), (10.3, 46.5), (10.3, 46.3)])
        ring(L, [(9.1, 45.4), (9.1, 48.9), (9.4, 49.1), (9.4, 49.4), (8.7, 49.5), (8.7, 49.8), (8.45, 49.9)])
        r0, y0, yt, e = 8.4, 49.9, 58.0, 1.6; T = np.linspace(0, acos(e / r0), 15); P = [(r0 * cos(t), y0 + (yt - y0) * sin(t)) for t in T]; ring(L, P)
        for k in range(12):
            with at(RY((k + .5) * W12)):
                for off in (-.36, .36):
                    V = []
                    for r, y in P: ww = .2 * (.3 + .7 * r / r0); c = off * (.25 + .75 * r / r0); V += [(c - ww, y, r - .02), (c - ww * .8, y + .10, r + .13), (c + ww * .8, y + .10, r + .13), (c + ww, y, r - .02)]
                    emit(L, V, [(4 * i + j, 4 * i + j + 1, 4 * i + j + 5, 4 * i + j + 4) for i in range(len(P) - 1) for j in range(3)], smooth=False)
        y = P[-1][1]
        with at(TR(0, y - .1, 0)):
            lathe(L, [(1.9, 0), (2.1, .25), (2.1, .45), (0.02, .46)], 24); lathe('iron', [(2.0, 1.2), (2.05, 1.25), (2.0, 1.3)], 24); [tube('iron', (2.0 * sin(k * pi / 12), .4, 2.0 * cos(k * pi / 12)), (2.0 * sin(k * pi / 12), 1.25, 2.0 * cos(k * pi / 12)), .02, .02, 3) for k in range(24)]
            for k in range(4):
                with at(RY(k * pi / 2 + pi / 4)): box(L, -.28, .28, .45, 3.6, .85, 1.35); [ [tube(L, (s * .42, .45, 1.35), (s * .42, 3.6, 1.35), .12, .1, 8)] for s in (-1, 1)]
            ball('glow', .28, 0, 2.0, 0, 10, 7); lathe(L, [(.02, 3.6), (1.55, 3.6), (1.55, 3.9), (1.85, 4.1), (1.85, 4.3), (1.4, 4.35), (1.2, 4.9), (.75, 5.5), (.35, 5.7), (.3, 6.0), (.12, 6.1), (.1, 6.6), (.01, 64.6 - y + .1)], 16)
def win(x, y0, y1, z, hw=.62):
    quad('glassdark', (x - hw, y0, z), (x + hw, y0, z), (x + hw, y1, z), (x - hw, y1, z)); L = 'limestone'
    for s in (-1, 1): box(L, x + s * (hw + .1) - .1, x + s * (hw + .1) + .1, y0, y1, z - .05, z + .1)
    box(L, x - hw - .25, x + hw + .25, y1, y1 + .25, z - .05, z + .16); box(L, x - hw - .25, x + hw + .25, y0 - .18, y0, z - .05, z + .16); box(L, x - .03, x + .03, y0, y1, z - .02, z + .03)
def halfcol(x, y0, y1, z, r): ionic(x, z + .1, y0, y1, r, 'limestone', 'limestone', 12, False)
def robed(mat, h, k):
    with at(SC(h, h, h)):
        lathe(mat, [(.2, 0), (.17, .25), (.13, .5), (.16, .72), (.1, .82), (.04, .85)], 9); ball(mat, .075, 0, .92, .02, 7, 5); s = -1 if k % 2 else 1; tube(mat, (s * .14, .76, 0), (s * .3, .58, .12), .05, .04, 5); tube(mat, (s * .3, .58, .12), (s * .34, .82 if k % 3 else .4, .16), .04, .03, 5)

def vestibule():
    """The way in from the north door: a marble passage under the portico and the balcony."""
    z0, z1, w = D + .6, Z_IN - .6, 1.75
    for s in (-1, 1):
        box('ashlar', min(s * w, s * (w + .3)), max(s * w, s * (w + .3)), 0, 3.5, z0, z1); box('marble', min(s * (w - .06), s * w), max(s * (w - .06), s * w), 0, .35, z0, z1); box('marble', min(s * (w - .14), s * w), max(s * (w - .14), s * w), 3.2, 3.5, z0, z1)
        for z in (11.3, 14.2, 17.1): box('marble', min(s * (w - .1), s * w), max(s * (w - .1), s * w), .35, 3.2, z - .3, z + .3)
    quad('floor2', (-w, .004, D + .02), (w, .004, D + .02), (w, .004, Z_IN), (-w, .004, Z_IN), 0, 0, 1.5, 4.6)
    for s in (-1, 1): box('serp', min(s * (w - .4), s * (w - .3)), max(s * (w - .4), s * (w - .3)), 0, .008, z0, z1)
    with group('RoofIn'), at(TR(0, 3.5, 0), SC(1, .6, 1)): barrel('cream', 0, w, z0, z1, 1, 1, 14); annulus('marble', 0, .01, w + .02, z0 + .01, 1, 14); [barrel('blue', 0, w - .04, z - .3, z + .3, 1, 1, 14) for z in (11.3, 14.2, 17.1)]
    for z in (12.7, 15.7): tube('gold', (0, 4.55, z), (0, 4.1, z), .02, .02, 5); ball('glow', .2, 0, 3.95, z, 10, 7)

DESKS = []             # the desks are in blender/furniture, placed by org.js
def desk(x, z, f):
    """A mahogany desk; the person sits against the wall side and faces Lincoln."""
    with at(TR(x, 0, z), RY(f)):               # local +z looks to the middle of the room
        cbox('wood', 0, .75, 0, 1.6, .05, .8); cbox('gold', 0, .722, 0, 1.62, .015, .82)
        for u in (-.58, .58): cbox('wood', u, .39, 0, .4, .68, .72)
        cbox('wood', 0, .48, .3, .8, .46, .04); cbox('iron', .3, .97, .1, .5, .3, .03); cbox('iron', .3, .8, .1, .14, .08, .12); quad('desktop', (.54, .83, .082), (.06, .83, .082), (.06, 1.11, .082), (.54, 1.11, .082))
        with at(TR(-.45, .775, .1)): lamp(0)
        with at(TR(0, 0, -.75)): chair()

for q in range(4):
    with at(RY(q * pi / 2)): side(q)
    corner(q)
with group('Room'):
    path = []
    for q in range(4):
        for x, z in ((-H, D), (H, D)): c, s = cos(q * pi / 2), sin(q * pi / 2); path.append((x * c + z * s, -x * s + z * c))
    path.append(path[0]); path.append(path[1]); rv = path[::-1]
    sweep('marble', rv, [(0, NF - .36), (.07, NF - .34), (.10, NF - .2), (.22, NF - .1), (.22, NF + .02), (0, NF + .03)])
    for q in range(4):                          # plinth, broken at the doors
        with at(RY(q * pi / 2)): [sweep('marble', p, [(.06, 0), (.06, .42), (0, .47)]) for p in (([(H, D), (DOORW / 2 + .2, D)]), ([(-DOORW / 2 - .2, D), (-H, D)]))]
        with at(RY(pi / 4 + q * pi / 2)): sweep('marble', [(CW, CH), (-CW, CH)], [(.06, 0), (.06, .42), (0, .47)])
quad('floor', (-10, 0, 10), (10, 0, 10), (10, 0, -10), (-10, 0, -10))
vestibule(); lincoln()
for sx in (-1, 1):                              # plain deck round the room, seen when the roof is lifted off
    for sz in (-1, 1):
        F_ = (FRONT if sz > 0 else -BACK) - .5; P = [(4.6, F_), (4.6, D + .6), (H, D + .6), (D + .6, H), (SIDE - .2, H), (SIDE - .2, F_)]; emit('cream2', [(sx * x, NF - .06, sz * z) for x, z in P], [tuple(range(6))])
for z0, z1 in ((13.4, FRONT - .5), (BACK + .5, -13.4)): emit('cream2', [(-4.6, NF - .06, z0), (4.6, NF - .06, z0), (4.6, NF - .06, z1), (-4.6, NF - .06, z1)], [(0, 1, 2, 3)])
for d_ in DESKS: desk(*d_)
with group('RoofIn'): drum_inside()
outside()
# ---------- into Blender ----------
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
MATS = dict(marble=T('Georgia marble', 'marble', rough=.3), ashlar=T('Georgia marble courses', 'ashlar', rough=.32), granite=T('Vermont granite', 'granite', rough=.22), key=T('Greek key band', 'key', rough=.4), coffer=T('Marble coffers', 'coffer', rough=.4), serp=T('Green serpentine', 'serpentine', rough=.25),
    cream=material('Cream plaster', color=(.80, .72, .50), rough=.85), blue=material('Pale blue trim', color=(.47, .60, .61), rough=.75), red=material('Burnt orange wall', color=(.40, .085, .035), rough=.85), cream2=material('Cream marble', color=(.72, .62, .47), rough=.35), gold=material('Gilding', color=(.80, .55, .20), rough=.35, metal=.85),
    gilt=T('Gilt ornament', 'gilt', rough=.45, metal=.25), pend=T('Pendentive pictures', 'pend', rough=.7), art=T('Nave murals and lettering', 'art', rough=.6),
    skylight=T('Skylight window', 'skylight', rough=.4, emit='t', strength=1.5), window=T('Drum window', 'window', rough=.4, emit='t', strength=1.8), glow=material('Lamp glow', color=(1, .80, .50), emit=True, strength=5), floor=T('Rotunda floor', 'floor', rough=.18), floor2=T('Herringbone floor', 'floor2', rough=.22),
    bronze=material('Statuary bronze', color=(.075, .05, .034), rough=.34, metal=.8), iron=material('Black iron', color=(.03, .03, .032), rough=.5, metal=.4), wood=T('Mahogany', 'wood', rough=.4), desktop=T('Screen', 'desktop', rough=.4, emit='t', strength=.4), limestone=T('Bedford limestone', 'limestone', rough=.85), glassdark=material('Dark pane', color=(.09, .11, .14), rough=.2))
NAME = dict(Room='Room', RoofIn='Roof_Inside', Roof='Roof_Outside', Outside='Outside')
tris = 0; used = set()
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{NAME[grp]}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update(); used.add(mat)
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in acc['uv'] for uv in f for c in uv])
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{NAME[grp]}_{mat}', me); bpy.context.scene.collection.objects.link(ob); t = sum(len(f) - 2 for f in acc['f']); tris += t
    if t > 6000: print('tri', grp, mat, t)
print('triangles', tris, 'meshes', len(ACC), 'materials', len(used))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'kentucky-capitol.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'kentucky-capitol.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
print('saved', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('kentucky-capitol.blend', 'kentucky-capitol.glb')])
