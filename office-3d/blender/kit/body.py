# ---------- the building ----------
H, D, YS, E = 13.0, 20.75, 32.5, 33.0      # half span of the arches; plane of the crossing arches; where vaults spring; end of the arms
RS = sqrt(H * H + D * D)                     # sphere of the pendentives
CH = (H + D) / sqrt(2); CW = (D - H) / sqrt(2)   # distance and half width of the pier faces under the dome
RING, DR0, DR1, DS = YS + H, 56.0, 72.0, 74.0    # foot of the ring, drum, spring of the dome
R0, CC, OR = 20.7, 5.0, 3.2; RR = R0 + CC; T1 = acos((OR + CC) / RR)
HALL = 10.0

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
def entablature(path):
    sweep('white', path, [(.0, 27), (.55, 27), (.55, 27.55), (.62, 27.55), (.62, 28.2), (.7, 28.2)]); sweep('egg', path, [(.72, 28.2), (.86, 28.6)], 3.2, True); sweep('frieze', path, [(.6, 28.62), (.6, 30.55)], 50, True)
    sweep('white', path, [(.86, 28.6), (.6, 28.62)]); sweep('cornice', path, [(.62, 30.55), (.95, 31.1), (1.75, 31.75)], 6.4, True); sweep('white', path, [(1.75, 31.75), (1.85, 31.75), (1.85, 32.0), (2.0, 32.0), (2.05, 32.35), (2.05, 32.5), (0, 32.5)])
def base(path): sweep('grey', path, [(.75, 0), (.75, .5), (.68, .55), (.62, .62), (.62, 1.75), (.7, 1.8), (.78, 2.1), (.1, 2.2)])
def pilaster(x, w=2.2, z=0, y0=2.2, y1=27.0, d=.5, mat='white', cap='capwhite', ch=2.9, ped=True):
    """A fluted pilaster on a wall whose face is z, standing out toward -z."""
    h = w / 2
    box(mat, x - h - .12, x + h + .12, y0, y0 + .28, z - d - .14, z); lathe_box(mat, x, w, y0 + .28, y0 + .75, z, d, .1)
    ys, ye = y0 + .75, y1 - ch; g = d * .16; f = w * .023; box(mat, x - h, x + h, ys, ye, z - d + g, z); n = 7
    for i in range(n + 1): c = x - h + f + (w - 2 * f) * i / n; box(mat, c - f, c + f, ys, ye - .1, z - d, z - d + g + .01)
    for yy in (ys, ye - .16 * w): box(mat, x - h - .004, x + h + .004, yy, yy + .16 * w, z - d - .006, z - d + g + .01)
    b, t, v = h, h * 1.27, w * .135
    for (xa, za, xb, zb, xc, zc, xd, zd, u) in ((x + b, z - d, x - b, z - d, x - t, z - d - v, x + t, z - d - v, 1), (x - b, z - d, x - b, z, x - t, z, x - t, z - d - v, .35), (x + b, z, x + b, z - d, x + t, z - d - v, x + t, z, .35)):
        quad(cap, (xa, ye, za), (xb, ye, zb), (xc, y1 - .15, zc), (xd, y1 - .15, zd), 0, 0, u, 1)
    box(mat, x - t, x + t, y1 - .15, y1, z - d - v - .02, z)
def lathe_box(mat, x, w, y0, y1, z, d, o): h = w / 2; box(mat, x - h - o, x + h + o, y0, (y0 + y1) / 2, z - d - o, z); box(mat, x - h - o / 2, x + h + o / 2, (y0 + y1) / 2, y1, z - d - o / 2, z)
def niche(cx, hw, y0, sp, z, mat='giallo', shell='white', seg=16):
    """A half-round niche behind a wall face, with a ribbed half dome."""
    with at(TR(cx, 0, z)):
        lathe(mat, [(hw, y0), (hw, sp)], seg, -pi / 2, pi / 2); emit(mat, [(-hw, y0, 0), (hw, y0, 0), (hw, y0, hw), (-hw, y0, hw)], [(0, 1, 2, 3)])
        prof = [(hw * cos(pi / 2 * i / 7), sp + hw * sin(pi / 2 * i / 7)) for i in range(8)]; prof[-1] = (.01, sp + hw); lathe(shell, prof, seg, -pi / 2, pi / 2)
        for i in range(9): a = -pi / 2 + pi * (i + .5) / 9; tube('gold', (hw * .985 * sin(a), sp, hw * .985 * cos(a)), (hw * .72 * sin(a), sp + hw * .69, hw * .72 * cos(a)), .06, .04, 5)
def column(x, y0, y1, z, r, mat='pink', cap='capgold'):
    with at(TR(x, 0, z)):
        cbox('white', 0, y0 + r * .15, 0, r * 2.7, r * .3, r * 2.7); lathe('white', [(r * 1.3, y0 + r * .3), (r * 1.32, y0 + r * .5), (r * 1.1, y0 + r * .65), (r * 1.18, y0 + r * .85), (r, y0 + r)], 16)
        lathe(mat, [(r, y0 + r), (r * 1.01, y0 + (y1 - y0) * .35), (r * .86, y1 - r * 2.3)], 16); capital(r * .86, y1 - r * 2.3, y1 - r * .2, cap); cbox('white', 0, y1 - r * .1, 0, r * 2.6, r * .2, r * 2.6)
def capital(r, y0, y1, cap): lathe(cap, [(r, y0), (r * 1.08, y0 + (y1 - y0) * .5), (r * 1.5, y1)], 16, uvfn=lambda f, i: (f * 4, (0, .5, 1)[i]))
def pediment(x, w, y, z, d, round_=False, mat='white', h=None):
    h = h or w * .22; t = w * .055; box(mat, x - w / 2, x + w / 2, y, y + t, z - d, z)
    if round_:
        R = (w * w / 4 + h * h) / 2 / h; a = asin(w / 2 / R); up = [(x - R * cos(pi / 2 - a + 2 * a * i / 12), y + t + h - R + R * sin(pi / 2 - a + 2 * a * i / 12)) for i in range(13)]
    else: up = [(x - w / 2, y + t), (x, y + t + h), (x + w / 2, y + t)]
    k = 1 - 2.6 * t / w; lo = [(x + (u - x) * k, y + t + max(0, v - y - t) * k - (t * .45 if 0 < i < len(up) - 1 else 0)) for i, (u, v) in enumerate(up)]
    for (a0, a1), (b0, b1) in zip(zip(up, up[1:]), zip(lo, lo[1:])):
        emit(mat, [(*a0, z - d), (*a1, z - d), (*b1, z - d), (*b0, z - d), (*a0, z), (*a1, z), (*b1, z), (*b0, z)], [(0, 1, 2, 3), (4, 5, 1, 0), (3, 2, 6, 7)])
    emit('mauve', [(u, v, z - d * .4) for u, v in up], [tuple(range(len(up)))])
