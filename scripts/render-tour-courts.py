"""Blender miniatures for tournament surfaces. Optional -- /path/to/tour.blend [miniature-name]."""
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


def southern_stand():
    """Terraced clay court with a scalloped canopy and a string of pennants."""
    ochre = paint('Ochre', 'f2b540')
    blue = paint('River blue', '49a3bc')
    for i in range(7):
        x = (i-3)*4.15
        for side in (-1,1):
            block('Steel post', (x+side*2.04,12.15,4.34), (.13,.15,4.5), dark)
        verts = []
        for j in range(11):
            t = j/10
            for y in (8.55,12.85):
                verts.append((x+4.15*(t-.5),y,6.17+sin(t*tau/2)*1.18+(12.85-y)*.1))
        mesh = bpy.data.meshes.new('Arched awning')
        mesh.from_pydata(verts, [], [(j,j+2,j+3,j+1) for j in range(0,20,2)])
        mesh.materials.append(ochre if i%2 else ivory)
        scene.collection.objects.link(bpy.data.objects.new('Canvas bay',mesh))
    for side in (-1,1):
        x = side*15.1
        for y in (-7,7):
            block('Flag pole',(x,y,4),(.13,.13,5.45),brass)
        for j in range(12):
            y = -7+(j+.5)*14/12
            h = 5.3+1.3*(y/7)**2
            mesh = bpy.data.meshes.new('Pennant')
            mesh.from_pydata([(x,y-.58,h-.58*y*.053),(x,y+.58,h+.58*y*.053),
                              (x+.28,y+.18,h-1.46)],[],[(0,1,2)])
            mesh.materials.append((blue,ivory,ochre)[j%3])
            scene.collection.objects.link(bpy.data.objects.new('Pennant',mesh))


def palermo_stand():
    """A blue and white canvas gallery between two clay-roofed belvederes."""
    blue = paint('Celeste', '52b5de')
    terracotta = paint('Roof tile', 'cb5939')
    brick = paint('Warm brick', 'ce8153')
    for i in range(-9,10):
        x = 1.22*i
        mat = blue if i%2 else ivory
        block('Canvas', (x,10.47,6.37), (1.22,5.44,.24), mat).rotation_euler.x = .2
        block('Valance', (x,7.83,5.61), (1.22,.18,.62), mat, .06)
        if i%3 == 0:
            block('Gallery post', (x,8.1,3.16), (.13,.13,5.26), dark)
    for side in (-1,1):
        x = 13.35*side
        block('Brick tower', (x,11.18,3.32), (3.35,3.45,7.25), brick,.1)
        for z in (4,6.88):
            block('Stone course', (x,11.18,z), (3.67,3.77,.24), ivory,.04)
        for dx in (-.75,.75):
            block('Window', (x+dx,9.4,5.39), (1.05,.18,1.88), dark,.08)
        bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=3,radius2=.4,depth=1.78,
                                       location=(x,11.18,7.87),rotation=(0,0,tau/8))
        bpy.context.object.data.materials.append(terracotta)
        block('Mast', (x,11.18,9.81), (.13,.13,3.4), brass)
        for i in range(3):
            block('Flag', (x+1.32,11.18,11.18-i*.5), (2.65,.1,.5), ivory if i==1 else blue)


def rio_stand():
    """Layers of coastal hills and a gondola above the palm-lined terrace."""
    palm_grove()
    amber = paint('Cable car', 'ffc32b')
    for x,y,w,h,colour in [(-6,13.7,6.4,8.1,'4e9091'),(3.8,13.7,6.1,6.4,'3e8382'),
                            (8,13.4,4.2,11.3,'376c74'),(-2,12.8,5.5,5.9,'439668'),
                            (10,12.6,4.9,6.3,'287256')]:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,location=(x,y,h*.42))
        hill = bpy.context.object
        hill.name = 'Coastal ridge'
        hill.scale = (w,1.38,h*.58)
        hill.data.materials.append(paint('Hillside',colour))
    block('Cable',(-2,12.9,9.42),(21,.1,.11),dark).rotation_euler.y = -.21
    block('Hanger',(1,12.9,9.65),(.16,.16,.9),dark)
    block('Gondola',(1,12.9,8.42),(2.55,1.46,1.86),amber,.28)
    for dx in (-.55,.55):
        block('Glazing',(1+dx,12.16,8.58),(.89,.12,.91),dark,.05)


def park_pavilion():
    """A generic brick pavilion, striped awning and a pair of London plane trees."""
    brick = paint('Terracotta', 'b96242')
    slate = paint('Slate', '385056')
    leaves = [paint('Foliage',c) for c in ('42683b','7d9c41','658e45','97ad57')]
    block('Pavilion base',(0,10,-.86),(30,5,1.12),wood,.26)
    block('Pavilion',(0,10.5,2.32),(17,4.3,5.35),brick,.1)
    for side in (-1,1):
        roof = block('Pitch',(0,10.5+side*1.32,5.54),(18,3.02,.32),slate,.08)
        roof.rotation_euler.x = -side*.44
    for x in range(-6,7,3):
        block('White surround',(x,8.29,2.15),(2.4,.24,4.27),ivory)
        block('Glazing',(x,8.12,2.15),(2.10,.14,3.88),dark)
        block('Mullion',(x,8.02,2.15),(.1,.16,4.1),ivory)
        block('Transom',(x,8.02,2.95),(2.2,.16,.11),ivory)
    for j in range(-10,11):
        block('Striped awning',(j*.84,7.65,4.52),(.84,1.72,.14),
              ivory if j%2 else dark).rotation_euler.x = .3
    for side in (-1,1):
        x = 12*side
        block('Trunk',(x,10,2.1),(.54,.54,4.8),wood,.08)
        for i in range(9):
            a = i*tau/8
            pos = (x+1.58*cos(a),10+1.3*sin(a),5.1+i%3*.91) if i<8 else (x,10,8)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=2.2,location=pos)
            bpy.context.object.data.materials.append(leaves[(i+side)%4])
            bpy.context.object.scale.z = 1.19


def canadian_stand():
    """Scarlet seats under two banks of lights, with maple pennants on the terrace."""
    red = paint('Vermilion', 'da3036')
    steel = paint('Steel blue','355576')
    block('Balcony', (0,12.1,3.52), (30,.4,1.65), steel, .08)
    for side in (-1,1):
        x = side*12.3
        for dx in (-.45,.45):
            block('Light mast',(x+dx,12.1,5.7),(.2,.23,6.4),steel)
        block('Floodlight frame',(x,12.1,9.05),(4.8,.54,2.3),steel,.12)
        for i in range(4):
            for j in (-1,1):
                block('Reflector',(x+(i-1.5)*1.12,11.75,9.05+j*.51),(.97,.23,.84),ivory,.1)
        pole = side*5.6
        block('Flagstaff',(pole,12.13,5.5),(.12,.12,6.9),brass)
        block('Flag',(pole+1.9,12.13,7.79),(3.8,.12,2.05),ivory)
        for offset in (.44,3.36):
            block('Flag band',(pole+offset,12.13,7.79),(.9,.16,2.06),red)
        outline = [(0,.73),(.19,.37),(.33,.47),(.27,.04),(.52,.27),(.55,.13),
                   (.77,.19),(.68,-.04),(.79,-.1),(.39,-.4),(.46,-.53),(.05,-.47),(.06,-.75)]
        mesh = bpy.data.meshes.new('Maple leaf')
        points = [(pole+1.9+dx,12.04,7.79+dy) for dx,dy in outline+[(-a,b) for a,b in outline[:0:-1]]]
        mesh.from_pydata(points, [], [tuple(reversed(range(len(points))))])
        mesh.materials.append(red)
        scene.collection.objects.link(bpy.data.objects.new('Flag leaf',mesh))


def mexican_stand():
    """A Pacific hard court with splayed palm fronds and terracotta sunshades."""
    coral = paint('Hibiscus','ef5940')
    for i in range(-2,3):
        x = i*4.6
        block('Canopy support',(x,12.23,4.32),(.2,.2,4.1),dark)
        for j in range(-2,3):
            block('Sunshade',(x+j*.92,10.7,6.1),(.92,3.9,.2),
                  coral if abs(j)==2 else ivory,.03).rotation_euler.x = .19
    palm_grove()


def merida_stand():
    """A Yucatán-inspired miniature with a shaded arcade behind the seats."""
    ochre = paint('Ochre plaster', 'ec9844')
    jade = paint('Shutters', '126764')
    for i in range(-3,4):
        x = i*3.4
        block('Recess', (x,12.45,5.25), (3.4,.32,4.8), jade)
        for j in range(-2,3):
            block('Louvre', (x+j*.5,12.23,4.7), (.11,.12,3.1), wood)
        # Cut a semicircular opening into each bay using a strip of masonry.
        verts = []
        for j in range(13):
            a = j*tau/24
            u = x + 1.46*cos(a)
            verts.extend([(u,11.93,5.33+1.46*sin(a)),(u,11.93,7.68)])
        mesh = bpy.data.meshes.new('Rounded opening')
        mesh.from_pydata(verts, [], [(j,j+1,j+3,j+2) for j in range(0,24,2)])
        mesh.materials.append(ochre)
        scene.collection.objects.link(bpy.data.objects.new('Arcade',mesh))
    for i in range(8):
        x = (i-3.5)*3.4
        block('Pier', (x,11.98,5.15), (.5,.55,4.98), ochre,.04)
        block('Capital', (x,11.89,5.33), (.68,.7,.19), ivory,.02)
    block('Cornice', (0,11.85,7.7), (24.7,1.6,.32), ivory,.06)
    block('Parapet', (0,12.04,8.06), (24.3,.52,.58), ochre,.04)
    palm_grove()


