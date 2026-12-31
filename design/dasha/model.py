"""Generate the toy dressing table and articulated puppy in a clean Blender process.
From repo root:
  sculta eval --strict --scene --out turn.glb < design/dasha/turnings.sculta
  blender -b --factory-startup --python-exit-code 1 -P design/dasha/model.py -- turn.glb
"""

import sys
from pathlib import Path
from math import sin, cos, pi, radians
import bpy
import bmesh

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(sys.argv[-1]).resolve()))
shapes = {o.name: o.data for o in bpy.context.scene.objects}
for o in list(bpy.context.scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)

materials = {}
for key, color in dict(
    cherry="e04a87",
    pink="ff86b1",
    petal="ffc0d3",
    cream="fff0de",
    white="f8f6ff",
    gold="ffc166",
    brass="cd783c",
    plum="9a4979",
    velvet="ac4377",
    lilac="b696ff",
    violet="8353db",
    iris="6c48be",
    ink="271c48",
    dark="171633",
    mint="47eddc",
    aqua="5ab8fb",
    blue="499dee",
    blush="ff609d",
    gem="ff3183",
    led="65ffff",
    light="fff2b6",
    fur="8f4861",
    soft="ffb7a3",
).items():
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    pbr = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgb = [pow(int(color[i : i + 2], 16) / 255, 2.2) for i in [0, 2, 4]]
    pbr.inputs["Base Color"].default_value = (*rgb, 1)
    pbr.inputs["Roughness"].default_value = 0.18 if key in ["gold", "gem", "mint", "dark"] else 0.34
    pbr.inputs["Metallic"].default_value = 0.66 if key in ["gold", "brass"] else 0.06
    materials[key] = mat


def xyz(x, y, z):
    return (x, -z, y)


def create(name, mesh, group, pos, color=None, scale=(1, 1, 1), tilt=0):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = xyz(*pos)
    obj.parent = group
    obj.scale = scale[0], scale[2], scale[1]
    obj.rotation_euler.y = radians(-tilt)
    if color:
        if not mesh.materials:
            mesh.materials.append(materials[color])
        obj.material_slots[0].link = "OBJECT"
        obj.material_slots[0].material = materials[color]
    return obj


def group(name, parent=None, pos=(0, 0, 0), tilt=0):
    return create(name, None, parent, pos, tilt=tilt)


def save(key, bm, smooth=True):
    mesh = bpy.data.meshes.new(str(key))
    bm.to_mesh(mesh)
    bm.free()
    for f in mesh.polygons:
        f.use_smooth = smooth
    shapes[key] = mesh


def sphere(g, c, x, y, z, w, h=None, d=None, t=0, n=24):
    if n not in shapes:
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2, radius=0.5)
        save(n, bm)
    return create(c, shapes[n], g, (x, y, z), c, (w, h or w, d or w), t)


def smoothbox(key, bm, r):
    if r:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges) + list(bm.verts), offset=r, profile=0.5, segments=7, affect="EDGES"
        )
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    save(key, bm)
    # Weighted normals keep the broad panels flat under the softbox lights.
    temp = create("temp", shapes[key], None, (0, 0, 0))
    temp.modifiers.new("Weighted", "WEIGHTED_NORMAL")
    bpy.context.view_layer.objects.active = temp
    bpy.ops.object.modifier_apply(modifier="Weighted")
    shapes[key] = temp.data
    bpy.data.objects.remove(temp, do_unlink=True)


def box(g, c, x, y, z, w, h, d, r=0.04, t=0):
    key = (w, h, d, r)
    if key not in shapes:
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(w, d, h), verts=list(bm.verts))
        smoothbox(key, bm, min(r, min(w, h, d) * 0.485))
    return create(c, shapes[key], g, (x, y, z), c, tilt=t)


def cyl(g, c, x, y, z, r, h, t=0, rt=None, n=32):
    key = ("cylinder", r, h, rt, n)
    if key not in shapes:
        bm = bmesh.new()
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=n, radius1=r, radius2=r if rt is None else rt, depth=h
        )
        for e in bm.edges:
            e.smooth = abs((e.verts[0].co - e.verts[1].co).z) > 0.001
        save(key, bm, n >= 16)
    return create(c, shapes[key], g, (x, y, z), c, tilt=t)


