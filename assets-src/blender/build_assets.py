"""Build the first Blender-authored Bug Tide asset sample.

Run with:
  /Applications/Blender.app/Contents/MacOS/Blender --background \
    --python assets-src/blender/build_assets.py
"""

from pathlib import Path
import argparse
import math
import random
import sys

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parents[2]
MODEL_DIR = ROOT / "public" / "models"
SOURCE_DIR = ROOT / "assets-src" / "blender"
MODEL_DIR.mkdir(parents=True, exist_ok=True)
SOURCE_DIR.mkdir(parents=True, exist_ok=True)
RNG = random.Random(71031)


def srgb(value):
    value = value.lstrip("#")
    channels = tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4))
    return tuple(channel ** 2.2 for channel in channels)


def material(name, color, roughness=0.62, metallic=0.0, emission=None, strength=0.0, alpha=1.0):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    result.node_tree.nodes.clear()
    output = result.node_tree.nodes.new("ShaderNodeOutputMaterial")
    shader = result.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
    result.node_tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    shader.inputs["Base Color"].default_value = (*srgb(color), 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Alpha"].default_value = alpha
    if emission:
        shader.inputs["Emission Color"].default_value = (*srgb(emission), 1)
        shader.inputs["Emission Strength"].default_value = strength
    if alpha < 1:
        try:
            result.surface_render_method = "DITHERED"
        except AttributeError:
            result.blend_method = "BLEND"
    return result


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.users == 0:
            bpy.data.collections.remove(collection)


def finish(obj, name, mat, smooth=False, bevel=0.0):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = smooth
    if bevel > 0:
        modifier = obj.modifiers.new("Soft edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 2
        modifier.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def box(name, size, location, mat, rotation=(0, 0, 0), bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, bevel=bevel)


def cylinder(name, radius, depth, location, mat, vertices=12, rotation=(0, 0, 0), taper=1.0, smooth=False, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius,
        radius2=radius * taper,
        depth=depth,
        end_fill_type="NGON",
        location=location,
        rotation=rotation,
    )
    return finish(bpy.context.object, name, mat, smooth=smooth, bevel=bevel)


def sphere(name, scale, location, mat, subdivisions=2, rotation=(0, 0, 0), smooth=False):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, smooth=smooth)


def torus(name, major_radius, minor_radius, location, mat, rotation=(0, 0, 0), major_segments=16, minor_segments=6):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_radius,
        minor_radius=minor_radius,
        major_segments=major_segments,
        minor_segments=minor_segments,
        location=location,
        rotation=rotation,
    )
    return finish(bpy.context.object, name, mat, smooth=True)


def between(name, start, end, radius, mat, vertices=7):
    start = Vector(start)
    end = Vector(end)
    direction = end - start
    midpoint = (start + end) * 0.5
    obj = cylinder(name, radius, direction.length, midpoint, mat, vertices=vertices)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    return obj


def select_only(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def join(objects, name, origin=None):
    objects = [obj for obj in objects if obj and obj.name in bpy.data.objects]
    select_only(objects)
    bpy.ops.object.join()
    result = bpy.context.object
    result.name = name
    if origin:
        bpy.context.scene.cursor.location = origin
        bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return result


def export(name):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE_DIR / f"{name}.blend"))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL_DIR / f"{name}.glb"),
        export_format="GLB",
        use_selection=False,
        export_apply=True,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
    )


