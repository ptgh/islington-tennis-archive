"""Blender miniatures for tournament surfaces. Optional -- /path/to/tour.blend."""
from math import cos, sin, tau
from pathlib import Path
import sys

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.world = bpy.data.worlds.new('Overcast sky')
scene.world.color = (.56, .62, .68)
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 18
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = 480, 320
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 95


def paint(name, hex_code):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = tuple((n/255)**2.2 for n in bytes.fromhex(hex_code)) + (1,)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Roughness'].default_value = .76
    return mat


def block(name, pos, dims, mat, bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        edge = obj.modifiers.new('Rounded corners', 'BEVEL')
        edge.width, edge.segments = bevel, 3
    return obj


ivory = paint('Chalk', 'fffaec')
dark = paint('Deep green', '153c36')
brass = paint('Brass', 'd8ab5e')
wood = paint('Maple', 'cfa979')
block('Plinth', (0,0,-.86), (31.2,16.6,1.12), wood, .38)
edge = block('Runback', (0,0,-.27), (31.04,16.44,.54), dark, .19)
# Length and width in metres. Exaggerate the chalk for small displays.
strips = []
for i in range(12):
    strips.append(block('Surface', ((i-5.5)*23.77/12,0,.008), (23.77/12,10.97,.016), dark))
for side in (-1,1):
    for y in (5.485,4.115):
        block('Sideline', (0,side*y,.032), (23.91,.155,.03), ivory)
    block('Baseline', (side*11.885,0,.036), (.20,11.09,.03), ivory)
    block('Service line', (side*6.40,0,.036), (.15,8.23,.03), ivory)
    block('Net post', (0,side*6.41,.71), (.31,.31,1.42), dark, .04)
    block('Brass cap', (0,side*6.41,1.45), (.34,.34,.14), brass, .04)
block('Centre service', (0,0,.041), (12.8,.14,.03), ivory)
for i in range(-24,25):
    h = 1.05+.23*(i/24)**2
    block('Net cord', (0,i*.26,h/2), (.042,.053,h), dark)
for i in range(4):
    block('Mesh', (0,0,.22+i*.255), (.054,12.7,.056), dark)
for side in (-1,1):
    tape = block('Net tape', (0,side*3.18,1.17), (.14,6.41,.19), ivory)
    tape.rotation_euler.x = side*.036

# Open-front spectator stand. Keep the playing lines visible even at icon size.
bench = paint('Seat backs', '276456')
block('Stand footing', (0,10,-.86), (30,4.7,1.10), wood, .28)
for row in range(4):
    y, h = 8.5 + row*.95, .38 + row*.76
    block('Terrace', (0,y,(h-.36)/2), (29.6,1,h+.36), ivory, .055)
    for section in (-1,0,1):
        x = section*9.85
        block('Seat row', (x,y,h+.15), (8.75,.75,.36), dark, .08)
        for seat in range(10):
            block('Seat back', (x+(seat-4.5)*.872,y+.28,h+.54), (.79,.23,.78), bench, .09)
    for aisle in (-1,1):
        block('Aisle step', (aisle*4.93,y+.27,h+.16), (.92,.46,.32), wood)

for side in (-1,1):
    block('End screen', (side*15.1,0,1.05), (.34,16.1,2.1), dark, .1)
    block('Screen trim', (side*15.1,0,2.12), (.37,16.1,.11), ivory)
    block('Changeover seat', (side*3.7,7.12,.4), (2.4,.8,.8), ivory, .08)
    block('Parasol pole', (side*3.7,7.56,1.6), (.12,.12,3.2), brass)
    bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=1.43, radius2=.19,
                                    depth=.68, location=(side*3.7,7.33,3.04))
    canopy = bpy.context.object
    canopy.name = 'Striped canopy'
    canopy.data.materials.append(ivory)
    canopy.data.materials.append(bench)
    for face in canopy.data.polygons:
        if len(face.vertices) == 4:
            face.material_index = face.index % 2

bpy.ops.object.camera_add(location=(25,-39,35))
camera = scene.camera = bpy.context.object
camera.rotation_euler = (Vector((0,2.2,.85))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 43
bpy.ops.object.light_add(type='SUN', location=(-25,-7,29))
sun = bpy.context.object
sun.rotation_euler = (-sun.location).to_track_quat('-Z','Y').to_euler()
sun.data.energy, sun.data.angle = 2.8, .12
def gulf_stand():
    """A palm-lined, sail-shaded stand for the illustrated Gulf hard courts."""
    sand = paint('Sandstone', 'e4b772')
    leaf = [paint('Palm', '317153'), paint('Palm tips', '72a249')]
    for x in (-14, 14):
        block('Planter', (x, 10, 3.47), (1.64, 1.6, 1.26), sand, .15)
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=.32, radius2=.21,
                                        depth=4.6, location=(x, 10, 6.15))
        bpy.context.object.data.materials.append(wood)
        for i in range(13):
            a = i*tau/13
            length = 3.1 if i%2 else 2.4
            verts, faces = [], []
            for j in range(7):
                t = j/6
                z = 8.42 + 3.6*t*(1-t) + (.72 if i%2 else -.83)*t
                for k in (-1, 0, 1):
                    w = k*(.02+.5*sin(t*3.14159))
                    verts.append((x+length*t*cos(a)-w*sin(a), 10+length*t*sin(a)+w*cos(a), z-abs(w)*.43))
                if j:
                    for m in (3*j, 3*j+1):
                        faces.append((m-3, m, m+1, m-2))
            mesh = bpy.data.meshes.new('Arched frond')
            mesh.from_pydata(verts, [], faces)
            mesh.materials.append(leaf[i%2])
            scene.collection.objects.link(bpy.data.objects.new('Frond', mesh))
    for x in (-8, 0, 8):
        # Saddle roof, swept upwards at opposite corners above the back rows.
        block('Mast', (x,11.9,3.21), (.18,.18,6.6), brass)
        verts = [(x+4*u,10.9+2.35*v,6.15+1.14*u*v+.37*v) for v in (-1,0,1) for u in (-1,0,1)]
        mesh = bpy.data.meshes.new('Shade sail')
        mesh.from_pydata(verts, [], [(i,i+1,i+4,i+3) for i in (0,1,3,4)])
        mesh.materials.append(ivory)
        scene.collection.objects.link(bpy.data.objects.new('Sail', mesh))


surfaces = (
    ('hard','286460','397fbd','397fbd','3574a1'), ('clay','ad5737','d77950','d77950','b65432'),
    ('green-clay','365249','6c8874','6c8874','32816e'), ('grass','33634a','88ad5e','779b4e','604778'),
    ('gulf','30647a','398ccc','398ccc','942f4b'),
)
for name, outside, court, stripe, trim in surfaces:
    if name == 'gulf':
        gulf_stand()
        camera.data.ortho_scale = 48
        camera.rotation_euler = (Vector((0,2.5,2.65))-camera.location).to_track_quat('-Z','Y').to_euler()
    bench.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = tuple((n/255)**2.2 for n in bytes.fromhex(trim)) + (1,)
    edge.data.materials[0] = paint(name+' surround', outside)
    colours = [paint(name+' field', court), paint(name+' return', stripe)]
    for i, obj in enumerate(strips):
        obj.data.materials[0] = colours[i%2]
    for material in [*colours, edge.data.materials[0]]:
        material.use_fake_user = True
    scene.render.filepath = str(Path(__file__).resolve().parents[1] / f'public/tour-{name}.webp')
    bpy.ops.render.render(write_still=True)
if '--' in sys.argv:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
