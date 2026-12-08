"""Pose the coastal warden around a two-handed harpoon rifle.

The scan ships with both arms hanging at its sides. Those arms are tucked into
the coat, then clean cloth sleeves, gripping gloves and a compact bullpup lance
are generated over the existing body so the silhouette stays intact in motion.
"""

import math

import bpy
from mathutils import Matrix, Vector


REST = {
    "R": [
        Vector((0.30, 0.00, 1.88)),
        Vector((0.37, -0.13, 1.50)),
        Vector((0.49, -0.30, 1.28)),
        Vector((0.49, -0.36, 1.22)),
    ],
    "L": [
        Vector((-0.30, 0.00, 1.88)),
        Vector((-0.37, -0.02, 1.50)),
        Vector((-0.48, -0.02, 1.17)),
        Vector((-0.48, -0.07, 1.10)),
    ],
}
RADII = (0.175, 0.135, 0.125)

RIGHT_GRIP = Vector((-0.070, -0.34, 1.53))
LEFT_GRIP = Vector((-0.150, -0.57, 1.55))
BARREL = (LEFT_GRIP - RIGHT_GRIP).normalized()
RIGHT = Vector((0, 0, 1)).cross(BARREL).normalized()
UP = BARREL.cross(RIGHT).normalized()
RIGHT_WRIST = RIGHT_GRIP - BARREL * 0.02 + UP * 0.055
LEFT_WRIST = LEFT_GRIP - BARREL * 0.075 - UP * 0.025


def segment(point, start, end):
    axis = end - start
    parameter = max(0.0, min(1.0, (point - start).dot(axis) / axis.length_squared))
    return (point - (start + axis * parameter)).length, parameter


def arm_weight(point, side):
    joints = REST[side]
    best = None
    for index in range(3):
        distance, parameter = segment(point, joints[index], joints[index + 1])
        ratio = distance / RADII[index]
        if best is None or ratio < best[0]:
            best = (ratio, parameter, index)
    ratio, parameter, index = best
    if ratio > 1.0:
        return None
    weight = 1.0 - ratio
    if index == 0:
        depth = (point.x - (0.255 if side == "R" else -0.255)) * (1 if side == "R" else -1)
        weight *= max(0.0, min(1.0, depth / 0.07))
        weight *= max(0.0, min(1.0, (point.z - 1.38) / 0.18))
        if weight <= 0.02:
            return None
    return index, parameter, weight


def pose_arms(body):
    """Tuck the original hanging arms into the coat for the posed sleeves."""
    selected = {}
    for vertex in body.data.vertices:
        for side in "RL":
            found = arm_weight(vertex.co, side)
            if found:
                selected[vertex.index] = (side, *found)
                break
    if len(selected) < 2000:
        raise RuntimeError(f"Arm selection found only {len(selected)} vertices")

    keys = body.data.shape_keys
    stride_offsets = {}
    if keys:
        basis = keys.key_blocks.get("Basis")
        if basis:
            for name in ("HeroStrideA", "HeroStrideB"):
                key = keys.key_blocks.get(name)
                if key:
                    stride_offsets[name] = [key.data[index].co - basis.data[index].co for index in range(len(body.data.vertices))]

    for index, (side, _part, _parameter, _weight) in selected.items():
        vertex = body.data.vertices[index]
        shoulder = REST[side][0]
        offset = vertex.co - shoulder
        distance = min(1.0, max(0.0, (offset.length - 0.09) / 0.24))
        ease = distance * distance * (3 - 2 * distance)
        tuck = Vector((-0.055 if side == "R" else 0.055, 0.045, -0.025)) * ease
        vertex.co = shoulder + offset * (1 - ease * 0.94) + tuck
    positions = [value for vertex in body.data.vertices for value in vertex.co]
    body.data.update()
    if keys:
        basis = keys.key_blocks.get("Basis")
        if basis:
            basis.data.foreach_set("co", positions)
        for name in ("HeroStrideA", "HeroStrideB"):
            key = keys.key_blocks.get(name)
            if key:
                stride = stride_offsets[name]
                shaped = [positions[index * 3 + axis] + stride[index][axis] for index in range(len(body.data.vertices)) for axis in range(3)]
                key.data.foreach_set("co", shaped)
                key.value = 0.0
                key.mute = False
    print(f"HERO_AIM_ARMS={len(selected)}")


