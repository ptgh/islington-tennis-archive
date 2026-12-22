"""Render the illustrated London map markers. Dimensions are artistic, not surveyed.

blender -b --factory-startup --python-exit-code 1 -P scripts/render-atlas-miniatures.py
Append -- /path/to/dir for editable Blender files outside the website.
"""
from math import pi, sin, cos, tau
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1] / 'public'
PAPER, SLATE, INK, BRICK, GLASS = 'fff5d9', '3b5050', '183f34', 'ac5033', '214447'
LEAVES, MOSS, GRASS, SKY = '467536', '88a849', '569354', '478ca1'


def colour(hex_code):
    if hex_code not in paints:
        m = bpy.data.materials.new(hex_code)
        m.diffuse_color = tuple((v/255)**2.2 for v in bytes.fromhex(hex_code)) + (1,)
        if bpy.app.version < (5, 0, 0):
            m.use_nodes = True
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = m.diffuse_color
        bsdf.inputs['Roughness'].default_value = .74
        paints[hex_code] = m
    return paints[hex_code]


def finish(obj, paint, radius=0):
    obj.data.materials.append(colour(paint))
    if radius:
        bevel = obj.modifiers.new('Soft edges', 'BEVEL')
        bevel.width = radius
        bevel.segments = 3


def box(x, y, z, w, d, h, paint, radius=0, pitch=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    obj = bpy.context.object
    obj.data.transform(Matrix.Diagonal((w, d, h, 1)))
    obj.rotation_euler.y = pitch
    finish(obj, paint, radius)
    return obj


def tree(x, y, size, paint):
    box(x, y, size*.43, .12, .12, size*.85, '70402b')
    for dx, dz, r in [(0, .82, .36), (.18, .64, .25), (-.15, .65, .28)]:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r*size,
            location=(x+dx*size, y, dz*size))
        finish(bpy.context.object, paint)


def court(x, y, width, length, paint):
    def stripe(a, b, w, d):
        box(x+a*width, y+b*length, .083, w*width, d*length, .018, PAPER)
    box(x, y, .045, width*1.22, length*1.16, .06, paint)
    if paint != SKY:
        for i in range(0, 10, 2):
            box(x, y+(i-4.5)*length*.116, .076, width*1.22, length*.116, .003,
                '50874d' if paint == '437946' else '86b45b')
    for side in (-1, 1):
        for offset in (.49, .37):
            stripe(side*offset, 0, .017, 1)
        stripe(0, side*.496, 1, .009)
        stripe(0, side*.267, .75, .009)
        box(x+side*width*.545, y, .194, .07, .07, .27, INK)
    stripe(0, 0, .016, .54)
    box(x, y, .18, width*1.09, .05, .21, INK)
    box(x, y, .295, width*1.11, .055, .032, PAPER)


def facade(x, y, width, height, bays, paint, terrace=False):
    box(x, y+.92, height/2, width, 1.84, height, paint, .025)
    for z in (.14, height*.52, height):
        box(x, y+.92, z, width+.08, 1.94, .075, PAPER)
    for i in range(bays):
        a = x+width*((i+.5)/bays-.5)
        for z in (.30, .77):
            if terrace and i == 0 and z == .30:
                box(a, y, .53, .57, .14, 1.06, PAPER)
                box(a, y-.08, .47, .43, .08, .9, INK)
                box(a, y-.2, .09, .69, .34, .15, 'd3c9af')
                continue
            box(a, y, height*z, width/bays*.58, .11, height*.33, PAPER)
            box(a, y-.06, height*z, width/bays*.43, .06, height*.27, GLASS)
            box(a, y-.1, height*z+.065, width/bays*.45, .035, .04, PAPER)
    if terrace:
        for side in (-1, 1):
            roof = box(x, y+.92+side*.51, height+.29, width, 1.16, .14, SLATE, .025)
            roof.rotation_euler.x = -side*.44
        box(x, y+.92, height+.53, width, .11, .12, '71807e', .025)
    else:
        box(x, y+.9, height+.14, width+.2, 2.1, .2, SLATE, .06)


def planting(x, y):
    box(x, y, .18, 1.85, .43, .33, LEAVES, .13)
    for i in range(7):
        box(x+(i-3)*.24, y, .35, .22, .28, .19, 'a773ac' if i%3 else PAPER, .08)


def queens():
    facade(0, 1.18, 9, 2.35, 11, BRICK)
    facade(0, .78, 1.9, 2.9, 2, 'c9784b')
    for side in (-1, 1):
        box(.56*side, 1.68, 3.44, 1.48, 2.24, .17, SLATE, .035, side*.61)
        box(side*3.65, 2.53, 2.82, .35, .49, 1.1, BRICK)
        box(side*3.65, 2.53, 3.36, .48, .57, .12, PAPER)
        box(2.83*side, .89, 1.43, 3.52, .87, .13, PAPER)
        box(2.83*side, .48, 1.89, 3.52, .075, .08, PAPER)
        for i in range(13):
            box(side*(1.18+i*.274), .48, 1.67, .053, .06, .44, PAPER)
        for col in range(5):
            box(side*(1.26+col*.8), .55, .75, .085, .085, 1.5, PAPER)
        court(2.18*side, -2, 3.1, 3.54, '437946')
        planting(side*2.18, -4.42)
    box(0, -1.91, .035, .54, 5.58, .03, 'd5c29a')
    box(0, 1.67, 3.16, 1.01, 1.89, .53, 'c9784b')
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=.36, depth=.16,
        rotation=(pi/2, 0, 0), location=(0, .64, 3.07))
    finish(bpy.context.object, PAPER)
    box(0, .54, 3.19, .05, .05, .25, INK)
    box(.1, .54, 3.07, .2, .05, .05, INK)


