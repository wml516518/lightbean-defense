"""Author the remaining Bug Tide species from the approved textured beetle family."""

from pathlib import Path
import json
import math
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_assets as tools


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "output" / "special-insects"
PROFILES = {
    "swarm": ("worker", (0.68, 0.9, 0.77), "#c4a658", "#fff0a0"),
    "tunneler": ("armor", (0.88, 1.05, 0.78), "#b09a73", "#e5b272"),
    "racer": ("swift", (0.83, 1.16, 0.85), "#f3a078", "#ffc278"),
    "crystal": ("armor", (0.91, 1.0, 0.94), "#72c0c9", "#9feef0"),
    "mite": ("worker", (0.83, 0.78, 0.81), "#cbab65", "#ffdb88"),
    "weaver": ("worker", (1.08, 1.17, 0.94), "#c798a5", "#f1a3bd"),
    "boss": ("armor", (1.09, 1.14, 1.08), "#cc8b7b", "#ffad61"),
}


def transform(point, kind, scale):
    result = Vector((point.x * scale[0], point.y * scale[1], point.z * scale[2]))
    if kind == "weaver" and point.y > 0:
        swelling = min(1, point.y / 0.65)
        result.x *= 1 + swelling * 0.24
        result.z *= 1 + swelling * 0.15
    return result