def srgb(value):
    return tuple(channel ** 2.2 for channel in value)


def material(name, color, roughness, metallic=0.0, emission=None, strength=0.0):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    tree = result.node_tree
    tree.nodes.clear()
    output = tree.nodes.new("ShaderNodeOutputMaterial")
    shader = tree.nodes.new("ShaderNodeBsdfPrincipled")
    tree.links.new(shader.outputs["BSDF"], output.inputs["Surface"])
    shader.inputs["Base Color"].default_value = (*srgb(color), 1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if emission:
        shader.inputs["Emission Color"].default_value = (*srgb(emission), 1)
        shader.inputs["Emission Strength"].default_value = strength
    return result


def finish(obj, mat, smooth=True):
    obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = smooth
    return obj


def cylinder(name, start, end, radius_start, radius_end, mat, vertices=18):
    axis = end - start
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius_start,
        radius2=radius_end,
        depth=axis.length,
        end_fill_type="NGON",
        location=(start + end) * 0.5,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(axis.normalized())
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return finish(obj, mat)


def torus(name, radius, width, location, mat, axis):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=radius,
        minor_radius=width,
        major_segments=14,
        minor_segments=5,
        location=location,
    )
    obj = bpy.context.object
    obj.name = name
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(axis).normalized())
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return finish(obj, mat)


def box(name, size, location, mat, bevel=0.012, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    modifier = obj.modifiers.new("Worn edges", "BEVEL")
    modifier.width = bevel
    modifier.segments = 2
    modifier.limit_method = "ANGLE"
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return finish(obj, mat)


def ellipsoid(name, center, radii, mat, axes, segments=10, rings=6):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, location=(0, 0, 0))
    obj = bpy.context.object
    obj.name = name
    obj.scale = radii
    basis = Matrix((axes[0], axes[1], axes[2])).transposed()
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = basis.to_quaternion()
    obj.location = center
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return finish(obj, mat)