def line(g, c, points, r=0.02, loop=False):
    data = bpy.data.curves.new("pipe", "CURVE")
    data.dimensions = "3D"
    data.bevel_depth = r
    data.bevel_resolution = 2
    data.use_fill_caps = True
    seg = data.splines.new("POLY")
    seg.points.add(len(points) - 1)
    for p, v in zip(seg.points, points, strict=True):
        p.co = (*xyz(*v), 1)
    seg.use_cyclic_u = loop
    return create(c, data, g, (0, 0, 0), c)


def ellipse(g, c, x, y, z, a, b, r):
    line(g, c, [(x + a * cos(i * pi / 56), y + b * sin(i * pi / 56), z) for i in range(112)], r, True)


def inset(g, c, x, y, z, w, h, r, wire):
    points = []
    for i, (u, v) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for j in range(9):
            a = (i + j / 8) * pi / 2
            points.append((x + (w / 2 - r) * u + r * cos(a), y + (h / 2 - r) * v + r * sin(a), z))
    line(g, c, points, wire, True)


def charm(g, c, x, y, z, size, kind="heart", t=0):
    if kind not in shapes:
        if kind == "heart":
            pts = [
                (sin(a) ** 3, (13 * cos(a) - 5 * cos(2 * a) - 2 * cos(3 * a) - cos(4 * a) + 2) / 16)
                for a in [i * pi / 24 for i in range(48)]
            ]
        else:
            pts = [
                (sin(i * pi / 5) * (0.52 if i % 2 else 1), cos(i * pi / 5) * (0.52 if i % 2 else 1))
                for i in range(10)
            ]
        bm = bmesh.new()
        verts = [bm.verts.new((u, 0, v)) for u, v in pts]
        f = bm.faces.new(verts)
        new = bmesh.ops.extrude_face_region(bm, geom=[f])
        bmesh.ops.translate(
            bm, verts=[v for v in new["geom"] if isinstance(v, bmesh.types.BMVert)], vec=(0, -0.32, 0)
        )
        smoothbox(kind, bm, 0.09)
    return create(c, shapes[kind], g, (x, y, z), c, (size,) * 3, t)


def turned(g, key, col, x, y, z, s=1):
    return create(key, shapes[key], g, (x, y, z), col, (s,) * 3)


table = group("Vanity")
for u in [-1, 1]:
    for v in [-1, 1]:
        x, z = u * 2.35, v * 0.71
        turned(table, "leg", "petal", x, 0, z)
        for y, r, h in [(0.09, 0.145, 0.07), (0.205, 0.092, 0.03), (1.07, 0.166, 0.05), (1.395, 0.176, 0.06)]:
            cyl(table, "gold", x, y, z, r, h)
    box(table, "pink", u * 2.61, 1.9, 0, 0.24, 0.8, 1.89, 0.1)
    box(table, "gold", u * 2.61, 1.94, 0.945, 0.047, 0.55, 0.04)
    for y in (1.675, 2.205):
        sphere(table, "gold", u * 2.61, y, 0.955, 0.1)