def wimbledon():
    # Each concentric terrace has a rounded opening and a solid outer fascia.
    def ring(rx, ry, thickness, z, height, paint):
        verts, faces, count = [], [], 80
        for i in range(count):
            a = i*tau/count
            for inset, lift in [(0, 0), (0, height), (thickness, height), (thickness, 0)]:
                verts.append(((rx-inset)*cos(a), (ry-inset)*sin(a), z+lift))
            for k in range(4):
                n, m = i*4, (i+1)%count*4
                faces.append((n+k, m+k, m+(k+1)%4, n+(k+1)%4))
        mesh = bpy.data.meshes.new('Terrace')
        mesh.from_pydata(verts, [], faces)
        obj = bpy.data.objects.new('Terrace', mesh)
        bpy.context.collection.objects.link(obj)
        finish(obj, paint, .028)
    ring(5.17, 4.16, .54, .01, 1.72, 'c3b48c')
    ring(5.21, 4.21, .18, 1.14, .47, '35635a')
    ring(5.25, 4.25, .18, 1.08, .09, PAPER)
    for i in range(5):
        ring(3.58+i*.32, 2.65+i*.32, .41, .04, .32+i*.31, INK if i%2 else '2a5a45')
    for i in range(44):
        a = tau*i/44
        box(5.13*cos(a), 4.14*sin(a), .84, .22, .21, 1.43, INK)
    ring(5.41, 4.41, 1.31, 1.79, .31, PAPER)
    ring(5.36, 4.36, .1, 2.10, .06, 'a0ae97')
    ring(4.16, 3.16, .1, 2.10, .09, 'bdc4b1')
    for i in range(40):
        a = tau*i/40
        if abs(cos(a)) > .5:
            rib = box(4.74*cos(a), 3.74*sin(a), 2.13, 1.19, .073, .08, 'c8cab5', .018)
            rib.rotation_euler.z = a
    for side in (-1, 1):
        planting(side*2.55, -4.25)
        for i in range(4):
            box(0, side*(3.15+i*.23), 2.19, 3.85, .2, .25, PAPER, .06)
        for x in (-1.87, 1.87):
            box(x, side*3.49, 2.33, .08, 1.04, .11, SLATE)
    # The compressed bowl has a shallow, raised show court on its long axis.
    before = set(scene.objects)
    court(0, 0, 2.04, 4.9, '76a54f')
    for obj in set(scene.objects) - before:
        obj.location = (-obj.location.y, obj.location.x+.33, obj.location.z+.66)
        obj.rotation_euler.z = pi/2
    box(0, 4, 2.87, .08, .08, 1.6, INK)
    box(.64, 4, 3.34, 1.26, .08, .62, '66447b')


def islington():
    for i, brick in enumerate(['ae6845', 'a8553a', 'cb8651']):
        x = (i-1)*2.5
        facade(x, 2.13, 2.5, 2.24, 3, brick, terrace=True)
        box(x+.78, 3.05, 2.85, .36, .45, .8, brick)
        box(x+.78, 3.05, 3.24, .42, .5, .09, PAPER)
        for offset in (-.1, .1):
            box(x+.78+offset, 3.05, 3.39, .13, .17, .26, BRICK)
        court(x*1.24, -1.14, 2.35, 4.72, SKY)
    box(0, 1.76, .032, 9.52, .64, .025, 'd4c6a6')
    for side in (-1, 1):
        planting(side*3.13, -4.43)
        for foot in (-.48, .48):
            box(side*1.04+foot, -4.4, .19, .085, .3, .32, INK)
        box(side*1.04, -4.4, .36, 1.38, .36, .095, 'ab6533', .035)
        box(side*1.04, -4.56, .55, 1.38, .085, .24, 'bb7548', .035)
        for i in range(5):
            box(4.73*side, -3.9+i*1.4, .54, .07, .07, 1.1, INK)
        box(4.73*side, -1.1, 1.08, .065, 5.7, .065, INK)


for name, build in [('wimbledon', wimbledon), ('queens', queens), ('islington', islington)]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    paints = {}
    box(0, 0, -.35, 12, 9.5, .5, 'd8be86', .15)
    box(0, 0, -.09, 12, 9.5, .21, '879f58', .1)
    build()
    for side in (-1, 1):
        for j, (y, h) in enumerate([(-3.4, 1.52), (-2.35, 1.12), (2.45, 2.15), (3.65, 1.43)]):
            tree(side*5.25, y, h, LEAVES if j%2==0 else MOSS)
    bpy.ops.object.camera_add(location=(-7, -13, 11.5))
    cam = scene.camera = bpy.context.object
    cam.rotation_euler = (Vector((0, 0, .85))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 17
    bpy.ops.object.light_add(type='SUN', location=(-5, -6, 10))
    key = bpy.context.object
    key.rotation_euler = (-key.location).to_track_quat('-Z', 'Y').to_euler()
    key.data.energy = 3.6
    key.data.angle = .2
    scene.world = bpy.data.worlds.new('Sky')
    if bpy.app.version < (5, 0, 0):
        scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.71, .75, .82, 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 18
    scene.cycles.use_denoising = True
    scene.view_settings.view_transform = 'Khronos PBR Neutral'
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 720, 480
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 92
    scene.render.filepath = str(ROOT / f'atlas-{name}.webp')
    if '--' in sys.argv:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(sys.argv[-1]) / f'atlas-{name}.blend'))
    bpy.ops.render.render(write_still=True)
