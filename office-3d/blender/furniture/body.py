def arch(mat, w, y0, y1, rise, z0, z1, n=12):
    """A panel with a gently curved top."""
    prism(mat, [(-w, y0)] + [(w * -cos(pi * i / n), y1 + rise * sin(pi * i / n)) for i in range(n + 1)] + [(w, y0)], z0, z1)
def bow(w, z0, z1, b, n=14): return [(w, z1)] + [(w * cos(pi * i / n), z0 - b * sin(pi * i / n)) for i in range(n + 1)] + [(-w, z1)]
def seatback(cloth, h, w, gilt=False):
    """A high-backed armchair facing -z; h is the height of its back."""
    cbox('mahog', 0, .40, 0, w, .08, .54); cbox(cloth, 0, .47, -.01, w - .06, .08, .5)
    for s in (-1, 1):
        x = s * (w / 2 - .035); tube('mahog', (x, 0, -.24), (x, .4, -.22), .022, .034, 8); tube('mahog', (x, 0, .3), (x, .4, .24), .022, .034, 8)
        cbox('mahog', x, (.4 + h) / 2, .27, .07, h - .4, .07); tube('mahog', (x, .4, -.18), (x, .68, -.18), .02, .02, 6); cbox('mahog', x, .7, .02, .07, .05, .5); ball('gold' if gilt else 'mahog', .04, x, .7, -.23, 8, 6)
        ball('gold', .045, x, h + .05, .27, 10, 7)
    with at(TR(0, 0, .27)): arch('mahog', w / 2 - .07, .5, h - .06, .13 if gilt else .07, -.03, .03); arch(cloth, w / 2 - .12, .56, h - .13, .11 if gilt else .05, -.045, -.028)
    if gilt:
        with at(TR(0, h + .02, .22), RX(-pi / 2)): lathe('gold', [(.075, 0), (.075, .02), (.05, .035), (1e-4, .04)], 20)
def panel(x, y, z, w, h, s=-1):
    """A fielded panel with a gilt moulding on the face of a pedestal; s says which way it faces."""
    for a, b, c, d in ((x, y - h / 2, w, .016), (x, y + h / 2, w, .016), (x - w / 2, y, .016, h), (x + w / 2, y, .016, h)): cbox('gold', a, b, z + s * .008, c, d, .016)
    cbox('mahog', x, y, z + s * .01, w - .07, h - .07, .02)
def star(mat, x, y, z, r, t=.012):
    prism(mat, [(x + (r if i % 2 == 0 else r * .42) * sin(pi * i / 5), y + (r if i % 2 == 0 else r * .42) * cos(pi * i / 5)) for i in range(10)], z - t, z + t)
def standard(x, z, h, w, drop, cloth, stars):
    """A banner hanging from a brass pole."""
    lathe_at = lambda m, p, seg=16: lathe(m, p, seg)
    with at(TR(x, 0, z)):
        lathe_at('gold', [(.17, 0), (.17, .03), (.12, .06), (.05, .1), (.03, .16)], 20); tube('gold', (0, .1, 0), (0, h, 0), .019, .016, 8); ball('gold', .055, 0, h + .04, 0, 12, 8); tube('gold', (-w / 2 - .06, h - .12, -.03), (w / 2 + .06, h - .12, -.03), .013, .013, 6)
        for s in (-1, 1): ball('gold', .026, s * (w / 2 + .07), h - .12, -.03, 8, 6)
        y1 = h - .13; y0 = y1 - drop; n = 10; V = []; F = []
        for i in range(n + 1):
            u = -w / 2 + w * i / n; zz = -.03 + .022 * sin(i * 1.9); V += [(u, y1, zz), (u, y0 - (.16 * (1 - abs(2 * i / n - 1))), zz + .012 * sin(i * 2.3))]
        F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(n)]; emit(cloth, V, F, smooth=True)
        for k in range(stars): star('gold', 0, y1 - drop * (k + 1) / (stars + 1), -.06, w * .2, .006); star('gold', 0, y1 - drop * (k + 1) / (stars + 1), .005, w * .2, .006)
        for s in (-1, 1): cbox('gold', s * (w / 2 - .03), (y0 + y1) / 2, -.03, .022, drop, .05)
def screen(x, y, z, w=.52, h=.32):
    cbox('dark', x, y + .18 + h / 2 - .06, z, w, h, .025); quad('desktop', (x - w / 2 + .02, y + .14, z + .0135), (x + w / 2 - .02, y + .14, z + .0135), (x + w / 2 - .02, y + .1 + h, z + .0135), (x - w / 2 + .02, y + .1 + h, z + .0135))
    cbox('dark', x, y + .07, z - .01, .05, .14, .03); cbox('dark', x, y + .008, z, .2, .016, .15); cbox('dark', x, y + .01, z + .26, .4, .016, .13)
