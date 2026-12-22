SCALE.update(sand=1 / 4.4, stone=.5, iron=.25, wood=.4, green=.3)
R = 14.63; D = radians
def ring(mat, prof, rep=None, seg=108, smooth=True, a0=0, a1=2 * pi):
    """A moulding round the room; the picture runs left to right as seen from inside."""
    L = np.r_[0, np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)])]; L = L / L[-1]
    if rep: lathe(mat, prof, seg, a0, a1, smooth=smooth, uvfn=lambda f, i: (-f * rep, L[i]))
    else: lathe(mat, prof, seg, a0, a1, smooth=smooth)
def patch(mat, a, w, y0, y1, r=R, uv=(0, 0, 1, 1), n=10):
    """A picture following the curve of the wall, centred on angle a."""
    h = w / 2 / r; V = []; F = []; UV = []
    for i in range(n + 1): t = a + h - 2 * h * i / n; V += [(r * sin(t), y0, r * cos(t)), (r * sin(t), y1, r * cos(t))]
    for i in range(n): u, v = uv[0] + (uv[2] - uv[0]) * i / n, uv[0] + (uv[2] - uv[0]) * (i + 1) / n; F.append((2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1)); UV.append([(u, uv[1]), (v, uv[1]), (v, uv[3]), (u, uv[3])])
    emit(mat, V, F, uv=UV, smooth=True)
def wall(a0, a1, y0, y1, r=R, mat='sand'):
    s = SCALE['sand']; k = 21 / (2 * pi); patch(mat, (a0 + a1) / 2, (a1 - a0) * r, y0, y1, r, (-a1 * k, y0 * s, -a0 * k, y1 * s), max(1, round((a1 - a0) / D(3))))
def frame(mat, a, w, y0, y1, b, o, r=R):
    """A raised stone border round a panel on the curved wall."""
    h = w / 2 / r; lathe(mat, [(r, y0 - b), (r - o, y0 - b), (r - o, y0 - b * .35), (r - o * .5, y0 - b * .3), (r - o * .5, y0), (r + .03, y0)], 10, a - h - b / r, a + h + b / r)
    lathe(mat, [(r + .03, y1), (r - o * .5, y1), (r - o * .5, y1 + b * .3), (r - o, y1 + b * .35), (r - o, y1 + b), (r, y1 + b)], 10, a - h - b / r, a + h + b / r)
    for s in (-1, 1):
        with at(RY(a + s * (h + b / 2 / r)), TR(0, 0, r)): cbox(mat, 0, (y0 + y1) / 2, .0 - o / 2, b * .96, y1 - y0 - .002, o); cbox(mat, s * -b * .5, (y0 + y1) / 2, -o * .25 + .01, b * .36, y1 - y0 - .004, o * .5)