def tube_path(name, points, radii, mat, normal, sides=7):
    points = [Vector(point) for point in points]
    normal = Vector(normal).normalized()
    vertices = []
    for index, point in enumerate(points):
        if index == 0:
            tangent = (points[1] - point).normalized()
        elif index == len(points) - 1:
            tangent = (point - points[index - 1]).normalized()
        else:
            tangent = (points[index + 1] - points[index - 1]).normalized()
        across = normal - tangent * normal.dot(tangent)
        if across.length < 1e-5:
            across = tangent.cross(Vector((1, 0, 0)))
        across.normalize()
        other = tangent.cross(across).normalized()
        radius = radii[index]
        for side in range(sides):
            angle = side * 6.283185307 / sides
            vertices.append(point + across * (radius * math.cos(angle)) + other * (radius * math.sin(angle)))
    faces = []
    for row in range(len(points) - 1):
        for side in range(sides):
            first = row * sides + side
            following = row * sides + (side + 1) % sides
            faces.append((first, following, following + sides, first + sides))
    faces.append(tuple(reversed(range(sides))))
    last = (len(points) - 1) * sides
    faces.append(tuple(last + side for side in range(sides)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(vertex) for vertex in vertices], [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj, mat)


def build_gripping_gloves(leather):
    """Replace the scanned open palms with compact gloved gripping hands."""
    parts = []
    grip_center = RIGHT_GRIP + BARREL * 0.045 + UP * (-0.075)
    right_palm = grip_center + RIGHT * 0.010 + BARREL * 0.012
    parts.append(ellipsoid("Right glove fist", right_palm, (0.055, 0.061, 0.071), leather, (RIGHT, BARREL, UP)))
    parts.append(tube_path(
        "Right glove cuff",
        [RIGHT_WRIST - (right_palm - RIGHT_WRIST).normalized() * 0.025, right_palm],
        [0.052, 0.045],
        leather,
        UP,
        sides=8,
    ))
    for index, lift in enumerate((-0.043, -0.014, 0.015, 0.043)):
        parts.append(ellipsoid(
            f"Right glove finger ridge {index + 1}",
            grip_center + BARREL * 0.062 + UP * lift,
            (0.044, 0.010, 0.012),
            leather,
            (RIGHT, BARREL, UP),
            segments=8,
            rings=5,
        ))
    parts.append(tube_path(
        "Right glove thumb",
        [
            right_palm + UP * 0.049 + RIGHT * 0.006,
            grip_center + RIGHT * 0.048 + BARREL * (-0.030) + UP * 0.032,
            grip_center - RIGHT * 0.015 + BARREL * (-0.046) + UP * 0.010,
        ],
        (0.015, 0.014, 0.011),
        leather,
        UP,
    ))

    left_palm = LEFT_GRIP - RIGHT * 0.015 - UP * 0.026
    parts.append(ellipsoid("Left glove fist", left_palm, (0.063, 0.074, 0.052), leather, (RIGHT, BARREL, UP)))
    parts.append(tube_path(
        "Left glove cuff",
        [LEFT_WRIST - (left_palm - LEFT_WRIST).normalized() * 0.025, left_palm],
        [0.052, 0.045],
        leather,
        BARREL,
        sides=8,
    ))
    for index, along in enumerate((-0.052, -0.018, 0.017, 0.052)):
        parts.append(ellipsoid(
            f"Left glove finger ridge {index + 1}",
            LEFT_GRIP + BARREL * along - UP * 0.061 + RIGHT * 0.016,
            (0.012, 0.052, 0.011),
            leather,
            (RIGHT, BARREL, UP),
            segments=8,
            rings=5,
        ))
    parts.append(tube_path(
        "Left glove thumb",
        [
            left_palm + BARREL * (-0.030) + UP * 0.014,
            LEFT_GRIP + BARREL * (-0.050) + RIGHT * 0.040 + UP * 0.010,
            LEFT_GRIP + BARREL * (-0.078) + RIGHT * 0.018 + UP * 0.036,
        ],
        (0.015, 0.014, 0.011),
        leather,
        BARREL,
    ))

    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    gloves = bpy.context.object
    gloves.name = "HeroGloves"
    gloves.data.name = "HeroGloves"
    return gloves


def build_replacement_arms(sleeve, cuff):
    """Build clean cloth sleeves along the aimed shoulder-elbow-wrist arc."""
    paths = {
        "R": [
            (Vector((0.31, 0.00, 1.86)), 0.086),
            (Vector((0.34, -0.02, 1.80)), 0.088),
            (Vector((0.38, -0.06, 1.72)), 0.083),
            (Vector((0.41, -0.11, 1.62)), 0.078),
            (Vector((0.41, -0.16, 1.52)), 0.073),
            (Vector((0.36, -0.21, 1.47)), 0.075),
            (Vector((0.24, -0.26, 1.49)), 0.069),
            (Vector((0.08, -0.30, 1.53)), 0.061),
            (RIGHT_WRIST, 0.052),
        ],
        "L": [
            (Vector((-0.31, 0.00, 1.86)), 0.086),
            (Vector((-0.34, -0.02, 1.80)), 0.088),
            (Vector((-0.38, -0.06, 1.72)), 0.083),
            (Vector((-0.41, -0.11, 1.62)), 0.078),
            (Vector((-0.42, -0.18, 1.52)), 0.073),
            (Vector((-0.40, -0.28, 1.47)), 0.075),
            (Vector((-0.33, -0.39, 1.49)), 0.069),
            (Vector((-0.22, -0.49, 1.52)), 0.061),
            (LEFT_WRIST, 0.052),
        ],
    }
    def smooth(entries, samples=15):
        controls = [point for point, _radius in entries]
        radii = [radius for _point, radius in entries]
        points = []
        sampled_radii = []
        for index in range(samples):
            position = index / (samples - 1) * (len(controls) - 1)
            span = min(int(position), len(controls) - 2)
            t = position - span
            p0 = controls[max(0, span - 1)]
            p1 = controls[span]
            p2 = controls[span + 1]
            p3 = controls[min(len(controls) - 1, span + 2)]
            point = 0.5 * (
                p1 * 2
                + (p2 - p0) * t
                + (p0 * 2 - p1 * 5 + p2 * 4 - p3) * t * t
                + (p1 * 3 - p0 - p2 * 3 + p3) * t * t * t
            )
            points.append(point)
            sampled_radii.append(radii[span] * (1 - t) + radii[span + 1] * t)
        return points, sampled_radii

    parts = []
    for side, entries in paths.items():
        points, radii = smooth(entries)
        parts.append(tube_path(f"{side} tailored sleeve", points, radii, sleeve, Vector((0, 1, 0)), sides=12))
        direction = (points[-1] - points[-2]).normalized()
        parts.append(tube_path(
            f"{side} rolled cuff",
            [points[-1] - direction * 0.07, points[-1] + direction * 0.015],
            (0.060, 0.052),
            cuff,
            Vector((0, 0, 1)),
            sides=10,
        ))

    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    sleeves = bpy.context.object
    sleeves.name = "HeroSleeves"
    sleeves.data.name = "HeroSleeves"
    return sleeves


def build_two_handed_weapon(leather, brass, steel, glow):
    canvas = material("Warden rifle canvas", (0.47, 0.43, 0.33), 0.9)
    grip_offset = 0.045
    support_distance = (LEFT_GRIP - RIGHT_GRIP).length

    def at(distance, side=0.0, lift=0.0):
        return Vector((side, -distance, lift))

    parts = []
    parts.append(cylinder("Stock comb", at(-0.18, 0, 0.015), at(-0.01, 0, 0.035), 0.058, 0.072, leather, 10))
    parts.append(box("Stock butt", (0.085, 0.12, 0.14), at(-0.23, 0, -0.005), leather, 0.026))
    parts.append(box("Stock cheek", (0.06, 0.13, 0.022), at(-0.11, 0, 0.075), canvas, 0.01))
    parts.append(cylinder("Receiver", at(-0.03, 0, 0.01), at(0.17, 0, 0.01), 0.056, 0.049, steel, 10))
    parts.append(box("Receiver side plate", (0.018, 0.16, 0.055), at(0.04, 0.052, 0.01), brass, 0.005))
    parts.append(box("Pistol grip", (0.062, 0.075, 0.13), at(grip_offset, 0, -0.11), leather, 0.018, (0.18, 0, 0)))
    parts.append(box("Trigger guard", (0.055, 0.095, 0.016), at(grip_offset + 0.035, 0, -0.075), brass, 0.006))
    parts.append(cylinder("Handguard", at(support_distance - 0.10, 0, 0), at(support_distance + 0.13, 0, 0), 0.044, 0.040, leather, 10))
    parts.append(box("Handguard top rail", (0.03, 0.24, 0.015), at(support_distance + 0.01, 0, 0.043), steel, 0.003))
    parts.append(cylinder("Barrel jacket", at(support_distance + 0.13), at(support_distance + 0.39), 0.031, 0.026, steel, 14))
    parts.append(cylinder("Barrel tube", at(support_distance + 0.39), at(support_distance + 0.52), 0.017, 0.015, steel, 12))
    parts.append(torus("Muzzle collar", 0.034, 0.009, at(support_distance + 0.52), brass, (0, 1, 0)))
    parts.append(cylinder("Harpoon tip", at(support_distance + 0.52), at(support_distance + 0.68), 0.021, 0.0, brass, 6))
    for side in (-1, 1):
        parts.append(box("Harpoon barb", (0.016, 0.055, 0.009), at(support_distance + 0.59, side * 0.018, -0.008), brass, 0.002, (0, 0, side * 0.32)))
    for distance in (-0.05, 0.35, 0.47):
        parts.append(torus("Barrel band", 0.049 if distance < 0.4 else 0.036, 0.007, at(distance), brass, (0, 1, 0)))
    parts.append(box("Sight rail", (0.018, 0.20, 0.012), at(0.12, 0, 0.071), brass, 0.002))
    parts.append(cylinder("Sight housing", at(0.14, 0, 0.088), at(0.20, 0, 0.088), 0.022, 0.018, steel, 10))
    parts.append(torus("Sight lens", 0.019, 0.0035, at(0.201, 0, 0.088), glow, (0, 1, 0)))
    parts.append(torus("Right hand strap", 0.055, 0.014, at(grip_offset, 0, -0.01), leather, (0, 1, 0)))
    parts.append(torus("Left hand strap", 0.049, 0.014, at(support_distance, 0, 0), leather, (0, 1, 0)))
    parts.append(box("Left palm cradle", (0.062, 0.08, 0.018), at(support_distance, 0, -0.045), leather, 0.009))

    bpy.ops.object.select_all(action="DESELECT")
    for part in parts:
        part.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    weapon = bpy.context.object
    weapon.name = "Weapon"
    weapon.data.name = "Weapon"
    weapon.location = RIGHT_GRIP
    weapon.rotation_mode = "QUATERNION"
    weapon.rotation_quaternion = Vector((0, -1, 0)).rotation_difference(BARREL)
    return weapon
