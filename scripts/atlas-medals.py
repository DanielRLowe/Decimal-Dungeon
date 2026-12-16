"""Blender 5.3. Four-by-three sheet of original embossed command icons.
blender -b --factory-startup --python-exit-code 1 -P scripts/atlas-medals.py
"""
from pathlib import Path
from math import pi, sin, cos, radians
import bpy
from mathutils import Vector

if not bpy.app.background:
    raise RuntimeError("Build medals in background mode.")
bpy.ops.wm.read_factory_settings(use_empty=True)
home = Path(__file__).resolve().parents[1]
scene = bpy.context.scene
tau = 2*pi
centre=Vector((0,0,0))

def enamel(name,pigment,metal=.27):
    mat=bpy.data.materials.new(name)
    if not mat.node_tree:mat.use_nodes=True
    rgb=[(c/255)**2.2 for c in bytes.fromhex(pigment)]
    shader=mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs['Base Color'].default_value=(*rgb,1)
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=.32
    mat.diffuse_color=(*rgb,1)
    return mat

gold=enamel('Gilt','e99e28',.67)
shine=enamel('Champagne','ffe182',.53)
brass=enamel('Bronze','945020',.51)
ivory=enamel('Parchment','fff3d7',.13)
ink=enamel('Carbon','101922')
blue=enamel('Indigo','1c3753')
teal=enamel('Malachite','159988')
mint=enamel('Emerald','42e4bf')
red=enamel('Vermilion','df4233')
rose=enamel('Brick','962541')
steel=enamel('Pewter','9ac4ce',.47)
sky=enamel('Cerulean','478eca')
leather=enamel('Umber','60322a')
cream=enamel('Sand','e3b368')
glass=enamel('Crystal','68bce0',.13)

