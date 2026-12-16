"""Build the Atlas Command miniature kit with Blender 5.3.

blender -b --factory-startup --python-exit-code 1 -P scripts/atlas-models.py
Append -- /absolute/path/to/preview.png to render a contact sheet as well.

Coordinates below use the game's local axes (+Y up, +Z ahead). The editable
Blender scene is arranged for inspection. The runtime GLB puts all sixteen
models at the origin, with ground level at Y = 0 and largest extent = 1.
"""
import base64
import json
import math
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'art'
ART.mkdir(exist_ok=True)
GLB = ART / 'atlas-models.glb'
if not bpy.app.background:
    raise RuntimeError('Run this asset builder separately in Blender background mode.')
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Shared palette. Only TEAM vertices change color when a country changes hands.
TEAM, INK, STEEL, SILVER = '23b7ad', '223345', '4e6570', 'a7c1cb'
STONE, CREAM, GOLD, RED = 'e6ce9e', 'fcf1d5', 'f2ae43', 'cd593b'
GLASS, LIGHT, PINE, LEAF = '216083', '77cada', '226450', '72a350'
OLIVE, FIELD, WOOD, SKIN = '5e7653', '9ba667', '975435', 'c98b62'
COPPER, WATER, BRICK = '418f85', '3e97ab', 'b9714c'

mat = bpy.data.materials.new('Enamel')
if not mat.node_tree:
    mat.use_nodes = True
mat.use_backface_culling = True
shader = mat.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (1, 1, 1, 1)
shader.inputs['Roughness'].default_value = .74
paint = mat.node_tree.nodes.new('ShaderNodeVertexColor')
paint.layer_name = 'Paint'
mat.node_tree.links.new(paint.outputs['Color'], shader.inputs['Base Color'])


def circle(n, offset=0):
    for i in range(n):
        a = math.tau * (i / n) + offset
        yield math.cos(a), math.sin(a)


def rectangle(w, d, cut):
    x, z = w/2, d/2
    if not cut:
        return [(-x, -z), (x, -z), (x, z), (-x, z)]
    c = min(x*.9, z*.9, cut)
    return [(-x+c, -z), (x-c, -z), (x, -z+c), (x, z-c),
            (x-c, z), (-x+c, z), (-x, z-c), (-x, -z+c)]


def blender_coords(p):
    return p.x, -p.z, p.y


class Piece:
    """A collection of convex solids sharing one draw call."""
    def __init__(self, name, pivot=(0, 0, 0)):
        self.name = name
        self.pivot = Vector(pivot)
        self.points, self.faces, self.colors, self.children = [], [], [], []

    def joint(self, name, pivot):
        part = Piece(name, pivot)
        self.children.append(part)
        return part

    def solid(self, bottom, top, color):
        assert len(bottom) == len(top)
        n = len(bottom)
        pts = list(map(Vector, [*bottom, *top]))
        middle = sum(pts, Vector()) / (2*n)
        start = len(self.points)
        self.points.extend(pts)
        self.colors.extend([color] * (2*n))
        faces = [tuple(range(n)), tuple(range(n, 2*n))]
        for i in range(n):
            j = (i+1) % n
            faces.append((i, j, j+n, i+n))
        for face in faces:
            a, b, c = [pts[j] for j in face[:3]]
            if (b-a).cross(c-a).dot(a-middle) < 0:
                face = face[::-1]
            self.faces.append(tuple(start+j for j in face))

    def box(self, color, center, size, cut=0, taper=1, shift=(0, 0)):
        x, y, z = center
        w, h, d = size
        rim = rectangle(w, d, cut)
        self.solid([(x+u, y-h/2, z+v) for u, v in rim],
                   [(x+u*taper+shift[0], y+h/2, z+v*taper+shift[1])
                    for u, v in rim], color)

    def rod(self, color, start, end, r, end_r=None, sides=8):
        a, b = Vector(start), Vector(end)
        normal = (b-a).normalized()
        tangent = normal.orthogonal().normalized()
        bitangent = normal.cross(tangent)
        rim = [tangent*u + bitangent*v for u, v in circle(sides, math.pi/sides)]
        self.solid([a+p*r for p in rim], [b+p*(end_r or r) for p in rim], color)

    def disc(self, color, x, y, z, radius, height, taper=1, sides=8):
        self.rod(color, (x, y, z), (x, y+height, z), radius, radius*taper, sides)

    def wing(self, color, plan, y, thickness):
        self.solid([(x, y, z) for x, z in plan],
                   [(x, y+thickness, z) for x, z in plan], color)

    def to_mesh(self, origin, scale):
        me = bpy.data.meshes.new(self.name)
        me.from_pydata([blender_coords((p-origin)*scale) for p in self.points], [], self.faces)
        me.materials.append(mat)
        me.update()
        me.color_attributes.new('Paint', 'BYTE_COLOR', 'POINT')
        me.attributes.new('_TEAM', 'FLOAT', 'POINT')
        colors = me.color_attributes['Paint'].data
        team = me.attributes['_TEAM'].data
        for i, hex_color in enumerate(self.colors):
            colors[i].color_srgb = (*[v/255 for v in bytes.fromhex(hex_color)], 1)
            team[i].value = float(hex_color == TEAM)
        obj = bpy.data.objects.new(self.name, me)
        scene.collection.objects.link(obj)
        for child in self.children:
            sub = child.to_mesh(child.pivot, scale)
            sub.parent = obj
            sub.location = blender_coords((child.pivot-origin)*scale)
        return obj

    def finish(self):
        points = [*self.points, *(p for child in self.children for p in child.points)]
        lo, hi = [Vector([op(axis) for axis in zip(*points)]) for op in (min, max)]
        center = (lo+hi)/2
        center.y = lo.y
        return self.to_mesh(center, 1/max(hi-lo))


