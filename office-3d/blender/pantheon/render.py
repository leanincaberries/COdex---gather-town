import bpy, sys, math
from mathutils import Vector
W, H, spp = 760, 500, 8
VIEWS = dict(entry=((0, 1.7, 19.5), (0, 10, -21), 17), up=((3, 1.7, 9), (0, 30, -4), 13), door=((0, 1.7, -14), (0, 11, 21), 17), shrine=((-4, 1.7, 3), (-13, 5, 18), 22), side=((4, 1.7, 0), (-21, 6, 0), 18), desk=((7, 2.2, 6), (13.4, .8, 0), 24), upper=((8, 1.7, -8), (-14, 17, 14), 26), cap=((-4, 6, 14), (-8, 10, 20), 40), porch=((0, 1.7, 52), (0, 7, 38), 15), front=((0, 1.7, 100), (0, 14, 50), 26), air=((55, 48, 95), (0, 13, 10), 30), over=((0, 75, 42), (0, 0, 5), 24), oc=((0, 25, 0), (0, 43, 1), 14), back=((-60, 25, -60), (0, 15, 0), 30))
import os
bpy.ops.wm.open_mainfile(filepath='out/pantheon.blend'); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.render.use_persistent_data = True
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.62, .76, 1, 1); bg.inputs[1].default_value = .7
s = bpy.data.lights.new('s', 'SUN'); s.energy = 4; s.angle = .009; o = bpy.data.objects.new('s', s); o.rotation_euler = Vector((-7.1, -20.6, -43)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(o)
def light(loc, e, size=2): d = bpy.data.lights.new('l', 'POINT'); d.energy = e; d.color = (1, .93, .82); d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = (loc[0], -loc[2], loc[1]); sc.collection.objects.link(o)
light((0, 24, 0), 9000, 4); light((0, 7, 0), 1500, 2); light((0, 8, 46), 900, 2)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.clip_end = 1000; sc.collection.objects.link(cam); sc.camera = cam
for n in sys.argv[sys.argv.index('--') + 1:]:
    (x, y, z), (tx, ty, tz), lens = VIEWS[n]; cam.location = (x, -z, y); cam.data.lens = lens; cam.rotation_euler = (Vector((tx, -tz, ty)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for q in sc.objects: q.hide_render = n == 'over' and q.name.startswith('Roof')
    sc.render.filepath = f'out/r-{n}.png'; bpy.ops.render.render(write_still=True)