CUT = 6.2                                        # the lower walls stay when the roof is lifted off
DOORS = [0, pi / 2, pi, -pi / 2]; DW, DH = 1.4, 3.9; HD = asin(DW / R)
PAINT = [(61.75, 6), (28.25, 7), (-28.25, 0), (-61.75, 1), (-118.25, 2), (-151.75, 3), (151.75, 5), (118.25, 4)]
PIL = [D(d + s * 11.5) for d in (0, 90, 180, 270) for s in (-1, 1)] + [D(d) for d in (45, 135, 225, 315)]
def lower():
    """Sandstone wall, doors, history paintings and carved panels."""
    for k, a in enumerate(DOORS):
        wall(a + HD, a + pi / 2 - HD, 0, CUT); wall(a - HD, a + HD, DH, CUT)
        with at(RY(a), TR(0, 0, R)):
            for s in (-1, 1): box('stone', *sorted((s * DW, s * (DW + .42))), 0, DH + .42, -.16, .2); box('stone', *sorted((s * (DW + .1), s * (DW + .3))), 0, DH + .3, -.21, -.15); box('stone', *sorted((s * (DW + .02), s * (DW + .4))), DH + .42, DH + .85, -.34, .1)
            box('stone', -DW, DW, DH, DH + .42, -.16, .2); box('stone', -DW - .1, DW + .1, DH + .1, DH + .3, -.21, -.15)
            box('stone', -DW - .5, DW + .5, DH + .85, DH + .95, -.42, .3); box('stone', -DW - .62, DW + .62, DH + .95, DH + 1.08, -.58, .3); quad('egg', (DW + .5, DH + .72, -.36), (-DW - .5, DH + .72, -.36), (-DW - .5, DH + .86, -.42), (DW + .5, DH + .86, -.42), 0, 0, 6, 1)
            # the passage through the thickness of the wall
            for s in (-1, 1): x = sorted((s * DW, s * (DW + .3))); box('sand', *x, 0, DH + .2, .21, 6.4); box('stone', *sorted((s * (DW - .06), s * (DW + .1))), 0, .5, .25, 6.4)
            box('stone', -DW, DW, DH, DH + .2, .21, 6.4)
            with group({1: 'DoorEast', 2: 'Room', 3: 'DoorWest', 0: 'Skip'}[k]):   # shut doors; the side ones come out when a building is joined there
                box('mahog', -DW, DW, 0, DH, .32, .42)
                for s in (-1, 1):
                    for y0, y1 in ((.35, 1.5), (1.7, 3.0), (3.15, 3.7)): box('wood', *sorted((s * .16, s * 1.22)), y0, y1, .27, .33); box('mahog', *sorted((s * .3, s * 1.08)), y0 + .14, y1 - .14, .24, .28)
                    ball('gold', .05, s * .1, 1.15, .27)
    for d, i in PAINT:
        a = D(d)
        with at(RY(a), TR(0, 0, R)):
            u, v = i % 2 / 2, 1 - (i // 2 + 1) / 4; quad('paintings', (2.75, 1.86, -.44), (-2.75, 1.86, -.44), (-2.75, 5.53, -.44), (2.75, 5.53, -.44), u, v, u + .5, v + .25)
            for (x0, x1, y0, y1) in ((-3.2, 3.2, 1.42, 1.90), (-3.2, 3.2, 5.49, 5.97), (-3.2, -2.71, 1.905, 5.485), (2.71, 3.2, 1.905, 5.485)): box('gold', x0, x1, y0, y1, -.56, .0)
            for y in (1.52, 5.63): front('keygold', -3.1, 3.1, y, y + .24, -.575, 7)
            for x in (-3.08, 2.84):              # the key pattern up the sides
                quad('keygold', (x + .24, 1.92, -.575), (x + .24, 5.46, -.575), (x, 5.46, -.575), (x, 1.92, -.575), 0, 1, 4, 0)
            for e, o in ((0, .02), (-.52, .02)): pass
            for y in (1.44, 5.90): box('gold', -3.24, 3.24, y - .04, y + .07, -.62, -.555)
            for x in (-3.2, 3.13): box('gold', x - .04, x + .11, 1.52, 5.86, -.615, -.558)
            for y in (1.80, 5.50): box('gold', -2.8, 2.8, y, y + .085, -.605, -.558)
            for x in (-2.80, 2.715): box('gold', x, x + .085, 1.886, 5.499, -.603, -.558)
    # plinth
    for a in DOORS:
        for r0, r1, y0, y1 in ((R - .02, R - .16, 0, .75),):
            lathe('stone', [(r1, 0), (r1, .72), (r1 + .06, .8), (R, .84)], 24, a + HD + .032, a + pi / 2 - HD - .032)
def pil(a):
    """One fluted Doric pilaster, 35 ft tall."""
    with at(RY(a), TR(0, 0, R)):
        w, d = .60, .34; box('stone', -w - .1, w + .1, 0, .42, -d - .12, .05); box('stone', -w - .05, w + .05, .42, .58, -d - .06, .05)
        def shaft(y0, y1):
            box('stone', -w, w, y0, y1, -d + .06, .05); n = 7
            for i in range(n + 1): c = -w + .03 + (2 * w - .06) * i / n; box('stone', c - .03, c + .03, y0, y1, -d, -d + .07)
        shaft(.58, CUT)
        with group('Roof_in'):
            shaft(CUT, 9.95); box('stone', -w - .02, w + .02, 9.95, 10.12, -d - .02, .05); box('stone', -w - .05, w + .05, 10.12, 10.18, -d - .05, .05); box('stone', -w, w, 10.18, 10.36, -d, .05)
            quad('egg', (w + .02, 10.36, -d - .02), (-w - .02, 10.36, -d - .02), (-w - .14, 10.54, -d - .14), (w + .14, 10.54, -d - .14), 0, 0, 1.4, 1); [box('stone', *sorted((s * w, s * (w + .1))), 10.36, 10.54, -d - .02, .05) for s in (-1, 1)]; box('stone', -w - .17, w + .17, 10.54, 10.7, -d - .17, .05)

def wreath(a, y, r):
    with at(RY(a), TR(0, 0, r)):
        for i in range(20):
            t = .22 + (2 * pi - .44) * i / 19; c, s = sin(t), cos(t)
            for o, dy in ((-.09, 0), (.09, .06), (0, .03)): ball('stone', .12, (.5 + o) * c, y + (.5 + o) * s, -.05 - (.05 if o == 0 else 0), 4, 3, .85, 1.0, .6)
def upper():
    """From the carved panels to the foot of the windows."""
    wall(-pi, pi, CUT, 10.72)
    P = {D(61.75): 1, D(-61.75): 2, D(-118.25): 3, D(118.25): 0}
    for d, i in PAINT:
        a = D(d); k = next((v for q, v in P.items() if abs(q - a) < .01), 4); patch('panels', a, 4.9, 7.1, 8.54, R - .03, (0, 1 - (k + 1) / 5, 1, 1 - k / 5)); frame('stone', a, 4.9, 7.1, 8.54, .32, .16)
    W, H = 1218, 1024
    for a, w, y0, y1, uv in ((pi / 2, 2.45, 6.35, 8.85, (0, .5, 512 / W, 1)), (-pi / 2, 2.45, 6.35, 8.85, (0, 0, 512 / W, .5)), (0, 1.45, 5.75, 9.9, (512 / W, 0, 865 / W, 1)), (pi, 1.45, 5.75, 9.9, (865 / W, 0, 1, 1))):
        patch('reliefs', a, w, y0, y1, R - .03, uv, 4); frame('stone', a, w, y0, y1, .26, .16)
    with at(RY(pi / 2), TR(0, 0, R)):            # the clock over the east door
        with group('Room'):
            with at(TR(0, 5.42, -.36), RX(pi / 2)): cyl('gold', .43, 0, .2, 32)
            front('clock', -.36, .36, 5.06, 5.78, -.565); [tube('gold', (s * .4, 5.12, -.3), (s * 1.05, 5.12, -.3), .07, .07, 8) for s in (-1, 1)]; [ball('gold', .12, s * (.42 + .1 * i), 5.2 + .02 * i, -.34, 6, 4) for s in (-1, 1) for i in range(5)]
            box('stone', -.6, .6, DH + 1.08, 5.02, -.5, 0)
    ring('stone', [(R, 10.7), (R - .36, 10.7), (R - .36, 11.0), (R - .4, 11.02), (R - .4, 11.3), (R - .5, 11.34), (R - .5, 11.42), (R - .22, 11.45)])
    wall(-pi, pi, 11.43, 13.22, R - .24)
    for a in PIL + [D(d) for d, i in PAINT]: wreath(a, 12.35, R - .24)
    ring('stone', [(R - .24, 13.2), (R - .3, 13.2), (R - .3, 13.28)]); ring('egg', [(R - .3, 13.28), (R - .5, 13.5)], 90); ring('iron', [(R - .5, 13.5), (R - .95, 13.55), (R - .95, 13.62)]); ring('key', [(R - .955, 13.62), (R - .955, 13.95)], 60)
    ring('iron', [(R - .955, 13.95), (R - 1.05, 14.05), (R - 1.12, 14.22), (R - 1.12, 14.3), (R - .1, 14.6), (R - .02, 14.9), (R - .02, 15.35)], seg=108)
    # the belt of flowered coffers, cut 72 times round
    rb = R - .02; q = D(5); hw = .47; y0, y1 = 15.55, 16.49
    ring('iron', [(rb, 15.35), (rb, y0)]); ring('iron', [(rb, y1), (rb, 17.02), (rb - .08, 17.05)]); 
    for k in range(72):
        a = k * q + q / 2; h = hw / rb; lathe('iron', [(rb, y0), (rb, y1)], 1, a + h, a + q - h); patch('flower', a, 2 * hw, y0, y1, rb + .07, n=1)
        with at(RY(a), TR(0, 0, rb)):
            for f in ([(-hw, y0, 0), (hw, y0, 0), (hw, y0, .08), (-hw, y0, .08)], [(-hw, y1, 0), (hw, y1, 0), (hw, y1, .08), (-hw, y1, .08)], [(-hw, y0, 0), (-hw, y1, 0), (-hw, y1, .08), (-hw, y0, .08)], [(hw, y0, 0), (hw, y1, 0), (hw, y1, .08), (hw, y0, .08)]): emit('iron', f, [(0, 1, 2, 3)])
    ring('egg', [(rb - .08, 17.05), (rb - .3, 17.32)], 60); ring('egg', [(rb - .3, 17.36), (rb - .42, 17.5)], 100); ring('iron', [(rb - .3, 17.32), (rb - .3, 17.36)]); ring('iron', [(rb - .42, 17.5), (rb - .5, 17.55), (rb - .5, 17.68), (R - .06, 17.74)])
    # the Frieze of American History starts over the west door and runs to the right
    rf = R - .08; n = 36
    for k in range(3):
        a1 = -pi / 2 - k * 2 * pi / 3; lathe('history', [(rf, 17.72), (rf, 20.23)], n, a1 - 2 * pi / 3, a1, uvfn=lambda f, i, k=k: (1 - f, (2 - k) / 3 + (.002 if i == 0 else .331)))
    ring('iron', [(rf, 20.23), (rf - .03, 20.23), (rf - .03, 20.62), (rf - .1, 20.66)]); ring('egg', [(rf - .1, 20.66), (rf - .22, 20.8)], 110); ring('iron', [(rf - .22, 20.8), (rf - .24, 20.8), (rf - .24, 21.0), (rf - .62, 21.0), (rf - .62, 21.2), (rf - .74, 21.3), (rf - .8, 21.42), (rf - .8, 21.5), (R - .3, 21.55)])
    for k in range(216): lathe('iron', [(rf - .24, 20.82), (rf - .42, 20.82), (rf - .42, 20.99)], 1, k * 2 * pi / 216, (k + .55) * 2 * pi / 216, smooth=False)
def windows():
    """Thirty-six windows between pilasters, with the balustrade of the first gallery."""
    rw = 14.75; hb = rw * tan(D(5))
    ring('iron', [(R - .28, 21.52), (R - .28, 22.3), (R - .18, 22.4), (R - .1, 22.44)]); ring('iron', [(R - .22, 24.05), (R - .3, 24.12), (R - .32, 24.3), (R - .2, 24.38), (rw + 1, 24.4)])
    for k in range(36):
        with at(RY(D(10 * k)), TR(0, 0, rw)):
            arcade('iron', -hb, hb, 24.4, 29.35, [(0, .66, 27.95)], 0, .95, seg=8); archring('iron', 0, 27.95, .66, .8, -.07, .02, 12)
            for s in (-1, 1): box('iron', *sorted((s * .66, s * .8)), 24.4, 27.95, -.07, .02)
            box('iron', -.14, .14, 28.5, 29.05, -.2, 0); front('window', -.7, .7, 24.4, 28.65, .8)
            for i in range(4): 
                with at(TR(-.48 + .32 * i, 22.6, -.12), SC(1.45, 2.0, 1.45)): lathe('iron', BAL, 7)
            front('iron', -hb, hb, 22.4, 24.3, .5)
        with at(RY(D(10 * k + 5)), TR(0, 0, rw)):
            box('iron', -.62, .62, 21.6, 22.62, -.56, .2); box('iron', -.56, .56, 22.62, 24.05, -.5, .2); box('iron', -.64, .64, 24.05, 24.4, -.62, .2); front('flower', -.33, .33, 22.98, 23.72, -.51)
            box('iron', -.56, .56, 24.4, 24.62, -.46, 0); box('iron', -.5, .5, 24.62, 24.8, -.4, 0); box('iron', -.44, .44, 24.8, 29.25, -.32, 0)
            quad('cap', (.45, 29.25, -.33), (-.45, 29.25, -.33), (-.62, 30.2, -.5), (.62, 30.2, -.5), 0, 0, 1, 1); [quad('cap', *f, 0, 0, .4, 1) for f in ([(-.45, 29.25, -.33), (-.45, 29.25, 0), (-.62, 30.2, 0), (-.62, 30.2, -.5)], [(.45, 29.25, 0), (.45, 29.25, -.33), (.62, 30.2, -.5), (.62, 30.2, 0)])]
            box('iron', -.66, .66, 30.2, 30.36, -.54, 0)
    ring('iron', [(rw, 29.33), (rw, 30.36), (rw - .5, 30.36), (rw - .5, 30.75), (rw - .56, 30.78), (rw - .56, 31.1), (rw - .62, 31.12)]); ring('egg', [(rw - .62, 31.12), (rw - .8, 31.32)], 110); ring('iron', [(rw - .8, 31.32), (rw - 1.0, 31.36)])
    for k in range(108): a = k * 2 * pi / 108; ball('iron', .13, (rw - .92) * sin(a), 31.42, (rw - .92) * cos(a), 6, 4)
    ring('iron', [(rw - .8, 31.36), (rw - .8, 31.5), (rw - 1.08, 31.52), (rw - 1.14, 31.75), (rw - .96, 31.95)])
EYE = 1.5; F = 893.0                              # where the official photograph was taken, and its focal length in pixels
def dome():
    """Five rings of thirty-six octagonal coffers, the border of the eye, and the Apotheosis on its canopy."""
    pt = lambda t: (13.79 * cos(t), 31.95 + 16.4 * sin(t)); see = lambda t: F * pt(t)[0] / (pt(t)[1] - EYE)
    def solve(r):
        lo, hi = 0, 1.2
        for _ in range(50): m = (lo + hi) / 2; lo, hi = (m, hi) if see(m) > r else (lo, m)
        return lo
    T = [solve(r) for r in (406, 373, 331, 286.5, 244, 206)]; T[0] = 0; te = solve(160.6); print('eye', pt(te), [round(pt(t)[1], 1) for t in T])
    S = lambda t, a, out=0: (lambda r, y, n: ((r + n[0] * out) * sin(a), y + n[1] * out, (r + n[0] * out) * cos(a)))(*pt(t), (cos(t), sin(t)))
    _oct = lambda rad: [(.5 + rad * cos(pi / 8 + i * pi / 4), .5 + rad * sin(pi / 8 + i * pi / 4)) for i in range(8)]
    sq = [(1, .7), (.7, 1), (.3, 1), (0, .7), (0, .3), (.3, 0), (.7, 0), (1, .3)]
    for j in range(5):
        for k in range(36):
            a0 = D(10 * k - 5); P = lambda u, v, o: S(T[j] + (T[j + 1] - T[j]) * v, a0 + D(10) * (1 - u), o)
            B = [(1, 1 / 1), (0, 1), (0, 0), (1, 0)]; V = []; UV = []; Q = []
            def loop(L, o): 
                V.extend(P(u, v, o) for u, v in L); UV.extend(L); return list(range(len(V) - len(L), len(V)))
            rim = [(1, .5), (1, 1), (.5, 1), (0, 1), (0, .5), (0, 0), (.5, 0), (1, 0)]
            fr = [(.92, .5), (.9, .9), (.5, .92), (.1, .9), (.08, .5), (.1, .1), (.5, .08), (.9, .1)]; fi = [(.885, .5), (.87, .87), (.5, .885), (.13, .87), (.115, .5), (.13, .13), (.5, .115), (.87, .13)]
            c8 = lambda rad: [(.5 + rad * cos((i + .5) * pi / 4), .5 + rad * sin((i + .5) * pi / 4)) for i in range(8)]
            L = [loop(rim, -.02), loop(fr, -.05), loop(fi, .10), loop(c8(.315), .10), loop(c8(.302), .03), loop(c8(.232), .05), loop(c8(.222), .10), loop(c8(.162), .34), loop(c8(.155), .46)]
            for A, B2 in zip(L, L[1:]): Q += [(A[i], A[(i + 1) % 8], B2[(i + 1) % 8], B2[i]) for i in range(8)]
            Q.append(tuple(L[-1])); emit('coffer', V, Q, uv=[[UV[i] for i in f] for f in Q], smooth=False)
    m = 8; bt = [T[5] + (te - T[5]) * i / m for i in range(m + 1)]; rr = [see(t) for t in bt]
    lathe('eyeborder', [pt(t) for t in bt], 144, uvfn=lambda f, i: (-(f * 36) / 2, (rr[i] - 206) / (160.6 - 206)))
    e = pt(te); ring('iron', [e, (e[0], e[1] + .5), (e[0] + .3, e[1] + .6), (9.4, e[1] + .7), (10.3, e[1] + .8), (10.5, 48.6), (9.9, 48.8)], seg=72)
    cv = [(9.9 * cos(t), 48.8 + 6.14 * sin(t)) for t in np.linspace(0, pi / 2, 15)]; V = []; Q = []; UV = []; n = 72
    for r, y in cv:
        for i in range(n): a = 2 * pi * i / n; q = r / (y - EYE) / (160.6 / F) / 1.17 * .5 * .985; V.append((r * sin(a), y, r * cos(a))); UV.append((.5 + q * sin(a), .5 + q * cos(a)))
    for j in range(14): Q += [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for i in range(n)]
    emit('fresco', V, Q, uv=[[UV[i] for i in f] for f in Q], smooth=True)

SCULPT = {}
def sculpt(fn, voxel=.0075, smooth=4, keep=3000):
    """Fuse rough parts into one body, the way clay is worked, and return its mesh."""
    n0 = {k: len(v['v']) for k, v in ACC.items()}; CUR.append(np.eye(4)); GRP.append('Clay'); fn('clay'); GRP.pop(); CUR.pop(); acc = ACC.pop(('Clay', 'clay')); V = np.concatenate(acc['v'])
    me = bpy.data.meshes.new('clay'); me.from_pydata([tuple(v) for v in V], [], acc['f']); ob = bpy.data.objects.new('clay', me); bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth
    m = ob.modifiers.new('d', 'DECIMATE'); dg = bpy.context.evaluated_depsgraph_get(); n = len(ob.evaluated_get(dg).data.polygons) * 2; m.ratio = min(1, keep / max(1, n)); dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg).to_mesh()
    out = ([tuple(v.co) for v in e.vertices], [tuple(p.vertices) for p in e.polygons]); print('sculpted', n, len(out[1])); bpy.data.objects.remove(ob); return out
