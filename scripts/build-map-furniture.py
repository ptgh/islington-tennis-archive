"""Rebuild the shared map meshes with Blender, in metres.

blender -b --factory-startup --python-exit-code 1 -P scripts/build-map-furniture.py
Append -- /path/to/furniture.blend to also save an editable scene.
"""
import json
from math import cos, radians, sin, sqrt, tau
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
    outline = [(-w, -h), (w, -h), (w, h), (-w, h)]
    if bevel:
        outline[2:] = [(w, h-bevel), (w-bevel, h), (-w+bevel, h), (-w, h-bevel)]
    rot = Matrix.Rotation(tilt, 2)
    rail(bm, [(x+dx, height+dz) for dx, dz in (rot @ Vector(p) for p in outline)], length, at)


wood = model("timber", (.39, .24, .13), -1)
iron = model("frame", (.07, .12, .09), -1)
studs = model("benchBrass", (.68, .45, .18), -1)
# Round the leading edge only. Keep the 483 mm seat height under the
# resting player, bag and flask, and the original pitch of the back.
rail(wood, [(-.263, .427), (-.142, .427), (-.142, .483),
            (-.249, .483), (-.263, .469)], 1.84)
for i in range(1, 4):
    board(wood, (i-1.5)*.135, .455, .121, .056, 1.84, bevel=0)
for i in range(2):
    board(wood, .247+i*.024, .596+i*.133, .116, .045, 1.84, 1.395, bevel=0)


# Keep the raised centre of the rail inside the towel's 170 mm offset.
# Mount the brasswork in the same inclined plane, 3 mm proud of the timber.
def back_point(along, up, depth):
    dx, dz = Matrix.Rotation(1.395, 2) @ Vector((up, depth))
    return (.295+dx, along, .862+dz)


first = len(wood.verts)
# The flat crown frames a brass tennis ball. Drop the shoulders before
# the towel and soften the ends over the cast arms.
rail(wood, [(-.92, -.058), (.92, -.058), (.92, .012), (.847, .062),
            (.167, .047), (.111, .133), (-.111, .133),
            (-.167, .047), (-.847, .062), (-.92, .012)], .045)
for v in list(wood.verts)[first:]:
    v.co = back_point(v.co.x, v.co.z, v.co.y)
# Three pieces leave the timber visible through the curved seams.
ball_cap = [(-.84, .54), (-.39, .91), (.39, .91), (.84, .54), (0, .28)]
half_band = [(-1, 0), (-.91, .37), (-.34, .16), (.34, .16), (.91, .37)]
seam_angle = Matrix.Rotation(-.52, 2)
for panel in (ball_cap, [(-x, -y) for x, y in ball_cap],
              half_band + [(-x, -y) for x, y in half_band]):
    studs.faces.new([studs.verts.new(back_point(y, z+.037, .0255))
                     for y, z in (seam_angle @ Vector(p) * .082 for p in panel)])
for y in (-.68, .68):
    # Taper a narrow brass inlay towards the centre.
    left, right = (-.77, -.22) if y < 0 else (.22, .77)
    studs.faces.new([studs.verts.new(back_point(x, z, .0255))
                     for x, z in [(left, 0), (y, .018), (right, 0), (y, -.018)]])
    # Open up the arch under the seat. Move one bend from each cast
    # arm into the leg profile to keep the existing triangle budget.
    rail(iron, [(-.28, 0), (-.205, .427), (.235, .427), (.315, .875),
                (.373, .875), (.293, 0), (.222, 0), (.144, .344),
                (-.105, .344), (-.21, 0)], .065, y)
# Cast arms turn down into the leading board. Their inner faces start
# at 880 mm, beyond the courtside holdall, drinks flask and spare balls.
for y in (-.898, .898):
    rail(iron, [(-.217, .478), (-.165, .692), (-.119, .733), (.267, .717),
                (.263, .677), (-.118, .658), (-.16, .478)], .036, y)

housing = model("housing", (.09, .14, .12), 1)
fins = model("lampFins", (.26, .32, .28), 1)
glass = model("lens", (.82, .81, .7), 1)
# A hexagonal base and triangular crossarm leave room for three
# pressed cooling vanes per head. Only the socket shoulder needs a cap.
for h, base, tip, bottom in [(.62, .115, .094, 0), (5.915, .071, .046, .62)]:
    bmesh.ops.create_cone(housing, cap_ends=bottom == 0, cap_tris=False, segments=6,
                          radius1=base, radius2=tip, depth=h,
                          matrix=Matrix.Translation((0, 0, bottom+h/2))
                          @ Matrix.Diagonal((2/sqrt(3), 1, 1, 1)))
for face in list(housing.faces):
    if all(v.co.z == 0 for v in face.verts):
        housing.faces.remove(face)
rail(housing, [(-.14, 6.52), (.06, 6.52), (-.041, 6.655)], 1.35)
for y in (-.355, .355):
    rail(housing, [(-.505, 6.805), (-.228, 6.401), (-.091, 6.499),
                   (-.091, 6.609), (-.334, 6.863), (-.469, 6.863)], .624, y)
    # Shorten each folded edge so both ends slope down into the casting.
    for x, z, length in [(-.111, 6.625, .424), (-.18, 6.697, .53), (-.249, 6.769, .482)]:
        half = length/2
        profile = [(0, 0, half), (-.006, .055, half-.057), (-.052, .054, half)]
        a, b = [[fins.verts.new((x+dx, y+s*span, z+dz)) for dx, dz, span in profile]
                for s in (-1, 1)]
        fins.faces.new(a)
        fins.faces.new(b)
        for i in range(3):
            fins.faces.new((a[i-1], a[i], b[i], b[i-1]))
    # Six flush panels face down towards local -X. Keep the original glass
    # bounds so floodlightGlow still finds the same centre in the scene.
    for at in (y-.192, y, y+.192):
        for top, bottom in [((-.50, 6.79), (-.38, 6.615)),
                            ((-.366, 6.595), (-.246, 6.42))]:
            glass.faces.new([glass.verts.new((x, at+side, z)) for (x, z), side in
                             [(top, -.084), (top, .084), (bottom, .084), (bottom, -.084)]])

# Tapered street standard with a swan neck. Centre the lantern one metre
# towards the street, 4.8 m above the foot, matching the map's light pools.
post = model("streetPost", (.07, .12, .1), 2.5)
diffuser = model("streetGlass", (.87, .8, .58), 2.5)
rim = model("streetRim", (.45, .3, .125), 2.5)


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
    return bm.faces.new(rings[0]), bm.faces.new(rings[-1])


pole_ends = sweep(post, [
    (0, 0, .16, 0), (0, .19, .125, 0), (0, .84, .105, 0), (0, .93, .078, 0),
    (0, 4.64, .054, 0), (.064, 4.91, .052, 30), (.24, 5.1, .051, 60),
    (.52, 5.17, .05, 90), (.82, 5.12, .05, 115), (1, 4.99, .048, 145)], 6)
# A cast brass ring braces the crook against the stay. Its triangular
# section catches the light on both sides of the street.
stay_ends = sweep(post, [(.024, 4.43, .03, 56), (.384, 4.69, .026, 44),
                         (.578, 5.158, .024, 22)], 4)
brace = [[rim.verts.new((x, -.254 + r*cos(i*tau/8), 4.85 + r*sin(i*tau/8)))
          for x, r in [(-.026, .15), (.026, .15), (0, .19)]] for i in range(8)]
for i, row in enumerate(brace):
    prev = brace[i-1]
    for j in range(3):
        rim.faces.new((prev[j-1], prev[j], row[j], row[j-1]))
# Seat the shade flush on the rolled lip, clear of the night bulb.
_, rim_top = sweep(rim, [(1, 4.908, .32, 0), (1, 4.945, .314, 0)])


# Fold the shade into eight flutes. Let a tapered brass seam rise
# from the middle of each panel to the cap, above the rolled rim.
def shade_ring(radius, height, offset=0):
    return [(radius*cos(a), -1+radius*sin(a), height)
            for a in ((i+offset)*tau/8 for i in range(8))]


flutes = shade_ring(.209, 5.034, .5)
edge = [post.verts.new(v) for v in shade_ring(.314, 4.945)]
cap = shade_ring(.09, 5.06)
tips = [post.verts.new(v) for v in cap]
stars = [rim.verts.new(v) for v in cap]
shade_faces = {post: [post.faces.new(tips)], rim: []}
for i in range(8):
    ridge = post.verts.new(flutes[i-1])
    for face in [(edge[i-1], edge[i], ridge), (edge[i-1], ridge, tips[i-1]),
                 (ridge, edge[i], tips[i])]:
        shade_faces[post].append(post.faces.new(face))
    shade_faces[rim].append(rim.faces.new((stars[i-1], rim.verts.new(ridge.co), stars[i])))
_, glass_top = sweep(diffuser, [(1, 4.66, .10, 0), (1, 4.72, .20, 0), (1, 4.92, .252, 0)])
lamp_caps = {"streetPost": (*pole_ends, *stay_ends),
             "streetRim": (rim_top,), "streetGlass": (glass_top,)}

# The bus flag faces the carriageway on both sides. Centre the red
# roundel at the original height of 2.99 m, 70 mm from the pole axis.
stop_post = model("stopPost", (.065, .105, .095), 19)
enamel = model("stopEnamel", (.9, .86, .74), 19)
trim = model("stopTrim", (.57, .045, .03), 19)
sweep(stop_post, [(0, 0, .10, 0), (0, .11, .10, 0), (0, .17, .074, 0),
                  (0, .54, .065, 0), (0, .61, .048, 0), (0, 2.24, .048, 0),
                  (0, 2.28, .075, 0), (0, 2.31, .052, 0)], 8)
# The ground and flag close both ends of the pole.
for face in list(stop_post.faces):
    if len(face.verts) == 8:
        stop_post.faces.remove(face)
sweep(trim, [(0, 2.048, .052, 0), (0, 2.154, .052, 0)], 8)


def flag_outline(w, low, high, r):
    # Two short facets carry the radius around each corner.
    d = .293 * r
    return [(-w+r, low), (w-r, low), (w-d, low+d), (w, low+r),
            (w, high-r), (w-d, high-d), (w-r, high), (-w+r, high),
            (-w+d, high-d), (-w, high-r), (-w, low+r), (-w+d, low+d)]


rail(stop_post, flag_outline(.5, 2.31, 3.39, .10), .108)
board(stop_post, 0, 1.47, .49, .76, .136, bevel=.035)
# Shallow pitched hood projects over the timetable on both sides.
hood = len(stop_post.verts)
rail(stop_post, [(-.0975, 1.833), (.0975, 1.833), (.0975, 1.86),
                 (0, 1.888), (-.0975, 1.86)], .54)
bmesh.ops.rotate(stop_post, cent=Vector(), matrix=Matrix.Rotation(tau/4, 3, 'Z'),
                 verts=list(stop_post.verts)[hood:])
for bm in (stop_post, trim):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))


def stop_panel(mesh, depth, corners):
    # Print directly onto the two exposed faces, reading the same way
    # on each side. No hidden ends on the ink strokes or paper inserts.
    for side in (-1, 1):
        mesh.faces.new([mesh.verts.new((side*x, -side*depth, z)) for x, z in corners])


def stop_rule(mesh, depth, left, right, bottom, top):
    stop_panel(mesh, depth, [(left, bottom), (right, bottom), (right, top), (left, top)])


stop_panel(enamel, .060, flag_outline(.47, 2.35, 3.35, .065))
# Cut a small front-view bus out of the red stripe, leaving the cream
# enamel visible through it. Keep the stripe behind the roundel.
for left, right in [(-.47, -.065), (.065, .47)]:
    stop_rule(trim, .064, left, right, 2.417, 2.543)
stop_rule(trim, .064, -.065, .065, 2.524, 2.543)
stop_rule(trim, .064, -.065, .065, 2.417, 2.433)
stop_rule(trim, .064, -.049, .049, 2.474, 2.509)
stop_rule(trim, .064, -.039, .039, 2.433, 2.448)
for x in (-.041, .041):
    stop_rule(trim, .064, x-.009, x+.009, 2.454, 2.466)

# A route strip and paired timetable columns suggest printed information
# without inventing individual route numbers or departure times.
stop_rule(enamel, .075, -.215, .215, 1.125, 1.815)
stop_rule(trim, .080, -.215, .215, 1.69, 1.81)
for i, end in enumerate((.18, .144, .161, .114)):
    h = 1.6 - .128*i
    if i:
        stop_rule(trim, .080, -.16, -.145, h+.024, h+.104)
    stop_rule(trim, .080, -.179, -.126, h-.024, h+.024)
    stop_rule(stop_post, .080, -.09, -.014, h-.018, h+.018)
    stop_rule(stop_post, .080, .012, end, h-.018, h+.018)


# Both faces of the roundel share the same draw as the pole and enamel.
# Wind each open ring away from the pole and lift the bar just above it.
roundel = model("stopRoundel", (.57, .045, .03), 19)
for side in (-1, 1):
    rings = [[roundel.verts.new((radius*cos(a), -side*.07, 2.99+radius*sin(a)))
              for a in (tau*i/20 for i in range(20))] for radius in (.20, .31)]
    inner, outer = rings
    for i in range(20):
        roundel.faces.new([inner[i-1], outer[i-1], outer[i], inner[i]][::side])
    roundel.faces.new([roundel.verts.new((x, -side*.071, height))
                       for x, height in [(-.37, 2.93), (.37, 2.93), (.37, 3.05), (-.37, 3.05)]][::side])


def loft(mesh, profiles):
    rings = [[mesh.verts.new(p) for p in profile] for profile in profiles]
    for low, high in zip(rings, rings[1:]):
        for j in range(len(low)):
            mesh.faces.new((low[j-1], low[j], high[j], high[j-1]))
    return [mesh.faces.new(end) for end in (rings[0], rings[-1])]


# A chamfered square standard with a broad socket and a pitched brass
# cap. Keep the bevels on the cast foot wider than those on the shaft.
net_post = model("netPost", (.04, .15, .12), 4.25)
foot, top = loft(net_post, [[(x, y, z) for x, y in [
    (a, b), (b, a), (-b, a), (-a, b), (-a, -b), (-b, -a), (b, -a), (a, -b)]]
    for z, a, b in [(0, .085, .035), (.027, .085, .035), (.095, .049, .036),
                    (1.028, .049, .036), (1.048, .068, .043), (1.075, .06, .027)]])
net_post.faces.remove(foot)
net_post.normal_update()
bmesh.ops.poke(net_post, faces=[top], offset=.035)

# Spend the drum's third ring on a shouldered crank with a broad heel
# under the wooden grip. The socket still ends inside the post.
winder = model("netWinder", (.65, .42, .16), 4.25)
grip = model("netGrip", (.18, .043, .022), 4.25)
net_ends = {}
for mesh, x, z, sides, profile in [
        (winder, 0, .83, 6, [(.029, .05), (.12, .06)]),
        (grip, .045, .709, 5, [(.14, .011), (.178, .027), (.19, .014)])]:
    ends = loft(mesh, [[(x+r*sin(tau*i/sides), y, z+r*cos(tau*i/sides))
                        for i in range(sides)] for y, r in profile])
    net_ends[mesh] = ends[:1]
rail(winder, [(.041, .685), (.07, .701), (.026, .772), (.028, .838),
              (0, .86), (-.022, .833), (.017, .717)], .026, .131)

# Run the tension cable over the outside of the collar and into the drum,
# keeping the net plane and the 1.06 m tape attachment clear.
cable = model("netCable", (.71, .72, .65), 4.25)
net_ends[cable] = loft(cable, [
    [(x+.009*cos(tau*i/3), y+.009*sin(tau*i/3), z) for i in range(3)]
    for x, y, z in [(.03, .085, .858), (.015, .085, 1.025), (.008, .052, 1.067)]])


def courses(mesh, rows):
    """Rectangular stone or brick courses, ordered from foot to crown."""
    loft(mesh, [[(l, front, z), (r, front, z), (r, back, z), (l, back, z)]
                for z, l, r, front, back in rows])


# The ridge is 45 cm above the base. Model the cap and both pots together
# so a complete chimney can be instanced at each checked ridge position.
stack = model("chimney", (.51, .26, .17), 3.5)
# Corbel the last brick courses out to a weathered stone coping.
courses(stack, [(0, -.59, .59, -.315, .315), (1.24, -.59, .59, -.315, .315),
                (1.32, -.65, .65, -.375, .375), (1.5, -.65, .65, -.375, .375)])
cap = model("capstone", (.60, .50, .39), 3.5)
courses(cap, [(1.5, -.775, .775, -.475, .475), (1.614, -.775, .775, -.475, .475),
              (1.7, -.62, .62, -.32, .32)])
pot = model("pot", (.57, .23, .11), 3.5)
for x, collar in [(-.38, 2.184), (.38, 2.123)]:
    start = len(pot.verts)
    sweep(pot, [(0, 1.7, .145, 0), (0, collar, .11, 0),
                (0, 2.28, .15, 0), (0, 2.28, .096, 0)], 7)
    # A recessed dark centre replaces a separate inner wall and floor.
    mouth = next(f for f in pot.faces if len(f.verts) == 7 and f.calc_center_median().z > 2)
    bmesh.ops.poke(pot, faces=[mouth])["verts"][0].co.z = 2.13
    bmesh.ops.translate(pot, vec=Vector((x, 0, 0)), verts=list(pot.verts)[start:])

# A little pedestal table and two facing chairs. Keep the feet inside a
# 0.8 x 1.8 m patch. Blender Y runs along the depth of the patio.
table = model("bistroTop", (.72, .62, .43), 17)
chairs = model("bistroSlats", (.47, .24, .11), 17)
legs = model("bistroFrame", (.055, .085, .07), 17)
sweep(table, [(0, .705, .395, 0), (0, .737, .395, 0), (0, .75, .375, 0)], 10)
patio_caps = list(sweep(legs, [(0, 0, .235, 0), (0, .08, .052, 0), (0, .705, .035, 0)], 5))
for side in (-1, 1):
    rail(chairs, [(-.235, .425), (.235, .425), (.235, .468), (-.235, .468)],
         .41, side*.655)
    # Bow the crest up over the two stiles. Both slats sit on the
    # inner edge of the ironwork so no iron shows through the timber.
    rail(chairs, [(-.24, .661), (.24, .661), (.24, .734), (-.24, .734)], .034, side*.814)
    rail(chairs, [(-.24, .775), (.24, .775), (.24, .847), (.138, .891),
                  (-.138, .891), (-.24, .847)], .034, side*.822)
    for x in (-.184, .184):
        # Taper to a narrow foot. Only the rear uprights have exposed ends.
        for foot, top, height in [(.455, .514, .45), (.808, .851, .865)]:
            start = len(legs.faces)
            rail(legs, [(side*foot-.013, 0), (side*foot+.013, 0),
                        (side*top+.019, height), (side*top-.019, height)], .039, -x)
            patio_caps.extend(f for f in list(legs.faces)[start:]
                              if all(v.co.z == 0 for v in f.verts) or
                              (height < .468 and all(v.co.z > 0 for v in f.verts)))
bmesh.ops.rotate(legs, cent=Vector(), matrix=Matrix.Rotation(radians(90), 3, 'Z'),
                 verts=list(legs.verts))

# A 3.2 m terrace bay, viewed from -Y. Four mitred brick faces run to the
# opening and four returns close it against the recessed glass. No back wall.
bay = model("bay", (.59, .41, .29), -5)
bpy.data.objects["bay"].location.z = 1.5


def rectangle(half_width, bottom, top, inset, mesh=bay):
    return [mesh.verts.new((x, inset, z)) for x, z in
            [(-half_width, bottom), (half_width, bottom), (half_width, top), (-half_width, top)]]


outer = rectangle(1.6, -1.5, 1.5, 0)
opening = rectangle(.544, -.63, .87, 0)
back = rectangle(.544, -.63, .87, .16)
for a, b in [(outer, opening), (opening, back)]:
    for i in range(4):
        bay.faces.new((a[i-1], a[i], b[i], b[i-1]))

# Keep courtyard and irregular walls intact. A stone surround sits against
# the wall, with an open centre and a 17 cm reveal down to the glass.
surround = model("surround", (.78, .73, .62), -7.6)
bpy.data.objects["surround"].location.z = 1
rings = [rectangle(.59, -.57, .57, 0, surround),
         rectangle(.59, -.57, .57, -.20, surround),
         rectangle(.50, -.50, .50, -.20, surround),
         rectangle(.50, -.50, .50, -.03, surround)]
for a, b in zip(rings, rings[1:]):
    for i in range(4):
        surround.faces.new((a[i-1], a[i], b[i], b[i-1]))

# A unit sash facing -Y. Scale the width and height to the opening but
# keep a physical sill depth so its nose projects beyond the brickwork.
window = model("window", (.81, .76, .65), -2.4)
bpy.data.objects["window"].location.z = 1


def moulding(profile, vertical=False, span=.5, ends=False):
    # Open backs sit against the glass. Wind strips towards the outside.
    rows = []
    for u, depth in profile:
        rows.append([window.verts.new((u, -depth, -v) if vertical else (v, -depth, u))
                     for v in (-span, span)])
    for a, b in zip(rows, rows[1:]):
        # The elevated map camera cannot see the flat underside of the sill.
        # Keep both end caps, the projecting nose and the sloping top.
        if not vertical and a[0].co.z == b[0].co.z:
            continue
        window.faces.new((a[0], a[1], b[1], b[0]))
    if ends:
        window.faces.new([a[0] for a in rows])
        window.faces.new([a[1] for a in reversed(rows)])


moulding([(-.57, -.01), (-.57, .265), (-.51, .265), (-.46, -.01)], span=.57, ends=True)
for x in (-.167, .167):
    moulding([(x-.013, .016), (x+.013, .016)], vertical=True)
moulding([(-.02, .004), (0, .055), (.02, .004)])
moulding([(-.50, .12), (-.43, 0)], vertical=True)
moulding([(.43, 0), (.50, .12)], vertical=True)
moulding([(.435, .006), (.512, .168)], span=.50)
bmesh.ops.remove_doubles(window, verts=list(window.verts), dist=.0001)

# Borough terraces have deep brick returns. Use the saved jamb faces for
# a splayed stone head, with the glass and the clubs' sash left untouched.
town_sash = model("townSash", (.83, .79, .69), 65)
bpy.data.objects["townSash"].location.z = 1


def sash_strip(rows, vertical=False, ends=False):
    strips = [[town_sash.verts.new((u, -d, -s*w) if vertical else (s*w, -d, u))
               for s in (-1, 1)] for u, d, w in rows]
    for a, b in zip(strips, strips[1:]):
        town_sash.faces.new((a[0], a[1], b[1], b[0]))
    if ends:
        town_sash.faces.new([r[0] for r in strips])
        town_sash.faces.new([r[1] for r in reversed(strips)])


# The projecting faces have triangular ends and open backs against the wall.
sash_strip([(-.57, .31, .583), (-.505, .31, .583), (-.461, .004, .50)], ends=True)
sash_strip([(.49, .247, .516), (.582, .247, .642), (.588, .004, .642)], ends=True)
for x in (-.167, .167):
    sash_strip([(x-.015, .016, .49), (x+.015, .016, .49)], vertical=True)
sash_strip([(-.022, .039, .5), (.022, .039, .5)])

# Offset the fork and stagger the tips. Recessed shoulders leave pockets
# of shade between the five boughs without adding facets to each tree.
crown = model("bough", (.22, .37, .10), 5)
bpy.data.objects["bough"].location.z = 1
lower = crown.verts.new((-.13, .08, -.83))
upper = crown.verts.new((.26, -.18, .95))
tiers = []
for level, angle, radii, heights in [
        (-.49, .08, [.78, .56, .86, .61, .76], [-.14, .11, .14, -.20, .09]),
        (.08, .62, [1.06, .72, 1.08, .83, .99], [.24, .21, -.17, .12, -.14]),
        (.60, .13, [.82, .61, .83, .84, .67], [-.09, .23, .00, .17, .06])]:
    row = []
    for i, (r, dz) in enumerate(zip(radii, heights)):
        a = angle + tau*i/5
        row.append(crown.verts.new((r*cos(a) + .08*level, r*sin(a), level+dz)))
    tiers.append(row)
for i in range(5):
    crown.faces.new((lower, tiers[0][i], tiers[0][i-1]))
    crown.faces.new((upper, tiers[2][i-1], tiers[2][i]))
    for outer in [tiers[0], tiers[2]]:
        mid = tiers[1]
        crown.faces.new((outer[i-1], outer[i], mid[i-1]))
        crown.faces.new((mid[i-1], mid[i], outer[i]))

# A flatter, upswept lateral branch. Keep the same topology and triangle
# budget as the upright bough, with the base still inside its parent crown.
side = model("sideBough", (.29, .40, .14), 9)
bpy.data.objects["sideBough"].location.z = 1
tips = {}
for vert in crown.verts:
    x, y, z = vert.co
    # Keep one raised leader on the side bough. Pull the two shoulders
    # back and down so the lower branches sweep out below the crown.
    shoulder = vert in (tiers[2][1], tiers[2][4])
    tips[vert] = side.verts.new((x * 1.04 + .21*z, y * (.89 - .14*z - (.11 if shoulder else 0)),
                                 .69*z + .31*x + .11*x*x - (.19 if shoulder else 0)))
for face in crown.faces:
    side.faces.new([tips[v] for v in face.verts])

# A one-metre section of garden wall. Stretch only the run on the map.
# The projecting stone coping sheds water on both sides of the ridge.
wall = model("gardenWall", (.52, .26, .15), 7)
coping = model("coping", (.75, .66, .51), 7)
rail(wall, [(-.108, 0), (.108, 0), (.108, .72), (-.108, .72)], 1)
rail(coping, [(-.15, .72), (.15, .72), (.15, .785), (0, .835), (-.15, .785)], 1)

# A metre of ironwork above a low front wall. Rails run along the same
# local axis as the coping. Five diamond-section uprights end in points.
iron = model("gardenIron", (.055, .095, .08), 15)
for height in (.105, .455):
    rail(iron, [(-.03, height-.021), (.03, height-.021),
                (.03, height+.021), (-.03, height+.021)], 1)
for y in (-.4, -.2, 0, .2, .4):
    base, rim = [[iron.verts.new((x, y+dy, z)) for x, dy in
                  ((.026, 0), (0, .026), (-.026, 0), (0, -.026))]
                 for z in (0, .49)]
    tip = iron.verts.new((0, y, .57))
    iron.faces.new(base)
    for i in range(4):
        iron.faces.new((base[i-1], base[i], rim[i], rim[i-1]))
        iron.faces.new((rim[i-1], rim[i], tip))