def soldier():
    m = Piece('soldier')
    for side, name in [(-1, 'leftLeg'), (1, 'rightLeg')]:
        x = side*.13
        leg = m.joint(name, (x, .71, 0))
        leg.box(OLIVE, (x, .45, 0), (.225, .55, .26), .04)
        leg.box(FIELD, (x, .39, .13), (.17, .14, .06), .02)
        leg.box(INK, (x, .14, .04), (.232, .22, .34), .045)
        leg.box(STEEL, (x, .03, .04), (.24, .06, .36), .04)
        m.rod(OLIVE, (side*.27, 1.18, 0), (side*.35, .906, .094), .125, .095)
        m.rod(TEAM, (side*.291, 1.118, .02), (side*.31, 1.048, .04), .132, .127)
        m.rod(FIELD, (side*.35, .906, .094), (side*.199, .96, .249), .102, .087)
        m.box(INK, (side*.172, .97, .26), (.156, .147, .15), .038)
    m.box(OLIVE, (0, 1, 0), (.464, .6, .335), .058, 1.16)
    m.box(FIELD, (0, 1.036, -.23), (.467, .48, .23), .043)
    m.box(STEEL, (0, .762, 0), (.52, .104, .39), .055)
    m.box(GOLD, (0, .763, .203), (.11, .077, .033))
    m.box(TEAM, (0, 1.237, .081), (.5, .099, .324), .065)
    m.box(SKIN, (0, 1.452, .013), (.442, .354, .427), .095)
    m.box(INK, (0, 1.499, .218), (.421, .118, .099), .039)
    for side in [-1, 1]:
        m.box(GLASS, (side*.094, 1.502, .27), (.147, .079, .02))
        # Field glasses held at chest height.
        m.rod(STEEL, (side*.073, .943, .254), (side*.073, 1.125, .331), .074)
        m.rod(INK, (side*.073, 1.115, .329), (side*.073, 1.158, .348), .085)
    m.disc(OLIVE, 0, 1.534, 0, .32, .093, .94, 10)
    m.disc(FIELD, 0, 1.627, 0, .301, .15, .657, 10)
    m.box(TEAM, (0, 1.628, .295), (.113, .122, .033))
    return m.finish()


def wheel(m, x, y, z, r, s):
    m.rod(INK, (x, y, z), (x+s*r*.65, y, z), r, sides=10)
    m.rod(SILVER, (x+s*r*.63, y, z), (x+s*r*.74, y, z), r*.53)