def florida_stand():
    """Split sea-green awnings, an Art Deco press box and terraced palms."""
    mint = paint('Sea glass','6dcabb')
    teal = paint('Louvres','147782')
    pink = paint('Coral pink','ff9276')
    for side in (-1,1):
        for i in range(3):
            x = side*(4.8+3.15*i)
            block('Column',(x,12.1,4.65),(.24,.24,4.4),ivory,.04)
            for j in range(-2,3):
                block('Striped sail',(x+j*.63,10.45,6.64),(.635,4.22,.19),
                      mint if j%2==0 else ivory,.04).rotation_euler.x = -.1
            block('Valance',(x,8.4,6.7),(3.15,.18,.38),teal,.05)
    block('Press box',(0,11.6,5.47),(7,2.6,5),pink,.16)
    for i in range(-3,4):
        block('Window',(i*.88,10.23,5.42),(.72,.19,1.48),dark,.05)
    for h in (4.4,6.38,7.45):
        block('Eyebrow',(0,11.36,h),(7.38,3,.18),ivory,.075)
    for i in range(-2,3):
        height=2.7-.54*abs(i)
        block('Crown fin',(i*.72,10.22,6.7+height/2),(.5,.46,height),ivory,.07)
    palm_grove()


def sunshine_stand(miami):
    """South Florida's suspended shade canopy or a Coachella Valley ridgeline."""
    palm_grove()
    glass = paint('Sky reflections', '199bb4' if miami else '407673')
    trim = paint('Fascia', 'ff763b' if miami else 'ebb448')
    wall = paint('Suites', '12556c' if miami else '285d52')
    block('Club level', (0,12.36,4.47), (29,.93,3.65), wall, .14)
    block('Ribbon', (0,11.8,4.04), (29,.19,.47), trim, .06)
    for i in range(-6,7):
        block('Box', (i*2.17,11.82,5.21), (1.95,.25,1.39), glass, .07)
    if miami:
        def cable(a,b,w):
            mid = (Vector(a)+Vector(b))*.5
            run = Vector(b)-Vector(a)
            beam = block('Roof stay',mid,(w,w,run.length),ivory,.03)
            beam.rotation_euler = run.to_track_quat('Z','Y').to_euler()

        for side in (-1,1):
            x = side*9.3
            block('Pylon',(x,12.44,8.35),(.48,.58,8.38),ivory,.07)
            block('Tip',(x,12.44,12.61),(.55,.63,.38),trim,.07)
            for i in range(4):
                cable((x,12.44,12.45),(side*(.35+4.65*i),7.61,8.24),.14)
                cable((x,12.44,12.45),(side*(.35+4.65*i),13.2,8.24),.13)
            for i in range(4):
                block('Upper deck',(side*(2.15+3.3*i),12,7),(.36,.53,2.1),ivory,.04)
        for i in range(-7,8):
            block('Canopy',(i*1.98,10.4,7.98),(1.92,5.98,.39),ivory,.06)
            block('Ribbon board',(i*1.98,7.43,7.56),(1.98,.28,.55),wall,.04)
            block('Arena light',(i*1.98,7.26,7.54),(1.44,.18,.25),ivory,.04)
    else:
        # Two faces per peak, like a folded scenic backdrop on the miniature.
        light = paint('Sandstone', 'f2ab6d')
        shade = paint('Sunset', 'b95c50')
        for i,h in enumerate((7.6,10.4,9.1,12.6,10.2,8.7,9.6)):
            x = (i-3)*3.7
            points = [(x-4.2,13,5),(x+.44,12.4,5),(x+4.2,13,5),(x-.53,13.5,h)]
            mesh = bpy.data.meshes.new('Ridgeline')
            mesh.from_pydata(points, [], [(0,1,3),(1,2,3)])
            mesh.materials.append(light)
            mesh.materials.append(shade)
            mesh.polygons[1].material_index = 1
            scene.collection.objects.link(bpy.data.objects.new('Peak',mesh))
        for i in range(-6,7):
            block('Sun shade',(i*2.17,11.27,6.45),(2.18,2.47,.28),ivory,.07).rotation_euler.x = .16
            block('Valance',(i*2.17,10.08,6.12),(2.18,.18,.36),wall,.04)


def us_clay_stand(charleston):
    """Two illustrated spring venues, sharing the existing four-row terrace."""
    glazing = paint('Sky glass', '337783' if charleston else '315e55')
    if charleston:
        palm_grove()
        navy = paint('Marine blue', '15355b')
        block('Stadium club',(0,12.44,4.98),(25.6,1.5,4.32),navy,.16)
        for i in range(-5,6):
            block('Skybox',(i*2.26,11.62,5.37),(2.08,.22,2.12),glazing,.05)
            block('Silver railing',(i*2.26,11.32,4.45),(2.26,.17,.15),ivory)
            # A scalloped roof with an upturned lip and exposed white ribs.
            z = 7.35 + .085*i*i
            block('Shade',(i*2.26,11,z),(2.28,4.72,.3),ivory,.07).rotation_euler.x = -.19
            block('Canopy trim',(i*2.26,8.71,z+.26),(2.28,.17,.39),navy,.04)
            block('Rib',(i*2.26,11,z+.2),(.13,4.78,.21),ivory,.04).rotation_euler.x = -.19
            block('Canopy post',(i*2.26,12.05,(z+6.3)/2),(.25,.26,z-6.3),ivory)
        return

    roof = paint('River Oaks tile', 'b24e34')
    plaster = paint('Warm plaster', 'f6dfb3')
    leaves = [paint('Oak', c) for c in ('385f3a','608137','85a343')]
    block('Clubhouse',(0,12.52,5.18),(21.4,2.45,4.76),plaster,.12)
    for i in range(-4,5):
        block('French doors',(i*2.28,11.2,5.73),(1.66,.22,2.62),glazing,.05)
        block('Glazing bar',(i*2.28,11.04,5.73),(.09,.12,2.62),ivory)
    for i in range(-10,11):
        block('Veranda shade',(i,10.21,6.87),(1,2.28,.2),dark if i%2 else ivory).rotation_euler.x = .32
    for side in (-1,1):
        block('Tile roof',(0,12.5+side*.89,7.91),(22.5,2.2,.4),roof,.08).rotation_euler.x = -side*.42
        x = side*12.85
        block('Oak trunk',(x,12,4),(.6,.6,7.6),wood,.1)
        for i in range(7):
            a = i*tau/6
            pos = (x+1.82*cos(a),12+1.48*sin(a),7.1+i%2) if i<6 else (x,12,9.34)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=2.18,location=pos)
            bpy.context.object.data.materials.append(leaves[i%3])
    block('Clock tower',(0,11.6,8.33),(3.62,2.94,3.6),plaster,.09)
    bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=3.23,depth=1.92,location=(0,11.6,11.05),rotation=(0,0,tau/8))
    bpy.context.object.data.materials.append(roof)
    for radius,y,material in ((1.34,10.05,dark),(1.13,9.96,ivory)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=radius,depth=.13,location=(0,y,8.58),rotation=(tau/4,0,0))
        bpy.context.object.data.materials.append(material)
    for side in (-1,1):
        block('Clock hand',(.32*side,9.83,8.82),(.16,.15,.97),dark).rotation_euler.y = side*.94


def palm_grove():
    leaf = [paint('Palm',c) for c in ('39815c','8ab548','60a540')]
    for side in (-1,1):
        for x,y,h in [(14*side,11.6,8.1),(14.38*side,6,5.2)]:
            bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=.41,radius2=.23,depth=h,location=(x,y,h/2))
            bpy.context.object.data.materials.append(wood)
            for i in range(10):
                a = i*tau/10 + side*.27
                length = 3.6-(i%2)*1.1
                verts = []
                for j in range(6):
                    t = j/5
                    r = length*t
                    half = .55*sin(t*tau/2)
                    z = h + (1.18+i%2)*sin(t*2.8)-1.1*t*t
                    for k in (-1,0,1):
                        verts.append((x+r*cos(a)-k*half*sin(a),y+r*sin(a)+k*half*cos(a),z-abs(k)*half*.64))
                mesh = bpy.data.meshes.new('Palm blade')
                mesh.from_pydata(verts, [], [(q,q+3,q+4,q+1) for j in range(5) for q in (j*3,j*3+1)])
                mesh.materials.append(leaf[i%3])
                scene.collection.objects.link(bpy.data.objects.new('Frond',mesh))