# Flush rooflight, 1.20 m up the slope by 0.92 m along the ridge. The
# stepped lead flashing and recessed panes sit above the same roof plane.
flashing = model("flashing", (.22, .26, .28), 16.5)
light = model("roofGlass", (.21, .38, .44), 16.5)
rings = []
for x, y, z in ((.60, .46, 0), (.51, .37, .045), (.48, .34, .105),
                (.42, .28, .105), (.42, .28, .072)):
    rings.append([flashing.verts.new((u, v, z)) for u, v in
                  ((-x, -y), (x, -y), (x, y), (-x, y))])
for a, b in zip(rings, rings[1:]):
    for i in range(4):
        flashing.faces.new((a[i-1], a[i], b[i], b[i-1]))
light.faces.new([light.verts.new(v.co) for v in rings[-1]])
flashing.faces.new([flashing.verts.new((x, y, .095)) for x, y in
                    ((-.42, -.022), (.42, -.022), (.42, .022), (-.42, .022))])

# A flared foot, tapered leader and two staggered branches. Omit the
# buried ends after calculating normals to keep 36 triangles per stem.
stem = model("stem", (.28, .19, .12), 11)
sweep(stem, [(0, 0, .404, 0), (.052, .46, .238, 0),
             (-.125, 3.19, .177, 0), (.27, 7.6, .055, 0)], 4)
sweep(stem, [(-.106, 3.03, .137, 0), (-1.48, 6.04, .046, -22)], 3)
fork_start = len(stem.verts)
sweep(stem, [(0, 4.24, .108, 0), (1.053, 6.42, .042, 27)], 3)
bmesh.ops.rotate(stem, cent=Vector(), matrix=Matrix.Rotation(.93, 3, 'Z'),
                 verts=list(stem.verts)[fork_start:])

# One metre of granite. The run stretches along the existing clipped kerb,
# while the chamfer and the rise stay the same on either side of the road.
kerb = model("kerb", (.55, .53, .48), 12)
rail(kerb, [(-.09, 0), (.09, 0), (.09, .086), (.056, .12),
            (-.056, .12), (-.09, .086)], 1)

# A stone doorcase facing -Y. Keep the paint on the map's existing door.
# Depth is measured outwards from the wall. The transom clears the door
# and the top of the hood stays below the shortest regular storey.
case = model("doorcase", (.8, .74, .61), 13.5)


def hood_height(x):
    # The underside falls 1 in 4 from the flat centre to the drip edge.
    return 2.278 - .25 * max(0, abs(x) - .181)


# Fit the jambs, glass and brass spokes to the same pitched hood.
for side in (-1, 1):
    rail(case, [(side*.425, .12), (side*.565, .12), (side*.565, hood_height(.565)),
                (side*.425, hood_height(.425))], .405, -.2025)
rail(case, [(x, hood_height(x)) for x in (-.737, -.181, .181, .737)] +
           [(.737, 2.245), (0, 2.49), (-.737, 2.245)], .60, -.30)
rail(case, [(-.645, 0), (.645, 0), (.645, .12), (-.645, .12)], .62, -.31)
inlay = model("transom", (.12, .20, .19), 13.5)
plate = model("letterplate", (.74, .47, .18), 13.5)
inlay.faces.new([inlay.verts.new((x, -.365, 2.1)) for x in (-.425, .425)] +
                [inlay.verts.new((x, -.365, hood_height(x))) for x in (.425, .181, -.181, -.425)])
plate.faces.new([plate.verts.new((x, -.365, z)) for x, z in
                 [(-.16, .82), (.16, .82), (.16, .90), (-.16, .90)]])

# Gilt spokes in the fanlight and a faceted brass boss below it.
plate.faces.new([plate.verts.new((x, -.38, z)) for x, z in
                 [(-.013, 2.10), (.013, 2.10), (.013, hood_height(0)), (-.013, hood_height(0))]])
for sign in (-1, 1):
    plate.faces.new([plate.verts.new((sign*x, -.38, z)) for x, z in
                     [(.037, 2.10), (.073, 2.10),
                      (.297, hood_height(.297)), (.253, hood_height(.253))][::sign]])
boss = [plate.verts.new((.066*cos(i*tau/4), -.37, 1.39+.084*sin(i*tau/4))) for i in range(4)]
tip = plate.verts.new((0, -.452, 1.395))
for i in range(4):
    plate.faces.new((boss[i-1], boss[i], tip))

# Bench accessories share its origin. Three paving flags fit inside the
# existing 1.02 m clearance radius. Their surface sits at the foot of the seat.
flags = model("benchFlags", (.4, .38, .33), 20)
# Share the chamfer around the perimeter. Only the three walking
# surfaces need separate faces to retain the two narrow joints.
rail(flags, [(-.4, -.076), (.4, -.076), (.384, 0), (-.384, 0)], 1.854)
bmesh.ops.recalc_face_normals(flags, faces=list(flags.faces))
for face in list(flags.faces):
    if abs(face.normal.z) > .99:
        flags.faces.remove(face)
for y in (-.62, 0, .62):
    flags.faces.new([flags.verts.new((x, y+dy, 0)) for x, dy in
                     [(-.384, -.307), (.384, -.307), (.384, .307), (-.384, .307)]])

# The webbing and canvas share a surface. Gather the sides under the
# handle and drop the shoulders towards the ends, keeping the base on
# the slats and the back clear of the inclined backrest.
bag = model("courtBag", (.6, .16, .07), 20)
straps = model("bagStraps", (.06, .11, .13), 20)
piping = model("bagPiping", (.9, .76, .45), 20)


def bag_ring(y, half_width, height, crown=.066, base=.139):
    return [(-.032-base, y, .483), (-.035-half_width, y, height-.098),
            (-.035-crown, y, height), (-.035+crown, y, height),
            (-.035+half_width, y, height-.098), (-.032+base, y, .483)]


def bag_band(mesh, a, b):
    near = [mesh.verts.new(p) for p in a]
    far = [mesh.verts.new(p) for p in b]
    for i in range(1, len(a)):
        mesh.faces.new((near[i-1], near[i], far[i], far[i-1]))


# Taper each gusset inwards. Both caps use the adjoining panel outline.
sections = []
for y in (-.675, -.615, -.345, -.285):
    # Splay the straps from the handle towards the heel of the bag.
    spread = .144 if y < -.48 else -.144
    sections.append([(x, at+spread*(z-.792), z) for x,at,z in bag_ring(y, .176, .792)])
# A full racquet head at the armrest, narrowing towards the grip.
for ring, sign in [(bag_ring(-.84, .171, .767, .093), -1),
                   (bag_ring(-.12, .11, .65, .045, .093), 1)]:
    edge = [(x, y-sign*.18*(z-.483), z) for x,y,z in ring]
    straps.faces.new([straps.verts.new(p) for p in edge[::sign]])
    sections.insert(0 if sign < 0 else len(sections), edge)
for i, (a,b) in enumerate(zip(sections, sections[1:])):
    # One continuous canvas panel against the bench back. The webbing
    # terminates at its upper seam, leaving four triangles for the zip.
    if 1 <= i <= 3:
        a, b = a[:-1], b[:-1]
    bag_band(straps if i % 2 else bag, a, b)
bag_band(bag, sections[1][-2:], sections[4][-2:])

# The handle ends tuck into the webbing. Fold the contrasting binding
# over each shoulder, with a shallow zipped pocket between the straps.
first = len(straps.verts)
ends = sweep(straps, [(.315, .787, .018, 0), (.393, .878, .028, 55),
                       (.567, .891, .028, 125), (.645, .787, .018, 180)], 3)
for face in ends:
    straps.faces.remove(face)
bmesh.ops.translate(straps, vec=Vector((-.035, 0, 0)), verts=list(straps.verts)[first:])


def binding(at, slope):
    return [(-.214, at+slope, .694), (-.103, at, .795), (.032, at, .795)]


for y, slope in [(-.645, -.014), (-.315, .014)]:
    bag_band(piping, binding(y-.009, slope), binding(y+.009, slope))
# Centre the track beneath the handle and turn the pull towards the
# court. Both lie above the crown and clear of the two shoulder bands.
straps.faces.new([straps.verts.new((x, y, .794)) for x, y in
                  [(-.05, -.615), (-.02, -.615), (-.02, -.345), (-.05, -.345)]])
piping.faces.new([piping.verts.new((x, y, .798)) for x, y in
                  [(-.03, -.395), (-.042, -.374), (-.095, -.395), (-.079, -.428)]])
for mesh, x, low, high, heel, lip in [(straps, -.214, .544, .682, .123, .104),
                                     (piping, -.217, .633, .649, .095, .093)]:
    mesh.faces.new([mesh.verts.new((x+.19*(.694-z), y-.48, z))
                    for y,z in [(-heel, low), (-lip, high), (lip, high), (heel, low)]])

flask = model("courtFlask", (.15, .36, .35), 20)
lid = model("courtFlaskLid", (.97, .88, .68), 20)
balls = model("courtBalls", (.82, .92, .12), 20)
# Turn the drinking spout towards the court. Exchange alternate corners
# of the cap for the raised lip, keeping the same sixteen triangles.
base, shoulder = sweep(flask, [(-.804, .483, .046, 0), (-.804, .731, .054, 0)], 6)
skirt = [lid.verts.new(v.co) for v in shoulder.verts]
flask.faces.remove(base)
flask.faces.remove(shoulder)
neck, lip = [[lid.verts.new((x+r*cos(i*tau/3), .804+r*sin(i*tau/3), z))
              for i in range(3)] for x, r, z in [(-.013, .015, .750), (-.018, .019, .771)]]
for i in range(3):
    a, b, c = skirt[2*i-2], skirt[2*i-1], skirt[2*i]
    lid.faces.new((a, b, neck[i-1]))
    lid.faces.new((b, neck[i], neck[i-1]))
    lid.faces.new((b, c, neck[i]))
    lid.faces.new((neck[i-1], neck[i], lip[i], lip[i-1]))
lid.faces.new(lip)

for x, y in [(-.184, .756), (-.175, .835)]:
    # Two staggered rings round the silhouette from both court and map.
    rim = [balls.verts.new((x+.034*cos(i*tau/8), y+.034*sin(i*tau/8),
                           .506 if i % 2 else .532)) for i in range(8)]
    top = balls.verts.new((x, y, .555))
    foot = balls.verts.new((x, y, .483))
    for i in range(0, 8, 2):
        balls.faces.new((rim[i-2], rim[i], top))
        balls.faces.new((rim[i], rim[i-2], rim[i-1]))
        balls.faces.new((rim[i-1], rim[i+1], rim[i]))
        balls.faces.new((rim[i+1], rim[i-1], foot))

hoop = model("racquetHoop", (.045, .19, .14), 20)
cord = model("racquetCord", (.94, .81, .60), 20)
def face_up(mesh, corners, z):
    mesh.faces.new([mesh.verts.new((x, y, z)) for x, y in corners])

# 69 cm frame, elliptical head, split throat and a contrasting wrap.
# Carry the ivory of the grip up to both shoulders of the beam.
rim = []
for i in range(14):
    a = tau * i / 14
    rim.append([hoop.verts.new((w*cos(a), .53+h*sin(a), z))
                for w, h, z in ((.112, .144, .505), (.132, .164, .51), (.132, .164, .484))])
for i, current in enumerate(rim):
    prev = rim[i-1]
    for j in (0, 1):
        face = (prev[j], prev[j+1], current[j+1], current[j])
        if i in (1, 7) and j == 0:
            cord.faces.new([cord.verts.new(v.co) for v in face])
        else:
            hoop.faces.new(face)
# Carry the finishing tape into the flared yoke. The two arms meet the
# shoulders underneath the beam rather than ending at its outside edge.
for side in (-1, 1):
    tape, edge, shoulder, outer, inner, fork = [hoop.verts.new((side*x, y, z)) for x, y, z in [
        (0, .187, .515), (.017, .177, .515), (.021, .25, .515),
        (.099, .432, .505), (.078, .426, .505), (0, .256, .515)]]
    hoop.faces.new((tape, edge, shoulder, fork))
    hoop.faces.new((fork, shoulder, outer, inner))
# Flare the butt towards the end tape. The underside rests against the
# slats. Use those two triangles for the shoulders on the visible side.
loft(cord, [[(x, y, z) for x, z in [(-w, .484), (w, .484), (w, .513), (-w, .513)]]
            for y, w in [(.005, .024), (.21, .017)]])
bmesh.ops.recalc_face_normals(cord, faces=list(cord.faces))
for face in list(cord.faces):
    if all(abs(v.co.z-.484) < .0001 for v in face.verts):
        cord.faces.remove(face)
# Binding tape at the butt. Cut each string just inside the
# outer rim so the shorter crosses still meet the faceted frame.
face_up(hoop, [(-.023, .006), (.023, .006), (.023, .027), (-.023, .027)], .515)
for k in range(6):
    x = (k-2.5)*.032
    dy = .151*sqrt(1-(x/.119)**2)
    face_up(cord, [(x-.002, .53-dy), (x+.002, .53-dy), (x+.002, .53+dy), (x-.002, .53+dy)], .499)
for k in range(-3, 4):
    y = .53+k*.036
    dx = .119*sqrt(1-((y-.53)/.151)**2)
    face_up(cord, [(-dx, y-.002), (dx, y-.002), (dx, y+.002), (-dx, y+.002)], .5)

# Tilt towards the outer strap and rest the rim on the paving. The grip
# leans against the front slat. The strings move with the rim, so they
# stay centred. Keep the flat arrangement on the club changeovers.
lean = Matrix.Rotation(radians(13), 2)
for original, name in (("racquetHoop", "parkHoop"), ("racquetCord", "parkCord")):
    mesh, source = parts[original]
    target = model(name, mesh.materials[0].diffuse_color[:3], 20)
    source.normal_update()
    corners = {}
    for v in source.verts:
        x, y, z = v.co
        along, up = lean @ Vector((x, .53-y))
        rise = .164+up
        corners[v] = target.verts.new((-.344 + rise*.14 - (z-.497)*.99, along-.48,
                                       rise*.99 + (z-.497)*.14))
    for face in source.faces:
        points = [corners[v] for v in face.verts]
        if face.normal.z < 0 and face.calc_center_median().z > .49:
            points.reverse()
        target.faces.new(points)
park_rim = parts["parkHoop"][1]
bottom = min(v.co.z for v in park_rim.verts)
for target in (park_rim, parts["parkCord"][1]):
    for v in target.verts:
        v.co.z -= bottom

# The towel gathers below the rail. Carry a narrow bound edge and a
# broad woven stripe through the same pleats, clear of the spare frame.
towel = model("courtTowel", (.98, .93, .8), 20)
stripe = model("towelStripe", (.09, .29, .28), 20)
folds = []
# Let the cloth follow the slope of the crest, gathering towards the hem.
towel_rise = .011
for y, hem, dx, dz in [(.17, .204, -.037, .065), (.327, .315, .01, .036),
                       (.442, .419, -.058, .006), (.61, .574, .005, .017)]:
    folds.append([(.162 + dx, hem, .55 + dz), (.17 + dx, hem, .568 + dz),
                  (.177 + dx, hem, .593 + dz), (.189 + dx, hem, .64 + dz),
                  (.264, y, .934 + (y-.61)*towel_rise/.44)])
for a, b in zip(folds, folds[1:]):
    for i, mesh in enumerate((stripe, towel, stripe, towel)):
        mesh.faces.new([mesh.verts.new(co) for co in (a[i], a[i+1], b[i+1], b[i])])
profile = [(.264, .934), (.337, .934), (.367, .89), (.342, .705),
           (.349, .658), (.361, .633), (.372, .615)]
for (x, z), (u, h), mesh in zip(profile, profile[1:], (towel, towel, towel, stripe, towel, stripe)):
    mesh.faces.new([mesh.verts.new(co) for co in (
        (x, .17, z-towel_rise), (u, .17, h-towel_rise), (u, .61, h), (x, .61, z))])

# Six-metre station shopfront, fitted to the width of each recorded entrance.
# The three shallow treads stay inside the original landing. Negative Y faces
# the street. Leave the fascia and network mark to the station sign renderer.
stone = model("stationStone", (.65, .59, .49), 25)
frame = model("stationFrame", (.065, .115, .12), 25)
panes = model("stationPanes", (.16, .29, .30), 25)
light_strip = model("stationStrip", (.99, .81, .52), 25)
for i in range(3):
    depth = 1.55 - .30 * i
    board(stone, 0, .172 + .077 * i, 6.42, .077, depth, at=-depth/2, bevel=.025)
for side in (-1, 1):
    x = side * 3.15
    board(stone, x, 1.695, .30, 2.66, .62, at=-.38, bevel=.035)
    board(stone, x, .65, .41, .57, .78, at=-.435, bevel=.055)
    board(stone, x, 2.93, .41, .19, .78, at=-.435, bevel=.035)
    board(frame, x, 1.88, .065, 1.84, .04, at=-.70)
for i in range(4):
    x = (i - 1.5) * 1.5
    board(panes, x, 1.47, 1.48, 2.17, .05, at=-.39)
    board(light_strip, x, 2.80, 1.48, .40, .05, at=-.39)
for i in range(5):
    board(frame, (i - 2) * 1.5, 1.69, .10, 2.65, .16, at=-.48)
for height, thickness in ((.505, .28), (1.37, .06), (2.58, .12)):
    board(frame, 0, height, 6, thickness, .12, at=-.49)
board(frame, 0, 3.10, 6.75, .15, 1.10, at=-.55)
board(light_strip, 0, 3.13, 6.68, .075, .06, at=-1.11)
board(stone, 0, 3.24, 6.82, .13, 1.18, at=-.59, bevel=.045)

# Flat-roof extractor. The folded lip surrounds a dark well so the fan
# remains readable at map scale. Only the upper faces of the vanes show.
casing = model("extractorCase", (.45, .50, .47), 31)
intake = model("extractorIntake", (.045, .073, .07), 31)
vanes = model("extractorVanes", (.23, .30, .28), 31)
board(intake, 0, .08, 1.95, .16, 1.95, bevel=0)
board(casing, 0, 1.04, 2.06, .12, 2.06, bevel=.045)
for bm in (casing, intake):
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
for face in list(intake.faces):
    if face.normal.z < -.99:
        intake.faces.remove(face)


def extractor_face(bm, turn, points):
    bm.faces.new([bm.verts.new(turn @ Vector(p)) for p in points])


# Recess the louvres on all four faces. Single pitched slats replace
# the solid bars. The map camera never sees the underside of the reveal.
def vent_panel(turn):
    def panel(width, depth, lo, hi):
        return [casing.verts.new(turn @ Vector((x, -depth, z))) for x, z in
                ((-width, lo), (width, lo), (width, hi), (-width, hi))]

    outside = panel(.91, .91, .16, .98)
    opening = panel(.74, .91, .25, .89)
    recess = panel(.74, .78, .25, .89)
    for i in range(4):
        casing.faces.new((outside[i-1], outside[i], opening[i], opening[i-1]))
        if i != 3:
            casing.faces.new((opening[i-1], opening[i], recess[i], recess[i-1]))
    intake.faces.new([intake.verts.new(v.co) for v in recess])
    for h in (.36, .55, .74):
        extractor_face(vanes, turn, ((-.74, -.91, h), (.74, -.91, h),
                                     (.74, -.78, h+.06), (-.74, -.78, h+.06)))
    # A pressed centre rib supports the louvre ends on each face.
    for x, y, u, v in [(-.046, -.91, 0, -.941), (0, -.941, .046, -.91)]:
        extractor_face(casing, turn, ((x, y, .25), (u, v, .25), (u, v, .89), (x, y, .89)))


for i in range(4):
    vent_panel(Matrix.Rotation(i*tau/4, 3, 'Z'))


def rim(bm, radius, height):
    return [bm.verts.new((radius*cos(i*tau/12), radius*sin(i*tau/12), height))
            for i in range(12)]


outer, lip, inner = [rim(casing, r, h) for r, h in ((.90, 1.10), (.89, 1.28), (.785, 1.28))]
for a, b in ((outer, lip), (lip, inner)):
    for i in range(12):
        casing.faces.new((a[i-1], a[i], b[i], b[i-1]))
well, lining = rim(intake, .785, 1.123), rim(intake, .785, 1.28)
intake.faces.new(well)
for i in range(12):
    intake.faces.new((lining[i-1], lining[i], well[i], well[i-1]))
# Seat the hub in the well and sweep the blades under a raised guard.
bmesh.ops.create_cone(casing, cap_ends=True, cap_tris=False, segments=6,
                      radius1=.19, radius2=.16, depth=.15,
                      matrix=Matrix.Translation((0, 0, 1.19)))
for i in range(6):
    turn = Matrix.Rotation(i*tau/6, 3, 'Z')
    extractor_face(vanes, turn, ((.12, -.04, 1.19), (.51, -.05, 1.17), (.74, .07, 1.17),
                                 (.68, .29, 1.23), (.52, .31, 1.25), (.12, .05, 1.24)))
outer, inner = rim(casing, .545, 1.29), rim(casing, .51, 1.29)
for i in range(12):
    casing.faces.new((outer[i-1], outer[i], inner[i], inner[i-1]))
# Four paired stays run from the outer lip to the hub over the blades.
guard_edge, inside, lip_edge = [r*cos(tau/24) for r in (.545, .51, .785)]
for i in range(4):
    turn = Matrix.Rotation(i*tau/4 + tau/24, 3, 'Z')
    extractor_face(casing, turn, ((guard_edge, -.023, 1.29), (lip_edge, -.023, 1.28),
                                  (lip_edge, .023, 1.28), (guard_edge, .023, 1.29)))
    extractor_face(casing, turn, ((.13, -.023, 1.262), (inside, -.023, 1.29),
                                  (inside, .023, 1.29), (.13, .023, 1.262)))

# Umpire chair faces the net along -X. One folding A-frame, six treads,
# slatted seat and a high writing shelf. Keep the feet within the apron.
legs = model("chairFrame", (.06, .17, .12), 34)
seat = model("chairSeat", (.85, .83, .68), 34)
for y in (-.39, .39):
    rail(legs, [(-.63, 0), (-.56, 0), (-.13, 1.87), (-.2, 1.87)], .055, y)
    rail(legs, [(.48, 0), (.55, 0), (.31, 1.92), (.24, 1.92)], .055, y)
    board(legs, .035, 1.87, .64, .07, .06, at=y, bevel=0)
    rail(legs, [(-.325, 2.104), (.30, 2.083), (.425, 2.15),
                (.395, 2.177), (-.325, 2.157)], .055, y)
    board(legs, -.27, 2, .05, .30, .055, at=y, bevel=0)
    board(legs, .34, 2.149, .055, .59, .055, -.12, at=y, bevel=0)
# Keep the fifth tread at shoe height. Ease just the front edge.
for n in range(6):
    x, z = -.595 + .066*(n+1), .285*(n+1)
    rail(seat, [(x+u, z+v) for u, v in [(-.07,-.0225), (.07,-.0225),
          (.07,.0225), (-.057,.0225), (-.07,.0095)]], .83)
for n in range(4):
    board(seat, -.145 + .13*n, 1.935, .117, .063, .84, bevel=0)
for n in range(2):
    board(seat, .31+.016*n, 2.12+.13*n, .112, .05, .78, 1.45, bevel=0)
# Crown the backrest over the official's shoulders and follow the rake
# of the two lower boards.
first = len(seat.verts)
rail(seat, [(-.39, -.056), (.39, -.056), (.39, .003),
            (.30, .04), (.12, .055), (-.12, .055), (-.30, .04), (-.39, .003)], .05)
for v in list(seat.verts)[first:]:
    dx, dz = Matrix.Rotation(1.45, 2) @ Vector((v.co.z, v.co.y))
    v.co = (.342+dx, v.co.x, 2.38+dz)
board(seat, -.28, 2.185, .2, .05, .91)
board(legs, .45, .57, .06, .08, .8, bevel=0)

# A folded border frames a little court above the two club stripes.
# Paint the linework outwards on both sides of the chair.
panels = model("chairPanels", (.045, .17, .12), 34)
trim = model("chairTrim", (.48, .32, .64), 34)
for side in (-1, 1):
    outline = [(-.317,.87), (.359,.87), (.43,.942), (.32,1.76),
               (.273,1.81), (-.129,1.81), (-.19,1.76), (-.39,.942)]
    loft(panels, [[(.05+(x-.05)*k, side*y, 1.34+(z-1.34)*k) for x, z in outline]
                  for y, k in [(.414,1), (.43,1), (.443,.945)]])
    def marking(x, z, w, h, inset=0):
        trim.faces.new([trim.verts.new((x+u, side*.445, z+v)) for u, v in
                        [(-w,0), (w,0), (w-inset,h), (-w+inset,h)][::-side]])
    marking(.028, .981, .326, .08, .017)
    marking(.028, 1.092, .302, .024, .005)
    # Leave a clear gap for the net, without overlapping paint.
    for base in (1.212, 1.462):
        for at in (-.117, -.087, .087, .117):
            marking(.058+at, base, .008, .228)
    for at in (1.196, 1.69):
        marking(.058, at, .125, .016)
    for at in (1.311, 1.575):
        marking(.058, at, .079, .016)
    for at in (1.327, 1.462):
        marking(.058, at, .008, .113)
    marking(.058, 1.44, .145, .022)

# On the five show courts a cantilever parasol shades each changeover
# bench. The canopy has eight stitched gores, folded edges and a vent.
shade_pole = model("parasolPole", (.09, .18, .13), 37)
shade_edge = model("parasolCream", (.96, .9, .69), 37)
shade_cloth = model("parasolCloth", (.05, .27, .16), 37)
finial = model("parasolBrass", (.69, .46, .16), 37)
leaves = model("planterLeaves", (.18, .41, .14), 37)
sprigs = model("planterSprigs", (.09, .24, .10), 37)
blooms = model("planterBlooms", (.4, .21, .64), 37)
hearts = model("planterHearts", (.98, .61, .11), 37)
board(shade_pole, .59, .055, .43, .11, .54)
board(shade_pole, .59, 1.09, .065, 2.1, .065)
rail(shade_pole, [(.62, 2.14), (.56, 2.10), (-.05, 2.39), (-.03, 2.46)], .058)
board(shade_pole, 0, 2.51, .075, .17, .075, bevel=0)
loft(finial, [[(r*cos(i*tau/8), r*sin(i*tau/8), z) for i in range(8)]
              for r, z in [(.067, 2.589), (.059, 2.638), (.026, 2.695)]])
for n in range(8):
    mat = shade_cloth if n % 2 == 0 else shade_edge
    contrast = shade_edge if n % 2 == 0 else shade_cloth
    def fabric_arc(radius, h, dip=0, fabric=mat):
        return [fabric.verts.new((cos((n+i*.5)*tau/8)*radius,
                               sin((n+i*.5)*tau/8)*radius, h-(dip if i==1 else 0))) for i in range(3)]
    crown, seam = fabric_arc(.036, 2.52), fabric_arc(.71, 2.37, .016)
    rim, hem = fabric_arc(1.19, 2.15, .03), fabric_arc(1.19, 2.04, .08)
    vent, top = fabric_arc(.28, 2.53), fabric_arc(.036, 2.60)
    # Piece a contrasting band into each gore, meeting the canvas edge
    # to edge so the two colours never compete for the same surface.
    band_top, band_base = fabric_arc(1.024, 2.238, .024), fabric_arc(1.066, 2.218, .026)
    lip = fabric_arc(1.19, 2.067, .08)
    for inner, outer in [(top, vent), (crown, seam), (seam, band_top), (band_base, rim), (rim, lip)]:
        for ix in range(2):
            mat.faces.new([inner[ix], outer[ix], outer[ix+1], inner[ix+1]])
    for inner, outer in [(band_top, band_base), (lip, hem)]:
        for ix in range(2):
            contrast.faces.new([contrast.verts.new(v.co) for v in
                                (inner[ix], outer[ix], outer[ix+1], inner[ix+1])])

