"""Export the diary mascot for the day view, leaving the original scene intact.

blender --background design/diary/Azbuka-Diary.blend --python design/diary/export_day.py
"""

from math import cos, sin, sqrt
from pathlib import Path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

destination = Path(bpy.path.abspath("//")).parents[1] / "diary/src/assets/diary-day.glb"
scene = bpy.context.scene
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")

# Remove the baked tilt and reveal both expressions for export.
for obj in scene.objects:
    if obj.type == "EMPTY":
        obj.animation_data_clear()
        if obj.name.startswith("◆  Переплёт"):
            obj.rotation_euler = (0, 0, 0)
        elif obj.name.startswith(("Прищур", "Смех")):
            obj.scale = (1, 1, 1)
bpy.context.view_layer.update()


def part_for(name):
    if name.startswith(("Верхнее веко", "Глаз", "Искорка", "Отсвет")):
        return "Eye" + name[-1]
    if name.startswith("Дуга"):
        return "Brow" + name[-1]
    if name.startswith(("Подошв", "Башмак", "Ножка")):
        return "Foot" + name[-1]
    if name.startswith(("Пластинка", "Черешок")):
        if "росток" in name:
            return "LeafL"
        if "макушка" in name:
            return "LeafR"
    if name.startswith("Уголки"):
        return "Smile"
    if name.startswith("Прищур"):
        return "JoyEyes"
    if name.startswith("Смех"):
        return "Laugh"
    return "Book"


# Retain the rounded covers, page edges, eye highlights and leaf silhouettes
# from the original mesh, without the film's final subdivision pass.
parts, origins = {}, {}
for obj in scene.objects:
    if obj.type != "MESH" or obj.hide_render or obj.name.startswith(("Прожилка", "Сердечко")):
        continue
    part = part_for(obj.name)
    if part.startswith("Leaf") or obj.name.startswith(("Глаз", "Дуга")):
        origins[part] = obj.matrix_world.translation.copy()
    mesh = obj.data
    coords, faces, colors = parts.setdefault(part, ([], [], []))
    offset = len(coords)
    coords.extend(obj.matrix_world @ v.co for v in mesh.vertices)
    faces.extend(tuple(offset + i for i in p.vertices) for p in mesh.polygons)
    colors.extend([obj.active_material.diffuse_color[:3]] * len(mesh.vertices))

# Soft contact shading between the spine, leaves and binding. Keep the animated
# brows, eyes and mouths out of the occluder so they won't leave ghost shadows.
surface = BVHTree.FromPolygons(*parts["Book"][:2])
rays = []
for i in range(32):
    radius = sqrt((i + 0.5) / 32)
    phi = i * 2.39996323
    rays.append(Vector((radius * cos(phi), radius * sin(phi), sqrt(1 - radius * radius))))


def occlusion(v):
    start = v.co + v.normal * 0.004
    orientation = Vector((0, 0, 1)).rotation_difference(v.normal)
    total = 0
    for ray in rays:
        distance = surface.ray_cast(start, orientation @ ray, 0.29)[3]
        if distance is not None:
            total += 1 - distance / 0.29
    return 1 - 0.62 * total / len(rays)


for part, (coords, faces, colors) in parts.items():
    center = origins.get(part, sum(coords, Vector()) / len(coords))
    if part == "Book":
        center = Vector((0, 0, 2.19))
    mesh = bpy.data.meshes.new(part)
    mesh.from_pydata(coords, [], faces)
    mesh.update()
    mesh.shade_smooth()
    tint = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    for v, color in zip(mesh.vertices, colors, strict=True):
        shade = occlusion(v) if part.startswith(("Book", "Leaf", "Foot")) else 1
        tint.data[v.index].color = (*(c * shade for c in color), 1)
    mesh.transform(Matrix.Translation(-center))
    obj = bpy.data.objects.new(part, mesh)
    scene.collection.objects.link(obj)
    obj.location = center
    if part in ("JoyEyes", "Laugh"):
        obj.scale = (0, 0, 0)
    obj.select_set(True)
    decimate = obj.modifiers.new(name="Mobile", type="DECIMATE")
    decimate.ratio = 0.45 if part == "Book" else 0.55

bpy.ops.export_scene.gltf(
    filepath=str(destination), export_format="GLB", use_selection=True, export_animations=False,
    export_materials="NONE", export_vertex_color="ACTIVE", export_apply=True,
    export_texcoords=False, export_normals=True, export_yup=True,
)
