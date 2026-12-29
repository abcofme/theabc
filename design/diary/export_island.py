"""Run in background on Azbuka-Diary.blend. Export four rigid parts in the welcome pose, without saving the scene."""

from pathlib import Path

import bpy
from mathutils import Vector

dest = Path(bpy.path.abspath("//")).parents[1] / "diary/src/assets/island/diary.glb"
scene = bpy.context.scene
scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")
parts = {}
eyes = ("Верхнее веко", "Глаз", "Искорка", "Отсвет")
for obj in list(scene.objects):
    if obj.type != "MESH" or obj.hide_render or obj.name.startswith(("Прищур", "Прожилка")):
        continue
    part = "Book"
    if obj.name.startswith(eyes):
        part = "Eye" + obj.name[-1]
    elif obj.name.startswith(("Подошв", "Башмак", "Ножка")):
        part = "Feet"
    # The source has a much finer subdivision level for the close-up film.
    mesh = obj.data
    coords, faces, colors = parts.setdefault(part, ([], [], []))
    offset = len(coords)
    coords.extend(obj.matrix_world @ v.co for v in mesh.vertices)
    faces.extend(tuple(offset + i for i in p.vertices) for p in mesh.polygons)
    colors.extend([obj.active_material.diffuse_color[:]] * len(mesh.vertices))

for part, (coords, faces, colors) in parts.items():
    center = sum(coords, Vector()) / len(coords) if part.startswith("Eye") else Vector()
    mesh = bpy.data.meshes.new(part)
    mesh.from_pydata([v - center for v in coords], [], faces)
    mesh.update()
    tint = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="POINT")
    for v, color in zip(tint.data, colors, strict=False):
        v.color = color
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    obj = bpy.data.objects.new(part, mesh)
    scene.collection.objects.link(obj)
    obj.location = center
    obj.select_set(True)
    decimate = obj.modifiers.new(name="Mobile", type="DECIMATE")
    decimate.ratio = 0.4 if part == "Book" else 0.55

bpy.ops.export_scene.gltf(
    filepath=str(dest), export_format="GLB", use_selection=True, export_animations=False,
    export_materials="NONE", export_vertex_color="ACTIVE", export_apply=True,
    export_texcoords=False, export_normals=True, export_yup=True,
)