# Two low, tapered flower boxes. Gaps at the ends keep the steps clear.
for side in (-1, 1):
    y = side * 1.57
    rail(shade_pole, [(-.20, 0), (.20, 0), (.28, .44), (-.28, .44)], 1.01, y)
    board(shade_pole, 0, .412, .575, .037, 1.035, at=y)
    board(finial, 0, .377, .55, .026, 1.022, at=y, bevel=0)


# A gabled dormer facing -Y. The origin is on the sloping roof. Sink
# the cheeks into the slate and keep the flashing inside a 1.1 m radius.
cheeks = model("dormerCheeks", (.58, .58, .52), 41)
slate = model("dormerSlate", (.14, .19, .23), 41)
sash = model("dormerSash", (.88, .82, .68), 41)
panes = model("dormerGlass", (.09, .22, .27), 41)
ridge = model("dormerRidge", (.28, .35, .39), 41)
vents = model("dormerVents", (.15, .14, .12), 41)
bars = model("dormerBars", (.88, .82, .68), 41)
rail(cheeks, [(-.59, -.48), (.59, -.48), (.59, .82), (0, 1.16), (-.59, .82)], 1.23)
rail(ridge, [(-.094, 1.155), (.094, 1.155), (.045, 1.24), (-.045, 1.24)], 1.456)
for sign in (-1, 1):
    # A deep verge throws a thin shadow over the paint and the divided sash.
    rail(slate, [(sign*x, h) for x, h in [(0, 1.15), (.69, .75), (.69, .84), (0, 1.21)]], 1.47)
    rail(sash, [(sign*x, h) for x, h in [(0, 1.055), (.315, .935), (.66, .63),
                                         (.66, .78), (0, 1.16)]], .06, -.702)
    # Twin rolled lead seams divide each pitch. Sink both edges into
    # the slate and carry the fold under the existing ridge cap.
    for centre in (-.245, .245):
        loft(ridge, [[(sign*x, centre+y, 1.21-.37*x/.69+rise)
                      for y, rise in [(-.037, -.004), (0, .028), (.037, -.004)]]
                     for x in (.044, .667)])
# Upper glazing bars divide the recessed pane. The three louvres fit
# between the head of the frame and the painted bargeboards.
panes.faces.new([panes.verts.new((x, -.636, z)) for x, z in
                 [(-.434, -.115), (.434, -.115), (.434, .69), (-.434, .69)]])
for centre in (-.22, .22):
    bars.faces.new([bars.verts.new((centre+x, -.648, z)) for x, z in
                    [(-.014, .33), (.014, .33), (.014, .68), (-.014, .68)]])
    bars.faces.new([bars.verts.new((centre+x, -.653, z)) for x, z in
                    [(-.2, .49), (.2, .49), (.2, .514), (-.2, .514)]])
for z, half in [(.781, .236), (.845, .151), (.909, .072)]:
    vents.faces.new([vents.verts.new((x, -.62, h)) for x, h in
                     [(-half, z), (half, z), (half-.032, z+.028), (-half+.032, z+.028)]])
for x, w in [(-.455, .075), (0, .045), (.455, .075)]:
    rail(sash, [(x-w/2, -.13), (x+w/2, -.13), (x+w/2, .70), (x-w/2, .70)], .068, -.63)
for z, half, h in [(-.16, .535, .082), (.325, .43, .041), (.69, .503, .064)]:
    rail(sash, [(-half, z-h/2), (half, z-h/2), (half, z+h/2), (-half, z+h/2)],
         .159 if z < 0 else .067, -.65)

# A low, curved border of sage, lavender spires and pale flower heads.
# An asymmetric footprint lets adjoining groups turn and scale independently.
mulch = model("borderMulch", (.17, .13, .07), 45)
sage = model("borderSage", (.25, .41, .11), 45)
leaf = model("borderLeaf", (.065, .21, .10), 45)
spires = model("borderSpires", (.49, .29, .64), 45)
flowers = model("borderFlowers", (.95, .71, .30), 45)

def mound(bm, x, y, z, rx, ry, h, phase, sides):
    # Open underneath. The low skirt disappears into adjoining leaves.
    ring = [bm.verts.new((x+rx*cos(phase+i*tau/sides), y+ry*sin(phase+i*tau/sides), z))
            for i in range(sides)]
    top = bm.verts.new((x+rx*.25*cos(phase), y+ry*.25*sin(phase), z+h))
    for i in range(sides):
        bm.faces.new((ring[i-1], ring[i], top))
    return top


def tuft(mesh, x, y, z, rx, ry, top, phase):
    # A short, tilted ridge catches the light on two sides. Flowers grow
    # from its ends, so the planting follows the rise and fall of the leaves.
    west, south, east, north = [mesh.verts.new((x+rx*u, y+ry*v, z))
                                for u, v in [(-1, 0), (0, -1), (1, 0), (0, 1)]]
    a, b = [mesh.verts.new((x+rx*.25*s, y+ry*.16*sin(phase+s),
                            top-.11*(top-z)*(1+s*cos(phase)))) for s in (-1, 1)]
    for face in [(west, south, a), (south, b, a), (south, east, b),
                 (east, north, b), (north, a, b), (north, west, a)]:
        mesh.faces.new(face)
    return a.co, b.co


def spire(mesh, base, radius, height, phase):
    # Sloping shoulders and an off-axis tip give each spike a slight lean.
    x, y, z = base
    dx, dy = radius*.86*cos(phase), radius*.86*sin(phase)
    bottom = mesh.verts.new((x, y, z-radius))
    top = mesh.verts.new((x+dx, y+dy, height))
    ring = []
    for i in range(3):
        a = phase+i*tau/3
        ring.append(mesh.verts.new((x+.48*dx+radius*cos(a), y+.48*dy+radius*sin(a),
                                    z+(height-z)*(.42+.12*sin(a)))))
    for i in range(3):
        mesh.faces.new((ring[i-1], ring[i], top))
        mesh.faces.new((ring[i], ring[i-1], bottom))


def florets(mesh, base, radius, phase, sides=8):
    x, y, z = base
    centre = mesh.verts.new((x, y, z))
    petals = []
    for i in range(sides):
        a = phase+i*tau/sides
        r = radius*(.56 if i % 2 else 1)
        petals.append(mesh.verts.new((x+r*cos(a), y+r*sin(a), z+r*(.52+.27*sin(a)))))
    for i in range(sides):
        mesh.faces.new((petals[i-1], petals[i], centre))


# Stagger two rows of flowers in each changeover planter. Seat the hearts
# in the cups and turn the outer sprigs towards the edge of the trough.
for side in (-1, 1):
    for i in range(5):
        y = side*1.57 + (i-2)*.19
        phase = 4*i+side
        buds = tuft(leaves, .027*sin(phase), y, .421, .364, .213, .633+.054*cos(phase), phase)
        for sign, bud in zip((-1, 1), buds):
            x, along, z = bud
            mound(sprigs, x+.057*sign, y, .415, .175, .166, z-.431, phase, 6)
            r = .138+.014*sin(phase+sign)
            florets(shade_edge if (i+sign)%3==0 else blooms, bud, r, phase)
            mound(hearts, x, along, z+.011, .04, .04, .044, phase, 5)


mound(mulch, 0, 0, .012, 1.96, .76, .095, 0, 12)
for i in range(8):
    x = (i-3.5)*.414
    y = .145*sin(i*1.32)
    for sign in (-1, 1):
        base = .30 + .105*cos(1.59*i+sign)
        # Run the lighter growth through both rows, leaving a few tall
        # spires at the back and turning open cups towards the path.
        shade = leaf if sign*cos(1.9*i) > 0 else sage
        buds = tuft(shade, x, y*.54+sign*.25, .045, .44, .444,
                    base+.225+.066*sign, i+sign)
        if sign < 0:
            # Fold a contrasting leaf over each front tuft. Vary the
            # droop and turn the tips inwards at the ends of the bed.
            blade = sage if shade is leaf else leaf
            lean = .20*cos(i*2.4)
            root = buds[0].lerp(buds[1], .5)
            reach = root.y-.345
            tip = root.z*(.53+.09*cos(i*2))
            a, b, c, d = [blade.verts.new(point) for point in (
                (x, root.y, root.z-.005), (x-.12+lean*.5, reach+.14, root.z*.70),
                (x+lean, reach, tip), (x+.12+lean*.5, reach+.14, root.z*.70))]
            blade.faces.new((a, b, c))
            blade.faces.new((a, c, d))
            # Root a five-petal bloom on the ridge between the two tips.
            # A small offset keeps neighbouring cups from touching.
            phase = i*2.4
            bud = buds[0].lerp(buds[1], .5+.13*sin(phase))
            petals, heart = (flowers, spires) if i % 3 == 1 else (spires, flowers)
            florets(petals, bud, .206+.019*cos(phase), phase, 10)
            mound(heart, bud.x, bud.y, bud.z+.035, .086, .086, .061, phase, 3)
            continue
        for k, bud in zip((-1, 1), buds):
            phase = i*k+1
            if i % 3 == 2:
                florets(flowers, bud, .144, phase, 6)
            elif k > 0:
                spire(spires, bud, .107, base+.420+.10*sin(phase), phase)
            elif i % 3 == 0:
                florets(spires, bud, .157, phase, 6)

# Give the park beds a low bank of evergreens and a few lighter flowering
# sprays behind the spires. All leaves fit the existing two-metre clearance.
bank = model("parkBank", (.055, .17, .065), 69)
shoots = model("parkShoots", (.235, .36, .096), 69)
caps = model("parkBlossom", (.92, .66, .51), 69)
for i, x in enumerate((-1.16, -.61, -.02, .63, 1.16)):
    y, h = .56+.13*sin(i*2.32), .78+.23*cos(i*2.8)
    skirt, shoulder = [], []
    for k in range(7):
        a = k*tau/7+i
        skirt.append(bank.verts.new((x+.578*cos(a), y+.55*sin(a), .022)))
        shoulder.append(bank.verts.new((x+.44*cos(a), y+.395*sin(a), h*(.63+.12*cos(4*a)))))
    # Part the foliage diagonally so the two flower heads clear the crown.
    centre = bank.verts.new((x-.078, y+.044, h) if i % 2 == 0 else (x+.09*sin(i), y, h))
    for k in range(7):
        bank.faces.new((skirt[k-1], skirt[k], shoulder[k], shoulder[k-1]))
        bank.faces.new((shoulder[k-1], shoulder[k], centre))
    tip = mound(shoots, x+.13, y+.14, h*.57, .34, .32, h*.46, i, 6)
    if i % 2:
        continue
    # Turn the pale shoot away from the rear bloom. Fold each six-sided
    # head into a cup with three petals opening towards the path.
    tip.co.xy = x+.26, y-.065
    for s, offset in [(-1, 0), (1, 1)]:
        u, v, z = x+.126*s, y+.093*s, h*.86
        # Lift the front cups up the two taller banks, rooting their
        # centres just below the leaves while the petal rims stay clear.
        root = z+.007*(4-i) if s < 0 else z
        bud = caps.verts.new((u, v-.037*s, root))
        rim = []
        for j in range(6):
            a = i+s+(j+offset)*tau/6
            r = .58 if j % 2 else 1
            rise = .138+.032*min(0, sin(a))
            rim.append(caps.verts.new((u+.135*r*cos(a), v+.14*r*sin(a), z+rise*r)))
        for j in range(6):
            caps.faces.new((rim[j-1], rim[j], bud))

# The same planting can sit in a raised box outside a show court. Keep
# the lip below the leaves and the soil just proud of the folded edge.
trough = model("flowerBox", (.046, .16, .11), 45)
lip = model("flowerBoxLip", (.33, .36, .23), 45)
rail(trough, [(-1.87, -.43), (1.87, -.43), (1.99, -.04), (-1.99, -.04)], 1.51)
board(lip, 0, -.025, 4.04, .07, 1.59, bevel=.022)

# A two-metre padded section of show-court surround. Model the cap,
# dark kickboard, rolled seam and narrow woven club band as one unit.
pad = model("courtPad", (.04, .21, .13), 49)
rim = model("courtRim", (.11, .28, .16), 49)
band = model("courtBand", (.46, .32, .59), 49)
base = model("courtBase", (.035, .083, .059), 49)
board(pad, 0, .758, .132, 1.28, 1.974, bevel=.043)
board(rim, 0, 1.423, .162, .065, 2, bevel=.022)
rail(base, [(-.071, 0), (.071, 0), (.071, .147), (-.071, .147)], 2)
rail(band, [(-.068, 1.268), (.068, 1.268), (.068, 1.322), (-.068, 1.322)], 1.974)
for y in (-.965, .965):
    rail(rim, [(-.072, .145), (.072, .145), (.072, 1.38), (-.072, 1.38)], .034, y)


# One moulded seat, facing Blender +Y (courtwards). Keep the pan at
# spectator height, rolling over the front and narrowing at the shoulders.
shell = model("standShell", (.07, .21, .14), 51)
bracket = model("standBracket", (.05, .09, .09), 51)


def seat_edge(half, y, h):
    return [shell.verts.new((side*half, y, h)) for side in (-1, 1)]


rows = [seat_edge(.266, .305, .274), seat_edge(.29, .26, .348),
        seat_edge(.31, -.17, .314), seat_edge(.297, -.212, .685),
        seat_edge(.226, -.25, .786), seat_edge(.216, -.316, .774),
        seat_edge(.288, -.256, .258), seat_edge(.269, .252, .239)]
for i in (0, 1, 2, 4, 5, 6, 7):
    shell.faces.new((*rows[i-1], *reversed(rows[i])))
# Recess the backrest more deeply at the shoulders. Split the side
# panels at the hinge to keep the triangles clear of the bend.
outer = [*rows[2], *reversed(rows[3])]
inner = [*seat_edge(.196, -.20, .383), *reversed(seat_edge(.223, -.248, .632))]
for i in range(4):
    shell.faces.new((outer[i-1], outer[i], inner[i], inner[i-1]))
shell.faces.new(inner)
for side in (0, 1):
    for edge in [(0, 1, 2, 6, 7), (2, 3, 4, 5, 6)]:
        shell.faces.new([rows[i][side] for i in edge])
rail(bracket, [(-.164, 0), (.164, 0), (.084, .28), (-.084, .28)], .184, -.04)

# Aisle insert in units of one row. Two half steps and one continuous
# inclined rail repeat at the same pitch as the local stand.
step = model("aisleTreads", (.23, .28, .24), 52.5)
edge = model("aisleNosing", (.57, .55, .44), 52.5)
handle = model("aisleRail", (.31, .35, .33), 52.5)
for start, h in [(-.5, 0), (0, .5)]:
    rail(step, [(start, -.025), (start+.5, -.025), (start+.5, h+.04), (start, h+.04)], 1)
    rail(edge, [(start, h+.04), (start+.069, h+.04), (start+.069, h+.055), (start, h+.055)], 1)
rail(handle, [(-.268, 0), (-.232, 0), (-.232, 1.93), (-.268, 1.93)], .047)
rail(handle, [(-.5, 1.625), (.5, 2.625), (.5, 2.729), (-.5, 1.729)], .057)
for piece in (step, edge, handle):
    bmesh.ops.rotate(piece, cent=Vector(), matrix=Matrix.Rotation(-tau/4, 3, 'Z'),
                     verts=list(piece.verts))

# A flared trunk and three tapering forks. Their azimuths follow the three
# existing lateral crowns. The origin is the planted point on the map.
bark = model("clubBark", (.19, .124, .072), 54)
twig = model("clubForks", (.27, .20, .12), 54)
sweep(bark, [(0, 0, .128, 0), (0, .12, .081, 0), (-.032, .63, .068, 0),
             (.016, .93, .051, 0), (-.052, 1.56, .018, 0)], 6)
for i in range(1, 4):
    first = len(twig.verts)
    sweep(twig, [(0, .59+i*.067, .044, 0), (.23, .87+i*.06, .035, 0),
                 (.48, 1.38+i*.04, .014, 0)], 4)
    sweep(twig, [(.22, .87+i*.06, .026, 0), (.17, 1.31+i*.05, .012, 0)], 3)
    bmesh.ops.rotate(twig, cent=Vector(), matrix=Matrix.Rotation(tau/4-i*2.399, 3, 'Z'),
                     verts=list(twig.verts)[first:])

# Clumps of wall ivy with irregular edges and projecting, folded leaf tips.
# Keep the back against the wall and the forward relief under 35 cm.
dark = model("ivyShade", (.065, .134, .042), 56)
green = model("ivyLeaf", (.123, .216, .066), 56)
tips = model("ivyTips", (.21, .319, .101), 56)
for i in range(13):
    x, h = .23*sin(i*4.68), .16+.109*i
    mound(dark if i % 3 == 0 else green, x, -.08, h-.19, .32+.07*cos(i), .168,
          .47+.05*sin(i), i, 6)
    for sign in (-1, 1):
        leaf_x, z = x+.147*sign, h+.06*cos(i*3.2)
        a, b, c, d = [tips.verts.new((leaf_x+u*sign, y, z+v)) for u, y, v in
                      [(0, -.163, .13), (-.076, -.227, .05), (.076, -.311, -.105), (.123, -.24, .08)]]
        tips.faces.new((a, b, c) if sign > 0 else (c, b, a))
        tips.faces.new((a, c, d) if sign > 0 else (d, c, a))

# Segmental hood and flared keystone above selected sash windows. The base
# of the moulding meets the projecting stone surround at the head.
hood = model("windowHood", (.62, .53, .38), 60)
key = model("windowKey", (.83, .76, .6), 60)
rail(hood, [(-.625, .563), (.625, .563), (.625, .624), (.32, .70),
            (0, .716), (-.32, .70), (-.625, .624)], .275, -.138)
rail(key, [(-.057, .53), (.057, .53), (.098, .743), (-.098, .743)], .322, -.161)

# Decorative brackets under the pavilion balcony, centred on the columns.
corbel = model("balconyBracket", (.75, .65, .47), 61.5)
for sign in (-1, 1):
    rail(corbel, [(sign*x, z) for x, z in [(0, -.74), (.13, -.74), (.19, -.47),
          (.34, -.30), (.55, -.20), (.79, -.15), (.79, -.025), (0, -.025)]], .155)
board(corbel, 0, -.064, 1.76, .128, .25)
board(corbel, 0, -.732, .33, .115, .25)

# Stepped brass bezel, recessed enamel dial and raised indices. Model the
# illustrative clock upright, facing -Y, with a one-metre outer radius.
bezel = model("clockBezel", (.52, .35, .13), 58)
faceplate = model("clockFace", (.89, .84, .69), 58)
hands = model("clockHands", (.04, .12, .10), 58)
_, covered_dial = sweep(bezel, [(0, 0, .98, 0), (0, .09, 1, 0), (0, .142, .932, 0),
                                 (0, .142, .86, 0), (0, .09, .84, 0)], 32)
# Only the front of the enamel shows under the lip. Spend the hidden
# triangles on fine minute marks and a brass pin through the hand stack.
faceplate.faces.new([faceplate.verts.new((.85*cos(tau*i/32), .85*sin(tau*i/32), .10)) for i in range(32)])
pin_base, _ = sweep(bezel, [(0, .146, .048, 0), (0, .16, .038, 0)], 8)
hub_base, _ = sweep(hands, [(0, .098, .087, 0), (0, .148, .087, 0)], 8)
clock_ends = {bezel: [covered_dial, pin_base], hands: [hub_base]}
clock_marks = set()
for i in range(60):
    turn = Matrix.Rotation(i*tau/60, 3, 'Z')
    if i % 5:
        outline = [(-.011, .752), (.011, .752), (.011, .801), (-.011, .801)]
        clock_marks.add(hands.faces.new([hands.verts.new(turn @ Vector((x, y, .11))) for x, y in outline]))
    else:
        w, reach = (.054, .59) if i % 15 == 0 else (.035, .657)
        outline = [(-w/2, reach), (w/2, reach), (w, .803), (-w, .803)]
        base, _ = loft(hands, [[turn @ Vector((x, y, z)) for x, y in outline] for z in (.098, .119)])
        clock_ends[hands].append(base)
for piece in (bezel, faceplate, hands):
    bmesh.ops.rotate(piece, cent=Vector(), matrix=Matrix.Rotation(tau/4, 3, 'X'),
                     verts=list(piece.verts))
# Short, broad hour hand below the counterweighted minute hand.
rail(hands, [(-.11, -.027), (.215, -.053), (.292, -.085), (.455, 0),
             (.292, .085), (.215, .053), (-.11, .027)], .017, -.112)
rail(hands, [(-.04, -.15), (.04, -.15), (.023, .31), (.046, .375),
             (0, .54), (-.046, .375), (-.023, .31)], .019, -.132)


# Park court gates sit over the existing wire mesh. Keep the frame inside
# one fence bay, with a low kick plate, diagonal stay and latch on the outside.
gate = model("parkGate", (.027, .13, .101), 73)
fittings = model("gateFittings", (.55, .59, .49), 73)
gate_trim = model("gateTrim", (.81, .69, .41), 73)
for sign in (-1, 1):
    board(gate, sign*.792, 1.086, .10, 2.172, .12, bevel=0)
    board(gate, sign*.673, 1.092, .069, 2.10, .072, bevel=0)
    # Carry the brass jamb caps across the side openings as shallow arches.
    rail(gate_trim, [(sign*x, z) for x, z in [
        (.738, 2.17), (.738, 1.944), (1.1, 2.126), (1.425, 1.944), (1.425, 2.17)]], .134)
for z, height in [(.166, .247), (1.045, .063), (2.097, .084)]:
    board(gate, 0, z, 1.283, height, .071, bevel=0)
rail(gate, [(-.64, .29), (-.556, .29), (.64, 1.979), (.64, 2.06)], .046, -.046)
# Fold each hinge strap and barrel in one profile, bridging the gap
# between the leaf and the jamb. Turn the brass lever back to the plate.
for z in (.39, 1.84):
    loft(fittings, [[(x, y, z+h) for x, y in [
        (-.82, .049), (-.82, -.066), (-.759, -.066), (-.725, -.097),
        (-.691, -.066), (-.622, -.066), (-.622, .049)]] for h in (-.056, .056)])
board(fittings, .673, 1.068, .175, .245, .094, at=-.04, bevel=0)
rail(gate_trim, [(.469, 1.05), (.51, 1.05), (.523, 1.10), (.693, 1.10),
                 (.693, 1.146), (.49, 1.146)], .077, -.119)

# A brass tennis ball where the diagonal crosses the latch rail. Both
# faces carry green seams so it reads from the court and the footpath.
loft(gate_trim, [[(.31*cos(tau*i/14), y, 1.07+.31*sin(tau*i/14))
                  for i in range(14)] for y in (-.076, .044)])
seams = model("gateSeams", (.027, .13, .101), 73)
for side, y in [(1, -.081), (-1, .049)]:
    for sign in (-1, 1):
        arc = [[seams.verts.new((sign*(.8*t+.6*r), y, 1.07+sign*(.8*r-.6*t)))
                for r in (offset-.024, offset+.024)]
               for t, offset in [(-.24, .154), (-.133, .085), (0, .06), (.133, .085), (.24, .154)]]
        for a, b in zip(arc, arc[1:]):
            seams.faces.new((a+b[::-1])[::-side])

# King's Cross. A recessed pair of doors and a fanlight, with a segmented
# stone arch and a projecting key. The six openings share this single bay.
arch = model("portalStone", (.76, .56, .33), 80)
frame = model("portalIron", (.065, .11, .12), 80)
panes = model("portalGlass", (.13, .24, .25), 80)
for side in (-1, 1):
    board(arch, side*2.49, 1.52, .52, 3.04, .76)
    board(arch, side*2.49, 2.95, .74, .23, .93)
    board(arch, side*2.49, .27, .67, .54, .87)
    board(frame, side*2.08, 1.5, .19, 3, .18, at=.14)
    board(frame, side*1.01, 1.5, .083, 3, .13, at=.14)
    board(frame, 0, 1.55+side*1.19, 4.14, .098, .13, at=.14)
board(frame, 0, 1.5, .14, 3, .15, at=.14)
board(frame, 0, 3, 4.46, .18, .24, at=.08)
def arc_point(angle, r):
    return (r*cos(angle), 3+r*sin(angle))

rail(panes, [(-2.24, .02), (2.24, .02)] +
     [arc_point(tau*i/36, 2.24) for i in range(19)], .09, .28)
for i in range(13):
    a, b = tau*i/26, tau*(i+1)/26
    key = i == 6
    radius = 2.94 if key else 2.76
    rail(arch, [arc_point(a, 2.225), arc_point(a, radius),
                arc_point(b, radius), arc_point(b, 2.225)], 1.07 if key else .76)
    if i in (2, 5, 8, 11):
        rail(frame, [(0, 3), arc_point(a-.022, 2.26), arc_point(a+.022, 2.26)], .10, .13)

# Midland hotel. A pointed lancet with a stone hood moulding. The same
# opening is recessed into the brick gables of the slate dormers.
hood = model("lancetHood", (.78, .63, .42), 87)
lancet = model("lancetGlass", (.065, .145, .165), 87)
rail(lancet, [(-.91, .1), (.91, .1), (.91, 2.33), (.66, 2.88),
               (0, 3.54), (-.66, 2.88), (-.91, 2.33)], .14, -.04)
for side in (-1, 1):
    profile = [(.87, 2.22), (.64, 2.83), (0, 3.46), (0, 3.77),
               (.84, 2.97), (1.1, 2.29)]
    rail(hood, [(x*side, z) for x, z in profile], .29, -.1)
    rail(hood, [(side*.87, .13), (side*1.05, .13),
                (side*1.05, 2.3), (side*.87, 2.3)], .21, -.06)
board(hood, 0, .13, 2.34, .26, .4, at=-.08)
board(hood, 0, 1.61, .102, 2.95, .072, at=-.13)
board(hood, 0, 2.23, 1.83, .089, .09, at=-.137)
gable = model("hotelDormer", (.45, .17, .093), 91)
coping = model("hotelCoping", (.72, .55, .36), 91)
rail(gable, [(-1.42, 0), (1.42, 0), (1.42, 2.83), (0, 4.61), (-1.42, 2.83)], 2.85, 1.46)
for side in (-1, 1):
    rail(coping, [(0, 4.48), (0, 4.83), (side*1.67, 2.85), (side*1.67, 2.49)], 3.08, 1.39)