def head(mat, kind, n=44, m=34):
    """A portrait head as one smooth surface: skull, brow, eyes, nose, mouth, chin, ears, hair or beard."""
    G = lambda x, c, w: math.exp(-((x - c) / w) ** 2); step = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a)))); V = []; Q = []
    for j in range(m + 1):
        el = 90 - 180 * j / m; e = radians(el)
        for i in range(n):
            q = i / n * 2 - 1; az = 180 * (.55 * q + .45 * q ** 3); a = radians(az); b = abs(az)                                # finer in front
            x, y, z = cos(e) * sin(a) * (.76 - .17 * step(-el, 5, 60) * G(az, 0, 80)), sin(e), cos(e) * cos(a) * (.90 if b < 90 else .98); k = 1.0
            k += .30 * G(az, 0, 6.5) * step(-el, -13, 9) * (1 - step(-el, 11, 17)) + .09 * G(b, 7, 4) * G(el, -11, 4)            # nose
            k += -.095 * G(b, 21, 10) * G(el, 7, 7) + .045 * G(b, 20, 7) * G(el, 5.5, 4) + .05 * G(b, 18, 17) * G(el, 17, 4.5)   # sockets, eyeballs, brows
            k += .05 * G(b, 36, 12) * G(el, -9, 9) - .03 * G(b, 34, 10) * G(el, -29, 9)                                          # cheeks
            k += (.055 * G(el, -25, 2.6) - .03 * G(el, -28.5, 1.6) + .06 * G(el, -32.5, 3) - .03 * G(el, -39, 3)) * G(az, 0, 15) + .11 * G(el, -52, 10) * G(az, 0, 20)
            k += .17 * G(b, 92, 6) * G(el, 0, 13) - .05 * G(b, 90, 3) * G(el, 0, 7)                                              # ears
            line = 40 - 10 * G(b, 32, 9) - 62 * step(b, 58, 84) - 30 * step(b, 100, 140); w = .5 + .5 * sin(radians(az * 5.2 + el * 3.1)) * sin(radians(el * 7 - az * 2.3)); long_ = .05 * step(b, 60, 90) * (kind != 4)
            k += step(el, line, line + 7) * (.06 + .035 * w + long_)
            if kind == 2: k += max(step(-el, 34, 41) * (1 - step(b, 100, 125)), step(b, 40, 56) * (1 - step(b, 84, 95)) * step(-el, 4, 14)) * (.09 + .045 * w) + .05 * G(el, -21, 2.4) * G(az, 0, 20)
            V.append((x * k, y * (1 + (k - 1) * .5), z * k))
    for j in range(m): Q += [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for i in range(n)]
    with at(TR(0, .943, .010), RX(.04), SC(.0785, .0785, .0785)): emit(mat, V, Q, uv=[[(0, 0)] * 4] * len(Q), smooth=True)
