import bpy, sys, math
from mathutils import Vector
blend, out, W, H, spp = sys.argv[-5], sys.argv[-4], int(sys.argv[-3]), int(sys.argv[-2]), int(sys.argv[-1])
VIEWS = dict(entry=((0, 1.7, 31), (0, 18, -20), 15), up=((3, 1.7, 12), (0, 75, -3), 13), dome=((0, 53, 19), (0, 88, -8), 14), pier=((-4, 6, -7), (16, 15, 16), 20), bald=((9, 4, 21), (0, 13, 0), 22), apse=((0, 6, -16), (0, 15, -46), 18), desk=((8.5, 2.4, 11), (14, .8, 2), 24), pend=((-6, 30, -6), (17, 41, 17), 24), hall=((0, 1.7, 45), (0, 2.6, 30), 20), air=((75, 85, 120), (0, 48, 0), 28), over=((0, 75, 42), (0, 0, 0), 22))
bpy.ops.wm.open_mainfile(filepath=blend); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, .95, .88, 1); bg.inputs[1].default_value = .05
L = []
def light(loc, energy, col=(1, .93, .82), size=2):
    d = bpy.data.lights.new('l', 'POINT'); d.energy = energy; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = (loc[0], -loc[2], loc[1]); sc.collection.objects.link(o); L.append(o)
light((0, 66, 0), 15000, size=5); light((0, 38, 0), 9000, size=4)
for k in range(4): a = k * math.pi / 2; light((30 * math.sin(a), 24, 30 * math.cos(a)), 4200, size=3); light((15 * math.sin(a), 9, 15 * math.cos(a)), 1100, size=2)
light((0, 5.5, 40), 200, size=.5)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.clip_end = 1000; sc.collection.objects.link(cam); sc.camera = cam
for name in sys.argv[sys.argv.index('--') + 1:-5]:
    (x, y, z), (tx, ty, tz), lens = VIEWS[name]; cam.location = (x, -z, y); cam.data.lens = lens; cam.rotation_euler = (Vector((tx, -tz, ty)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if name in ('air', 'over'):
        bg.inputs[1].default_value = .7; s = bpy.data.lights.new('s', 'SUN'); s.energy = 3; o = bpy.data.objects.new('s', s); o.rotation_euler = (.7, .3, .5); sc.collection.objects.link(o)
        for q in sc.objects: q.hide_render = name == 'over' and q.name.startswith('Roof')
    sc.render.filepath = out + name + '.png'; bpy.ops.render.render(write_still=True)