def papers(x, y, z, a=.1):
    with at(TR(x, y, z), RY(a)): cbox('paper', 0, .012, 0, .22, .024, .3); cbox('paper', .03, .026, .02, .22, .004, .3)
def books(x, y, z):
    for i, (m, w) in enumerate((('red', .3), ('navy', .27), ('green', .28))): cbox(m, x + .01 * i, y + .025 + i * .05, z, w, .045, .2)
def desk(w, d, y, mat='mahog', grand=0):
    """A pedestal desk with its top at height y."""
    hw = w / 2; ped = w * .27
    cbox(mat, 0, y - .03, 0, w, .06, d); cbox('gold', 0, y - .068, 0, w - .03, .018, d - .03); cbox('leather', 0, y + .003, 0, w - .26, .008, d - .24); cbox(mat, 0, y - .13, 0, w - .1, .1, d - .1)
    for s in (-1, 1):
        x = s * (hw - .05 - ped / 2); cbox(mat, x, (y - .1) / 2, 0, ped, y - .16, d - .12); cbox(mat, x, .04, 0, ped + .05, .08, d - .07)
        if grand: panel(x, y * .47, -d / 2 + .06, ped - .12, y * .6); panel(x, y * .47, d / 2 - .06, ped - .12, y * .6, 1)
        else: [cbox('gold', x, y * k, d / 2 - .055, .1, .016, .016) for k in (.3, .52, .72)]
    cbox(mat, 0, y * .52, -d / 2 + .2, w - 2 * ped, y * .7, .04)
    if grand: panel(0, y * .52, -d / 2 + .18, w - 2 * ped - .24, y * .5)

# ---------- the head: a dais of two marble steps, a grand desk, a throne-like chair and two banners ----------
with group('Head'):
    slab('marble', bow(2.1, -1.1, 1.9, .5), 0, .15); slab('gold', bow(2.115, -1.1, 1.912, .51), .125, .142)
    slab('marble', bow(1.82, -.95, 1.88, .38), .15, .3); slab('gold', bow(1.835, -.95, 1.892, .39), .275, .292); slab('red', bow(1.6, -.85, 1.8, .28), .3, .31)
    with at(TR(0, .31, 0)):
        desk(2.5, 1.05, .8, grand=1)
        for sx in (-1, 1):
            for sz in (-1, 1):
                with at(TR(sx * 1.2, 0, sz * .475)): lathe('gold', [(.05, 0), (.05, .05), (.036, .07)], 14); lathe('mahog', [(.036, .07), (.04, .3), (.034, .62)], 14); lathe('gold', [(.034, .62), (.055, .68), (.055, .73)], 14)
        with at(TR(0, .43, -.42), RX(-pi / 2)): lathe('gold', [(.17, 0), (.17, .02), (.145, .03), (.14, .02), (1e-4, .02)], 32)
        star('gold', 0, .43, -.455, .12, .012)
        for s in (-1, 1):
            with at(TR(s * .98, .81, .02), SC(1.15, 1.15, 1.15)): lamp(0)
        screen(.45, .81, -.12); papers(-.12, .81, .22, .06); papers(-.45, .81, .2, -.12); books(-.55, .81, -.2)
        with at(TR(0, 0, .98)): seatback('red', 1.62, .74, True)
        for s in (-1, 1): standard(s * 1.38, 1.42, 3.0, .62, 1.75, 'red', 2)
# ---------- a team lead: one low step, a full desk, an upholstered chair and one banner ----------
with group('Lead'):
    cbox('marble', 0, .055, .28, 2.5, .11, 2.4); cbox('gold', 0, .092, .28, 2.52, .014, 2.42); cbox('navy', 0, .115, .28, 2.24, .01, 2.14)
    with at(TR(0, .12, 0)):
        desk(1.85, .88, .78, grand=1)
        with at(TR(-.66, .79, 0), SC(1.05, 1.05, 1.05)): lamp(0)
        screen(.34, .79, -.1); papers(-.18, .79, .16, .1); star('gold', 0, .4, -.26, .1, .012)
        with at(TR(0, 0, .86)): seatback('navy', 1.24, .62)
        standard(1.0, 1.22, 2.15, .42, .95, 'navy', 1)
# ---------- a team member: a plain desk and chair on the floor ----------
with group('Member'):
    desk(1.0, .66, .75, 'wood')
    with at(TR(-.33, .76, 0), SC(.62, .8, .8)): lamp(0)
    screen(.16, .76, -.08, .4, .27); papers(-.13, .76, .16, -.08)
    with at(TR(0, 0, .75), RY(pi)): chair(); cbox('green', 0, .485, 0, .42, .03, .4)
with group('Chair'): seatback('red', 1.4, .66, True)
