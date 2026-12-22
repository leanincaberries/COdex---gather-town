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