def truck():
    m = Piece('truck')
    m.box(STEEL, (0, .26, 0), (.72, .19, 1.93))
    for s in [-1, 1]:
        for z in [-.688, -.26, .682]:
            wheel(m, s*.323, .192, z, .204, s)
    m.box(OLIVE, (0, .418, 0), (.88, .137, 2), .042)
    m.box(FIELD, (0, .711, -.372), (.861, .514, 1.194), .053, .954)
    m.box(OLIVE, (0, .97, -.372), (.826, .066, 1.16), .053)
    for z in [-.834, -.374, .087]:
        m.box(TEAM, (0, .739, z), (.876, .54, .092))
    m.box(TEAM, (0, .612, .637), (.844, .347, .7), .053)
    m.box(GLASS, (0, .86, .604), (.814, .194, .617), .039, .89, (0, -.041))
    m.box(CREAM, (0, .991, .55), (.827, .086, .619), .038)
    m.box(INK, (0, .541, .995), (.454, .175, .047))
    for s in [-1, 1]:
        m.box(GOLD, (s*.325, .589, .994), (.135, .11, .061))
    return m.finish()


def tank():
    m = Piece('tank')
    for s in [-1, 1]:
        m.box(INK, (s*.424, .171, -.23), (.301, .324, 1.69), .136, 1.051)
        for i in range(5):
            x, z = s*.566, i*.297-.828
            m.rod(STEEL, (x, .164, z), (x+s*.045, .164, z), .147)
        m.box(OLIVE, (s*.449, .358, -.21), (.304, .101, 1.804), .055)
    m.box(OLIVE, (0, .378, -.173), (.997, .437, 1.706), .156, .875)
    m.box(TEAM, (0, .546, -.127), (.983, .047, 1.57), .131)
    m.box(FIELD, (0, .69, -.166), (.831, .36, .982), .144, .765)
    m.disc(OLIVE, -.104, .869, -.243, .208, .075)
    m.box(TEAM, (.139, .87, -.154), (.151, .066, .326), .024)
    m.rod(OLIVE, (0, .696, .131), (0, .744, 1.142), .089, .066)
    m.rod(STEEL, (0, .743, 1.121), (0, .749, 1.24), .087)
    return m.finish()


def jet():
    m = Piece('jet')
    for s in [-1, 1]:
        m.wing(SILVER, [(s*x, z) for x, z in [(.04, .482), (.864, -.36),
               (.869, -.61), (.08, -.405)]], .161, .067)
        m.wing(TEAM, [(s*x, z) for x, z in [(.652, -.127), (.862, -.34),
               (.865, -.599), (.653, -.54)]], .225, .017)
        m.wing(STEEL, [(s*x, z) for x, z in [(.062, -.459), (.5, -.746),
               (.515, -.932), (.077, -.866)]], .168, .058)
        m.box(TEAM, (s*.184, .351, -.708), (.079, .436, .428), .029, .412, (s*.078, -.139))
        m.rod(INK, (s*.119, .163, -.904), (s*.119, .163, -.609), .113, .127)
    m.rod(STEEL, (0, .179, -.773), (0, .184, .223), .246, .194)
    m.rod(SILVER, (0, .184, .222), (0, .174, 1.154), .198, .018)
    m.box(GLASS, (0, .35, .339), (.239, .169, .548), .084, .542, (0, -.04))
    m.box(LIGHT, (0, .419, .329), (.139, .034, .31), .041)
    return m.finish()


def helicopter():
    m = Piece('helicopter')
    m.box(OLIVE, (0, .437, .31), (.634, .486, 1.118), .207, .769)
    m.box(GLASS, (0, .498, .515), (.656, .251, .785), .193, .726, (0, -.043))
    m.box(FIELD, (0, .683, .231), (.482, .139, .641), .108, .836)
    m.rod(OLIVE, (0, .469, -.013), (0, .676, -1.18), .164, .054)
    m.box(TEAM, (0, .711, -1.141), (.089, .451, .196), .032, .561, (0, -.051))
    m.box(FIELD, (0, .656, -.939), (.515, .05, .159), .041)
    for s in [-1, 1]:
        m.rod(INK, (s*.27, .051, -.205), (s*.27, .051, .807), .033)
        for z in [.021, .578]:
            m.rod(STEEL, (s*.271, .04, z), (s*.146, .326, z), .032)
        m.box(TEAM, (s*.305, .436, .151), (.046, .336, .187))
    m.disc(INK, 0, .709, .255, .071, .161)
    r = m.joint('rotor', (0, .868, .255))
    r.box(STEEL, (0, .868, .255), (2.121, .036, .093))
    r.box(STEEL, (0, .868, .255), (.093, .036, 2.121))
    r.disc(GOLD, 0, .864, .255, .098, .05)
    return m.finish()


