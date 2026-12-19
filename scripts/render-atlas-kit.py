"""Blender still life for the local racquet room. Optional -- /path/to/kit.blend."""
from math import pi, tau, sin, cos, sqrt
from pathlib import Path
import sys

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def paint(name, rgb, rough=.48):
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    mat.diffuse_color = tuple((x/255)**2.2 for x in bytes.fromhex(rgb)) + (1,)
    shader.inputs['Base Color'].default_value = mat.diffuse_color
    shader.inputs['Roughness'].default_value = rough
    return mat


def stroke(name, points, width, material, cyclic=False):
    path = bpy.data.curves.new(name, 'CURVE')
    path.dimensions = '3D'
    path.bevel_depth, path.bevel_resolution, path.use_fill_caps = width, 3, True
    line = path.splines.new('POLY')
    line.points.add(len(points)-1)
    for p, co in zip(line.points, points):
        p.co = (*co, 1)
    line.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, path)
    bpy.context.collection.objects.link(obj)
    path.materials.append(material)


green = paint('Racing green', '104839', .28)
brass = paint('Ochre trim', 'e4ab55')
leather = paint('Saddle leather', '98412a')
wrap = paint('Overgrip', 'c36c44')
ivory = paint('Ivory', 'fff8dc')
gut = paint('Natural gut', 'ab925d')
felt = paint('Felt', 'c8d734', .93)
angles = [tau*i/144 for i in range(144)]

# Decimetres. A 16 × 19 string bed with a split throat and wrapped grip.
for z, w, material in [(0, .133, green), (.107, .033, brass)]:
    stroke('Head', [(1.58+1.67*cos(t), 1.28*sin(t), z) for t in angles], w, material, True)
for i in range(16):
    y = (i-7.5)*.146
    dx = 1.67*sqrt(1-(y/1.28)**2)
    stroke('Main', [(1.58-dx,y,0),(1.58+dx,y,0)], .016, gut)
for i in range(19):
    x = (i-9)*.158
    dy = 1.28*sqrt(1-(x/1.67)**2)
    stroke('Cross', [(1.58+x,-dy,.02),(1.58+x,dy,.02)], .016, gut)
for side in (-1, 1):
    stroke('Bridge', [(-1.54+2.02*u, side*(.073+.89*u**1.6), 0)
                      for u in [i/40 for i in range(41)]], .111, green)
stroke('Handle', [(-3.49,0,0),(-1.42,0,0)], .172, leather)
stroke('Spiral grip', [(-3.44+1.88*i/600, .162*cos(i*tau/50), .162*sin(i*tau/50))
                       for i in range(601)], .031, wrap)
for x, radius, material in [(-3.5,.213,green),(-1.57,.197,green),(-1.49,.184,brass)]:
    stroke('Ferrule', [(x-.055,0,0),(x+.04,0,0)], radius, material)
for x, y, phase in [(-1.17,1.04,.6),(-1.98,1.15,-.55),(-.27,-1.33,-.24)]:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=28, radius=.35, location=(x,y,.18))
    bpy.context.object.data.materials.append(felt)
    bpy.ops.object.shade_smooth()
    seam = []
    for t in angles:
        a = .95*sin(t*2+phase)
        seam.append((x+.35*cos(a)*cos(t), y+.35*sin(a), .18+.35*cos(a)*sin(t)))
    stroke('Ball seam', seam, .019, ivory, True)

bpy.ops.object.camera_add(location=(-3.2,-5.4,11))
camera = scene.camera = bpy.context.object
camera.rotation_euler = (Vector((0,.10,0))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 7.25
bpy.ops.object.light_add(type='AREA', location=(-3,2,7))
key = bpy.context.object
key.rotation_euler = (-key.location).to_track_quat('-Z','Y').to_euler()
key.data.energy, key.data.size = 680, 5
scene.world = bpy.data.worlds.new('Sky')
if bpy.app.version < (5, 0, 0):
    scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.66,.72,.75,1)
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 20
scene.cycles.use_denoising = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = 660, 420
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 95
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'public/atlas-kit.webp')
if '--' in sys.argv:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
bpy.ops.render.render(write_still=True)
