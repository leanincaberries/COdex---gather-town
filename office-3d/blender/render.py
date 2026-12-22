import bpy, sys, math
from mathutils import Vector
blend, out, W, H, spp = sys.argv[-5], sys.argv[-4], int(sys.argv[-3]), int(sys.argv[-2]), int(sys.argv[-1])
VIEWS = dict(gallery=((0, 13.5, 16.6), (0, 10.5, -10), 17), clock=((0, 9.5, -9), (0, 9.5, 15), 38), up=((0, 4.5, .3), (0, 40, 0), 15), floor=((0, 1.7, -13.2), (0, 9, 15), 17), pier=((-2, 13, -3), (13.6 * .383, 14, 13.6 * .924), 26), aerial=((0, 34, 12), (0, 0, -1), 18), high=((0, 19, -13.5), (0, 12.5, 12), 17))
bpy.ops.wm.open_mainfile(filepath=blend); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.threads_mode = 'AUTO'
sc.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, .93, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .05
def light(kind, loc, energy, col=(1, .9, .75), size=1):
    d = bpy.data.lights.new('l', kind); d.energy = energy; d.color = col
    if kind == 'AREA': d.size = size
    else: d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); o.location = loc; sc.collection.objects.link(o); return o
light('POINT', (0, 0, 24), 7000, size=3); light('POINT', (0, 0, 8), 1500, size=2)
for k in range(8):
    a = k * math.pi / 4; light('POINT', (17.5 * math.sin(a), -17.5 * math.cos(a), 17), 900, (1, .95, .85), 2); light('POINT', (17.3 * math.sin(a), -17.3 * math.cos(a), 3.5), 260, (1, .85, .6), .6); light('POINT', (17.3 * math.sin(a), -17.3 * math.cos(a), 9.5), 260, (1, .85, .6), .6)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
for name in sys.argv[sys.argv.index('--') + 1:-5]:
    (x, y, z), (tx, ty, tz), lens = VIEWS[name]; cam.location = (x, -z, y); cam.data.lens = lens
    cam.rotation_euler = (Vector((tx, -tz, ty)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    if name == 'aerial':
        for o in sc.objects: o.hide_render = o.name.startswith('Roof')
    sc.render.filepath = out + name + '.png'; bpy.ops.render.render(write_still=True)