def ship():
    m = Piece('ship')
    hull = [(-.33, -.951), (.33, -.951), (.377, .448), (.109, 1.029),
            (-.109, 1.029), (-.377, .448)]
    m.solid([(x*.748, 0, z*.792) for x, z in hull], [(x, .244, z) for x, z in hull], INK)
    m.wing(TEAM, hull, .244, .071)
    m.wing(SILVER, [(x*.923, z*.976) for x, z in hull], .315, .046)
    m.box(CREAM, (0, .467, .119), (.476, .214, .728), .082, .925)
    m.box(GLASS, (0, .607, .274), (.481, .136, .269), .059, 1.073)
    m.box(CREAM, (0, .687, .274), (.553, .051, .301), .049)
    m.disc(TEAM, 0, .573, -.112, .116, .14)
    m.disc(STEEL, 0, .7, -.112, .12, .066)
    m.disc(INK, 0, .694, .241, .025, .273)
    m.box(RED, (0, .934, .244), (.191, .041, .042))
    m.disc(STEEL, 0, .35, -.6, .251, .034, sides=12)
    m.disc(GOLD, 0, .38, -.6, .191, .021, sides=12)
    m.disc(STEEL, 0, .395, -.6, .147, .017, sides=12)
    return m.finish()


def evergreen(m, x, y, z, h):
    m.disc(WOOD, x, y, z, h*.061, h*.453, sides=5)
    m.disc(PINE, x, y+h*.161, z, h*.289, h*.551, .142, 6)
    m.disc(LEAF, x, y+h*.462, z, h*.232, h*.54, .04, 6)


def tree():
    m = Piece('tree')
    evergreen(m, 0, 0, 0, 1)
    return m.finish()


def rock():
    m = Piece('rock')
    m.box(STEEL, (0, .258, -.114), (.826, .667, .653), .182, .596, (-.084, .136))
    m.box(SILVER, (.269, .129, .13), (.511, .377, .471), .131, .522, (.041, .032))
    m.box(STEEL, (-.13, .056, .31), (.43, .24, .341), .135, .559, (-.05, -.022))
    return m.finish()


def banner(m, x, y, z, h):
    m.disc(STEEL, x, y, z, h*.028, h)
    m.disc(GOLD, x, y+h, z, h*.051, h*.076, .63)
    wave = [(x+u*h, z+v*h) for u, v in [(0, 0), (.217, -.077), (.463, .036), (.629, -.012)]]
    for (x1, z1), (x2, z2) in zip(wave, wave[1:]):
        plan = [(x1, z1-.013*h), (x2, z2-.013*h), (x2, z2+.013*h), (x1, z1+.013*h)]
        m.wing(TEAM, plan, y+.619*h, .355*h)
        m.wing(GOLD, plan, y+.582*h, .041*h)


def flag():
    m = Piece('flag')
    banner(m, 0, 0, 0, 1)
    m.disc(INK, 0, 0, 0, .132, .076, .864)
    m.disc(GOLD, 0, .076, 0, .114, .04, .745)
    return m.finish()


def plinth(m, color=STONE):
    m.box(STEEL, (0, .043, 0), (2, .086, 1.67), .144)
    m.box(color, (0, .1, 0), (1.968, .041, 1.638), .131)


def city():
    m = Piece('city')
    plinth(m)
    # stepped skyline, rooftop gardens and narrow bands of reflected sky
    for i, (x, z, floors, w) in enumerate([(-.594, -.313, 4, .433),
            (.015, -.34, 7, .556), (.626, -.398, 5, .449),
            (-.317, .313, 3, .516), (.38, .229, 2, .538)]):
        height = .182*floors+.147
        m.box(CREAM if i != 1 else GLASS, (x, .121+height/2, z), (w, height, w), .016)
        for j in range(floors):
            m.box((GLASS, LIGHT, STEEL)[i%3], (x, .285+j*.182, z),
                  (w+.016, .107, w+.016))
        m.box(TEAM if i in (1, 3) else STEEL,
              (x, .146+height, z), (w+.05, .087, w+.05), .025)
        m.box(SILVER, (x-.028, .243+height, z+.021), (w*.571, .139, w*.441))
    m.disc(GOLD, .015, 1.66, -.34, .031, .357, .353)
    for x, z in [(-.738, .482), (.774, .6), (.107, .609)]:
        evergreen(m, x, .121, z, .436)
    return m.finish()


