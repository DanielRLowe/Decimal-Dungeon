"""Original 3D scenery, airship and island miniatures for Atlas Command.
Run Blender in background mode with --factory-startup --python-exit-code 1
-P scripts/atlas-scenery.py. This only needs to run when changing the art.
"""
import base64
from math import pi, sin, cos, sqrt
from pathlib import Path
import runpy
import tempfile
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
kit = runpy.run_path(str(HERE / 'atlas-models.py'))
Piece, scene = kit['Piece'], kit['scene']
web = HERE.parent / 'web'
art = HERE.parent / 'art'
INK, NIGHT, BLUE, CORAL = '112039', '144060', '277fa6', 'd84232'
SEA, STAR, IVORY, FOAM = '139186', 'ffb332', 'fff5cc', 'd3eedf'
BROWN, OAK, LEAF, PINE = '93523c', 'c7823c', 'a2ce57', '307754'
TEAM = kit['TEAM']


def airship():
    m = Piece('aurora')
    # Stitched fabric panels follow a tapered airship envelope. Brass hoops
    # and a star on the flanks pick up the paper atlas's compass rose.
    sections = [(-1.72,.065),(-1.43,.31),(-1.11,.47),(-.81,.56),
                (-.55,.6),(.59,.6),(.87,.57),(1.18,.47),(1.45,.28),(1.56,.06)]
    def loop(z, radius, a):
        return (radius*cos(a), .94+radius*sin(a), z)
    for idx, ((za, ra), (zb, rb)) in enumerate(zip(sections, sections[1:])):
        for j in range(20):
            a, b = pi*(j-.5)/10, pi*(j+.5)/10
            paint = (IVORY, 'efce90')[j%2]
            if j in (0, 1, 9, 10, 11, 19):
                paint = (NIGHT, BLUE)[j%2]
            if j in (2, 8, 12, 18):
                paint = TEAM
            if j in (4, 6, 14, 16):
                paint = CORAL
            if idx in (0, 8):
                paint = STAR
            m.solid([(0, .94, za),loop(za,ra,a),loop(za,ra,b)],
                    [(0, .94, zb),loop(zb,rb,a),loop(zb,rb,b)], paint)
        if idx in (1, 3, 4, 6):
            m.rod(STAR, (0,.94,zb-.018), (0,.94,zb+.018), rb+.009, sides=20)
    for d in (-1, 1):
        m.rod(STAR, (d*.59,.94,0), (d*.625,.94,0), .232, sides=16)
        m.rod(NIGHT, (d*.625,.94,0), (d*.634,.94,0), .194, sides=16)
        for i in range(8):
            a = pi*i/4
            pts = [(0,.94),(.05*cos(a)+.065*sin(a), .94-.05*sin(a)+.065*cos(a)),
                   (sin(a)*(.26 if i%2==0 else .145), .94+cos(a)*(.26 if i%2==0 else .145))]
            for sign in (1,-1):
                u, v = pts[1]
                face = [pts[0], (sign*.05*cos(a)+.065*sin(a), .94-sign*.05*sin(a)+.065*cos(a)),pts[2]]
                m.solid([(d*.632,y,z) for z,y in face],[(d*.65,y,z) for z,y in face], STAR if sign>0 else IVORY)
        # Fins, suspension cables and twin propellers.
        m.wing(CORAL, [(d*.13,-.89), (d*.92,-1.52),(d*.9,-1.8),(d*.1,-1.5)],.915,.065)
        m.wing(STAR, [(d*.64,-1.34), (d*.76,-1.43),(d*.76,-1.752),(d*.64,-1.71)],.98,.012)
        for z in (-.51,.6):
            m.rod(BROWN, (d*.23,.27,z), (d*.43,.62,z*1.2), .017)
        m.rod(OAK,(d*.2,.24,.12),(d*.53,.24,.12),.04)
        m.rod(BLUE,(d*.51,.24,-.19),(d*.51,.24,.39),.101,.075)
        m.rod(STAR,(d*.51,.24,.39),(d*.51,.24,.46),.088,.024)
        blade = m.joint('propeller' + ('L' if d < 0 else 'R'),(d*.51,.24,-.23))
        blade.box(OAK,(d*.51,.24,-.23),(.055,.44,.027),.01)
        blade.rod(STAR,(d*.51,.24,-.195),(d*.51,.24,-.26),.048)
    profile = [(1.08,-.86),(1.67,-1.54),(1.67,-1.82),(1.02,-1.58)]
    m.solid([(-.045,y,z) for y,z in profile],[(.045,y,z) for y,z in profile],CORAL)
    m.box(STAR, (0,1.65,-1.68),(.115,.07,.31),.02)
    m.box(BROWN,(0,.11,.012),(.46,.21,1.45),.14,1.23)
    m.box(STAR,(0,.22,.04),(.57,.048,1.71),.165)
    m.box(NIGHT,(0,.305,.11),(.465,.154,1.405),.125)
    m.box(IVORY,(0,.389,.12),(.522,.044,1.52),.127)
    for i in range(6):
        m.box(FOAM, (0,.305,i*.18-.337),(.48,.092,.114))
    return m.finish()