# Tapered slate cap, hips and gilded finial. The square base fits the clock
# stage and the same shape at smaller scales tops the four corner turrets.
slate_cap = model("towerSlate", (.075, .12, .15), 100)
ridges = model("towerRidges", (.31, .36, .35), 100)
gold = model("towerFinial", (.78, .49, .16), 100)
for bm, rings in [(slate_cap, [(5, 0), (4.25, 1.55), (.23, 13)]),
                  (ridges, [(5.16, -.14), (5.16, .16), (4.96, .24)]),
                  (gold, [(.41, 12.54), (.34, 13.45), (.086, 14.6)])]:
    rows = [[bm.verts.new((sx*r, sy*r, z)) for sx, sy in
             [(-1, -1), (1, -1), (1, 1), (-1, 1)]] for r, z in rings]
    for lower, upper in zip(rows, rows[1:]):
        for j in range(4):
            bm.faces.new((lower[j-1], lower[j], upper[j], upper[j-1]))
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1])
for quarter in range(4):
    start = len(ridges.verts)
    rail(ridges, [(-4.22, 1.52), (4.22, 1.52), (4.14, 1.84), (-4.14, 1.84)], .16, -4.24)
    for side in (-1, 1):
        # Hip flashing follows the rake of each facet.
        section = [(side*4.25, 1.55), (side*.23, 13), (side*.03, 13), (side*4.03, 1.55)]
        edge = len(ridges.verts)
        rail(ridges, section, .15)
        for v in list(ridges.verts)[edge:]:
            v.co.y -= 4.25-(v.co.z-1.55)*4.02/11.45
    bmesh.ops.rotate(ridges, cent=Vector(), matrix=Matrix.Rotation(quarter*tau/4, 3, 'Z'),
                     verts=list(ridges.verts)[start:])

# One four-metre overhead line gantry panel. Tiled over the mapped running
# lines with a small amount of stretch to land on the two end standards.
truss = model("railTruss", (.21, .25, .24), 111)
for z in (.085, 1.115):
    rail(truss, [(-2, z-.085), (2, z-.085), (2, z+.085), (-2, z+.085)], .33)
for side in (-1, 1):
    rail(truss, [(0, 1.04), (side*1.78, .17), (side*2, .17), (side*.23, 1.04)], .153)
rail(truss, [(-.074, .17), (.074, .17), (.074, 1.04), (-.074, 1.04)], .14)

# Union Chapel. The wheel is upright on the east gable. Twelve pierced
# stone petals stand clear of recessed jewel-coloured panes.
wheel = model("roseStone", (.79, .63, .43), 119)
rose_blue = model("roseBlue", (.09, .21, .25), 119)
rose_ruby = model("roseRuby", (.39, .1, .065), 119)


def turn_recent(bm, start, angle, axis="Y"):
    bmesh.ops.rotate(bm, cent=Vector(), matrix=Matrix.Rotation(angle, 3, axis),
                     verts=list(bm.verts)[start:])


def annulus(bm, inner, outer, depth, at, count=32):
    # Continuous reveal with an open centre. Local face normal is -Y.
    rings = [[bm.verts.new((r*cos(i*tau/count), y, r*sin(i*tau/count)))
              for i in range(count)] for r, y in
             [(inner, at), (outer, at), (outer, at-depth), (inner, at-depth)]]
    for j, row in enumerate(rings):
        previous = rings[j-1]
        for i in range(count):
            bm.faces.new((row[i-1], row[i], previous[i], previous[i-1]))


annulus(wheel, 3.75, 4.28, .37, .02, 36)
annulus(wheel, 3.49, 3.79, .23, -.06, 36)
annulus(wheel, .78, 1.05, .31, -.04, 24)
rail(rose_blue, [(3.78*cos(i*tau/36), 3.78*sin(i*tau/36)) for i in range(36)], .09)
rail(rose_ruby, [(.84*cos(i*tau/16), .84*sin(i*tau/16)) for i in range(16)], .08, -.106)
for i in range(12):
    start = len(wheel.verts)
    for side in (-1, 1):
        rail(wheel, [(side*x, z) for x, z in
                     [(0, .88), (.44, 1.72), (.69, 2.74), (0, 3.48),
                      (0, 3.22), (.49, 2.69), (.29, 1.77), (0, 1.27)]], .21, -.18)
    turn_recent(wheel, start, i*tau/12)
    if not i % 2:
        start = len(rose_ruby.verts)
        rail(rose_ruby, [(0, 1.19), (.39, 1.75), (.56, 2.73), (0, 3.4),
                         (-.56, 2.73), (-.39, 1.75)], .06, -.09)
        turn_recent(rose_ruby, start, i*tau/12)

# Raised hood, paired panelled doors and glazed tympanum on Compton Terrace.
porch = model("chapelArch", (.76, .59, .38), 128)
oak = model("chapelDoors", (.14, .068, .031), 128)
fan = model("chapelFan", (.066, .15, .19), 128)
rail(fan, [(-2.5, 3.55), (2.5, 3.55), (2.04, 5.21), (1.14, 6.34),
           (0, 7.16), (-1.14, 6.34), (-2.04, 5.21)], .19)
for side in (-1, 1):
    for i in range(3):
        n = 2.24 + .29*i
        rail(porch, [(side*x, z) for x, z in
                     [(n, 0), (n+.32, 0), (n+.32, 3.7), (n*.91, 5.43+.23*i),
                      (n*.51, 6.49+.32*i), (0, 7.45+.35*i), (0, 7.08+.35*i),
                      (n*.48, 6.13+.32*i), (n*.82, 5.24+.23*i), (n, 3.64)]], .46+.29*i)
        board(porch, side*(n+.16), 3.51, .5, .28, .72+.29*i)
    board(oak, side*1.14, 1.79, 2.24, 3.58, .29)
    for x in (.57, 1.67):
        for z in (.91, 2.62):
            board(oak, side*x, z, .88, 1.37, .21, at=-.18, bevel=.081)
    board(porch, side*.93, 4.92, .135, 3.42, .18, side*.58, at=-.21)
board(porch, 0, 3.55, 4.68, .17, .59)
board(porch, 0, 5.25, .19, 3.52, .28, at=-.17)

# Open octagonal roof lantern. Separate cap, eight posts and sill.
lead = model("chapelLantern", (.097, .16, .17), 135)
posts = model("lanternPosts", (.59, .54, .41), 135)
sweep(lead, [(0, 0, 2.16, 0), (0, .28, 2.22, 0), (0, .53, 1.77, 0)], 8)
sweep(lead, [(0, 2.31, 2.16, 0), (0, 2.53, 2.13, 0), (0, 2.89, 1.51, 0),
             (0, 4.34, .25, 0), (0, 4.74, .09, 0)], 8)
for i in range(8):
    board(posts, 1.57*cos(i*tau/8), 1.42, .22, 1.98, .23, at=1.57*sin(i*tau/8))

# Caledonian Market. Each arch projects from a corner, curving back into
# the tower above the cornice. Both the walk-through and balcony stay open.
buttress = model("marketArch", (.74, .66, .51), 141)
board(buttress, 2.54, 2.37, 1.03, 4.74, 1.36)
for z, w in [(.19, 1.35), (.55, 1.18), (4.14, 1.26), (5.39, 1.29)]:
    board(buttress, 2.54, z, w, .29, 1.62)
rail(buttress, [(-3.1, 3.46)] +
     [(-.34+2.42*cos(tau*(12-i)/24), 3.46+2.42*sin(tau*i/24)) for i in range(13)] +
     [(3.01, 3.46), (3.01, 6.59), (-3.1, 6.59)], 1.27)
board(buttress, -.05, 6.63, 6.45, .32, 1.58)
rail(buttress, [(-3.08, 6.7), (2.72, 6.7), (2.72, 7.18), (1.33, 7.37),
                (.04, 7.85), (-1.23, 8.78), (-2.39, 10.32), (-3.08, 10.32)], .77)
rail(buttress, [(-.58, 5.63), (-.08, 5.63), (.13, 6.44), (-.78, 6.44)], 1.56)
bmesh.ops.create_icosphere(buttress, subdivisions=2, radius=.43, matrix=Matrix.Translation((2.56, 0, 7.43)))

# An enamel face in a dark dial surround. Radial Roman numerals and
# tapered hands fixed at ten past ten, as in the previous illustration.
rim_iron = model("marketRim", (.089, .12, .11), 148)
enamel = model("marketFace", (.91, .86, .7), 148)
ink = model("marketHands", (.038, .064, .058), 148)
annulus(rim_iron, 1.71, 1.97, .34, .064, 40)
annulus(rim_iron, 1.18, 1.22, .052, -.09, 32)
rail(enamel, [(1.74*cos(tau*i/40), 1.74*sin(tau*i/40)) for i in range(40)], .15)
for i, digits in enumerate(("XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI")):
    start = len(ink.verts)
    for j, digit in enumerate(digits):
        x = (j-(len(digits)-1)/2)*.23
        if digit == "I":
            board(ink, x, 1.46, .051, .37, .064, at=-.141)
        else:
            for side in (-1, 1):
                board(ink, x+(.044*side if digit=="V" else 0), 1.46, .048, .39, .068,
                      -side*(.22 if digit=="V" else .43), at=-.14)
    turn_recent(ink, start, i*tau/12)
for length, angle in [(1.02, -1.002), (1.48, tau/6)]:
    start = len(ink.verts)
    rail(ink, [(-.073, -.21), (.073, -.21), (.087, .74*length), (0, length),
               (-.087, .74*length)], .07, -.23)
    turn_recent(ink, start, angle)
sail = model("marketVane", (.22, .19, .12), 153)
board(sail, 0, 1.13, .115, 2.26, .115)
board(sail, -.06, 1.55, 3.18, .102, .13)
rail(sail, [(1.04, 1.21), (1.84, 1.55), (1.04, 1.89)], .15)
rail(sail, [(-1.66, 1.16), (-.92, 1.34), (-.92, 1.76), (-1.66, 1.94),
            (-1.45, 1.55)], .14)

# The British Library. Recessed two-light units with projecting sun hoods,
# a transom and a louvred upper light. Reuse across the reading-room bays.
sunshade = model("libraryShade", (.49, .52, .45), 158)
reading_glass = model("libraryGlass", (.051, .15, .18), 158)
board(reading_glass, 0, 2.48, 3.55, 4.86, .14)
for x in (-1.76, 0, 1.76):
    board(sunshade, x, 2.52, .115, 4.98, .38, at=-.124)
for z in (.11, 2.51, 4.84):
    board(sunshade, 0, z, 3.72, .16, .56, at=-.19)
for z in (3.05, 3.61, 4.17):
    board(sunshade, 0, z, 3.57, .092, .36, at=-.245)
rail(sunshade, [(-1.94, 4.91), (1.94, 4.91), (1.94, 5.1), (-1.94, 5.1)], 1.03, -.4)

# BT Tower. Open service platforms with a clear central well, a handrail,
# alternating braces and a pale edge to each cantilevered deck.
deck = model("telecomDeck", (.63, .65, .61), 169)
railing = model("telecomRail", (.18, .23, .24), 169)
for bm, inner, outer, z, thick in [(deck, 3.04, 7.12, .09, .39),
                                    (railing, 6.81, 6.96, 1.36, .125)]:
    start = len(bm.verts)
    annulus(bm, inner, outer, thick, z, 24)
    turn_recent(bm, start, tau/4, 'X')
for i in range(24):
    start = len(railing.verts)
    rail(railing, [(-.074, 0), (.074, 0), (.074, 1.4), (-.074, 1.4)], .15, -6.87)
    board(railing, 0, .69, 2.18, .1, .11, (-1)**i*.61, at=-6.79)
    turn_recent(railing, start, i*tau/24, 'Z')
    if i % 2 == 0:
        start = len(deck.verts)
        rail(deck, [(3.1, -.18), (6.87, -.18), (3.1, -1.23)], .22)
        turn_recent(deck, start, i*tau/24, 'Z')

# A tapering lattice aerial, capped by a small red aviation light.
aerial = model("telecomMast", (.55, .58, .56), 181)
beacon = model("telecomLight", (.69, .085, .035), 181)
for i in range(4):
    start = len(aerial.verts)
    rail(aerial, [(-1, 0), (-.81, 0), (-.225, 4.79), (-.415, 4.79)], .18, -.9)
    for j in range(4):
        a = .9-j*.15
        direction = (-1)**j
        rail(aerial, [(-a*direction, j*1.2), ((a-.14)*direction, (j+1)*1.2-.1),
                      ((a-.14)*direction, (j+1)*1.2+.056), (-a*direction, j*1.2+.156)], .105, -.9)
    for v in list(aerial.verts)[start:]:
        v.co.y += v.co.z*.125
    turn_recent(aerial, start, i*tau/4, 'Z')
sweep(aerial, [(0, 4.72, .54, 0), (0, 4.94, .54, 0), (0, 5.04, .14, 0), (0, 7.3, .1, 0)])
sweep(beacon, [(0, 7.18, .23, 0), (0, 7.55, .23, 0), (0, 7.66, .12, 0)])

# Arts venues. Front is -Y. The masonry, glazing and ironwork share a datum
# so small batches can be tinted and lit separately in the borough renderer.
def band(mesh, x, z, width, height, depth, at=0):
    rail(mesh, [(x+u*width/2, z+v*height/2)
                for u, v in [(-1, -1), (1, -1), (1, 1), (-1, 1)]], depth, at)


def fanlight(stonework, glasswork, rx, rise, spring, size, depth, panes):
    def point(i, extra=0):
        angle = tau*i/32
        return ((rx+extra)*cos(angle), spring+(rise+extra)*sin(angle))

    rail(glasswork, [point(i) for i in range(17)], .074, -.035)
    for i in range(16):
        rail(stonework, [point(i), point(i+1), point(i+1, size), point(i, size)],
             depth, -.08)
    for i in range(1, panes):
        x, z = point(i*16/panes)
        dx, dz = .018*(spring-z), .018*x
        rail(stonework, [(-dx, spring-dz), (dx, spring+dz),
                         (x+dx, z+dz), (x-dx, z-dz)], .04, -.087)


# Northampton Lodge. Six-over-six sashes, moulded heads, stepped stone sills,
# shallow Regency guards and a double door with a radiating fan.
joinery = model("lodgeSash", (.83, .73, .53), 186)
lodge_pane = model("lodgePane", (.09, .17, .19), 186)
band(lodge_pane, 0, 1, 1.48, 2, .085)
for x in (-.75, -.246, .246, .75):
    band(joinery, x, 1, .096 if abs(x) > .5 else .033, 2, .094, -.065)
for i in range(7):
    band(joinery, 0, i/3, 1.51, .075 if i % 3 == 0 else .033, .095, -.072)
board(joinery, 0, -.071, 1.84, .134, .31, at=-.092, bevel=.033)
board(joinery, 0, 2.087, 1.73, .13, .19, at=-.033, bevel=.023)
guard = model("lodgeGuard", (.034, .060, .054), 189)
for z in (.052, .58):
    board(guard, 0, z, 1.82, .069, .09, at=-.132)
for i in range(-5, 6):
    x = i*.171
    rail(guard, [(x+side*w, z) for side in (-1, 1)
                 for w, z in [(.027, .08), (.061, .18), (.022, .29), (.027, .56)][::side]],
         .063, -.132)

lodge_stone = model("lodgeStone", (.84, .75, .59), 192)
lodge_fan = model("lodgeFan", (.076, .14, .15), 192)
lodge_door = model("lodgeDoor", (.025, .071, .060), 192)
fanlight(lodge_stone, lodge_fan, .96, .72, 2.38, .176, .286, 8)
band(lodge_stone, 0, 2.35, 2.54, .131, .37, -.085)
band(lodge_door, 0, 1.17, 1.93, 2.34, .085)
for side in (-1, 1):
    for height, width, thickness, depth in [(1.13, .206, 2.29, .27), (.16, .34, .32, .39),
                                             (2.18, .30, .14, .33)]:
        board(lodge_stone, side*1.063, height, width, thickness, depth, at=-.09)
    for z in (.57, 1.71):
        board(lodge_door, side*.46, z, .718, .94, .099, at=-.069, bevel=.065)
    band(lodge_stone, side*.092, 1.06, .069, .33, .086, -.12)
fence = model("lodgeFence", (.045, .08, .067), 195)
for z in (.18, 1.08):
    band(fence, 0, z, 2, .071, .079)
for i in range(8):
    x = i*.25-.875
    band(fence, x, .62, .051, 1.24, .063)
    rail(fence, [(x-.079, 1.25), (x, 1.47), (x+.079, 1.25), (x, 1.177)], .064)


# Wharf warehouse. Gauged brick heads around the loading arch, blue
# double leaves with recessed lights, and the waterside hoist pulley.
wharf_band = model("wharfBrick", (.45, .128, .068), 199)
wharf_door = model("wharfDoor", (.025, .094, .218), 199)
wharf_glass = model("wharfGlass", (.083, .15, .19), 199)
fanlight(wharf_band, wharf_glass, 1.95, 1.29, 2.76, .368, .38, 5)
band(wharf_door, 0, 1.38, 3.92, 2.76, .107)
band(wharf_door, 0, 2.75, 4, .17, .25, -.061)
for side in (-1, 1):
    board(wharf_band, side*2.127, 1.375, .36, 2.75, .31, at=-.078)
    board(wharf_door, side*1.85, 1.31, .205, 2.62, .28, at=-.079)
    for i in range(2):
        band(wharf_glass, side*(.48+i*.81), 1.713, .715, 1.503, .068, -.09)
    for i in range(5):
        band(wharf_door, side*(.197+i*.311), .496, .265, .815, .083, -.084)
wharf_trim = model("wharfStone", (.85, .75, .55), 199)
rail(wharf_trim, [(-.236, 3.978), (.236, 3.978), (.31, 4.51), (-.31, 4.51)], .44, -.108)
for side in (-1, 1):
    band(wharf_trim, side*2.141, 2.76, .53, .254, .45, -.104)
    band(wharf_trim, side*.093, 1.19, .05, .536, .108, -.14)
wharf_frame = model("wharfFrame", (.03, .116, .233), 204)
wharf_head = model("wharfHead", (.42, .122, .061), 204)
wharf_pane = model("wharfPane", (.046, .134, .16), 204)
band(wharf_pane, 0, .886, 1.47, 1.79, .088)
for x in (-.755, -.25, .25, .755):
    band(wharf_frame, x, .898, .109 if abs(x) > .5 else .057, 1.8, .117, -.089)
for z in (.046, .89, 1.735):
    band(wharf_frame, 0, z, 1.57, .088, .118, -.09)
rail(wharf_head, [(-.837, 1.78), (.837, 1.78), (1, 2), (0, 2.106), (-1, 2)], .21, -.012)
board(wharf_head, 0, -.047, 1.827, .126, .256, at=-.076)
hoist = model("wharfHoist", (.056, .091, .09), 207)
annulus(hoist, .28, .37, .19, .095, 16)
for i in range(3):
    board(hoist, 0, 0, .61, .067, .074, i*tau/6)
turn_recent(hoist, 0, tau/4, "Z")
board(hoist, 0, .44, .26, .29, 2.35, at=.76)
band(hoist, 0, .02, .47, .12, .142)
for side in (-1, 1):
    band(hoist, side*.15, .17, .069, .37, .136)
    band(hoist, side*.09, -.776, .052, 1.56, .05, -.314)

# Sadler's Wells. Recessed double doors and a blade sign made of folded,
# tapering ribbons against a dark ground, legible from either end of the street.
theatre = model("theatreRed", (.55, .042, .044), 212)
theatre_glass = model("theatreGlass", (.098, .17, .2), 212)
theatre_steel = model("theatreSteel", (.52, .55, .52), 212)
band(theatre_glass, 0, 1.615, 3.72, 3.23, .13)
board(theatre, 0, 3.455, 4.1, .48, .57, at=-.151, bevel=.06)
for side in (-1, 1):
    board(theatre, side*1.891, 1.622, .293, 3.244, .536, at=-.129)
    band(theatre_steel, side*.117, 1.146, .055, .98, .124, -.131)
    band(theatre_steel, side*1.19, 1.615, .074, 3.23, .088, -.082)
band(theatre, 0, 1.34, .113, 2.68, .179, -.09)
band(theatre, 0, 2.68, 3.6, .142, .21, -.094)
blade = model("theatrePanel", (.049, .063, .081), 216)
ribbon = model("theatreRibbon", (.76, .058, .041), 216)
ribbon_edge = model("theatreRibbonEdge", (.86, .58, .33), 216)
board(blade, 0, 3.25, 2.15, 6.5, .19, bevel=.068)
for i in range(11):
    def edge(j, side):
        t = j/11
        return (.551*sin(tau*t-.52)+side*(.178+.162*sin(tau*t)**2), .19+t*6.12)
    rail(ribbon if i < 6 else ribbon_edge,
         [edge(i, -1), edge(i, 1), edge(i+1, 1), edge(i+1, -1)], .071, -.121)
for i in range(4):
    band(ribbon_edge, -.823+i*.135, 6.124, .083, .337-i*.051, .043, -.133)

# The same mullion section works on a faceted curve and on straight runs.
# Scale a single floor bay to the chord. Leave a small shadow at the transom.
curtain = model("curtainPane", (.086, .196, .22), 220)
fin = model("curtainFin", (.45, .51, .502), 220)
spandrel = model("curtainSpandrel", (.043, .109, .132), 220)
band(curtain, 0, 1.583, 3.5, 2.75, .058)
band(spandrel, 0, .236, 3.5, .472, .13, -.041)
band(fin, -1.697, 1.5, .106, 3, .294, -.079)
band(fin, 0, .52, 3.5, .087, .194, -.069)
band(fin, 0, 2.97, 3.5, .06, .091, -.038)
canopy_arm = model("foyerBrace", (.46, .515, .48), 223)
rail(canopy_arm, [(-.08, 0), (2.62, .169), (2.62, .256), (-.08, .246)], .133)
rail(canopy_arm, [(-.08, 1.67), (2.49, .206), (2.62, .214), (-.08, 1.76)], .073)
turn_recent(canopy_arm, 0, -tau/4, "Z")

# Upper Street. Shallow flutes, stepped abacus, moulded raking cornice and
# a small stone escutcheon, simplified for the map's oblique viewing angle.
pier = model("hallPier", (.745, .684, .537), 226)
band(pier, 0, 2.82, .674, 5.22, .314)
for i in range(-2, 3):
    board(pier, i*.134, 2.81, .072, 4.87, .117, at=-.151, bevel=.018)
for z, w, h, depth in [(.101, .966, .202, .565), (.281, .817, .16, .463),
                        (5.23, .771, .132, .431), (5.531, .923, .152, .55),
                        (5.704, 1.02, .194, .656)]:
    board(pier, 0, z, w, h, depth, bevel=.038)
for i in range(-1, 2):
    x = .26*i
    rail(pier, [(x-.09, 5.286), (x+.09, 5.286), (x+.13, 5.478),
                (x, 5.529), (x-.13, 5.478)], .12, -.198)
tympanum = model("hallTympanum", (.514, .462, .338), 230)
pediment = model("hallCornice", (.798, .744, .622), 230)
rail(tympanum, [(-2.45, 0), (2.45, 0), (0, 1.288)], .358)
board(pediment, 0, .056, 5.4, .196, .667, at=-.081)
for side in (-1, 1):
    board(pediment, side*1.278, .716, 2.96, .136, .623, -side*.464, -.101)
    for i in range(1, 7):
        band(pediment, side*i*.327, .934-i*.16, .122, .132, .14, -.245)
rail(pediment, [(-.373, .94), (-.296, .494), (0, .256), (.296, .494), (.373, .94)],
     .229, -.264)

# Recessed segmental panels on both wings and the ground-floor arcade.
arch_head = model("lodgeArch", (.548, .392, .246), 233)
for i in range(14):
    def crown(j, extra):
        angle = tau*j/28
        return ((1.9+extra)*cos(angle), (.874+extra)*sin(angle))
    rail(arch_head, [crown(i, 0), crown(i+1, 0), crown(i+1, .198), crown(i, .198)],
         .182, -.031)

# Abstract overlapping folds on the theatre's projection screen. Low relief,
# separate colours so the amber fold catches the foyer light after dark.
fold = model("theatreFold", (.787, .27, .11), 241)
fold_back = model("theatreFoldBack", (.4, .106, .062), 241)
for index, mesh in enumerate([fold_back, fold]):
    def curve(j, edge):
        t = j/24
        return (8.628*(t-.5), (.55+.98*edge)*sin(t*tau+.11+index*2.356)
                + (1.21+.65*t)*edge-.687)
    for i in range(24):
        rail(mesh, [curve(i, 0), curve(i+1, 0), curve(i+1, 1), curve(i, 1)],
             .045, -.068*index)