box(table, "cherry", 0, 1.87, -0.76, 5.3, 0.84, 0.35)
box(table, "pink", 0, 1.51, 0, 5.49, 0.18, 2, 0.08)
box(table, "gold", 0, 1.445, 0, 5.44, 0.07, 1.98)
box(table, "cherry", 0, 2.32, 0, 5.57, 0.16, 2.09, 0.075)
box(table, "gold", 0, 2.39, 0, 5.71, 0.105, 2.19, 0.052)
box(table, "petal", 0, 2.49, 0, 5.76, 0.17, 2.23, 0.083)
box(table, "cream", 0, 2.57, 0, 5.62, 0.038, 2.12)
box(table, "pink", 0, 1.92, 0, 0.1, 0.79, 1.92)
for side, name in [(-1, "Beauty"), (1, "Jewels")]:
    drawer = group(name, table, (side * 1.275, 1.92, 0))
    box(drawer, "pink", 0, -0.275, 0, 2.41, 0.08, 1.8)
    box(drawer, "velvet", 0, -0.217, 0, 2.32, 0.05, 1.76)
    for j in [-1, 1]:
        box(drawer, "petal", j * 1.17, -0.05, 0, 0.07, 0.53, 1.8)
        box(drawer, "gold", j * 1.17, 0.215, 0, 0.075, 0.025, 1.8)
    box(drawer, "pink", 0, -0.055, -0.865, 2.4, 0.51, 0.08)
    box(drawer, "pink", 0, 0, 0.954, 2.43, 0.681, 0.191, 0.083)
    box(drawer, "petal", 0, 0, 1.032, 2.26, 0.545, 0.063)
    inset(drawer, "gold", 0, 0, 1.064, 2.26, 0.537, 0.14, 0.02)
    inset(drawer, "cream", 0, 0, 1.068, 2.17, 0.456, 0.12, 0.016)
    for j in [-1, 1]:
        # Curled gold filigree either side of the pulls.
        line(
            drawer,
            "gold",
            [(j * (0.24 + i * 0.019), 0.062 * sin(i * pi / 20), 1.074) for i in range(33)],
            0.013,
        )
        for i in range(3):
            sphere(drawer, "cream", j * (0.875 + 0.068 * i), 0, 1.071, 0.048, n=12)
        sphere(drawer, "gold", j * 0.71, 0.05, 1.073, 0.14, 0.057, 0.032, 25 * j)
    sphere(drawer, "brass", 0, 0, 1.088, 0.38, 0.28, 0.13)
    charm(drawer, "gold", 0, 0, 1.13, 0.205)
    charm(drawer, "gem" if side < 0 else "violet", 0, 0.007, 1.185, 0.151)
    sphere(drawer, "white", -0.072, 0.08, 1.238, 0.057, 0.028, 0.016, 25)
# Mirror frame, illuminated pearl bulbs, ribbon and jewel
mirror = group("Mirror", table, (0, 4.065, -0.54))
sphere(mirror, "pink", 0, 0, -0.12, 3.46, 3.46, 0.31, n=64)
for r, z, w, c in [
    (1.665, 0, 0.085, "gold"),
    (1.562, 0.04, 0.14, "pink"),
    (1.56, 0.111, 0.084, "petal"),
    (1.43, 0.145, 0.043, "gold"),
    (1.378, 0.135, 0.025, "cream"),
]:
    ellipse(mirror, c, 0, 0, z, r, r, w)
for i in range(30):
    a = pi / 2 + 2 * pi * i / 30
    if i in (0, 1, 29, 14, 15, 16):
        continue
    x, y = 1.56 * cos(a), 1.56 * sin(a)
    sphere(mirror, "gold", x, y, 0.185, 0.199, 0.199, 0.099, n=16)
    sphere(mirror, "light", x, y, 0.232, 0.16, n=16)
for j in (-1, 1):
    sphere(mirror, "cherry", j * 0.303, 1.60, 0.237, 0.683, 0.446, 0.238, 17 * j, 32)
    sphere(mirror, "pink", j * 0.324, 1.63, 0.285, 0.61, 0.41, 0.243, 17 * j, 32)
    sphere(mirror, "cherry", j * 0.278, 1.594, 0.397, 0.296, 0.074, 0.04, 16 * j)
    sphere(mirror, "pink", j * 0.238, 1.395, 0.234, 0.216, 0.478, 0.128, 38 * j)
charm(mirror, "gold", 0, 1.594, 0.376, 0.237)
charm(mirror, "gem", 0, 1.604, 0.447, 0.177)
sphere(mirror, "white", -0.08, 1.68, 0.51, 0.06, 0.025, 0.02, 22)
# Perfume, bristle brushes, compact and name plate
for x, z, s, col in [(-1.61, 0.11, 1.27, "lilac"), (-2.04, 0.55, 0.86, "mint"), (-1.32, 0.59, 0.79, "blush")]:
    turned(table, "bottle", col, x, 2.59, z, s)
    turned(table, "cap", "gold", x, 2.59, z, s)
    cyl(table, "gold", x, 2.59 + 0.42 * s, z, 0.108 * s, 0.099 * s)
    charm(table, "gold", x, 2.59 + 0.2 * s, z + 0.248 * s, 0.095 * s)
    charm(table, "cream", x, 2.59 + 0.2 * s, z + 0.27 * s, 0.067 * s)