def tile(i):
    global centre
    centre=Vector(((i%4-1.5)*2.25,(1-i//4)*2.25,0))

def finish(ob,m,edge=0):
    ob.location+=centre
    ob.data.materials.append(m)
    if edge:
        bevel=ob.modifiers.new('Engraved edge','BEVEL')
        bevel.segments=3
        bevel.width=edge
        bevel.limit_method='ANGLE'
        bevel.harden_normals=True
        ob.modifiers.new('Facet normals','WEIGHTED_NORMAL')
    return ob

def prism(m,poly,z,depth=.086,edge=.025):
    a=len(poly)
    area=sum(poly[i][0]*poly[(i+1)%a][1]-poly[i][1]*poly[(i+1)%a][0] for i in range(a))
    if area<0:poly=poly[::-1]
    verts=[(x,y,h) for h in (z-depth/2,z+depth/2) for x,y in poly]
    faces=[list(reversed(range(a))),list(range(a,a*2))]
    faces+=[(i,(i+1)%a,a+(i+1)%a,a+i) for i in range(a)]
    geo=bpy.data.meshes.new('Stamp')
    geo.from_pydata(verts,[],faces)
    geo.update()
    ob=bpy.data.objects.new('Die',geo)
    scene.collection.objects.link(ob)
    return finish(ob,m,edge)

def bar(m,x,y,z,w,h,d=.087,a=0,edge=.023):
    return prism(m,[(x+i*w*cos(a)-j*h*sin(a),y+i*w*sin(a)+j*h*cos(a))
        for i,j in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]],z,d,edge)

def disc(m,x,y,z,r,h=None,d=.089,edge=.018):
    return prism(m,[(x+r*cos(t*tau/40),y+(h or r)*sin(t*tau/40)) for t in range(40)],z,d,edge)

def gem(m,x,y,z,r,h=None,d=None,a=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=14,radius=1,location=(x,y,z))
    ob=bpy.context.object
    ob.scale=(r,h or r,d or r)
    ob.rotation_euler.z=a
    for face in ob.data.polygons:face.use_smooth=True
    return finish(ob,m)

def ring(m,x,y,z,r,b):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=b,major_segments=48,minor_segments=12,location=(x,y,z))
    return finish(bpy.context.object,m)

def star(m,x,y,z,r,n=5):
    pts=[(x+sin(i*pi/n)*r*(.456 if i%2 else 1),y+cos(i*pi/n)*r*(.456 if i%2 else 1)) for i in range(2*n)]
    prism(m,pts,z,.15,.026)
    for i in range(0,2*n,2):
        prism(shine,[pts[i],pts[i+1],(x,y)],z+.076,.009,0)

def wreath():
    for sign in (-1,1):
        for i in range(6):
            t=.2+i*.316
            x,y=sign*.856*sin(t),-.856*cos(t)
            gem(gold,x,y,.025,.105,.196,.08,sign*(.37-t*.23))
            if i<5:gem(shine,x-sign*.1,y+.108,.045,.077,.149,.059,-sign*.61)

tile(0)
# Laurel cup with a red star.
for i in [-1,1]:ring(gold,i*.521,.32,0,.317,.081)
bar(leather,0,-.79,0,1.17,.275,.27,edge=.05)
bar(gold,0,-.68,.16,1.06,.118)
bar(shine,0,-.804,.18,.61,.19)
bar(gold,0,-.417,0,.254,.57,.2)
prism(gold,[(-.68,.692),(-.48,.036),(-.22,-.24),(0,-.37),(.22,-.24),(.48,.036),(.68,.692)],.099,.19,.063)
bar(shine,0,.691,.17,1.46,.173,.18,edge=.06)
star(rose,0,.26,.27,.34)

tile(1)
# Banking hall
for i in (-.7,-.237,.237,.7):
    bar(ivory,i,-.136,.07,.235,1.056,.23,edge=.051)
    for z in (-.61,.32):bar(gold,i,z,.115,.341,.174,.21,edge=.028)
bar(ink,0,-.804,.03,1.95,.24)
bar(shine,0,-.758,.12,1.82,.194)
bar(cream,0,.376,.073,1.87,.131)
prism(shine,[(-1.015,.399),(0,1.024),(1.015,.399)],.14,.14)
prism(blue,[(-.7,.48),(0,.888),(.7,.48)],.225)
gem(gold,0,.632,.29,.117)

tile(2)
# Command shield
wreath()
crest=[(0,.982),(.79,.676),(.677,-.249),(.4,-.639),(0,-.967),(-.4,-.639),(-.677,-.249),(-.79,.676)]
prism(gold,crest,.045,.177,.052)
prism(teal,[(x*.855,y*.846) for x,y in crest],.157,.156,.047)
prism(blue,[(0,.808),(.64,.545),(.544,-.19),(.316,-.532),(0,-.737)],.23)
star(shine,0,.119,.283,.524)

tile(3)
# Citizens
for x,y,mat,hair in [(-.57,.04,sky,leather),(.57,.04,red,ink),(0,-.23,teal,brass)]:
    z=.07 if x else .48
    gem(mat,x,y-.314,z,.464,.473,.282)
    bar(shine,x,y-.057,z+.102,.45,.19,.18)
    gem(hair,x,y+.412,z,.378,.419,.29)
    gem(cream if x<0 else ivory,x,y+.321,z+.082,.314,.369,.324)
    gem(hair,x-.064,y+.603,z+.199,.309,.139,.157,.32)
    for d in [-1,1]:
        gem(ink,x+d*.116,y+.331,z+.379,.021,.045,.032)
    prism(shine,[(x-.078,y-.01),(x+.078,y-.01),(x,y-.207)],z+.288)

tile(4)
# The Aurora
prism(red,[(-.459,.286),(-.94,.725),(-1.012,.683),(-.875,.13),(-1,-.312),(-.513,-.079)],0)
gem(blue,.073,.111,.073,.957,.54,.441)
gem(ivory,.061,.18,.089,.924,.452,.447)
gem(red,.055,.344,.193,.813,.299,.398)
gem(teal,.063,.037,.17,.916,.215,.445)
bar(brass,.117,-.459,.087,.87,.269,.367,edge=.077)
bar(shine,.112,-.424,.27,.69,.124)
disc(gold,.076,.105,.605,.235)
star(ivory,.076,.105,.667,.2,4)

tile(5)
bar(gold,0,0,0,1.986,1.422,.146,edge=.059)
bar(cream,0,0,.1,1.823,1.291)
prism(ivory,[(-.885,-.628),(0,.11),(.885,-.628)],.164)
prism(shine,[(-.985,.688),(.985,.688),(0,-.195)],.235)
prism(ivory,[(-.883,.663),(.883,.663),(0,-.123)],.267)
disc(rose,0,-.095,.313,.334)
disc(red,0,-.094,.385,.27)
star(shine,0,-.087,.449,.172)

tile(6)
# Practice abacus
for i,y in enumerate([-.48,0,.48]):
    bar(shine,0,y,0,1.68,.091)
    for j in range(4):
        x=-.613+j*.277+(.398 if j>i else 0)
        gem([red,teal,gold][i],x,y,.064,.137,.219,.139)
for x in (-.93,.93):bar(brass,x,0,.1,.194,1.76,.2,edge=.055)
for y in (-.821,.821):bar(shine,0,y,.087,2.03,.15,.21)

tile(7)
# Academic cap and book
for m,y,z in [(rose,-.679,.032),(teal,-.447,.17)]:
    bar(m,-.074,y,z,1.52,.279)
    bar(ivory,.027,y,z+.05,1.33,.147)
bar(blue,0,.175,.156,1.185,.698,.235)
bar(gold,0,-.127,.28,1.245,.142)
prism(ink,[(-1,.454),(0,.954),(1,.454),(0,-.021)],.308,.219)
prism(sky,[(-.925,.492),(0,.895),(.925,.492),(0,.062)],.447)
gem(shine,0,.48,.541,.123)
bar(shine,.711,.027,.512,.104,.738)
gem(gold,.711,-.322,.526,.103,.223,.104)

tile(8)
# Folding map and pencil
for i,x in enumerate([-.6,0,.6]):
    y=-.13 if i==1 else .12
    prism(ivory if i!=1 else cream,[(x-.3,-.74+y),(x-.3,.742+y),(x+.3,.742-y),(x+.3,-.74-y)],.04)
bar(teal,-.455,.105,.128,.289,.783,a=.449)
bar(blue,-.109,.072,.122,.579,.192,a=-.258)
bar(gold,.31,.02,.291,.282,1.825,.142,a=-.723)
bar(red,.864,.61,.332,.285,.24,.149,a=-.723)
prism(ink,[(-.24,-.388),(-.398,-.748),(-.017,-.565)],.268)

tile(9)
bar(shine,-.693,0,.02,.138,1.92,.153)
gem(gold,-.695,.876,.041,.121)
prism(red,[(-.632,.734),(.11,.894),(.863,.689),(.737,-.328),(-.03,-.118),(-.635,-.319)],.123,.178)
star(shine,.071,.307,.255,.412)

tile(10)
for x,count in [(-.326,5),(.438,3)]:
    for i in range(count):
        y=-.74+i*.279
        z=i+.1+(6 if x>0 else 0)
        disc(brass,x,y,z,.581,.239)
        disc(gold,x,y+.063,z+.066,.589,.226)
        disc(shine,x,y+.141,z+.129,.573,.194)
        disc(gold,x,y+.143,z+.188,.438,.13)

tile(11)
disc(blue,0,0,0,.941)
ring(gold,0,0,.09,.872,.103)
for i in range(8):
    a=i*pi/4
    gem(shine,.698*sin(a),.698*cos(a),.12,.037,.091,.049,-a)
for d,c in [(1,red),(-1,ivory)]:prism(c,[(-.217,.125),(.217,-.125),(d*.453,d*.799)],.229)
gem(gold,0,0,.303,.166)

bpy.ops.object.camera_add(location=(0,0,25))
scene.camera=cam=bpy.context.object
cam.rotation_euler=(0,0,0)
cam.data.type='ORTHO'
cam.data.ortho_scale=9
for loc,power,size,color in [
        ((-6,5,9),1410,5,(1,.95,.82)),((7,-4,7),1020,6,(.72,.85,1)),((1,4,14),1160,6,(1,.92,.87))]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    light=bpy.context.object
    light.rotation_euler=(-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy=power
    light.data.size=size
    light.data.color=color
scene.world=bpy.data.worlds.new('Sky')
scene.world.color=(.44,.49,.53)
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.render.engine='CYCLES'
scene.cycles.samples=18
scene.cycles.max_bounces=3
scene.render.resolution_x=1024
scene.render.resolution_y=768
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=97
scene.render.filepath=str(home/'web'/'atlas-ui'/'medals.webp')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.wm.save_as_mainfile(filepath=str(home/'art'/'atlas-medals.blend'),compress=True)
bpy.ops.render.render(write_still=True)