def east_asia_stand():
    """Five overlapping shell awnings above the rear terrace."""
    jade = paint('Pacific jade','16656a')
    pearl = paint('Porcelain','c4e6dc')
    red = paint('Vermilion','df4f32')
    block('Rear terrace',(0,12.23,3.65),(30,.34,1.25),jade,.06)
    for i in range(-2,3):
        x = i*5.85
        block('Canopy pier',(x,12.25,5.36),(.56,.55,3.18),jade,.06)
        # Each curved, ribbed petal springs from one pier and flares at its lip.
        for panel in range(6):
            verts = []
            for depth in range(9):
                v = depth/8
                for k in range(3):
                    u = (panel*2+k)/6-1
                    verts.append((x+u*(2.86+.40*v),12.85-v*(6-1.78*u*u),
                                  6.0+1.55*(1-u*u)+.96*v*v+.1*(k%2)))
            mesh = bpy.data.meshes.new('Folded shell')
            mesh.from_pydata(verts, [], [(k,k+3,k+4,k+1) for k in range(24) if k%3!=2])
            mesh.materials.append(jade if panel in (0,5) else (ivory if panel in (2,3) else pearl))
            shell = bpy.data.objects.new('Canopy petal',mesh)
            scene.collection.objects.link(shell)
            shell.modifiers.new('Rolled lip','SOLIDIFY').thickness = .15
        for side in (-1,1):
            block('Pennant',(x+side*2.48,11.94,4.78),(.56,.15,2.71),red,.04)
            block('Pennant fringe',(x+side*2.48,11.91,3.47),(.56,.18,.15),brass)


def japan_stand():
    """Autumn hard court with an open steel canopy and two ginkgo trees."""
    steel = paint('Indigo truss', '273f64')
    vermilion = paint('Red fascia', 'd94432')
    silver = paint('Roof skin', 'abc6ce')
    gold = [paint('Ginkgo', c) for c in ('de9222','f9ba24','ffd953')]
    for side in (-1,1):
        for end in (1.8, 11.6):
            block('Canopy pier', (side*end,12.3,5.8), (.45,.6,5.5), steel, .06)
        # Folded roof panels leave a central opening above the clock.
        for i in range(7):
            x = side*(2.5+i*1.75)
            block('Roof panel', (x,10.6,7.98), (1.76,6.3,.29), silver if i%2 else ivory,.05)
            block('Standing seam', (x,10.6,8.22), (.15,6.3,.25), ivory,.04)
            block('Brace', (x,7.53,7.17), (.18,.24,2.08), steel).rotation_euler.y = (-1)**i*.94
        block('Fascia', (side*7.75,7.4,6.58), (12.32,.31,.32), vermilion,.05)
        block('Tie beam', (side*7.75,7.4,7.87), (12.32,.31,.22), steel,.03)
        block('Trunk', (side*14.5,7.3,1.65), (.36,.36,3.5), dark,.06)
        for level in range(3):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.05-.36*level,
                location=(side*14.5,7.35,4.1+level*1.32))
            tree = bpy.context.object
            tree.name = 'Autumn ginkgo'
            tree.scale.z = .95+.24*level
            tree.data.materials.append(gold[level])
    block('Score tower', (0,8.1,6.67), (3.56,1.1,3.51), steel,.1)
    for radius, y, mat in ((1.42,7.47,ivory),(1.19,7.34,vermilion)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=radius, depth=.2,
            location=(0,y,6.93),rotation=(tau/4,0,0))
        bpy.context.object.data.materials.append(mat)
    block('Minute hand', (0,7.18,7.39), (.14,.12,.92), ivory)
    block('Hour hand', (.29,7.18,7.09), (.78,.12,.15), ivory).rotation_euler.y = -.5


def indoor_stand():
    """Section through a vaulted arena, open on the camera side."""
    navy = paint('Arena steel', '1e3158')
    glass = paint('Clerestory', '70adc2')
    lamp = paint('Light bank', 'fff4da')
    shader = lamp.node_tree.nodes['Principled BSDF']
    shader.inputs['Emission Color'].default_value = (1, .91, .75, 1)
    shader.inputs['Emission Strength'].default_value = 3
    bpy.ops.object.light_add(type='AREA', location=(0,6,7))
    fill = bpy.context.object
    fill.data.shape, fill.data.size, fill.data.size_y = 'RECTANGLE', 25, 3
    fill.data.energy = 1200
    fill.rotation_euler.x = .74
    block('Gallery', (0,12,4.94), (30,.42,4.5), navy, .1)
    for bay in range(-4,5):
        x = bay*3.28
        block('Glass suite', (x,11.71,5.43), (3.03,.24,1.94), glass, .08)
        block('Mullion', (x,11.53,5.43), (.12,.2,1.94), ivory)
        block('Gallery trim', (x,11.48,4.36), (3.23,.27,.2), brass)
    for x in (-15,-5,5,15):
        block('Pier', (x,12,3.37), (.42,.65,7.5), ivory, .07)
    # Faceted barrel vault with exposed steel ribs and lights along the cut edge.
    for i in range(12):
        a = (i-5.5)*.095
        x, z = 28*sin(a), 28*cos(a)-16.7
        for label,y,d,w,h,mat in (
            ('Roof panel',10,0,5,.34,navy if i%2 else glass),
            ('Trim',12.5,.24,.28,.26,ivory),
            ('Fascia',7.5,0,.3,.59,ivory),
            ('Track',7.4,-.55,.37,.54,navy),
        ):
            block(label,(x+d*sin(a),y,z+d*cos(a)),(2.68,w,h),mat,.04).rotation_euler.y = a
        for shift in (-.72,0,.72):
            block('Light bank',(x+shift*cos(a),7.12,z-.49-shift*sin(a)),
                  (.54,.28,.33),lamp,.07).rotation_euler.y = a


def clay_gallery():
    """Ochre clay and an arcaded gallery, inspired by the spring European stops."""
    stone = paint('Sandstone', 'e8bb82')
    shade = paint('Gallery shade', '264e55')
    copper = paint('Verdigris', '268782')
    petal = paint('Geraniums', 'd23d32')
    leaf = paint('Laurel', '448049')
    block('Gallery base', (0,12.4,1.65), (29.5,1.6,6.1), stone, .12)
    block('Upper loggia', (0,12.93,6.08), (29.5,.55,3.7), shade, .06)
    block('Cornice', (0,11.78,7.93), (29.9,3,.42), ivory, .1)
    block('Copper parapet', (0,11.78,8.24), (30,3.08,.24), copper, .07)
    for bay in range(-4,5):
        x = bay*3.2
        for segment in range(12):
            angle = (segment+.5)*tau/24
            brick = block('Arch voussoir', (x+1.6*cos(angle),11,6.10+1.6*sin(angle)),
                          (.47,1.44,.39), ivory if segment in (5,6) else stone, .03)
            brick.rotation_euler.y = tau/4-angle
        for i in (-1,0,1):
            block('Window box', (x+i*.79,10.28,4.78), (.82,.64,.48), leaf, .11)
            block('Flowers', (x+i*.79,10.21,5.05), (.63,.51,.22), petal, .09)
    for i in range(10):
        x = (i-4.5)*3.2
        block('Pier', (x,11,5.3), (.44,1.4,1.9), stone, .05)
        block('Capital', (x,11,6.08), (.7,1.55,.21), ivory, .04)
    for side in (-1,1):
        for y in (-6.3,-2.1,2.1,6.3):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,location=(side*15.13,y,2.72))
            tree = bpy.context.object
            tree.scale = (.82,.84,2.17)
            tree.data.materials.append(leaf)
        block('Flag pole', (side*13.6,11.8,9.65), (.12,.12,3.0), brass)
        block('Club flag', (side*13.6+1,11.8,10.58), (2,.13,1.08), copper, .03)