cup = group("Brushes", table, (-2.21, 2.59, -0.3))
turned(cup, "brushcup", "pink", 0, 0, 0, 1.22)
cyl(cup, "gold", 0, 0.58, 0, 0.244, 0.045)
for i, a in enumerate((21, 4, -21, -8, 12)):
    brush = group("Bristles", cup, (0, 0.06, (i - 2) * 0.07), a)
    y = (0.872, 1.012, 0.824, 0.75, 0.66)[i]
    cyl(brush, "lilac", 0, y / 2, 0, 0.038, y)
    cyl(brush, "gold", 0, y, 0, 0.054, 0.21, rt=0.087)
    sphere(brush, "fur", 0, y + 0.171, 0, 0.225, 0.261, 0.195)
    sphere(brush, "soft", 0, y + 0.214, 0, 0.218, 0.193, 0.193)
for c, h, r in [("gold", 0.05, 0.306), ("lilac", 0.103, 0.3), ("gold", 0.174, 0.297), ("petal", 0.2, 0.284)]:
    cyl(table, c, 2.226, 2.59 + h, 0.59, r, 0.061)
plaque = group("Plaque", table, (1.8, 2.59, -0.006))
box(plaque, "gold", 0, 0.046, 0, 1.27, 0.09, 0.38)
box(plaque, "gold", 0, 0.46, 0, 1.71, 0.806, 0.129, 0.064)
box(plaque, "cream", 0, 0.46, 0.058, 1.623, 0.727, 0.074)
inset(plaque, "pink", 0, 0.46, 0.1, 1.55, 0.657, 0.066, 0.012)
charm(plaque, "gem", 0, 0.855, 0.075, 0.1)

# Puppy assembly. Every moving part has a joint at its actual pivot.
dog = group("Pup")
tail = group("Tail", dog, (0.35, 0.76, -0.57))
line(tail, "violet", [(0.95 * sin(a), 0.97 * (1 - cos(a)), 0) for a in [i * 0.075 for i in range(24)]], 0.094)
charm(tail, "gold", 0.94, 1.14, 0, 0.26, "star", -12)
charm(tail, "light", 0.94, 1.14, 0.085, 0.19, "star", -12)
sphere(dog, "white", 0, 0.87, -0.105, 1.41, 1.31, 1.725, n=40)
cyl(dog, "violet", 0, 1.395, 0.04, 0.578, 0.182)
cyl(dog, "gold", 0, 1.32, 0.04, 0.574, 0.064)
for j, suffix in [(-1, "L"), (1, "R")]:
    back = group("Back" + suffix, dog, (j * 0.57, 0.864, -0.48))
    sphere(back, "lilac", 0, -0.18, 0, 0.578, 0.823, 0.832)
    box(back, "white", j * 0.047, -0.64, 0.148, 0.64, 0.455, 0.78, 0.22)
    box(back, "violet", j * 0.047, -0.766, 0.148, 0.625, 0.166, 0.74, 0.08)
    paw = group("Paw" + suffix, dog, (j * 0.411, 0.923, 0.44))
    sphere(paw, "iris", 0, -0.073, 0, 0.51, 0.51, 0.51)
    cyl(paw, "white", 0, -0.389, 0.034, 0.235, 0.541, rt=0.225)
    cyl(paw, "lilac", 0, -0.458, 0.034, 0.245, 0.1)
    box(paw, "violet", 0, -0.837, 0.181, 0.612, 0.17, 0.733, 0.081)
    box(paw, "white", 0, -0.687, 0.181, 0.65, 0.422, 0.778, 0.207)
    for i in range(3):
        sphere(paw, "lilac", 0.146 * (i - 1), -0.7, 0.545, 0.096, 0.117, 0.038)