# Park furniture is authored on the planted point. Local X follows the walk.
def park_models():
    post = model("parkStandard", (.042, .082, .065), 248)
    pane = model("parkOpal", (.98, .85, .55), 248)
    collar = model("parkBrass", (.55, .34, .125), 248)
    # Flared cast shoe and a stepped socket under the six original panes.
    # Match the shaft to the hexagonal lantern and keep the post centred
    # over its existing pool of light.
    sweep(post, [(0, z, r, 0) for z, r in [
        (0, .18), (.094, .18), (.15, .153), (.23, .139), (.87, .112),
        (.99, .077), (3.43, .056), (3.52, .114), (3.61, .087),
        (3.70, .247), (3.757, .247)]], 6)
    sweep(collar, [(0, .812, .113, 0), (0, .86, .143, 0), (0, .93, .094, 0)], 6)
    sweep(pane, [(0, 3.74, .206, 0), (0, 4.31, .32, 0)], 6)
    sweep(post, [(0, 4.296, .385, 0), (0, 4.354, .385, 0),
                 (0, 4.404, .258, 0), (0, 4.51, .113, 0),
                 (0, 4.565, .13, 0), (0, 4.598, .062, 0)], 6)
    sweep(collar, [(0, 4.587, .036, 0), (0, 4.624, .079, 0), (0, 4.68, .021, 0)], 6)
    sweep(collar, [(0, 4.265, .314, 0), (0, 4.299, .37, 0)], 6)
    for i in range(6):
        first = len(post.verts)
        sweep(post, [(.207, 3.74, .026, 0), (.32, 4.31, .023, 0)], 4)
        turn_recent(post, first, tau*i/6+tau/4, 'Z')
    # Fit a shallow arch over each sloping pane, 9 mm proud of the opal.
    arch = [(-.155, 4.30), (-.142, 4.155), (-.113, 4.224), (-.055, 4.26),
            (.055, 4.26), (.113, 4.224), (.142, 4.155), (.155, 4.30)]
    for i in range(6):
        turn = Matrix.Rotation((i+.5)*tau/6, 3, 'Z')
        post.faces.new([post.verts.new(turn @ Vector((.009+cos(tau/12)*(.32+.2*(z-4.31)), y, z)))
                        for y, z in arch])

    def bloom(petals, centre, x, y, z, radius, phase):
        # A scalloped, upward-facing flower with a raised centre. The
        # lower edges sit in the leaves, so the underside can stay open.
        middle = petals.verts.new((x, y, z+.22*radius))
        ring = []
        for j in range(10):
            a = phase+j*tau/10
            r = radius*(.62 if j % 2 else 1)
            ring.append(petals.verts.new((x+r*cos(a), y+r*sin(a), z-.24*r)))
        for j in range(10):
            petals.faces.new((ring[j-1], ring[j], middle))
        mound(centre, x, y, z+.112*radius, .33*radius, .33*radius, .31*radius, phase, 5)

    # Three short bays of cleft timber. Vary the rails and split the post heads.
    pale = model("chestnutRails", (.43, .29, .15), 253)
    wood = model("chestnutPosts", (.235, .14, .069), 253)
    for i in range(4):
        x, top = (i-1.5)*1.84, 1.21+.055*cos(4*i)
        rail(wood, [(x-.104, 0), (x+.10, 0), (x+.089, top-.072),
                    (x-.066, top)], .181, .026*sin(i))
        if i < 3:
            for h in (.46, .936):
                board(pale, x+.92, h+.025*cos(i), 1.84, .122, .10,
                      .047*sin(i*3.9+h), -.133)

    # A drift of seed heads, oxeye daisies and ripening meadow grass. Keep
    # open, upward-facing fans to let the underlying grass show between tufts.
    leaf = model("meadowLeaf", (.259, .37, .092), 261)
    seed = model("meadowStraw", (.56, .58, .19), 261)
    white = model("meadowDaisy", (.94, .915, .74), 261)
    gold = model("meadowGold", (.945, .602, .084), 261)
    for i in range(23):
        a, r = i*2.399, (i/23)**.55
        x, y = cos(a)*r*2.9, sin(a)*r*1.57
        h = .27+.14*sin(i*3.85)+.18*(1-r)
        mound(leaf if i % 4 else seed, x, y, -.03, .81, .56, h, a, 5)
        if i % 3:
            mound(seed, x, y, .10, .18, .114, h+.17, a, 3)
        if i % 4 == 1:
            bloom(white, gold, x+.18*cos(a), y+.122*sin(a), h-.016, .152, a)
        elif i % 2 == 0:
            mound(gold, x+.07, y-.012, h*.815, .11, .102, .108, a, 4)

    # Timber sleepers, staggered vegetable rows and a strip of calendulas.
    bed = model("raisedTimber", (.37, .229, .116), 268)
    earth = model("raisedSoil", (.135, .087, .045), 268)
    sage = model("raisedSage", (.26, .41, .144), 268)
    kale = model("raisedKale", (.061, .172, .065), 268)
    blooms = model("raisedFlowers", (.94, .46, .134), 268)
    band(earth, 0, .172, 3.55, .344, 1.88)
    for s in (-1, 1):
        board(bed, 0, .216, 3.84, .436, .136, at=s*.985)
        board(bed, s*1.848, .216, .144, .436, 1.832)
    for row in range(3):
        for i in range(7):
            x, y = (i-3)*.489+.069*sin(row+i), (row-1)*.569
            mound(sage if row != 1 else kale, x, y, .341, .329, .348,
                  .39+.12*sin(i*2.8+row), i, 6)
            if row == 0:
                mound(blooms, x, y, .588+.085*sin(i*2.8), .15, .155, .15, i, 5)

    # Open slatted rose pergola, with the climbers trained up the uprights.
    oak = model("rosePergola", (.25, .18, .091), 274)
    vine = model("roseVines", (.104, .24, .06), 274)
    rose = model("roseClusters", (.86, .27, .293), 274)
    heart = model("roseHearts", (.95, .59, .41), 274)
    for side in (-1, 1):
        y = 1.08*side
        board(oak, 0, 2.58, 4.92, .222, .174, at=y)
        for x in (-2, 0, 2):
            band(oak, x, 1.26, .162, 2.52, .162, y)
            if x:
                # Knee braces on the outside columns leave the middle bay open.
                rail(oak, [(x-x*.5*dx, z) for dx,z in
                           ((.054,1.926), (.054,2.08), (.513,2.51), (.664,2.51))], .118, y)
            for i in range(5):
                u = x+.16*cos(i*3+side)
                mound(vine, u, y, .43*i, .27, .30, .96, i, 5)
                if i % 2:
                    bloom(rose, heart, u, y+.269*side, .43*i+.521, .18, i)
    for i in range(9):
        x = (i-4)*.561
        # Cut the underside of the projecting rafter tails on the slope.
        first = len(oak.verts)
        rail(oak, [(-1.468,2.84), (-1.468,2.774), (-1.277,2.672),
                   (1.277,2.672), (1.468,2.774), (1.468,2.84)], .123, -x)
        turn_recent(oak, first, tau/4, 'Z')
        for s in (-1, 1):
            # Train the climbers along the beams, with broad crowns just
            # inside the cut ends so the silhouette of each rafter reads.
            y = s*(.853+.122*sin(i*s))
            z = 3.082+.099*sin(i*s)
            crown, skirt = [], []
            for j in range(5):
                a = i+tau*j/5
                crown.append(vine.verts.new((x+.224*cos(a), y+.217*sin(a), z+.013*cos(a-i))))
                skirt.append(vine.verts.new((x+.59*cos(a), y+.548*sin(a), 2.625)))
            vine.faces.new(crown)
            for j in range(5):
                vine.faces.new((skirt[j-1], skirt[j], crown[j], crown[j-1]))
            if (i+s) % 3:
                bloom(rose, heart, x+.034*cos(i), y+.034*sin(i), z+.06, .242, i)
    # The darker ridge follows the run of the bed. Offset the flowering
    # rows to keep the original clearance at the path and court edges.
    bank = model("pollinatorBank", (.075, .195, .065), 281)
    shoots = model("pollinatorShoots", (.22, .36, .105), 281)
    violet = model("pollinatorSpires", (.49, .285, .55), 281)
    pearl = model("pollinatorFlowers", (.93, .82, .645), 281)
    for i in range(10):
        x = (i-4.5)*.459
        y = .225*sin(1.3*i)
        h = .66+.298*sin(1.87*i)
        tuft(bank, x+.0425, .85*y, -.04, .821, .80, h+.32, 2.3*i)
        for n in [-1, 1]:
            dy = y+.607*n-.043
            buds = tuft(shoots, x, dy, -.04, .45, .459, h*.79+.08, n*i)
            for j, bud in zip((-1, 1), buds):
                if (i+n) % 3:
                    if j > 0 or (i > 0 and i % 3 == 0):
                        spire(violet, bud, .127, h*.635+.578+.159*j, n*i+j)
                elif j > 0 or i % 2:
                    florets(pearl, bud, .181, n*i+j)

    return leaf, seed, white, gold, sage, kale, blooms, vine, rose, heart, bank, shoots, violet, pearl


park_fans = park_models()


def boat_models():
    # The running model is checked against an 18 x 2 m rectangle. Bow at
    # -Y (+Z on the map), stern at +Y. The deck rises into the curved stem.
    hull = model("boatHull", (.028, .059, .06), 278)
    stripe = model("boatStripe", (.63, .19, .083), 278)
    enamel = model("boatCabin", (.046, .157, .13), 278)
    roof = model("boatRoof", (.69, .65, .47), 278)
    cream = model("boatCoachlines", (.96, .81, .48), 278)
    brass = model("boatBrass", (.74, .45, .16), 278)
    pane = model("boatGlass", (.063, .15, .172), 278)
    # Waterline, rubbing strake and the painted lip of the gunwale.
    half = [(.078, -8.98, .31), (.56, -8.58, .19), (.91, -7.76, .072),
            (.998, -6.76, 0), (.998, 7.88, 0), (.83, 8.57, 0), (.49, 8.91, 0)]
    for mesh, bottom, top, factor in [(hull, -.19, .50, .995), (stripe, .50, .66, 1)]:
        rings = []
        for layer in [bottom, top]:
            ring = [mesh.verts.new((s*x*factor, y, layer+(lift if layer > 0 else 0)))
                    for s in (1, -1) for x, y, lift in half[::s]]
            rings.append(ring)
            # Keep the raised deck camber symmetric during triangulation.
            for i in range(len(half)-1):
                mesh.faces.new((ring[i], ring[i+1], ring[-i-2], ring[-i-1]))
        a, b = rings
        for i in range(len(a)):
            mesh.faces.new((a[i-1], a[i], b[i], b[i-1]))

    rail(enamel, [(-.895, .659), (.895, .659), (.799, 2.05), (-.799, 2.05)], 13.35, .43)
    rail(roof, [(-.91, 2.035), (.91, 2.035), (.91, 2.12), (.49, 2.208),
                (0, 2.24), (-.49, 2.208), (-.91, 2.12)], 13.66, .43)
    for side in [-1, 1]:
        band(cream, side*.881, .926, .046, .064, 13.28, .43)
        band(cream, side*.819, 1.949, .047, .063, 13.28, .43)
        band(enamel, side*.801, 2.17, .076, .109, 13.52, .43)
        # Windows incline with the tumblehome of the cabin sides.
        for y in [-4.94, -2.84, .18, 2.07, 4.87]:
            for mesh, offset, height, length in [(cream, .843, .703, 1.247),
                                                  (pane, .867, .565, 1.10)]:
                rail(mesh, [(side*(offset+dx-.069*dz), 1.49+dz)
                            for dx, dz in [(-.018, -height/2), (.018, -height/2),
                                           (.018, height/2), (-.018, height/2)]], length, y)
        # Stern rail and a recessed well deck with seats at the bow.
        band(brass, side*.74, 1.14, .059, .99, .059, 8.377)
        band(cream, side*.74, 1.67, .062, .072, 1.29, 7.76)
        band(enamel, side*.719, .883, .335, .29, 1.29, -6.96)
    band(hull, 0, .745, 1.082, .183, 1.55, -7.06)
    band(hull, 0, .696, 1.39, .063, 1.34, 7.84)
    band(cream, 0, 1.664, 1.524, .081, .076, 8.373)
    band(brass, 0, 1.245, .087, 1.11, .087, 8.528)
    band(brass, 0, 1.769, .081, .085, .785, 8.184)
    for y in [-6.269, 7.129]:
        band(cream, 0, 1.379, .924, 1.336, .071, y)
        for side in [-1, 1]:
            band(pane, side*.214, 1.597, .361, .67, .117, y)
    # Sliding hatch, skylights, brass mushroom vents and stove chimney.
    band(enamel, 0, 2.261, .856, .125, 1.20, 6.29)
    for y in [-3.68, 2.86]:
        board(cream, 0, 2.25, 1.005, .128, 1.25, at=y)
        for i in [-1, 1]:
            band(pane, 0, 2.329, .875, .05, .498, y+i*.29)
    for y in [-5.51, -1.73, 1.35, 4.91]:
        sweep(brass, [(-y, 2.22, .107, 0), (-y, 2.37, .19, 0), (-y, 2.42, .13, 0)], 6)
    sweep(hull, [(-.17, 2.2, .20, 0), (-.17, 2.92, .158, 0), (-.17, 3, .223, 0)], 8)
    sweep(brass, [(-.17, 2.756, .19, 0), (-.17, 2.832, .19, 0)], 8)
    sweep(brass, [(8.28, .825, .088, 0), (8.28, 1.108, .112, 0)], 6)

    # Removable roof fittings sit in the gaps between the vents and lights.
    solar = model("boatSolar", (.037, .071, .105), 278)
    frame = model("boatPanelFrame", (.48, .53, .52), 278)
    band(frame, 0, 2.264, 1.32, .118, 1.12, -.81)
    for i in [-1, 1]:
        band(solar, i*.31, 2.332, .588, .028, 1.01, -.81)
    pot = model("boatPlanters", (.53, .185, .074), 278)
    herbs = model("boatHerbs", (.235, .413, .081), 278)
    for y in [-2.56, 1.89]:
        band(pot, 0, 2.309, 1.26, .226, .461, y)
        for i in range(4):
            mound(herbs, (i-1.5)*.286, y, 2.411, .245, .239, .256+.12*sin(i*2+y), i, 6)
    return (herbs,)


boat_fans = boat_models()


def canal_models():
    # Four-metre sections, local X towards shore. Floating timber walkways
    # sit just above the water, with a dark stringer and a capped mooring post.
    pontoon = model("pontoonFrame", (.116, .09, .066), 282)
    planks = model("pontoonBoards", (.48, .323, .166), 282)
    caps = model("pontoonCaps", (.785, .76, .602), 282)
    band(pontoon, 0, .119, 1.38, .33, 3.99)
    for i in range(5):
        band(planks, (i-2)*.264, .314, .245, .076, 3.98)
    band(pontoon, -.583, .475, .181, .52, .199, 1.63)
    band(caps, -.583, .738, .228, .076, .237, 1.63)

    # A narrow dressed coping and dark iron rails for the harder edges.
    stone = model("quayCoping", (.57, .48, .36), 284)
    iron = model("quayRail", (.044, .073, .064), 284)
    for y in (-1, 1):
        board(stone, 0, .081, .482, .234, 1.98, at=y, bevel=.034)
    for y in (-1.94, 0):
        band(iron, 0, .71, .103, 1.04, .103, y)
        band(iron, 0, 1.268, .141, .103, .141, y)
    for h in (.643, 1.138):
        band(iron, 0, h, .067, .074, 4)

    # Upright rescue ring. Rotate the front so it faces across the water.
    post = model("buoyStand", (.082, .114, .107), 286)
    ring = model("buoyEnamel", (.795, .134, .045), 286)
    bands = model("buoyBands", (.93, .88, .73), 286)
    band(post, 0, .936, .112, 1.22, .105)
    annulus(ring, .283, .453, .127, -.065, 16)
    for side in (-1, 1):
        band(bands, side*.371, 0, .203, .158, .152, -.128)
        band(bands, 0, side*.371, .155, .192, .152, -.128)
    for m in (bands, ring):
        turn_recent(m, 0, -tau/4, 'Z')
        bmesh.ops.translate(m, vec=(0, 0, 1.47), verts=list(m.verts))

    # Floating rush beds. Each group has a low skirt and taller seed heads.
    basket = model("reedBasket", (.134, .114, .073), 288)
    rush = model("reedClump", (.144, .202, .059), 288)
    blades = model("reedBlades", (.355, .429, .126), 288)
    seeds = model("reedSeeds", (.487, .283, .098), 288)
    band(basket, 0, .026, 1.22, .152, 3.86)
    for i in range(8):
        y = (i-3.5)*.436
        for side in (-1, 1):
            x = side*(.216+.053*cos(i*1.41))
            height = .52+.25*sin(i*2.62+side)
            mound(rush, x, y, .094, .388, .395, height, i, 6)
            for j in (-1, 1):
                mound(blades, x+.09*j, y-.05*j, height*.29, .152, .204,
                      .55+.24*cos(i+side+j), i+side+j, 4)
            if (i+side) % 3 == 0:
                mound(seeds, x, y, height*.66+.145, .063, .071, .55, i, 5)

    # Three little sit-in boats alongside the paddling pontoon.
    cockpit = model("kayakSeats", (.048, .084, .08), 291)
    for i, (name, col) in enumerate([("kayakRed", (.638, .109, .063)),
                                     ("kayakGold", (.896, .526, .094)),
                                     ("kayakBlue", (.069, .259, .348))]):
        shell = model(name, col, 291)
        x, y = (i-1)*.87, .24*cos(2.25*i)
        for m, w, length, base, height in [(shell, .397, 1.79, -.064, .27),
                                          (cockpit, .246, .577, .241, .33)]:
            outline = [(x+w*cos(tau*j/10), y+length*sin(tau*j/10)) for j in range(10)]
            rings = [[m.verts.new((a, b, z)) for a, b in outline] for z in (base, height)]
            a, b = rings
            for row in rings:
                m.faces.new(row)
            for j in range(len(a)):
                m.faces.new((a[j-1], a[j], b[j], b[j-1]))

    # Closed mitre gates, black balance beams with white tips, paddle posts
    # and the walkway rails. Both pairs point upstream along the lock chamber.
    gate = model("lockTimber", (.049, .064, .052), 298)
    railings = model("lockRails", (.865, .837, .692), 298)
    gearing = model("lockPaddles", (.194, .187, .142), 298)
    for side in (-1, 1):
        start = {m: len(m.verts) for m in (gate, railings, gearing)}
        band(gate, -1.16*side, .246, 2.342, .64, .36)
        band(gearing, -1.16*side, .567, 2.31, .114, .717)
        band(gate, -.403*side, .808, 3.85, .37, .262, .191)
        band(railings, 1.754*side, .808, .51, .37, .262, .191)
        for s in [-.17, -1.998]:
            band(railings, s*side, 1.027, .063, .903, .07, -.30)
        band(railings, -1.096*side, 1.482, 1.89, .081, .081, -.30)
        band(gearing, -.693*side, 1.11, .278, .62, .245, .157)
        band(gate, -.693*side, 1.438, .341, .134, .312, .157)
        for m, first in start.items():
            turn_recent(m, first, -side*.247, 'Z')
            bmesh.ops.translate(m, vec=(2.251*side, 0, 0), verts=list(m.verts)[first:])
    return rush, blades, seeds


canal_fans = canal_models()


def station_models():
    # Local station elevations. One bay faces -Y with its sill at Z=0.
    # Holloway Road's segmental head, raised keystone and glazed tile piers.
    tile = model("tubeFaience", (.247, .048, .029), 307)
    rim = model("tubeMouldings", (.445, .113, .062), 307)
    bars = model("tubeBronze", (.094, .123, .10), 307)
    glass = model("tubeGlass", (.068, .144, .16), 307)
    band(tile, 0, 2.02, 4.45, 4.62, .182, .074)
    band(glass, 0, 1.07, 3.464, 2.14, .07, -.047)
    fanlight(rim, glass, 1.732, 1.24, 2.14, .19, .268, 6)
    for x in [-1.73, -.866, 0, .866, 1.73]:
        band(bars, x, 1.07, .087, 2.14, .10, -.099)
    for z in [.08, 1.36, 2.137]:
        band(bars, 0, z, 3.51, .112, .10, -.104)
    for side in [-1, 1]:
        band(rim, side*1.822, 1.07, .176, 2.16, .23, -.09)
        band(tile, side*2.06, 1.02, .29, 2.27, .248, -.10)
        board(rim, side*2.06, 2.18, .335, .35, .36, at=-.112, bevel=.067)
    rail(rim, [(-.14, 3.189), (.14, 3.189), (.259, 3.86), (-.259, 3.86)], .34, -.153)
    for z, h, d, m in [(-.06, .18, .38, rim), (3.98, .217, .39, tile), (4.22, .26, .47, rim)]:
        board(m, 0, z, 4.45, h, d, at=-.104, bevel=.046)

    # Paired upper lights and panelled pilasters on the Cowcross Street front.
    stone = model("hallStone", (.802, .747, .562), 312)
    frame = model("hallFrame", (.178, .224, .205), 312)
    windows = model("hallGlass", (.057, .143, .161), 312)
    band(stone, 0, 1.75, 3.38, 3.92, .14, .061)
    for s in [-1, 1]:
        x = s*.594
        band(windows, x, 1.38, 1.074, 2.34, .093, -.046)
        for z in [1.05, 1.82]:
            band(frame, x, z, 1.12, .068, .08, -.117)
        band(frame, x, 1.38, .058, 2.35, .079, -.12)
        band(stone, s*1.171, 1.39, .13, 2.42, .23, -.088)
        band(stone, s*1.505, 1.69, .254, 3.39, .24, -.077)
        for z in [.338, 2.959]:
            board(stone, s*1.505, z, .34, .275, .318, at=-.124, bevel=.058)
    band(stone, 0, 1.38, .118, 2.39, .246, -.073)
    board(stone, 0, .16, 2.576, .21, .363, at=-.123, bevel=.04)
    board(stone, 0, 2.657, 2.616, .191, .397, at=-.126, bevel=.04)
    for i in range(-3, 4):
        band(stone, i*.438, 3.195, .169, .28, .286, -.124)
    board(stone, 0, 3.414, 3.38, .224, .504, at=-.168, bevel=.057)

    # Glazed concourse bay with a recessed kick plate, opening lights and cill.
    mullions = model("lobbyMullions", (.078, .108, .118), 316)
    sill = model("lobbySill", (.643, .594, .49), 316)
    panes = model("lobbyGlass", (.096, .223, .249), 316)
    band(panes, 0, 1.735, 2.96, 2.61, .095, -.048)
    band(mullions, 0, .28, 2.98, .53, .18, -.052)
    for x in [-1.45, -.49, .49, 1.45]:
        band(mullions, x, 1.56, .09, 3.08, .175, -.097)
    for z in [1.05, 2.376, 3.05]:
        band(mullions, 0, z, 2.924, .106, .16, -.107)
    board(sill, 0, .5, 2.995, .115, .30, at=-.082, bevel=.022)
    board(sill, 0, 3.152, 2.995, .144, .34, at=-.107, bevel=.024)

    # A curved run of wired glass and raised glazing ribs over the ticket hall.
    roof = model("hallRoofGlass", (.135, .25, .253), 321)
    ribs = model("hallRibs", (.299, .356, .329), 321)
    def arch(radius):
        return [(2*radius*cos(i*tau/16), .19+.924*radius*sin(i*tau/16)) for i in range(9)]
    band(ribs, 0, .1, 3.96, .2, 4)
    rail(roof, arch(1), 3.94)
    for s in [-1, 1]:
        band(ribs, s*1.937, .149, .192, .298, 4)
        band(ribs, s*1.412, .843, .078, .089, 4)
    board(ribs, 0, 1.12, .171, .105, 4)
    for y in [-1.94, 0, 1.94]:
        rail(ribs, arch(1.04)+arch(.954)[::-1], .112, y)

    # Pitched plate glass over the smaller halls. Both profiles join at 4 m.
    panes = model("lanternGlass", (.095, .194, .223), 337)
    zinc = model("lanternZinc", (.318, .373, .36), 337)
    band(zinc, 0, .11, 4.12, .22, 4)
    rail(panes, [(-1.95, .2), (1.95, .2), (0, 1.08)], 3.96)
    board(zinc, 0, 1.07, .2, .14, 4)
    for side in [-1, 1]:
        band(zinc, side*1.9, .23, .14, .22, 4)
        for y in [-1.93, 0, 1.93]:
            rail(zinc, [(0, .98), (side*1.98, .13), (side*1.98, .31), (0, 1.15)], .13, y)

    # Shallow steel awning, folded nose and triangular brackets.
    shade = model("stationShade", (.213, .362, .391), 325)
    edge = model("stationEdge", (.737, .721, .617), 325)
    iron = model("stationBraces", (.095, .138, .155), 325)
    band(shade, 0, 0, 1.496, .09, 1.391, -.751)
    board(edge, 0, 0, 1.5, .185, .121, at=-1.434, bevel=.034)
    band(iron, -.692, -.009, .096, .151, 1.423, -.744)
    rail(iron, [(-.739, -.09), (-.645, -.09), (-.645, -.436), (-.739, -.436)], .118, -.126)
    start = len(iron.verts)
    rail(iron, [(.127, -.445), (.126, -.347), (1.113, -.038), (1.333, -.066)], .082)
    turn_recent(iron, start, -tau/4, 'Z')
    bmesh.ops.translate(iron, vec=(-.692, 0, 0), verts=list(iron.verts)[start:])

    # The mounting is separate from the map's existing network lettering.
    case = model("roundelCase", (.79, .734, .54), 328)
    back = model("roundelMount", (.065, .115, .127), 328)
    rail(case, [(1.091*cos(i*tau/32), 1.091*sin(i*tau/32)) for i in range(32)], .117, -.538)
    annulus(back, 1.087, 1.146, .185, -.432, 32)
    for x in [-.522, .522]:
        band(back, x, -.55, .106, 1.709, .168, -.392)
        band(back, x, 0, .11, .124, .458, -.205)
    mosaic = model("arsenalTiles", (.68, .058, .044), 332)
    grout = model("arsenalGrout", (.357, .067, .053), 332)
    annulus(grout, .99, 1.463, .089, -.514, 36)
    for i in range(36):
        a, b = (i+.022)*tau/36, (i+.978)*tau/36
        rail(mosaic, [(r*cos(t), r*sin(t)) for t, r in
                      [(a, 1), (a, 1.46), (b, 1.46), (b, 1)]], .067, -.623)


station_models()