def hero():
    reset()
    coat = material("Coat storm teal", "#527471", 0.79)
    coat_dark = material("Coat shadow", "#324a50", 0.86)
    leather = material("Oiled leather", "#75503b", 0.72)
    salt = material("Salt canvas", "#c6b994", 0.86)
    ochre = material("Coat rescue ochre", "#ac7946", 0.73)
    metal = material("Gunmetal", "#66787e", 0.42, 0.37)
    brass = material("Aged brass", "#b48a57", 0.46, 0.48)
    lamp = material("Backpack lamp", "#ffc878", 0.32, 0.1, "#ff9a48", 1.45)
    visor = material("Visor teal", "#286c74", 0.24, 0.23, "#52c9c8", 0.48)
    dark = material("Mask", "#243333", 0.67)

    body = []
    skirt = cylinder("Raincoat hem", 0.437, 0.48, (0, 0.02, 1.16), coat, vertices=20, taper=0.87, smooth=True)
    for vertex in skirt.data.vertices:
        across, along, height = vertex.co
        vertex.co.y *= 0.82
        if height < 0:
            vertex.co.z += 0.025 * math.cos(math.atan2(along, across) * 6) + max(0, -along) * 0.24
    body.append(skirt)
    body.append(cylinder("Coat torso", 0.33, 0.69, (0, 0.01, 1.65), coat, vertices=16, taper=1.10, smooth=True, bevel=0.028))
    body.append(box("Canvas breast pocket", (0.45, 0.105, 0.27), (-0.025, -0.29, 1.77), salt, bevel=0.032))
    body.append(box("Pocket flap", (0.42, 0.12, 0.085), (-0.025, -0.307, 1.864), leather, bevel=0.012))
    body.append(box("Storm flap", (0.045, 0.025, 0.27), (-0.05, -0.337, 1.104), coat_dark, rotation=(0.12, 0, 0), bevel=0.005))
    body.append(torus("Belt", 0.37, 0.045, (0, 0, 1.34), leather, major_segments=12))
    body.append(box("Buckle", (0.135, 0.065, 0.11), (-0.05, -0.388, 1.34), brass, bevel=0.015))
    body.append(box("Utility pouch", (0.23, 0.22, 0.3), (-0.395, 0.076, 1.27), leather, rotation=(0, -0.12, -0.16), bevel=0.035))
    body.append(box("Utility pouch flap", (0.22, 0.235, 0.06), (-0.395, 0.076, 1.395), ochre, bevel=0.013))

    for side in (-1, 1):
        elbow = (side * 0.39, -0.22, 1.57)
        glove = (0.25, -0.46, 1.48) if side == 1 else (0.135, -0.83, 1.51)
        body.append(sphere("Shoulder cape", (0.204, 0.225, 0.15), (side * 0.36, -0.023, 1.935), ochre, smooth=True))
        body.append(between("Upper arm", (side * 0.40, -0.025, 1.91), elbow, 0.123, coat_dark, vertices=10))
        body.append(sphere("Elbow", (0.115, 0.113, 0.112), elbow, leather, smooth=True))
        body.append(between("Forearm", elbow, glove, 0.092, coat, vertices=10))
        body.append(box("Glove", (0.14, 0.171, 0.125), glove, leather, bevel=0.027))
        body.append(box("Harness adjuster", (0.087, 0.047, 0.09), (side * 0.24, -0.331, 1.82), brass, bevel=0.009))

    body.append(sphere("Rain hood", (0.304, 0.304, 0.332), (0, 0.013, 2.264), coat, subdivisions=3, smooth=True))
    body.append(sphere("Hood lining", (0.25, 0.137, 0.238), (0, -0.231, 2.237), dark, smooth=True))
    body.append(box("Goggle gasket", (0.393, 0.109, 0.141), (0, -0.312, 2.294), dark, bevel=0.048))
    for side in (-1, 1):
        body.append(box("Goggle lens", (0.152, 0.048, 0.082), (side * 0.093, -0.365, 2.3), visor, rotation=(0, 0, side * 0.12), bevel=0.02))
    body.append(box("Breather", (0.178, 0.087, 0.115), (0, -0.34, 2.16), metal, bevel=0.022))
    for x in (-0.046, 0, 0.046):
        body.append(box("Breather slot", (0.012, 0.015, 0.059), (x, -0.385, 2.16), dark))
    body.append(cylinder("Canvas scarf", 0.264, 0.153, (0, 0.01, 1.99), salt, vertices=16, taper=0.88, smooth=True, bevel=0.015))
    body.append(box("Canvas scarf knot", (0.18, 0.115, 0.11), (-0.162, -0.22, 1.99), ochre, rotation=(0, 0.25, 0.18), bevel=0.023))

    body.append(box("Backpack frame", (0.51, 0.27, 0.61), (0, 0.34, 1.69), leather, bevel=0.055))
    body.append(box("Backpack canvas flap", (0.51, 0.125, 0.3), (0, 0.488, 1.796), ochre, bevel=0.041))
    body.append(cylinder("Lantern canister", 0.147, 0.29, (0.158, 0.595, 1.595), metal, vertices=12, bevel=0.013))
    body.append(cylinder("Lantern core", 0.097, 0.145, (0.158, 0.683, 1.604), lamp, vertices=12, rotation=(math.pi / 2, 0, 0)))
    body.append(torus("Lantern bezel", 0.11, 0.015, (0.158, 0.75, 1.604), brass, rotation=(math.pi / 2, 0, 0), major_segments=14, minor_segments=5))
    for x in (0.123, 0.193):
        body.append(box("Lantern guard", (0.018, 0.039, 0.175), (x, 0.764, 1.604), brass, bevel=0.004))
    body.append(cylinder("Bedroll", 0.113, 0.48, (-0.043, 0.454, 1.31), salt, vertices=12, rotation=(0, math.pi / 2, 0), smooth=True))
    for x in (-0.184, 0.093):
        body.append(torus("Bedroll strap", 0.111, 0.016, (x, 0.454, 1.31), leather, rotation=(0, math.pi / 2, 0), major_segments=10, minor_segments=4))
    for x in (-0.27, 0.27):
        body.append(box("Pack strap", (0.066, 0.067, 0.61), (x, -0.276, 1.69), leather, rotation=(0.08, x * 0.25, 0), bevel=0.01))

    join(body, "HeroBody")

    for side, label in ((-1, "LegL"), (1, "LegR")):
        hip = Vector((side * 0.18, 0.02, 1.18))
        pieces = [
            between("Thigh", (side * 0.18, 0.02, 1.16), (side * 0.184, -0.04, 0.61), 0.122, coat_dark, vertices=10),
            sphere("Knee", (0.126, 0.129, 0.132), (side * 0.184, -0.04, 0.61), coat_dark, smooth=True),
            between("Shin", (side * 0.184, -0.04, 0.61), (side * 0.194, 0.015, 0.19), 0.108, coat_dark, vertices=10),
            cylinder("Boot shaft", 0.126, 0.32, (side * 0.195, 0, 0.239), leather, vertices=10, taper=1.04, bevel=0.013),
            box("Boot", (0.25, 0.385, 0.18), (side * 0.195, -0.103, 0.111), leather, bevel=0.041),
            box("Boot sole", (0.263, 0.4, 0.058), (side * 0.195, -0.104, 0.03), dark, bevel=0.012),
            box("Knee guard", (0.177, 0.077, 0.185), (side * 0.19, -0.158, 0.615), ochre, rotation=(0.075, 0, 0), bevel=0.026),
            box("Boot buckle", (0.069, 0.022, 0.064), (side * 0.21, -0.127, 0.302), brass, bevel=0.01),
        ]
        join(pieces, label, hip)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)

    weapon_pieces = [
        box("Wrapped stock", (0.135, 0.37, 0.137), (0, 0.212, 0.028), leather, rotation=(-0.065, 0, 0), bevel=0.025),
        box("Receiver", (0.184, 0.51, 0.175), (0, -0.189, 0.05), metal, bevel=0.024),
        box("Receiver plate", (0.024, 0.27, 0.088), (0.096, -0.205, 0.054), brass, bevel=0.009),
        box("Foregrip", (0.17, 0.24, 0.096), (-0.012, -0.34, -0.018), leather, bevel=0.019),
        cylinder("Barrel jacket", 0.051, 0.576, (0, -0.689, 0.051), metal, vertices=10, rotation=(math.pi / 2, 0, 0), taper=0.8),
        cylinder("Muzzle collar", 0.065, 0.065, (0, -0.972, 0.051), brass, vertices=10, rotation=(math.pi / 2, 0, 0)),
        box("Harpoon rail", (0.049, 0.71, 0.036), (0, -0.636, 0.139), brass, bevel=0.009),
        cylinder("Lamp sight housing", 0.051, 0.153, (0, -0.225, 0.165), dark, vertices=10, rotation=(math.pi / 2, 0, 0)),
        cylinder("Lamp sight lens", 0.038, 0.018, (0, -0.307, 0.165), lamp, vertices=10, rotation=(math.pi / 2, 0, 0)),
        box("Grip", (0.11, 0.12, 0.204), (0, 0.024, -0.105), dark, rotation=(0.28, 0, 0), bevel=0.016),
        cylinder("Harpoon point", 0.049, 0.174, (0, -1.074, 0.139), brass, vertices=5, rotation=(math.pi / 2, 0, 0), taper=0.0),
    ]
    for side in (-1, 1):
        weapon_pieces.append(box("Harpoon barb", (0.034, 0.13, 0.022), (side * 0.042, -1.018, 0.139), brass, rotation=(0, 0, side * 0.4)))
    weapon = join(weapon_pieces, "Weapon", Vector((0, 0, 0)))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    weapon.location = (0.25, -0.46, 1.52)

    export("hero")


