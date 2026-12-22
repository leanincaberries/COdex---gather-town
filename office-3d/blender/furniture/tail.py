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
MATS = dict(mahog=T('Mahogany', 'wood', rough=.32), wood=T('Walnut', 'wood', rough=.5), leather=T('Desk leather', 'green', rough=.5), desktop=T('Screen', 'desktop', rough=.4, emit='t', strength=.4), marble=material('Dais marble', color=(.80, .77, .70), rough=.3), gold=material('Gilding', color=(.80, .54, .16), rough=.3, metal=1),
    red=material('Crimson cloth', color=(.27, .018, .03), rough=.9), navy=material('Blue cloth', color=(.022, .045, .15), rough=.9), green=material('Green cloth', color=(.03, .12, .08), rough=.9), dark=material('Black metal', color=(.02, .02, .025), rough=.4), paper=material('Paper', color=(.85, .82, .74), rough=.8), hood=material('Lamp hood', color=(.12, .07, .04), rough=.4, metal=.6), glow=material('Lamplight', color=(1, .78, .42), emit=True, strength=4))
tris = 0
for (grp, mat), acc in sorted(ACC.items()):
    V = np.concatenate(acc['v']); me = bpy.data.meshes.new(f'{grp}_{mat}')
    me.from_pydata([(x, -z, y) for x, y, z in V], [], acc['f']); me.update()
    uvl = me.uv_layers.new(name='UVMap'); uvl.data.foreach_set('uv', [c for f in acc['uv'] for uv in f for c in uv])
    me.polygons.foreach_set('use_smooth', acc['sm']); me.materials.append(MATS[mat]); me.update()
    ob = bpy.data.objects.new(f'{grp}_{mat}', me); bpy.context.scene.collection.objects.link(ob); t = sum(len(f) - 2 for f in acc['f']); tris += t
    if t > 9000: print(grp, mat, t)
print('triangles', tris, 'objects', len(ACC))
bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'ranks.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'ranks.glb'), export_format='GLB', export_yup=True, export_apply=True, export_cameras=False, export_lights=False)
print('saved', [(f, os.path.getsize(os.path.join(OUT, f))) for f in ('ranks.blend', 'ranks.glb')])

import slim; slim.slim(os.path.join(OUT, 'ranks.glb'))
