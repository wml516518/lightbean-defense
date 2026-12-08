"""Build the exposed-face hero with a separately textured and baked head."""

from pathlib import Path
import json
import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_hero_v2 as base


ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / "output" / "hero-v3"
HEAD = ROOT / "assets-src" / "references" / "head-uv.glb"
REFERENCE = ROOT / "assets-src" / "references" / "head-color-reference.png"
MODEL = WORK / "hero-candidate.glb" if "--candidate" in sys.argv else ROOT / "public" / "models" / "hero.glb"
BLEND = ROOT / "assets-src" / "blender" / "hero-v3.blend"


def clean_head():
    bpy.ops.import_scene.gltf(filepath=str(HEAD))
    head = next(obj for obj in bpy.context.selected_objects if obj.type == "MESH")
    bpy.context.view_layer.objects.active = head
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    head.name = "HeroHead"
    bm = bmesh.new()
    bm.from_mesh(head.data)
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00001)
    image = bpy.data.images.load(str(REFERENCE), check_existing=True)
    width, height = image.size
    pixels = np.array(image.pixels[:]).reshape(height, width, 4)
    discard = []
    for vertex in bm.verts:
        point = vertex.co
        u = (point.x + 0.004) / 0.264 + 0.5
        v = (point.z - 0.098) / 0.256 * 0.974 + 0.024
        if not (0.002 < u < 0.998 and 0.002 < v < 0.998):
            discard.append(vertex)
            continue
        color = pixels[int(v * (height - 1)), int(u * (width - 1)), :3]
        if min(color) > 0.9 or point.z < 0.098 or point.z > 0.355:
            discard.append(vertex)
    bmesh.ops.delete(bm, geom=discard, context="VERTS")
    remove_small_components(bm, 190)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(head.data)
    bm.free()
    head.data.update()
    for polygon in head.data.polygons:
        polygon.use_smooth = True
    head.data.calc_loop_triangles()
    print("CLEAN_HEAD", len(head.data.loop_triangles), tuple(head.dimensions))
    modifier = head.modifiers.new("Head runtime budget", "DECIMATE")
    modifier.ratio = min(1, 13500 / len(head.data.loop_triangles))
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    return head


def remove_small_components(mesh, minimum_vertices):
    seen = set()
    discard = []
    for vertex in mesh.verts:
        if vertex in seen:
            continue
        component = [vertex]
        seen.add(vertex)
        for current in component:
            for edge in current.link_edges:
                neighbor = edge.other_vert(current)
                if neighbor not in seen:
                    component.append(neighbor)
                    seen.add(neighbor)
        if len(component) < minimum_vertices:
            discard.extend(component)
    bmesh.ops.delete(mesh, geom=discard, context="VERTS")


def reshape_chin(head):
    for vertex in head.data.vertices:
        point = vertex.co
        if not (0.15 < point.z < 0.19 and abs(point.x) < 0.13 and point.y < 0.025):
            continue
        center = 1 - base.smoothstep(0.075, 0.125, abs(point.x + 0.004))
        vertical = base.smoothstep(0.15, 0.164, point.z) * (1 - base.smoothstep(0.176, 0.187, point.z))
        front = 1 - base.smoothstep(-0.008, 0.03, point.y)
        weight = center * vertical * front
        if weight:
            point.y += 0.0075 * weight
    head.data.update()


