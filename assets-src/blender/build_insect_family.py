import argparse
import math
import struct
import sys
import zlib
from pathlib import Path

import bpy
import numpy as np
from mathutils import Color, Vector


PROFILES = {
    "worker": {
        "scale": (0.86, 0.94, 0.83),
        "dark": (0.22, 0.32, 0.22),
        "light": (0.42, 0.57, 0.34),
        "edge": (0.66, 0.51, 0.28),
        "eyes": (0.72, 1.0, 0.52),
        "roughness": 0.6,
        "lift": 0.1,
    },
    "swift": {
        "scale": (0.65, 1.22, 0.7),
        "dark": (0.38, 0.13, 0.09),
        "light": (0.7, 0.31, 0.15),
        "edge": (0.92, 0.64, 0.3),
        "eyes": (1.0, 0.68, 0.18),
        "roughness": 0.46,
        "lift": 0.13,
    },
}
LEG_CENTERS = (-0.8, -0.35, 0.2)
LEG_SPANS = (0.3, 0.24, 0.3)
MORPH_NAMES = ("StrideForward", "StrideBack", "LiftTripodA", "LiftTripodB")
TEXTURE_SIZE = 512


def linear(rgb):
    return np.array(Color(rgb).from_srgb_to_scene_linear()[:], dtype=np.float32)


def clamp(value):
    return min(1.0, max(0.0, value))


def deform(coordinate, kind, profile):
    x, y, z = coordinate
    if kind == "worker":
        if y < -0.25 and z > 0.68:
            z = 0.68 + (z - 0.68) * 0.35
        x *= 1.0 + clamp((y - 0.05) * 2) * 0.06
    else:
        taper = 1.0 - clamp((y + 0.05) * 1.2) * 0.22
        x *= taper
        if z > 0.63:
            z = 0.63 + (z - 0.63) * 0.65
        z += clamp(1.0 - z / 0.4) * 0.025
    return Vector((x * profile["scale"][0], y * profile["scale"][1], z * profile["scale"][2]))


def noise(x, y):
    return (
        np.sin(x * math.tau * 13 + np.sin(y * math.tau * 5) * 2.4)
        + np.sin(y * math.tau * 17 + np.cos(x * math.tau * 7) * 2)
        + np.sin((x + y) * math.tau * 29) * 0.5
    ) / 2.5


def png_chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def image_from_array(pixels, path, data_texture=False):
    height, width, _ = pixels.shape
    rows = b"".join(b"\x00" + row.astype(np.uint8).tobytes() for row in pixels)
    payload = b"\x89PNG\r\n\x1a\n"
    payload += png_chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
    payload += png_chunk(b"IDAT", zlib.compress(rows, 9))
    payload += png_chunk(b"IEND", b"")
    path.write_bytes(payload)
    image = bpy.data.images.load(str(path), check_existing=False)
    image.colorspace_settings.name = "Non-Color" if data_texture else "sRGB"
    return image


def make_detail_maps(kind, profile, directory):
    axis = np.linspace(0, 1, TEXTURE_SIZE, endpoint=False)
    x, y = np.meshgrid(axis, axis)
    grain = noise(x, y) * 0.5 + 0.5
    height = grain + np.sin((x * 5 + y * 3) * math.tau) * 0.08
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 1.7
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 1.7
    normals = np.dstack((-dx, -dy, np.ones_like(dx)))
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)
    normal_pixels = np.round((normals * 0.5 + 0.5) * 255).astype(np.uint8)
    roughness = np.clip(profile["roughness"] + (grain - 0.5) * 0.16, 0, 1)
    orm = np.dstack((np.ones_like(grain), roughness, np.full_like(grain, 0.14)))
    normal_image = image_from_array(normal_pixels, directory / f"{kind}-normal.png", True)
    orm_image = image_from_array(np.round(orm * 255).astype(np.uint8), directory / f"{kind}-orm.png", True)
    return normal_image, orm_image


