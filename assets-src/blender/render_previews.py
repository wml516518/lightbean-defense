"""Render quick lighting/material checks for the exported Bug Tide GLBs."""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "public" / "models"
OUTPUT_DIR = ROOT / "output" / "blender"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.meshes, bpy.data.lights, bpy.data.cameras):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)


def look_at(obj, target):
    direction = target - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def render_asset(path):
    reset()
    bpy.ops.import_scene.gltf(filepath=str(path))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    points = [obj.matrix_world @ Vector(corner) for obj in meshes for corner in obj.bound_box]
    minimum = Vector((min(point.x for point in points), min(point.y for point in points), min(point.z for point in points)))
    maximum = Vector((max(point.x for point in points), max(point.y for point in points), max(point.z for point in points)))
    center = (minimum + maximum) * 0.5
    size = maximum - minimum
    span = max(size.x, size.y, size.z)

    bpy.ops.mesh.primitive_plane_add(size=span * 4.5, location=(center.x, center.y, minimum.z - 0.015))
    floor = bpy.context.object
    floor_mat = bpy.data.materials.new("Preview floor")
    floor_mat.use_nodes = True
    floor.data.materials.append(floor_mat)
    floor_shader = floor_mat.node_tree.nodes.get("Principled BSDF")
    floor_shader.inputs["Base Color"].default_value = (0.027, 0.047, 0.052, 1)
    floor_shader.inputs["Roughness"].default_value = 0.72

    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 700
    scene.render.resolution_y = 700
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(OUTPUT_DIR / f"{path.stem}.png")
    scene.view_settings.look = "AgX - Medium High Contrast"
    world = bpy.data.worlds.new("Preview world")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.025, 0.055, 0.066, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.82

    bpy.ops.object.camera_add(location=center + Vector((1.1, -1.9, 0.92)) * span * 1.35)
    camera = bpy.context.object
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = span * 1.34
    camera.data.lens = 55
    look_at(camera, center)
    scene.camera = camera

    for location, energy, color, size_light in (
        (center + Vector((-3, -4, 5)) * span, 5200, (1.0, 0.78, 0.57), span * 2.2),
        (center + Vector((4, 2, 3)) * span, 4100, (0.45, 0.74, 0.91), span * 2.0),
        (center + Vector((0, -1, -2)) * span, 2600, (0.43, 0.82, 0.78), span * 2.0),
    ):
        bpy.ops.object.light_add(type="AREA", location=location)
        light = bpy.context.object
        light.data.energy = energy
        light.data.color = color
        light.data.shape = "DISK"
        light.data.size = size_light
        look_at(light, center)

    bpy.ops.object.light_add(type="SUN", location=center + Vector((0, 0, span * 3)))
    sun = bpy.context.object
    sun.data.energy = 2.6
    sun.data.angle = 0.35
    sun.rotation_euler = (math.radians(28), 0, math.radians(-36))

    bpy.ops.render.render(write_still=True)
    print(f"Rendered {path.stem}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("models", nargs="*")
    names = parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []).models
    paths = [MODEL_DIR / f"{name}.glb" for name in names] if names else sorted(MODEL_DIR.glob("*.glb"))
    for path in paths:
        render_asset(path)