charm(dog, "gold", 0, 1.069, 0.713, 0.245)
charm(dog, "gem", 0, 1.078, 0.797, 0.182)
charm(dog, "light", 0, 1.093, 0.86, 0.093)
head = group("Head", dog, (0, 1.47, 0.17))
box(head, "white", 0, 0.742, 0, 2.284, 1.801, 1.578, 0.733)
box(head, "lilac", 0, 0.72, 0.473, 2.152, 1.537, 0.84, 0.414)
box(head, "ink", 0, 0.719, 0.538, 2.094, 1.479, 0.829, 0.403)
box(head, "dark", 0, 0.719, 0.572, 2.048, 1.435, 0.85, 0.414)
for j, suffix in [(-1, "L"), (1, "R")]:
    ear = group("Ear" + suffix, head, (j * 0.948, 1.184, 0))
    sphere(ear, "gold", j * 0.06, 0, 0, 0.557, 0.557, 0.595)
    sphere(ear, "violet", j * 0.257, -0.434, 0, 0.728, 1.411, 0.84, 18 * j, 32)
    sphere(ear, "lilac", j * 0.262, -0.416, 0.078, 0.698, 1.327, 0.815, 18 * j, 32)
    sphere(ear, "violet", j * 0.344, -0.676, 0.1, 0.648, 0.817, 0.795, 18 * j, 32)
    charm(ear, "gold", j * 0.335, -0.643, 0.477, 0.144, "star", -14 * j)
    eye = group("Eye" + suffix, head, (j * 0.411, 0.79, 1.003))
    sphere(eye, "aqua", 0, 0, 0, 0.326, 0.471, 0.071)
    sphere(eye, "led", 0, 0.034, 0.018, 0.293, 0.407, 0.071)
    sphere(eye, "white", -0.058, 0.121, 0.052, 0.11, 0.117, 0.03)
    sphere(eye, "dark", 0.023, 0.024, 0.046, 0.15, 0.235, 0.031)
    sphere(eye, "white", -0.01, 0.077, 0.066, 0.059, 0.059, 0.012)
    sphere(head, "blush", j * 0.625, 0.505, 0.998, 0.211, 0.085, 0.033)
    line(head, "led", [(j * 0.187 * i / 16, 0.51 - 0.092 * sin(i * pi / 16), 1.019) for i in range(17)], 0.021)
    sphere(head, "led", j * 0.187, 0.51, 1.019, 0.042)
sphere(head, "white", 0, 0.586, 1.017, 0.201, 0.128, 0.09)
sphere(head, "blush", 0, 0.386, 1.004, 0.166, 0.18, 0.025)
line(head, "gem", [(0, 0.36, 1.026), (0, 0.44, 1.026)], 0.009)
# One subtle antenna with a glowing tip.
line(head, "gold", [(0.1, 1.51, -0.08), (0.191, 1.861, -0.08)], 0.042)
sphere(head, "gold", 0.191, 1.861, -0.08, 0.214)
sphere(head, "blush", 0.191, 1.89, -0.061, 0.218)

# Collapse static meshes per joint/material to minimise WebGL draw calls.
bpy.ops.object.select_all(action="DESELECT")
for ob in list(bpy.context.scene.objects):
    if ob.type == "CURVE":
        ob.select_set(True)
if bpy.context.selected_objects:
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.convert(target="MESH")
bpy.ops.object.select_all(action="DESELECT")
for parent in [p for p in bpy.context.scene.objects if p.type == "EMPTY"]:
    meshes = [o for o in parent.children if o.type == "MESH"]
    if not meshes:
        continue
    for ob in meshes:
        ob.select_set(True)
        ob.data = ob.data.copy()
        col = ob.material_slots[0].material
        ob.material_slots[0].link = "DATA"
        ob.data.materials[0] = col
    active = meshes[0]
    bpy.context.view_layer.objects.active = active
    if len(meshes) > 1:
        bpy.ops.object.join()
    active.name = parent.name + "Parts"
    bpy.ops.object.select_all(action="DESELECT")

out = Path(__file__).resolve().parents[2] / "diary/dasha/public/toys.glb"
bpy.ops.export_scene.gltf(filepath=str(out), export_format="GLB", export_animations=False, export_yup=True)
