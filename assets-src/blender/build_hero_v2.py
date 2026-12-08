"""Finish the generated coastal warden as a game-ready Bug Tide hero.

The base form and color atlas come from the Hunyuan image-to-3D evaluation in
output/hero-v2. This script adds a readable masked silhouette, wrist harpoon,
cloth-and-metal detail, and two opposing walking morphs.
"""

from pathlib import Path
import math

import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "assets-src" / "references" / "hero-body.glb"
MODEL = ROOT / "public" / "models" / "hero.glb"
BLEND = ROOT / "assets-src" / "blender" / "hero-v2.blend"


def srgb(value):
    value = value.lstrip("#")
    channels = tuple(int(value[index:index + 2], 16) / 255 for index in (0, 2, 4))
    return tuple(channel ** 2.2 for channel in channels)


def material(name, color, roughness=0.55, metallic=0.0, emission=None, strength=0.0):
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


def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for collection in list(bpy.data.collections):
        if collection.users == 0:
            bpy.data.collections.remove(collection)


def finish(obj, name, mat, smooth=False, bevel=0.0, segments=3):
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    for polygon in obj.data.polygons:
        polygon.use_smooth = smooth
    if bevel > 0:
        modifier = obj.modifiers.new("Soft machined edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = segments
        modifier.limit_method = "ANGLE"
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def box(name, size, location, mat, rotation=(0, 0, 0), bevel=0.0, segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, bevel=bevel, segments=segments)


def cylinder(name, radius, depth, location, mat, vertices=24, rotation=(0, 0, 0), taper=1.0, smooth=True, bevel=0.0):
    bpy.ops.mesh.primitive_cone_add(
        vertices=vertices,
        radius1=radius,
        radius2=radius * taper,
        depth=depth,
        end_fill_type="NGON",
        location=location,
        rotation=rotation,
    )
    return finish(bpy.context.object, name, mat, smooth=smooth, bevel=bevel, segments=2)


def sphere(name, scale, location, mat, rotation=(0, 0, 0), smooth=True):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=1, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, smooth=smooth)


def torus(name, major, minor, location, mat, rotation=(0, 0, 0), major_segments=28, minor_segments=7, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major,
        minor_radius=minor,
        major_segments=major_segments,
        minor_segments=minor_segments,
        location=location,
        rotation=rotation,
    )
    obj = bpy.context.object
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat, smooth=True)


def between(name, start, end, radius, mat, vertices=10):
    start = Vector(start)
    end = Vector(end)
    direction = end - start
    obj = cylinder(name, radius, direction.length, (start + end) * 0.5, mat, vertices=vertices)
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(direction.normalized())
    return obj


def join(objects, name):
    objects = [obj for obj in objects if obj and obj.name in bpy.data.objects]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    result = bpy.context.object
    result.name = name
    return result