def beacon():
    m = Piece('beacon')
    for y,r,h,paint,taper in [(0,.32,.14,NIGHT,.87),(.14,.28,.05,STAR,.93),
            (.19,.24,.25,IVORY,.85),(.44,.204,.23,TEAM,.85),(.67,.174,.22,IVORY,.85),
            (.89,.15,.085,NIGHT,1.45),(.969,.22,.06,STAR,1), (1.02,.15,.2,'fff298',1),
            (1.216,.216,.06,NIGHT,1),(1.276,.21,.186,TEAM,.09),(1.46,.039,.09,STAR,.25)]:
        m.disc(paint,0,y,0,r,h,taper,12)
    for i in range(6):
        m.disc(NIGHT,.148*cos(i*pi/3),1,.148*sin(i*pi/3),.014,.241,sides=5)
    m.box(NIGHT, (0,.27,.233),(.115,.225,.026))
    return m.finish()


def palm():
    m = Piece('palm')
    m.rod(BROWN, (0,0,0), (-.1,.52,0), .055,.042,6)
    m.rod(OAK, (-.1,.52,0), (0,.94,0), .042,.033,6)
    for i in range(9):
        angle = i*2*pi/9
        def leaf(x,y,z):
            return (x*cos(angle)+z*sin(angle), y, z*cos(angle)-x*sin(angle))
        p = [leaf(0,.95,0),leaf(.137,1.065,.25),leaf(0,.843+.18*(i%2),.5),leaf(-.137,1.065,.25)]
        m.solid(p, [(x,y+.028,z) for x,y,z in p], [PINE,LEAF,SEA][i%3])
    return m.finish()


def cottage():
    m=Piece('villa')
    m.box(IVORY,(0,.219,0),(.912,.426,.61))
    roof=[(-.373,.425),(0,.718),(.373,.425)]
    m.solid([(-.5,y,z) for z,y in roof],[(.5,y,z) for z,y in roof], 'c74d33')
    for x in (-.29,0,.29):
        m.box(BLUE if x else BROWN,(x,.19,.309),(.133,.152 if x else .37,.025))
        m.box(STAR,(x,.299,.333),(.172,.041,.073))
    m.box(BROWN,(-.317,.683,-.116),(.109,.31,.119))
    m.box(IVORY,(-.317,.831,-.116),(.14,.055,.14))
    return m.finish()


