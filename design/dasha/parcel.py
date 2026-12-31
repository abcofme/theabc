"""Rig a Sculta box in Blender. The floating lid and the star move independently in the game."""

import sys
from math import pi
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.geometry import interpolate_bezier

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(sys.argv[-2]).resolve()))
shapes = {o.name: o.data for o in bpy.context.scene.objects}
for o in list(bpy.context.scene.objects):
    bpy.data.objects.remove(o, do_unlink=True)

materials = {}
for key, value in dict(
    teal="18ded1", ice="6dffff", kiss="fa216e", silk="ff6299", gold="ffbf37", light="fff37a"
).items():
    mat = bpy.data.materials.new(key)
    mat.use_nodes = True
    pbr = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    color = tuple((int(value[i : i + 2], 16) / 255) ** 2.2 for i in [0, 2, 4]) + (1,)
    pbr.inputs["Base Color"].default_value = color
    pbr.inputs["Metallic"].default_value = 0.49 if key == "gold" else 0.14
    pbr.inputs["Roughness"].default_value = 0.24
    if key == "light":
        pbr.inputs["Emission Color"].default_value = color
        pbr.inputs["Emission Strength"].default_value = 1.8
    materials[key] = mat


def part(name, mesh, color, pos, scale=(1, 1, 1), parent=None):
    obj = bpy.data.objects.new(name, shapes.get(mesh))
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = pos
    obj.scale = scale
    if color:
        if not obj.data.materials:
            obj.data.materials.append(materials[color])
        obj.material_slots[0].link = "OBJECT"
        obj.material_slots[0].material = materials[color]
    return obj


def ribbon_bow(side):
    # A strip folded back into the central knot, with a curved satin edge.
    control = [(0.04, 0.31), (0.43, 1.04), (1.04, 0.98), (0.88, 0.53), (0.76, 0.19), (0.4, 0.25), (0.04, 0.26)]
    knots = [Vector((x * side, 0, z)) for x, z in control]
    nodes = interpolate_bezier(*knots[:4], 22)[:-1] + interpolate_bezier(*knots[3:], 22)
    verts, faces = [], []
    for i, v in enumerate(nodes):
        idx = len(verts)
        for j in range(5):
            u = j / 2 - 1
            verts.append((v.x, 0.19 * u - 0.04 * v.x, v.z + (0.035 * u * u if i < 21 else -0.035 * u * u)))
            if i and j:
                k = idx + j
                faces.append((k - 6, k - 5, k, k - 1))
    geom = bpy.data.meshes.new("Satin")
    geom.from_pydata(verts, [], faces)
    for poly in geom.polygons:
        poly.use_smooth = True
    shapes["bow"] = geom
    obj = part("Ribbon", "bow", "silk", (0, 0, 0.03), parent=cap)
    obj.modifiers.new("Thickness", "SOLIDIFY").thickness = 0.064
    bevel = obj.modifiers.new("Round", "BEVEL")
    bevel.width = 0.026
    bevel.segments = 3


part("Box", "parcel", "teal", (0, 0, 0.67))
cap = part("Lid", None, None, (0, 0, 1.53))
part("Cover", "lid", "ice", (0, 0, 0), parent=cap)
part("Rim", "lid", "gold", (0, 0, -0.135), (1.006, 1.006, 0.17), cap)
part("Magic", "lid", "light", (0, 0, 1.325), (0.898, 0.898, 0.16))
for width, depth, height, z, parent in [(2.025, 1.825, 1.346, 0.676, None), (2.14, 1.94, 0.436, 0.004, cap)]:
    part("Wrap", "lid", "kiss", (0, 0, z), (0.39 / 2.12, depth / 1.92, height / 0.4), parent)
    part("Wrap", "lid", "kiss", (0, 0, z), (width / 2.12, 0.39 / 1.92, height / 0.4), parent)
for sign in [-1, 1]:
    ribbon_bow(sign)
    for x, z, r in [(0.52, 0.8, 0.28), (0.78, 0.32, 0.13)]:
        charm = part("Charm", "star", "gold", (x * sign, -0.92, z), (r, r, 0.21))
        charm.rotation_euler = (pi / 2, 0.34 * sign, 0)
part("Knot", "knot", "kiss", (0, -0.07, 0.42), (0.55, 0.53, 0.49), cap)
part("WandStar", "star", "gold", (0, -0.978, 0.64), (0.73, 0.73, 0.58)).rotation_euler.x = pi / 2
part("Spark", "star", "light", (0, -1.03, 0.64), (0.43, 0.43, 0.28)).rotation_euler.x = pi / 2

bpy.ops.export_scene.gltf(
    filepath=str(Path(sys.argv[-1]).resolve()), export_format="GLB", export_apply=True, export_animations=False
)