def moroccan_stand(coastal):
    """Two illustrated clay galleries, inspired by the colours of Rabat and Marrakech."""
    wall = ivory if coastal else paint('Rose plaster', 'dc7852')
    tile = paint('Glazed tile', '245db2' if coastal else '127565')
    shade = paint('Arcade recess', '193950' if coastal else '682e2c')
    rim = paint('Carved plaster', '89c8de' if coastal else 'f9cc85')
    bpy.ops.object.light_add(type='AREA', location=(-3,3,10))
    fill = bpy.context.object
    fill.data.shape, fill.data.size, fill.data.size_y = 'RECTANGLE', 25, 6
    fill.data.energy = 2300
    fill.rotation_euler = (Vector((0,11,5))-fill.location).to_track_quat('-Z','Y').to_euler()
    block('Upper gallery', (0,12.86,3.82), (25.8,2.55,8.05), wall, .12)
    block('Tiled sill', (0,11.25,4.24), (26.5,1,.4), tile, .08)
    for i in range(-3,4):
        x = i*3.55
        # A round head slightly wider than the jambs gives a horseshoe profile.
        for material, radius, y in [(rim,1.39,11.5),(shade,1.16,11.35)]:
            block('Opening', (x,y,5.4), (1.74*radius,.18,2.05), material)
            bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=radius, depth=.2,
                                                location=(x,y,6.22), rotation=(tau/4,0,0))
            bpy.context.object.data.materials.append(material)
        block('Balcony rail', (x,11,4.99), (3.55,.17,.16), brass, .04)
        for j in range(-3,4):
            block('Spindle', (x+.49*j,11,4.7), (.11,.11,.67), tile)
    if coastal:
        # Alternating deep blue and ivory canvas over the sea-facing gallery.
        for i in range(-14,15):
            cloth = tile if i%2==0 else ivory
            canopy = block('Canvas', (.9*i,10.48,7.85), (.91,3.43,.24), cloth, .04)
            canopy.rotation_euler.x = .21
            block('Valance', (.9*i,8.82,7.22), (.91,.18,.55), cloth, .08)
        for side in (-1,1):
            block('Roof lantern', (side*11,12.9,8.2), (3.5,2.7,1.95), wall, .08)
            bpy.ops.mesh.primitive_cone_add(vertices=4,radius1=2.78,radius2=.35,depth=1.63,
                                            location=(side*11,12.9,9.86),rotation=(0,0,tau/8))
            bpy.context.object.data.materials.append(tile)
    else:
        block('Cornice', (0,12.7,7.93), (26.4,3.18,.42), tile, .09)
        for i in range(-9,10):
            block('Parapet', (i*1.4,11.76,8.45), (.83,.55,.83), wall, .05)
        palm_grove()


def umag_stand():
    """Istrian cypresses, a shaded gallery and a red chequered valance."""
    sea = paint('Adriatic blue', '0077b7')
    red = paint('Chequer red', 'd73726')
    stone = paint('Limestone', 'f5dfa8')
    leaves = [paint('Cypress', '246348'), paint('Cypress tips', '418954')]
    for side in (-1,1):
        x = 13.25*side
        block('Garden bed', (x,10.7,3.15), (3.35,2.4,.65), stone, .15)
        for j,height in enumerate((3.9,5.6,4.7)):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,location=(x+(j-1)*1.06,10.83,3.42+height/2))
            tree = bpy.context.object
            tree.name = 'Coastal cypress'
            tree.scale = (.76,.78,height*.55)
            tree.data.materials.append(leaves[j%2])
    for i in range(-3,4):
        block('Column', (i*3.8,11.54,4.68), (.26,.26,3.8), stone, .04)
    for i in range(-3,3):
        x = (i+.5)*3.8
        block('Gallery window', (x,11.73,4.57), (3.69,.11,2.65), sea, .05)
        block('Window mullion', (x,11.6,4.57), (.09,.13,2.72), ivory)
        # A folded canopy, with its lower edge facing the players.
        for side in (-1,1):
            obj = block('Canvas roof', (x,10.28+side*1.39,6.48), (3.82,2.91,.19), ivory, .06)
            obj.rotation_euler.x = -side*.26
        for col in range(6):
            for row in range(2):
                tile = block('Chequer', (x+(col-2.5)*3.8/6,7.83+row*.61,6.32+row*.16),
                             (3.8/6,.64,.07), red if (row+col)%2 else ivory)
                tile.rotation_euler.x = .26


def doha_stand():
    """An illustrated West Bay skyline behind the Gulf sail canopies."""
    gulf_stand()
    claret, glass = paint('Claret', '932047'), paint('Blue glass', '319bb9')
    block('Skyline plinth', (0,13.43,-.86), (21,3.52,1.12), wood, .24)
    for i, height in enumerate((8.6,10.6,7.9,12.2,9.8,8.7,10.7)):
        x = (i-3)*2.86
        material = claret if i in (1,4) else glass
        block('Tower', (x,13.5,height/2-.32), (2.65,2.88,height), material, .35)
        for floor in range(7,int(height+.4)):
            block('Sunbreak', (x,13.5,floor), (2.72,2.93,.11), ivory, .05)
        block('Crown', (x,13.5,height-.29), (2.25,2.36,.29), brass, .12)
        if height>10:
            block('Spire', (x,13.5,height+.48), (.12,.12,1.52), brass)