def windmill():
    m=Piece('mill')
    m.disc(IVORY,0,0,0,.317,.84,.61)
    m.disc(CORAL,0,.84,0,.289,.233,.09)
    m.box(NIGHT,(0,.132,.289),(.155,.271,.025))
    hub = (0,.779,.33)
    m.rod(NIGHT,(0,.779,.134),hub,.056)
    rotor = m.joint('vanes', hub)
    for i in range(4):
        a = pi*i/2
        def p(x,y): return (x*cos(a)+y*sin(a),.779+y*cos(a)-x*sin(a),.325)
        pts=[p(-.016,.117),p(.106,.153),p(.153,.632),p(-.016,.632)]
        rotor.solid(pts,[(x,y,z+.036) for x,y,z in pts], 'f3d07d')
        rotor.rod(BROWN, p(0,0),p(0,.67),.021)
    rotor.rod(STAR,(0,.779,.323),(0,.779,.405),.083)
    return m.finish()


def crate():
    m=Piece('parcel')
    m.box('db8638',(0,.4,0),(.99,.784,.99),.074)
    m.box('ffbd50',(0,.722,0),(1.01,.15,1.01),.068)
    m.box(IVORY,(0,.421,0),(.14,.817,1.023))
    m.box(IVORY,(0,.421,0),(1.023,.823,.14))
    m.rod(CORAL,(0,.452,.51),(0,.452,.554),.17)
    m.box(IVORY,(0,.452,.561),(.192,.05,.02))
    m.box(IVORY,(0,.452,.561),(.05,.192,.02))
    return m.finish()


def champion():
    # Jointed enamel game piece. Shoulder and hip pivots allow independent
    # swings, a running stride and a short victory salute in the web scene.
    m = Piece('champion')
    for d, side in [(-1,'L'), (1,'R')]:
        x=d*.135
        leg=m.joint('boot'+side,(x,.73,0))
        leg.box(NIGHT,(x,.47,-.01),(.227,.54,.241),.043)
        leg.box(TEAM,(x,.36,.125),(.169,.132,.065),.033)
        leg.box(INK,(x,.14,.055),(.24,.231,.36),.049)
        leg.box(OAK,(x,.044,.061),(.25,.071,.38),.042)
        arm=m.joint('glove'+side,(d*.315,1.21,0))
        arm.rod(TEAM,(d*.315,1.2,0),(d*.386,.96,.127),.144,.112)
        arm.box(IVORY,(d*.34,1.25,.008),(.242,.137,.279),.064)
        arm.rod(NIGHT,(d*.382,.965,.115),(d*.32,1.095,.33),.111,.085)
        arm.rod(STAR,(d*.346,1.073,.258),(d*.328,1.086,.305),.115,.103)
        arm.box(INK,(d*.31,1.106,.379),(.192,.197,.175),.043)
        arm.box(TEAM,(d*.31,1.106,.469),(.127,.133,.02),.024)
    m.box(TEAM,(0,1,0),(.471,.6,.36),.064,1.17)
    m.box(NIGHT,(0,.985,-.24),(.388,.49,.21),.041)
    m.box(INK,(0,.767,.01),(.535,.128,.4),.047)
    m.box(STAR,(0,.776,.209),(.13,.088,.043))
    m.box(IVORY,(0,1.246,.074),(.506,.09,.364),.063)
    m.box(STAR,(0,1.102,.197),(.155,.162,.036),.04)
    m.box('da9366',(0,1.467,.021),(.464,.36,.443),.075)
    m.box(INK,(0,1.512,.221),(.472,.149,.116),.043)
    for d in (-1,1):
        m.box('83e0f6',(d*.104,1.518,.278),(.149,.085,.021))
    m.disc(NIGHT,0,1.551,0,.337,.103,.93,12)
    m.disc(TEAM,0,1.647,0,.314,.164,.73,12)
    m.box(STAR,(0,1.65,.303),(.116,.129,.035),.023)
    return m.finish()