def bug(kind):
    reset()
    palettes = {
        "worker": ("#325a47", "#719568", "#c18a4f"),
        "swift": ("#8d3d35", "#e07c4f", "#f4cf84"),
        "armor": ("#433652", "#796785", "#b98658"),
    }
    shell_color, highlight_color, edge_color = palettes[kind]
    shell = material(f"{kind} shell", shell_color, 0.38, 0.33)
    highlight = material(f"{kind} highlight", highlight_color, 0.5, 0.18)
    edge = material(f"{kind} chitin edge", edge_color, 0.4, 0.4)
    dark = material(f"{kind} underside", "#141d20", 0.72)
    eye = material(f"{kind} eyes", "#ffd074", 0.2, 0.05, "#ff8c24", 4.6)
    wing_mat = material(f"{kind} wing", "#b9d5cc", 0.2, 0.05, None, 0.0, 0.32)

    if kind == "worker":
        body_scale = (0.43, 0.65, 0.34)
        body_z = 0.49
        head_y = -0.44
        spikes = 3
    elif kind == "swift":
        body_scale = (0.34, 0.72, 0.26)
        body_z = 0.46
        head_y = -0.54
        spikes = 2
    else:
        body_scale = (0.58, 0.7, 0.43)
        body_z = 0.5
        head_y = -0.48
        spikes = 5

    body = []
    body.append(sphere("Carapace", body_scale, (0, 0.05, body_z), shell, subdivisions=2))
    body.append(sphere("Abdomen", (body_scale[0] * 0.7, body_scale[1] * 0.52, body_scale[2] * 0.75), (0, 0.47, body_z - 0.02), dark, subdivisions=1))
    body.append(sphere("Head", (body_scale[0] * 0.55, 0.3, 0.25), (0, head_y, body_z + 0.02), highlight, subdivisions=2))
    body.append(box("Mandible jaw", (0.2, 0.26, 0.12), (0, head_y - 0.2, body_z - 0.06), dark, bevel=0.025))
    for side in (-1, 1):
        body.append(sphere("Eye", (0.082, 0.065, 0.08), (side * 0.14, head_y - 0.21, body_z + 0.1), eye, subdivisions=1))
        body.append(between("Mandible", (side * 0.11, head_y - 0.18, body_z - 0.1), (side * 0.18, head_y - 0.56, body_z - 0.12), 0.043, edge))
        body.append(sphere("Head plate", (0.12, 0.2, 0.08), (side * 0.16, head_y - 0.02, body_z + 0.19), edge, subdivisions=1))
    body.append(between("Spine", (0, 0.37, body_z + 0.22), (0, -0.34, body_z + 0.31), 0.05, edge))
    for index in range(spikes):
        across = (index - (spikes - 1) / 2) * 0.17
        body.append(cylinder("Carapace ridge", 0.08, 0.26, (across, 0.05 + index * 0.1, body_z + body_scale[2] * 0.83), edge, vertices=6, taper=0.05, rotation=(0.18, 0, 0)))
    if kind == "armor":
        for side in (-1, 0, 1):
            body.append(sphere("Armor plate", (0.23, 0.3, 0.1), (side * 0.27, 0.02 + abs(side) * 0.06, body_z + 0.26), edge, subdivisions=1))
            body.append(cylinder("Armor spike", 0.1, 0.45, (side * 0.32, 0.42, body_z + 0.2), edge, vertices=5, taper=0.04, rotation=(-0.58, 0, 0)))

    body_object = join(body, "BugBody")

    legs = []
    for side in (-1, 1):
        for leg_index in range(3):
            label = f"Leg{side < 0 and 'L' or 'R'}{leg_index + 1}"
            y = -0.26 + leg_index * 0.25
            joint = Vector((side * 0.24, y, body_z - 0.05))
            knee = (side * (0.53 if kind != "armor" else 0.63), y + (leg_index - 1) * 0.05, 0.43)
            foot = (side * (0.69 if kind != "armor" else 0.8), y + (leg_index - 1) * 0.11, 0.12)
            pieces = [
                between("Upper leg", joint, knee, 0.058 if kind != "armor" else 0.075, shell),
                sphere("Knee joint", (0.075, 0.075, 0.075), knee, edge, subdivisions=1),
                between("Lower leg", knee, foot, 0.04 if kind != "armor" else 0.055, dark),
                cylinder("Claw", 0.045, 0.16, (foot[0], foot[1], 0.06), edge, vertices=5, taper=0.12),
            ]
            legs.append(join(pieces, label, joint))

    if kind in ("swift", "swarm"):
        for side in (-1, 1):
            wing = box("Wing", (0.55, 1.08, 0.025), (side * 0.43, 0.13, body_z + 0.39), wing_mat, rotation=(0.2, side * 0.48, side * 0.2))
            wing.name = f"Wing{side < 0 and 'L' or 'R'}"

    export(kind)