def oceania_stand(city):
    """Cutaway stands with stylised city and roof motifs."""
    perth = city == 'perth'
    indigo = paint('Midnight steel', '163153')
    aqua = paint('Roof glass', '29a9be')
    gold = paint('Banksia', 'f5ab29')
    def beam(a, b, w, mat):
        a, b = Vector(a), Vector(b)
        obj = block('Truss', (a+b)/2, (w,w,(b-a).length), mat, .03)
        obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()

    block('Club level', (0,12,4.4), (29.6,1,2.6), indigo, .1)
    for i in range(-5,6):
        x = i*2.65
        block('Box window', (x,11.45,4.55), (2.36,.2,1.55), aqua, .06)
        block('Fascia', (x,11.3,3.65), (2.62,.3,.35), gold if perth else ivory, .035)
    if city == 'melbourne':
        # The two halves of the sliding roof frame the river skyline.
        glass = paint('Yarra blue', '1474b4')
        for i, height in enumerate((7,8,10,8.3,11,12.6,9.6,7.2,8.4,10,8,6.4)):
            x = (i-5.5)*2.25
            block('Skyline', (x,13,(height+5)/2), (2.12,1.7,height-5), glass if i%3 else indigo,.09)
            for floor in range(7,int(height)):
                block('Glass band', (x,12.11,floor), (1.86,.1,.23), aqua,.025)
            if i == 5:
                block('Gilded crown', (x,13,height), (2.12,1.7,.92), gold,.05)
                beam((x-.75,12.4,8),(x-.75,12.4,13.5),.24,ivory)
        for y in (7.4,11.8):
            beam((-15,y,6.15),(15,y,6.15),.38,indigo)
        for side in (-1,1):
            beam((side*14.5,7.4,6.15),(side*14.5,12,3.5),.32,indigo)
            for i in range(6):
                x = side*(5.1+i*1.8)
                z = 7.72-i*.23
                panel = block('Sliding leaf',(x,9.55,z),(1.88,5.6,.48),ivory,.11)
                panel.rotation_euler.y = side*.127
                beam((x,6.78,z-.26),(x,12.3,z-.26),.25,glass)
            beam((side*4.2,6.7,7.85),(side*15,6.7,6.46),.35,glass)
    elif city == 'brisbane':
        # Open trusses and a light, curved canopy above the upper boxes.
        mint = paint('River gum', '71b96f')
        for i in range(-6,7):
            x = i*2.3
            z = 9.1-2.5*(i/6)**2
            roof = block('Canopy bay',(x,10,z),(2.39,6.24,.32),ivory,.045)
            roof.rotation_euler.y = i*.06
            for y in (6.9,12.9):
                if i>-6:
                    for lift in (0,1.16):
                        beam((x-2.3,y,last+lift),(x,y,z+lift),.21,indigo)
                    beam((x-2.3,y,last),(x,y,z+1.16),.17,gold)
                beam((x,y,z),(x,y,z+1.16),.17,indigo)
            beam((x,6.9,z+.16),(x,12.9,z+.16),.17,aqua)
            last = z
        for side in (-1,1):
            beam((side*13.8,6.9,6.6),(side*14.4,11.9,3.6),.38,indigo)
            for i in range(3):
                x,y = side*(15.6+i*.33), 11-i*2.7
                h = (6,4,3)[i]
                beam((x,y,0),(x,y,h),.26,wood)
                for dx,dz,r in ((.5,0,1.18),(-.62,-.5,1.34),(0,1,1.09)):
                    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r,location=(x+dx,y,h+dz))
                    bpy.context.object.data.materials.append(mint if dz>=0 else dark)
    elif city == 'auckland':
        # A harbour skyline above two sail-like folds in the grandstand.
        jade = paint('Harbour green', '168573')
        for i,h in enumerate((6.7,8.2,9,6.5,7.7,8.4,7,9.4,7.2,8.1)):
            x = -13.2 + i*2.9
            block('Harbour skyline',(x,13.3,(h+5)/2),(2.55,2,h-5),indigo,.11)
            for j in range(6,int(h)):
                block('Light band',(x,12.24,j),(2.1,.16,.29),aqua,.025)
        for base,top,z,h,material in ((.8,.43,8,9,ivory),(.65,1.55,11.5,.85,indigo),
                                      (1.5,1.26,12.24,.66,aqua),(1.26,.52,12.81,.49,ivory),
                                      (.38,.13,14.2,2.6,indigo)):
            bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=base,radius2=top,depth=h,location=(2.8,13,z))
            bpy.context.object.data.materials.append(material)
        for i in range(4):
            x = -15+7.5*i
            mesh = bpy.data.meshes.new('Sail')
            mesh.from_pydata([(x,6,7),(x+7.5,6,7),(x+3.75,12,10.6),(x,12,6),(x+7.5,12,6)],[],
                             [(0,1,2),(3,0,2),(1,4,2)])
            mesh.materials.append(ivory)
            obj = bpy.data.objects.new('Canvas sail',mesh)
            scene.collection.objects.link(obj)
            obj.modifiers.new('Canvas edge','SOLIDIFY').thickness = .16
            beam((x,6,7),(x+7.5,6,7),.32,jade)
            beam((x+3.75,12,5),(x+3.75,12,11.15),.21,indigo)
            for side in (0,7.5):
                beam((x+side,6,7),(x+3.75,12,10.6),.17,jade)
    elif city == 'canberra':
        # A green stepped terrace and a four-leg flag mast recall Capital Hill.
        gum = paint('Gum leaves','45916b')
        lime = paint('Summit','96bb54')
        for j in range(3):
            block('Garden terrace',(0,13,5.5+j*.66),(26-j*4,2.8,.72),gum if j!=2 else lime,.15)
        block('Garden pavilion',(0,10.15,6),(20,4,.68),ivory,.13)
        for x in (-9,-4.5,0,4.5,9):
            beam((x,8.6,3.6),(x,8.6,6),.28,ivory)
        for x in (-5,5):
            for y in (10,14):
                beam((x,y,6),(0,12,11.75),.34,ivory)
        beam((0,12,11.4),(0,12,14.5),.23,indigo)
        block('Blue pennant',(1.55,12,13.45),(3,.14,1.7),indigo,.06)
        for x,y,z in ((-13,11,8),(12,10,7),(-10,12,7),(14,12,9)):
            beam((x,y,2),(x,y,z),.38,indigo)
            for side in (-1,0,1):
                bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1.32,location=(x+side,y-side*.36,z-abs(side)*1.25))
                crown=bpy.context.object
                crown.scale.z=1.7
                crown.data.materials.append(lime if side<0 else gum)
    elif city == 'hobart':
        # A layered, folded mountain silhouette behind the open stand.
        fern = paint('Tree line', '317364')
        mist = paint('Distant ridge', '739aa4')
        for layer, ridge in enumerate(((6,8,10,12,12.5,11.8,9,9.8,8.5,9.4,7,6),
                                       (6,7.5,7,8,8.5,7,6.6,8.1,7.4,7,6,5.5))):
            vertices, faces = [], []
            for i,h in enumerate(ridge):
                x, y = (i-5.5)*2.65, 14.4-1.3*layer
                vertices.extend([(x,y-1,4.9), (x,y+(i%2)*.85,h)])
                if i:
                    k = 2*i
                    faces.extend([(k-2,k,k+1),(k-2,k+1,k-1)])
            mesh = bpy.data.meshes.new('Ridge')
            mesh.from_pydata(vertices, [], faces)
            mesh.materials.append(fern if layer else mist)
            scene.collection.objects.link(bpy.data.objects.new('Foothills' if layer else 'Mount Wellington',mesh))
        for side in (-1,1):
            x = side*14.3
            beam((x,10,0),(x,10,10.7),.26,indigo)
            block('Light bank',(x,10,11),(3,.55,1.7),indigo,.12)
            for col in range(4):
                for z in (10.65,11.35):
                    block('Lamp',(x+(col-1.5)*.7,9.68,z),(.57,.18,.54),ivory,.06)
            for i in range(4):
                x,y = side*(15.5-i*.22), 11.2-i*1.65
                h = (6,4.6,5.3,3.3)[i]
                bpy.ops.mesh.primitive_cone_add(vertices=7,radius1=1.32,radius2=.09,depth=h,location=(x,y,h*.5))
                bpy.context.object.data.materials.append(fern if i%2 else dark)
    elif city == 'adelaide':
        # Cut away the front of the fabric roof to reveal the court and seats.
        copper = paint('Copper trim', 'c96837')
        for bay in range(4):
            start = -15 + bay*7.5
            vertices, faces = [], []
            for i in range(13):
                u = i/12
                for j in range(7):
                    v = j/6
                    vertices.append((start+u*7.5, 6+7*v, 8.7-1.55*sin(u*tau/2)+1.4*sin(v*tau/2)))
                    if i and j:
                        k = i*7+j
                        faces.append((k-8,k-1,k,k-7))
                    if i and j == 0:
                        beam(vertices[-8],vertices[-1],.26,copper)
            mesh = bpy.data.meshes.new('Tensioned fabric')
            mesh.from_pydata(vertices, [], faces)
            mesh.materials.append(ivory)
            canopy = bpy.data.objects.new('Canopy bay',mesh)
            scene.collection.objects.link(canopy)
            canopy.modifiers.new('Fabric edge','SOLIDIFY').thickness = .13
        for i in range(5):
            x = -15+i*7.5
            beam((x,12,2),(x,12,11.8),.32,indigo)
            beam((x,6,8.7),(x,12,11.8),.22,copper)
            beam((x,6,8.6),(x,12,5.4),.24,indigo)
            beam((x,6,8.7),(x,13,8.7),.34,indigo)
            block('Mast cap',(x,12,11.9),(.46,.46,.48),gold,.06)
    elif perth:
        # The changing pitch of the blue folds suggests the angular arena facade.
        cobalt = paint('Cobalt', '164bbc')
        blue = paint('Sky blue', '3893df')
        vertices, faces = [], []
        for i, height in enumerate((8,11.5,9,10.1,13,10.4,11.7,8.9,7.8)):
            x = -14.8 + i*3.7
            vertices.extend([(x,11.65,5.6), (x,10.5+i%2*2,height), (x,7.1,6.3+i%2)])
            if i:
                k = i*3
                faces.extend([(k-3,k,k+1),(k-3,k+1,k-2),(k-2,k+1,k+2),(k-2,k+2,k-1)])
                beam(vertices[k-1],vertices[k+2],.32,ivory)
                beam(vertices[k-2],vertices[k+2],.17,indigo)
                beam(vertices[k-3],vertices[k-1],.19,gold)
        mesh = bpy.data.meshes.new('Folds')
        mesh.from_pydata(vertices, [], faces)
        for mat in (indigo, cobalt, blue, aqua, gold):
            mesh.materials.append(mat)
        for face in mesh.polygons:
            face.material_index = (1,0,2,1,3,1,4,2,2,0,1,3,0,2,1,2)[face.index%16]
        canopy = bpy.data.objects.new('Folded blue canopy', mesh)
        scene.collection.objects.link(canopy)
        canopy.modifiers.new('Panel thickness','SOLIDIFY').thickness = .14
    else:
        sandstone = paint('Sandstone', 'eab47d')
        block('Harbour span', (0,12,5.9), (30,2.1,.58), indigo, .08)
        for side in (-1,1):
            for z,w,h in ((6.6,2.1,5.4),(9.56,2.45,.55),(10,1.9,.47)):
                block('Harbour pylon', (side*13.2,12,z), (w,2.6,h), sandstone,.09)
            block('Pylon inset', (side*13.2,10.7,8.1), (.95,.2,1.44), indigo,.03)
        for i in range(-6,7):
            x = i*2
            z = 11.5 - 5*(i/6)**2
            beam((x,12,6),(x,12,z),.16,indigo)
            if i>-6:
                for lift in (0,1.36):
                    beam((x-2,12,last+lift),(x,12,z+lift),.38,indigo)
                beam((x-2,12,last),(x,12,z+1.36),.18,indigo)
            last = z
        for i in range(-3,4):
            x = i*3.7
            for side in (-1,1):
                sail = block('Pleated awning',(x+side*.925,9.28,5.42),(2.13,4.3,.22),ivory,.08)
                sail.rotation_euler.y = side*.43
            beam((x,7.2,5.7),(x,11.5,5.7),.23,gold)


def hong_kong_stand():
    """Victoria Park, framed by the hills and a row of bright apartment towers."""
    jade = paint('Hillside', '246052')
    teal = paint('Glass', '319ba8')
    red = paint('Vermilion', 'db3825')
    stone = paint('Warm concrete', 'e1c190')
    block('Hill base', (0,14,-.86), (29,4.8,1.12), wood, .23)
    for x, z in ((-9,10),(-3,12.7),(5,11.4),(10,8.6)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, location=(x,14.7,1))
        hill = bpy.context.object
        hill.name = 'Wooded ridge'
        hill.scale = (6.4,2,z)
        hill.data.materials.append(jade)
    for i, height in enumerate((8,11,7,9,12.6,8,10,8,13.3,9)):
        x = (i-4.5)*2.78
        block('High rise', (x,13.14,height/2-.3), (2.54,2.1,height), stone if i%3 else teal, .09)
        for floor in range(5,int(height)):
            block('Window band', (x,12,floor), (2.23,.24,.65), teal if i%3 else ivory, .03)
        block('Roof plant', (x+.35,13,height), (1.2,1.25,.66), ivory, .05)
    for i in range(-5,6):
        x = i*2.68
        block('Sunshade', (x,10,5.7), (2.7,3.9,.24), red if i%2 else ivory, .06).rotation_euler.x = -.16
        block('Support', (x,11.75,4.12), (.2,.2,2.74), dark)