def industry():
    m = Piece('industry')
    plinth(m, SILVER)
    for x in [-.587, -.05]:
        m.disc(BRICK, x, .121, -.458, .181, .835, .752)
        for j in range(4):
            m.disc(CREAM if j%2 == 0 else RED, x, .956+.139*j, -.458,
                   .136-j*.01, .14, .928)
        m.disc(INK, x, 1.513, -.458, .072, .015)
    for x in [-.571, -.081, .409]:
        m.box(BRICK, (x, .371, .156), (.488, .5, .97))
        m.solid([(x+u, y, -.359) for u, y in [(-.267,.62), (.251,.62), (.251,.914)]],
                [(x+u, y, .671) for u, y in [(-.267,.62), (.251,.62), (.251,.914)]], STEEL)
        m.box(GLASS, (x, .446, .661), (.352, .15, .038))
    m.disc(TEAM, .599, .121, -.513, .263, .534)
    m.disc(CREAM, .599, .655, -.513, .263, .125, .553)
    return m.finish()


def pitched_roof(m, x, y, z, w, h, d):
    profile = [(y, z-d/2), (y+h, z), (y, z+d/2)]
    m.solid([(x-w/2, v, u) for v, u in profile],
            [(x+w/2, v, u) for v, u in profile], COPPER)


def rail():
    m = Piece('rail')
    plinth(m)
    m.box(CREAM, (0, .352, -.31), (1.535, .48, .642))
    for i in range(-3, 4):
        m.box(GLASS, (i*.208, .323, .023), (.121, .273, .052))
    pitched_roof(m, 0, .592, -.31, 1.664, .271, .796)
    m.box(BRICK, (-.441, .741, -.219), (.343, .652, .406))
    m.box(TEAM, (-.441, 1.188, -.219), (.419, .242, .469), .032, .242)
    m.rod(INK, (-.441, .864, -.03), (-.441, .864, .025), .147)
    m.rod(CREAM, (-.441, .864, .025), (-.441, .864, .045), .12)
    m.box(INK, (-.441, .901, .052), (.019, .074, .017))
    for i in range(-5, 6):
        m.box(WOOD, (.172*i, .143, .446), (.067, .043, .48))
    for z in [.31, .579]:
        m.box(STEEL, (0, .187, z), (1.976, .05, .036))
    m.box(INK, (.391, .246, .446), (.845, .092, .37), .045)
    m.box(TEAM, (.391, .397, .446), (.958, .217, .383), .063)
    m.box(GLASS, (.345, .538, .446), (.85, .124, .367), .063, .926, (-.038, 0))
    m.box(CREAM, (.307, .622, .446), (.831, .069, .358), .041)
    return m.finish()


def airport():
    m = Piece('airport')
    plinth(m, FIELD)
    m.box(STEEL, (0, .128, .377), (1.905, .033, .656))
    for i in range(-3, 4):
        m.box(CREAM, (i*.249, .151, .377), (.132, .011, .025))
    for s in [-1, 1]:
        for i in range(4):
            m.box(CREAM, (s*.86, .151, .197+i*.116), (.092, .011, .055))
    m.box(CREAM, (.322, .276, -.379), (.92, .336, .569))
    m.box(STEEL, (.322, .436, -.379), (.982, .145, .644), .038, .812)
    m.box(GLASS, (.322, .248, -.091), (.747, .245, .035))
    m.disc(STONE, -.526, .121, -.336, .208, .623, .631)
    m.disc(TEAM, -.526, .744, -.336, .14, .126, 1.94)
    m.disc(GLASS, -.526, .87, -.336, .271, .167, 1.16)
    m.disc(CREAM, -.526, 1.037, -.336, .341, .062)
    m.disc(RED, -.526, 1.099, -.336, .017, .219)
    m.box(CREAM, (.187, .224, .377), (.624, .103, .106), .049)
    m.wing(TEAM, [(.066, .121), (.156, .121), (.317, .374), (.156, .63),
                  (.066, .63), (.167, .374)], .204, .041)
    m.box(RED, (-.076, .304, .377), (.115, .136, .049), 0, .554, (-.04, 0))
    return m.finish()