def statesman(mat, h, kind=0):
    """A standing figure in a long coat: 0 frock coat, 1 cloak and staff, 2 beard, 3 cape and sword, 4 suit."""
    if kind not in SCULPT: SCULPT[kind] = sculpt(lambda m: man(m, kind))
    with at(SC(h, h, h)):
        cbox(mat, 0, .012, 0, .36, .024, .28); V, Q = SCULPT[kind]; emit(mat, V, Q, uv=[[(0, 0)] * len(f) for f in Q], smooth=True); head(mat, kind)
        if kind == 3: tube(mat, (.2, .5, .1), (.24, .04, .0), .009, .006, 6)
        if kind == 1: tube(mat, (.21, .46, .1), (.23, .03, .13), .009)
def man(mat, kind):
    B = lambda q, x, y, z, sx=1, sy=1, sz=1: ball(mat, q, x, y, z, 14, 10, sx, sy, sz)
    for s in (-1, 1):
        f = .025 * s
        tube(mat, (s * .058, .045, f), (s * .062, .17, f - .008), .030, .043, 12); tube(mat, (s * .062, .17, f - .008), (s * .064, .29, f), .043, .040, 12); tube(mat, (s * .064, .29, f), (s * .07, .54, 0), .045, .070, 12); B(.043, s * .064, .29, f + .006)
        B(.04, s * .062, .035, f + .03, .85, .62, 1.75); B(.034, s * .060, .045, f - .012, .95, 1, 1.1)
    lo = .27 if kind != 4 else .44
    def shell(prof, gap, back=2 * pi, n=40, fold=.05, sx=1.12, sz=.80, th=.020):
        V = []; Q = []; w = n + 1; m = len(prof)
        for off in (0, -th):
            for j, (r, y, op) in enumerate(prof):
                for a in range(w): g = op; t = g + (2 * pi - 2 * g) * a / n; k = 1 + fold * max(0, 1 - j / 4) * (sin(9 * t) + .5 * sin(5 * t + 1)); V.append(((r * k + off) * sx * sin(t), y, (r * k + off) * sz * cos(t)))
        N = m * w
        for j in range(m - 1): Q += [(j * w + a, j * w + a + 1, (j + 1) * w + a + 1, (j + 1) * w + a) for a in range(n)] + [(N + (j + 1) * w + a, N + (j + 1) * w + a + 1, N + j * w + a + 1, N + j * w + a) for a in range(n)] + [((j + 1) * w, N + (j + 1) * w, N + j * w, j * w), (j * w + n, N + j * w + n, N + (j + 1) * w + n, (j + 1) * w + n)]
        Q += [(a + 1, a, N + a, N + a + 1) for a in range(n)] + [((m - 1) * w + a, (m - 1) * w + a + 1, N + (m - 1) * w + a + 1, N + (m - 1) * w + a) for a in range(n)]
        emit(mat, V, Q, uv=[[(0, 0)] * 4] * len(Q))
    shell([(.158, lo, .5), (.150, lo + .06, .42), (.136, .46, .30), (.122, .54, .16), (.114, .585, .12), (.126, .65, .14)], 0)
    # the trunk
    for q, x, y, z, a, b, c in ((.115, 0, .53, 0, 1.0, .8, .78), (.112, 0, .60, .004, 1, .9, .76), (.122, 0, .68, .006, 1.05, .8, .78), (.075, -.078, .725, .012, 1, .9, .9), (.075, .078, .725, .012, 1, .9, .9), (.085, 0, .775, -.006, 1.5, .55, .75), (.05, -.125, .765, -.004, 1, .9, .95), (.05, .125, .765, -.004, 1, .9, .95)): B(q, x, y, z, a, b, c)
    for s in (-1, 1):                         # lapels, collar, buttons
        tube(mat, (s * .062, .80, .058), (s * .016, .60, .104), .016, .010, 8); tube(mat, (s * .062, .80, .058), (s * .072, .72, .096), .012, .010, 8); tube(mat, (s * .062, .80, .055), (0, .83, -.045), .018, .018, 8)
        pass
    B(.022, 0, .815, .056, 1.5, .7, .7); tube(mat, (0, .80, -.006), (0, .90, .002), .043, .039, 12)
    # head
    if kind in (1, 3):
        V = []; Q = []; P = ((.150, .825), (.185, .75), (.200, .60), (.215, .40), (.235, .10)); n = 26
        for off in (0, -.022):
            for j, (r, y) in enumerate(P):
                for a in range(n): t = pi * .36 + pi * 1.28 * a / (n - 1); rr = r * (1 + .012 * j * sin(a * 1.45)) + off; V.append((rr * 1.02 * sin(t), y, rr * .92 * cos(t)))
        N = 5 * n
        for j in range(4): Q += [(j * n + a, (j + 1) * n + a, (j + 1) * n + a + 1, j * n + a + 1) for a in range(n - 1)] + [(N + j * n + a, N + j * n + a + 1, N + (j + 1) * n + a + 1, N + (j + 1) * n + a) for a in range(n - 1)] + [(j * n, N + j * n, N + (j + 1) * n, (j + 1) * n), (j * n + n - 1, (j + 1) * n + n - 1, N + (j + 1) * n + n - 1, N + j * n + n - 1)]
        Q += [(a, a + 1, N + a + 1, N + a) for a in range(n - 1)] + [(4 * n + a + 1, 4 * n + a, N + 4 * n + a, N + 4 * n + a + 1) for a in range(n - 1)]; emit(mat, V, Q, uv=[[(0, 0)] * 4] * len(Q))
    hands = [[(-.195, .43, .05), (.10, .60, .145)], [(-.19, .47, .10), (.205, .46, .10)], [(-.085, .69, .115), (.19, .45, .04)], [(-.19, .44, .04), (.19, .50, .10)], [(-.18, .43, .04), (.185, .43, .055)]][kind]
    for s, hd in zip((-1, 1), hands):
        p = np.array((s * .142, .762, -.004)); hd = np.array(hd); mid = (p + hd) / 2; L = np.linalg.norm(hd - p); bend = math.sqrt(max(0, .172 ** 2 - (L / 2) ** 2)); el = mid + bend * np.array((s * .55, -.2, -.8)) / math.sqrt(.55 ** 2 + .04 + .64)
        tube(mat, p, el, .046, .038, 12); B(.037, *el); tube(mat, el, hd, .038, .029, 12); B(.047, *p); B(.024, *hd, .8, 1.25, .8); B(.014, hd[0] - s * .012, hd[1] - .022, hd[2] + .012, .8, 1.4, .8)
    if kind == 0: cbox(mat, .10, .615, .162, .10, .13, .026)