def train(car=False):
    m=Piece('carriage' if car else 'express')
    m.box(INK,(0,.23,0),(1.79,.16,.53),.07)
    m.box(CORAL,(0,.29,0),(1.87,.091,.56),.05)
    for z in [-1,1]:
        for x in [-.62,-.28,.29,.63]:
            m.rod(INK,(x,.154,z*.136),(x,.154,z*.304),.151,sides=12)
            m.rod(STAR,(x,.154,z*.303),(x,.154,z*.338),.089,sides=12)
            m.rod(CORAL,(x,.154,z*.328),(x,.154,z*.351),.051)
        m.rod('c6d2ce',(-.63,.18,z*.358),(.63,.18,z*.358),.029)
    if car:
        m.box(CORAL,(0,.52,0),(1.72,.421,.53),.055)
        m.box(IVORY,(0,.635,0),(1.712,.244,.55),.055)
        m.box(NIGHT,(0,.805,0),(1.778,.135,.609),.072,.91)
        m.box(STAR,(0,.395,0),(1.73,.051,.544),.026)
        for i in range(6):
            m.box(BLUE,((i-2.5)*.255,.632,0),(.182,.172,.556))
    else:
        m.box(CORAL,(-.524,.598,0),(.596,.593,.57),.055)
        m.box(IVORY,(-.524,.719,0),(.603,.268,.581),.015)
        m.box(NIGHT,(-.524,.905,0),(.716,.137,.681),.042,.913)
        m.box(STAR,(-.524,.832,0),(.719,.047,.674),.039)
        for x in (-.655,-.393):
            m.box(BLUE,(x,.707,0),(.194,.194,.593))
        m.rod(NIGHT,(-.237,.553,0),(.779,.553,0),.242,sides=16)
        for x in (-.174,.133,.642):
            m.rod(STAR,(x,.553,0),(x+.043,.553,0),.249,sides=16)
        m.disc(INK,.474,.708,0,.077,.267,1.58,12)
        m.disc(STAR,.474,.941,0,.132,.066,1,12)
        m.disc(SEA,-.013,.718,0,.104,.172,.918)
        m.disc(STAR,-.013,.881,0,.099,.047,.62)
        m.rod(CORAL,(.747,.553,0),(.799,.553,0),.229,sides=16)
        m.rod(STAR,(.798,.553,0),(.851,.553,0),.137,sides=12)
        m.rod(IVORY,(.848,.553,0),(.869,.553,0),.101,sides=12)
    return m.finish()


def observatory():
    m=Piece('observatory')
    m.disc(NIGHT,0,0,0,.648,.162,.932,16)
    m.disc(STAR,0,.131,0,.605,.074,1,16)
    m.disc('e1b77b',0,.187,0,.564,.536,.961,16)
    for i in range(12):
        a=i*pi/6
        x,z=sin(a),cos(a)
        m.rod(IVORY,(.55*x,.206,.55*z),(.53*x,.698,.53*z),.049)
        if not i:
            m.box(BROWN,(0,.345,.558),(.224,.348,.085))
        else:
            a+=pi/12
            m.rod(NIGHT,(.554*sin(a),.319,.554*cos(a)),(.542*sin(a),.61,.542*cos(a)),.051)
    m.disc(IVORY,0,.688,0,.584,.114,1.047,16)
    m.disc(STAR,0,.787,0,.625,.044,.97,16)
    for i in range(6):
        a=i*pi/12
        b=(i+1)*pi/12
        m.disc(SEA,0,.828+.535*sin(a),0,.558*cos(a),.54*(sin(b)-sin(a)),max(.04,cos(b)/cos(a)),16)
    m.disc(STAR,0,1.35,0,.145,.049,.417)
    m.rod(NIGHT,(.067,.943,.082),(.376,1.384,.599),.136,.161,12)
    m.rod(STAR,(.341,1.353,.538),(.423,1.466,.656),.196,sides=12)
    m.rod(BLUE,(.423,1.466,.656),(.433,1.48,.669),.131,sides=12)
    return m.finish()


