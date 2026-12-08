"""Rebuild only the Bug Tide rock kit, rescue cutter and wreck."""

import math
import random
import sys
from pathlib import Path

import bmesh
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_assets import between, box, cylinder, export, join, material, reset, srgb, torus


def mesh(name, vertices, faces, materials, slots=(), uv_scale=0.5, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    for surface in materials:
        data.materials.append(surface)
    for polygon, slot in zip(data.polygons, slots):
        polygon.material_index = slot
    topology = bmesh.new()
    topology.from_mesh(data)
    bmesh.ops.recalc_face_normals(topology, faces=list(topology.faces))
    topology.to_mesh(data)
    topology.free()
    uv = data.uv_layers.new(name="Surface")
    for face in data.polygons:
        face.use_smooth = smooth and len(face.vertices) == 4
        axis = max(range(3), key=lambda index: abs(face.normal[index]))
        across, along = [(1, 2), (0, 2), (0, 1)][axis]
        for loop_index in face.loop_indices:
            point = data.vertices[data.loops[loop_index].vertex_index].co
            uv.data[loop_index].uv = (point[across] * uv_scale, point[along] * uv_scale)
    result = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(result)
    return result


def rock(name, index, variants, surface):
    radii, shear, strata_angle, moss = variants
    rng = random.Random(740 + index * 31)
    phase = rng.uniform(0, math.tau)
    spokes = 11
    heights = [-1, -0.70, -0.40, -0.29, 0.11, 0.22, 0.58, 0.72, 1]
    column_depths = [rng.uniform(0.81, 1.17) for _ in range(spokes)]
    column_angles = [(spoke + rng.uniform(-0.23, 0.23)) * math.tau / spokes for spoke in range(spokes)]
    vertices = []
    colors = []
    basalt = srgb("#778485" if moss else "#7a8c92")
    plants = srgb("#78825a")
    quartz = srgb("#abb3a2")
    for tier, (height, radius) in enumerate(zip(heights, radii)):
        for spoke, angle in enumerate(column_angles):
            contour = radius * column_depths[spoke] * rng.uniform(0.91, 1.09)
            ridge = math.cos(angle + phase)
            across = math.cos(angle)
            along = math.sin(angle)
            x = math.copysign(abs(across) ** 0.68, across) * contour + shear * height
            y = math.copysign(abs(along) ** 0.73, along) * contour + 0.12 * ridge * height
            z = height + strata_angle * x + math.sin(angle * 2 + phase) * (0.05 + tier * 0.005)
            vertices.append((x, y, z))
            patch = math.sin(angle * 2 + phase + height * 1.8) + 0.48 * math.cos(angle * 3 - height * 5)
            growth = max(0, min(0.9, (patch + height * 0.9 - 0.4) * 0.65)) if moss else 0
            seam = 0.68 if tier in (2, 6) else 1.0
            vein = max(0, ridge) * 0.33 if tier == 5 else 0
            shade = rng.uniform(0.86, 1.12) * seam
            tone = [(base * (1 - growth) + plant * growth) * shade for base, plant in zip(basalt, plants)]
            colors.append(tuple(channel * (1 - vein) + light * vein for channel, light in zip(tone, quartz)) + (1,))
    bounds = [(min(point[axis] for point in vertices), max(point[axis] for point in vertices)) for axis in range(3)]
    vertices = [tuple(2 * (coord - lower) / (upper - lower) - 1 for coord, (lower, upper) in zip(point, bounds)) for point in vertices]
    faces = [tuple(reversed(range(spokes)))]
    for layer in range(len(heights) - 1):
        for spoke in range(spokes):
            start = layer * spokes
            next_spoke = (spoke + 1) % spokes
            faces.append((start + spoke, start + next_spoke, start + next_spoke + spokes, start + spoke + spokes))
    faces.append(tuple(range(len(vertices) - spokes, len(vertices))))
    obj = mesh(name, vertices, faces, [surface], uv_scale=0.62)
    layer = obj.data.color_attributes.new(name="Mineral and lichen", type="FLOAT_COLOR", domain="POINT")
    for entry, color in zip(layer.data, colors):
        entry.color = tuple(channel ** (1 / 2.2) for channel in color[:3]) + (1,)
    obj.data.color_attributes.active_color = layer
    obj.location.x = (index % 3) * 2.6
    obj.location.y = (index // 3) * 2.6
    obj.location.z = 1


def rocks():
    reset()
    basalt = material("Coastal basalt", "#ffffff", 0.85)
    nodes = basalt.node_tree.nodes
    links = basalt.node_tree.links
    color = nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Mineral and lichen"
    mixer = nodes.new("ShaderNodeMix")
    mixer.data_type = "RGBA"
    mixer.blend_type = "MULTIPLY"
    mixer.inputs["Factor"].default_value = 1
    mixer.inputs["B"].default_value = (1, 1, 1, 1)
    links.new(color.outputs["Color"], mixer.inputs["A"])
    links.new(mixer.outputs["Result"], nodes["Principled BSDF"].inputs["Base Color"])
    families = [
        ("RockBasaltA", ([0.61, 0.92, 1.01, 0.95, 0.99, 0.89, 0.74, 0.72, 0.45], 0.11, 0.24, True)),
        ("RockBasaltB", ([0.60, 1.03, 0.94, 1.08, 0.93, 0.89, 0.87, 0.73, 0.48], -0.24, -0.14, False)),
        ("RockBasaltC", ([0.61, 0.79, 0.82, 0.96, 1.07, 0.94, 0.77, 0.69, 0.48], 0.18, 0.30, True)),
        ("RockBasaltD", ([0.44, 0.83, 0.95, 1.02, 0.89, 0.96, 0.77, 0.70, 0.37], -0.09, 0.15, True)),
        ("RockStackA", ([0.88, 0.97, 0.93, 1.00, 0.79, 0.84, 0.64, 0.69, 0.42], -0.16, -0.08, False)),
        ("RockStackB", ([0.67, 0.89, 0.90, 1.00, 0.89, 0.81, 0.76, 0.65, 0.29], 0.25, 0.16, False)),
    ]
    for index, (name, variants) in enumerate(families):
        rock(name, index, variants, basalt)
    export("rocks")


def evacuation_vessel():
    from build_rescue_cutter import build

    build()


def shipwreck():
    reset()
    wet = material("Wreck wet oak", "#594b3d", 0.87)
    weathered = material("Wreck bleached wood", "#836b50", 0.89)
    frame = material("Wreck cracked timber", "#4e4237", 0.9)
    rust = material("Wreck rust fittings", "#805a40", 0.77, 0.23)
    stations = [(-3.10, 0.32, 0.35), (-2.69, 0.77, 0.15), (-2.03, 1.01, 0.05), (-1.19, 1.19, 0.0),
                (-0.28, 1.20, 0.0), (0.65, 1.08, 0.05), (1.55, 0.86, 0.11), (2.35, 0.54, 0.26), (2.96, 0.13, 0.49)]
    rng = random.Random(9572)
    horizontal = [(0.32, 0.23), (0.57, 0.40), (0.78, 0.61), (0.94, 0.83), (1.0, 1.07)]
    pieces = []
    for side in (-1, 1):
        for strake, (width, height) in enumerate(horizontal):
            missing = (3, 4) if side > 0 else (4, 5)
            spans = [stations] if strake < 2 else [stations[:missing[0] + 1], stations[missing[1] + 1:]]
            for span in spans:
                points = []
                for index, (x, radius, lift) in enumerate(span):
                    splinter = rng.uniform(-0.13, 0.13) if strake > 1 and index in (0, len(span) - 1) else 0
                    for depth, offset in ((0, -0.10), (0.08, -0.10), (0.08, 0.10), (0, 0.10)):
                        points.append((x + splinter * (1 if offset > 0 else -1), side * (radius * width - depth + offset * 0.62),
                                       lift + height + offset))
                faces = [(3, 2, 1, 0)]
                for index in range(len(span) - 1):
                    for edge in range(4):
                        start = index * 4
                        following = (edge + 1) % 4
                        faces.append((start + edge, start + following, start + following + 4, start + edge + 4))
                faces.append(tuple(range(len(points) - 4, len(points))))
                pieces.append(mesh("Split hull plank", points, faces, [weathered if strake in (1, 4) else wet]))
    join(pieces, "WreckPlanking", (0, 0, 0))
    ribs = [between("Damaged keel", (-2.9, 0, 0.33), (2.84, 0, 0.43), 0.13, frame, vertices=6)]
    for index, (x, radius, lift) in enumerate(stations[1:-1]):
        for side in (-1, 1):
            rib = [(x, 0, lift + 0.23), (x, side * radius * 0.44, lift + 0.32),
                   (x - 0.02, side * radius * 0.71, lift + 0.58),
                   (x - 0.07, side * (radius * 0.91), lift + (1.19 if index in (2, 3, 4) else 0.97))]
            for start, end in zip(rib, rib[1:]):
                ribs.append(between("Exposed frame", start, end, 0.077, frame, vertices=6))
        if index in (0, 1, 5):
            ribs.append(box("Remaining bench", (0.31, radius * 1.72, 0.13), (x, 0, 0.78), weathered, bevel=0.028))
    join(ribs, "WreckRibs", (0, 0, 0))
    wreckage = [between("Broken mast", (0.13, 0.15, 0.36), (-0.8, 0.43, 2.05), 0.11, frame, vertices=7),
                between("Fallen spar", (-0.97, 0.11, 0.43), (1.02, -1.37, 0.23), 0.08, weathered, vertices=6),
                torus("Bow mooring ring", 0.13, 0.04, (2.65, 0, 1.27), rust, rotation=(0, math.pi / 2, 0), major_segments=10, minor_segments=5)]
    for x, y, angle in ((0.86, 0.28, 0.52), (-0.65, -0.39, -0.19), (1.52, 0.16, 0.74)):
        wreckage.append(box("Loose boards", (1.55, 0.22, 0.075), (x, y, 0.43), wet, rotation=(0, 0.06, angle), bevel=0.022))
    join(wreckage, "WreckFittings", (0, 0, 0))
    export("shipwreck")


if __name__ == "__main__":
    bpy.context.preferences.filepaths.save_version = 0
    rocks()
    evacuation_vessel()
    shipwreck()