def statues():
    S = [(-11.5, 'bronze', 1), (11.5, 'bronze', 0), (45, 'statue', 2), (78.5, 'bronze', 4), (101.5, 'bronze', 4), (135, 'bronze', 4), (168.5, 'bronze', 3), (191.5, 'statue', 2), (225, 'bronze', 3), (258.5, 'bronze', 4)]
    for d, m, k in S:
        with at(RY(D(d)), TR(0, 0, 13.15), RY(pi)):
            box('stone', -.55, .55, 0, .16, -.5, .5); box('stone', -.46, .46, .16, 1.05, -.42, .42); box('stone', -.54, .54, 1.05, 1.2, -.5, .5); cbox('gold', 0, .62, .425, .5, .22, .01)
            with at(TR(0, 1.2, 0)): statesman(m, 2.2, k)
    with at(RY(D(281.5)), TR(0, 0, 13.1), RY(pi)):   # the Portrait Monument: three busts rising from one block
        box('stone', -.95, .95, 0, .5, -.55, .55); box('statue', -.8, .8, .5, 1.15, -.42, .42)
        for x, z in ((-.45, .08), (.45, .08), (0, -.12)):
            with at(TR(x, 1.15, z)): lathe('statue', [(.30, 0), (.27, .12), (.24, .28), (.11, .36), (.075, .5)], 14); ball('statue', .125, 0, .64, .02, 12, 9, .9, 1.2, 1.02); ball('statue', .12, 0, .70, -.04, 9, 7); ball('statue', .06, 0, .62, -.15, 7, 5)