def port():
    m = Piece('port')
    plinth(m, WATER)
    m.box(STONE, (-.38, .171, 0), (1.177, .098, 1.58), .12)
    for i, color in enumerate([RED, COPPER, GOLD, TEAM]):
        m.box(color, (-.63, .319, i*.341-.529), (.543, .214, .303))
    m.box(GLASS, (-.633, .533, -.188), (.541, .214, .303))
    m.disc(INK, -.094, .225, -.067, .181, .115)
    m.box(GOLD, (-.094, .71, -.067), (.196, .747, .213))
    m.box(GLASS, (-.094, .982, .07), (.182, .179, .104))
    m.box(GOLD, (.186, 1.136, -.067), (1.26, .144, .167))
    m.box(INK, (-.401, 1.12, -.067), (.211, .236, .267))
    m.rod(STEEL, (-.094, 1.496, -.067), (.75, 1.194, -.067), .021)
    m.rod(STEEL, (-.094, 1.496, -.067), (-.409, 1.194, -.067), .023)
    m.disc(GOLD, -.094, 1.18, -.067, .049, .336)
    m.disc(STEEL, .665, .562, -.067, .017, .53)
    m.box(TEAM, (.665, .433, -.067), (.268, .258, .557))
    return m.finish()


def university():
    m = Piece('university')
    plinth(m)
    m.box(CREAM, (0, .43, -.146), (1.552, .627, .83))
    m.box(STEEL, (0, .438, .299), (1.444, .531, .118))
    m.box(SILVER, (0, .173, .434), (1.692, .126, .522))
    for i in range(6):
        x = i*.282-.705
        m.disc(CREAM, x, .231, .451, .073, .514)
        m.disc(GOLD, x, .68, .451, .085, .076)
    m.box(TEAM, (0, .788, 0), (1.75, .112, 1.21))
    m.disc(CREAM, 0, .839, -.043, .471, .152, sides=12)
    m.disc(COPPER, 0, .99, -.043, .488, .189, .916, 12)
    m.disc(COPPER, 0, 1.179, -.043, .448, .161, .653, 12)
    m.disc(COPPER, 0, 1.34, -.043, .294, .103, .147, 12)
    m.disc(GOLD, 0, 1.442, -.043, .056, .128, .426)
    return m.finish()


def landmark():
    m = Piece('landmark')
    plinth(m, LEAF)
    m.box(STONE, (0, .184, 0), (1.59, .137, 1.163), .076)
    for x in [-.474, .474]:
        m.box(CREAM, (x, .798, 0), (.391, 1.1, .686))
        m.box(STONE, (x, .334, 0), (.469, .182, .762))
        m.box(GOLD, (x, 1.033, 0), (.427, .088, .733))
    m.box(CREAM, (0, 1.37, 0), (1.333, .269, .686))
    m.box(GOLD, (0, 1.498, 0), (1.474, .11, .772))
    m.box(STONE, (0, 1.607, 0), (1.416, .146, .692))
    for s in [-1, 1]:
        x = .283*s
        arc = [(x, 1.012), (x, 1.252), (0, 1.252), (x*.688, 1.153)]
        m.solid([(u, v, -.339) for u, v in arc], [(u, v, .339) for u, v in arc], CREAM)
    banner(m, 0, 1.678, 0, .64)
    return m.finish()


def check_export(objects):
    raw = GLB.read_bytes()
    length, = struct.unpack_from('<I', raw, 12)
    gltf = json.loads(raw[20:20+length])
    assert len(gltf['scenes'][0]['nodes']) == len(objects) == 16
    triangles = 0
    for node in gltf['nodes']:
        mesh = gltf['meshes'][node['mesh']]
        primitive, = mesh['primitives']
        assert {'COLOR_0', 'NORMAL', 'POSITION', '_TEAM'} <= primitive['attributes'].keys()
        triangles += gltf['accessors'][primitive['indices']]['count']//3
    print(f'Validated {len(objects)} models, {triangles:,} triangles, {len(raw):,} GLB bytes')
    encoded = base64.b64encode(raw).decode('ascii')
    (ROOT/'web'/'atlas-models.js').write_text(
        '// Generated by scripts/atlas-models.py. GLB embedded for offline file URLs.\n'
        f'window.AtlasModels="{encoded}";\n')