def lighthouse():
    reset()
    white = material("Salt limewash", "#d9d7c8", 0.83)
    gray = material("Weathered stone", "#8b928d", 0.8)
    dark_stone = material("Wet stone", "#56605f", 0.75)
    mortar = material("Mortar shadow", "#3c4544", 0.92)
    copper = material("Oxidized copper", "#477f70", 0.43, 0.55)
    black = material("Black iron", "#252e30", 0.46, 0.62)
    wood = material("Tarred timber", "#4b382b", 0.84)
    glass = material("Lantern glass", "#ffc773", 0.18, 0.12, "#ff9b35", 5.6, 0.56)
    window = material("Window amber", "#ffc06a", 0.28, 0.08, "#ff8f27", 4.4)

    body = []
    body.append(cylinder("Stone foundation", 2.55, 0.55, (0, 0, 0.275), dark_stone, vertices=12, taper=0.92, bevel=0.06))
    # Six weathered tower drums, with a deliberate silhouette taper.
    lower, upper = 2.28, 1.23
    top = 6.15
    segment_height = top / 6
    for index in range(6):
        fraction = index / 5
        bottom_radius = lower + (upper - lower) * (index / 6)
        top_radius = lower + (upper - lower) * ((index + 1) / 6)
        drum = cylinder(
            "Tower drum",
            bottom_radius,
            segment_height,
            (0, 0, 0.5 + segment_height * (index + 0.5)),
            white if index % 2 else gray,
            vertices=14,
            taper=top_radius / bottom_radius,
            bevel=0.045,
        )
        body.append(drum)
        body.append(torus("Mortar band", top_radius * 0.98, 0.045, (0, 0, 0.5 + segment_height * (index + 1)), mortar, major_segments=14, minor_segments=4))

    # Protruding repair stones make the silhouette read as masonry rather than a smooth cone.
    for index in range(44):
        z = 1.02 + (index / 44) ** 0.94 * 4.9
        angle = RNG.random() * math.tau
        radius = lower + (upper - lower) * ((z - 0.5) / top)
        width = 0.19 + RNG.random() * 0.22
        height = 0.12 + RNG.random() * 0.18
        body.append(box(
            "Weathered stone",
            (0.12 + RNG.random() * 0.08, width, height),
            (math.cos(angle) * (radius + 0.015), math.sin(angle) * (radius + 0.015), z),
            gray if RNG.random() > 0.4 else dark_stone,
            rotation=(0, 0, -angle),
            bevel=0.018,
        ))

    body.append(box("Door surround", (0.72, 0.16, 1.36), (0, -2.02, 1.15), dark_stone, bevel=0.06))
    body.append(box("Door", (0.52, 0.12, 1.14), (0, -2.11, 1.15), wood, bevel=0.035))
    body.append(box("Door band", (0.56, 0.035, 0.08), (0, -2.18, 1.46), black, bevel=0.012))
    for z, angle in ((2.25, -0.24), (3.8, 0.2), (4.9, -0.18)):
        radius = lower + (upper - lower) * ((z - 0.5) / top)
        x = math.sin(angle) * (radius + 0.02)
        y = -math.cos(angle) * (radius + 0.02)
        body.append(box("Window recess", (0.32, 0.09, 0.52), (x, y, z), black, rotation=(0, 0, -angle), bevel=0.025))
        body.append(box("Window glass", (0.23, 0.07, 0.4), (x, y - 0.04, z), window, rotation=(0, 0, -angle), bevel=0.012))
        body.append(box("Window bar", (0.035, 0.1, 0.47), (x, y - 0.075, z), black, rotation=(0, 0, -angle)))

    body.append(cylinder("Balcony slab", 1.62, 0.22, (0, 0, 6.26), dark_stone, vertices=16, bevel=0.04))
    body.append(torus("Balcony rail", 1.54, 0.035, (0, 0, 6.83), black, major_segments=16, minor_segments=5))
    for index in range(16):
        angle = index / 16 * math.tau
        body.append(cylinder("Balcony post", 0.025, 0.62, (math.cos(angle) * 1.54, math.sin(angle) * 1.54, 6.56), black, vertices=5))
    for index in range(8):
        angle = index / 8 * math.tau
        body.append(cylinder("Lantern pillar", 0.045, 1.14, (math.cos(angle) * 1.05, math.sin(angle) * 1.05, 6.94), black, vertices=6))
    body.append(cylinder("Lantern wall", 0.92, 0.92, (0, 0, 6.94), glass, vertices=12))
    body.append(torus("Lantern base", 1.07, 0.055, (0, 0, 6.39), copper, major_segments=16))
    body.append(torus("Lantern crown", 1.08, 0.055, (0, 0, 7.48), copper, major_segments=16))
    body.append(cylinder("Roof shoulder", 1.3, 0.22, (0, 0, 7.6), copper, vertices=12, taper=0.82))
    body.append(cylinder("Copper dome", 0.86, 0.9, (0, 0, 8.07), copper, vertices=12, taper=0.08, smooth=True))
    body.append(cylinder("Ventilator", 0.22, 0.46, (0, 0, 8.72), copper, vertices=8, taper=0.55))
    body.append(sphere("Finial", (0.1, 0.1, 0.1), (0, 0, 9.03), black, subdivisions=1))
    body.append(cylinder("Lightning rod", 0.025, 0.62, (0, 0, 9.33), black, vertices=5))
    body.append(box("Lantern glow", (0.78, 0.78, 0.56), (0, 0, 6.94), glass, bevel=0.04))

    # A small attached service room breaks up the tower's circular silhouette.
    body.append(box("Service room", (1.55, 1.15, 1.3), (0.98, -1.5, 1.02), gray, rotation=(0, 0, -0.2), bevel=0.08))
    body.append(cylinder("Service roof", 1.15, 0.22, (0.98, -1.5, 1.74), copper, vertices=4, rotation=(0, 0, math.pi / 4), taper=0.1, smooth=False))
    body.append(box("Service window", (0.34, 0.08, 0.34), (0.72, -2.1, 1.13), window, bevel=0.02))
    body.append(box("Service door", (0.38, 0.09, 0.78), (1.28, -2.09, 0.82), wood, bevel=0.025))

    join(body, "Lighthouse")
    export("lighthouse")