DESKS = []             # the desks are in blender/furniture, placed by org.js
def desk(a, r):
    with at(RY(D(a)), TR(0, 0, r), RY(pi)):      # local -z points outward, to the chair
        cbox('navy', 0, .012, -.2, 3.6, .024, 3.0); cbox('gold', 0, .008, -.2, 3.75, .016, 3.15); cbox('wood', 0, .76, 0, 2.0, .06, .95); cbox('green', 0, .795, 0, 1.6, .012, .7); cbox('gold', 0, .73, 0, 2.03, .02, .98)
        for u in (-.72, .72): cbox('wood', u, .4, 0, .46, .68, .85); [cbox('gold', u, y, -.43, .12, .02, .02) for y in (.25, .45, .62)]
        cbox('wood', 0, .5, .36, 1.0, .48, .05); cbox('bronze', .35, .96, .12, .52, .32, .03); front('desktop', .11, .59, .82, 1.1, .1); cbox('bronze', .35, .81, .12, .16, .04, .14)
        with at(TR(-.6, .79, .1), SC(1.25, 1.25, 1.25)): lamp(0)
        with at(TR(0, .02, -.85), RY(0)): chair()
def floor():
    n = 24
    for q in range(4):
        with at(RY(q * pi / 2)):
            V = [(0, 0, 0)] + [(14.72 * sin(pi / 2 * i / n), 0, 14.72 * cos(pi / 2 * i / n)) for i in range(n + 1)]; emit('floor', V, [(0, i + 1, i + 2) for i in range(n)], uv=[[(V[j][0] / 14.8, V[j][2] / 14.8) for j in (0, i + 1, i + 2)] for i in range(n)])
    for a in DOORS:
        with at(RY(a)): quad('floor', (-DW, .004, 14.5), (DW, .004, 14.5), (DW, .004, 21), (-DW, .004, 21), .50, .30, .62, .66)