def wings(h, mat='gold'):
    for s in (-1, 1):
        for i in range(5): a = .25 + i * .24; emit(mat, [(s * .05 * h, .74 * h, -.08 * h), (s * (.1 + .36 * sin(a + .25)) * h, (.72 + .42 * cos(a + .1)) * h, -.17 * h), (s * (.08 + .33 * sin(a + .5)) * h, (.68 + .36 * cos(a + .4)) * h, -.15 * h)], [(0, 1, 2)])

def arm_wall(w0, w1, bay, k):
    """One side wall of an arm: paired giant pilasters, an arched recess with an altar and a statue in a niche above."""
    arcade('wall', w0, w1, 0, 27, [(bay, 2.3, 8.6)], 0, .8, 14); box('white', w0, w1, 27, YS, 0, .8)
    # recess
    quad('giallo', (bay + 2.3, 0, 2.6), (bay - 2.3, 0, 2.6), (bay - 2.3, 11, 2.6), (bay + 2.3, 11, 2.6)); box('grey', bay - 2.5, bay - 2.3, 0, 11, .5, 2.6); box('grey', bay + 2.3, bay + 2.5, 0, 11, .5, 2.6); box('white', bay - 2.4, bay + 2.4, 10.9, 11, .5, 2.6)
    front('panel', bay - 1.5, bay + 1.5, 3.4, 8.2, 2.55); box('white', bay - 1.6, bay + 1.6, .4, 1.5, 1.4, 2.4); box('grey', bay - 2.1, bay + 2.1, 0, .4, .9, 2.6); box('gold', bay - 1.62, bay + 1.62, 1.5, 1.58, 1.35, 2.4)
    for s in (-1, 1): column(bay + s * 1.85, .4, 8.2, 2.0, .24, 'green' if k % 2 else 'red'); tube('gold', (bay + s * .9, 1.58, 1.9), (bay + s * .9, 2.5, 1.9), .06, .04, 6); ball('glow', .06, bay + s * .9, 2.58, 1.9, 6, 4, 1, 1.7, 1)
    pediment(bay, 4.4, 8.2, 2.5, .7, k % 2 == 0)
    archring('white', bay, 8.6, 2.3, 2.75, -.18, 0, 14); archring('gold', bay, 8.6, 2.75, 2.85, -.14, 0, 14)
    for s in (-1, 1): box('white', bay + s * 2.52 - .23, bay + s * 2.52 + .23, 2.2, 8.6, -.18, 0); box('gold', bay + s * 2.52 - .27, bay + s * 2.52 + .27, 8.5, 8.75, -.22, 0)
    with at(TR(bay, 11.0, -.15)): angel_head(.7)
    # upper niche, framed
    front('panel2', bay - 2.4, bay + 2.4, 12.6, 14.2, -.02, 3); box('white', bay - 2.0, bay + 2.0, 14.3, 14.7, -.7, 0)
    front('red', bay - 1.35, bay + 1.35, 14.7, 20.4, -.03, .5); archring('white', bay, 20.4, 1.35, 1.7, -.3, 0, 12); archring('giallo', bay, 20.4, .02, 1.35, -.06, 0, 12)
    for s in (-1, 1): box('white', bay + s * 1.52 - .18, bay + s * 1.52 + .18, 14.7, 20.4, -.3, 0)
    with at(TR(bay, 14.7, -.45), RY(pi)): figure('statue', 4.4, k)
    pediment(bay, 4.2, 22.4, 0, .55, k % 2 == 1)
def angel_head(s):
    with at(SC(s, s, s)):
        ball('gold', .33, 0, 0, -.12, 10, 8)
        for q in (-1, 1):
            for i in range(4): a = -.35 + i * .33; emit('gold', [(q * .2, -.1, -.1), (q * 1.15 * cos(a), 1.0 * sin(a), -.12), (q * 1.0 * cos(a + .3), .95 * sin(a + .3), -.05), (q * .2, .15, -.06)], [(0, 1, 2, 3)])

NAMES = ['LONGINVS', 'HELENA', 'VERONICA', 'ANDREAS']
def pier(q):
    """A crossing pier: its canted face carries one of the four great statues and a balcony for the relics."""
    with at(RY(pi / 4), TR(0, 0, CH)):
        arcade('wall', -CW, CW, 0, 14.2, [(0, 2.35, 9.2)], 0, .5, 14); arcade('wall', -CW, CW, 14.2, 27, [(0, 1.9, 21.2)], 0, .5, 14); box('white', -CW, CW, 27, YS, 0, .5)
        niche(0, 2.35, 2.6, 9.2, .4, 'giallo'); box('white', -2.35, 2.35, 0, 2.6, .05, .5); box('white', -1.5, 1.5, 2.2, 3.7, -.55, 1.5); box('gold', -1.55, 1.55, 3.55, 3.72, -.6, 1.5); front('panel', -1.2, 1.2, 2.35, 3.45, -.57)
        with at(TR(0, 3.7, .35), RY(pi)): figure('statue', 5.0, (2, 4, 5, 3)[q])
        if q == 0: tube('bronze', (-1.75, 3.7, -.3), (-1.35, 9.4, -.2), .05, .04, 6)
        if q == 1: tube('bronze', (1.5, 3.7, -.1), (1.5, 9.0, 0), .09, .09, 6); tube('bronze', (.7, 7.9, 0), (2.2, 7.9, 0), .09, .09, 6)
        if q == 3: tube('wood', (-1.7, 3.8, .7), (1.5, 8.9, .9), .16, .16, 6); tube('wood', (1.7, 3.8, .7), (-1.5, 8.9, .9), .16, .16, 6)
        archring('white', 0, 9.2, 2.35, 2.75, -.2, 0, 14); archring('gold', 0, 9.2, 2.75, 2.86, -.15, 0, 14)
        for s in (-1, 1): box('white', s * 2.55 - .2, s * 2.55 + .2, 2.2, 9.2, -.2, 0); box('gold', s * 2.55 - .24, s * 2.55 + .24, 9.05, 9.3, -.24, 0)
        with at(TR(0, 11.9, -.2)): angel_head(.75)
        box('white', -2.9, 2.9, 13.0, 13.9, -.1, 0); front('red', -2.6, 2.6, 13.1, 13.8, -.12, 1)
        # relic balcony with its twisted columns
        box('white', -2.9, 2.9, 14.2, 14.6, -1.5, .2)
        for s in (-1, 0, 1): box('white', s * 2.2 - .2, s * 2.2 + .2, 13.3, 14.2, -1.1, 0)
        balustrade('white', -2.8, 2.8, 14.6, -1.3, 1.15, .32); niche(0, 1.9, 14.6, 21.2, .4, 'grey')
        for s in (-1, 1): twisted(s * 1.55, 14.6, 20.4, -.1, .2, 'white', 4); box('white', s * 1.55 - .35, s * 1.55 + .35, 20.4, 21.1, -.45, .3)
        front('gold', -1.05, 1.05, 15.4, 19.0, 1.7); front('mauve', -.9, .9, 15.55, 18.85, 1.68)
        with at(TR(0, 15.3, 1.3), RY(pi)): figure('statue', 3.0, (q + 1) % 6); wings(3.0)
        pediment(0, 4.6, 23.2, 0, .8, q % 2 == 0)
        for s in (-1, 1): pilaster(s * (CW - 1.22), 1.9)
    for k, m in enumerate(((RY(pi / 2), TR(0, 0, H)), (TR(0, 0, H),))):
        with at(*m):
            s = -1 if k == 0 else 1; bay = s * 27.0; arm_wall(min(s * D, s * E), max(s * D, s * E), bay, q * 2 + k)
            for x in (22.2, 31.6): pilaster(s * x, 2.2)
    path = [(H, E), (H, D), (D, H), (E, H)]; entablature(path[::-1]); base([(H, 29.35), (H, E)]); base([(H, D), (H, 24.65)]); base([(E, H), (29.35, H)]); base([(24.65, H), (D, H)])
    with at(RY(pi / 4), TR(0, 0, CH)): base([(-2.8, 0), (-CW, 0)]); base([(CW, 0), (2.8, 0)])
    with group('Roof'): pendentive(q)
    X_ = E + 3.0; slab('white', [(H + .02, X_), (H + .02, D), (D, H + .02), (X_, H + .02), (X_, X_)][::-1], YS + .01, YS + .04)