def cottage():
    reset()
    plaster = material("Salt plaster", "#d5d1c1", 0.84)
    stone = material("Cottage foundation", "#596461", 0.8)
    copper = material("Aged copper roof", "#477c6c", 0.68, 0.36)
    patina = material("Folded copper seams", "#4a6e64", 0.64, 0.35)
    timber = material("Cottage timber", "#4b3528", 0.78)
    window = material("Cottage window", "#ffd28d", 0.37, 0.06, "#ffac58", 1.22)
    latch = material("Cottage ironwork", "#61564a", 0.57, 0.37)
    dark = material("Cottage shadow", "#263032", 0.8)

    body = []
    body.append(box("Stone foundation", (3.8, 2.9, 0.34), (0, 0, 0.17), stone, bevel=0.04))
    body.append(box("Plaster walls", (3.45, 2.55, 1.76), (0, 0, 1.15), plaster, bevel=0.055))
    body.append(box("Timber sill", (3.62, 2.67, 0.12), (0, 0, 2.02), timber, bevel=0.02))
    body.append(box("Timber corner L", (0.14, 2.62, 1.78), (-1.67, 0, 1.15), timber, bevel=0.015))
    body.append(box("Timber corner R", (0.14, 2.62, 1.78), (1.67, 0, 1.15), timber, bevel=0.015))
    body.append(box("Timber beam", (3.48, 0.13, 0.12), (0, -1.25, 1.62), timber, bevel=0.012))
    eave = 2.057
    peak = 3.12
    width, depth, ridge = 1.98, 1.52, 0.89
    corners = [(-width, -depth, eave), (width, -depth, eave), (width, depth, eave), (-width, depth, eave)]
    roof_mesh = bpy.data.meshes.new("Hipped standing seam copper")
    roof_mesh.from_pydata(corners + [(-ridge, 0, peak), (ridge, 0, peak)], [], [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (3, 2, 1, 0)])
    roof_mesh.update()
    roof_uv = roof_mesh.uv_layers.new(name="UVMap")
    for loop in roof_mesh.loops:
        across, along, height = roof_mesh.vertices[loop.vertex_index].co
        roof_uv.data[loop.index].uv = ((across + width) / (2 * width), (along + depth) / (2 * depth))
    roof = bpy.data.objects.new("Copper roof", roof_mesh)
    bpy.context.collection.objects.link(roof)
    roof.data.materials.append(copper)
    body.append(roof)
    for side in (-1, 1):
        body.append(box("Copper eave", (3.97, 0.07, 0.09), (0, side * depth, eave - 0.012), patina, bevel=0.009))
        body.append(box("Copper eave", (0.07, 3.03, 0.09), (side * width, 0, eave - 0.012), patina, bevel=0.009))
        for index in range(-4, 5):
            across = index * 0.413
            peak_across = min(ridge, max(-ridge, across))
            body.append(between("Raised copper joint", (across, side * depth, eave + 0.012), (peak_across, 0, peak + 0.012), 0.015, patina, vertices=6))
        for along in (-0.76, 0.0, 0.76):
            body.append(between("Copper hip joint", (side * width, along, eave + 0.01), (side * ridge, 0, peak + 0.011), 0.014, patina, vertices=6))
        for along in (-depth, depth):
            body.append(between("Folded hip cap", (side * width, along, eave + 0.018), (side * ridge, 0, peak + 0.023), 0.023, patina, vertices=6))
    body.append(box("Raised copper ridge", (1.87, 0.105, 0.09), (0, 0, peak + 0.02), patina, bevel=0.013))
    body.append(box("Chimney", (0.42, 0.4, 1.03), (0.93, 0.56, 2.72), stone, bevel=0.033))
    body.append(box("Chimney cap", (0.51, 0.48, 0.105), (0.93, 0.56, 3.25), dark, bevel=0.016))
    body.append(box("Door recess", (0.72, 0.087, 1.16), (0, -1.295, 0.92), dark, bevel=0.019))
    for column in (-2, -1, 0, 1, 2):
        body.append(box("Door plank", (0.103, 0.084, 1.02), (column * 0.107, -1.334, 0.902), timber, bevel=0.007))
    for side in (-1, 1):
        body.append(box("Door jamb", (0.065, 0.13, 1.18), (side * 0.32, -1.37, 0.928), timber, bevel=0.008))
    body.append(box("Door lintel", (0.77, 0.13, 0.085), (0, -1.37, 1.526), timber, bevel=0.012))
    for height in (0.62, 1.28):
        body.append(box("Strap hinge", (0.188, 0.025, 0.039), (-0.207, -1.393, height), latch, bevel=0.006))
    body.append(box("Door pull", (0.056, 0.075, 0.102), (0.194, -1.404, 0.927), latch, bevel=0.007))

    def add_window(x, y, z, angle):
        def part(name, size, across, depth, rise, mat):
            location = (x + across * math.cos(angle) + depth * math.sin(angle), y + across * math.sin(angle) - depth * math.cos(angle), z + rise)
            body.append(box(name, size, location, mat, rotation=(0, 0, angle), bevel=0.008))

        part("Window reveal", (0.57, 0.065, 0.56), 0, 0.025, 0, dark)
        part("Glazing", (0.437, 0.069, 0.423), 0, 0.042, 0, window)
        part("Stone sill", (0.62, 0.15, 0.078), 0, 0.065, -0.255, stone)
        part("Head trim", (0.58, 0.098, 0.07), 0, 0.057, 0.241, timber)
        for side in (-1, 1):
            part("Window side trim", (0.062, 0.098, 0.504), side * 0.244, 0.057, 0, timber)
        part("Vertical mullion", (0.032, 0.062, 0.44), 0, 0.085, 0, dark)
        part("Horizontal mullion", (0.465, 0.062, 0.032), 0, 0.085, 0.02, dark)

    for x in (-1.08, 1.08):
        add_window(x, -1.275, 1.22, 0)
        add_window(x, 1.275, 1.22, math.pi)
    for side in (-1, 1):
        add_window(side * 1.725, 0, 1.2, side * math.pi / 2)
    body.append(box("Front step", (0.86, 0.5, 0.16), (0, -1.63, 0.18), stone, bevel=0.025))

    join(body, "KeeperCottage")
    export("keeper-cottage")


