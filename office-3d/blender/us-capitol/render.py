import bpy, sys, math
from mathutils import Vector
blend, out, W, H, spp = sys.argv[-5], sys.argv[-4], int(sys.argv[-3]), int(sys.argv[-2]), int(sys.argv[-1])
VIEWS = dict(entry=((0, 1.7, 13.4), (0, 8.5, -14), 15), up=((.4, 1.6, .5), (0, 50, 0), 14), wall=((2, 1.7, 2), (13, 6, 7), 20), gal=((-9, 25.6, 9.5), (6, 20.5, -12), 18), desk=((5, 2.2, 5), (9.5, 1.5, 9), 20), face=((7.9, 3.1, 7.9), (9.3, 3.1, 9.3), 40), wash=((-1.4, 3, 10.6), (-2.62, 3.0, 12.88), 40), stat=((6.2, 2.4, 6.2), (9.3, 2.5, 9.3), 26), eye=((0, 28, 9), (0, 48, -4), 16), air=((62, 62, 100), (0, 36, 0), 30), over=((0, 48, 26), (0, 0, 0), 24), north=((0, 1.7, 2), (0, 6, -14), 16))
bpy.ops.wm.open_mainfile(filepath=blend); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 4; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (1, .95, .88, 1); bg.inputs[1].default_value = .05
L = []
def light(loc, energy, col=(1, .93, .82), size=2):
    d = bpy.data.lights.new('l', 'POINT'); d.energy = energy; d.color = col; d.shadow_soft_size = size; o = bpy.data.objects.new('l', d); o.location = (loc[0], -loc[2], loc[1]); sc.collection.objects.link(o); L.append(o)
light((0, 38, 0), 5200, size=5); light((0, 17, 0), 3000, size=4)
for k in range(4): a = k * math.pi / 2 + .78; light((8 * math.sin(a), 7, 8 * math.cos(a)), 420, size=1.5)
light((0, 47.3, 7.5), 500); light((0, 47.3, -7.5), 500)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.clip_end = 1000; sc.collection.objects.link(cam); sc.camera = cam
for name in sys.argv[sys.argv.index('--') + 1:-5]:
    (x, y, z), (tx, ty, tz), lens = VIEWS[name]; cam.location = (x, -z, y); cam.data.lens = lens; cam.rotation_euler = (Vector((tx, -tz, ty)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if name in ('air', 'over'):
        bg.inputs[1].default_value = .7; s = bpy.data.lights.new('s', 'SUN'); s.energy = 3; o = bpy.data.objects.new('s', s); o.rotation_euler = (.7, .3, .5); sc.collection.objects.link(o)
        for q in sc.objects: q.hide_render = name == 'over' and q.name.startswith('Roof')
    sc.render.filepath = out + name + '.png'; bpy.ops.render.render(write_still=True)