def pendentive(q):
    n, m = 22, 14; V = []; F = []; UV = []
    for j in range(m + 1):
        h = H * j / m; r = sqrt(RS * RS - h * h); half = pi / 4 - asin(min(1, sqrt(max(0, H * H - h * h)) / r))
        for i in range(n + 1): a = pi / 4 + half * (2 * i / n - 1); V.append((r * sin(a), YS + h, r * cos(a)))
    W = 17.0; cy = YS + 7.9
    def uv(p): lx = (p[0] - p[2]) / sqrt(2); return (.5 - lx / W, .5 + (p[1] - cy) * 1.14 / W)
    for j in range(m):
        for i in range(n): f = (j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i); F.append(f); UV.append([uv(V[k]) for k in f])
    emit(f'pend{q % 2}', V, F, uv=UV, smooth=True)
    def on(lx, y, o=.12): h = y - YS; r = sqrt(RS * RS - h * h) - o; z = sqrt(max(0, r * r - lx * lx)); return ((lx + z) / sqrt(2), y, (z - lx) / sqrt(2))
    for rad, t, mt in ((3.55, .1, 'gold'), (4.6, .1, 'gold')):
        c = [on(rad * cos(2 * pi * i / 40), cy + rad * sin(2 * pi * i / 40) / 1.14) for i in range(41)]
        for a, b in zip(c, c[1:]): tube(mt, a, b, t, t, 6)
    p = on(0, RING - .75, .4); a = pi / 4
    with at(TR(*p), RY(a)): angel_head(1.5)

def vaults():
    n = 13
    for q in range(4):
        with at(RY(q * pi / 2)):
            V = []; F = []; UV = []; rows = 4; z0 = D + 1.1; seg = 39
            for i in range(seg + 1):
                a = pi * i / seg
                for z in (z0, E): V.append((H * cos(a), YS + H * sin(a), z))
            for i in range(seg): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)); u0, u1 = i / 3, (i + 1) / 3; UV.append([(0, u0), (rows, u0), (rows, u1), (0, u1)])
            emit('coffer', V, F, uv=UV, smooth=True)
            if True:
                for r0, r1, za, zb, mt in ((H - .35, H, D - .1, D + 1.1, 'white'), (H - .42, H - .3, D + .1, D + .28, 'gold'), (H - .42, H - .3, D + .75, D + .93, 'gold'), (H, H + .5, D - .3, D, 'white')): archring(mt, 0, YS, r0, r1, za, zb, 40)
                V = []; F = []; UV = []
                for i in range(41): a = pi * i / 40; V += [((H + .06) * cos(a), YS + (H + .06) * sin(a), D - .32), ((H + .62) * cos(a), YS + (H + .62) * sin(a), D - .36)]
                for i in range(40): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)); UV.append([(i / 40 * 12, 0), (i / 40 * 12, 1), ((i + 1) / 40 * 12, 1), ((i + 1) / 40 * 12, 0)])
                emit('egg', V, F, uv=UV)