def paint_vertices(body, source_coordinates, kind, profile):
    mesh = body.data
    for layer in list(mesh.color_attributes):
        mesh.color_attributes.remove(layer)
    layer = mesh.color_attributes.new(name="ShellWear", type="FLOAT_COLOR", domain="POINT")
    dark, light, edge = (linear(profile[name]) for name in ("dark", "light", "edge"))
    salt = linear((0.72, 0.71, 0.59))
    for vertex, coordinate in zip(mesh.vertices, source_coordinates):
        x, y, z = coordinate
        mottle = 0.5 + 0.5 * math.sin(x * 31 + y * 19 + math.sin(z * 17) * 3)
        fine = math.sin(x * 141 + y * 77) * math.cos(y * 103 - z * 91)
        upper = clamp((z - 0.3) * 1.4)
        pigment = dark * (0.7 + upper * 0.3) + (light - dark) * (upper * 0.55 + mottle * 0.28)
        if kind == "swift" and z > 0.48 and y > -0.18:
            stripe = math.exp(-((abs(x) - 0.24) / 0.07) ** 2)
            pigment = pigment * (1 - stripe * 0.65) + edge * stripe * 0.65
        ridge = abs(vertex.normal.z) < 0.68 and z > 0.2
        if fine > 0.45 and ridge:
            pigment = pigment * 0.62 + edge * 0.38
        if fine > 0.8 and z > 0.45:
            pigment = pigment * 0.65 + salt * 0.35
        if z < 0.17:
            pigment *= 0.55
        layer.data[vertex.index].color = (*np.clip(pigment, 0, 1), 1.0)


def bake_albedo(body, kind, directory):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 1
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True
    image = bpy.data.images.new(f"{kind} albedo", width=TEXTURE_SIZE, height=TEXTURE_SIZE)
    image.colorspace_settings.name = "sRGB"
    for material in body.data.materials:
        material.use_nodes = True
        nodes = material.node_tree.nodes
        nodes.clear()
        output = nodes.new("ShaderNodeOutputMaterial")
        emission = nodes.new("ShaderNodeEmission")
        attribute = nodes.new("ShaderNodeVertexColor")
        attribute.layer_name = "ShellWear"
        target = nodes.new("ShaderNodeTexImage")
        target.image = image
        nodes.active = target
        material.node_tree.links.new(attribute.outputs["Color"], emission.inputs["Color"])
        material.node_tree.links.new(emission.outputs["Emission"], output.inputs["Surface"])
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.bake(type="EMIT")
    image.filepath_raw = str(directory / f"{kind}-albedo.png")
    image.file_format = "PNG"
    image.save()
    return image


def build_materials(body, kind, profile, albedo, normal, orm):
    shell, eyes = body.data.materials
    shell.name = f"{kind} shell"
    nodes = shell.node_tree.nodes
    nodes.clear()
    output = nodes.new("ShaderNodeOutputMaterial")
    principled = nodes.new("ShaderNodeBsdfPrincipled")
    color_texture = nodes.new("ShaderNodeTexImage")
    color_texture.image = albedo
    normal_texture = nodes.new("ShaderNodeTexImage")
    normal_texture.image = normal
    orm_texture = nodes.new("ShaderNodeTexImage")
    orm_texture.image = orm
    normal_map = nodes.new("ShaderNodeNormalMap")
    normal_map.inputs["Strength"].default_value = 0.5
    channels = nodes.new("ShaderNodeSeparateColor")
    links = shell.node_tree.links
    links.new(color_texture.outputs["Color"], principled.inputs["Base Color"])
    links.new(normal_texture.outputs["Color"], normal_map.inputs["Color"])
    links.new(normal_map.outputs["Normal"], principled.inputs["Normal"])
    links.new(orm_texture.outputs["Color"], channels.inputs["Color"])
    links.new(channels.outputs["Green"], principled.inputs["Roughness"])
    links.new(channels.outputs["Blue"], principled.inputs["Metallic"])
    links.new(principled.outputs["BSDF"], output.inputs["Surface"])
    principled.inputs["Coat Weight"].default_value = 0.18 if kind == "swift" else 0.08
    eyes.name = f"{kind} eyes"
    eyes.node_tree.nodes.clear()
    output = eyes.node_tree.nodes.new("ShaderNodeOutputMaterial")
    glow = eyes.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    glow.inputs["Base Color"].default_value = (*linear(profile["eyes"]), 1)
    glow.inputs["Emission Color"].default_value = (*linear(profile["eyes"]), 1)
    glow.inputs["Emission Strength"].default_value = 1.8
    glow.inputs["Roughness"].default_value = 0.22
    eyes.node_tree.links.new(glow.outputs["BSDF"], output.inputs["Surface"])