def rotterdam_stand():
    """A cutaway arena with a cable-stayed roof inspired by the Erasmus Bridge."""
    navy = paint('Steel truss', '143050')
    aqua = paint('Canal glass', '269994')
    gold = paint('Amber ribbon', 'ffae26')
    block('Skyboxes', (0,12,4.7), (29.9,.65,3.7), navy, .1)
    for i in range(-5,6):
        x = i*2.68
        block('Window', (x,11.63,4.98), (2.44,.2,1.95), aqua, .07)
        block('Amber fascia', (x,11.4,3.94), (2.64,.16,.31), gold)
        block('Roof panel', (x,10,6.75), (2.64,5.25,.32), navy, .05)
        block('Roof edge', (x,7.38,6.85), (2.66,.32,.59), ivory, .04)
        block('Light strip', (x,7.27,6.37), (2.22,.38,.34), gold, .05)
    def beam(a,b,w):
        axis = b-a
        obj = block('Roof stay', (a+b)/2, (w,w,axis.length), ivory, w*.21)
        obj.rotation_euler = axis.to_track_quat('Z','Y').to_euler()
    tip = Vector((-8,10,13.8))
    beam(Vector((-10,10,6.88)), tip, .81)
    beam(Vector((-14.3,10,6.88)), tip, .54)
    for i in range(9):
        beam(tip, Vector((-6+i*2.47,10,6.93)), .18)


def winter_arena(texas):
    """Open-front indoor cutaways. A folded Mediterranean roof and a Texas star."""
    navy = paint('Box gallery', '102850' if texas else '272351')
    window = paint('Court reflections', '5bafd2' if texas else '4bb9b9')
    trim = paint('Ribbon lights', 'ee4238' if texas else 'ffba41')
    roof = paint('Roof shell', 'b5cbdc' if texas else '28a7a0')
    block('Gallery', (0,12,5.03), (30,.85,4.72), navy, .14)
    for i in range(-6,7):
        x = i*2.27
        block('Suite', (x,11.51,5.18), (2.07,.19,1.93), window, .09)
        block('Ribbon', (x,11.31,3.95), (2.24,.19,.36), trim, .06)
        block('Lamp', (x,10.89,6.65), (1.62,.53,.39), ivory, .07)
    if texas:
        for side in (-1,1):
            for i in range(5):
                x = (4.7+i*2.3)*side
                block('Ribbed roof', (x,10,7.7), (2.23,5.7,.54), roof, .05)
                block('Navy fascia', (x,7.15,7.61), (2.3,.3,.65), navy)
                rail = block('Roof brace', (x,9.5,8.49), (.18,5.63,.22), ivory)
                rail.rotation_euler.x = .21
        block('Star board', (0,10,8.1), (7.69,2,6.42), navy, .38)
        star = bpy.data.meshes.new('Lone star')
        points = [(radius*sin(tau*i/10),y,8.04+radius*cos(tau*i/10))
                  for y in (8.73,9.03) for i in range(10) for radius in (1.18 if i%2 else 2.93,)]
        star.from_pydata(points, [], [tuple(reversed(range(10))),tuple(range(10,20))]+[
            (i,(i+1)%10,(i+1)%10+10,i+10) for i in range(10)])
        star.materials.append(ivory)
        scene.collection.objects.link(bpy.data.objects.new('Lone star', star))
        for side in (-1,1):
            block('End zone light', (side*14.87,0,2.44), (.48,16,.45), trim, .07)
    else:
        for i in range(-5,6):
            x = i*2.67
            z = 9.05 + 1.26*cos(i*.61)
            fin = block('Curved roof panel', (x,10,z), (2.88,6.4,.52), roof, .08)
            fin.rotation_euler.y = .28*sin(i*.61)
            edge = block('Sunlit edge', (x,6.8,z), (2.87,.33,.62), trim, .08)
            edge.rotation_euler.y = fin.rotation_euler.y
            block('Clerestory', (x,12,(z+6.7)/2), (2.67,.56,max(.2,z-6.84)), window)
        for side in (-1,1):
            for i in range(4):
                block('Facade fin', (side*(12+i*.9),10.7,4.6), (.36,1.42,4.32), ivory, .07)


def bastad_stand():
    """A seaside gallery in Swedish red, with striped awnings and a raised flag."""
    red, tile = paint('Falun red', 'b33729'), paint('Tile', '783525')
    blue, yellow = paint('Marine blue', '1160a2'), paint('Sunflower', 'ffcd12')
    glass = paint('Sea glass', '64bbc8')
    bpy.ops.object.light_add(type='AREA', location=(3,2,11))
    fill = bpy.context.object
    fill.data.shape, fill.data.size, fill.data.size_y, fill.data.energy = 'RECTANGLE', 22, 5, 3400
    fill.rotation_euler = (Vector((0,12,6))-fill.location).to_track_quat('-Z','Y').to_euler()
    block('Gallery footing', (0,13.1,-.86), (29.9,3,1.12), wood, .15)
    block('Timber gallery', (0,13.1,3.06), (28.7,3.1,6.7), red, .06)
    for i in range(-6,7):
        x = i*2.16
        block('Painted trim', (x,11.46,5.04), (1.74,.25,2.14), ivory, .03)
        block('Sea window', (x,11.29,5.04), (1.44,.17,1.84), glass)
        block('Mullion', (x,11.15,5.04), (.12,.14,1.86), ivory)
        block('Transom', (x,11.15,5.26), (1.44,.14,.11), ivory)
    block('Eave', (0,11.3,6.28), (29.5,.45,.3), ivory)
    for side in (-1,1):
        roof = block('Tiled roof', (0,13.12+side*1.02,7.02), (29.4,2.45,.24), tile, .055)
        roof.rotation_euler.x = -side*.57
        for i in range(9):
            block('Sun shade', (side*9.7+(i-4)*1.06,9.85,4.37), (1.06,3.15,.14),
                  blue if i%2 else ivory).rotation_euler.x = .22
        for x in (5.1,14.3):
            block('Shade post', (side*x,8.42,1.97), (.14,.14,4.02), ivory)
    block('Flagstaff', (-2,13,9.29), (.18,.18,4.78), ivory, .04)
    block('Swedish blue', (.07,13,10.25), (4.12,.11,2.56), blue)
    block('Nordic cross', (-.44,12.92,10.25), (.52,.08,2.56), yellow)
    block('Nordic cross', (.07,12.91,10.25), (4.12,.09,.52), yellow)


def alpine_stand(tyrol):
    """Timber balconies and spruce silhouettes for the two summer clay stops."""
    spruce, pine = paint('Blue spruce', '166450'), paint('New growth', '418256')
    larch, slate = paint('Larch', '80422b'), paint('Slate', '313947')
    glass, red = paint('Sky', '70b1cd'), paint('Scarlet', 'd12635')
    wall, roof = (ivory, spruce) if tyrol else (larch, slate)
    bpy.ops.object.light_add(type='AREA', location=(0,1,11))
    fill = bpy.context.object
    fill.data.shape, fill.data.size, fill.data.size_y, fill.data.energy = 'RECTANGLE', 23, 6, 3100
    fill.rotation_euler = (Vector((0,12,5))-fill.location).to_track_quat('-Z','Y').to_euler()
    block('Stone foundation', (0,13.1,-.86), (29.9,3,1.12), wood, .15)
    block('Lodge', (0,13.38,3.32), (20,3.48,7.2), wall, .06)
    block('Balcony', (0,11.5,4.14), (20.7,1.76,.4), larch, .07)
    block('Balcony rail', (0,10.74,5.22), (20.7,.23,.21), wood)
    for i in range(-16,17):
        block('Baluster', (i*.62,10.74,4.75), (.3,.24,.86), larch)
    for i in range(-3,4):
        x = 2.83*i
        block('Casement', (x,11.53,5.64), (1.86,.32,2.21), glass, .06)
        block('Glazing bar', (x,11.26,5.65), (.14,.16,2.23), ivory)
        block('Flower box', (x,10.57,5.06), (1.95,.38,.32), dark, .06)
        block('Geraniums', (x,10.5,5.37), (1.97,.48,.38), red, .12)
    for side in (-1,1):
        block('Long eave', (0,13.38+side*1.58,7.65), (21.5,3.81,.36), roof, .07).rotation_euler.x = -.51*side
        for j in range(2):
            x, y, h = side*(11.52+j*2.16), 13.9-j*1.16, 9.13-j*2.62
            block('Trunk', (x,y,.8), (.43,.43,2.3), larch)
            for tier in range(3):
                bpy.ops.mesh.primitive_cone_add(vertices=9, radius1=h*(.25-.046*tier),
                    depth=h*.49, location=(x,y,h*(.37+.2*tier)))
                bpy.context.object.data.materials.append(pine if tier==2 else spruce)
    if tyrol:
        block('Clock tower', (0,12.84,8.14), (3.6,3.9,4.8), ivory, .06)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=3.36,depth=3.66,
            location=(0,12.84,12.3), rotation=(0,0,tau/8))
        bpy.context.object.data.materials.append(spruce)
        for r,y,mat in ((1.36,10.86,brass),(1.13,10.78,dark)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=r, depth=.14,
                location=(0,y,8.8), rotation=(tau/4,0,0))
            bpy.context.object.data.materials.append(mat)
        for side in (-1,1):
            block('Hand', (side*.29,10.64,9.06), (.14,.1,.9), ivory).rotation_euler.y = side*.87
            for i in range(3):
                block('Bunting', (side*7.1,10.3,5.22-i*.54), (3.1,.18,.54), ivory if i==1 else red)
    else:
        block('Swiss pennant', (0,10.24,6.72), (4,.2,4), red, .08)
        block('Cross', (0,10.06,6.72), (.84,.16,2.8), ivory)
        for x in (-.91,.91):
            block('Arm', (x,10.06,6.72), (.98,.16,.84), ivory)
        for x in (-7,7):
            block('Chimney', (x,13.8,8.82), (1.16,1.12,3.4), ivory, .06)
            block('Cap', (x,13.8,10.51), (1.47,1.42,.34), slate, .04)


