# check picture: python3 render.py ranks.blend out.png
import bpy, sys, math
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=sys.argv[-2]); sc = bpy.context.scene
X = dict(Head=0, Lead=4.3, Member=7.3, Chair=9.2)
for o in list(sc.objects): o.location.x += X[o.name.split('_')[0]]
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -.001))
sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x = 1500; sc.render.resolution_y = 1100
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .95, .88, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6
d = bpy.data.lights.new('l', 'AREA'); d.energy = 900; d.size = 6; o = bpy.data.objects.new('l', d); o.location = (3, 6, 8); o.rotation_euler = (-.6, 0, 0); sc.collection.objects.link(o)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
def shot(p, t, lens, f): cam.location = p; cam.data.lens = lens; cam.rotation_euler = (Vector(t) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = f; bpy.ops.render.render(write_still=True)
sc.render.resolution_y = 560; shot((3.2, 9.5, 3.0), (4.0, 0, 1.1), 27, sys.argv[-1] + 'a.png'); shot((6.5, -7.5, 3.4), (4.0, 0, .9), 27, sys.argv[-1] + 'b.png')