def make_gait(body, source_coordinates, kind, profile):
    body.shape_key_add(name="Basis")
    targets = {name: body.shape_key_add(name=name) for name in MORPH_NAMES}
    for vertex, coordinate in zip(body.data.vertices, source_coordinates):
        x, y, z = coordinate
        side = -1 if x < 0 else 1
        index = min(range(3), key=lambda entry: abs(y - LEG_CENTERS[entry]) / LEG_SPANS[entry])
        root = clamp((abs(x) - 0.23) / 0.31)
        lower = 1 - clamp((z - 0.3) / 0.26)
        along = 1 - clamp((abs(y - LEG_CENTERS[index]) - LEG_SPANS[index] * 0.4) / (LEG_SPANS[index] * 0.6))
        weight = root * lower * along
        if weight < 0.001:
            continue
        tripod_a = (side < 0 and index != 1) or (side > 0 and index == 1)
        direction = 1 if tripod_a else -1
        lift_name = "LiftTripodA" if tripod_a else "LiftTripodB"
        targets[lift_name].data[vertex.index].co.z += profile["lift"] * weight
        sweep = 0.11 if kind == "swift" else 0.085
        targets["StrideForward"].data[vertex.index].co.y += direction * sweep * weight
        targets["StrideBack"].data[vertex.index].co.y -= direction * sweep * weight


def build(kind, source, destination):
    profile = PROFILES[kind]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(source))
    body = bpy.data.objects["BugBody"]
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    coordinates = [vertex.co.copy() for vertex in body.data.vertices]
    for vertex, coordinate in zip(body.data.vertices, coordinates):
        vertex.co = deform(coordinate, kind, profile)
    floor = min(vertex.co.z for vertex in body.data.vertices)
    for vertex in body.data.vertices:
        vertex.co.z -= floor
    body.data.update()
    bpy.ops.object.select_all(action="DESELECT")
    body.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.012)
    bpy.ops.object.mode_set(mode="OBJECT")
    paint_vertices(body, coordinates, kind, profile)
    directory = destination / f"{kind}-textures"
    directory.mkdir(parents=True, exist_ok=True)
    albedo = bake_albedo(body, kind, directory)
    normal, orm = make_detail_maps(kind, profile, directory)
    build_materials(body, kind, profile, albedo, normal, orm)
    make_gait(body, coordinates, kind, profile)
    for obj in bpy.context.scene.objects:
        if obj.type == "EMPTY" and obj.name.startswith("Leg"):
            obj.location = deform(obj.location, kind, profile)
    body.data.calc_loop_triangles()
    if len(body.data.loop_triangles) >= 11000:
        raise RuntimeError("Insect mesh exceeds browser triangle budget")
    bpy.ops.object.select_all(action="SELECT")
    bpy.context.view_layer.objects.active = body
    bpy.ops.export_scene.gltf(
        filepath=str(destination / f"{kind}.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_morph=True,
        export_morph_normal=True,
        export_morph_tangent=False,
        export_animations=False,
    )
    print(f"FAMILY_ASSET={kind} triangles={len(body.data.loop_triangles)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--kind", choices=list(PROFILES))
    arguments = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    arguments.destination.mkdir(parents=True, exist_ok=True)
    for selected_kind in [arguments.kind] if arguments.kind else PROFILES:
        build(selected_kind, arguments.source.resolve(), arguments.destination.resolve())