def horn(name, centers, radii, material):
    vertices = []
    faces = []
    segments = 10
    for center, radius in zip(centers, radii):
        for index in range(segments):
            angle = index * math.tau / segments
            vertices.append((center[0] + math.cos(angle) * radius, center[1] + math.sin(angle) * radius, center[2]))
    for row in range(len(centers) - 1):
        for index in range(segments):
            first = row * segments + index
            next_index = row * segments + (index + 1) % segments
            faces.append((first, next_index, next_index + segments, first + segments))
    faces.append(tuple(reversed(range(segments))))
    faces.append(tuple((len(centers) - 1) * segments + index for index in range(segments)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    tools.finish(obj, name, material, smooth=True)
    return obj


def wing(side, membrane, vein):
    hinge = Vector((side * 0.22, 0.0, 0.51))
    segments = 28
    outline = []
    for index in range(segments):
        angle = index * math.tau / segments
        outline.append((side * 0.52 * (1 - math.cos(angle)), 0.28 * (1 - math.cos(angle)) + math.sin(angle) * 0.24, math.sin(angle) * 0.025))
    center = (side * 0.52, 0.28, 0.025)
    mesh = bpy.data.meshes.new("Veined wing membrane")
    mesh.from_pydata(outline + [center], [], [(segments, index, (index + 1) % segments) for index in range(segments)])
    mesh.update()
    sheet = bpy.data.objects.new("Wing membrane", mesh)
    bpy.context.collection.objects.link(sheet)
    sheet.data.materials.append(membrane)
    pieces = [sheet]
    for endpoint in outline[3:-2:3]:
        midpoint = tuple((start + end) * 0.5 for start, end in zip(center, endpoint))
        pieces.append(tools.between("Wing vein", (0, 0, 0), midpoint, 0.004, vein, vertices=5))
        pieces.append(tools.between("Wing vein", midpoint, endpoint, 0.003, vein, vertices=5))
    for start, end in zip(outline, outline[1:] + outline[:1]):
        pieces.append(tools.between("Wing edge", start, end, 0.003, vein, vertices=5))
    result = tools.join(pieces, "WingL" if side < 0 else "WingR", Vector((0, 0, 0)))
    result.location = hinge


def details(kind, tint):
    chitin = tools.material(f"{kind} ridge", tint, 0.43, 0.12)
    edge = tools.material(f"{kind} horn tip", "#bba88a", 0.56)
    glow = tools.material(f"{kind} luminous organ", "#9e596d" if kind == "weaver" else PROFILES[kind][3], 0.48, emission=PROFILES[kind][3], strength=0.12)
    pieces = []
    if kind == "swarm":
        membrane = tools.material("Swarm translucent membrane", "#9aa69a", 0.43, alpha=0.32)
        for side in (-1, 1):
            wing(side, membrane, chitin)
    if kind in {"tunneler", "racer"}:
        for side in (-1, 1):
            if kind == "tunneler":
                pieces.append(horn("Serrated digging tusk", [(side * 0.27, -0.65, 0.31), (side * 0.33, -0.85, 0.35), (side * 0.27, -1.03, 0.46)], [0.085, 0.053, 0.003], edge))
            for index in range(3):
                if kind == "racer":
                    centers = [(side * 0.16, 0.03 + index * 0.2, 0.29), (side * 0.20, 0.17 + index * 0.2, 0.41), (side * 0.18, 0.28 + index * 0.2, 0.48)]
                else:
                    centers = [(side * (0.26 + index * 0.015), 0.03 + index * 0.2, 0.51), (side * (0.33 + index * 0.015), 0.17 + index * 0.2, 0.66), (side * (0.32 + index * 0.015), 0.28 + index * 0.2, 0.72)]
                pieces.append(horn("Carapace ridge", centers, [0.07, 0.045, 0.002], chitin))
    if kind == "crystal":
        mineral = tools.material("Salt crystal facets", "#67bbca", 0.23, 0.12, emission="#5ac9db", strength=0.18)
        for index, (x, y, height) in enumerate(((-0.3, 0.13, 0.46), (0.28, 0.17, 0.55), (0.0, 0.5, 0.72), (-0.19, 0.55, 0.38), (0.19, -0.12, 0.28))):
            pieces.append(tools.cylinder("Hexagonal salt spire", 0.12, height, (x, y, 0.58 + height / 2), mineral, vertices=6, taper=0.65, rotation=(0.1, x * 0.6, index * 0.4)))
            pieces.append(tools.cylinder("Crystal termination", 0.078, 0.16, (x, y, 0.58 + height + 0.08), mineral, vertices=6, taper=0))
    if kind in {"weaver", "mite"}:
        for side in (-1, 1):
            for index in range(3 if kind == "weaver" else 1):
                y = 0.14 + index * 0.22
                pieces.append(tools.sphere("Brood chamber", (0.17, 0.19, 0.16), (side * 0.42, y, 0.55), glow, subdivisions=2, smooth=True))
                pieces.append(tools.torus("Organic chamber collar", 0.15, 0.022, (side * 0.42, y, 0.57), chitin, rotation=(0, side * 0.62, 0)))
    if kind == "boss":
        for side in (-1, 1):
            for index in range(3):
                y = -0.18 + index * 0.28
                pieces.append(horn("Crown blade", [(side * (0.22 + index * 0.035), y, 0.65), (side * (0.38 + index * 0.015), y + 0.10, 0.93), (side * 0.41, y + 0.26, 1.10 - index * 0.06)], [0.115, 0.08, 0.003], chitin))
            pieces.append(tools.sphere("Queen signal organ", (0.10, 0.17, 0.085), (side * 0.31, -0.35, 0.66), glow, subdivisions=2, smooth=True))
    if pieces:
        tools.join(pieces, "CrownCarapace" if kind == "boss" else "BroodSacs" if kind == "weaver" else "SpeciesDetails", Vector((0, 0, 0)))


def build(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    source, scale, tint, eye = PROFILES[kind]
    bpy.ops.import_scene.gltf(filepath=str(ROOT / "public" / "models" / f"{source}.glb"))
    body = bpy.data.objects["BugBody"]
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for block in body.data.shape_keys.key_blocks:
        for vertex in block.data:
            vertex.co = transform(vertex.co, kind, scale)
    body.data.update()
    for obj in bpy.context.scene.objects:
        if obj.type == "EMPTY" and obj.name.startswith("Leg"):
            obj.location = transform(obj.location, kind, scale)
    for material in body.data.materials:
        is_eye = material.name.endswith("eyes")
        material.name = f"{kind} {'eyes' if is_eye else 'shell'}"
        shader = material.node_tree.nodes.get("Principled BSDF")
        if shader is None:
            shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = (*tools.srgb(eye if is_eye else tint), 1)
    replacement_images = {}
    for image in list(bpy.data.images):
        if not image.size[0]:
            continue
        size = 256 if "orm" in image.name else 512
        if image.size[0] > size:
            image.scale(size, size)
        if "albedo" in image.name:
            pixels = np.array(image.pixels[:], dtype=np.float32).reshape(-1, 4)
            luminance = pixels[:, :3] @ np.array((0.2126, 0.7152, 0.0722), dtype=np.float32)
            pigment = np.array(tools.srgb(tint), dtype=np.float32)
            pigment /= pigment @ np.array((0.2126, 0.7152, 0.0722), dtype=np.float32)
            pixels[:, :3] = np.clip(pixels[:, :3] * 0.28 + luminance[:, None] * pigment * 0.72, 0, 1)
            image.pixels.foreach_set(pixels.ravel())
        fresh = bpy.data.images.new(f"{kind}-{image.name}", image.size[0], image.size[1], alpha=False)
        fresh.colorspace_settings.name = image.colorspace_settings.name
        fresh.pixels.foreach_set(np.array(image.pixels[:], dtype=np.float32))
        fresh.file_format = "JPEG" if "albedo" in image.name else "PNG"
        fresh.filepath_raw = str(OUTPUT / f"{fresh.name}.{'jpg' if fresh.file_format == 'JPEG' else 'png'}")
        fresh.save(quality=86)
        fresh.pack()
        replacement_images[image] = fresh
    for material in body.data.materials:
        for node in material.node_tree.nodes:
            if node.type == "TEX_IMAGE" and node.image in replacement_images:
                node.image = replacement_images[node.image]
    details(kind, tint)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "assets-src" / "blender" / f"{kind}.blend"))
    destination = ROOT / "public" / "models" / f"{kind}.glb"
    bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_morph=True, export_morph_normal=True, export_animations=False, export_vertex_color="NONE")
    triangles = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            triangles += len(obj.data.loop_triangles)
    if triangles >= 15000 or destination.stat().st_size >= 2 * 1024 * 1024:
        raise RuntimeError(f"Asset budget exceeded for {kind}")
    return {"triangles": triangles, "bytes": destination.stat().st_size, "source": source}


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    report = {kind: build(kind) for kind in PROFILES}
    (OUTPUT / "stats.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))
