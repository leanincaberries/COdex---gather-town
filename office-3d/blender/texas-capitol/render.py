import bpy, sys, math
from mathutils import Vector
blend, out, W, H, spp = sys.argv[-5], sys.argv[-4], int(sys.argv[-3]), int(sys.argv[-2]), int(sys.argv[-1])
VIEWS = dict(entry=((0, 1.7, 8.2), (0, 6, -8.9), 17), up=((.6, 1.7, 1.0), (0, 80, 0), 14), upin=((0, 40, 0), (.2, 80, 0), 15), wall=((-4, 1.7, 5), (5, 4.5, -7), 24), brk=((-2, 3.2, 3), (4, 6.6, -7.5), 30), seal=((0, 19, 5.6), (0, 0, -.4), 26), foyer=((0, 1.7, 17), (0, 3, 0), 20), foyer2=((-4.5, 1.7, 12.5), (3, 2.6, 17), 19), corr=((0, 1.7, -8), (0, 2.4, -17), 20), desk=((2.2, 2.1, 1.5), (5.6, .8, -3.4), 28),
    drum=((0, 40, 5.5), (0, 44, -9), 16), win=((0, 39.5, 5), (0, 47, -9), 18), air=((62, 60, 95), (0, 40, 0), 30), south=((0, 20, 125), (0, 44, 0), 28), over=((0, 48, 30), (0, 0, 0), 24), top=((38, 62, 48), (0, 62, 0), 34))
bpy.ops.wm.open_mainfile(filepath=blend); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2; sc.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, .96, .9, 1); bg.inputs[1].default_value = .1
def light(loc, energy, col=(1, .95, .86), size=2):
    d = bpy.data.lights.new('l', 'POINT'); d.energy = energy; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = (loc[0], -loc[2], loc[1]); sc.collection.objects.link(o)
light((0, 12, 0), 1500, size=1.5); light((0, 30, 0), 1900, size=2); light((0, 46, 0), 420, size=2); light((0, 57, 0), 160, size=1.5); light((0, 4, 14), 200, size=.6)
for a in range(6): light((7.6 * math.sin(a), 4.6, 7.6 * math.cos(a)), 38, size=.3)
for a in (1, 2, 3): light((14 * math.sin(a * math.pi / 2), 4, 14 * math.cos(a * math.pi / 2)), 130, size=.4)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.clip_end = 1000; sc.collection.objects.link(cam); sc.camera = cam
for name in sys.argv[sys.argv.index('--') + 1:-5]:
    (x, y, z), (tx, ty, tz), lens = VIEWS[name]; cam.location = (x, -z, y); cam.data.lens = lens; cam.rotation_euler = (Vector((tx, -tz, ty)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if name in ('air', 'south', 'over', 'top'):
        bg.inputs[0].default_value = (.62, .78, 1, 1); bg.inputs[1].default_value = .55; s = bpy.data.lights.new('s', 'SUN'); s.energy = 2.6; s.color = (1, .95, .86); o = bpy.data.objects.new('s', s); o.rotation_euler = (.75, .35, .5); sc.collection.objects.link(o)
        for q in sc.objects: q.hide_render = name == 'over' and q.name.startswith('Roof')
    sc.render.filepath = out + name + '.png'; bpy.ops.render.render(write_still=True)