def texture_head(head):
    image = bpy.data.images.load(str(REFERENCE), check_existing=True)
    pixels = np.array(image.pixels[:]).reshape(image.size[1], image.size[0], 4)
    mesh = head.data
    mesh.calc_loop_triangles()
    size = 2048
    atlas = np.ones((size, size, 4), dtype=np.float32)
    atlas[:, :, :3] = (0.18, 0.1, 0.06)
    roughness = np.ones((512, 512, 4), dtype=np.float32)
    roughness[:, :, 1] = 0.62
    roughness[:, :, 2] = 0
    covered = np.zeros((size, size), dtype=bool)
    for triangle in mesh.loop_triangles:
        vertices = np.array([mesh.vertices[index].co[:] for index in triangle.vertices])
        uv = np.array([mesh.uv_layers.active.data[index].uv[:] for index in triangle.loops]) * (size - 1)
        low = np.maximum(np.floor(uv.min(axis=0)).astype(int), 0)
        high = np.minimum(np.ceil(uv.max(axis=0)).astype(int), size - 1)
        grid_x, grid_y = np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1))
        denominator = (uv[1, 1] - uv[2, 1]) * (uv[0, 0] - uv[2, 0]) + (uv[2, 0] - uv[1, 0]) * (uv[0, 1] - uv[2, 1])
        if abs(denominator) < 1e-8:
            continue
        weight_a = ((uv[1, 1] - uv[2, 1]) * (grid_x - uv[2, 0]) + (uv[2, 0] - uv[1, 0]) * (grid_y - uv[2, 1])) / denominator
        weight_b = ((uv[2, 1] - uv[0, 1]) * (grid_x - uv[2, 0]) + (uv[0, 0] - uv[2, 0]) * (grid_y - uv[2, 1])) / denominator
        weight_c = 1 - weight_a - weight_b
        inside = (weight_a >= -0.001) & (weight_b >= -0.001) & (weight_c >= -0.001)
        if not inside.any():
            continue
        point = weight_a[inside, None] * vertices[0] + weight_b[inside, None] * vertices[1] + weight_c[inside, None] * vertices[2]
        tex_u = np.clip((point[:, 0] + 0.004) / 0.264 + 0.5, 0, 0.999)
        tex_v = np.interp(
            point[:, 2],
            (0.098, 0.157, 0.1742, 0.1959, 0.219, 0.2531, 0.3005, 0.354),
            (0.024, 0.15, 0.212, 0.346, 0.43, 0.572, 0.80, 0.998),
        )
        sampled = pixels[(tex_v * (image.size[1] - 1)).astype(int), (tex_u * (image.size[0] - 1)).astype(int), :3]
        hair_noise = np.sin(point[:, 0] * 2700 + np.sin(point[:, 2] * 55) * 4) * 0.018 + np.sin(point[:, 2] * 170) * 0.012
        rear = np.broadcast_to(np.array((0.29, 0.17, 0.105)), sampled.shape).copy() + hair_noise[:, None]
        neck = point[:, 2] < 0.157
        rear[neck] = np.array((0.57, 0.35, 0.23)) + hair_noise[neck, None] * 0.25
        blend = np.clip((point[:, 1] - 0.012) / 0.052, 0, 1)
        blend = blend * blend * (3 - 2 * blend)
        colors = sampled * (1 - blend[:, None]) + rear * blend[:, None]
        atlas[grid_y[inside], grid_x[inside], :3] = colors
        covered[grid_y[inside], grid_x[inside]] = True
    for _ in range(6):
        changed = covered.copy()
        for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
            neighbors = np.roll(covered, shift, axis=axis)
            target = neighbors & ~changed
            atlas[target] = np.roll(atlas, shift, axis=axis)[target]
            changed |= target
        covered = changed
    maps = []
    for name, data, color_space in (("hero-head-color", atlas, "sRGB"), ("hero-head-orm", roughness, "Non-Color")):
        result = bpy.data.images.new(name, data.shape[1], data.shape[0])
        result.colorspace_settings.name = color_space
        result.pixels.foreach_set(np.asarray(data, dtype=np.float32).ravel())
        result.filepath_raw = str(WORK / f"{name}.{'jpg' if name.endswith('color') else 'png'}")
        result.file_format = "JPEG" if name.endswith("color") else "PNG"
        result.save()
        maps.append(result)
    mat = bpy.data.materials.new("Warden face and hair")
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    color = mat.node_tree.nodes.new("ShaderNodeTexImage")
    color.image = maps[0]
    packed = mat.node_tree.nodes.new("ShaderNodeTexImage")
    packed.image = maps[1]
    separate = mat.node_tree.nodes.new("ShaderNodeSeparateColor")
    mat.node_tree.links.new(color.outputs["Color"], shader.inputs["Base Color"])
    mat.node_tree.links.new(packed.outputs["Color"], separate.inputs["Color"])
    mat.node_tree.links.new(separate.outputs["Green"], shader.inputs["Roughness"])
    shader.inputs["Metallic"].default_value = 0
    shader.inputs["Subsurface Weight"].default_value = 0.045
    head.data.materials.clear()
    head.data.materials.append(mat)


def fit_head(head):
    for vertex in head.data.vertices:
        point = vertex.co
        point.x = (point.x + 0.004) * 1.78
        point.y = point.y * 1.62 - 0.025
        point.z = (point.z - 0.098) * 1.74 + 1.934
    head.data.update()


