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
MATS = dict(white=T('Carrara marble', 'white', rough=.35), wall=T('Wall marble', 'wall', rough=.4), grey=T('Bardiglio marble', 'grey', rough=.3), red=T('Red marble', 'red', rough=.28), giallo=T('Giallo antico', 'giallo', rough=.3), pink=T('Cottanello marble', 'pink', rough=.28), green=T('Verde antico', 'green', rough=.3),
    mauve=material('Tinted stucco', color=(.52, .44, .42), rough=.8), statue=material('Statuary marble', color=(.88, .86, .81), rough=.5), gold=material('Gilding', color=(.80, .56, .22), rough=.32, metal=1), bronze=material('Dark bronze', color=(.10, .065, .042), rough=.36, metal=.85), bronzegold=material('Gilt bronze', color=(.36, .22, .09), rough=.36, metal=.9), wood=T('Walnut', 'wood', rough=.45), hood=material('Lamp hood', color=(.17, .13, .08), rough=.45, metal=.5),
    carpet=material('Crimson carpet', color=(.26, .03, .04), rough=.95), desktop=T('Screen', 'desktop', rough=.4, emit='t', strength=.4), coffer=T('Gilt coffers', 'coffer', rough=.45, metal=.25), rinceau=T('Gilt scrollwork', 'rinceau', rough=.45, metal=.25), egg=T('Gilt egg and dart', 'egg', rough=.4, metal=.4), cornice=T('Cornice', 'cornice', rough=.5), modil=T('Drum cornice', 'modil', rough=.5), capwhite=T('Marble capital', 'capwhite', rough=.5), capgold=T('Gilt capital', 'capgold', rough=.45, metal=.2),
    frieze=T('Frieze mosaic', 'frieze', rough=.45), tves=T('Tu es Petrus mosaic', 'tves', rough=.45), dome=T('Dome mosaics', 'dome', rough=.55), father=T('Lantern mosaic', 'father', rough=.6), floor=T('Crossing floor', 'floor', rough=.22), floor2=T('Arm floor', 'floor2', rough=.22), panel=T('Inlaid panel', 'panel', rough=.3), panel2=T('Inlaid panel, red', 'panel2', rough=.3),
    window=T('Window', 'window', rough=.5, emit='t', strength=2.2), dove=T('Dove window', 'dove', rough=.5, emit='t', strength=1.6), glow=material('Lamplight', color=(1, .78, .42), emit=True, strength=4), trav=material('Travertine', color=(.74, .68, .57), rough=.85), lead=material('Lead roofing', color=(.40, .47, .52), rough=.6, metal=.2), glassdark=material('Window from outside', color=(.10, .12, .15), rough=.25))
for q in range(2): MATS[f'pend{q}'] = T(f'Evangelist {q + 1}', f'pend{q}', rough=.5)
tris = 0
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{grp}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update()
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in acc['uv'] for uv in f for c in uv])
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{grp}_{mat}', me); bpy.context.scene.collection.objects.link(ob); t = sum(len(f) - 2 for f in acc['f']); tris += t
    if t > 12000: print(grp, mat, t)
print('triangles', tris, 'objects', len(ACC))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'st-peters.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'st-peters.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
print('saved', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('st-peters.blend', 'st-peters.glb')])
