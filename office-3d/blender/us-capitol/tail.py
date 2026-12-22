for k in [k for k in ACC if k[0] == 'Skip']: ACC.pop(k)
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
MATS = dict(sand=T('Aquia sandstone', 'sandstone', rough=.6), stone=T('Carved sandstone', 'stone', rough=.6), iron=material('Painted cast iron', color=(.56, .47, .36), rough=.6), white=material('White painted dome', color=(.80, .79, .76), rough=.6),
    statue=material('Statuary marble', color=(.88, .86, .81), rough=.5), gold=material('Gilding', color=(.80, .54, .16), rough=.34, metal=1), bronze=material('Dark bronze', color=(.10, .075, .055), rough=.36, metal=.8), wood=T('Walnut', 'wood', rough=.45), mahog=material('Red mahogany', color=(.17, .035, .022), rough=.35), hood=material('Lamp hood', color=(.17, .13, .08), rough=.45, metal=.5),
    navy=material('Blue carpet', color=(.022, .04, .11), rough=.95), green=T('Desk leather', 'green', rough=.5), desktop=T('Screen', 'desktop', rough=.4, emit='t', strength=.4), coffer=T('Octagonal coffer', 'coffer', rough=.6), eyeborder=T('Border of the eye', 'eyeborder', rough=.6), fresco=T('Apotheosis of Washington', 'fresco', rough=.75, emit='t', strength=.12),
    history=T('Frieze of American History', 'history', rough=.8), paintings=T('Rotunda paintings', 'paintings', rough=.5), panels=T('Explorer panels', 'panels', rough=.7), reliefs=T('Door reliefs', 'reliefs', rough=.7), clock=T('Clock', 'clock', rough=.4), flower=T('Flowered coffer', 'flower', rough=.6), egg=T('Egg and dart', 'egg', rough=.6), cap=T('Capital', 'cap', rough=.6), key=T('Greek key', 'key', rough=.6), keygold=T('Gilt Greek key', 'keygold', rough=.4, metal=.5),
    floor=T('Seneca sandstone floor', 'floor', rough=.22), window=T('Window', 'window', rough=.5, emit='t', strength=1.6), glow=material('Lamplight', color=(1, .78, .42), emit=True, strength=4), glassdark=material('Window from outside', color=(.10, .12, .15), rough=.25))
tris = 0
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{grp}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update()
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in acc['uv'] for uv in f for c in uv])
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{grp}_{mat}', me); bpy.context.scene.collection.objects.link(ob); t = sum(len(f) - 2 for f in acc['f']); tris += t
    if t > 9000: print(grp, mat, t)
print('triangles', tris, 'objects', len(ACC))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'us-capitol.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'us-capitol.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
print('saved', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('us-capitol.blend', 'us-capitol.glb')])

import slim; slim.slim(os.path.join(OUT, 'us-capitol.glb'))