def finish_body(body):
    bm = bmesh.new()
    bm.from_mesh(body.data)
    discard = [vertex for vertex in bm.verts if vertex.co.z > 2.08 or (vertex.co.z > 1.99 and abs(vertex.co.x) < 0.205 and vertex.co.y < 0.065)]
    bmesh.ops.delete(bm, geom=discard, context="VERTS")
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.00001)
    remove_small_components(bm, 55)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(body.data)
    bm.free()
    if "--project-cloth" in sys.argv:
        project_cloth(body)
    for vertex in body.data.vertices:
        point = vertex.co.copy()
        weight = base.smoothstep(0.37, 0.425, point.x) * base.smoothstep(0.99, 1.065, point.z) * (1 - base.smoothstep(1.36, 1.65, point.z))
        if weight:
            pivot = Vector((0.36, 0, 1.52))
            vertex.co = pivot + Matrix.Rotation(-0.81 * weight, 4, "X") @ (point - pivot)
    shader = next(node for node in body.data.materials[0].node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    for link in list(shader.inputs["Metallic"].links):
        body.data.materials[0].node_tree.links.remove(link)
    shader.inputs["Metallic"].default_value = 0
    images = [node.image for node in body.data.materials[0].node_tree.nodes if node.type == "TEX_IMAGE"]
    for image in images:
        if image.colorspace_settings.name == "Non-Color":
            image.scale(1024, 1024)
            image.file_format = "PNG"
            image.filepath_raw = str(WORK / "hero-cloth-roughness.png")
            image.save()
            image.pack()
    base.add_walk_morphs(body)


def project_cloth(body):
    reference = bpy.data.images.load(str(ROOT / "output" / "hero-v2" / "reference-hero-v2.png"), check_existing=True)
    reference_pixels = np.array(reference.pixels[:]).reshape(reference.size[1], reference.size[0], 4)
    material = body.data.materials[0]
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    image_node = shader.inputs["Base Color"].links[0].from_node
    source = image_node.image
    atlas = np.array(source.pixels[:]).reshape(source.size[1], source.size[0], 4)
    size = source.size[0]
    mesh = body.data
    mesh.calc_loop_triangles()
    for triangle in mesh.loop_triangles:
        facing = max(0, min(1, (-triangle.normal.y - 0.15) / 0.6))
        if not facing:
            continue
        vertices = np.array([mesh.vertices[index].co[:] for index in triangle.vertices])
        uv = np.array([mesh.uv_layers.active.data[index].uv[:] for index in triangle.loops]) * (size - 1)
        low = np.maximum(np.floor(uv.min(axis=0)).astype(int), 0)
        high = np.minimum(np.ceil(uv.max(axis=0)).astype(int), size - 1)
        grid_x, grid_y = np.meshgrid(np.arange(low[0], high[0] + 1), np.arange(low[1], high[1] + 1))
        denominator = (uv[1, 1] - uv[2, 1]) * (uv[0, 0] - uv[2, 0]) + (uv[2, 0] - uv[1, 0]) * (uv[0, 1] - uv[2, 1])
        if abs(denominator) < 1e-8:
            continue
        weight_a = ((uv[1, 1] - uv[2, 1]) * (grid_x - uv[2, 0]) + (uv[2, 0] - uv[1, 0]) * (grid_y - uv[2, 1])) / denominator
        weight_b = ((uv[2, 1] - uv[0, 1]) * (grid_x - uv[2, 0]) + (uv[0, 0] - uv[2, 0]) * (grid_y - uv[2, 1])) / denominator
        weight_c = 1 - weight_a - weight_b
        inside = (weight_a >= 0) & (weight_b >= 0) & (weight_c >= 0)
        if not inside.any():
            continue
        point = weight_a[inside, None] * vertices[0] + weight_b[inside, None] * vertices[1] + weight_c[inside, None] * vertices[2]
        tex_u = np.clip(0.53 + point[:, 0] * 0.62, 0, 0.999)
        tex_v = np.clip(0.055 + point[:, 2] * 0.372, 0, 0.999)
        sampled = reference_pixels[(tex_v * (reference.size[1] - 1)).astype(int), (tex_u * (reference.size[0] - 1)).astype(int), :3]
        original = atlas[grid_y[inside], grid_x[inside], :3]
        chroma = sampled.max(axis=1) - sampled.min(axis=1)
        reject = (chroma < 0.075) & (sampled.min(axis=1) > 0.48)
        factor = np.full(len(point), facing * 0.75)
        factor[reject] = 0
        factor *= np.clip((1.9 - point[:, 2]) / 0.12, 0, 1)
        atlas[grid_y[inside], grid_x[inside], :3] = original * (1 - factor[:, None]) + sampled * factor[:, None]
    result = bpy.data.images.new("Warden clothing reference finish", size, size)
    result.pixels.foreach_set(np.asarray(atlas, dtype=np.float32).ravel())
    result.file_format = "JPEG"
    result.filepath_raw = str(WORK / "hero-cloth-projection.jpg")
    result.save()
    result.pack()
    image_node.image = result


def add_scarf():
    vertices = []
    faces = []
    segments = 48
    radii = (0.087, 0.097, 0.105, 0.107, 0.116, 0.124, 0.122, 0.138, 0.147, 0.145, 0.159, 0.169)
    rows = len(radii)
    for row in range(rows):
        progress = row / (rows - 1)
        for segment in range(segments):
            angle = segment * math.tau / segments
            front = max(0, -math.sin(angle))
            radius = radii[row] + math.sin(progress * math.pi * 5 + angle * 2) * 0.004
            z = 2.033 - progress * (0.052 + front ** 4 * 0.115) + math.sin(angle * 3 + progress * 8) * 0.005 - front * 0.018
            vertices.append((math.cos(angle) * radius, math.sin(angle) * radius * 0.83 - 0.025, z))
    for row in range(rows - 1):
        for segment in range(segments):
            first = row * segments + segment
            following = row * segments + (segment + 1) % segments
            faces.append((following, first, first + segments, following + segments))
    mesh = bpy.data.meshes.new("Gathered scarf folds")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    uv = mesh.uv_layers.new(name="Scarf weave")
    for polygon in mesh.polygons:
        polygon.use_smooth = True
        column = polygon.index % segments
        row = polygon.index // segments
        for loop_index, (u, v) in zip(polygon.loop_indices, ((column + 1, row), (column, row), (column, row + 1), (column + 1, row + 1))):
            uv.data[loop_index].uv = (u / segments, v / (rows - 1))
    obj = bpy.data.objects.new("HeroScarf", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(base.material("Warden scarf canvas", "#a39878", 0.91, 0))
    modifier = obj.modifiers.new("Soft scarf folds", "SUBSURF")
    modifier.levels = 1
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    rows, columns = np.mgrid[0:256, 0:256]
    detail = np.sin(rows * 1.31) * np.cos(columns * 1.72) * 0.025
    detail += np.sin(rows * 0.14 + np.sin(columns * 0.027)) * 0.06
    color = np.ones((256, 256, 4), dtype=np.float32)
    color[:, :, :3] = np.clip(np.array((0.68, 0.62, 0.48)) * (0.94 + detail[:, :, None]), 0, 1)
    image = bpy.data.images.new("Scarf salt-worn weave", 256, 256)
    image.pixels.foreach_set(color.ravel())
    image.pack()
    mat = obj.data.materials[0]
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = image
    mat.node_tree.links.new(node.outputs["Color"], mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
    return obj


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    base.reset()
    head = clean_head()
    reshape_chin(head)
    texture_head(head)
    fit_head(head)
    bpy.ops.object.select_all(action="DESELECT")
    head.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(WORK / "head-finished.glb"), export_format="GLB", use_selection=True)
    body = base.import_base()
    finish_body(body)
    bpy.ops.import_scene.gltf(filepath=str(WORK / "head-finished.glb"))
    add_scarf()
    import rebuild_hero_aim as aiming
    aiming.pose_arms(body)
    leather = base.material("Warden oiled leather", "#3b2d27", 0.68, 0.03)
    brass = base.material("Warden aged brass", "#9b7345", 0.37, 0.63)
    steel = base.material("Warden gunmetal", "#3b494c", 0.38, 0.67)
    glow = base.material("Warden signal amber", "#ffbb63", 0.26, 0.12, "#ff8c35", 1.8)
    sleeve = base.material("Warden sleeve canvas", "#4d6b66", 0.9, 0)
    cuff = base.material("Warden sleeve cuff", "#aaa087", 0.92, 0)
    base.add_lantern_cage(leather, brass, glow)
    aiming.build_two_handed_weapon(leather, brass, steel, glow)
    aiming.build_gripping_gloves(leather)
    aiming.build_replacement_arms(sleeve, cuff)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND))
    bpy.ops.export_scene.gltf(
        filepath=str(MODEL), export_format="GLB", use_selection=True,
        export_animations=False, export_morph=True, export_morph_normal=True,
        export_image_format="WEBP", export_image_quality=72,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
    )
    stats = {}
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            stats[obj.name] = len(obj.data.loop_triangles)
    (WORK / "candidate-stats.json").write_text(json.dumps(stats, indent=2))
    print("HERO_V3", stats, MODEL.stat().st_size)


if __name__ == "__main__":
    main()