def relay():
    reset()
    stone = material("Relay stone", "#78827d", 0.76)
    stone_dark = material("Relay wet stone", "#4b5756", 0.8)
    timber = material("Relay timber", "#533d2e", 0.86)
    iron = material("Relay iron", "#303b3b", 0.45, 0.58)
    copper = material("Relay copper", "#805d37", 0.42, 0.5)
    lens = material("Relay lens", "#ffc777", 0.2, 0.08, "#ff9c34", 4.8)

    body = []
    body.append(cylinder("Stone plinth", 1.18, 0.24, (0, 0, 0.12), stone_dark, vertices=8, bevel=0.03))
    body.append(cylinder("Stone cap", 1.0, 0.18, (0, 0, 0.31), stone, vertices=8, taper=0.92, bevel=0.03))
    for index in range(8):
        angle = index / 8 * math.tau
        body.append(box("Plinth block", (0.34, 0.28, 0.18), (math.cos(angle) * 0.98, math.sin(angle) * 0.98, 0.12), stone, rotation=(0, 0, -angle), bevel=0.02))
    for index, (x, y) in enumerate(((-0.58, -0.34), (-0.58, 0.34), (0.58, -0.34), (0.58, 0.34))):
        body.append(box("Timber upright", (0.16, 0.16, 1.45), (x, y, 0.96), timber, rotation=(0, (-0.08 if x < 0 else 0.08), (-0.08 if y < 0 else 0.08)), bevel=0.018))
    for z in (0.45, 1.45):
        for y in (-0.34, 0.34):
            body.append(box("Timber brace", (1.1, 0.12, 0.12), (0, y, z), timber, rotation=(0.02, 0, 0), bevel=0.015))
        for x in (-0.58, 0.58):
            body.append(box("Timber brace", (0.12, 0.7, 0.12), (x, 0, z), timber, bevel=0.015))
    for z in (1.39, 2.01):
        body.append(cylinder("Lantern cage rim", 0.43, 0.065, (0, 0, z), iron, vertices=12, bevel=0.01))
    for index in range(6):
        angle = index * math.tau / 6
        body.append(between("Lantern cage upright", (math.cos(angle) * 0.39, math.sin(angle) * 0.39, 1.39), (math.cos(angle) * 0.39, math.sin(angle) * 0.39, 2.01), 0.024, iron, vertices=6))
    body.append(cylinder("Lantern glass", 0.34, 0.58, (0, 0, 1.7), lens, vertices=8))
    body.append(cylinder("Lantern cap", 0.55, 0.22, (0, 0, 2.06), copper, vertices=8, taper=0.68))
    body.append(cylinder("Lantern finial", 0.08, 0.3, (0, 0, 2.3), iron, vertices=6, taper=0.2))
    body.append(box("Ladder left", (0.08, 0.08, 1.45), (-0.88, 0.24, 0.92), timber, rotation=(0, -0.08, 0), bevel=0.01))
    body.append(box("Ladder right", (0.08, 0.08, 1.45), (-0.66, 0.24, 0.92), timber, rotation=(0, -0.08, 0), bevel=0.01))
    for index in range(5):
        body.append(box("Ladder rung", (0.29, 0.06, 0.055), (-0.77, 0.24, 0.4 + index * 0.25), timber, bevel=0.008))
    body.append(box("Signal arm", (1.8, 0.09, 0.09), (0, -0.2, 1.31), iron, bevel=0.012))
    for side in (-1, 1):
        body.append(sphere("Signal lamp", (0.1, 0.1, 0.1), (side * 0.9, -0.2, 1.31), lens, subdivisions=1))

    body.append(box("Receiver control case", (0.44, 0.2, 0.36), (0, -0.4, 0.94), iron, bevel=0.025))
    body.append(cylinder("Receiver dial bezel", 0.10, 0.025, (-0.06, -0.516, 0.97), copper, vertices=16, rotation=(math.pi / 2, 0, 0), bevel=0.005))
    body.append(cylinder("Receiver dial glass", 0.076, 0.027, (-0.06, -0.533, 0.97), lens, vertices=16, rotation=(math.pi / 2, 0, 0)))
    for z in (0.88, 0.97, 1.06):
        body.append(box("Receiver vent", (0.10, 0.014, 0.018), (0.13, -0.51, z), copper, bevel=0.004))
    for x in (-0.18, 0.18):
        for z in (0.80, 1.08):
            body.append(sphere("Case fastener", (0.016, 0.008, 0.016), (x, -0.508, z), copper, subdivisions=1))
    cable = [(0.20 + math.sin(index / 12 * math.pi) * 0.1, -0.40, 0.76 - index / 12 * 0.26) for index in range(13)]
    for start, end in zip(cable, cable[1:]):
        body.append(between("Signal cable", start, end, 0.016, iron, vertices=6))

    join(body, "RelayStation")
    export("relay-station")