def showcase(objects):
    # Local X projects screen-right, local +Z points toward the viewer.
    for i, obj in enumerate(objects):
        u, v = (i%4-1.5)*1.55, (1.5-i//4)*1.16
        if i >= 12:
            v -= .17
        if 0 < i < 4:
            v += .14
        obj.location = (u, v*1.62, 0)
        obj.rotation_euler.z = .52
    bpy.ops.mesh.primitive_plane_add(size=30)
    floor = bpy.context.object
    floor.location.z = -.005
    ground = bpy.data.materials.new('Desk')
    if not ground.node_tree:
        ground.use_nodes = True
    surface = ground.node_tree.nodes.get('Principled BSDF')
    surface.inputs['Base Color'].default_value = (.039, .077, .129, 1)
    surface.inputs['Roughness'].default_value = .87
    ground.diffuse_color = (.039, .077, .129, 1)
    floor.data.materials.append(ground)
    bpy.ops.object.camera_add(location=(0, -10, 8.31))
    scene.camera = cam = bpy.context.object
    cam.rotation_euler = (Vector((0, 0, .353))-cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 6.98
    bpy.ops.object.light_add(type='SUN', location=(-2, -3, 7))
    sun = bpy.context.object
    sun.rotation_euler = (-sun.location).to_track_quat('-Z', 'Y').to_euler()
    sun.data.energy = 2.87
    sun.data.angle = .38
    sun.data.color = (1, .946, .87)
    bpy.ops.object.light_add(type='AREA', location=(2, 3, 4))
    fill = bpy.context.object
    fill.rotation_euler = (-fill.location).to_track_quat('-Z', 'Y').to_euler()
    fill.data.energy = 185
    fill.data.color = (.64, .84, 1)
    fill.data.size = 4
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.658, .715, .831)
    scene.view_settings.view_transform = 'Standard'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.max_bounces = 3
    scene.render.resolution_x = 1440
    scene.render.resolution_y = 1140
    scene.render.resolution_percentage = 100
    # The browser edition travels to another computer. Keep local filesystem
    # details out of the rendered PNG metadata.
    scene.render.use_stamp_filename = False
    scene.render.use_stamp_date = False
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                area.spaces.active.shading.color_type = 'VERTEX'
                area.spaces.active.region_3d.view_distance = 6.1
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ART/'atlas-models.blend'), compress=True)
    if '--' in sys.argv:
        scene.render.filepath = sys.argv[sys.argv.index('--')+1]
        bpy.ops.render.render(write_still=True)
    # Fit projected hulls to a 4x4 transparent texture atlas for the canvas
    # fallback and inspector cards. Keep the models and lights in real 3D.
    floor.hide_render = True
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = 768
    cam.data.ortho_scale = 6
    bpy.context.view_layer.update()
    right, up = cam.matrix_world.to_3x3().transposed()[:2]
    for i, obj in enumerate(objects):
        points = [part.matrix_world @ p.co - obj.location
                  for part in (obj, *obj.children) for p in part.data.vertices]
        x = [p.dot(right) for p in points]
        y = [p.dot(up) for p in points]
        scale = 1.5 * .91 / max(max(x)-min(x), max(y)-min(y))
        dx = 1.5*(i%4-1.5) - .5*scale*(min(x)+max(x))
        dy = 1.5*(1.5-i//4) - .5*scale*(min(y)+max(y))
        obj.scale = (scale, scale, scale)
        obj.location = Vector((0, 0, .353)) + dx*right + dy*up
    sheet = ROOT/'web'/'atlas-ui'/'pieces.png'
    sheet.parent.mkdir(exist_ok=True)
    scene.render.filepath = str(sheet)
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    objects = [build() for build in [soldier, tank, jet, ship, helicopter, truck, city, industry,
                                     rail, airport, port, university, tree, rock, flag, landmark]]
    bpy.ops.export_scene.gltf(filepath=str(GLB), export_texcoords=False, export_vertex_color='ACTIVE',
                              export_attributes=True, export_animations=False, export_yup=True)
    check_export(objects)
    showcase(objects)