def export():
    objects = [fn() for fn in (airship, beacon, cottage, windmill, palm, crate, champion, train, lambda: train(True), observatory)]
    with tempfile.TemporaryDirectory() as temp:
        path=Path(temp)/'kit.glb'
        bpy.ops.export_scene.gltf(filepath=str(path), export_texcoords=False, export_vertex_color='ACTIVE',
                                  export_attributes=True, export_animations=False, export_yup=True)
        blob=base64.b64encode(path.read_bytes()).decode()
        (web/'atlas-scenery.js').write_text('// Built offline by scripts/atlas-scenery.py\nwindow.AtlasScenery="'+blob+'";\n')
    return objects

objects=export()
for item in [objects[6], *objects[6].children]:
    item.hide_render=True
objects[6].location.x=7
for i,obj in enumerate(objects[7:]):
    obj.location.x=12+i*2

# Studio renders are a single transparent atlas. A beveled brass rim, real
# contact shadows, tiny scenery and a key light tie the different sets together.
def stage(i):
    m=Piece('island%02d'%i)
    water=i in (3,8)
    m.disc(INK,0,-.18,0,.933,.12,1.058,24)
    m.disc(STAR,0,-.107,0,.988,.046,1.01,24)
    m.disc(NIGHT,0,-.063,0,1,.056,.985,24)
    m.disc('36b8c9' if water else '70a752',0,-.015,0,.964,.053,.974,24)
    if water:
        for x,z in [(-.49,.55),(.58,-.58),(.33,.71),(.72,.18),(-.77,-.146)]:
            m.box(FOAM,(x,.043,z),(.146,.018,.018))
            m.box(FOAM,(x+.072,.043,z+.051),(.103,.018,.018))
    else:
        for j in range(0 if i==14 else 14):
            angle= j*.46
            x,z=.84*cos(angle),.84*sin(angle)
            if z<-.25 and i not in (1,2):
                kit['evergreen'](m,x,.035,z,.18+(j%4)*.08)
            elif j%3==0:
                m.disc('c1cf62',x,.037,z,.072,.034,.61,6)
            elif j%2==0:
                m.box('ffd273',(x,.077,z),(.045,.074,.047))
        if i in (1,2,9):
            m.box('c5b784',(0,.043,.09),(.79,.022,1.38),.076)
        if i==0:
            kit['banner'](m,-.61,.038,-.042,1.19)
    obj=m.to_mesh(Vector((0,0,0)),1)
    return obj

# Camera looks toward +Y and down, local +Z in game space faces it.
def pose(obj,x,z,h,size,angle):
    obj.location=(x,-z,h)
    obj.scale=(size,)*3
    obj.rotation_euler.z=angle