def dock():
    reset()
    wood = material("Wet dock timber", "#604532", 0.84)
    wood_dark = material("Dock dark timber", "#372c25", 0.9)
    rope = material("Dock rope", "#9b835d", 0.95)
    iron = material("Dock hardware", "#3a4140", 0.45, 0.55)
    salt = material("Dried salt", "#c6c4b5", 0.92)

    body = []
    for index in range(18):
        y = -4.3 + index * 0.48
        body.append(box("Deck plank", (4.4, 0.43, 0.13), (0, y, 0.13), wood if index % 3 else wood_dark, rotation=(0, 0, (RNG.random() - 0.5) * 0.012), bevel=0.018))
        for x in (-1.91, 1.91):
            body.append(cylinder("Recessed deck nail", 0.021, 0.007, (x, y, 0.198), iron, vertices=6))
    for x in (-1.95, 1.95):
        body.append(box("Long beam", (0.16, 8.2, 0.18), (x, 0, 0.02), wood_dark, bevel=0.02))
        for index in range(6):
            body.append(box("Piling", (0.18, 0.18, 1.55), (x, -3.4 + index * 1.38, -0.55), wood_dark, bevel=0.02))
    for side in (-1, 1):
        for index in range(5):
            y = -3.5 + index * 1.55
            body.append(box("Rail post", (0.15, 0.15, 1.03), (side * 2.08, y, 0.48), wood_dark, bevel=0.018))
        body.append(box("Rail top", (0.1, 7.7, 0.09), (side * 2.08, 0.15, 0.95), wood, bevel=0.012))
    for side in (-1, 1):
        for span in range(4):
            points = [(side * 2.08, -3.5 + (span + index / 8) * 1.55, 0.76 - math.sin(index / 8 * math.pi) * 0.14) for index in range(9)]
            for start, end in zip(points, points[1:]):
                body.append(between("Sagging safety rope", start, end, 0.018, rope, vertices=5))
    for x, y in ((-1.7, 2.2), (1.5, -2.7)):
        body.append(torus("Rope coil", 0.28, 0.035, (x, y, 0.24), rope, major_segments=12, minor_segments=4))
        body.append(cylinder("Mooring cleat", 0.06, 0.34, (x + 0.3, y + 0.25, 0.31), iron, vertices=6, rotation=(0, math.pi / 2, 0)))
    body.append(box("Crate", (0.65, 0.65, 0.58), (1.55, 2.35, 0.45), wood, rotation=(0, 0.18, 0), bevel=0.035))
    body.append(box("Crate strap", (0.69, 0.07, 0.61), (1.55, 2.35, 0.45), iron, rotation=(0, 0.18, 0), bevel=0.008))
    for index in range(4):
        body.append(box("Crate board seam", (0.60, 0.012, 0.018), (1.55, 2.018, 0.23 + index * 0.14), wood_dark, bevel=0.002))

    join(body, "DockTerrace")
    export("dock-terrace")