def alsace_stand():
    """Illustrated Alsatian timber gallery behind the clay court."""
    bpy.ops.object.light_add(type='AREA', location=(0,3,10))
    fill = bpy.context.object
    fill.data.shape, fill.data.size, fill.data.size_y = 'RECTANGLE', 24, 6
    fill.data.energy = 2700
    fill.rotation_euler = (Vector((0,11,5))-fill.location).to_track_quat('-Z','Y').to_euler()
    tile = paint('Slate tiles', '274556')
    glass = paint('Reflected sky', '6da4b2')
    timber = paint('Oak frame', '642f24')
    bloom = paint('Geraniums', 'c43249')
    block('Gallery', (0,12.86,3.38), (27,2.44,7.1), ivory, .09)
    block('Balcony', (0,11.5,3.92), (27.5,1.4,.43), timber, .08)
    block('Eaves', (0,12.5,7.12), (28,3.95,.6), tile, .1)
    for i in range(-4,5):
        x = i*3
        block('Upright', (x-1.42,11.55,5.46), (.21,.29,3.12), timber)
        block('French window', (x,11.52,5.43), (1.7,.28,2.2), glass, .04)
        block('Mullion', (x,11.3,5.46), (.14,.21,2.31), ivory)
        block('Transom', (x,11.26,5.8), (1.77,.19,.12), ivory)
        block('Window box', (x,11,4.34), (2.21,.58,.42), dark, .09)
        block('Flowers', (x,11,4.65), (2.08,.55,.31), bloom, .12)
    for x in (-9,0,9):
        # Closed triangular prisms behind the exposed trusses.
        mesh = bpy.data.meshes.new('Gable')
        mesh.from_pydata([(x+dx,y,z) for y in (10.8,14.08)
                          for dx,z in ((-3,6.86),(3,6.86),(0,10.86))], [],
                         [(0,1,2),(5,4,3),(0,3,4,1),(1,4,5,2),(2,5,3,0)])
        gable = bpy.data.objects.new('Gable', mesh)
        scene.collection.objects.link(gable)
        mesh.materials.append(ivory)
        block('King post', (x,10.67,8.72), (.27,.25,3.96), timber)
        block('Tie beam', (x,10.64,7.12), (6.49,.26,.31), timber)
        for side in (-1,1):
            block('Roof slope', (x+side*1.55,12.33,8.93), (5.58,4.18,.36), tile, .06).rotation_euler.y = side*.9273
            block('Diagonal brace', (x+side*.92,10.58,8.16), (.23,.21,2.84), timber).rotation_euler.y = side*.73


def kurpark_stand():
    """A garden pavilion for the German grass events, illustrated at miniature scale."""
    mint = paint('Copper roof', '23857c')
    glass = paint('Garden room glazing', '1b484a')
    hedge = paint('Linden', '4d8037')
    rose = paint('Geranium', 'd83b56')
    block('Garden room', (0,12.85,3.55), (27,2.2,7.26), glass, .09)
    block('Parapet', (0,11.49,4.3), (28,.61,.53), ivory, .07)
    for side in (-1,1):
        block('Gallery roof', (side*8.4,12.25,7.46), (11.7,3.48,.5), mint, .12)
        for i in range(5):
            x = side*(3.18+i*2.6)
            block('Portico', (x,11.42,5.73), (.41,.53,3.1), ivory, .04)
            block('Capital', (x,11.42,7.07), (.76,.72,.37), ivory, .04)
            if i<4:
                block('Window box', (x+side*1.3,11.1,4.76), (2,.59,.45), rose, .14)
        for i in range(4):
            y = 9-i*4.15
            h = 3.4+.68*(3-i)
            block('Trunk', (side*15.1,y,h/2), (.4,.4,h), wood)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,location=(side*15.1,y,h))
            tree=bpy.context.object
            tree.scale=(1.34,1.42,2.07)
            tree.data.materials.append(hedge)
    block('Clock tower', (0,12,5.1), (5.4,3.5,8.37), ivory, .16)
    block('Eaves', (0,12,9.13), (5.95,4.14,.35), brass, .08)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=(0,12,9.3))
    dome=bpy.context.object
    dome.scale=(2.92,2.08,2.36)
    dome.data.materials.append(mint)
    block('Finial', (0,12,11.86), (.23,.23,1.92), brass, .1)
    for r,y,mat in [(1.37,10.18,dark),(1.1,10.09,ivory)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=r,depth=.19,
            location=(0,y,7.15),rotation=(tau/4,0,0))
        bpy.context.object.data.materials.append(mat)
    for a in (-.96,1.1):
        block('Clock hand', (.39*sin(a),9.95,7.15+.39*cos(a)), (.16,.11,.89), dark).rotation_euler.y=a


def london_grass_stand(queens):
    """A brick pavilion or a roofed show court behind the shared lawn."""
    glass = paint('Gallery windows', '254756')
    if queens:
        brick = paint('Pavilion brick', 'a35238')
        tile = paint('Tiles', '694341')
        blue = paint('Balcony rail', '295485')
        block('Clubhouse', (0,13.2,3.58), (27,3.9,8.1), brick, .1)
        for side in (-1,1):
            roof = block('Pitched roof', (0,13.2+side*1.18,8.3), (27.8,2.9,.3), tile)
            roof.rotation_euler.x = -side*.54
            for x in (6.5,11.5):
                block('Chimney', (side*x,13.15,9.53), (.92,.82,2.3), brick, .05)
                block('Chimney cap', (side*x,13.15,10.7), (1.05,.95,.2), ivory)
        for i in range(-6,7):
            block('Stone reveal', (i*2.05,11.22,6.28), (1.48,.3,2.14), ivory)
            for side in (-1,1):
                block('Sash', (i*2.05+side*.31,11.04,6.3), (.48,.1,1.74), glass)
        block('Balcony', (0,10.45,4.84), (27.6,2.25,.28), ivory)
        block('Balcony rail', (0,9.39,5.24), (27.7,.22,.77), blue)
        block('Rail cap', (0,9.39,5.65), (27.8,.23,.1), ivory)
        for x in range(-12,13,3):
            block('Gallery post', (x,9.4,6.34), (.2,.2,2.44), ivory)
        block('Bay', (0,10.34,7.1), (4.9,2.45,5.1), brick, .08)
        for x in (-1.4,0,1.4):
            block('Bay window', (x,9.09,6.8), (1.1,.17,2.65), ivory)
            block('Bay glazing', (x,8.98,6.8), (.75,.13,2.25), glass)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=4, radius2=.65, depth=2.2, location=(0,10.35,10.6), rotation=(0,0,tau/8))
        bpy.context.object.data.materials.append(tile)
        block('Flagstaff', (0,10.35,12.9), (.11,.11,3.2), ivory)
        block('Pennant', (.93,10.35,14), (1.81,.09,1.05), blue)
        return

    roof = paint('Pale roof', 'dedfd6')
    violet = paint('Purple trim', '694680')
    block('Upper gallery', (0,12.4,3.75), (30.5,2,7.9), dark, .28)
    block('Press windows', (0,11.25,5.87), (29.4,.45,1.95), glass)
    block('Balcony fascia', (0,10.95,4.46), (30.1,.7,.84), violet)
    for i in range(-5,6):
        block('Window mullion', (2.9*i,10.96,5.97), (.16,.32,2.1), ivory)
    # The two folded ends leave an opening to the sky above the court.
    for side in (-1,1):
        block('End gallery', (side*15.4,4,3.64), (1.5,16.5,7.7), dark, .45)
        for i in range(5):
            x = side*(11.7+i*.98)
            block('Folded roof', (x,4.6,8.9-i*.15), (.94,18.1,.6), roof, .23)
            block('Fold seam', (x,4.6,9.24-i*.15), (.095,18,.095), ivory)
    block('Grandstand canopy', (0,10.8,7.98), (32.3,6.15,.65), roof, .31)
    for i in range(-4,5):
        x = i*2.55
        block('Roof rib', (x,10.65,8.52), (.18,6.7,.53), ivory, .08)
        block('Carriage', (x,7.45,8.27), (.6,.55,.74), dark, .14)
    for side in (-1,1):
        block('Planting', (side*10.7,7,.46), (5,.88,.92), dark, .2)
        for i in range(8):
            block('Flowers', (side*(8.67+.58*i),7,.95), (.53,.55,.4), violet if i%3 else ivory, .15)