def courtside_models():
    # A module is 22 m across the gable, 8 m along the ridge. The rolled
    # ridge cap continues over the end walls as on Market Road (Geograph 7318465).
    sheet = model("hallZinc", (.43, .50, .49), 355)
    seams = model("hallSeams", (.245, .317, .31), 355)
    strips = model("hallDaylight", (.196, .374, .365), 355)
    rail(sheet, [(-11, 0), (11, 0), (11, .19), (0, 3.12), (-11, .19)], 8)
    rail(seams, [(-.63, 2.9), (.63, 2.9)] +
         [(.63*cos(tau*i/16), 3.44+.63*sin(tau*i/16)) for i in range(9)], 8)
    rail(sheet, [(.43*cos(tau*i/16), 3.4+.43*sin(tau*i/16)) for i in range(16)], 8)
    for side in [-1, 1]:
        band(seams, side*10.89, .21, .21, .4, 8)
        for y in [-3.94, -2, 0, 2, 3.94]:
            rail(seams, [(side*x, z) for x,z in
                         [(.6, 2.92), (10.96, .14), (10.96, .29), (.6, 3.05)]], .092, y)
        # Leave a narrow zinc glazing bar between the pairs of panes.
        for y in [-1, 1]:
            for start, end in [(3.35, 5.55), (5.73, 7.93)]:
                rail(strips, [(side*x, 3.12-2.93*x/11+h) for x,h in
                              [(start, -.04), (end, -.04), (end, .065), (start, .065)]], 1.68, y)

    # Ribbed two-tone panels with a continuous sill and a recessed band of glass.
    zinc = model("gymPanel", (.63, .655, .57), 371)
    trim = model("gymTrim", (.164, .23, .247), 371)
    glass = model("gymPane", (.088, .206, .216), 371)
    band(zinc, 0, 6.6, 5.5, 5.8, .17, -.033)
    for x in range(-4, 5):
        band(zinc, x*.59, 6.68, .085, 5.5, .153, -.126)
    band(trim, 0, 3.48, 5.5, .82, .22, -.056)
    band(trim, -2.62, 2, .26, 3.96, .28, -.05)
    band(glass, .13, 2.08, 5.23, 1.97, .12, -.05)
    for x in [-2.43, -1.16, .13, 1.41, 2.68]:
        band(zinc, x, 2.08, .106, 1.99, .225, -.066)
    for z in [1.07, 3.1, 9.43]:
        board(trim if z>9 else zinc, 0, z, 5.5, .135, .367, at=-.114, bevel=.022)
    band(trim, 0, 2.55, 5.47, .079, .12, -.132)

    # Lettering uses Blender's built-in font. Export the face once so no web
    # font or texture load is needed when the cell appears.
    panel = model("tennisFascia", (.034, .159, .131), 383)
    letters = model("tennisLettering", (.955, .92, .798), 383)
    board(panel, 0, 0, 14.8, 2.02, .29, at=-.145, bevel=.08)
    for z in [-.94, .94]:
        band(panel, 0, z, 14.84, .113, .38, -.164)
    curve = bpy.data.curves.new("Market Road", 'FONT')
    curve.body = "ISLINGTON TENNIS CENTRE"
    curve.align_x = curve.align_y = 'CENTER'
    curve.resolution_u = 3
    label = bpy.data.objects.new("Lettering", curve)
    bpy.context.collection.objects.link(label)
    evaluated = label.evaluated_get(bpy.context.evaluated_depsgraph_get())
    text = evaluated.to_mesh()
    scale = 13.48 / label.dimensions.x
    letters.from_mesh(text)
    for v in letters.verts:
        v.co = (v.co.x*scale, -.314, v.co.y*scale*1.49)
    evaluated.to_mesh_clear()
    bpy.data.objects.remove(label, do_unlink=True)
    bpy.data.curves.remove(curve)

    # Highbury's shuttered counter, narrow tongue-and-groove apron and sill.
    joinery = model("hutJoinery", (.042, .157, .106), 393)
    frame = model("hutFrame", (.806, .736, .55), 393)
    panes = model("hutGlass", (.117, .286, .26), 393)
    band(joinery, 0, 1.43, 3, 2.86, .124)
    for i in range(-7, 8):
        band(joinery, i*.195, .55, .152, .93, .08, -.092)
    band(panes, 0, 1.73, 2.31, 1.43, .106, -.099)
    for x in [-1.15, -.38, .38, 1.15]:
        band(frame, x, 1.74, .078, 1.48, .201, -.111)
    for x in [-1.35, 1.35]:
        for i in range(8):
            band(joinery, x, 1.1+i*.168, .256, .145, .18, -.134)
    for z in [1.012, 2.11, 2.438]:
        band(frame, 0, z, 2.39, .082, .13, -.171)
    board(frame, 0, .994, 2.65, .108, .55, at=-.25, bevel=.028)
    for x in [-.96, .96]:
        band(joinery, x, .808, .086, .31, .335, -.239)

    # Softened leading edge, narrow cream stripes and projecting side stays.
    canvas = model("parkCanvas", (.038, .219, .149), 397)
    piping = model("parkPiping", (.891, .838, .646), 397)
    for i in range(-4, 5):
        fabric = piping if i%2 else canvas
        start = len(fabric.verts)
        rail(fabric, [(0, .14), (1.1, -.226), (1.13, -.29), (1.13, -.5),
                      (1.025, -.5), (1.025, -.317), (0, .035)], .334)
        turn_recent(fabric, start, -tau/4, 'Z')
        bmesh.ops.translate(fabric, vec=(i/3, 0, 0), verts=list(fabric.verts)[start:])
    for side in [-1, 1]:
        band(canvas, 1.448*side, -.328, .092, .076, 1.085, -.53)
    # Bind both colours to the counter datum for a single instanced draw.
    for fabric in [canvas, piping]:
        bmesh.ops.translate(fabric, vec=(0, 0, 2.7), verts=list(fabric.verts))

    # Keep the centre of the gate open between the two side panels.
    screen = model("gateScreen", (.029, .128, .088), 73)
    railcap = model("gateCoping", (.815, .728, .476), 73)
    for side in [-1, 1]:
        # Recess the centre of the painted panel behind a bevelled stile.
        loft(screen, [[(side*1.128 + u, y, .76 + v)
                       for u, v in [(-w, -h), (w, -h), (w, h), (-w, h)]]
                      for w, h, y in [(.29, .725, .069), (.29, .725, -.069),
                                      (.205, .625, -.069), (.166, .574, -.033)]])
        board(railcap, side*1.128, 1.49, .609, .073, .175, bevel=0)
        # Echo the wire diamonds with a brass line in each painted recess.
        outer, inner = [[railcap.verts.new((side*1.128+x, -.037, .76+z))
                         for x, z in [(0, -h), (w, 0), (0, h), (-w, 0)]]
                        for w, h in [(.115, .508), (.087, .375)]]
        for j in range(4):
            railcap.faces.new((outer[j-1], outer[j], inner[j], inner[j-1]))
        # Run the outside stiles into the wider section of the eave.
        band(screen, side*1.395, 1.12, .075, 2.24, .108)
    # Fold the roof down to a brass drip edge. Keep the projection within
    # the original eaves so the same canopy clears the court windscreen.
    courses(screen, [(2.16, -1.388, 1.388, -.243, .09),
                     (2.245, -1.438, 1.438, -.342, .09),
                     (2.38, -1.21, 1.21, -.122, .056)])
    courses(railcap, [(2.203, -1.411, 1.411, -.297, .082),
                      (2.242, -1.45, 1.45, -.373, .082),
                      (2.261, -1.45, 1.45, -.373, .082)])


courtside_models()


def show_court_models():
    # Section in the local X/Z elevation. Keep the gaps between braces open
    # so the parked roof packs still read as a light structure from below.
    def brace(mesh, a, b, width, depth, at=0):
        edge = Vector(b) - Vector(a)
        u, v = edge.orthogonal().normalized() * (width/2)
        rail(mesh, [(x+s*u, z+s*v) for (x, z), s in
                    [(a, -1), (b, -1), (b, 1), (a, 1)]], depth, at)

    # Wimbledon. The origin is on top of the two existing running rails.
    # Compress the span for No. 1 Court, retaining the height of the truss.
    chords = model("roofChords", (.88, .87, .78), 430)
    web = model("roofWeb", (.57, .64, .6), 430)
    carriage = model("roofCarriage", (.11, .18, .15), 430)
    fabric = model("roofPleat", (.69, .72, .65), 430)
    half = 22.3

    def level(i, upper):
        t = i/12 - 1
        return half*t, 1.35+.98*(1-t*t) if upper else .31+.33*(1-t*t)

    for upper in (False, True):
        edge = [level(i, upper) for i in range(0, 25, 2)]
        rail(chords, [(x, z+.103) for x, z in edge] +
             [(x, z-.103) for x, z in reversed(edge)], .29)
    for i in range(24):
        brace(web, level(i, i % 2), level(i+1, (i+1) % 2), .122, .124)
    for side in (-1, 1):
        x = side*half
        band(chords, x, .84, .24, 1.22, .31)
        board(carriage, x, .232, .86, .464, .595, bevel=.11)
        band(web, x, .51, .65, .118, .48)
        # Outboard hinge and its inset boss.
        for mesh, radius, length in [(carriage, .216, .56), (chords, .128, .61)]:
            rail(mesh, [(x+radius*cos(i*tau/10), 1.23+radius*sin(i*tau/10))
                        for i in range(10)], length)

    # One concertina valley between adjacent lower chords. Sweep its folded
    # section along the same camber, clear of the carriages at both ends.
    section = [(-.36, 0), (-.07, -.57), (.07, -.57), (.36, 0),
               (.36, -.14), (.1, -.64), (-.1, -.64), (-.36, -.14)]
    previous = None
    for i in range(0, 25, 2):
        x, z = level(i, False)
        row = [fabric.verts.new((x*.976, dy, z+dz)) for dy, dz in section]
        if previous:
            for j in range(len(row)):
                fabric.faces.new((previous[j-1], previous[j], row[j], row[j-1]))
        if i in (0, 24):
            fabric.faces.new(row)
        previous = row

    # Fixed side roof, from the outside of the runner to the eaves. A low
    # tapered web follows the flat membrane beneath the rising flange.
    rib = model("roofRib", (.64, .69, .64), 466)
    flange = model("roofFlange", (.92, .92, .86), 466)
    rail(rib, [(0, 0), (14.39, 0), (14.39, .23), (11.89, .62), (0, .118)], .102)
    rail(flange, [(0, .108), (11.89, .61), (14.39, .22),
                  (14.39, .355), (11.89, .745), (0, .243)], .238)
    band(rib, 11.89, .297, .235, .594, .246)

    # Queen's. One four-metre bay of demountable staging, with a separate
    # guard for the higher end decks. The enamel matches the courtside pads.
    steel = model("standTrestle", (.09, .15, .13), 456)
    stays = model("standStays", (.25, .31, .29), 456)
    guard = model("standGuard", (.41, .48, .45), 462)
    panel = model("standEnamel", (.017, .05, .17), 462)
    pinstripe = model("standStripe", (.85, .73, .51), 462)
    for side in (-1, 1):
        x = 1.88*side
        band(steel, x, 2.09, .135, 4.18, .15)
        band(stays, 1.85*side, .072, .29, .144, .355)
        brace(stays, (x, .28), (-x, 3.95), .101, .072, side*.045)
        for z in (.3, 3.94):
            band(steel, x, z, .207, .22, .241)
        band(guard, x, .535, .087, 1.07, .125)
    band(steel, 0, 4.076, 4, .208, .191)
    band(guard, 0, .816, 4, .059, .08)
    board(guard, 0, 1.092, 4, .094, .132, bevel=.026)
    board(panel, 0, .302, 3.654, .604, .077, bevel=.034)
    band(pinstripe, 0, .502, 3.655, .056, .095)
    band(panel, 0, .073, 4, .146, .142)


show_court_models()


