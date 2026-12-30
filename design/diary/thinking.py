"""Render the pondering loop from Azbuka-Diary.blend without modifying the source.

blender -b design/diary/Azbuka-Diary.blend -P design/diary/thinking.py -- /tmp/ponder
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector, Quaternion

scene = bpy.context.scene
scene.frame_set(1)
output = Path(sys.argv[sys.argv.index('--') + 1])
output.mkdir(parents=True, exist_ok=True)
objects = bpy.data.objects
book = objects['◆  Переплёт  ·  наклон']
base = {o.name: o.location.copy() for o in objects}
for obj in objects:
    if obj.animation_data:
        obj.animation_data_clear()
render = scene.render
render.resolution_x = 336
render.resolution_y = 256
render.resolution_percentage = 100
render.film_transparent = True
render.image_settings.file_format = 'PNG'
render.image_settings.color_mode = 'RGBA'
render.use_persistent_data = True
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
cam = scene.camera
cam.data.ortho_scale = 6.58
right, up, front = (cam.rotation_euler.to_matrix() @ Vector(v) for v in [(1,0,0), (0,1,0), (0,0,1)])
cam.location += right * .81


def material(name, color, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    p.inputs['Base Color'].default_value = (*color, 1)
    p.inputs['Roughness'].default_value = .35
    p.inputs['Emission Color'].default_value = (*color, 1)
    p.inputs['Emission Strength'].default_value = glow
    return m


sun = material('Мёд', (1, .47, .018), .22)
cream = material('Свет', (1, .94, .59), .45)
mint = material('Мята', (.05, .49, .43))
teal = material('Хвоя', (.012, .18, .2))
coral = material('Коралл', (1, .19, .075))
honey = material('Нить', (1, .87, .33), .8)
pi = math.pi
sin = math.sin
cos = math.cos


def group():
    obj = bpy.data.objects.new('Мысль', None)
    scene.collection.objects.link(obj)
    obj.rotation_euler = cam.rotation_euler
    return obj


def place(obj, parent, x, y, z, mat):
    obj.parent = parent
    obj.location = (x, y, z)
    obj.data.materials.append(mat)
    return obj


def dot(parent, x, y, z, radius, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=radius)
    obj = bpy.context.object
    bpy.ops.object.shade_smooth()
    return place(obj, parent, x, y, z, mat)


def stroke(parent, points, depth, width, mat):
    curve = bpy.data.curves.new('Штрих', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = width
    curve.bevel_resolution = 4
    path = curve.splines.new('BEZIER')
    path.bezier_points.add(len(points)-1)
    for p,(x,y) in zip(path.bezier_points, points, strict=True):
        p.co = (x, y, 0)
        p.handle_left_type = p.handle_right_type = 'AUTO'
    obj = bpy.data.objects.new('Штрих', curve)
    scene.collection.objects.link(obj)
    place(obj, parent, 0, 0, depth, mat)
    for x,y in (points[0],points[-1]):
        dot(parent, x, y, depth, width, mat)


question = group()
stroke(question, [(-.29,.29),(-.19,.45),(.06,.49),(.29,.32),(.26,.12),(.04,-.06),(0,-.17)],0,.115,coral)
dot(question,0,-.5,0,.135,coral)
bulb = group()
dot(bulb,0,.12,0,.50,sun)
dot(bulb,0,-.20,0,.32,sun)
stroke(bulb, [(-.15,.12),(-.06,.03),(0,-.23),(.06,.03),(.15,.12)],.488,.032,honey)
dot(bulb,-.24,.34,.39,.08,cream).scale = (.75,1.27,.64)
for i,mat in enumerate([teal,mint,teal]):
    dot(bulb,0,-.4-.107*i,0,.25-.035*i,mat).scale = (1,.52,.92)
rays = group()
for k in range(7):
    a = -.42 + (pi+.84)*k/6
    stroke(rays,[(r*cos(a),.12+r*sin(a)) for r in (.64,.83)],.04,.05,sun)
trail = [group(),group(),group()]
for i, obj in enumerate(trail):
    dot(obj,0,0,0,.069+.029*i,[mint,coral,sun][i])


def ease(x):
    x = min(1,max(0,x))
    return x*x*(3-2*x)


def pose(t, *keys):
    for (a,start),(b,end) in zip(keys,keys[1:],strict=False):
        if t <= b:
            return start + (end-start)*ease((t-a)/(b-a))
    return keys[-1][1]


def thought(obj, x, y, size, angle):
    obj.location = right*x + up*y + Vector((0,0,2.32)) + front*.4
    obj.rotation_mode = 'QUATERNION'
    obj.rotation_quaternion = cam.rotation_euler.to_quaternion() @ Quaternion((0,0,1),angle)
    obj.scale = (max(.0001,size),)*3


def draw(f):
    t = f/20
    a = t*2*pi/5
    turn = pose(t,(0,0),(.6,-1),(1,-1),(1.6,.68),(2.3,.46),(2.94,-.66),(3.45,1.04),(4,.85),(5,0))
    pop = pose(t,(0,0),(2.9,0),(3.12,-.36),(3.39,1),(3.72,-.16),(3.95,.16),(4.5,0))
    eyes = pose(t,(0,0),(.26,-1),(.9,-1),(1.06,1),(2.44,1),(2.65,-.3),(3.12,-.3),(3.31,1),(4.15,1),(4.6,0))
    tilt = pose(t,(0,-.06),(.62,-.16),(1.48,.13),(2.2,.09),(2.96,-.13),(3.42,.09),(4.45,.045),(5,-.06))
    book.rotation_euler = (-.065*eyes,tilt,.20*turn+.095)
    book.location = (.095*turn,0,2.23+.055*sin(3*a)+.17*pop)
    for j,key in enumerate(['L','R']):
        side = -1 if j == 0 else 1
        gaze = objects['Взгляд  ·  '+key]
        gaze.location = base[gaze.name] + Vector((.108*eyes,0,.069*abs(eyes)+.008*sin(6*a)))
        closed = max(1-ease(abs(t-p)/.11) for p in [.81,2.61,2.88,4.42])
        objects['Веки  ·  '+key].scale = (1,1,max(.001,1-closed))
        objects['Прищур  ·  '+key].scale = (closed,1,closed)
        brow = objects['Бровь  ·  '+key]
        brow.location.z = base[brow.name].z + .076*eyes*side + .065*abs(eyes)+.075*pop
        brow.rotation_euler.y = .26*eyes - .11*side
        leg = objects['Голень  ·  '+key]
        ankle = objects['Ботинок  ·  '+key]
        tap = max(0,sin(a*6))**2 * ease(t*4)*ease((3.05-t)*3) if j==1 else 0
        ankle.rotation_euler.x = -.175*tap
        ankle.location.z = .028*tap
        leg.location.z = .24 + ankle.location.z
        hip = book.location + book.rotation_euler.to_matrix() @ Vector((side*.70,0,-1.47))
        direction = hip-leg.location
        leg.rotation_euler = direction.to_track_quat('Z','Y').to_euler()
        leg.scale.z = direction.length
    smile = objects['Улыбка']
    happy = pose(t,(0,0),(.5,-.46),(2.9,-.38),(3.32,.46),(4.19,.34),(5,0))
    smile.scale = (1+happy,1,1+happy*1.25)
    smile.rotation_euler.y = .20*turn
    smile.location.x = .20 + .06*eyes
    for i,leaf in enumerate(o for o in objects if o.name.startswith('Лист  ·')):
        leaf.rotation_euler.y = .11*sin(4*a+i*.67) + .21*pop*(-1 if i%2 else 1)
        leaf.rotation_euler.x = .065*sin(3*a-i)
    x,y = 2.89+.06*cos(2*a),.80+.07*sin(3*a)
    q = pose(t,(0,0),(.91,0),(1.27,1.18),(1.45,1),(2.45,1),(2.9,0))
    light = pose(t,(0,0),(3,0),(3.32,1.07),(3.53,.91),(4.34,.94),(4.78,0))
    thought(question,x,y,q,-.18+.28*sin(3*a))
    thought(bulb,x,y,light,.12*sin(3*a)-.1)
    thought(rays,x,y,light*(1+.074*sin(7*a)),0)
    for i,obj in enumerate(trail):
        delay = i*.17
        size = pose(t,(0,0),(.28+delay,0),(.51+delay,1.12),(.65+delay,1),(4.17+delay,1),(4.41+delay,0))
        thought(obj,1.75+.29*i,-.45+.19*i+.055*sin(5*a-i),size,0)
    render.filepath = str(output / f'{f:03d}.png')
    bpy.ops.render.render(write_still=True)


for frame in range(100):
    draw(frame)
