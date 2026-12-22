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
