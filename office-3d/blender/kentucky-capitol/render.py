import bpy, sys, math
from mathutils import Vector
blend, out, W, H, spp = sys.argv[-5], sys.argv[-4], int(sys.argv[-3]), int(sys.argv[-2]), int(sys.argv[-1])
VIEWS = dict(cmp=((0, 6.6, 6.9), (0, 18.2, -9.2), 23), cface=((-4.6, 3.2, -4.0), (-6.3, 3.5, -6.3), 50), gap=((3, 1.7, 4), (-5.2, 14, -8), 60), lface=((1.6, 3.0, 6.0), (.1, 3.45, 0), 45), entry=((0, 1.7, 7.6), (0, 7.5, -8), 15), west=((6.5, 5.5, 0), (-9, 15.5, 0), 13), up=((1.5, 1.7, 5), (0, 40, -2), 13), dome=((0, 24, 5), (0, 40, -4), 13), pend=((3, 9, 3), (-7, 17, -7), 20), linc=((0, 1.9, 6.5), (0, 3.0, 0), 28), clay=((3, 1.8, -3), (-6.8, 2.6, -6.6), 30), desk=((1.5, 2.2, 5), (6.5, .8, 0), 22), hall=((0, 1.7, 19), (0, 2.4, 0), 18), nave=((-3, 6.8, 0), (19, 11, 0), 20), air=((48, 42, 72), (0, 30, 0), 32), front=((0, 3, 95), (0, 30, 0), 36), over=((0, 52, 34), (0, 0, 0), 26))
bpy.ops.wm.open_mainfile(filepath=blend); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, .95, .88, 1); bg.inputs[1].default_value = .05
L = []
def light(loc, energy, col=(1, .93, .82), size=2):
    d = bpy.data.lights.new('l', 'POINT'); d.energy = energy; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = (loc[0], -loc[2], loc[1]); sc.collection.objects.link(o); L.append(o)
light((0, 40, 0), 2600, size=3); light((0, 14, 0), 1700, size=3)
for k in range(4): a = k * math.pi / 2 + math.pi / 4; light((7.6 * math.sin(a), 9.0, 7.6 * math.cos(a)), 160, size=.5)
for s_ in (-1, 1): light((s_ * 14.5, 17.5, 0), 900, size=2)
light((0, 7.5, 12.8), 60, size=.5); light((0, 7.5, -12.8), 60, size=.5); light((0, 3.9, 14), 60, size=.4)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.clip_end = 1000; sc.collection.objects.link(cam); sc.camera = cam
for name in sys.argv[sys.argv.index('--') + 1:-5]:
    (x, y, z), (tx, ty, tz), lens = VIEWS[name]; cam.location = (x, -z, y); cam.data.lens = lens; cam.rotation_euler = (Vector((tx, -tz, ty)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if name in ('air', 'over', 'front'):
        bg.inputs[1].default_value = .7; s = bpy.data.lights.new('s', 'SUN'); s.energy = 3; o = bpy.data.objects.new('s', s); o.rotation_euler = (.7, .3, .5); sc.collection.objects.link(o)
        for q in sc.objects: q.hide_render = name == 'over' and q.name.startswith('Roof')
    sc.render.resolution_x, sc.render.resolution_y = (720, 960) if name == 'cmp' else (W, H)
    sc.render.filepath = out + name + '.png'; bpy.ops.render.render(write_still=True)
