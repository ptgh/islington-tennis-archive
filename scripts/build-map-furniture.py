"""Rebuild the shared map meshes with Blender, in metres.

blender -b --factory-startup --python-exit-code 1 -P scripts/build-map-furniture.py
Append -- /path/to/furniture.blend to also save an editable scene.
"""
import json
from math import cos, radians, sin, tau
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}


def model(name, colour, offset):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location.x = offset  # Display spacing only. Export relative to each base.
    finish = bpy.data.materials.new(name)
    finish.diffuse_color = (*colour, 1)
    mesh.materials.append(finish)
    parts[name] = (mesh, bmesh.new())
    return parts[name][1]


def rail(bm, profile, length, at=0):
    """Extrude a side elevation along a slat or a support."""
    rings = [[bm.verts.new((x, at + dy, height)) for x, height in profile]
             for dy in (-length / 2, length / 2)]
    for ring in rings:
        bm.faces.new(ring)
    a, b = rings
    for i in range(len(a)):
        bm.faces.new((a[i-1], a[i], b[i], b[i-1]))


def board(bm, x, height, width, thickness, length, tilt=0, at=0, bevel=.008):
    # Round the two exposed longitudinal edges with a single chamfer.
    w, h = width / 2, thickness / 2
    outline = [(-w, -h), (w, -h), (w, h-bevel), (w-bevel, h),
               (-w+bevel, h), (-w, h-bevel)]
    rot = Matrix.Rotation(tilt, 2)
    rail(bm, [(x+dx, height+dz) for dx, dz in (rot @ Vector(p) for p in outline)], length, at)


wood = model("timber", (.39, .24, .13), -1)
iron = model("frame", (.07, .12, .09), -1)
for i in range(4):
    board(wood, (i-1.5)*.135, .455, .121, .056, 1.84)
for i in range(3):
    board(wood, .247+i*.024, .596+i*.133, .116, .045, 1.84, 1.395)
for y in (-.68, .68):
    rail(iron, [(-.28, 0), (-.205, .427), (.27, .427), (.36, .915),
                (.414, .915), (.305, .363), (-.146, .363), (-.21, 0)], .065, y)
    rail(iron, [(.155, .363), (.215, .363), (.293, 0), (.222, 0)], .065, y)

housing = model("housing", (.09, .14, .12), 1)
glass = model("lens", (.82, .81, .7), 1)
for h, base, tip, bottom in [(.62, .115, .094, 0), (5.98, .071, .046, .62)]:
    bmesh.ops.create_cone(housing, cap_ends=True, cap_tris=False, segments=8,
                          radius1=base, radius2=tip, depth=h,
                          matrix=Matrix.Translation((0, 0, bottom+h/2)))
rail(housing, [(-.14, 6.52), (.06, 6.52), (.06, 6.655), (-.14, 6.655)], 1.35)
for y in (-.355, .355):
    # Paired downward-facing lamps with projecting hoods, facing local -X.
    rail(housing, [(-.505, 6.817), (-.234, 6.401), (-.091, 6.499),
                   (-.134, 6.728), (-.336, 6.863)], .624, y)
    board(glass, -.371, 6.607, .423, .035, .552, -1.0, y)

# Tapered street standard with a swan neck. Centre the lantern one metre
# towards the street, 4.8 m above the foot, matching the map's light pools.
post = model("streetPost", (.07, .12, .1), 2.5)
diffuser = model("streetGlass", (.87, .8, .58), 2.5)


def sweep(bm, profile, sides=8):
    rings = []
    for reach, height, radius, tilt in profile:
        ring = []
        for i in range(sides):
            x = radius * cos(tau*i/sides)
            r = radius * sin(tau*i/sides)
            ring.append(bm.verts.new((x, -reach+r*cos(radians(tilt)), height+r*sin(radians(tilt)))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i-1], a[i], b[i], b[i-1]))
    for cap in (rings[0], rings[-1]):
        bm.faces.new(cap)


sweep(post, [(0, 0, .16, 0), (0, .12, .16, 0), (0, .19, .125, 0),
             (0, .84, .105, 0), (0, .93, .078, 0), (0, 4.64, .054, 0),
             (.064, 4.91, .052, 30), (.24, 5.1, .051, 60),
             (.52, 5.17, .05, 90), (.82, 5.12, .05, 115),
             (1, 4.99, .048, 145)], 6)
sweep(post, [(1, 4.908, .32, 0), (1, 4.96, .32, 0), (1, 5.06, .09, 0)])
sweep(diffuser, [(1, 4.66, .10, 0), (1, 4.72, .20, 0), (1, 4.92, .252, 0)])

# A unit opening facing -Y. The map scales the width and height to the pane,
# while the depth of the reveals and the projecting sill stays in metres.
window = model("window", (.81, .76, .65), -2.4)
bpy.data.objects["window"].location.z = 1


def moulding(profile, vertical=False, span=.5, ends=False):
    # Open backs sit against the glass. Wind strips towards the outside.
    rows = []
    for u, depth in profile:
        rows.append([window.verts.new((u, -depth, -v) if vertical else (v, -depth, u))
                     for v in (-span, span)])
    for a, b in zip(rows, rows[1:]):
        window.faces.new((a[0], a[1], b[1], b[0]))
    if ends:
        window.faces.new([a[0] for a in rows])
        window.faces.new([a[1] for a in reversed(rows)])


moulding([(-.573, -.083), (-.573, .21), (-.508, .21), (-.49, -.083)], span=.578, ends=True)
moulding([(-.022, 0), (0, .048), (.022, 0)], vertical=True)
moulding([(-.016, 0), (0, .054), (.016, 0)])
moulding([(-.53, .083), (-.476, 0)], vertical=True)
moulding([(.476, 0), (.53, .083)], vertical=True)
moulding([(.473, 0), (.531, .083)], span=.53)
bmesh.ops.remove_doubles(window, verts=list(window.verts), dist=.0001)

# Triangulate in Blender. Store shared corners in millimetres, with Y up for
# Three.js. Normals and timber UVs are derived once when the map is created.
export = {}
for name, (mesh, bm) in parts.items():
    if bm is not window:
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    mesh.calc_loop_triangles()
    positions = [round(v*1000) for p in mesh.vertices for v in (p.co.x, p.co.z, -p.co.y)]
    indices = [i for t in mesh.loop_triangles for i in t.vertices]
    export[name] = {"positions": positions, "indices": indices}
    print(name, len(indices)//3, "triangles")

dest = Path(__file__).resolve().parents[1] / "src/scene/map-furniture.json"
dest.write_text(json.dumps(export, separators=(",", ":")) + "\n")
if "--" in sys.argv:
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index("--")+1])