def rock(name, seed, size, location=(0, 0, 0), moss=True):
    rng = random.Random(seed)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=location)
    obj = bpy.context.object
    for vertex in obj.data.vertices:
        direction = vertex.co.normalized()
        noise = 0.86 + rng.random() * 0.28
        ledge = 1 + 0.1 * math.sin(vertex.co.z * 7.5 + vertex.co.x * 4.1)
        vertex.co.x *= size[0] * noise * ledge
        vertex.co.y *= size[1] * noise * ledge
        vertex.co.z *= size[2] * noise
        if vertex.co.z < 0:
            vertex.co.z *= 0.35
    for polygon in obj.data.polygons:
        polygon.use_smooth = False
    rock_mat = material(f"{name} basalt", "#4b5353", 0.82)
    obj.data.materials.append(rock_mat)

    pieces = [obj]
    if moss:
        moss_mat = material(f"{name} moss", "#5f6941", 0.94)
        cap = sphere(f"{name} moss cap", (size[0] * 0.77, size[1] * 0.75, size[2] * 0.22), (location[0], location[1], location[2] + size[2] * 0.57), moss_mat, subdivisions=1)
        for vertex in cap.data.vertices:
            vertex.co.x *= 0.9 + rng.random() * 0.18
            vertex.co.y *= 0.9 + rng.random() * 0.18
        pieces.append(cap)

    joined = join(pieces, name, Vector(location))
    return joined


def rocks():
    reset()
    rock("RockBasaltA", 111, (1.35, 1.0, 0.8), moss=True)
    rock("RockBasaltB", 229, (1.05, 1.4, 1.25), location=(3.1, 0, 0), moss=True)
    rock("RockBasaltC", 317, (1.7, 1.15, 0.65), location=(6.0, 0, 0), moss=False)
    rock("RockBasaltD", 431, (0.8, 0.78, 1.5), location=(8.0, 0, 0), moss=True)
    export("rocks")


def main():
    hero()
    bug("worker")
    bug("swift")
    bug("armor")
    lighthouse()
    cottage()
    relay()
    dock()
    rocks()
    print("Built Bug Tide Blender sample assets.")


if __name__ == "__main__":
    arguments = argparse.ArgumentParser()
    arguments.add_argument("--only", choices=("hero", "keeper-cottage", "relay-station", "dock-terrace"))
    args = arguments.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])
    if args.only:
        bpy.context.preferences.filepaths.save_version = 0
        {"hero": hero, "keeper-cottage": cottage, "relay-station": relay, "dock-terrace": dock}[args.only]()
    else:
        main()
