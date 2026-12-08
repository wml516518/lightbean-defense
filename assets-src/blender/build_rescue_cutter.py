"""Author the weathered rescue cutter and its embedded PBR maps in Blender."""

import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))

from build_assets import between, box, cylinder, export, join as join_parts, material, reset, torus
from build_coastal_props import mesh
from build_insect_family import image_from_array


TEXTURES = Path(__file__).resolve().parent / "rescue-cutter-textures"


def join(objects, name, origin):
    for obj in objects:
        if obj.data.uv_layers:
            obj.data.uv_layers.active.name = "Surface"
    return join_parts(objects, name, origin)


def smooth_noise(size, cells, rng):
    grid = rng.random((cells, cells))
    axis = np.arange(size) * cells / size
    lower = np.floor(axis).astype(int)
    fraction = axis - lower
    fraction = fraction * fraction * (3 - 2 * fraction)
    horizontal = grid[:, lower] * (1 - fraction) + grid[:, (lower + 1) % cells] * fraction
    return horizontal[lower, :] * (1 - fraction[:, None]) + horizontal[(lower + 1) % cells, :] * fraction[:, None]


def surface_maps(label, color, kind="paint", size=512):
    rng = np.random.default_rng(471 + sum(map(ord, label)))
    axis = np.arange(size) / size
    across, down = np.meshgrid(axis, axis)
    large = smooth_noise(size, 7, rng)
    medium = smooth_noise(size, 37, rng)
    fine = smooth_noise(size, 113, rng)
    grain = rng.random((size, size))
    mottling = large * 0.6 + medium * 0.3 + fine * 0.1
    base = np.array(color) / 255
    pixels = np.broadcast_to(base, (size, size, 3)).copy()
    pixels *= (0.91 + mottling * 0.17)[..., None]
    rust = np.zeros((size, size))
    wear = np.zeros_like(rust)
    seams = np.zeros_like(rust)
    if kind == "hull":
        level = 1 - down
        bottom = np.clip((0.405 - level) * 38, 0, 1)
        pixels = pixels * (1 - bottom[..., None]) + np.array([0.24, 0.115, 0.09]) * bottom[..., None]
        boot = np.clip(1 - np.abs(level - 0.435) / 0.016, 0, 1)
        pixels = pixels * (1 - boot[..., None]) + np.array([0.078, 0.095, 0.094]) * boot[..., None]
        salt = np.exp(-((level - 0.49) / 0.035) ** 2) * (0.15 + medium * 0.34)
        pixels = pixels * (1 - salt[..., None]) + np.array([0.38, 0.39, 0.33]) * salt[..., None]
        stripe = np.clip(1 - np.abs(level - 0.655) / 0.021, 0, 1)
        pixels = pixels * (1 - stripe[..., None]) + np.array([0.62, 0.23, 0.075]) * stripe[..., None]
        for height in (0.36, 0.62, 0.83):
            seams += np.exp(-((level - height) / 0.0018) ** 2) * 0.38
        for position in (0.08, 0.23, 0.41, 0.60, 0.78, 0.92):
            seams += np.exp(-((across - position) / 0.0009) ** 2) * 0.27
        for _ in range(30):
            position = rng.uniform(0.015, 0.985)
            origin = rng.uniform(0.09, 0.25)
            length = rng.uniform(0.08, 0.46)
            width = rng.uniform(0.0009, 0.0045)
            track = position + np.sin(down * 16 + position * 21) * 0.001
            trail = np.exp(-((across - track) / width) ** 2)
            trail *= np.clip((down - origin) * 90, 0, 1) * np.exp(-np.maximum(0, down - origin) / length)
            rust = np.maximum(rust, trail * rng.uniform(0.35, 0.88))
        wear = np.clip((medium - 0.74) * 5, 0, 0.58) * np.exp(-((level - 0.78) / 0.21) ** 2)
    elif kind == "deck":
        seams = np.exp(-((np.mod(across * 4, 1) - 0.5) / 0.007) ** 2) * 0.32
        seams += np.exp(-((np.mod(down * 3, 1) - 0.5) / 0.009) ** 2) * 0.32
        wear = np.clip((large - 0.52) * 1.4, 0, 0.32)
        rust = np.clip((medium - 0.62) * 2.3, 0, 0.48) * np.clip(seams * 3 + large - 0.35, 0, 1)
    else:
        seams = np.exp(-((np.mod(across * 3, 1) - 0.5) / 0.006) ** 2) * 0.12
        for _ in range(22):
            position = rng.random()
            origin = rng.random()
            distance = np.mod(down - origin, 1)
            trail = np.exp(-((across - position) / rng.uniform(0.001, 0.005)) ** 2) * np.exp(-distance * 16)
            rust = np.maximum(rust, trail * rng.uniform(0.18, 0.58))
        wear = np.clip((fine - 0.82) * 5, 0, 0.26) * (large > 0.65)
    rust *= 0.58 + grain * 0.42
    pixels = pixels * (1 - rust[..., None]) + np.array([0.31, 0.145, 0.055]) * rust[..., None]
    pixels = pixels * (1 - wear[..., None]) + np.array([0.42, 0.40, 0.34]) * wear[..., None]
    pixels *= (1 - seams * 0.35)[..., None]
    roughness = np.clip((0.77 if kind == "deck" else 0.43) + mottling * 0.13 + rust * 0.35, 0, 1)
    metalness = np.clip(wear * 0.75 + (0.08 if kind == "deck" else 0.025), 0, 1)
    height = (grain - 0.5) * (0.035 if kind == "deck" else 0.007) - rust * 0.018 - seams * 0.026
    horizontal = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 2.3
    vertical = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 2.3
    normals = np.dstack((-horizontal, vertical, np.ones_like(height)))
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)
    packed = np.dstack((np.clip(1 - seams * 0.5, 0, 1), roughness, metalness))
    maps = []
    for suffix, values, data in (("color", pixels, False), ("normal", normals * 0.5 + 0.5, True), ("orm", packed, True)):
        if size > 512 and data:
            values = (values[::2, ::2] + values[1::2, ::2] + values[::2, 1::2] + values[1::2, 1::2]) * 0.25
        pixels = np.uint8(np.clip(values, 0, 1) * 255)
        if data:
            pixels = (pixels // 2) * 2
        image = image_from_array(pixels, TEXTURES / f"{label}-{suffix}.png", data)
        image.pack()
        maps.append(image)
    return maps


def textured(name, maps):
    result = material(name, "#ffffff")
    nodes = result.node_tree.nodes
    links = result.node_tree.links
    shader = nodes["Principled BSDF"]
    textures = []
    for image in maps:
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        textures.append(texture)
    normal = nodes.new("ShaderNodeNormalMap")
    channels = nodes.new("ShaderNodeSeparateColor")
    links.new(textures[0].outputs["Color"], shader.inputs["Base Color"])
    links.new(textures[1].outputs["Color"], normal.inputs["Color"])
    links.new(normal.outputs["Normal"], shader.inputs["Normal"])
    links.new(textures[2].outputs["Color"], channels.inputs["Color"])
    links.new(channels.outputs["Green"], shader.inputs["Roughness"])
    links.new(channels.outputs["Blue"], shader.inputs["Metallic"])
    settings = bpy.data.node_groups.get("glTF Material Output")
    if settings is None:
        settings = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
        settings.interface.new_socket(name="Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
    occlusion = nodes.new("ShaderNodeGroup")
    occlusion.node_tree = settings
    links.new(channels.outputs["Red"], occlusion.inputs["Occlusion"])
    shader.inputs["Coat Weight"].default_value = 0.16
    shader.inputs["Coat Roughness"].default_value = 0.33
    return result


def glass_material():
    size = 256
    across, down = np.meshgrid(np.arange(size) / size, np.arange(size) / size)
    sky = np.clip(0.78 - down * 0.75, 0.08, 0.78)
    reflection = np.exp(-((across + down * 0.32 - 0.71) / 0.15) ** 2) * 0.12
    values = np.dstack((0.08 + sky * 0.35 + reflection * 0.4,
                       0.12 + sky * 0.44 + reflection * 0.65,
                       0.14 + sky * 0.48 + reflection * 0.8))
    image = image_from_array(np.uint8(values * 255), TEXTURES / "glass-color.png")
    image.pack()
    result = material("Wheelhouse annealed glass", "#ffffff", 0.17, 0.08)
    texture = result.node_tree.nodes.new("ShaderNodeTexImage")
    texture.image = image
    shader = result.node_tree.nodes["Principled BSDF"]
    result.node_tree.links.new(texture.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Coat Weight"].default_value = 0.8
    shader.inputs["Emission Color"].default_value = (0.018, 0.043, 0.052, 1)
    shader.inputs["Emission Strength"].default_value = 0.26
    return result


def tube(name, coordinates, radius, surface, sides=8):
    points = [Vector(point) for point in coordinates]
    vertices = []
    for index, point in enumerate(points):
        direction = (points[min(index + 1, len(points) - 1)] - points[max(0, index - 1)]).normalized()
        reference = Vector((0, 0, 1)) if abs(direction.z) < 0.95 else Vector((0, 1, 0))
        across = direction.cross(reference).normalized()
        up = direction.cross(across).normalized()
        for segment in range(sides):
            angle = segment * math.tau / sides
            vertices.append(point + radius * (across * math.cos(angle) + up * math.sin(angle)))
    faces = [tuple(reversed(range(sides)))]
    for index in range(len(points) - 1):
        for segment in range(sides):
            following = (segment + 1) % sides
            start = index * sides
            faces.append((start + segment, start + following, start + following + sides, start + segment + sides))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    return mesh(name, vertices, faces, [surface], smooth=True)


def projected_uv(obj, scale=0.28):
    uv = obj.data.uv_layers.active or obj.data.uv_layers.new(name="Surface")
    for polygon in obj.data.polygons:
        axis = max(range(3), key=lambda index: abs(polygon.normal[index]))
        across, along = [(1, 2), (0, 2), (0, 1)][axis]
        for loop_index in polygon.loop_indices:
            point = obj.matrix_world @ obj.data.vertices[obj.data.loops[loop_index].vertex_index].co
            uv.data[loop_index].uv = (point[across] * scale, point[along] * scale)


def panel(name, corners, surface):
    obj = mesh(name, corners, [(0, 1, 2, 3)], [surface])
    for loop, coordinate in zip(obj.data.uv_layers.active.data, ((0, 0), (1, 0), (1, 1), (0, 1))):
        loop.uv = coordinate
    surface.use_backface_culling = False
    return obj


def framed_glass(name, corners, glass, gasket, trim):
    center = sum((Vector(point) for point in corners), Vector()) / 4
    inner = [center + (Vector(point) - center) * 0.91 for point in corners]
    pieces = [panel(name, inner, glass)]
    pieces.append(tube("Window gasket", corners + [corners[0]], 0.042, gasket, 8))
    pieces.append(tube("Window trim", [center + (Vector(point) - center) * 1.035 for point in corners + [corners[0]]], 0.028, trim, 6))
    return pieces


def soften(obj, width, segments=2):
    modifier = obj.modifiers.new("Rolled steel edge", "BEVEL")
    modifier.width = width
    modifier.segments = segments
    modifier.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)


def lettering(text, location, size, surface, rotation):
    curve = bpy.data.curves.new("Vessel marking", "FONT")
    curve.body = text
    curve.size = size
    curve.align_x = "CENTER"
    curve.extrude = 0.0008
    curve.resolution_u = 2
    obj = bpy.data.objects.new("Painted identification", curve)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    obj.data.materials.append(surface)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    return bpy.context.object


def bake_contact_occlusion():
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
        obj.data.uv_layers.new(name="CutterAO")
        obj.data.uv_layers.active_index = len(obj.data.uv_layers) - 1
        obj.data.uv_layers.active.active_render = True
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(65), island_margin=0.006)
    bpy.ops.object.mode_set(mode="OBJECT")
    image = bpy.data.images.new("Cutter contact occlusion", width=1024, height=1024)
    image.colorspace_settings.name = "Non-Color"
    image.pixels.foreach_set(np.ones(1024 * 1024 * 4, dtype=np.float32))
    surfaces = {surface for obj in objects for surface in obj.data.materials}
    outputs = []
    for surface in surfaces:
        nodes = surface.node_tree.nodes
        links = surface.node_tree.links
        output = nodes.get("Material Output") or next(node for node in nodes if node.type == "OUTPUT_MATERIAL")
        source = output.inputs["Surface"].links[0].from_socket
        occlusion = nodes.new("ShaderNodeAmbientOcclusion")
        occlusion.inputs["Distance"].default_value = 1.25
        occlusion.samples = 16
        emission = nodes.new("ShaderNodeEmission")
        links.new(occlusion.outputs["Color"], emission.inputs["Color"])
        links.new(emission.outputs[0], output.inputs["Surface"])
        target = nodes.new("ShaderNodeTexImage")
        target.image = image
        nodes.active = target
        outputs.append((surface, output, source, occlusion, emission, target))
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.render.bake.margin = 4
    scene.render.bake.use_clear = False
    bpy.ops.object.bake(type="EMIT")
    image.filepath_raw = str(TEXTURES / "contact-occlusion.png")
    image.file_format = "PNG"
    image.save()
    image.pack()
    for surface, output, source, occlusion, emission, target in outputs:
        nodes = surface.node_tree.nodes
        links = surface.node_tree.links
        links.new(source, output.inputs["Surface"])
        nodes.remove(occlusion)
        nodes.remove(emission)
        coordinates = nodes.new("ShaderNodeUVMap")
        coordinates.uv_map = "CutterAO"
        links.new(coordinates.outputs["UV"], target.inputs["Vector"])
        settings = next((node for node in nodes if node.type == "GROUP" and node.node_tree.name == "glTF Material Output"), None)
        if settings is None:
            settings = nodes.new("ShaderNodeGroup")
            settings.node_tree = bpy.data.node_groups["glTF Material Output"]
        links.new(target.outputs["Color"], settings.inputs["Occlusion"])
    for obj in objects:
        obj.data.uv_layers.active_index = 0
        obj.data.uv_layers[0].active_render = True


def build():
    reset()
    TEXTURES.mkdir(parents=True, exist_ok=True)
    hull_surface = textured("Marine enamel weathered white", surface_maps("hull", (147, 151, 142), "hull", 1024))
    orange = textured("Rescue orange marine paint", surface_maps("orange", (190, 75, 30)))
    ivory = textured("Salt aged cabin ivory", surface_maps("ivory", (190, 193, 179)))
    deck_surface = textured("Deck nonskid", surface_maps("deck", (92, 98, 94), "deck"))
    dark = material("Rubber gaskets and fenders", "#20272a", 0.83)
    steel = material("Brushed stainless fittings", "#88918f", 0.32, 0.68)
    iron = material("Weathered gunmetal fittings", "#374044", 0.52, 0.53)
    rope = material("Salt stained braided rope", "#96866b", 0.93)
    white = material("Reflective rescue markings", "#c3c7b8", 0.55)
    glass = glass_material()
    red = material("Port navigation lamp", "#70201b", 0.25, emission="#cf2419", strength=0.5)
    green = material("Starboard navigation lamp", "#1c654b", 0.25, emission="#24a86f", strength=0.5)
    lamp = material("Searchlight lens", "#d6d0b4", 0.19, 0.15)

    stations = [(-7.3, 1.45, 1.02), (-6.8, 1.91, 1.02), (-5.8, 2.14, 1.02), (-4.3, 2.24, 1.03),
                (-2.6, 2.30, 1.07), (-0.6, 2.31, 1.12), (1.4, 2.24, 1.21), (3.1, 2.06, 1.37),
                (4.6, 1.69, 1.58), (5.8, 1.16, 1.79), (6.7, 0.58, 1.97), (7.3, 0.055, 2.07)]
    station_array = np.array(stations)
    samples = []
    for index in range(len(stations) - 1):
        previous = station_array[max(0, index - 1)]
        start = station_array[index]
        end = station_array[index + 1]
        following = station_array[min(index + 2, len(stations) - 1)]
        for fraction in (0, 0.25, 0.5, 0.75):
            point = 0.5 * ((2 * start) + (-previous + end) * fraction
                           + (2 * previous - 5 * start + 4 * end - following) * fraction ** 2
                           + (-previous + 3 * start - 3 * end + following) * fraction ** 3)
            samples.append(tuple(point))
    samples.append(stations[-1])
    bands = [(-1, 1), (-1.015, 0.83), (-1.006, 0.64), (-0.985, 0.41), (-0.94, 0.13),
             (-0.83, -0.18), (-0.62, -0.45), (-0.34, -0.66), (0, -0.75),
             (0.34, -0.66), (0.62, -0.45), (0.83, -0.18), (0.94, 0.13), (0.985, 0.41),
             (1.006, 0.64), (1.015, 0.83), (1, 1)]
    vertices = []
    for position, width, sheer in samples:
        bow_lift = max(0, (position - 3) / 4.3) ** 2 * 0.8
        for fraction, level in bands:
            height = sheer * level if level > 0 else level * 1.75 + bow_lift
            vertices.append((position, width * fraction, height))
    ring = len(bands)
    faces = [tuple(reversed(range(ring)))]
    for index in range(len(samples) - 1):
        for side in range(ring - 1):
            start = index * ring + side
            faces.append((start, start + 1, start + ring + 1, start + ring))
    faces.append(tuple(range(len(vertices) - ring, len(vertices))))
    hull = mesh("VesselHull", vertices, faces, [hull_surface], smooth=True)
    for face in hull.data.polygons:
        for loop_index in face.loop_indices:
            point = hull.data.vertices[hull.data.loops[loop_index].vertex_index].co
            hull.data.uv_layers.active.data[loop_index].uv = ((point.x + 7.3) / 14.6, (point.z + 1.3) / 3.5)

    deck_pieces = []
    vertices = []
    for position, width, sheer in samples:
        height = sheer - 0.20
        vertices.extend(((position, -width * 0.965, height), (position, 0, height + 0.055), (position, width * 0.965, height)))
    faces = []
    for index in range(len(samples) - 1):
        for side in range(2):
            start = index * 3 + side
            faces.append((start, start + 3, start + 4, start + 1))
    deck_pieces.append(mesh("Cambered deck", vertices, faces, [deck_surface], uv_scale=0.27))
    for side in (-1, 1):
        deck_pieces.append(tube("Continuous gunwale", [(position, side * width, sheer + 0.015) for position, width, sheer in samples], 0.072, dark, 10))
        deck_pieces.append(tube("Hull rubbing strake", [(position, side * width * 1.01, sheer * 0.58) for position, width, sheer in samples], 0.055, dark, 8))
        for index in range(1, len(samples) - 3, 4):
            position, width, sheer = samples[index]
            deck_pieces.append(between("Rail stanchion", (position, side * width * 0.965, sheer),
                                       (position, side * width * 0.965, sheer + 0.61), 0.026, steel, vertices=8))
        for height, radius in ((0.61, 0.028), (0.29, 0.015)):
            deck_pieces.append(tube("Safety rail", [(position, side * width * 0.965, sheer + height) for position, width, sheer in samples[1:-2]], radius, steel, 8))
        for position in (-5.7, -3.8, -1.7, 0.4, 2.9):
            width = float(np.interp(position, station_array[:, 0], station_array[:, 1]))
            height = float(np.interp(position, station_array[:, 0], station_array[:, 2]))
            deck_pieces.append(cylinder("Hung cylindrical fender", 0.085, 0.58, (position, side * (width + 0.12), height - 0.22), dark, vertices=16, smooth=True, bevel=0.055))
            deck_pieces.append(between("Fender lanyard", (position, side * (width + 0.12), height + 0.06),
                                       (position + 0.12, side * width * 0.96, height + 0.58), 0.012, rope, vertices=6))
        for position in (-6, -3, 0, 2.9, 4.5):
            width = float(np.interp(position, station_array[:, 0], station_array[:, 1]))
            height = float(np.interp(position, station_array[:, 0], station_array[:, 2]))
            corners = []
            for offset, rise in ((-0.13, -0.03), (0.13, -0.03), (0.13, 0.03), (-0.13, 0.03)):
                local_width = float(np.interp(position + offset, station_array[:, 0], station_array[:, 1]))
                corners.append((position + offset, side * (local_width * 1.015 + 0.04), height - 0.12 + rise))
            deck_pieces.append(panel("Deck drainage scupper", corners, dark))
    join(deck_pieces, "VesselDeck", (0, 0, 0))

    cabin = []
    lower = [(-3.15, -1.53, 0.97), (2.75, -1.53, 1.02), (2.75, 1.53, 1.02), (-3.15, 1.53, 0.97)]
    upper = [(-2.93, -1.40, 2.18), (2.49, -1.40, 2.28), (2.49, 1.40, 2.28), (-2.93, 1.40, 2.18)]
    shell_faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    lower_house = mesh("Lower deckhouse", lower + upper, shell_faces, [ivory], uv_scale=0.29)
    soften(lower_house, 0.07)
    cabin.append(lower_house)
    bridge_lower = [(-1.62, -1.43, 2.10), (2.62, -1.43, 2.19), (2.62, 1.43, 2.19), (-1.62, 1.43, 2.10)]
    bridge_upper = [(-1.42, -1.24, 3.64), (2.21, -1.24, 3.64), (2.21, 1.24, 3.64), (-1.42, 1.24, 3.64)]
    wheelhouse = mesh("Raked wheelhouse", bridge_lower + bridge_upper, shell_faces, [ivory], uv_scale=0.35)
    soften(wheelhouse, 0.075)
    cabin.append(wheelhouse)
    cabin.append(box("Overhanging bridge roof", (3.94, 2.84, 0.14), (0.38, 0, 3.68), ivory, bevel=0.065))
    cabin.append(box("Aft cabin roof", (1.50, 2.92, 0.11), (-2.48, 0, 2.23), ivory, bevel=0.035))
    for side in (-1, 1):
        def side_point(position, height):
            width = 1.43 - (height - 2.10) / 1.54 * 0.19
            return (position, side * (width + 0.021), height)
        for start, end in ((-1.24, -0.34), (-0.20, 0.84), (0.98, 2.16)):
            corners = [side_point(start, 2.76), side_point(end, 2.76), side_point(end - 0.10, 3.43), side_point(start + 0.04, 3.43)]
            cabin.extend(framed_glass("Bridge side glazing", corners, glass, dark, steel))
        cabin.append(box("Reflective cabin stripe", (3.70, 0.025, 0.072), (0.34, side * 1.402, 2.40), white))
        cabin.append(box("Rescue orange cabin band", (3.70, 0.032, 0.19), (0.34, side * 1.405, 2.31), orange))
        cabin.append(tube("Roof rain gutter", [(2.32, side * 1.42, 3.72), (-1.55, side * 1.42, 3.72)], 0.027, steel, 8))
        cabin.append(between("Roof drain pipe", (2.30, side * 1.41, 3.66), (2.30, side * 1.41, 2.38), 0.025, steel, 8))
        cabin.append(box("Weatherproof aft door", (0.71, 0.07, 1.04), (-2.48, side * 1.48, 1.62), ivory, bevel=0.045))
        cabin.append(box("Door rubber perimeter", (0.62, 0.015, 0.82), (-2.48, side * 1.522, 1.68), dark, bevel=0.045))
        cabin.append(box("Door panel", (0.59, 0.02, 0.79), (-2.48, side * 1.535, 1.68), ivory, bevel=0.04))
        cabin.extend(framed_glass("Door glazing", [(-2.7, side * 1.553, 1.76), (-2.27, side * 1.553, 1.76),
                                                   (-2.27, side * 1.553, 2.02), (-2.7, side * 1.553, 2.02)], glass, dark, steel))
        cabin.append(between("Door handle", (-2.69, side * 1.585, 1.48), (-2.51, side * 1.585, 1.48), 0.022, steel, 8))
        for position in (-1.02, 0.13, 1.28):
            cabin.append(cylinder("Crew porthole rim", 0.185, 0.06, (position, side * 1.48, 1.75), steel, 24, (math.pi / 2, 0, 0)))
            cabin.append(cylinder("Crew porthole glass", 0.146, 0.07, (position, side * 1.512, 1.75), glass, 24, (math.pi / 2, 0, 0)))
        cabin.append(lettering("RESCUE  /  07", (0.35, side * 1.394, 2.45), 0.19, iron,
                               (math.pi / 2 - side * math.atan(0.19 / 1.54), 0, 0 if side < 0 else math.pi)))
    def forward_point(across, height):
        position = 2.62 - (height - 2.19) / 1.45 * 0.41 + 0.025
        return (position, across, height)
    for start, end in ((-1.20, -0.46), (-0.37, 0.37), (0.46, 1.20)):
        corners = [forward_point(start, 2.78), forward_point(end, 2.78), forward_point(end * 0.94, 3.44), forward_point(start * 0.94, 3.44)]
        cabin.extend(framed_glass("Raked windshield", corners, glass, dark, steel))
        center = (start + end) * 0.5
        cabin.append(between("Windshield wiper arm", forward_point(center, 2.80), forward_point(center - 0.16, 3.18), 0.013, iron, 6))
        cabin.append(between("Windshield wiper blade", forward_point(center - 0.29, 3.05), forward_point(center - 0.09, 3.36), 0.022, dark, 6))
    for obj in cabin:
        if obj.name.startswith(("Lower deckhouse", "Raked wheelhouse", "Overhanging", "Aft cabin", "Weatherproof", "Door panel")):
            projected_uv(obj)
    join(cabin, "VesselSuperstructure", (0, 0, 0))

    equipment = []
    for position, across, height in ((5.15, -0.49, 1.70), (5.15, 0.49, 1.70), (-6.32, -1.08, 1.03), (-6.32, 1.08, 1.03)):
        equipment.append(box("Bollard foot", (0.42, 0.28, 0.06), (position, across, height), iron, bevel=0.03))
        equipment.append(cylinder("Mooring bollard", 0.075, 0.28, (position, across, height + 0.14), steel, 12, smooth=True))
        equipment.append(between("Bollard crossbar", (position - 0.19, across, height + 0.26), (position + 0.19, across, height + 0.26), 0.051, steel, 12))
    equipment.append(box("Anchor windlass base", (0.76, 0.79, 0.12), (4.48, 0, 1.50), iron, bevel=0.06))
    equipment.append(cylinder("Anchor windlass spindle", 0.18, 0.95, (4.48, 0, 1.77), steel, 24, (math.pi / 2, 0, 0), smooth=True))
    for across in (-0.32, 0, 0.32):
        equipment.append(cylinder("Windlass drum", 0.25, 0.12, (4.48, across, 1.77), iron, 24, (math.pi / 2, 0, 0), smooth=True))
    for index in range(10):
        position = 4.7 + index * 0.10
        height = float(np.interp(position, station_array[:, 0], station_array[:, 2])) - 0.11
        equipment.append(torus("Anchor chain link", 0.044, 0.014, (position, 0, height), iron,
                               rotation=(math.pi / 2 if index % 2 else 0, 0, 0), major_segments=8, minor_segments=4))
    for side in (-1, 1):
        equipment.append(cylinder("Anchor hawse pipe", 0.16, 0.08, (6.16, side * 0.97, 1.49), dark, 20, (math.pi / 2, 0, 0)))
        equipment.append(torus("Hawse reinforced rim", 0.17, 0.027, (6.16, side * 1.015, 1.49), steel, (math.pi / 2, 0, 0), 20, 6))
    equipment.append(between("Anchor shank", (5.82, -1.63, 0.89), (6.25, -1.63, 1.29), 0.045, iron, 8))
    equipment.append(between("Anchor stock", (6.02, -1.86, 1.13), (6.02, -1.40, 1.13), 0.038, iron, 8))
    equipment.append(between("Port anchor fluke", (6.02, -1.86, 1.13), (5.81, -1.98, 0.90), 0.055, iron, 6))
    equipment.append(between("Starboard anchor fluke", (6.02, -1.40, 1.13), (6.20, -1.29, 0.88), 0.055, iron, 6))
    for position, across, radius in ((-5.8, 1.1, 0.34), (3.67, -0.69, 0.24)):
        height = float(np.interp(position, station_array[:, 0], station_array[:, 2])) - 0.13
        points = []
        for index in range(100):
            angle = index / 99 * math.tau * 5
            current = radius * (0.35 + index / 99 * 0.65)
            points.append((position + math.cos(angle) * current, across + math.sin(angle) * current * 0.7, height))
        equipment.append(tube("Coiled mooring rope", points, 0.018, rope, 5))
    equipment.append(box("Aft engine hatch", (1.30, 1.45, 0.09), (-4.29, 0, 0.89), deck_surface, bevel=0.045))
    for position in (-4.77, -3.81):
        equipment.append(between("Hatch lifting handle", (position, -0.22, 0.96), (position, 0.22, 0.96), 0.024, steel, 8))
    for side in (-1, 1):
        for height in (1.22, 1.47, 1.72, 1.97, 2.22):
            equipment.append(between("Cabin access ladder rung", (-3.25, side * 0.92, height), (-3.25, side * 1.32, height), 0.025, steel, 8))
        for across in (0.92, 1.32):
            equipment.append(between("Cabin ladder rail", (-3.25, side * across, 1.0), (-3.25, side * across, 2.46), 0.026, steel, 8))
    for obj in equipment:
        if "hatch" in obj.name.lower():
            projected_uv(obj)
    join(equipment, "VesselDeckGear", (0, 0, 0))

    rig = []
    rig.append(cylinder("Aft exhaust", 0.14, 1.36, (-1.86, 0.65, 2.95), iron, 20, smooth=True))
    rig.append(tube("Exhaust rain elbow", [(-1.86, 0.65, 3.59), (-1.92, 0.65, 3.74), (-2.19, 0.65, 3.77)], 0.14, iron, 16))
    for height in (2.67, 2.95, 3.22):
        rig.append(torus("Exhaust clamp", 0.145, 0.022, (-1.86, 0.65, height), steel, major_segments=20, minor_segments=5))
    for across in (-0.62, 0.62):
        rig.append(between("Mast A frame", (-0.48, across, 3.77), (-0.32, across * 0.35, 4.86), 0.044, steel, 10))
        rig.append(between("Mast aft brace", (-1.1, across, 3.77), (-0.32, across * 0.35, 4.67), 0.025, steel, 8))
    rig.append(between("Radar crossbar", (-0.32, -0.61, 4.85), (-0.32, 0.61, 4.85), 0.045, steel, 10))
    rig.append(cylinder("Radar motor", 0.13, 0.15, (-0.32, 0, 4.96), ivory, 20, smooth=True))
    rig.append(box("Radar scanner", (0.16, 1.55, 0.12), (-0.32, 0, 5.08), ivory, bevel=0.055))
    for across, height in ((-1.0, 1.3), (1.0, 1.05)):
        rig.append(cylinder("VHF aerial base", 0.055, 0.13, (-0.92, across, 3.83), dark, 12))
        rig.append(between("VHF whip", (-0.92, across, 3.89), (-1.03, across, 3.89 + height), 0.011, white, 6))
    rig.append(cylinder("GPS receiver", 0.10, 0.10, (0.71, 0.83, 3.85), ivory, 20, smooth=True))
    rig.append(cylinder("Searchlight pedestal", 0.09, 0.17, (1.50, 0, 3.84), steel, 12))
    rig.append(cylinder("Searchlight housing", 0.19, 0.32, (1.53, 0, 4.05), ivory, 24, (0, math.pi / 2, 0), smooth=True, bevel=0.02))
    rig.append(cylinder("Searchlight glass", 0.16, 0.025, (1.70, 0, 4.05), lamp, 24, (0, math.pi / 2, 0), smooth=True))
    for side, surface in ((-1, red), (1, green)):
        rig.append(box("Navigation light shield", (0.31, 0.14, 0.20), (0.84, side * 1.39, 3.72), iron, bevel=0.02))
        rig.append(cylinder("Navigation lens", 0.062, 0.13, (0.89, side * 1.45, 3.76), surface, 16, smooth=True))
    join(rig, "VesselRigging", (0, 0, 0))

    rescue = []
    for side in (-1, 1):
        location = (-2.36, side * 0.72, 2.57)
        rescue.append(cylinder("Liferaft canister", 0.28, 1.05, location, orange, 24, (0, math.pi / 2, 0), smooth=True, bevel=0.13))
        for position in (-2.66, -2.05):
            rescue.append(torus("Liferaft securing strap", 0.281, 0.025, (position, side * 0.72, 2.57), dark,
                                rotation=(0, math.pi / 2, 0), major_segments=24, minor_segments=5))
        rescue.append(box("Canister cradle", (0.90, 0.45, 0.11), (-2.36, side * 0.72, 2.29), steel, bevel=0.025))
        rescue.append(torus("Rescue lifebuoy", 0.26, 0.075, (-0.87, side * 1.53, 2.16), orange,
                            rotation=(math.pi / 2, 0, 0), major_segments=28, minor_segments=8))
        for angle in (0, math.pi / 2, math.pi, math.pi * 1.5):
            position = -0.87 + math.sin(angle) * 0.26
            height = 2.16 + math.cos(angle) * 0.26
            rescue.append(box("Lifebuoy reflective tape", (0.105, 0.153, 0.12), (position, side * 1.53, height), white,
                              rotation=(0, angle, 0), bevel=0.025))
        rescue.append(torus("Lifebuoy grab line", 0.37, 0.011, (-0.87, side * 1.53, 2.16), rope,
                            rotation=(math.pi / 2, 0, 0), major_segments=28, minor_segments=5))
    for across in (-0.55, 0.55):
        rescue.append(cylinder("Inflatable tender side", 0.22, 2.1, (-5.59, across, 1.26), orange, 20, (0, math.pi / 2, 0), smooth=True, bevel=0.14))
        for position in (-6.19, -5.19):
            rescue.append(torus("Tender rubbing ring", 0.223, 0.018, (position, across, 1.26), iron,
                                rotation=(0, math.pi / 2, 0), major_segments=20, minor_segments=5))
    rescue.append(tube("Tender rounded bow", [(-4.54, -0.55, 1.26), (-4.24, -0.40, 1.26), (-4.11, 0, 1.26), (-4.24, 0.40, 1.26), (-4.54, 0.55, 1.26)], 0.22, orange, 14))
    rescue.append(box("Tender floor", (2.15, 0.98, 0.085), (-5.48, 0, 1.13), deck_surface, bevel=0.08))
    for position in (-5.89, -4.89):
        rescue.append(box("Tender seat", (0.24, 0.94, 0.08), (position, 0, 1.35), ivory, bevel=0.02))
        rescue.append(between("Tender tie down", (position, -0.91, 0.91), (position, 0, 1.53), 0.023, rope, 6))
        rescue.append(between("Tender tie down", (position, 0, 1.53), (position, 0.91, 0.91), 0.023, rope, 6))
    rescue.append(box("Tender helm console", (0.48, 0.68, 0.48), (-5.43, 0, 1.46), ivory, bevel=0.06))
    rescue.append(panel("Tender console screen", [(-5.68, -0.25, 1.64), (-5.68, 0.25, 1.64), (-5.68, 0.25, 1.85), (-5.68, -0.25, 1.85)], glass))
    rescue.append(torus("Tender steering wheel", 0.15, 0.024, (-5.18, 0, 1.69), dark, rotation=(0, math.pi / 2, 0), major_segments=20, minor_segments=5))
    rescue.append(box("Tender transom", (0.075, 1.08, 0.35), (-6.61, 0, 1.26), iron, bevel=0.03))
    join(rescue, "VesselRescueGear", (0, 0, 0))
    bake_contact_occlusion()
    bpy.context.preferences.filepaths.save_version = 0
    export("evacuation-vessel")


if __name__ == "__main__":
    build()