def outside():
    """The cast-iron dome: skirt, peristyle of 36 columns, upper drum, ribbed shell, tholos and the Statue of Freedom."""
    for k, a in enumerate(DOORS):                # a stub of the building round the Rotunda
        with at(RY(a)):
            for s in (-1, 1): box('white', *sorted((s * (DW + .31), s * (21 if k % 2 else 20.4))), 0, CUT, 20.4, 21)
            box('white', -DW - .3, DW + .3, DH + .21, CUT, 20.4, 21)
            for i in range(-3, 4):
                if i: box('white', i * 5.6 - .5, i * 5.6 + .5, 0, CUT, 21, 21.35)
                if abs(i) > 1 or i: x = (i - (.5 if i > 0 else -.5)) * 5.6; x = x if abs(x) > 3 else (3.6 if x > 0 else -3.6); box('glassdark', x - .7, x + .7, 1.8, 5, 21, 21.04); box('white', x - .95, x + .95, 5, 5.35, 21, 21.25); box('white', x - .9, x + .9, 1.5, 1.8, 21, 21.2)
            with group('Roof_out'):
                e = 1 if k % 2 else 0; box('white', -20.4 - .6 * e, 20.4 + .6 * e, CUT, 16.2, 20.4, 21); box('white', -20.4 - e, 20.4 + e, 16.2, 17.2, 20.4, 21.4); box('white', -20.2 - 1.7 * e, 20.2 + 1.7 * e, 17.2, 17.8, 20.2, 21.9)
                for i in range(-3, 4): 
                    if i: box('white', i * 5.6 - .5, i * 5.6 + .5, CUT, 15.2, 21, 21.35); box('white', i * 5.6 - .65, i * 5.6 + .65, 15.2, 16.2, 21, 21.5)
                    if i: x = (i - (.5 if i > 0 else -.5)) * 5.6; x = x if abs(x) > 3 else (3.6 if x > 0 else -3.6); box('glassdark', x - .7, x + .7, 9.2, 13, 21, 21.04); box('white', x - .95, x + .95, 13, 13.4, 21, 21.25); box('white', x - .9, x + .9, 8.9, 9.2, 21, 21.2)
                balustrade('white', -21.15, 21.15, 17.8, 21.4, 1.4, .9); box('white', 21.12, 21.75, 17.8, 19.4, 21.05, 21.75)
    with group('Roof_out'):
        [box('white', -20.9, 20.9, 17.3, 17.5, *z) for z in ((-20.9, -15.2), (15.2, 20.9))]; [box('white', *x, 17.3, 17.5, -15.2, 15.2) for x in ((-20.9, -15.2), (15.2, 20.9))]
        lathe('white', [(20.6, 17.5), (20.6, 19.7)], 72); lathe('white', [(20.6, 19.6), (20.6, 22.2), (20.9, 22.4), (20.9, 22.8), (20.0, 22.9), (20.0, 25.4), (20.3, 25.7), (20.3, 26.0), (16.4, 26.1)], 72)
        rp = 19.2
        lathe('white', [(16.4, 26.0), (16.4, 35.2)], 72); lathe('white', [(16.4, 35.0), (rp + .55, 35.0), (rp + .55, 35.7), (rp + .45, 35.7), (rp + .45, 36.5), (rp + 1.0, 36.7), (rp + 1.05, 37.1), (rp + .5, 37.15), (15.9, 37.2)], 72)
        for k in range(36):
            a = D(10 * k + 5)
            with at(RY(a), TR(0, 0, rp)):
                cbox('white', 0, 26.25, 0, 1.25, .5, 1.25); lathe('white', [(.58, 26.5), (.58, 26.62), (.46, 26.75), (.45, 28), (.39, 33.9), (.42, 34.0), (.45, 34.3), (.66, 34.85)], 10); cbox('white', 0, 34.93, 0, 1.2, .16, 1.2)
            with at(RY(D(10 * k)), TR(0, 0, 16.4)): front_out('glassdark', .75, 27.2, 32.2); box('white', -1.0, 1.0, 32.5, 32.85, 0, .35); [box('white', *sorted((s * .75, s * .98)), 27, 32.5, 0, .18) for s in (-1, 1)]
            with at(RY(D(10 * k)), TR(0, 0, rp + .3)): h = (rp + .3) * tan(D(5)); balustrade('white', -h + .25, h - .25, 37.15, 0, 1.25, .55); 
            with at(RY(a), TR(0, 0, rp + .3)): cbox('white', 0, 37.8, 0, .55, 1.35, .5)
            # second storey
            with at(RY(D(10 * k)), TR(0, 0, 15.9)): front_out('glassdark', .62, 39.0, 42.6); archring_out(.62, 42.6); box('white', -.85, .85, 38.6, 38.9, 0, .25)
            with at(RY(a), TR(0, 0, 15.9)): box('white', -.4, .4, 38.2, 44.3, 0, .3); box('white', -.5, .5, 44.3, 44.9, 0, .42)
            with at(RY(a), TR(0, 0, 15.7)): box('white', -.3, .3, 46.1, 48.9, 0, .55); box('white', -.36, .36, 48.4, 49.2, 0, .8)       # attic brackets
        lathe('white', [(15.9, 37.1), (15.9, 44.9), (16.3, 45.0), (16.4, 45.6), (17.0, 45.8), (17.05, 46.1), (15.7, 46.2), (15.6, 48.9), (16.3, 49.2), (16.4, 49.6), (15.4, 49.7)], 72)
        sh = lambda t: (5.2 + 10.1 * cos(t), 49.6 + 13.6 * sin(t)); N = 14; lathe('white', [sh(pi / 2 * i / N) for i in range(N + 1)], 72)
        for k in range(36):
            with at(RY(D(10 * k + 5))):
                for i in range(N - 1):
                    (r0, y0), (r1, y1) = sh(pi / 2 * i / N), sh(pi / 2 * (i + 1) / N); w0, w1 = .021 * r0, .021 * r1; V = [(-w0, y0, r0 - .1), (w0, y0, r0 - .1), (w0, y0 + .02, r0 + .28), (-w0, y0 + .02, r0 + .28), (-w1, y1, r1 - .1), (w1, y1, r1 - .1), (w1, y1 + .1, r1 + .26), (-w1, y1 + .1, r1 + .26)]
                    emit('white', V, [(3, 2, 6, 7), (0, 3, 7, 4), (2, 1, 5, 6)])
            for t, q in ((.28, .42), (.62, .34), (.92, .24)):
                r, y = sh(t)
                with at(RY(D(10 * k)), TR(0, y, r), RX(-t * .85)): ball('glassdark', q, 0, 0, .02, 8, 4, 1, 1.35, .25)
        lathe('white', [(6.2, 62.9), (6.4, 63.4), (6.4, 63.7), (4.2, 63.75)], 48)
        for k in range(12):
            with at(RY(D(30 * k)), TR(0, 0, 6.0)): balustrade('white', -1.5, 1.5, 63.7, 0, 1.0, .42)
            with at(RY(D(30 * k + 15)), TR(0, 0, 4.35)): lathe('white', [(.32, 63.7), (.32, 64.2), (.24, 64.3), (.2, 68.2), (.34, 68.7)], 9)
            with at(RY(D(30 * k)), TR(0, 0, 3.3)): front_out('glow', .42, 64.6, 67.8)
        lathe('white', [(3.3, 63.7), (3.3, 68.7)], 24); lathe('white', [(3.3, 68.6), (4.8, 68.7), (4.8, 69.3), (5.1, 69.5), (5.1, 69.8), (3.9, 70.0), (3.7, 70.6), (2.6, 71.8), (1.7, 72.4), (1.7, 73.0), (1.5, 73.1)], 36)
        lathe('bronze', [(1.5, 73.0), (1.5, 73.3), (1.1, 73.5), (1.0, 74.2), (1.25, 74.4)], 24)
        with at(TR(0, 74.4, 0)): figure('bronze', 5.0, 2); ball('bronze', .42, 0, 5.05, .1, 10, 7, .9, .8, 1.1); [tube('bronze', (0, 5.0 + .12 * i, -.05 * i), (0, 5.3 + .1 * i, -.18 * i), .12, .02, 5) for i in range(4)]
def front_out(mat, hw, y0, y1): quad(mat, (-hw, y0, .06), (hw, y0, .06), (hw, y1, .06), (-hw, y1, .06))
def archring_out(hw, y): 
    emit('glassdark', [(0, y, .06)] + [(hw * cos(pi * i / 8), y + hw * sin(pi * i / 8), .06) for i in range(9)], [(0, i + 1, i + 2) for i in range(8)]); archring('white', 0, y, hw, hw + .2, 0, .2, 10)

lower(); [pil(a) for a in PIL]; statues(); [desk(a, r) for a, r in DESKS]; floor()
with group('Roof_in'): upper(); windows(); dome()
outside()