def summer_stand():
    """Illustrated lawn tennis pavilion for the European grass swing."""
    clay = paint('Terracotta ridge', 'c65934')
    sage = paint('Louvres', '477966')
    glass = paint('Pavilion shade', '163f42')
    ochre = paint('Sun canvas', 'efb746')
    leaf = paint('Topiary', '568137')
    block('Pavilion', (0,12.1,3.1), (28,2.2,6.8), ivory, .10)
    block('Gallery', (0,10.7,4.85), (28.6,1.4,.32), sage, .06)
    for bay in range(-5,6):
        x = bay*2.45
        block('French door', (x,10.96,5.85), (1.83,.12,1.93), glass)
        block('Mullion', (x,10.85,5.85), (.10,.19,1.95), ivory)
        block('Gallery post', (x-1.22,10.09,5.85), (.20,.22,2.05), ivory)
        block('Box hedge', (x,10.04,5.22), (2.18,.49,.52), leaf, .10)
    for side in (-1,1):
        roof = block('Tile roof', (0,12+side*1.34,7.54), (29,3.08,.34), clay, .08)
        roof.rotation_euler.x = -side*.43
        x = side*13.2
        block('Flagstaff', (x,11.9,9.47), (.13,.13,3.1), brass)
        block('Pennant', (x+.86,11.9,10.56), (1.7,.09,.96), ochre, .03)
        for y in (-6,-3,0,3,6):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,location=(side*15.35,y,2.56))
            crown = bpy.context.object
            crown.scale = (.72,.83,1.62)
            crown.data.materials.append(leaf)
    for i in range(-17,18):
        awning = block('Striped awning', (i*.8,9.3,6.73), (.80,2.98,.16), ochre if i%2 else ivory)
        awning.rotation_euler.x = .19
    block('Ridge', (0,12,8.23), (29,.36,.32), clay, .09)


args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
target = args[1] if len(args)>1 else None
surfaces = (
    ('hard','286460','397fbd','397fbd','3574a1'), ('clay','ad5737','d77950','d77950','b65432'),
    ('green-clay','365249','6c8874','6c8874','32816e'), ('grass','33634a','88ad5e','779b4e','604778'),
    ('queens','437349','8dbd5c','76a54f','3569a3'), ('wimbledon','335941','99c467','82b357','426c4d'),
    ('asia','145a68','317bb9','347cb8','de533c'),
    ('japan','128789','225cac','2865b4','eb4d39'),
    ('indoor','1d3866','2487b4','2487b4','d75140'),
    ('canada','204275','3381b7','3381b7','cc303c'),
    ('mexico','178b96','275a99','275a99','ec6a39'),
    ('merida','108f8c','2473ad','2578b2','135f60'),
    ('south','aa4b30','e18051','df7446','1e8090'),
    ('buenos-aires','ac4827','e47942','de7142','2f90b5'),
    ('rio','ad452a','ea7d45','e0713f','ecb536'),
    ('montpellier','353277','487bda','487bda','ffaf3e'),
    ('frisco','11506e','167db7','167db7','df4545'),
    ('parks','376a56','4b9297','4b9297','518950'),
    ('gulf','30647a','398ccc','398ccc','942f4b'),
    ('indian-wells','287e67','304bb1','334fb8','47ab77'),
    ('miami','139891','2267bd','2569c2','5cdae2'),
    ('charleston','305748','759477','77977a','214678'),
    ('houston','904335','ae5446','b05648','175845'),
    ('florida','298d8e','2254ac','265ab2','ea775d'),
    ('gallery','ab482a','e16b3e','dd6537','287d79'),
    ('marrakech','a03e22','e3753d','e16b37','168678'),
    ('rabat','ae4b2a','d2693f','dc6f41','3569ae'),
    ('umag','ac4222','ed703b','e86835','1279b1'),
    ('doha','154a79','228abb','268bbb','9d1640'),
    ('adelaide','23397a','268ed5','268ed5','ed6d37'),
    ('auckland','137d70','1369ae','1476bb','44c6bd'),
    ('canberra','174877','2289c4','2087bc','ffd260'),
    ('hobart','146c77','197ac9','1877c1','4bd6c1'),
    ('brisbane','14528c','359ad4','3296cf','ecb331'),
    ('melbourne','1047a3','1b90ed','1c8ce8','38c3df'),
    ('perth','103b7f','248ae1','2385da','f0a728'),
    ('sydney','175067','218cce','2286c5','23abae'),
    ('hong-kong','116957','2366bc','286ac0','cf382d'),
    ('rotterdam','104f4a','148576','148576','eba424'),
    ('bastad','a54224','e97641','e46f3c','155991'),
    ('gstaad','92371f','e6763c','e16a32','4d8ab5'),
    ('kitzbuhel','a8421f','e7773b','d96432','246b59'),
    ('alsace','9c4323','df7245','da683e','2c777c'),
    ('rouen','974129','d76942','d1653e','335398'),
    ('kurpark','1b5d44','91bc55','76a549','155b64'),
    ('summer','367045','95ba55','79a64c','237275'),
)
if target and target not in {s[0] for s in surfaces}:
    raise ValueError('Unknown miniature '+target)
oceania = ('sydney','perth','brisbane','melbourne','adelaide','hobart','canberra','auckland')
base = set(scene.objects)
for name, outside, court, stripe, trim in surfaces:
    if target and target != name:
        continue
    for obj in set(scene.objects)-base:
        bpy.data.objects.remove(obj,do_unlink=True)
    for obj in base:
        if obj.name.startswith(('Parasol pole','Striped canopy')):
            obj.hide_render = obj.hide_viewport = name in ('indoor','rouen','rotterdam','montpellier','frisco',*oceania)
        if obj.name.startswith(('Stand footing','Terrace','Aisle step','Seat row','Seat back')):
            obj.hide_render = obj.hide_viewport = name == 'parks'
    if name == 'asia':
        east_asia_stand()
    if name == 'japan':
        japan_stand()
    if name == 'canada':
        canadian_stand()
    if name == 'mexico':
        mexican_stand()
    if name == 'merida':
        merida_stand()
    if name == 'south':
        southern_stand()
    if name == 'buenos-aires':
        palermo_stand()
    if name == 'rio':
        rio_stand()
    if name == 'parks':
        park_pavilion()
    if name == 'gulf':
        gulf_stand()
    if name in ('indoor','rouen'):
        indoor_stand()
    if name in ('marrakech','rabat'):
        moroccan_stand(name == 'rabat')
    if name == 'umag':
        umag_stand()
    if name == 'doha':
        doha_stand()
    if name in oceania:
        oceania_stand(name)
    if name == 'hong-kong':
        hong_kong_stand()
    if name in ('montpellier','frisco'):
        winter_arena(name == 'frisco')
    if name == 'rotterdam':
        rotterdam_stand()
    if name == 'bastad':
        bastad_stand()
    if name in ('gstaad','kitzbuhel'):
        alpine_stand(name == 'kitzbuhel')
    if name == 'alsace':
        alsace_stand()
    if name in ('miami','indian-wells'):
        sunshine_stand(name == 'miami')
    if name in ('charleston','houston'):
        us_clay_stand(name == 'charleston')
    if name == 'florida':
        florida_stand()
    if name == 'gallery':
        clay_gallery()
    if name == 'kurpark':
        kurpark_stand()
    if name == 'summer':
        summer_stand()
    if name in ('queens','wimbledon'):
        london_grass_stand(name == 'queens')
    if name in ('asia','japan','gulf','south','parks','canada','mexico','merida','indoor','summer','kurpark','alsace','rouen','gallery','florida','marrakech','rabat','umag','doha','hong-kong','rotterdam','bastad','gstaad','kitzbuhel'):
        camera.data.ortho_scale = 48
        camera.rotation_euler = (Vector((0,2.5,2.65))-camera.location).to_track_quat('-Z','Y').to_euler()
    if name in ('hong-kong','rotterdam','buenos-aires','rio','montpellier','frisco','miami','indian-wells','charleston','houston','queens','wimbledon',*oceania):
        camera.data.ortho_scale = 51
        camera.rotation_euler = (Vector((0,2.5,4.25))-camera.location).to_track_quat('-Z','Y').to_euler()
    if name in ('umag','doha','hong-kong','rotterdam','buenos-aires','rio','montpellier','frisco','miami','indian-wells','charleston','houston','queens','wimbledon',*oceania):
        bpy.ops.object.light_add(type='AREA', location=(3,0,10))
        fill = bpy.context.object
        fill.data.shape, fill.data.size, fill.data.size_y, fill.data.energy = 'RECTANGLE', 22, 5, 2900
        fill.rotation_euler = (Vector((0,11,5))-fill.location).to_track_quat('-Z','Y').to_euler()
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
    bpy.ops.wm.save_as_mainfile(filepath=args[0])