def smoothstep(start, end, value):
    t = max(0.0, min(1.0, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


def import_base():
    reset()
    bpy.ops.import_scene.gltf(filepath=str(SOURCE))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    if len(meshes) != 1:
        raise RuntimeError(f"Expected one body mesh, received {len(meshes)}")
    body = meshes[0]
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    body.name = "HeroBody"
    body.data.name = "HeroBody"
    body.data.materials[0].name = "Warden painted cloth"
    mesh = body.data
    mesh.calc_loop_triangles()
    triangles = len(mesh.loop_triangles)
    if triangles > 42000:
        modifier = body.modifiers.new("Hero game budget", "DECIMATE")
        modifier.decimate_type = "COLLAPSE"
        modifier.ratio = 42000 / triangles
        modifier.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    for polygon in mesh.polygons:
        polygon.use_smooth = True
    return body


def add_walk_morphs(body):
    body.shape_key_add(name="Basis", from_mix=False)
    stride_a = body.shape_key_add(name="HeroStrideA", from_mix=False)
    stride_b = body.shape_key_add(name="HeroStrideB", from_mix=False)
    for index, vertex in enumerate(body.data.vertices):
        point = vertex.co.copy()
        side = 1 if point.x >= 0 else -1
        lower = 1 - smoothstep(0.79, 1.18, point.z)
        lateral = smoothstep(0.015, 0.15, abs(point.x))
        weight = lower * lateral
        if weight <= 0:
            continue
        pivot = Vector((side * 0.16, 0.0, 1.17))
        relative = point - pivot
        for key, angle in ((stride_a, side * 0.255), (stride_b, -side * 0.255)):
            rotated = Matrix.Rotation(angle * weight, 4, "X") @ relative
            value = rotated + pivot
            value.x = point.x + (value.x - point.x) * 0.35
            key.data[index].co = value
    return [stride_a, stride_b]


def add_mask(leather, brass, rubber, glass, steel):
    parts = [
        sphere("Mask inner gasket", (0.163, 0.117, 0.141), (0, -0.151, 2.114), rubber),
        sphere("Smoked storm visor", (0.158, 0.094, 0.071), (0, -0.186, 2.184), glass),
        torus("Visor edge", 0.098, 0.007, (0, -0.222, 2.184), brass, rotation=(math.pi / 2, 0, 0), scale=(1.47, 0.65, 1), major_segments=48),
        sphere("Breather shroud", (0.113, 0.074, 0.062), (0, -0.214, 2.071), steel),
    ]
    for offset in (-0.04, -0.02, 0, 0.02, 0.04):
        parts.append(box("Breather intake", (0.009, 0.011, 0.034), (offset, -0.285, 2.071), rubber, bevel=0.004))
    for side in (-1, 1):
        parts.append(between("Temple strap", (side * 0.139, -0.215, 2.184), (side * 0.157, -0.084, 2.183), 0.011, leather, vertices=12))
    return join(parts, "TideMask")


def add_lantern_cage(leather, brass, glow):
    parts = [
        box("Lamp backplate", (0.143, 0.061, 0.182), (0.259, 0.021, 1.877), leather, bevel=0.031),
        torus("Lamp guard front", 0.069, 0.009, (0.259, -0.113, 1.877), brass, rotation=(math.pi / 2, 0, 0), major_segments=32),
        torus("Lamp guard back", 0.073, 0.008, (0.259, -0.015, 1.877), brass, rotation=(math.pi / 2, 0, 0), major_segments=32),
    ]
    for side in (-1, 1):
        parts.append(between("Lamp guard bar", (0.259 + side * 0.064, -0.11, 1.817), (0.259 + side * 0.064, -0.11, 1.937), 0.006, brass))
    parts.append(between("Lamp guard top", (0.198, -0.11, 1.937), (0.32, -0.11, 1.937), 0.006, brass))
    parts.append(between("Lamp guard bottom", (0.198, -0.11, 1.817), (0.32, -0.11, 1.817), 0.006, brass))
    parts.append(cylinder("Lamp hook", 0.012, 0.09, (0.259, 0.02, 1.983), brass, vertices=12, rotation=(0, math.pi / 2, 0)))
    parts.append(sphere("Amber lamp lens", (0.029, 0.017, 0.046), (0.259, -0.112, 1.877), glow))
    return join(parts, "LanternCage")


def add_weapon(leather, brass, steel, glow):
    parts = [
        box("Cuff mount", (0.105, 0.118, 0.13), (0, 0, 0), leather, bevel=0.035, segments=4),
        box("Harpoon receiver", (0.102, 0.255, 0.109), (0, -0.118, 0.039), steel, bevel=0.022, segments=4),
        box("Receiver brass side", (0.014, 0.167, 0.071), (0.058, -0.129, 0.041), brass, bevel=0.006),
        box("Receiver vent plate", (0.074, 0.061, 0.016), (0, -0.237, 0.091), brass, bevel=0.005),
        cylinder("Barrel shroud", 0.041, 0.214, (0, -0.349, 0.048), steel, vertices=24, rotation=(math.pi / 2, 0, 0), bevel=0.004),
        cylinder("Barrel", 0.024, 0.316, (0, -0.366, 0.048), steel, vertices=20, rotation=(math.pi / 2, 0, 0)),
        cylinder("Muzzle band", 0.048, 0.042, (0, -0.459, 0.048), brass, vertices=24, rotation=(math.pi / 2, 0, 0), bevel=0.004),
        box("Harpoon rail", (0.032, 0.35, 0.023), (0, -0.369, 0.107), brass, bevel=0.005),
        cylinder("Sight housing", 0.031, 0.081, (0, -0.17, 0.125), steel, vertices=20, rotation=(math.pi / 2, 0, 0)),
        cylinder("Sight lens", 0.022, 0.012, (0, -0.214, 0.125), glow, vertices=20, rotation=(math.pi / 2, 0, 0)),
        cylinder("Harpoon point", 0.032, 0.145, (0, -0.61, 0.107), brass, vertices=5, rotation=(math.pi / 2, 0, 0), taper=0.0),
    ]
    for side in (-1, 1):
        parts.append(box("Harpoon barb", (0.025, 0.094, 0.014), (side * 0.027, -0.56, 0.107), brass, rotation=(0, 0, side * 0.42), bevel=0.003))
        parts.append(between("Cuff rail", (side * 0.056, 0.012, -0.065), (side * 0.056, -0.205, 0.02), 0.009, brass))
    for y in (-0.058, -0.143, -0.228):
        parts.append(box("Receiver band", (0.111, 0.012, 0.1), (0, y, 0.04), brass, bevel=0.003))
    weapon = join(parts, "Weapon")
    weapon.location = (0.46, -0.045, 1.105)
    weapon.rotation_euler = (0.0, 0.0, -0.035)
    return weapon


def export():
    body = bpy.context.scene.objects.get("HeroBody")
    mesh = body.data
    mesh.calc_loop_triangles()
    print("HERO_STATS")
    print(f"body_triangles={len(mesh.loop_triangles)}")
    print(f"body_vertices={len(mesh.vertices)}")
    print(f"shape_keys={[key.name for key in mesh.shape_keys.key_blocks]}")
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            print(f"mesh={obj.name},triangles={len(obj.data.loop_triangles)},materials={len(obj.data.materials)}")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL),
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_morph=True,
        export_morph_normal=True,
        export_morph_tangent=False,
        export_image_format="AUTO",
        export_jpeg_quality=91,
    )
    print(f"EXPORTED={MODEL}")


def main():
    body = import_base()
    add_walk_morphs(body)
    leather = material("Warden oiled leather", "#3b2d27", 0.68, 0.03)
    rubber = material("Mask rubber", "#20292a", 0.71, 0.06)
    brass = material("Warden aged brass", "#9b7345", 0.37, 0.63)
    glass = material("Visor smoked glass", "#102f33", 0.13, 0.46, "#1d7778", 0.07)
    steel = material("Warden gunmetal", "#3b494c", 0.38, 0.67)
    glow = material("Warden signal amber", "#ffbb63", 0.26, 0.12, "#ff8c35", 1.8)
    add_mask(leather, brass, rubber, glass, steel)
    add_lantern_cage(leather, brass, glow)
    add_weapon(leather, brass, steel, glow)
    export()


if __name__ == "__main__":
    main()
