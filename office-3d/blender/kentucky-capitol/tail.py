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