def road_models():
    # Vehicle noses point along -Y (+Z on the map). Keep the axles, tyres,
    # lamps and route-specific lettering in the moving street scene.
    def side(mesh, profile, width, x=0):
        start = len(mesh.verts)
        rail(mesh, profile, width, x)
        turn_recent(mesh, start, -tau/4, "Z")

    def arch(mesh, x, axle, h, radius):
        # Back the entire wheel well, including the gap above the tyre.
        side(mesh, [(axle+radius*cos(tau*i/16), h+radius*sin(tau*i/16))
                    for i in range(9)], .052, x)

    red = model("busEnamel", (.56, .09, .055), 485)
    cream = model("busIvory", (.86, .8, .62), 485)
    frame = model("busFrame", (.035, .056, .05), 485)
    panes = model("busPanes", (.051, .12, .145), 485)
    vents = model("busVents", (.29, .36, .32), 485)

    # Cut the corners of the glass into the rubber surround. On the ends
    # leave a narrow centre mullion in the backing between the two panes.
    def pane(x, y, z, width, height, end=False):
        w, h = width/2, height/2
        r = min(.073, w*.42)
        dx, dy = (-1 if y > 0 else 1, 0) if end else (0, 1 if x > 0 else -1)
        right = [(w-r, -h), (w, -h+r), (w, h-r), (w-r, h)]
        left = [(-w+r, h), (-w, h-r), (-w, -h+r), (-w+r, -h)]
        if end:
            if x*dx > 0:
                left = [(-w, h), (-w, -h)]
            else:
                right = [(w, -h), (w, h)]
        panes.faces.new([panes.verts.new((x+dx*u, y+dy*u, z+v)) for u, v in right+left])

    # Rounded corners in plan, narrowing around the eaves. The roof and
    # body meet on a single edge instead of two overlapping rounded boxes.
    def deck(mesh, levels):
        previous = None
        for h, w, length in levels:
            ring = [mesh.verts.new((sx*(w-dx), sy*(length-dy), h))
                    for sx, sy in [(1, 1), (-1, 1), (-1, -1), (1, -1)]
                    for dx, dy in ([(0, .12), (.034, .034), (.12, 0)] if sx == sy
                                   else [(.12, 0), (.034, .034), (0, .12)])]
            if previous:
                for i in range(len(ring)):
                    mesh.faces.new((previous[i-1], previous[i], ring[i], ring[i-1]))
            elif mesh is red:
                mesh.faces.new(ring)
            previous = ring
        if mesh is cream:
            mesh.faces.new(ring)

    deck(red, [(.28, .705, 2.34), (.37, .74, 2.4), (2.35, .74, 2.4), (2.405, .728, 2.38)])
    deck(cream, [(2.405, .728, 2.38), (2.465, .685, 2.34), (2.49, .6, 2.27)])
    # Pitch the rain channels and recess the roof lights inside splayed
    # rims. Leave out the hidden faces where the three layers meet.
    for x in (-.54, .54):
        rail(cream, [(x-.036, 2.489), (x+.036, 2.489), (x, 2.53)], 4.29)
    for y in (-1.29, .44):
        rings = [[(x*w, y+dy*d, z) for x, dy in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
                 for w, d, z in [(.447, .345, 2.49), (.402, .30, 2.55),
                                 (.311, .213, 2.55), (.293, .195, 2.516)]]
        for mesh, outer, inner in zip((vents, cream, vents), rings, rings[1:]):
            a, b = [[mesh.verts.new(p) for p in ring] for ring in (outer, inner)]
            for i in range(4):
                mesh.faces.new((a[i-1], a[i], b[i], b[i-1]))
        panes.faces.new([panes.verts.new(p) for p in rings[-1]])
    band(vents, 0, 2.503, .93, .046, .64, 1.63)
    for i in range(5):
        y = 1.4+i*.114
        side(cream, [(-y-.047, 2.525), (-y+.047, 2.525), (-y+.047, 2.55)], .86)

    for s in (-1, 1):
        band(cream, s*.748, 1.443, .028, .048, 4.51)
        for z in (-1.48, 1.46):
            arch(frame, s*.749, z, .3, .339)
        # Dark rubber reveals behind the glass. The nearside doors sit
        # ahead of the front axle and between the wheels, below the waist.
        for height in (1.94, .974):
            band(frame, s*.743, height, .034, .663, 4.43)
            bays = [(-1.68, .97), (-.566, 1.016), (.566, 1.016), (1.68, .97)]
            if s == -1 and height < 1:
                bays = [(-1.68, .97), (-.575, 1.0), (1.341, .71)]
                for z, width in [(.474, .904), (2.048, .482)]:
                    band(frame, -.75, .821, .046, 1.044, width, -z)
                    for half in (-1, 1):
                        pane(-.784, -z+half*width/4, .868, width/2-.065, .822)
                        band(cream, -.786, .787, .026, .35, .026, -z+half*.078)
                    band(cream, -.779, .347, .045, .045, width, -z)
            for z, width in bays:
                pane(s*.772, -z, height, width, .566)
            if height > 1:
                band(frame, s*.777, 2.099, .019, .028, 4.375)
        # End windows, destination blind and bumper.
        for height in (.965, 1.94):
            band(frame, 0, height, 1.27, .626, .035, s*2.402)
            if s == 1 and height < 1:
                for h in (.805, .964, 1.123):
                    side(red, [(-2.411, h-.034), (-2.445, h-.034),
                               (-2.427, h+.042), (-2.411, h+.042)], 1.185)
            else:
                for half in (-1, 1):
                    pane(half*.303, s*2.432, height, .574, .554, end=True)
        # Paired swept wipers at the bottom of the front windscreen.
        rail(frame, [(s*.086, .7), (s*.15, .7), (s*.476, .905), (s*.44, .922)], .023, -2.443)
        band(frame, 0, 1.439, 1.206, .282, .044, s*2.408)
        band(frame, 0, .41, 1.32, .1, .06, s*2.425)
        band(cream, 0, .546, .34, .081, .03, s*2.411)

    body = model("vanIvory", (.86, .78, .59), 490)
    bonnet = model("vanGreen", (.08, .2, .14), 490)
    trim = model("vanTrim", (.033, .061, .047), 490)
    glass = model("vanGlass", (.175, .34, .36), 490)
    stripe = model("vanStripe", (.063, .13, .08), 490)
    gold = model("vanLemon", (.8, .82, .45), 490)
    lamps = model("vanLamps", (.86, .8, .42), 490)
    tail = model("vanRuby", (.38, .064, .036), 490)

    # Panel body, pressed roof ribs and the short sloping bonnet.
    side(body, [(-2.5, .49), (-2.39, .33), (.88, .33), (.88, 1.6),
                (2.8, 1.6), (2.145, 2.495), (-2.5, 2.495)], 2.7)
    side(bonnet, [(.88, .33), (3.01, .33), (3.15, .54), (3.15, 1.36),
                  (3.065, 1.49), (2.8, 1.6), (.88, 1.6)], 2.7)
    board(body, 0, 2.56, 2.705, .24, 4.655, at=.18, bevel=.15)
    for x in (-1.01, -.8, .8, 1.01):
        board(body, x, 2.692, .076, .08, 4.14, at=.18, bevel=.029)
    # Raked windscreen. Keep the green bonnet clear of the glazing.
    side(trim, [(2.807, 1.624), (2.155, 2.517), (2.119, 2.491), (2.771, 1.6)], 2.43)
    side(glass, [(2.778, 1.71), (2.224, 2.466), (2.185, 2.441), (2.739, 1.686)], 2.29)
    band(trim, 0, .681, 2.8, .224, .18, -3.211)
    band(trim, 0, .671, 2.8, .216, .174, 2.531)
    band(trim, 0, 1.088, 1.14, .422, .058, -3.16)
    for h in (1, 1.153):
        band(bonnet, 0, h, 1.085, .052, .04, -3.2)
    band(trim, 0, 1.629, .038, 1.745, .039, 2.508)
    for s in (-1, 1):
        for z in (-1.6, 2):
            arch(trim, s*1.36, z, .6, .649)
        band(trim, s*1.354, .45, .08, .133, 2.29, -.2)
        band(stripe, s*1.358, 1.725, .037, .85, 3.116, .797)
        band(gold, s*1.377, 1.255, .024, .049, 3.116, .797)
        side(trim, [(.972, 1.653), (2.648, 1.653), (2.073, 2.443), (.972, 2.443)], .04, s*1.351)
        side(glass, [(1.046, 1.73), (2.504, 1.73), (2.036, 2.372), (1.046, 2.372)], .029, s*1.378)
        band(trim, s*1.377, 1.466, .065, .071, .242, -1.171)
        band(trim, s*1.41, 1.876, .11, .344, .172, -2.305)
        band(lamps, s*.935, 1.133, .436, .31, .085, -3.18)
        band(tail, s*1.145, 1.112, .167, .566, .08, 2.51)
        band(trim, s*.6, 1.932, .984, .715, .046, 2.51)
        band(glass, s*.6, 1.937, .864, .585, .029, 2.544)
        band(trim, s*.153, 1.332, .19, .075, .061, 2.517)

    # A small open racquet with a forked throat, picked out in lemon on
    # both flanks and in green on the roof for the overhead camera.
    def racquet(mesh, centre, scale, rotation):
        start = len(mesh.verts)
        annulus(mesh, .278, .353, .032, 0, count=16)
        for v in list(mesh.verts)[start:]:
            v.co.z *= 1.245
        for s in (-1, 1):
            rail(mesh, [(0, -.618), (s*.199, -.35), (s*.123, -.36), (0, -.53)], .03, -.012)
        band(mesh, 0, -.784, .08, .433, .04, -.016)
        for v in list(mesh.verts)[start:]:
            v.co = rotation @ (v.co*scale) + Vector(centre)

    for s in (-1, 1):
        racquet(gold, (s*1.388, .655, 1.787), .795,
                Matrix.Rotation(s*tau/4, 3, "Z") @ Matrix.Rotation(1.052, 3, "Y"))
    racquet(stripe, (.106, -.128, 2.688), 1.286,
            Matrix.Rotation(.336, 3, "Z") @ Matrix.Rotation(tau/4, 3, "X"))


road_models()


def shop_models():
    # Both shops share an eight-metre glazed front. The joinery stands
    # proud of the source wall, with the doors set back between two bays.
    frame = model("shopJoinery", (.023, .106, .082), 498)
    stone = model("shopStone", (.838, .737, .529), 498)
    panes = model("shopGlass", (.085, .205, .225), 498)
    brass = model("shopBrass", (.819, .485, .137), 498)
    band(frame, 0, 1.49, 8, 2.98, .14, -.062)
    band(panes, 0, 1.23, 1.44, 2.24, .062, -.15)
    band(frame, 0, 1.22, .068, 2.32, .11, -.17)
    board(stone, 0, .048, 1.72, .096, .55, at=-.24)
    for side in [-1, 1]:
        x = 2.34*side
        band(brass, .117*side, 1.08, .043, .57, .05, -.246)
        band(panes, x, 1.394, 2.85, 1.92, .127, -.224)
        for post in [.81, 3.86]:
            band(stone, post*side, 1.225, .208, 2.45, .42, -.19)
            for z in [.18, 2.37]:
                board(frame, post*side, z, .29, .186, .49, at=-.227, bevel=.034)
        board(stone, x, .419, 2.87, .12, .47, at=-.206, bevel=.027)
        band(frame, x, 1.961, 2.9, .081, .117, -.321)
        for u in [-.478, .478]:
            band(frame, x+u, 1.415, .076, 1.93, .129, -.31)
        # Three small racquet hoops with handles in each display.
        for j in [-1, 0, 1]:
            cx = x+.941*j
            for i in range(10):
                a, b = tau*i/10, tau*(i+1)/10
                rail(brass if j else stone,
                     [(cx+rx*cos(t), 1.39+rz*sin(t)) for rx, rz, t in [
                         (.278, .366, a), (.278, .366, b),
                         (.211, .292, b), (.211, .292, a)]], .035, -.322)
            band(brass if j else stone, cx, .899, .081, .388, .044, -.32)
    # Sloped fascia catches the map light. Use the same pitch on the lettering.
    def slope(mesh, outline, span, x=0):
        start = len(mesh.verts)
        rail(mesh, outline, span)
        turn_recent(mesh, start, -tau/4, 'Z')
        bmesh.ops.translate(mesh, vec=(x, 0, 0), verts=list(mesh.verts)[start:])

    slope(frame, [(0, 2.4), (0, 3.18), (.24, 3.18), (1, 2.42), (1, 2.31), (.36, 2.31)], 8.04)
    band(brass, 0, 2.354, 8.06, .064, .115, -.969)
    board(stone, 0, 3.18, 8.12, .096, .346, at=-.1, bevel=.031)
    for name, title, offset in [('wigmoreName', 'WIGMORE SPORTS', 508),
                                ('yorkName', 'ALL THINGS TENNIS', 518)]:
        letters = model(name, (.989, .932, .781), offset)
        curve = bpy.data.curves.new(name, 'FONT')
        curve.body = title
        curve.align_x = curve.align_y = 'CENTER'
        curve.resolution_u = 2
        label = bpy.data.objects.new(name, curve)
        bpy.context.collection.objects.link(label)
        obj = label.evaluated_get(bpy.context.evaluated_depsgraph_get())
        letters.from_mesh(obj.to_mesh())
        scale = 7.18/label.dimensions.x
        for v in letters.verts:
            rise = v.co.y*scale*1.06
            v.co = (v.co.x*scale, -.68+rise, 2.776+rise)
        obj.to_mesh_clear()
        bpy.data.objects.remove(label, do_unlink=True)
        bpy.data.curves.remove(curve)

    # Repeating veranda on the court side of the York Bridge pavilion.
    posts = model("yorkFrame", (.048, .151, .117), 529)
    shade = model("yorkShade", (.816, .774, .612), 529)
    glass = model("yorkGlass", (.074, .206, .224), 529)
    band(posts, 0, 1.45, 5.97, 2.9, .091, -.036)
    band(glass, 0, 1.47, 5.62, 1.97, .049, -.095)
    for i in range(-2, 3):
        band(shade, i*1.408, 1.448, .085, 2.04, .102, -.118)
    for side in [-1, 1]:
        band(posts, 2.862*side, 1.16, .147, 2.32, .167, -1.07)
    board(shade, 0, .443, 5.82, .105, .319, at=-.11)
    for i in range(-4, 5):
        slope(posts if i%2==0 else shade, [(.02, 2.84), (1.32, 2.32),
              (1.32, 2.12), (1.22, 2.12), (1.22, 2.251), (.02, 2.732)], .66, i*.66)
    band(shade, 0, 2.12, 5.94, .058, .11, -1.267)


shop_models()


def club_details():
    # A low, three-bay roof lantern within the existing 1.65 x 2.65 m curb.
    curb = model("lanternCurb", (.22, .28, .25), 540)
    glass = model("lanternPanes", (.077, .197, .194), 540)
    cap = model("lanternBars", (.56, .62, .53), 540)
    rail(curb, [(-.825, 0), (.825, 0), (.825, .135), (.76, .197),
                (-.76, .197), (-.825, .135)], 2.65)
    rail(glass, [(-.743, .19), (.743, .19), (.743, .239),
                 (0, .534), (-.743, .239)], 2.54)
    for y in (-1.255, -.42, .42, 1.255):
        rail(cap, [(-.775, .202), (0, .501), (.775, .202), (.775, .258),
                   (0, .567), (-.775, .258)], .065, y)
    board(cap, 0, .555, .119, .075, 2.59, bevel=.024)

    # The court clock reuses the enamel face. Rake the cabinet 2 in 5 to
    # keep the dial legible from the stands. Front is local -Y, back at 0.
    case = model("courtClockCase", (.018, .11, .067), 544)
    vents = model("courtClockVents", (.055, .18, .12), 544)
    trim = model("courtClockTrim", (.57, .41, .21), 544)
    rail(case, [(0, .12), (.663, .12), (.145, 1.415), (0, 1.415)], 3.02)
    turn_recent(case, 0, -tau/4, 'Z')
    band(case, 0, .06, 3.1, .12, .69, -.345)
    board(vents, 0, 1.425, 3.08, .06, .191, at=-.096, bevel=.025)
    band(trim, 0, .13, 3.04, .032, .038, -.662)
    for side in (-1, 1):
        for i in range(5):
            z = .36+i*.204
            front = .405+.4*(.765-z)
            start = len(vents.verts)
            rail(vents, [(front, z-.047), (front+.092, z-.047),
                         (front+.038, z+.047), (front-.04, z+.047)], .61)
            turn_recent(vents, start, -tau/4, 'Z')
            bmesh.ops.translate(vents, vec=(side*1.09, 0, 0), verts=list(vents.verts)[start:])
        band(trim, side*1.09, 1.24, .61, .04, .059, -.234)


club_details()


def rail_models():
    # Reuse one coach three times at 12.8 m centres. Only the two outside
    # coaches get a cab at -Y and bellows bridging the gap at +Y.
    ivory = model("coachIvory", (.8, .73, .62), 551)
    orange = model("coachOrange", (.62, .15, .04), 551)
    roof = model("coachRoof", (.19, .23, .22), 551)
    iron = model("coachIron", (.029, .048, .045), 551)
    light = model("coachAluminium", (.49, .55, .52), 551)
    windows = model("coachPanes", (.052, .11, .13), 551)

    # Fold the waist in below the doors and roll the shoulders into the roof.
    rail(orange, [(-1.12, .64), (1.12, .64), (1.28, .98), (1.28, 1.24),
                  (-1.28, 1.24), (-1.28, .98)], 11.32)
    rail(ivory, [(-1.28, 1.24), (1.28, 1.24), (1.28, 2.9), (1.245, 3.04),
                 (-1.245, 3.04), (-1.28, 2.9)], 11.32)
    rail(roof, [(-1.25, 3.04), (1.25, 3.04), (1.18, 3.18), (.96, 3.29),
                (.65, 3.32), (-.65, 3.32), (-.96, 3.29), (-1.18, 3.18)], 11.34)
    band(iron, 0, .49, 1.79, .49, 4.8)

    # Flush faces against the side panels. The winding follows the outward normal.
    def panel(mesh, side, depth, y, z, w, h, corner=0):
        a, b, c = w/2, h/2, corner
        outline = [(-a, -b), (a, -b), (a, b), (-a, b)] if not c else [
            (-a+c, -b), (a-c, -b), (a, -b+c), (a, b-c),
            (a-c, b), (-a+c, b), (-a, b-c), (-a, -b+c)]
        mesh.faces.new([mesh.verts.new((side*depth, y+side*u, z+v)) for u, v in outline])

    for s in (-1, 1):
        panel(orange, s, 1.285, 0, 2.937, 11.32, .082)
        panel(iron, s, 1.29, 0, 2.194, 11.32, 1.23)
        for y in (-4.69, -1.14, 1.14, 4.69):
            panel(windows, s, 1.313, y, 2.2, 1.54 if abs(y)>3 else 2.05, .974, .115)
        for y in (-3.055, 3.055):
            panel(orange, s, 1.316, y, 1.978, 1.407, 1.94)
            panel(iron, s, 1.335, y, 1.949, .056, 1.88)
            panel(light, s, 1.334, y, 1.036, 1.48, .094)
            for half in (-.345, .345):
                panel(windows, s, 1.34, y+half, 2.195, .446, 1.06)
        # Two axles on each bogie. The tread meets the rail head at Z=0.
        band(iron, 0, .499, 2.06, .443, 2.24, s*3.82)
        for axle in (-.702, .702):
            bmesh.ops.create_cone(iron, cap_ends=True, cap_tris=False, segments=8,
                                  radius1=.399, radius2=.399, depth=1.8,
                                  matrix=Matrix.Translation((0, s*3.82+axle, .399))
                                  @ Matrix.Rotation(tau/4, 4, 'Y'))
        # Rain channels, pressed access lids and a louvred air intake.
        band(light, s*.866, 3.294, .088, .059, 10.93)
        board(light, 0, 3.377, 1.396, .136, 2.48, at=s*2.84, bevel=.064)
        for i in range(6):
            y = s*(2.92+i*.196)
            face_up(roof, [(-.552, y-.067), (.552, y-.067), (.552, y+.067), (-.552, y+.067)], 3.455)
        y = s*1.879
        face_up(roof, [(-.58, y-.083), (.58, y-.083), (.58, y+.083), (-.58, y+.083)], 3.455)

    shell = model("railCab", (.84, .49, .12), 551)
    mask = model("railMask", (.024, .047, .049), 551)
    glass = model("railScreen", (.07, .155, .178), 551)
    lamps = model("railLamps", (.94, .83, .58), 551)
    for mesh, section, width in [
        (shell, [(5.635, .67), (5.806, .67), (5.88, .982), (5.88, 1.61),
                 (5.685, 3.039), (5.635, 3.039)], 2.484),
        (mask, [(5.67, 1.63), (5.896, 1.63), (5.71, 3.047), (5.67, 3.047)], 2.353),
    ]:
        rail(mesh, section, width)
        turn_recent(mesh, 0, -tau/4, 'Z')
    for s in (-1, 1):
        # A split windscreen, inset behind the brow.
        glass.faces.new([glass.verts.new((s*.524+x, -5.889+.132*(z-1.841), z))
                         for x, z in [(-.458, 1.841), (.458, 1.841), (.405, 2.71), (-.405, 2.71)]])
        band(mask, s*.874, 1.329, .527, .336, .021, -5.878)
        band(lamps, s*.874, 1.329, .329, .184, .02, -5.89)
    band(shell, 0, 2.892, 1.035, .088, .031, -5.75)
    band(mask, 0, .82, .738, .378, .146, -5.827)
    # The two folded diaphragms share the cab's origin. Their end plates
    # just enter the adjoining bulkheads.
    board(mask, 0, 1.931, 1.964, 2.272, 1.54, at=6.4, bevel=.291)
    for i in range(-2, 3):
        board(mask, 0, 1.931, 2.124, 2.456, .113, at=6.4+i*.285, bevel=.291)

    # Lineside relay cupboard. Fold the rain hood over the vented doors.
    metal = model("relayCase", (.24, .32, .26), 556)
    dark = model("relayFrame", (.073, .102, .085), 556)
    plate = model("relayPlate", (.89, .64, .18), 556)
    band(dark, 0, .907, 1.54, 1.814, .717)
    board(metal, 0, 1.797, 1.629, .133, .855, bevel=.051)
    for s in (-1, 1):
        band(metal, s*.371, .946, .708, 1.481, .724, -.021)
        band(dark, s*.089, .965, .049, .217, .069, -.402)
        for i in range(3):
            band(dark, s*.371, 1.568-i*.079, .454, .038, .06, -.38)
    band(plate, -.371, 1.149, .227, .159, .019, -.389)


rail_models()


def rally_models():
    """Fitted to the miniature skeleton. The shoe and frame pivot at ankle and fist."""
    polo = model("rallyPolo", (.125, .28, .21), 243)
    whites = model("rallyWhites", (.89, .83, .66), 243)
    fixed = model("rallyMapShorts", (.89, .83, .66), 243)
    yoke = model("rallyYoke", (.89, .83, .66), 243.5)
    shorts = model("rallyShorts", (.89, .83, .66), 243.5)
    bpy.data.objects["rallyShorts"].location.z = .4
    shoe = model("rallyShoe", (.92, .87, .72), 244)
    sole = model("rallySole", (.09, .18, .15), 244)
    upper = model("rallyUpper", (.92, .87, .72), 244.32)
    tread = model("rallyTread", (.09, .18, .15), 244.32)
    sock = model("rallySock", (.92, .87, .72), 244.32)
    stripe = model("rallyStripe", (.09, .18, .15), 244.32)
    frame = model("rallyFrame", (.69, .77, .32), 245)
    handle = model("rallyGrip", (.04, .12, .1), 245)
    hand = model("rallyHand", (.63, .31, .17), 245)
    free = model("rallyFreeHand", (.63, .31, .17), 244.77)
    # Display the hand gripping the racket in Blender. Export in its wrist frame.
    bpy.data.objects["rallyHand"].rotation_euler.y = tau/4
    bpy.data.objects["rallyHand"].scale *= 1/.82
    strings = model("rallyStrings", (.93, .87, .68), 245)
    face = model("rallyFace", (.63, .31, .17), 246)
    features = model("rallyFeatures", (.19, .09, .055), 246)
    eyes = model("rallyEyes", (.68, .48, .33), 246)
    iris = model("rallyIris", (.07, .035, .02), 246)
    hair = model("rallyHair", (.1, .06, .035), 246)
    crown = model("rallyCrown", (.94, .87, .65), 246)
    visor = model("rallyVisor", (.94, .87, .65), 246)
    peak = model("rallyPeak", (.94, .87, .65), 246)
    crop = model("rallyCrop", (.07, .045, .028), 246.35)

    def oval(mesh, rows, sides=10):
        loft(mesh, [[(w*cos(a), d*sin(a)-forward, z) for a in (tau*i/sides for i in range(sides))]
                    for z, w, d, forward in rows])

    # Keep the shared shoulder and hip anchors. Ease the fabric over the
    # ribs and slope it into the sleeve instead of ending on a flat shelf.
    oval(polo, [(.473, .163, .112, 0), (.535, .149, .102, 0),
                (.592, .155, .108, .002), (.728, .196, .129, .008),
                (.786, .211, .131, .01), (.824, .199, .115, .009),
                (.855, .154, .098, .006), (.889, .082, .068, .005)], 12)
    # The waistband and twin stripes follow the twelve facets of the polo.
    oval(whites, [(.476, .169, .117, 0), (.496, .165, .114, 0)], 12)
    oval(whites, [(.747, .204, .133, .009), (.752, .205, .133, .009)], 12)
    oval(whites, [(.759, .207, .134, .009), (.77, .21, .134, .01)], 12)

    # Cut the collar back at the shoulders. Fold each point down over
    # the chest and leave the placket clear between the two lapels.
    collar = [
        [(.011, -.111, .865), (.059, -.144, .808), (.057, -.132, .811), (.011, -.097, .864)],
        [(.039, -.068, .897), (.095, -.103, .853), (.089, -.078, .854), (.028, -.041, .895)],
        [(.067, -.042, .91), (.106, -.064, .872), (.097, -.046, .868), (.042, -.025, .902)],
        [(.079, -.006, .911), (.112, -.006, .88), (.103, -.006, .875), (.049, 0, .903)],
        [(.069, .032, .911), (.098, .04, .88), (.091, .031, .875), (.042, .025, .903)],
        [(.039, .055, .911), (.056, .071, .88), (.051, .058, .875), (.024, .042, .903)],
        [(0, .062, .911), (0, .082, .88), (0, .067, .875), (0, .049, .903)],
    ]
    loft(whites, collar + [[(-x, y, z) for x, y, z in row] for row in collar[-2::-1]])
    for s in (-1, 1):
        # The map keeps these fixed trouser legs in its whites batch.
        loft(fixed, [[(s*x, y, z) for x, y in ((seam, -.096), (.114, -.108), (w-.018, -.082),
                                             (w, 0), (w-.018, .082), (.114, .108), (seam, .096))]
                     for z, w, seam in ((.326, .187, .019), (.395, .182, 0), (.486, .164, 0))])

    # The match waist overlaps separate, hip-centred legs. The small roll
    # at each hem travels with the thigh through the split step and lunge.
    oval(yoke, [(.359, .102, .062, .001), (.39, .169, .097, .001),
                (.436, .178, .105, 0), (.486, .164, .102, 0)], 12)
    oval(shorts, [(-.102, .074, .076, .001), (-.096, .075, .077, .001),
                  (-.069, .071, .074, .001), (-.015, .071, .076, 0),
                  (.028, .062, .067, 0)], 10)

    # The neck is the pivot. Shape the jaw, cheekbones and brow in
    # profile, leaving a little room under the brim to look up on serve.
    oval(face, [(.929, .026, .032, .045), (.941, .052, .054, .031),
                (.959, .069, .077, .013), (.979, .074, .084, .01),
                (1.005, .087, .092, .005), (1.021, .088, .088, .003),
                (1.037, .089, .091, .002), (1.049, .09, .094, .002),
                (1.086, .089, .088, -.003), (1.117, .066, .068, -.007)], 16)
    oval(face, [(.987, .006, .005, .093), (.992, .014, .01, .096),
                (.998, .011, .014, .097), (1.008, .008, .011, .095),
                (1.035, .006, .006, .09)], 8)
    for s in (-1, 1):
        loft(face, [[(s*(.085+w*cos(a)), .006+d*sin(a), z) for a in (tau*j/6 for j in range(6))]
                    for z, w, d in ((.984, .006, .006), (1.01, .014, .015), (1.029, .009, .009))])
        # Set the eye into the curve of the cheek, with a shaded upper lid
        # and the iris tucked just underneath the crease.
        for mesh, profile in (
            (eyes, ((.018, .091, .001), (.026, .09, .004), (.035, .087, .005),
                    (.044, .083, .004), (.053, .076, .001))),
            (iris, ((.028, .091, .003), (.031, .091, .005), (.037, .089, .005), (.04, .087, .003)))):
            loft(mesh, [[(s*x, -d+back, 1.021+up*h) for back, up in
                         ((0, 1), (-.001, -1), (.004, -1), (.004, 1))] for x, d, h in profile])
        # A small reflection from the same side of both eyes.
        x = s*.034-.002
        rail(eyes, [(x-.0015, 1.022), (x+.0015, 1.021), (x, 1.024)], .005, -.091-s*.001)
        for arc in (((.016, .093, 1.037), (.027, .092, 1.039), (.042, .085, 1.041), (.059, .072, 1.037)),
                    ((.018, .092, 1.022), (.028, .092, 1.026), (.04, .087, 1.026), (.053, .077, 1.023)),
                    ((0, .095, .968), (.006, .095, .968), (.016, .093, .968), (.025, .09, .971))):
            loft(features, [[(s*x, -d+back, z+up*t) for back, up in ((0, -1), (0, 1), (.011, 0))]
                            for (x, d, z), t in zip(arc, (.001, .002, .002, .001))])
    oval(hair, [(.969, .054, .025, -.046), (1.007, .084, .051, -.04),
                (1.059, .095, .067, -.033), (1.086, .089, .068, -.025)], 12)
    oval(crown, [(1.064, .099, .103, -.003), (1.105, .095, .1, -.005),
                 (1.136, .076, .082, -.009), (1.155, .045, .049, -.012),
                 (1.16, .012, .014, -.012)], 12)
    oval(crown, [(1.159, .011, .011, -.012), (1.164, .009, .009, -.012)], 8)
    # The far player wears an open headband with a swept, asymmetric crop.
    # Keep the brow visible from the elevated baseline camera.
    loft(crop, [[(dx+w*cos(a), d*sin(a)+.004, z+.055*w*cos(3*a)) for a in
                 (tau*j/14 for j in range(14))] for z,w,d,dx in
                ((1.068,.098,.101,0), (1.103,.101,.105,0), (1.132,.078,.089,-.009),
                 (1.147,.045,.053,-.017), (1.152,.019,.026,-.026))])
    oval(visor, [(1.062, .1, .105, -.003), (1.081, .1, .105, -.003)], 16)
    # The near player's cap has a shallow arched peak, tucked into the band.
    loft(peak, [[(.093*u, -d*(1-.55*u*u), z-.017*u*u) for d,z in
                 ((.066,1.07), (.148,1.074), (.148,1.081), (.066,1.079))]
                for u in (j*.2 for j in range(-5,6))])

    # Low heel, longer toe box and a contrasting outsole. +Z in Three faces the net.
    oval(sole, [(-.04, .053, .103, .041), (-.027, .058, .112, .044)])
    oval(shoe, [(-.027, .057, .112, .044), (-.008, .056, .11, .044),
                (.01, .053, .096, .035), (.044, .047, .054, -.002)])
    sweep(shoe, [(0, .035, .042, 0), (0, .094, .046, 0)], 8)

    # Wrap the heel tab and the three laces around the upper. The ends
    # tuck into the leather, and the inside faces stay below the surface.
    hidden = {frame: [], handle: [], sole: [], tread: []}

    def trim(mesh, profiles):
        start = len(mesh.faces)
        hidden[mesh].extend(loft(mesh, profiles))
        # The last-to-first edge of each profile forms the buried back.
        hidden[mesh].extend(list(mesh.faces)[start:-2:len(profiles[0])])

    def trainer(mesh, heel, laces):
        trim(mesh, [[(s*x, depth, low), (s*x, depth+.007, low),
                     (s*x, depth+.004, high), (s*x, depth-.006, high)]
                    for s in (-1, 1) for x, depth, low, high in heel[::-s]])
        # Alternate the diagonal and follow the slope down to the toes.
        for i, (forward, height, span) in enumerate(laces):
            profiles = []
            for x, shift, drop in [(-span, -.003, .014), (-.018, -.002, 0),
                                   (.018, .002, 0), (span, .003, .014)]:
                skew = -shift if i % 2 else shift
                y = -forward-skew
                z = height-drop-skew*.43
                profiles.append([(x, y-.003, z-.007), (x, y, z), (x, y+.003, z-.005)])
            trim(mesh, profiles)

    # Striped crew socks and court shoes for the miniature players.
    sweep(sole, [(0, .071, .047, 0), (0, .081, .047, 0)], 8)
    trainer(sole, [(.028, .031, .001, .017), (.014, .059, -.008, .026)],
            [(.065, .040, .031), (.081, .033, .030), (.097, .026, .028)])

    # Match trainer, ankle at the origin. The flat heel and forefoot touch
    # at -52 and +120 mm along the shoe, 40 mm below the ankle. The raised
    # ends clear the ground as the player rolls over either contact point.
    shoe_sections = [
        # forward, half width, outsole, midsole, upper
        (-.058, .014, -.029, -.021, .017), (-.052, .029, -.04, -.027, .032),
        (-.019, .037, -.04, -.028, .035), (.026, .036, -.036, -.026, .036),
        (.067, .043, -.04, -.03, .02), (.096, .041, -.04, -.03, .006),
        (.12, .032, -.04, -.028, .001), (.134, .014, -.026, -.017, -.007),
    ]
    loft(tread, [[(x*w, -f, z) for x,z in
                  ((-.88,base), (-1,base+.004), (-1,mid), (1,mid), (1,base+.004), (.88,base))]
                 for f,w,base,mid,top in shoe_sections])
    loft(upper, [[(x*w, -f, mid+t*(top-mid)) for x,t in
                  ((-.98,0), (-1,.25), (-.85,.75), (-.53,1),
                   (.53,1), (.85,.75), (1,.25), (.98,0))]
                 for f,w,base,mid,top in shoe_sections])
    # Heel counter, tapered instep and laces.
    trainer(tread, [(.023, .040, .001, .017), (.012, .055, -.008, .025)],
            [(.046, .032, .028), (.061, .026, .027), (.076, .019, .025)])
    # The striped cuff follows the shin independently of the shoe. Allow
    # for the corners of the calf as the two meshes rotate relative to it.
    oval(sock, [(.009,.035,.035,0), (.055,.039,.039,0),
                (.099,.044,.044,0), (.106,.044,.044,0)], 10)
    oval(stripe, [(.083,.043,.043,0), (.092,.045,.045,0)], 10)

    # Slim graphite beam with a tapered bumper. Both parts follow the
    # same 28 facets, centred 430 mm along X for both players' strings.
    rim = []
    for i in range(29):
        a = tau*i/28
        # Sweep the outer edge of the green bands towards the tip.
        # The inside ellipse stays put where the strings meet the beam.
        edge = a - .02*(12-i) if 8 <= i < 12 else a + .02*(i-16) if 16 < i <= 20 else a
        rim.append([(.43 + w*cos(t), y, h*sin(t))
                    for w, h, y, t in ((.174, .145, -.011, edge), (.16, .132, -.011, a),
                                       (.16, .132, .011, a), (.174, .145, .011, edge))])
    # Inlay the two green shoulder bands in the beam itself.
    for mesh, first, last in ((frame, 0, 7), (handle, 7, 8), (frame, 8, 20),
                              (handle, 20, 21), (frame, 21, 28)):
        hidden[mesh].extend(loft(mesh, rim[first:last+1]))
    guard = []
    for i in range(-6, 7):
        a = tau*i/28
        depth = .011 if abs(i) < 6 else .005
        guard.append([(.43+w*cos(a), y, h*sin(a)) for w, h, y in
                      ((.172, .143, -depth), (.178, .149, -depth+.003),
                       (.178, .149, depth-.003), (.172, .143, depth))])
    loft(handle, guard)
    # The second fist sits at 89 mm on a drive and 139 mm when guiding
    # the throat. Bow each arm out after the last finger and flare the
    # shoulder into the hoop. Omit the buried root and the shared seam.
    for s in (-1, 1):
        start = len(frame.faces)
        rail(frame, [(.139, 0), (.139, s*.016), (.18, s*.02), (.21, s*.032),
                     (.25, s*.06), (.318, s*.104), (.295, s*.078),
                     (.21, s*.011), (.18, 0)], .021)
        hidden[frame].extend(list(frame.faces)[start+2:start+4])
    # Join the accent bands edge to edge with the octagonal grip. The
    # diagonal tape clears the fingers and leaves the grip radius intact.
    def bevel(x, radius, slope=0):
        return [(x+slope*cos(a), radius*cos(a), radius*sin(a)) for a in
                (tau*i/8 for i in range(8))]

    butt = bevel(-.075, .024)
    stripe_end = bevel(-.069, .024)
    wrap = bevel(.134, .019, .005)
    hidden[handle].append(loft(handle, [bevel(-.08, .022), butt])[1])
    hidden[frame].extend(loft(frame, [butt, stripe_end]))
    hidden[handle].extend(loft(handle, [stripe_end, bevel(-.057, .019), wrap]))
    hidden[frame].append(loft(frame, [wrap, bevel(.149, .021)])[0])

    # Two outward faces per string instead of a box. Seat each end inside
    # the beam and stagger the 16 mains and 19 crosses to avoid flicker.
    def string(x, z, dx, dz, y):
        corners = [(x-dx, z-dz), (x+dx, z-dz), (x+dx, z+dz), (x-dx, z+dz)]
        for sign in (-1, 1):
            strings.faces.new([strings.verts.new((u, y-sign*.001, v))
                               for u, v in corners[::sign]])

    for i in range(-15, 16, 2):
        t = i/17
        string(.43, .138*t, .167*(1-t*t)**.5, .001, -.002)
    for i in range(-9, 10):
        t = i/10
        string(.43+.167*t, 0, .001, .138*(1-t*t)**.5, .002)

    # +Z runs up the grip from little finger to index. Taper the palm
    # into the heel and stagger the knuckles along the handle bevel.
    loft(hand, [[(x+w*cos(a), y+d*sin(a), z) for a in (tau*j/8 for j in range(8))]
                for z,x,y,w,d in ((-.034,.024,.006,.008,.015), (-.021,.028,.003,.014,.026),
                                  (.014,.028,-.003,.013,.028), (.029,.023,-.008,.008,.016))])
    # Each finger curls diagonally towards the throat. Keep the inner
    # radius fixed as the fingertips taper, with space for the other fist.
    for z, size, reach in ((-.026,.87,3.83), (-.012,1,4.29), (.003,1.04,4.43), (.021,.96,4.1)):
        loft(hand, [[((.014+size*r*(1+cos(a)))*cos(t), (.014+size*r*(1+cos(a)))*sin(t),
                      z+size*r*sin(a)-.0022*(t+.46)) for a in (tau*j/6 for j in range(6))]
                    for t,r in ((-.46,.0105), (-1.24,.01), (-2.1,.0095),
                                (-2.86,.009), (-3.48,.008), (-reach,.0055))])
    loft(hand, [[(x,y+r*cos(a),z+r*sin(a)) for a in (tau*j/7 for j in range(7))]
                for x,y,z,r in ((.03,.011,-.01,.015), (.017,.024,-.009,.014),
                                (.001,.028,-.003,.012), (-.015,.027,.005,.01), (-.021,.023,.013,.006))])

    # Toss hand. +Z runs from wrist to fingers and +Y faces into the cup.
    # Stagger the fingertips so the ball can roll off the index and middle.
    oval(free, [(-.04,.019,.016,0), (-.017,.026,.017,.001),
                (.005,.031,.014,0), (.019,.026,.01,-.004)], 7)
    for x,tip in ((-.021,.055), (-.007,.059), (.007,.054), (.021,.044)):
        loft(free, [[(x*spread+r*cos(a),y+r*sin(a),z) for a in (tau*j/5 for j in range(5))]
                    for z,y,spread,r in ((.009,.002,.95,.009), (tip*.63,.005,1.11,.007),
                                         (tip*.9,.013,1.16,.006), (tip,.021,1.13,.004))])
    loft(free, [[(x+r*cos(a),y+r*sin(a),z) for a in (tau*j/6 for j in range(6))]
                for z,x,y,r in ((-.026,-.014,.005,.01), (-.011,-.023,.01,.013),
                                (.004,-.032,.02,.009), (.018,-.034,.027,.006))])
    return {"rallyFrame": hidden[frame], "rallyGrip": hidden[handle],
            "rallySole": hidden[sole], "rallyTread": hidden[tread]}


rally_caps = rally_models()


def courtside_models(official):
    """Both seats face -X. The visor and sun hat pivot at the base of the head."""
    offset = 249 if official else 247
    name = "umpire" if official else "reserve"
    jacket = model(name+"Jacket", (.04, .085, .16) if official else (.14, .36, .31), offset)
    cream = model(name+"Ivory", (.92, .87, .72), offset)
    dark = model(name+"Dark", (.035, .085, .085), offset)
    trim = model(name+"Trim", (.54, .31, .16) if official else (.78, .87, .2), offset)
    hat = model(name+"Hat", (.91, .84, .64), offset+1)
    ribbon = model(name+"Ribbon", (.08, .24, .18), offset+1)
    # Keep the match official's arms separate for the change-of-ends signal.
    sleeves = model("umpireSleeves", (.04, .085, .16), offset) if official else jacket
    cuffs = model("umpireCuffs", (.92, .87, .72), offset) if official else cream
    # Height of the top slat. The park player sits beside the holdall.
    h, at = (1.967, 0) if official else (.483, .32)

    def shape(mesh, rows, sides=8):
        loft(mesh, [[(x+depth*cos(i*tau/sides), y+width*sin(i*tau/sides), z)
                     for i in range(sides)] for x, y, z, depth, width in rows])

    def sleeve(mesh, a, b, r, end, shoulder=False):
        axis = (Vector(b)-Vector(a)).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        rows = [(a, r), (b, end)]
        if shoulder:
            rows = [(Vector(a)-axis*.045, .047), *rows, (Vector(b)+axis*.035, .049)]
        loft(mesh, [[Vector(p)+radius*(cos(i*tau/6)*u+sin(i*tau/6)*v)
                     for i in range(6)] for p, radius in rows])

    # A slight lean over the knees, fitted collar and a contrasting placket.
    shape(jacket, [(0, at, h+.07, .126, .17), (0, at, h+.19, .117, .161),
                   (-.043, at, h+.405, .129, .229), (-.065, at, h+.485, .083, .095)])
    shape(cream, [(-.063, at, h+.455, .092, .115), (-.065, at, h+.51, .081, .092)])
    if official:
        loft(cream, [[(x+dx, at+dy, h+z) for dx,dy in ((0,-w),(0,w),(.026,w),(.026,-w))]
                     for x,w,z in ((-.149,.014,.29),(-.178,.074,.405),(-.152,.087,.474))])
        rail(trim, [(-.153,h+.306), (-.184,h+.41), (-.154,h+.481), (-.136,h+.46)], .034, at)
        band(cream, -.131, h+.39, .025, .028, .074, at-.135)
        # Clipboard, ruled scoresheet and a pencil beside the umpire's hand.
        band(dark, -.28, 2.218, .192, .016, .29)
        band(cream, -.28, 2.228, .16, .006, .26)
        for x in (-.32, -.28, -.24):
            band(trim, x, 2.232, .006, .002, .219)
        sleeve(trim, (-.297,.058,2.236), (-.23,.141,2.365), .008, .008)
    else:
        # Wrap the horizontal stripe around the facets of the tracksuit.
        shape(cream, [(-.031, at, h+.345, .131, .216), (-.037, at, h+.375, .133, .225)])
        rail(cream, [(-.128,h+.146), (-.179,h+.405), (-.155,h+.48), (-.111,h+.15)], .018, at)
        # A practice ball cupped between both hands.
        bmesh.ops.create_icosphere(trim, subdivisions=1, radius=.058,
                                  matrix=Matrix.Translation((-.278, at, h+.241)))
    for s in (-1, 1):
        # Tapered trousers, with the official's shoes resting on tread five.
        leg = cream if official else dark
        foot = 1.448 if official else 0
        ankle = -.326 if official else -.225 + .021*s
        y = at+s*(.11 if official else .146)
        knee = -.36 if official else -.321
        loft(leg, [[(x, at+s*.096+w*cos(i*tau/8), h+z+r*sin(i*tau/8)) for i in range(8)]
                   for x,w,z,r in ((.089,.089,.08,.08),(-.21,.087,.08,.08),
                                   (knee,.082,.076,.079),(knee-.056,.052,.069,.047))])
        shape(leg, [(ankle, y, foot+.094, .055, .058), (ankle-.014, y, foot+.251, .072, .07),
                    (knee, at+s*.104, h+.071, .075, .073)], 6)
        shape(dark, [(ankle-.036,y,foot,.113,.068), (ankle-.036,y,foot+.03,.116,.072)])
        shape(dark if official else cream, [(ankle-.036,y,foot+.025,.113,.069),
              (ankle-.034,y,foot+.071,.11,.067), (ankle,y,foot+.125,.064,.059)])
        shoulder = (-.046, at+s*.19, h+.403)
        elbow = (-.104, at+s*.234, h+(.298 if official else .183))
        wrist = (-.248, at+s*(.149 if official else .091), h+(.312 if official else .212))
        sleeve(sleeves, shoulder, elbow, .083, .069, shoulder=True)
        sleeve(sleeves, elbow, Vector(elbow).lerp(Vector(wrist), .85), .071, .054)
        sleeve(cuffs, Vector(elbow).lerp(Vector(wrist), .8), wrist, .064, .056)
    # The crown is open on the visor. The official has a wider brim and a
    # contrasting band which echoes the lacquer on the chair below.
    if official:
        shape(hat, [(-.013,0,.129,.19,.173), (-.013,0,.15,.19,.173),
                    (0,0,.157,.12,.122), (.005,0,.232,.101,.103), (0,0,.25,.09,.086)], 12)
        shape(ribbon, [(0,0,.155,.123,.125), (0,0,.183,.118,.12)], 12)
    else:
        shape(hat, [(-.088,0,.121,.117,.125), (-.084,0,.142,.114,.12)], 10)
        shape(ribbon, [(0,0,.137,.113,.113), (0,0,.172,.114,.114)], 10)


courtside_models(False)
courtside_models(True)


def spectator_models():
    """Fit the folding pan at 34 cm, facing +Y. The head turns above the collar."""
    knit = model("fanKnit", (.21, .44, .39), 251)
    collar = model("fanCollar", (.13, .32, .25), 251)
    trousers = model("fanChinos", (.22, .29, .32), 251)
    trim = model("fanIvory", (.89, .84, .68), 251)
    arms = [model(name, (.59, .31, .18), 251)
            for name in ("fanForearmLeft", "fanForearmRight")]
    book = model("fanPages", (.89, .84, .68), 251)
    cover = model("fanCover", (.03, .14, .11), 251)
    head = model("fanHead", (.59, .31, .18), 252)
    features = model("fanFeatures", (.06, .04, .027), 252)
    frames = model("fanGlasses", (.045, .069, .075), 252)
    straw = model("fanStraw", (.86, .73, .42), 253)
    tape = model("fanRibbon", (.04, .07, .11), 253)
    cap = model("fanCap", (.95, .9, .75), 254)
    hair = model("fanHair", (.19, .085, .042), 255)
    crop = model("fanCrop", (.35, .19, .08), 257)
    jumper = model("fanDistantKnit", (.21, .44, .39), 256)
    lap = model("fanDistantLap", (.10, .14, .16), 256)
    crown = model("fanDistantHead", (.89, .84, .68), 256)

    def oval(mesh, rows, sides=6, x=0):
        loft(mesh, [[(x+w*cos(i*tau/sides), at+d*sin(i*tau/sides), z)
                     for i in range(sides)] for z, at, w, d in rows])

    # Raglan sleeves come forward over the thighs. Keep the toes tucked
    # inside the shortest tread and clear of Centre Court's front screen.
    oval(knit, [(.397, .025, .176, .146), (.514, .04, .163, .13),
                (.741, .078, .222, .146), (.81, .09, .097, .095)], 8)
    oval(collar, [(.79, .086, .139, .116), (.828, .09, .094, .088)], 8)
    for side, arm in zip((-1, 1), arms):
        x = .108*side
        loft(trousers, [[(x+w*cos(i*tau/6), at, .422+r*sin(i*tau/6)) for i in range(6)]
                        for at,w,r in [(-.089,.087,.102),(.318,.089,.088),(.378,.071,.066)]])
        oval(trousers, [(.086,.234,.057,.059), (.43,.304,.081,.087)], x=x)
        oval(trim, [(0,.267,.071,.133), (.067,.271,.069,.121), (.115,.23,.059,.063)], x=x)
        # Short sleeves finish just above the elbow. Keep the two
        # forearms independent so applause pivots at the rolled hem.
        def sleeve(a, y, z, r, angle, tilt):
            u = Vector((cos(angle),sin(angle),0))
            v = Vector((-sin(angle)*cos(tilt),cos(angle)*cos(tilt),sin(tilt)))
            return [(side*(a+p.x),y+p.y,z+p.z) for p in
                    [r*(u*cos(i*tau/6)+v*sin(i*tau/6)) for i in range(6)]]

        loft(knit, [sleeve(.161,.067,.765,.05,0,0), sleeve(.193,.08,.706,.079,0,0),
                    sleeve(.203,.168,.564,.065,.56,.78)])
        loft(arm, [sleeve(.203,.151,.571,.055,.56,.78), sleeve(.198,.185,.566,.059,.72,1.26),
                   sleeve(.077,.313,.598,.036,.81,1.79)])
        oval(arm, [(.562,.328,.029,.037), (.605,.333,.048,.05), (.649,.337,.023,.036)], 5, side*.05)
        # An open programme rests between the thumbs. Two sloping leaves
        # sit inside a narrow forest-green cover.
        for mesh, width, h, thick in [(cover,.126,.57,.011),(book,.117,.581,.009)]:
            loft(mesh, [[(side*x, y, h+x*.21+(y-.263)*.69+dz)
                        for x,dz in [(0,0),(width,0),(width,thick),(0,thick)]]
                        for y in ((.254,.394) if mesh is cover else (.26,.389))])

    # Define a jaw and cheekbones below the brim. A low bridge, eyes and
    # lip line sit against the front two facets of the eight-sided face.
    oval(head, [(-.042,0,.054,.058),(.023,.026,.069,.071),
                (.11,.004,.104,.108),(.196,-.01,.085,.084)], 8)
    def patch(mesh, points):
        face = mesh.faces.new([mesh.verts.new(p) for p in points])
        face.normal_update()
        side_arm = mesh is frames and abs(face.normal.x) > .8
        if (face.normal.x * face.calc_center_median().x if side_arm else face.normal.y) < 0:
            face.normal_flip()

    for side in (-1, 1):
        patch(head, [(0,.109,.114),(side*.017,.098,.066),(0,.131,.067)])
        patch(features, [(side*x,y,z) for x,y,z in
                         [(.026,.104,.094),(.055,.092,.095),(.052,.093,.106),(.027,.105,.105)]])
        patch(frames, [(side*x,y,z) for x,y,z in
                       [(.008,.121,.114),(.087,.085,.112),(.076,.09,.073),
                        (.026,.112,.07),(.012,.119,.082)]])
        patch(frames, [(side*x,y,z) for x,y,z in
                       [(.079,.088,.111),(.108,-.013,.108),(.108,-.013,.099),(.079,.088,.101)]])
    patch(head, [(-.017,.098,.066),(.017,.098,.066),(0,.131,.067)])
    patch(features, [(-.022,.092,.046),(0,.104,.036),(.022,.092,.046),(0,.104,.042)])
    patch(frames, [(-.012,.121,.105),(.012,.121,.105),(.012,.121,.095),(-.012,.121,.095)])
    # Keep the crown tucked into the hats and give the two uncovered
    # hairstyles distinct profiles when seen from the rear tiers.
    oval(straw, [(.126,.012,.191,.199),(.147,.012,.184,.187),
                 (.153,0,.119,.123),(.232,0,.097,.096)], 10)
    oval(tape, [(.15,0,.123,.127),(.177,0,.116,.119)], 10)
    oval(cap, [(.133,0,.12,.123),(.206,-.005,.096,.097),(.233,-.009,.049,.051)], 8)
    oval(cap, [(.122,.103,.108,.105),(.143,.103,.11,.104)], 8)
    oval(hair, [(.069,-.06,.099,.068),(.155,-.014,.124,.13),(.235,-.022,.081,.087)], 8)
    oval(hair, [(.128,-.127,.046,.05),(.191,-.139,.076,.07),(.246,-.135,.045,.047)])
    oval(crop, [(.062,-.053,.084,.052),(.127,-.008,.112,.12),
                (.186,.001,.109,.117),(.221,-.001,.068,.077)], 8)

    # At the scale of the entire grounds only the three colour blocks read.
    oval(jumper, [(.419,.069,.231,.164),(.745,.084,.29,.178),(.81,.09,.127,.119)], 5)
    oval(lap, [(.09,.256,.203,.115),(.449,.215,.235,.212)], 5)
    oval(crown, [(.85,.09,.128,.137),(1.04,.09,.158,.17)], 6)


spectator_models()


def ball_crew_models():
    """Two ready positions in the players' +Z frame. Dimensions are in metres."""
    navy, ivory, accent = (.035,.078,.16), (.93,.89,.76), (.18,.46,.36)
    skin, hair = (.57,.29,.16), (.093,.05,.036)

    def oval(mesh, rows, x=0, sides=8):
        # Height, forward reach, half width and half depth.
        loft(mesh, [[(x+w*cos(i*tau/sides), -f+d*sin(i*tau/sides), z)
                     for i in range(sides)] for z,f,w,d in rows])

    def limb(mesh, a, b, radii):
        start, end = (Vector((x,-f,z)) for x,f,z in (a,b))
        axis = (end-start).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        loft(mesh, [[start.lerp(end,t)+r*(u*cos(i*tau/6)+v*sin(i*tau/6))
                     for i in range(6)] for t,r in radii])

    for kneeling in (False, True):
        name, offset = ("crewNet", 260) if kneeling else ("crewBack", 258)
        polo = model(name+"Polo", navy, offset)
        whites = model(name+"Whites", ivory, offset)
        stripe = model(name+"Stripe", accent, offset)
        legs = model(name+"Skin", skin, offset)
        arms = legs if kneeling else model("crewArms", skin, offset)
        # Lean forward on one knee at the net. Both fitted collars stop
        # below the neck pivot, leaving room for the moving chin.
        hip, top, lean = (.248,.59,.222) if kneeling else (.456,.864,0)
        def chest(t, w, d):
            return (hip+(top-hip)*t, lean*t, w, d)
        oval(polo, [chest(0,.156,.114),chest(.25,.145,.106),
                    chest(.8,.194,.122),chest(1,.081,.078)])
        oval(stripe, [chest(.58,.178,.121),chest(.701,.19,.125)])
        oval(whites, [chest(.7,.19,.125),chest(.735,.192,.125)])
        oval(whites, [chest(.94,.112,.094),chest(1.035,.08,.074)])
        oval(legs, [(top,lean,.056,.054),(top+.063,lean,.052,.05)])
        for s in (-1,1):
            # Fold the collar points down along the slope of the shirt.
            loft(whites, [[(s*x,-lean*t-depth,hip+(top-hip)*t)
                           for x,t in ((.005,.972),(.089,.973),(.064,.82))]
                          for depth in (.063,.116)])
            x = .091*s
            # A flat sole on the front foot and a folded leg with the toe
            # planted behind. The rear knee touches down just above the turf.
            rear = kneeling and s == 1
            knee = (s*.129,.072,.066) if rear else (s*.129,.276,.301) if kneeling else (s*.107,.02,.269)
            ankle = (s*.135,-.24,.088) if rear else (s*.132,.275 if kneeling else 0,.084)
            limb(polo, (x,-.023,hip+.043), knee, [(0,.101),(.45,.092),(.72,.088)])
            limb(legs, (x,0,hip), knee, [(.42,.075),(.96,.071),(1.13,.051)])
            limb(legs, knee, ankle, [(-.06,.053),(.32,.071),(1,.043)])
            limb(whites, knee, ankle, [(.63,.064),(1.08,.054)])
            limb(stripe, knee, ankle, [(.68,.065),(.75,.064)])
            if rear:
                oval(whites, [(0,-.297,.062,.042),(.047,-.286,.069,.065),
                              (.148,-.269,.064,.069)], ankle[0])
            else:
                f = ankle[1]
                oval(polo, [(0,f+.037,.07,.117),(.024,f+.037,.072,.119)], ankle[0])
                oval(whites, [(.022,f+.037,.072,.119),(.067,f+.038,.068,.112),
                              (.107,f,.055,.061)], ankle[0])
            shoulder = (s*.17,lean*.81,top-.074)
            if kneeling:
                elbow = (s*.215,.249,.283) if rear else (s*.223,.145,.352)
                hand = (s*.21,.364,.044) if rear else (s*.13,.303,.391)
            else:
                # The same pair of clasped hands can be turned to rest
                # behind the back without mirroring the body or the cap.
                elbow, hand = (s*.213,0,.57), (s*.069,.183,.52)
            limb(polo, shoulder, elbow, [(-.19,.033),(-.05,.069),(.15,.081),(.59,.071)])
            limb(whites, shoulder, elbow, [(.5,.074),(.575,.073)])
            limb(arms, shoulder, elbow, [(.52,.059),(.97,.053),(1.13,.037)])
            limb(arms, elbow, hand, [(-.1,.037),(.23,.056),(.94,.038)])
            oval(arms, [(hand[2]+h,hand[1],w,d) for h,w,d in
                        [(-.044,.032,.043),(0,.052,.059),(.042,.038,.043)]], hand[0], 6)

    # The runner's shirt pivots at the waist. A single pair of shorts,
    # sleeves and striped trainers is mirrored by the animation rig.
    polo = model("runnerShirt", navy, 265)
    trim = model("runnerTrim", accent, 265)
    collar = model("runnerCollar", ivory, 265)
    oval(polo, [(0,0,.156,.114),(.1,0,.145,.106),(.326,0,.194,.122),(.408,0,.081,.078)])
    oval(trim, [(.237,0,.178,.121),(.286,0,.19,.125)])
    oval(collar, [(.285,0,.19,.125),(.30,0,.192,.125)])
    oval(collar, [(.383,0,.112,.094),(.422,0,.08,.074)])
    for s in (-1,1):
        loft(collar, [[(s*x,-d,z) for x,z in ((.005,.397),(.089,.397),(.064,.335))]
                      for d in (.063,.116)])
    oval(model("runnerSleeve", navy, 266),
         [(-.13,0,.071,.071),(-.033,0,.081,.081),(.02,0,.069,.069),(.043,0,.033,.033)])
    oval(model("runnerCuff", ivory, 266), [(-.128,0,.074,.074),(-.111,0,.076,.076)])
    oval(model("runnerShorts", navy, 267),
         [(-.154,0,.088,.088),(-.08,0,.092,.093),(.044,0,.1,.102)])
    shoe = model("runnerWhite", ivory, 268)
    oval(shoe, [(-.084,.037,.07,.117),(-.055,.037,.072,.119),(-.017,.038,.068,.112),(.023,0,.055,.061)])
    oval(model("runnerSole", navy, 268), [(-.084,.037,.071,.118),(-.06,.037,.074,.121)])
    oval(shoe, [(0,0,.054,.054),(.088,0,.064,.064)])
    oval(model("runnerSockBand", accent, 268), [(.057,0,.063,.063),(.074,0,.065,.065)])

    ball = model("crewSpare", (.8,.87,.12), 258)
    bmesh.ops.create_icosphere(ball, subdivisions=2, radius=.062,
                              matrix=Matrix.Translation((0,-.202,.56)))
    face = model("crewFace", skin, 262)
    cap = model("crewCap", navy, 262)
    piping = model("crewPiping", ivory, 262)
    crop = model("crewHair", hair, 262)
    tail = model("crewPonytail", hair, 263)
    oval(face, [(0,.012,.066,.065),(.071,.014,.101,.094),
                (.14,0,.103,.098),(.18,0,.075,.081)])
    oval(crop, [(.055,-.062,.084,.042),(.14,-.033,.11,.091),(.174,0,.099,.093)])
    oval(tail, [(-.011,-.179,.046,.053),(.078,-.154,.058,.065),(.115,-.109,.042,.048)])
    oval(cap, [(.135,0,.117,.121),(.199,-.008,.098,.099),(.226,-.008,.048,.062)], sides=10)
    oval(cap, [(.116,.105,.109,.1),(.14,.096,.111,.103)], sides=10)
    oval(piping, [(.143,0,.117,.122),(.157,-.002,.114,.118)], sides=10)
    oval(piping, [(.217,-.008,.025,.024),(.236,-.008,.017,.019)], sides=6)


ball_crew_models()


def match_board():
    """Enamel scoreboard recessed into the show-court wall. Front faces -Y."""
    casework = model("scoreEnamel", (.025, .105, .08), 270)
    brass = model("scoreBeading", (.71, .49, .19), 270)
    slats = model("scoreLouvres", (.105, .18, .15), 270)
    board(casework, 0, 0, 4.62, 1.43, .17, bevel=.055)
    # Weather hood, rolled lip, corner uprights and a narrow display rebate.
    board(casework, 0, .73, 4.76, .09, .34, at=-.06, bevel=.024)
    board(brass, 0, .712, 4.75, .028, .04, at=-.222)
    for s in (-1, 1):
        board(casework, 2.26*s, 0, .126, 1.4, .22, at=-.038)
        board(brass, 1.835*s, 0, .04, 1.19, .06, at=-.11)
        board(brass, 0, s*.6, 3.71, .034, .06, at=-.11)
        for i in range(9):
            board(slats, 2.025*s, .49-i*.121, .281, .061, .083, at=-.108)
        for h in (-.58,.58):
            bmesh.ops.create_cone(brass, cap_ends=True, cap_tris=False, segments=8,
                radius1=.035, radius2=.029, depth=.024,
                matrix=Matrix.Translation((s*2.26,-.152,h)) @ Matrix.Rotation(radians(90),4,"X"))


match_board()

# Triangulate in Blender. Store shared corners in millimetres, with Y up for
# Three.js. Normals and timber UVs are derived once when the map is created.
export = {}
for name, (mesh, bm) in parts.items():
    if name in ("lens", "busPanes", "wigmoreName", "yorkName", "coachPanes", "railScreen", "parkHoop", "parkCord",
                "fanFeatures", "fanGlasses", "stopPost", "stopEnamel", "stopTrim", "rallyStrings", "gateSeams", "benchBrass",
                "dormerGlass", "dormerVents", "dormerBars", "benchFlags", "planterLeaves", "planterSprigs",
                "planterHearts", "planterBlooms", "clockFace"):
        # These open surfaces are already wound towards the viewer.
        bm.normal_update()
    elif bm in shade_faces:
        # The two finishes meet edge to edge. Keep both open surfaces facing up.
        bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f not in shade_faces[bm]])
    elif bm is hands:
        # Keep the printed minute marks front-facing when orienting the solid hands.
        bmesh.ops.recalc_face_normals(bm, faces=[face for face in bm.faces if face not in clock_marks])
    elif bm in (cord, hoop):
        bm.normal_update()
        for face in bm.faces:
            if face.normal.z < 0 and face.calc_center_median().z > .49:
                face.normal_flip()
    elif bm not in park_fans + canal_fans + boat_fans and bm not in (towel, stripe, trim, shade_cloth, shade_edge, roundel, window, town_sash, bay, surround,
                    inlay, plate, flashing, light, vanes, casing, intake, bag, straps, piping, flask, balls,
                    mulch, sage, leaf, spires, flowers, bank, shoots, caps, dark, green, tips):
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    if name in ("dormerRidge", "dormerSash", "dormerSlate", "dormerCheeks"):
        # The pitches meet under the lead cap and hide both gable slopes.
        # The head and sill close the uprights. The slate covers the
        # bargeboard tops and both boards meet at the ridge.
        bm.normal_update()
        for face in list(bm.faces):
            p = face.calc_center_median()
            n = face.normal
            if (name == "dormerRidge" and (n.z < -.8 or len(face.verts) == 3 and abs(p.x) < .05) or
                    name == "dormerSlate" and abs(n.x) > .99 and abs(p.x) < .001 or
                    name == "dormerCheeks" and abs(n.z) > .8 or
                    name == "dormerSash" and (n.y > .99 and p.y > -.62 or
                                              n.z < -.99 and abs(p.z+.13) < .001 or
                                              n.z > .99 and abs(p.z-.7) < .001 or
                                              p.z > .85 and (n.z > .8 or abs(n.x) > .99 and abs(p.x) < .001))):
                bm.faces.remove(face)
    # Keep the solids closed until their normals are calculated.
    for face in lamp_caps.get(name, ()):
        bm.faces.remove(face)
    if name == "bistroFrame":
        for face in patio_caps:
            bm.faces.remove(face)
    # Drop only the ends seated inside the metalwork.
    for face in net_ends.get(bm, ()):
        bm.faces.remove(face)
    for face in clock_ends.get(bm, ()):
        bm.faces.remove(face)
    if bm is fins:
        # The underside of each triangular rib is inside the casing.
        bm.normal_update()
        for face in list(bm.faces):
            if face.normal.z < -.5:
                bm.faces.remove(face)
    if name in ("parkGate", "gateScreen"):
        # Omit jamb feet and tops under the canopy, the tops of the
        # capped side panels and the rail ends tucked into the stiles.
        hidden = (0, 2.172) if name == "parkGate" else (0, 2.24, 1.485)
        for face in list(bm.faces):
            if (any(all(abs(v.co.z-z) < .0001 for v in face.verts) for z in hidden)
                    or (name == "parkGate" and abs(abs(face.calc_center_median().x)-.6415) < .0001)):
                bm.faces.remove(face)
    if name in ("busIvory", "busVents"):
        # The open rings of the skylight face upwards. Omit the hidden
        # undersides of the gutters, vent tray and raised louvres.
        bm.normal_update()
        for face in list(bm.faces):
            z = face.calc_center_median().z
            if face.normal.z < -.99 and 2.47 < z < 2.54:
                bm.faces.remove(face)
            elif face.normal.z < 0 and z > 2.49:
                face.normal_flip()
    if name in ("railMask", "coachRoof", "coachIvory", "coachAluminium", "railLamps"):
        # The folds interlock, and the lenses only need a front face. Keep
        # the one-sided intake slats facing skywards after normal calculation.
        bm.normal_update()
        for face in list(bm.faces):
            p = face.calc_center_median()
            if name == "coachRoof" and abs(p.z-3.455) < .0001 and face.normal.z < -.99:
                face.normal_flip()
            if ((name == "railMask" and p.y > 0 and abs(face.normal.y) > .99) or
                    (name == "coachIvory" and abs(face.normal.z) > .99) or
                    (name == "coachAluminium" and face.normal.z < -.99) or
                    (name == "railLamps" and face.normal.y > -.99)):
                bm.faces.remove(face)
    if name == "hutJoinery":
        # The slats sit on a solid backing. Keep only their fronts and tops.
        bm.normal_update()
        for face in list(bm.faces):
            # The broad back board extends behind the wall, the brackets
            # project beyond the counter apron.
            if any(v.co.y > 0 or v.co.y < -.3 for v in face.verts):
                continue
            if face.normal.y > -.99 and face.normal.z < .99:
                bm.faces.remove(face)
    if name in ("parkStandard", "parkBrass"):
        # Orient the closed glazing bars and brass lip before removing
        # the ends hidden in the socket, roof and paving.
        hidden = (0, 3.74, 4.31) if name == "parkStandard" else (4.265, 4.299)
        for face in list(bm.faces):
            if any(all(abs(v.co.z-z) < .001 for v in face.verts) for z in hidden):
                bm.faces.remove(face)
    if name in ("parkCanvas", "parkPiping"):
        # Adjacent stripes meet along the entire folded edge.
        bm.normal_update()
        for face in list(bm.faces):
            if len(face.verts) == 7 and abs(face.calc_center_median().x) < 1.49:
                bm.faces.remove(face)
    if bm is stem:
        bm.normal_update()
        for face in list(bm.faces):
            if abs(face.normal.z) > .87:
                bm.faces.remove(face)
    if name == "rallyWhites":
        # Remove the buried caps of the waistband and chest stripes
        # after orienting the fabric outwards.
        for face in list(bm.faces):
            if len(face.verts) == 12:
                bm.faces.remove(face)
    for face in rally_caps.get(name, ()):
        bm.faces.remove(face)
    if name == "rallyGrip":
        # The back of the bumper is buried in the beam.
        for face in list(bm.faces):
            if all(v.co.x > .43 and
                    ((v.co.x-.43)/.172)**2 + (v.co.z/.143)**2 < 1.001 for v in face.verts):
                bm.faces.remove(face)
    if name == "standBracket":
        # Both ends terminate inside the tier and pan.
        for face in list(bm.faces):
            if abs(face.normal.z) > .99:
                bm.faces.remove(face)
    if name in ("timber", "frame"):
        # Omit seat and backrest undersides, iron feet and the ends of the armrests
        # embedded in the front seat board and middle backrest slat.
        bm.normal_update()
        for face in list(bm.faces):
            arm = name == "frame" and abs(face.calc_center_median().y) > .87
            if ((name == "timber" and face.normal.z < -.98) or
                    all(v.co.z < .001 for v in face.verts) or
                    arm and all(v.co.z < .48 or v.co.x > .26 for v in face.verts)):
                bm.faces.remove(face)
    if bm is stack or bm is pot or bm is cap:
        # The view stays above the roof. Omit the underside of the coping
        # and the hidden ends against the roof and capstone.
        for face in list(bm.faces):
            if ((bm is stack and abs(face.normal.z) > .99) or
                    (bm is cap and face.normal.z < -.99) or
                    (bm is pot and all(v.co.z < 1.701 for v in face.verts))):
                bm.faces.remove(face)
    if bm is case or bm is kerb:
        # Omit the buried base, faces against the wall and hidden jamb ends.
        bm.normal_update()
        for face in list(bm.faces):
            z = face.calc_center_median().z
            if z == 0 or (bm is case and (face.normal.y > .99 or
                    (face.normal.z < -.99 and z < .2) or
                    (face.normal.z > .96 and 2.1 < z < 2.3))):
                bm.faces.remove(face)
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