def studio():
    bpy.ops.object.camera_add(location=(0,-10,6.6))
    scene.camera=cam=bpy.context.object
    target=Vector((0,0,.502))
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'
    cam.data.ortho_scale=9.22
    bpy.context.view_layer.update()
    right, up=cam.matrix_world.to_3x3().transposed()[:2]
    for i,key in enumerate(('soldier','tank','jet','ship','city','industry','rail','airport','port','university','crate','beacon')):
        pieces=[stage(i)]
        obj=kit[key]() if key in kit else (objects[5] if i==10 else objects[1])
        size=[1.42,1.76,1.83,1.63,1.29,1.37,1.34,1.354,1.42,1.42,1.04,1.51][i]
        az=[.45,.81,.9,.79,.51,.47,.36,.57,.53,.49,.57,.5][i]
        pose(obj,0 if i!=0 else .19,0,.275 if key=='jet' else .044,size,az)
        pieces.append(obj)
        if key=='jet':
            obj.rotation_euler.x=-.193
            obj.rotation_euler.y=.21
        if key=='soldier':
            for dx in (-.365,.662):
                soldier=kit['soldier']()
                pose(soldier,dx,-.357,.043,1.02,.36)
                pieces.append(soldier)
        if i==11:
            pose(objects[4],-.533,.192,.04,.845,.29)
            pieces.append(objects[4])
        center=right*(i%4-1.5)*2.305 + up*(1.5-i//4)*2.305
        for ob in pieces:
            ob.location+=center
            bevel=ob.modifiers.new('Enamel edges','BEVEL')
            bevel.width=.009
            bevel.segments=2
            bevel.limit_method='ANGLE'
            bevel.angle_limit=.28
            bevel.harden_normals=True

    # One extra row for a high resolution side view.
    pose(objects[0],0,0,0,3.65,1.24)
    objects[0].rotation_euler.y=.012
    objects[0].location+=right*(-2.235)+up*(-3.775)
    pose(objects[2],0,0,0,1.64,.44)
    objects[2].location+=right*1.1525+up*(-3.4575)
    pose(objects[3],0,0,0,1.78,.24)
    objects[3].location+=right*3.4575+up*(-3.608)
    for loc, power, size, color in [
        ((-4,-8,10),1350,5,(1,.846,.644)), ((6,-5,6),740,6,(.56,.87,1)),
        ((1,6,8),1850,4,(1,.893,.62))]:
        bpy.ops.object.light_add(type='AREA',location=loc)
        light=bpy.context.object
        light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
        light.data.energy=power
        light.data.size=size
        light.data.color=color
    scene.world=bpy.data.worlds.new('Skylight')
    scene.world.color=(.45,.56,.74)
    scene.view_settings.view_transform='AgX'
    scene.view_settings.look='AgX - Medium High Contrast'
    scene.render.engine='CYCLES'
    scene.cycles.samples=24
    scene.cycles.max_bounces=3
    scene.render.resolution_x=scene.render.resolution_y=1536
    scene.render.resolution_percentage=100
    scene.render.film_transparent=True
    scene.render.use_stamp_filename=scene.render.use_stamp_date=False
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.image_settings.quality=96
    scene.render.filepath=str(web/'atlas-ui'/'islands.webp')
    bpy.context.preferences.filepaths.save_version=0
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                area.spaces.active.shading.color_type='VERTEX'
                area.spaces.active.region_3d.view_distance=9.5
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(art/'atlas-scenery.blend'),compress=True)
    bpy.ops.render.render(write_still=True)

    # Extra wide portraits for the two Great Projects.
    for obj in scene.objects:
        if obj.type=='MESH':
            obj.hide_render=True
    for i,obj in enumerate(objects[7:]):
        obj.hide_render=False
        pose(obj,0,0,.075, [1.71,1.46,1.55][i],[-.28,-.28,-.37][i])
        obj.location+=right*[-1.18,-2.806,1.891][i]+up*[-.217,.024,-.092][i]
        bevel=obj.modifiers.new('Enamel edges','BEVEL')
        bevel.width=.006
        bevel.segments=2
    for i,x in enumerate((-1.915,1.88)):
        base=stage(14+i)
        base.location+=right*x+up*(-.096)
        base.scale=(1.829 if not i else 1.27,.99,.853)
    track=Piece('display_track')
    for i in range(-8,9):
        track.box(BROWN,(i*.166,.034,0),(.096,.066,.748))
    for z in (-.193,.193):
        track.box(INK,(0,.075,z),(3.323,.053,.06))
        track.box('bbc4cb',(0,.11,z),(3.323,.032,.063))
    rails=track.to_mesh(Vector((0,0,0)),1)
    pose(rails,0,0,.01,1,-.28)
    rails.location+=right*(-1.96)+up*(-.147)
    cam.data.ortho_scale=7.64
    scene.render.resolution_x=1536
    scene.render.resolution_y=480
    scene.render.filepath=str(web/'atlas-ui'/'wonders.webp')
    bpy.ops.render.render(write_still=True)

studio()