def arc(r, a0, a1, n, cz): return [(r * sin(a0 + (a1 - a0) * i / n), cz + r * cos(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
def apse(q):
    with at(TR(0, 0, E)):
        lathe('wall', [(H, 0), (H, YS)], 48, -pi / 2, pi / 2)
        P = arc(H, pi / 2, -pi / 2, 36, 0); entablature(P); base(P)
        with group('Roof'):
            prof = [(max(.02, H * cos(pi / 2 * i / 10)), YS + H * sin(pi / 2 * i / 10)) for i in range(11)]; lathe('coffer', prof, 48, -pi / 2, pi / 2, uvfn=lambda f, i: (f * 13, i * .5))
            for i in range(7):
                a = -pi / 2 + pi * i / 6; c = [((H - .12) * cos(t) * sin(a), YS + (H - .12) * sin(t), (H - .12) * cos(t) * cos(a)) for t in np.linspace(0, pi / 2 * .97, 11)]
                for u, v in zip(c, c[1:]): tube('white', u, v, .32, .26, 6)
            archring('white', 0, YS, H - .4, H, -.6, .3, 40)
        for a in (-80, -58, -20, 20, 58, 80):
            if q == 2 and abs(a) == 20: a *= 1.25
            with at(RY(radians(a)), TR(0, 0, H - .04)): pilaster(0, 1.9)
        for a in (-39, 39) + (() if q == 2 else (0,)):
            with at(RY(radians(a)), TR(0, 0, H - .25)):
                k = q + (a > 0); front('panel', -1.7, 1.7, 2.6, 4.6, -.05, 2); front('red' if a else 'green', -1.6, 1.6, 5.0, 11.4, -.05, .7); box('white', -2.1, 2.1, 4.6, 5.0, -1.2, .3)
                for s in (-1, 1): column(s * 1.75, 5.0, 11.6, -.5, .3, 'pink')
                pediment(0, 4.6, 11.6, .2, 1.1, k % 2 == 0)
                with at(TR(0, 5, -.6), RY(pi)): figure('statue', 4.6, k + 1)
                box('white', -1.6, 1.6, 15.4, 22.6, -.3, .3); front('window', -1.3, 1.3, 15.7, 22.3, -.32); pediment(0, 4.0, 22.8, .2, .8, k % 2 == 1)
        if q == 2: cathedra()

def cathedra():
    """Bernini's throne of St. Peter: four Doctors carry the bronze chair under the golden glory and the dove window."""
    with at(TR(0, 0, H - .3)):
        box('grey', -5, 5, 0, .3, -5.5, 0); box('grey', -4.4, 4.4, .3, .6, -4.8, 0); box('red', -3.2, 3.2, .6, 4.6, -1.6, 0); box('white', -3.4, 3.4, 4.6, 5.0, -1.8, 0); box('white', -1.9, 1.9, .6, 1.8, -4.2, -3.0); box('gold', -1.95, 1.95, 1.8, 1.9, -4.25, -2.95)
        for x, z in ((-3.0, -2.6), (3.0, -2.6), (-1.7, -1.4), (1.7, -1.4)):
            with at(TR(x, 4.6 if abs(x) < 2 else 2.4, z), RY(pi)): figure('bronze', 5.0, 2 if x < 0 else 1)
            if abs(x) > 2: box('red', x - .9, x + .9, .6, 2.4, z - .9, z + .9)
        box('bronze', -1.2, 1.2, 8.8, 9.2, -2.6, -.8); box('gold', -1.2, 1.2, 9.2, 12.6, -1.0, -.8); front('mauve', -.9, .9, 9.6, 12.2, -1.03); pediment(0, 2.6, 12.6, -.8, .3, True, 'gold')
        for s in (-1, 1):
            box('gold', s * 1.2 - .12, s * 1.2 + .12, 9.2, 10.6, -2.6, -.8); box('bronze', s * 1.1 - .12, s * 1.1 + .12, 7.2, 8.8, -2.5, -2.2)
            with at(TR(s * 1.7, 11.0, -1.2), RY(pi)): figure('gold', 1.7, 4, False); wings(1.7)
        cy = 18.6
        for r, c in ((5.2, 0),):
            for i in range(72):
                a = 2 * pi * i / 72; L = 3.6 + 2.4 * (i % 3 == 0) + 1.2 * (i % 2); w = .055
                emit('gold', [(2.1 * cos(a - w), cy + 2.6 * sin(a - w), -.5), (2.1 * cos(a + w), cy + 2.6 * sin(a + w), -.5), ((2.1 + L) * cos(a), cy + (2.6 + L) * sin(a), -.75)], [(0, 1, 2)])
        rng = np.random.default_rng(5)
        for i in range(70): a = rng.uniform(0, 2 * pi); r = rng.uniform(2.3, 4.0); ball('gold', rng.uniform(.3, .62), r * cos(a), cy + r * 1.18 * sin(a), -.7 - rng.uniform(0, .4), 7, 5)
        for i in range(16):
            a = 2 * pi * i / 16 + .2; r = 3.5 + .8 * (i % 2)
            with at(TR(r * cos(a), cy + r * 1.15 * sin(a) - .6, -1.2), RY(pi)): figure('gold', 1.35, i, False); wings(1.35)
        V = [(0, cy, -.55)] + [(2.15 * cos(2 * pi * i / 40), cy + 2.65 * sin(2 * pi * i / 40), -.55) for i in range(40)]; f = [(0, 1 + i, 1 + (i + 1) % 40) for i in range(40)]
        emit('dove', V, f, uv=[[(.5 - V[k][0] / 4.3, .5 + (V[k][1] - cy) / 5.3) for k in g] for g in f])

def entrance():
    """The end toward the hallway: bronze-framed door, inscription and a great lunette window."""
    with at(TR(0, 0, E)):
        arcade('wall', -H, H, 0, 27, [(0, 2.2, 5.2)], 0, 2.4, 14); box('white', -H, H, 27, YS - .02, 0, 2.39); box('white', -H, H, YS + .01, YS + .04, 0, 3)
        entablature([(H, 0), (-H, 0)]); base([(H, 0), (2.7, 0)]); base([(-2.7, 0), (-H, 0)])
        archring('giallo', 0, 5.2, 2.2, 2.7, -.25, 0, 14); archring('gold', 0, 5.2, 2.7, 2.82, -.18, 0, 14)
        for s in (-1, 1):
            box('giallo', s * 2.45 - .25, s * 2.45 + .25, 0, 5.2, -.25, 0); column(s * 3.5, 1.0, 9.6, -.9, .42, 'pink'); box('white', s * 3.5 - .65, s * 3.5 + .65, 0, 1.0, -1.5, 0)
            for x in (6.4, 11.4): pilaster(s * x, 2.1)
            front('panel', s * 8.9 - 1.1, s * 8.9 + 1.1, 3, 8, -.03); front('panel2', s * 8.9 - 1.1, s * 8.9 + 1.1, 9, 14, -.03); front('panel', s * 8.9 - 1.1, s * 8.9 + 1.1, 15, 20, -.03)
        box('white', -4.4, 4.4, 9.6, 10.4, -1.6, 0); pediment(0, 9.2, 10.4, 0, 1.6, True)
        with at(TR(0, 8.6, -.25)): angel_head(.8)
        box('white', -3.4, 3.4, 14.6, 23.6, -.35, 0); front('window', -2.9, 2.9, 15.1, 23.1, -.37, 2); pediment(0, 7.6, 24, 0, .9)
        with group('Roof'):
            archring('window', 0, YS, .02, 8.2, -.05, .1, 24); archring('white', 0, YS, 8.2, H + .1, 0, .6, 32); archring('gold', 0, YS, 8.2, 8.5, -.15, 0, 32)
            for i in range(1, 8): a = pi * i / 8; tube('white', (.5 * cos(a), YS + .5 * sin(a), -.1), (8.2 * cos(a), YS + 8.2 * sin(a), -.1), .16, .16, 6)
            archring('white', 0, YS, 4.2, 4.5, -.2, 0, 24)
    # the short hallway to the reading room
    z0, z1 = E + 2.4, E + 2.4 + HALL
    for s in (-1, 1):
        with at(RY(s * pi / 2), TR(0, 0, 3)):
            a, b = sorted((-s * z0, -s * z1)); box('white', a, b, 0, 4.6, 0, .4); m = (a + b) / 2
            for i in range(4): x = a + 1.4 + (HALL - 2.8) * i / 3; pilaster(x, .55, 0, .6, 4.1, .14, 'white', 'capgold', .55)
            for i in range(3): x = a + 1.4 + (HALL - 2.8) * (i + .5) / 3; front('panel' if i % 2 else 'panel2', x - .8, x + .8, 1.0, 3.6, -.03)
            box('grey', a, b, 0, .6, -.16, 0); box('white', a, b, 4.1, 4.3, -.2, 0); quad('rinceau', (b, 4.3, -.12), (a, 4.3, -.12), (a, 4.6, -.12), (b, 4.6, -.12), 0, 0, 8, 1); box('white', a, b, 4.6, 4.75, -.35, .4)
    quad('floor2', (-3, .005, z0 - 2.4), (3, .005, z0 - 2.4), (3, .005, z1), (-3, .005, z1), 0, 0, 2, 4)
    with group('Roof'):
        V = []; F = []; UV = []
        for i in range(25): a = pi * i / 24; V += [(3 * cos(a), 4.75 + 3 * sin(a), z0), (3 * cos(a), 4.75 + 3 * sin(a), z1)]
        for i in range(24): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)); UV.append([(0, i / 24 * 9), (10, i / 24 * 9), (10, (i + 1) / 24 * 9), (0, (i + 1) / 24 * 9)])
        emit('coffer', V, F, uv=UV, smooth=True); archring('white', 0, 4.75, .02, 3.05, z0, z0 + .05, 20)
    with group('Roof'):
        for i in range(16): a, c = pi * i / 16, pi * (i + 1) / 16; quad('lead', (3.42 * cos(a), 4.75 + 3.42 * sin(a), z0), (3.42 * cos(a), 4.75 + 3.42 * sin(a), z1), (3.42 * cos(c), 4.75 + 3.42 * sin(c), z1), (3.42 * cos(c), 4.75 + 3.42 * sin(c), z0))
    for i in range(3):
        z = z0 + 2 + i * 3; tube('gold', (0, 7.6, z), (0, 5.4, z), .02, .02, 5); lathe_at('gold', 0, 5.0, z, [(.02, .4), (.3, .3), (.34, .22), (.05, 0)]); ball('glow', .17, 0, 5.36, z, 8, 6)
def lathe_at(mat, x, y, z, prof, seg=12):
    with at(TR(x, y, z)): lathe(mat, prof, seg)

def ring(mat, prof, rep=None, seg=96, smooth=True, flip=True):
    L = np.r_[0, np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)])]; L = L / L[-1]
    if rep: lathe(mat, prof, seg, smooth=smooth, uvfn=lambda f, i: ((-f if flip else f) * rep, L[i]))
    else: lathe(mat, prof, seg, smooth=smooth)
def drum():
    ring('white', [(D, RING - .05), (D - .35, RING), (D - .35, RING + .5), (D, RING + .6)]); ring('egg', [(D - .4, RING + .45), (D - .2, RING + .95)], 40)
    ring('white', [(D, RING + .9), (D - .05, RING + 1.1)]); ring('tves', [(D - .02, RING + 1.1), (D - .02, RING + 3.6)], 1); ring('white', [(D, RING + 3.6), (D - .3, RING + 3.7), (D - .3, RING + 4.0)])
    ring('modil', [(D - .3, RING + 4.0), (D - .55, RING + 5.0), (D - 1.5, RING + 5.7)], 18); ring('white', [(D - 1.5, RING + 5.7), (D - 1.7, RING + 5.8), (D - 1.7, RING + 6.2), (D - 1.8, RING + 6.3), (D - 1.8, RING + 6.5), (D, RING + 6.5)]); ring('gold', [(D - 1.72, RING + 5.95), (D - 1.76, RING + 6.05), (D - 1.72, RING + 6.15)])
    for k in range(144):                      # railing of the walk inside the dome
        a = 2 * pi * k / 144; tube('gold', ((D - 1.65) * sin(a), RING + 6.5, (D - 1.65) * cos(a)), ((D - 1.65) * sin(a), RING + 7.5, (D - 1.65) * cos(a)), .025, .025, 4)
    ring('gold', [(D - 1.7, RING + 7.45), (D - 1.6, RING + 7.45), (D - 1.6, RING + 7.55), (D - 1.7, RING + 7.55), (D - 1.7, RING + 7.45)])
    ring('mauve', [(D, RING + 6.5), (D, 54.2)]); ring('white', [(D, 54.2), (D - .4, 54.3), (D - .4, 55.6), (D - .5, 55.7), (D - .5, 56), (D, 56)])
    hw = 1.45; wa = asin(hw / D); s16 = 2 * pi / 16
    for k in range(16):
        c = k * s16
        lathe('mauve', [(D, 56), (D, DR1)], 6, c + wa, c + s16 - wa); lathe('mauve', [(D, 56), (D, 58.4)], 3, c - wa, c + wa); lathe('mauve', [(D, 64.4), (D, DR1)], 3, c - wa, c + wa)
        with at(RY(c), TR(0, 0, D - .16)):
            front('window', -hw, hw, 58.4, 64.4, 1.1)
            for s in (-1, 1): box('white', s * hw - .04, s * hw + .04, 58.4, 64.4, .1, 1.1); box('white', s * (hw + .3) - .3, s * (hw + .3) + .3, 57.6, 65.0, -.3, .3); box('gold', s * (hw + .06) - .06, s * (hw + .06) + .06, 58.4, 64.4, -.34, 0)
            box('white', -hw, hw, 58.3, 58.4, .1, 1.1); box('white', -hw, hw, 64.4, 64.5, .1, 1.1); box('white', -2.1, 2.1, 57.1, 57.6, -.45, .3); box('white', -hw - .3, hw + .3, 64.4, 65.0, -.3, .3); box('gold', -hw, hw, 64.4, 64.52, -.34, 0); pediment(0, 4.9, 65.2, .2, .95, k % 2 == 0)
        with at(RY(c + s16 / 2), TR(0, 0, D - .1)):
            box('grey', -.42, .42, 56, 69, -.12, .2); box('white', -2.0, 2.0, 69, 69.9, -.62, .3); box('white', -2.1, 2.1, 70.0, 70.1, -.7, .3); front('rinceau', -2.0, 2.0, 70.1, 71, -.6, 3); box('white', -2.0, 2.0, 70.1, 71, -.58, .3); box('white', -2.35, 2.35, 71, 72, -1.05, .3)
            for s in (-1, 1): pilaster(s * 1.1, 1.25, 0, 56, 69, .38, 'white', 'capgold', 1.7)
    ring('white', [(D, 69), (D - .3, 69), (D - .3, 69.9), (D - .4, 70.0)]); ring('rinceau', [(D - .25, 70.1), (D - .25, 71)], 46); ring('cornice', [(D - .3, 71), (D - .9, 71.9)], 32); ring('white', [(D - .9, 71.9), (D - 1.0, 72), (D - 1.0, 72.4), (D - .2, 72.5), (D - .2, 73.8), (D - .5, 73.9), (D - .5, 74.05), (R0, 74.05)])
def dome_inside():
    n = 26; T = np.linspace(0, T1, n + 1); w = 2 * pi / 16; A = []
    for k in range(16):
        c = (k - .5) * w                    # centre of a rib
        A += [(c - w * .165, 0), (c - w * .15, .38), (c + w * .15, .38), (c + w * .165, 0), (c + w * .33, 0), (c + w * .5, 0), (c + w * .67, 0)]
    A.append((A[0][0] + 2 * pi, 0)); V = []; F = []; UV = []; m = n + 1
    for a, up in A:
        for t in T: o = up * (1 if t < T1 * .855 else 0); r = (RR - o) * cos(t) - CC; V.append((r * sin(-a), DS + (RR - o) * sin(t), r * cos(a)))
    for j in range(len(A) - 1):
        for i in range(n): f = (j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i); F.append(f); u0, u1 = [(A[q][0] + pi / 16) / (2 * pi) for q in (j, j + 1)]; UV.append([(u0, i / n), (u0, (i + 1) / n), (u1, (i + 1) / n), (u1, i / n)])
    emit('dome', V, F, uv=UV, smooth=True)
    y = DS + RR * sin(T1); LT = 117.5
    ring('white', [(OR, y), (OR - .1, y + .1), (OR - .1, y + .9), (OR, y + 1)], seg=32); lathe('white', [(OR, y + 1), (OR, LT - 8)], 32)
    for k in range(16):
        with at(RY(k * pi / 8), TR(0, 0, OR)): front('window', -.4, .4, y + 2, LT - 9.5, -.03); tube('white', (.63, y + 1, -.05), (.63, LT - 8.6, -.05), .13, .13, 6)
    ring('cornice', [(OR, LT - 8.6), (OR - .35, LT - 8)], 5, 32); prof = [(max(.02, OR * cos(t)), LT - 8 + OR * 1.0 * sin(t)) for t in np.linspace(0, pi / 2, 9)]
    lathe('father', prof, 32, uvfn=lambda f, i: (.5 - .5 * (1 - i / 8) * sin(f * 2 * pi), .5 - .5 * (1 - i / 8) * cos(f * 2 * pi)))

def twisted(x, y0, y1, z, r, mat='bronze', turns=5, gold=True):
    """A Solomonic column: the shaft winds round its axis, with a gilt laurel spiral."""
    h = y1 - y0; ped = r * 1.0; ch = r * 2.4; a0, a1 = y0 + ped, y1 - ch; n = turns * 12; seg = 14; V = []; F = []; UV = []
    with at(TR(x, 0, z)):
        cbox('gold' if mat == 'bronze' else mat, 0, y0 + ped * .2, 0, r * 2.9, ped * .4, r * 2.9); lathe('gold', [(r * 1.35, y0 + ped * .4), (r * 1.4, y0 + ped * .6), (r * 1.15, y0 + ped * .75), (r * 1.1, a0)], 14)
        for i in range(n + 1):
            t = i / n; p = 2 * pi * turns * t; rr = r * (1 - .1 * t); e = min(1, t * 8, (1 - t) * 8); cx, cz = .3 * r * e * cos(p), .3 * r * e * sin(p)
            for j in range(seg + 1): b = 2 * pi * j / seg; q = rr * (1 + .1 * cos(b - p)); V.append((cx + q * sin(b), a0 + (a1 - a0) * t, cz + q * cos(b)))
        for i in range(n):
            for j in range(seg): k = i * (seg + 1) + j; F.append((k, k + 1, k + seg + 2, k + seg + 1)); UV.append([(j / seg, i / 6), ((j + 1) / seg, i / 6), ((j + 1) / seg, (i + 1) / 6), (j / seg, (i + 1) / 6)])
        emit(mat, V, F, uv=UV, smooth=True)
        if gold and mat == 'bronze':
            c = []
            for i in range(n * 2 // 3, n + 1): t = i / n; p = 2 * pi * turns * t; c.append((1.3 * r * cos(p + pi), a0 + (a1 - a0) * t, 1.3 * r * sin(p + pi)))
            c2 = [((.3 * cos(2 * pi * turns * i / n) + 1.02 * cos(2 * pi * turns * i / n + 2.6)) * r, a0 + (a1 - a0) * i / n, (.3 * sin(2 * pi * turns * i / n) + 1.02 * sin(2 * pi * turns * i / n + 2.6)) * r) for i in range(3, n - 2)]
            for i, (p, q) in enumerate(zip(c2, c2[1:])): tube('gold', p, q, r * .07, r * .07, 5); ball('gold', r * .13, *p, 6, 4) if i % 2 else None
        capital(r * .95, a1, y1 - r * .15, 'capgold'); cbox('gold', 0, y1 - r * .07, 0, r * 2.7, r * .15, r * 2.7)
def baldachin():
    X, Z = 5.2, 4.6
    for i in range(6): box('white' if i % 2 else 'grey', -9 + i * .5, 9 - i * .5, i * .17, (i + 1) * .17, -8 + i * .5, 8 - i * .5)
    y = 1.02; box('white', -2.6, 2.6, y, y + 1.05, -1.2, 1.2); box('white', -2.8, 2.8, y + 1.05, y + 1.2, -1.35, 1.35); front('panel2', -2.4, 2.4, y + .1, y + .95, -1.22, 4); box('gold', -2.4, 2.4, y + 1.2, y + 1.35, -.9, -.6)
    for x in (-2, -1.3, -.65, .65, 1.3, 2): tube('gold', (x, y + 1.35, -.75), (x, y + 2.2, -.75), .06, .035, 6); ball('glow', .05, x, y + 2.28, -.75, 6, 4, 1, 1.8, 1)
    tube('gold', (0, y + 1.35, -.75), (0, y + 3.0, -.75), .05, .05, 6); tube('gold', (-.4, y + 2.5, -.75), (.4, y + 2.5, -.75), .05, .05, 6)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * X, sz * Z; box('white', x - 1.35, x + 1.35, y, y + .4, z - 1.35, z + 1.35); box('white', x - 1.15, x + 1.15, y + .4, y + 2.7, z - 1.15, z + 1.15); box('white', x - 1.32, x + 1.32, y + 2.7, y + 3.0, z - 1.32, z + 1.32)
            for a in range(4):
                with at(TR(x, 0, z), RY(a * pi / 2)): cbox('gold', 0, y + 1.6, 1.17, 1.1, 1.4, .05); cbox('giallo', 0, y + 1.6, 1.2, .8, 1.1, .04); [ball('gold', .13, u, y + v, 1.24, 6, 5, 1, 1.4, .5) for u, v in ((-.2, 1.85), (.2, 1.85), (0, 1.4))]
            twisted(x, y + 3.0, 16.2, z, .78)
            box('bronze', x - 1.1, x + 1.1, 16.2, 18.0, z - 1.1, z + 1.1); box('gold', x - 1.3, x + 1.3, 18.0, 18.2, z - 1.3, z + 1.3); box('bronze', x - 1.55, x + 1.55, 18.2, 18.6, z - 1.55, z + 1.55); box('gold', x - 1.65, x + 1.65, 18.6, 18.75, z - 1.65, z + 1.65)
            with at(TR(x + sx * .3, 18.75, z + sz * .3), RY(math.atan2(sx, sz))): figure('bronzegold', 3.5, 4); wings(3.5)
    for (x0, x1, z0, z1) in ((-X, X, Z, Z), (-X, X, -Z, -Z), (X, X, -Z, Z), (-X, -X, -Z, Z)):       # cornice and hanging valance with bees
        L = math.hypot(x1 - x0, z1 - z0); a = 0 if z0 == z1 else pi / 2; s = z0 if a == 0 else x0
        with at(TR((x0 + x1) / 2, 0, (z0 + z1) / 2), RY(a)):
            box('bronze', -L / 2 + 1, L / 2 - 1, 18.2, 18.6, -.9, .9); box('gold', -L / 2 + 1, L / 2 - 1, 18.6, 18.75, -1.0, 1.0); box('gold', -L / 2 + 1, L / 2 - 1, 17.9, 18.2, -.7, .7); n = int((L - 2.2) / .95); w = (L - 2.2) / n
            for i in range(n):
                c = -L / 2 + 1.1 + (i + .5) * w
                for zz in (-.62, .62):
                    q = .46 * w; prism('bronze', [(c - q, 17.9), (c - q, 16.5), (c, 16.05), (c + q, 16.5), (c + q, 17.9)][::-1], zz - .04, zz + .04)
                    for u, v, r in ((0, 17.1, .15), (-.17, 17.22, .1), (.17, 17.22, .1), (0, 16.15, .1)): ball('gold', r, c + u, v, zz + (.07 if zz > 0 else -.07), 6, 4, 1, 1.35, .6)
                    tube('gold', (c - q, 16.5, zz), (c, 16.05, zz), .045, .045, 5); tube('gold', (c, 16.05, zz), (c + q, 16.5, zz), .045, .045, 5)
    box('bronzegold', -X, X, 18.1, 18.2, -Z, Z)
    for i in range(24): a = 2 * pi * i / 24; emit('gold', [(.9 * cos(a - .1), 17.98, .9 * sin(a - .1)), (.9 * cos(a + .1), 17.98, .9 * sin(a + .1)), (3.4 * cos(a), 18.0, 3.4 * sin(a))], [(0, 1, 2)])
    ball('statue', .5, 0, 17.8, 0, 10, 6, 2.2, .35, .8)
    for sx in (-1, 1):                       # the four great scrolls and the crown
        for sz in (-1, 1):
            pts = [(1.0, 18.7), (1.02, 19.6), (.92, 20.8), (.72, 21.9), (.5, 22.9), (.36, 23.8), (.3, 24.7), (.34, 25.2)]; c = [np.array((sx * X * f, y_, sz * Z * f)) for f, y_ in pts]
            for k_, (p, q) in enumerate(zip(c, c[1:])): tube('bronze', p, q, .55 - .035 * k_, .52 - .035 * k_, 8); o = np.array((sx * .33, .25, sz * .33)); tube('gold', p + o, q + o, .13, .13, 6)
            for k_ in range(9): t = k_ / 8 * (len(c) - 1); i = min(int(t), len(c) - 2); p = c[i] + (c[i + 1] - c[i]) * (t - i); ball('gold', .3, *(p + np.array((sx * .4, .25, sz * .4))), 6, 5, 1, 1.3, 1)
            with at(TR(*c[0])): ball('gold', .62, 0, 0, 0, 10, 6, 1, 1, 1)
    box('bronze', -2.0, 2.0, 24.7, 25.1, -1.8, 1.8); box('gold', -2.1, 2.1, 25.1, 25.25, -1.9, 1.9); lathe('gold', [(1.5, 25.25), (1.1, 25.8), (.7, 26.1)], 16); ball('gold', .75, 0, 26.6, 0, 16, 10); box('gold', -.1, .1, 27.2, 28.74, -.1, .1); box('gold', -.5, .5, 27.95, 28.15, -.1, .1)
def confessio():
    """The marble rail round the front of the altar, with its ever-burning lamps."""
    n = 40; R = 6.4; c = 8.2
    for i in range(n):
        a0, a1 = -pi / 2 * .84 + pi * .84 * i / n, -pi / 2 * .84 + pi * .84 * (i + 1) / n; a = (a0 + a1) / 2; w = R * (a1 - a0) / 2 + .02
        with at(TR(0, 0, c), RY(a), TR(0, 0, R)):
            box('white', -w, w, 0, .16, -.2, .2); box('white', -w, w, .92, 1.08, -.22, .22)
            with at(TR(0, .16, 0), SC(1.3, 1.05, 1.3)): lathe('giallo', BAL, 8)
            if i % 2: tube('gold', (0, 1.08, 0), (0, 1.42, 0), .035, .03, 5); ball('gold', .12, 0, 1.48, 0, 7, 5, 1, .7, 1); ball('glow', .055, 0, 1.62, 0, 6, 4, 1, 1.7, 1)
def floors():
    quad('floor', (-D, 0, -D), (D, 0, -D), (D, 0, D), (-D, 0, D))
    for q in range(4):
        with at(RY(q * pi / 2)): quad('floor2', (-H - .5, 0, D), (H + .5, 0, D), (H + .5, 0, E + .1), (-H - .5, 0, E + .1), 0, 0, 5, 2.3)
        if q:
            with at(RY(q * pi / 2), TR(0, 0, E)): lathe_floor('floor2', H, 5.4)
def lathe_floor(mat, r, s):
    P = [(r * sin(a), 0, r * cos(a)) for a in np.linspace(-pi / 2, pi / 2, 33)]; emit(mat, P, [tuple(range(33))], uv=[[(p[0] / s + .5, p[2] / s) for p in P]])
DESKS = [(sx * 13.2, z, sx) for sx in (-1, 1) for z in (-5.5, 0, 5.5)]
def desk(x, z, s):
    """A walnut desk for the Leadership department; the person sits on the outer side, facing the altar."""
    with at(TR(x, 0, z), RY(s * pi / 2 + pi)):     # local -z points outward to the chair
        cbox('carpet', 0, .012, -.2, 4.2, .024, 3.4); cbox('gold', 0, .008, -.2, 4.35, .016, 3.55); cbox('wood', 0, .76, 0, 2.0, .06, .95); cbox('green', 0, .795, 0, 1.6, .012, .7); cbox('gold', 0, .73, 0, 2.03, .02, .98)
        for u in (-.72, .72): cbox('wood', u, .4, 0, .46, .68, .85); [cbox('gold', u, y, -.43, .12, .02, .02) for y in (.25, .45, .62)]
        cbox('wood', 0, .5, .36, 1.0, .48, .05)
        cbox('bronze', .35, .96, .12, .52, .32, .03); front('desktop', .11, .59, .82, 1.1, .1); cbox('bronze', .35, .81, .12, .16, .04, .14)
        with at(TR(-.6, .79, .1), SC(1.25, 1.25, 1.25)): lamp(0)
        with at(TR(0, .02, -.85), RY(0)): chair()

def outside():
    """The church from the air: travertine body, sixteen-buttress drum, ribbed lead dome and lantern."""
    O = E + 2.4
    for q in range(4):
        with at(RY(q * pi / 2)):
            if q == 0:
                arcade('trav', -O - .5, O + .5, 0, YS, [(0, 3.2, 4.75)], O, O + .8, 12)
            else: e = .012 * (q % 2); w = .79 if q % 2 else .5; box('trav', -O - w, -H - 2.8, 0, YS, O, O + .8 - e); box('trav', H + 2.8, O + w, 0, YS, O, O + .8 - e)
            if q:
                with at(TR(0, 0, E)): lathe('trav', [(H + 3, 0), (H + 3, YS)], 40, -pi / 2, pi / 2); flat('trav', H, H + 3, -pi / 2, pi / 2, YS, (8, 1), 24)
                for a in range(-80, 81, 20):
                    with at(TR(0, 0, E), RY(radians(a) + pi), TR(0, 0, -H - 3)): pilaster(0, 1.7, 0, 2, 27, .5, 'trav', 'trav')
            for x in ([-33, -29.5, -24, -20.5, 20.5, 24, 29.5, 33] if q else [-33, -29.5, -24, -20.5, -14, -10.5, 10.5, 14, 20.5, 24, 29.5, 33]):
                with at(RY(pi), TR(x, 0, -O - .8)): pilaster(0, 2.0, 0, 2, 27, .5, 'trav', 'trav')
            with at(RY(pi)):
                for x0, x1 in (((-O - .8, -H - 3), (H + 3, O + .8)) if q else ((-O - .8, O + .8),)): e = .012 * (q % 2); box('trav', x0 - (.5 if q % 2 else 0), x1 + (.5 if q % 2 else 0), 27, 28.6, -O - 1.4 + e, -O); box('trav', x0 - (1.3 if q % 2 else 0), x1 + (1.3 if q % 2 else 0), 30.8, YS - e, -O - 2.2 + e, -O)
            for x in (22.2, 31.2, -22.2, -31.2):
                with at(RY(pi), TR(x - 0 if abs(x) < 25 else x, 0, -O - .85)):
                    if abs(x) < 25: front('glassdark', 3.4 if x > 0 else -6.2, 6.2 if x > 0 else -3.4, 8, 13, -.02); front('glassdark', 3.6 if x > 0 else -6.0, 6.0 if x > 0 else -3.6, 17, 22, -.02)
    with group('Roof'):
        TOP = 46.6
        for q in range(4):
            e = 0 if q % 2 else .01
            with at(RY(q * pi / 2)):
                w = .79 if q % 2 else .5; arcade('trav', -O - w, O + w, YS, TOP - .8, [(0, H + .3, YS)] if q else [], O, O + .8 - e, 24); box('trav', -O - .8 - w, O + .8 + w, TOP - .8, TOP - e, O - .2, O + 1.6 - e)
                for x in [x for x in range(-32, 33, 8) if not q or abs(x) > 16]: box('glassdark', x - 1.3, x + 1.3, 36, 42, O + .75, O + .86); box('trav', x - 1.8, x + 1.8, 42.2, 42.8, O + .7, O + 1.2); box('trav', x - 1.7, x + 1.7, 35.3, 35.8, O + .7, O + 1.1)
                with at(RY(pi)): balustrade('trav', -O - .8, O + .8, TOP, -O - 1.0, 1.7, 1.2)
                if q == 0:
                    for x in range(-33, 34, 6):
                        with at(TR(x, TOP + .8, O + 1.0)): figure('trav', 5.7, x % 5)
                if q:
                    with at(TR(0, 0, E)): lathe('trav', [(H + 3, YS), (H + 3, 40), (H + 3.6, 40.4), (H + 3.6, 41.2), (H + 2, 41.2)], 40, -pi / 2, pi / 2); lathe('lead', [(H + 3, 41.2), (H, 44), (H * .6, 47), (.1, 48.5)], 32, -pi / 2, pi / 2)
        n = 48; V = []                                      # the terrace, open under the dome
        for i in range(n): a = 2 * pi * i / n; k = (O + .2) / max(abs(sin(a)), abs(cos(a))); V += [(24.3 * sin(a), TOP - .1, 24.3 * cos(a)), (k * sin(a), TOP - .1, k * cos(a))]
        emit('trav', V, [(2 * i, 2 * i + 1, (2 * i + 3) % (2 * n), (2 * i + 2) % (2 * n)) for i in range(n)])
        lathe('trav', [(29.4, TOP - .1), (29.4, 50), (30, 50.4), (30, 51.2), (24.6, 51.2), (24.6, 71), (25.4, 71.4), (25.4, 72.6), (24.4, 72.6), (24.4, 76.5), (24.9, 76.8), (23.8, 77)], 64, smooth=False)
        for k in range(16):
            with at(RY((k + .5) * pi / 8)):
                box('trav', -1.5, 1.5, 51.2, 70, 24.4, 27.4); box('trav', -2.0, 2.0, 70, 71.6, 24.4, 28.9); box('trav', -2.3, 2.3, 71.6, 72.6, 24.4, 29.3); box('trav', -1.4, 1.4, 72.6, 76.4, 24.2, 25.6)
                for s in (-1, 1):
                    with at(TR(s * 1.0, 0, 27.9)): lathe('trav', [(.95, 51.2), (.95, 51.8), (.72, 52.2), (.72, 58), (.62, 68), (.95, 70)], 12)
            with at(RY(k * pi / 8 + pi), TR(0, 0, -24.62)): front('glassdark', -1.5, 1.5, 55, 63.5, -.03); pediment(0, 5, 64, 0, .9, k % 2 == 0, 'trav'); [box('trav', s * 1.9 - .35, s * 1.9 + .35, 54, 64, -.3, 0) for s in (-1, 1)]
        Rb, cc = 23.8, 6.0; RO = Rb + cc; t1 = acos((4.6 + cc) / RO); T = np.linspace(0, t1, 17); lathe('lead', [(RO * cos(t) - cc, 77 + RO * 1.12 * sin(t)) for t in T], 64)
        for k in range(16):
            a = (k + .5) * pi / 8; c = [((RO * cos(t) - cc + .1) * sin(a), 77 + RO * 1.12 * sin(t), (RO * cos(t) - cc + .1) * cos(a)) for t in T]
            for i, (p, q) in enumerate(zip(c, c[1:])): tube('trav', p, q, .75 - .025 * i, .72 - .025 * i, 6)
            for tt in (4, 8, 12):
                t = T[tt]; r = RO * cos(t) - cc; a = k * pi / 8
                with at(TR(r * sin(a), 77 + RO * 1.12 * sin(t), r * cos(a)), RY(a)): s = 1.25 - tt * .06; box('trav', -s * .7, s * .7, -.6, 1.3 * s, -.6, .55); box('glassdark', -s * .4, s * .4, 0, s, .5, .6)
        y = 77 + RO * 1.12 * sin(t1); lathe('trav', [(5.2, y - .6), (5.4, y), (5.4, y + .7), (3.9, y + .8), (3.9, y + 8.2), (5.0, y + 8.6), (5.0, y + 9.2), (3.4, y + 9.4), (3.2, y + 11.5)], 32, smooth=False); lathe('lead', [(3.2, y + 11.5), (1.6, y + 14), (.7, y + 17.5), (.35, y + 19.3)], 24)
        for k in range(16):
            a = k * pi / 8
            with at(RY(a)): tube('trav', (.35, y + .8, 4.7), (.35, y + 8.2, 4.7), .22, .2, 6); tube('trav', (-.35, y + .8, 4.7), (-.35, y + 8.2, 4.7), .22, .2, 6); tube('trav', (0, y + 9.2, 4.6), (0, y + 11, 4.6), .2, .05, 6)
            with at(RY(a + pi / 16)): box('glassdark', -.45, .45, y + 1.6, y + 7.4, 3.85, 3.95)
        ball('gold', 1.2, 0, y + 20.4, 0, 20, 12); top = 136.57; box('gold', -.12, .12, y + 21.4, top, -.12, .12); box('gold', -1.1, 1.1, top - 1.9, top - 1.6, -.12, .12); print('lantern foot', round(y, 1), 'ball', round(y + 20.4, 1))

for q in range(4):
    with at(RY(q * pi / 2)):
        pier(q); (apse(q) if q else entrance())
floors(); baldachin(); confessio()
for d_ in DESKS: desk(*d_)
with group('Roof'): vaults(); drum(); dome_inside()
outside()
